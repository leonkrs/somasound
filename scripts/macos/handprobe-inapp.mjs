// SOMA — in-app synthetic HANDMADE probe (THROWAWAY DIAGNOSTIC BUILDS ONLY).
//
// Injected into dist/ by hand for a disposable engineering build; never part
// of the shipped product. Runs the synthetic no-camera pipeline inside the
// REAL packaged WKWebView and writes stage progress through the app's own
// native bridge into ~/Documents/SOMA/Exports/handprobe-report.txt after
// every stage — so even a hard wasm hang leaves the last completed stage on
// disk. No network, no camera, no frames, no landmarks.

(async () => {
  await new Promise(r => setTimeout(r, 4000)); // let the instrument boot
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke) return; // not the packaged app — do nothing
  const lines = [`SOMA in-app hand probe · ${new Date().toISOString()}`];
  const save = async () => {
    try {
      await invoke('save_text_document', {
        target: { dir: 'exports', name: 'handprobe-report.txt', overwrite: true },
        contents: lines.join('\n'),
      });
    } catch (e) { console.error('probe save failed', e); }
  };
  const note = async (stage, extra = '') => {
    lines.push(`${String(Math.round(performance.now())).padStart(7)}ms ${stage}${extra ? ' · ' + extra : ''}`);
    await save();
  };
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 480;
    const g = canvas.getContext('2d');
    let tick = 0;
    setInterval(() => {
      tick++;
      g.fillStyle = '#141218'; g.fillRect(0, 0, 640, 480);
      g.fillStyle = '#c4a06a'; g.beginPath();
      g.arc(320 + Math.sin(tick / 9) * 140, 240 + Math.cos(tick / 7) * 90, 46, 0, Math.PI * 2);
      g.fill();
    }, 33);
    const stream = canvas.captureStream(30);
    await note('SYNTHETIC STREAM LIVE', stream.getVideoTracks()[0]?.readyState);
    const video = document.createElement('video');
    video.playsInline = true; video.muted = true; video.autoplay = true;
    video.srcObject = stream;
    await new Promise((res, rej) => {
      const t0 = performance.now();
      const poll = () => video.videoWidth > 0 ? res()
        : performance.now() - t0 > 8000 ? rej(new Error('metadata timeout')) : setTimeout(poll, 50);
      poll();
    });
    await note('VIDEO READY', `${video.videoWidth}x${video.videoHeight}`);
    // the probe has no user gesture (the product's activate() always does),
    // so an autoplay refusal here is a probe artifact — fall back to running
    // inference straight off the canvas, which needs no playback at all
    let source = video;
    try {
      await video.play();
      await note('VIDEO PLAYING');
    } catch (e) {
      source = canvas;
      await note('VIDEO PLAY REFUSED (no gesture in probe) - DETECTING ON CANVAS', e?.name);
    }
    const { FilesetResolver, HandLandmarker } = await import('/assets/mediapipe/vision_bundle.mjs');
    await note('MODULE IMPORTED');
    const simd = await (FilesetResolver.isSimdSupported?.() ?? 'unknown');
    await note('SIMD SUPPORTED', String(simd));
    for (const variant of ['vision_wasm_internal', 'vision_wasm_nosimd_internal']) {
      try {
        const r = await fetch(`/assets/mediapipe/wasm/${variant}.js`);
        const head = (await r.text()).slice(0, 30).replace(/\n/g, ' ');
        await note(`LOADER ${variant}`, `${r.status} · "${head}"`);
      } catch (e) { await note(`LOADER ${variant}`, `fetch failed ${e?.name}`); }
    }
    // reproduce the engine's own loader injection (Wo) under observation:
    // headers, script-tag events, runtime errors, resulting globals
    {
      const r = await fetch('/assets/mediapipe/wasm/vision_wasm_internal.js');
      const headers = [...r.headers.entries()].map(([k, v]) => `${k}=${v}`).join(' ');
      await note('LOADER HEADERS', headers || '(none exposed)');
      // the exact URL shape the resolver builds from a trailing-slash base:
      const doubled = await fetch('/assets/mediapipe/wasm//vision_wasm_internal.js');
      const doubledHead = (await doubled.text()).slice(0, 30).replace(/\n/g, ' ');
      await note('DOUBLE-SLASH LOADER URL',
        `${doubled.status} type=${doubled.headers.get('content-type')} · "${doubledHead}"`);
    }
    const vision = await FilesetResolver.forVisionTasks('/assets/mediapipe/wasm');
    await note('WASM RESOLVER READY');
    const res = await fetch('/assets/mediapipe/hand_landmarker.task');
    const modelAssetBuffer = new Uint8Array(await res.arrayBuffer());
    await note('MODEL FETCHED', `${modelAssetBuffer.byteLength} bytes`);
    const options = delegate => HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetBuffer, delegate },
      runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.60, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.50,
    });
    let landmarker, gpu = 'not tried';
    try { landmarker = await options('GPU'); gpu = 'ready'; await note('GPU DELEGATE READY'); }
    catch (e) {
      gpu = `failed ${e?.name}`; await note('GPU DELEGATE FAILED', String(e?.message).slice(0, 120));
      landmarker = await options('CPU'); await note('CPU FALLBACK READY');
    }
    let inferences = 0, hands = 0;
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 33));
      const t = performance.now();
      const result = landmarker.detectForVideo(source, t);
      inferences++;
      if (result?.landmarks?.length) hands++;
      if (inferences === 1) await note('FIRST INFERENCE COMPLETED', `${Math.round(performance.now() - t)}ms`);
      if (inferences === 2) await note('SECOND INFERENCE COMPLETED');
      if (inferences === 10) await note('TEN INFERENCES COMPLETED');
    }
    await note('SIXTY INFERENCES COMPLETED', `hands=${hands} gpu=${gpu}`);
    await note('VERDICT', 'PIPELINE READY · NO HAND EXPECTED');
  } catch (e) {
    lines.push(`FAIL ${e?.name || 'Error'}: ${String(e?.message || e).slice(0, 200)}`);
    await save();
  }
})();
