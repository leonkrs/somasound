// SOMA — synthetic HANDMADE pipeline probe (development only, never shipped).
//
// Injected by wkprobe.m into the packaged-origin harness. Proves that the
// bundled hand-inference pipeline can initialize and process frames WITHOUT a
// camera or a person: an animated canvas stands in for the sensor. A blank
// synthetic frame is not expected to detect a hand — the probe distinguishes
// PIPELINE READY · NO HAND EXPECTED from PIPELINE FAILED · <STAGE>.
//
// Mirrors src/lenses/handmade.js stage for stage so a failure here names the
// same boundary the product would name.

(async () => {
  const post = (m) => { try { webkit.messageHandlers.probe.postMessage(JSON.stringify(m)); } catch (e) {} };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  let stage = 'START';
  const note = (s, details = {}) => { stage = s; post({ type: 'stage', stage: s, ...details }); };
  const failed = (error) => {
    post({
      type: 'fatal', where: 'pipeline', stage,
      verdict: `PIPELINE FAILED · ${stage}`,
      name: error?.name, message: String(error?.message || error).slice(0, 300),
    });
  };

  try {
    // ── synthetic sensor: an animated canvas instead of a camera ──────────
    note('SYNTHETIC SOURCE CREATED');
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 480;
    const g = canvas.getContext('2d');
    let tick = 0;
    const paint = () => {
      tick++;
      g.fillStyle = '#141218';
      g.fillRect(0, 0, 640, 480);
      g.fillStyle = '#c4a06a';
      g.beginPath();
      g.arc(320 + Math.sin(tick / 9) * 140, 240 + Math.cos(tick / 7) * 90, 46, 0, Math.PI * 2);
      g.fill();
    };
    paint();
    const painter = setInterval(paint, 33);
    if (typeof canvas.captureStream !== 'function') {
      throw { name: 'NoCaptureStream', message: 'canvas.captureStream is unavailable' };
    }
    const stream = canvas.captureStream(30);
    const track = stream.getVideoTracks()[0];
    note('SYNTHETIC STREAM LIVE', { readyState: track?.readyState });

    // ── video element, exactly as the product configures it ───────────────
    const video = document.createElement('video');
    video.playsInline = true;
    video.muted = true;
    video.autoplay = true;
    video.srcObject = stream;
    note('VIDEO STREAM ATTACHED');
    await new Promise((resolve, reject) => {
      const t0 = performance.now();
      const poll = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) return resolve();
        if (performance.now() - t0 > 8000) return reject({ name: 'MetadataTimeout', message: 'no dimensions after 8s' });
        setTimeout(poll, 50);
      };
      video.addEventListener('loadedmetadata', poll, { once: true });
      poll();
    });
    note('VIDEO METADATA READY', { w: video.videoWidth, h: video.videoHeight });
    await video.play();
    note('VIDEO PLAYING');

    // ── the bundled hand engine ────────────────────────────────────────────
    note('MEDIAPIPE MODULE IMPORT');
    const mod = await import('/assets/mediapipe/vision_bundle.mjs');
    const { FilesetResolver, HandLandmarker } = mod;
    if (!FilesetResolver || !HandLandmarker) {
      throw { name: 'ModuleShape', message: 'vision_bundle.mjs did not export FilesetResolver/HandLandmarker' };
    }
    note('MEDIAPIPE MODULE IMPORTED');
    const vision = await FilesetResolver.forVisionTasks('/assets/mediapipe/wasm/');
    note('WASM RESOLVER READY');
    const res = await fetch('/assets/mediapipe/hand_landmarker.task');
    if (!res.ok) throw { name: 'ModelFetchError', message: `model fetch ${res.status}` };
    const modelAssetBuffer = new Uint8Array(await res.arrayBuffer());
    if (!modelAssetBuffer.byteLength) throw { name: 'ModelEmpty', message: 'zero-byte model' };
    note('MODEL FETCHED', { bytes: modelAssetBuffer.byteLength });
    const options = delegate => HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetBuffer, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.60,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.50,
    });
    let landmarker = null, gpu = 'not tried', cpu = 'not tried';
    note('GPU DELEGATE STARTED');
    try {
      landmarker = await options('GPU');
      gpu = 'ready';
      note('GPU DELEGATE READY');
    } catch (gpuError) {
      gpu = `failed: ${gpuError?.name || 'Error'} ${String(gpuError?.message || '').slice(0, 120)}`;
      post({ type: 'stage', stage: 'GPU DELEGATE FAILED', detail: gpu });
      note('CPU FALLBACK STARTED');
      landmarker = await options('CPU');
      cpu = 'ready';
      note('CPU FALLBACK READY');
    }

    // ── frames through the real inference path ─────────────────────────────
    note('FRAME LOOP STARTED', { rvfc: typeof video.requestVideoFrameCallback === 'function' });
    let frames = 0, inferences = 0, handsSeen = 0, firstError = null;
    let mode = typeof video.requestVideoFrameCallback === 'function' ? 'video' : 'timer';
    await new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        frames++;
        if (frames === 1) note('FIRST FRAME CALLBACK', { mode });
        try {
          const before = performance.now();
          // heartbeat the first few calls: a crash INSIDE detectForVideo then
          // leaves "BEFORE DETECT n" as the last line, not a silent gap
          if (inferences < 5) note('BEFORE DETECT', { n: inferences + 1 });
          const result = landmarker.detectForVideo(video, now ?? performance.now());
          if (inferences < 5) note('AFTER DETECT', { n: inferences + 1 });
          if (inferences === 0) note('FIRST INFERENCE COMPLETED', { ms: Math.round(performance.now() - before) });
          inferences++;
          if (result?.landmarks?.length) handsSeen++;
        } catch (e) {
          if (!firstError) { firstError = e; note('FIRST INFERENCE THREW', { name: e?.name, message: String(e?.message || e).slice(0, 160) }); }
        }
        if (inferences >= 60 || performance.now() - t0 > 20000) return resolve();
        if (mode === 'video') video.requestVideoFrameCallback(step);
        else setTimeout(() => step(performance.now()), 33);
      };
      if (mode === 'video') {
        video.requestVideoFrameCallback(step);
        // a frame source whose callbacks stop arriving must be observable,
        // and the loop must survive it — the same law the product needs
        let lastSeen = 0;
        const starvation = setInterval(() => {
          if (mode !== 'video') return clearInterval(starvation);
          if (frames === lastSeen) {
            note('FRAME CALLBACK STARVED · FALLING BACK TO TIMER', { after: frames });
            mode = 'timer';
            clearInterval(starvation);
            step(performance.now());
          }
          lastSeen = frames;
        }, 4000);
      } else {
        step(performance.now());
      }
    });
    clearInterval(painter);
    track.stop();
    if (!inferences) {
      stage = 'FIRST INFERENCE COMPLETED';
      throw firstError || { name: 'NoInference', message: `0 inferences over ${frames} frames` };
    }
    post({
      type: 'pipeline-result',
      verdict: 'PIPELINE READY · NO HAND EXPECTED',
      frames, inferences, handsSeen,
      gpuDelegate: gpu, cpuFallback: cpu,
      frameCallback: useRVFC ? 'requestVideoFrameCallback' : 'timer',
      inferenceErrors: firstError ? String(firstError?.message || firstError).slice(0, 200) : 'none',
    });
    post({ type: 'done' });
  } catch (error) {
    failed(error);
  }
})();
true;
