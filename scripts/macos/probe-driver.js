// SOMA — macOS WKWebView diagnostic driver.
//
// Injected by wkprobe.swift once the frontend has loaded. Exercises the real
// engine through the operator console (window.SOMA) and reports observed
// facts — never expectations — as JSON lines over the probe bridge.
//
// The measurements lean on the engine's own analyser (master → analyser →
// limiter), so "sounds" always means signal actually present on the master
// path, not a UI state.

(async () => {
  const post = (m) => {
    try { webkit.messageHandlers.probe.postMessage(JSON.stringify(m)); }
    catch (e) { /* host gone — nothing left to report to */ }
  };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const round = (v, p = 5) => (typeof v === 'number' && isFinite(v)) ? Number(v.toFixed(p)) : v;

  const fatal = (where, error) => {
    post({ type: 'fatal', where, error: String(error && error.message || error) });
  };

  try {
    // ── 0 · environment ───────────────────────────────────────────────────
    post({
      type: 'env',
      href: location.href,
      protocol: location.protocol,
      origin: location.origin,
      isSecureContext: window.isSecureContext,
      mediaDevices: typeof navigator.mediaDevices,
      getUserMedia: typeof navigator.mediaDevices?.getUserMedia,
      webMIDI: typeof navigator.requestMIDIAccess,
      devicePixelRatio: window.devicePixelRatio,
      userAgent: navigator.userAgent,
      colorMix: CSS.supports('color', 'color-mix(in srgb, red, blue)'),
      accentColor: CSS.supports('accent-color', 'red'),
      backdropFilter: CSS.supports('backdrop-filter', 'blur(2px)') ||
                      CSS.supports('-webkit-backdrop-filter', 'blur(2px)'),
      bootErrors: (window.__PROBE_ERRORS || []).slice(0, 10),
    });

    // ── 1 · boot ──────────────────────────────────────────────────────────
    const t0 = Date.now();
    while (!(window.__somatoneBooted && window.SOMA)) {
      if (Date.now() - t0 > 30000) return fatal('boot', 'frontend never booted');
      await sleep(100);
    }
    const soma = window.SOMA;
    const audio = soma.audio;
    post({ type: 'boot', ms: Date.now() - t0, bootErrors: (window.__PROBE_ERRORS || []).slice(0, 10) });

    // ── 2 · engage (the product's own audio gate) ─────────────────────────
    audio.engage();
    await sleep(1500);
    const ctx = audio.ctx;
    const tA = ctx.currentTime;
    await sleep(500);
    const tB = ctx.currentTime;
    post({
      type: 'engage',
      engaged: !!audio.engaged,
      state: ctx.state,
      sampleRate: ctx.sampleRate,
      clockAdvanced: round(tB - tA, 3),
      scriptProcessor: typeof ctx.createScriptProcessor,
    });

    // Master-path level meter: the engine's own analyser.
    const analyser = audio.nodes.analyser;
    const buf = new Float32Array(analyser.fftSize);
    async function level(ms = 500, step = 50) {
      let peak = 0, acc = 0, n = 0;
      const end = Date.now() + ms;
      while (Date.now() < end) {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = buf[i];
          sum += v * v;
          const a = Math.abs(v);
          if (a > peak) peak = a;
        }
        acc += Math.sqrt(sum / buf.length);
        n++;
        await sleep(step);
      }
      return { rms: round(acc / Math.max(1, n)), peak: round(peak) };
    }

    post({ type: 'bed-after-engage', ...(await level(700)) });

    // ── 3 · decode sweep — every shipped audio asset, on the live context ──
    const assets = window.__PROBE_ASSETS || [];
    const results = [];
    const decodeOne = async (rel) => {
      try {
        const res = await fetch(rel);
        if (!res.ok) return { path: rel, ok: false, err: 'http-' + res.status };
        const bytes = await res.arrayBuffer();
        const decoded = await Promise.race([
          ctx.decodeAudioData(bytes.slice(0)),
          sleep(20000).then(() => { throw new Error('decode-timeout'); }),
        ]);
        return {
          path: rel, ok: true, bytes: bytes.byteLength,
          duration: round(decoded.duration, 3),
          channels: decoded.numberOfChannels,
          sampleRate: decoded.sampleRate,
        };
      } catch (e) {
        return { path: rel, ok: false, err: String(e && (e.name || e.message) || e) };
      }
    };
    for (let i = 0; i < assets.length; i += 4) {
      const chunk = await Promise.all(assets.slice(i, i + 4).map(decodeOne));
      results.push(...chunk);
    }
    const failed = results.filter(r => !r.ok);
    const byExt = {};
    for (const r of results) {
      const ext = r.path.split('.').pop().toLowerCase();
      byExt[ext] = byExt[ext] || { ok: 0, fail: 0 };
      byExt[ext][r.ok ? 'ok' : 'fail']++;
    }
    post({ type: 'decode-sweep', total: results.length, failed: failed.length, byExt, failures: failed });

    // Non-silence proof: render the first successfully decoded ogg offline.
    const firstOgg = results.find(r => r.ok && r.path.endsWith('.ogg'));
    if (firstOgg) {
      const bytes = await (await fetch(firstOgg.path)).arrayBuffer();
      const decoded = await ctx.decodeAudioData(bytes.slice(0));
      const secs = Math.min(2, decoded.duration);
      const off = new OfflineAudioContext(decoded.numberOfChannels, Math.ceil(decoded.sampleRate * secs), decoded.sampleRate);
      const src = off.createBufferSource();
      src.buffer = decoded;
      src.connect(off.destination);
      src.start();
      const rendered = await off.startRendering();
      const d = rendered.getChannelData(0);
      let peak = 0, sum = 0;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; }
      post({
        type: 'offline-render', asset: firstOgg.path,
        rms: round(Math.sqrt(sum / d.length)), peak: round(peak),
      });
    }

    // ── 4 · PLAYED — every declared instrument through the real note path ──
    const played = soma.play.list();
    const playedResults = [];
    for (const inst of played) {
      if (!inst.playable) { playedResults.push({ id: inst.id, playable: false }); continue; }
      const r = soma.play.set(inst.id);
      await sleep(150);
      audio.midiNoteOn(69, 0.8);
      const held = await level(400, 40);
      audio.midiNoteOff(69);
      await sleep(250);
      playedResults.push({ id: inst.id, setOk: !!(r && r.ok), ...held });
    }
    // hanging-voice check: everything off, the field settles back to the bed
    await sleep(1200);
    const settled = await level(500);
    post({ type: 'played', instruments: playedResults, settledAfter: settled });

    // ── 5 · FREEZE — FREE capture, layer audibility, undo ─────────────────
    audio.freezeMode = 'free';
    audio.midiNoteOn(64, 0.8); // guarantee live material during the capture
    await sleep(120);
    audio.looperArm();
    const recStarted = !!audio.looperRecording;
    await sleep(1600);
    audio.looperArm(); // close the take
    audio.midiNoteOff(64);
    await sleep(300);
    const freeCount = audio.looperCount;
    let freeLayer = null;
    if (freeCount > 0 && audio._loops && audio._loops[0]?.src?.buffer) {
      const b = audio._loops[0].src.buffer;
      const d = b.getChannelData(0);
      let peak = 0, sum = 0;
      const stride = Math.max(1, Math.floor(d.length / 48000));
      let n = 0;
      for (let i = 0; i < d.length; i += stride) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; n++; }
      freeLayer = { duration: round(b.duration, 3), channels: b.numberOfChannels, rms: round(Math.sqrt(sum / n)), peak: round(peak) };
    }
    const masterWithLayer = await level(500);
    audio.looperUndo();
    await sleep(200);
    post({
      type: 'freeze-free', recStarted, layers: freeCount, layer: freeLayer,
      masterWithLayer, layersAfterUndo: audio.looperCount,
    });

    // ── 6 · FREEZE — LOCK capture closes on the bar line, not the press ───
    audio.freezeMode = 'lock';
    const BAR = 2.0;
    audio.midiNoteOn(67, 0.8);
    audio.looperArm(BAR);            // one bar of count-in, then the window
    await sleep((BAR + 1.2) * 1000); // press lands mid-bar
    audio.looperArm();               // requests close on the next bar line
    const closeRequestedAt = ctx.currentTime;
    // the capture closes itself; wait for it
    const tWait = Date.now();
    while (audio.looperRecording && Date.now() - tWait < (BAR + 2) * 1000) await sleep(100);
    audio.midiNoteOff(67);
    await sleep(300);
    let lockLayer = null;
    if (audio.looperCount > 0 && audio._loops[audio.looperCount - 1]?.src?.buffer) {
      const b = audio._loops[audio.looperCount - 1].src.buffer;
      lockLayer = { duration: round(b.duration, 3), barMultiple: round(b.duration / BAR, 3) };
    }
    post({
      type: 'freeze-lock', bar: BAR, stillRecording: audio.looperRecording,
      layers: audio.looperCount, layer: lockLayer,
      closedAfterPress: round(ctx.currentTime - closeRequestedAt, 3),
    });
    audio.looperClear();
    audio.freezeMode = 'free';
    await sleep(200);

    // ── 7 · suspend / resume — the interruption path ──────────────────────
    await ctx.suspend();
    const suspendedState = ctx.state;
    await sleep(400);
    await ctx.resume();
    await sleep(600);
    const resumedLevel = await level(500);
    post({
      type: 'suspend-resume', suspendedState, resumedState: ctx.state,
      resumedLevel, layersStillClear: audio.looperCount,
    });

    // ── 8 · persistence primitives ────────────────────────────────────────
    let storageOk = false;
    try {
      localStorage.setItem('somatone.probe', 'x');
      storageOk = localStorage.getItem('somatone.probe') === 'x';
      localStorage.removeItem('somatone.probe');
    } catch (e) { /* reported below as false */ }
    post({ type: 'storage', localStorage: storageOk });

    post({ type: 'done', errors: (window.__PROBE_ERRORS || []).slice(0, 20) });
  } catch (e) {
    fatal('driver', e);
  }
})();
// evaluateJavaScript needs a serialisable completion value, not the Promise.
true;
