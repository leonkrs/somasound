# SOMA — Handoff (2026-07-21)

Branch `feat/performance-flow`, pushed to `origin` (github.com/echofield/somasound).
HEAD = `af2d722`. Full JS suite green: `node --test tests/*.test.mjs` → 145 pass.
Commit as **Martial FOE**, no AI trailer. Pushing is now OK (operator authorized it).

## Environment
- `cargo` is at `C:\Users\echof\.cargo\bin` (NOT on default PATH — prepend it).
- Dev window (live, hot-reload, no reinstall): `npm run desktop:dev` — but do NOT pipe
  through `tail` (the pipe kills the frontend server; port 1420 orphans the window).
  If 1420 is EADDRINUSE, kill the stray listener (was a leftover `python`), relaunch.
- Installer: `npm run desktop:build:windows` → `src-tauri/target/release/bundle/nsis/SOMA Studio_0.1.0_x64-setup.exe`.
  In-place replace, no manual uninstall. Version still 0.1.0 (bump if you want distinct installs).
- Preview (browser, port 8094 via serve.py) is **headless/hidden** → `requestAnimationFrame`
  is suspended, so you can verify DOM/console/network but CANNOT screenshot animated canvas.
- GOTCHA: Codex's writer mangles non-ASCII (· ← → °) to `?`. After any Codex file, `grep -c '?'` and repair.

## DONE this session (all committed + pushed)
- Engine 2.3.0 audible identity: distinct voices (WAVE_MAKEUP + lifted APERTURE floor), a
  moving handmade reverb (pre-delay + modulated wet + longer tail), carrier-locked AIGU shimmer.
  Tests: `tests/voice-spectrum.test.mjs`, `tests/chamber.test.mjs`.
- MOOD (standalone authored-room page) built, reviewed, then **PAUSED**: `FEATURE_DEFAULTS.mood=false`
  in `src/features.js` (page + code kept in history). Its visual became the SPECIMEN lens.
- **ROOM INTENTIONS** library category (`src/library.js`): 6 composed scenes = `kind:'compose'`
  with `config.ambience` (stacked field recordings) + `chamber`. Same proven path as NATURAL
  FIELDS, no new engine code. IP inventory: `assets/bank/manifest.json` (34 rights-clean sources),
  `assets/chambers/` (glass=metallic, deep, grain, shimmer). To add a scene: append to a category
  array; spec auto-derives via `specFromCompose`.
- Escape closes any bottom drawer (`closeAnyDrawer` in `main.js`).
- CYMATICS verified real (reads live voices incl. MIDI; Chladni geometry; analyser-driven).
- **PLAY-first pass** (the flow work):
  - Instant play: a played note (AZERTY PLAY key or hardware MIDI) auto-engages + updates the
    transport (`ensureEngaged` in main.js; `midi.js` gained an `onEngage` callback).
  - Free-running CLICK: metronome at `suite.bpm` when engaged + `suite.click` + `!audio.suiteActive`
    (in the `loop()` render loop, `metroAccum`). A running suite still ticks its own clock (main.js:172).
  - MASTER section (was TRANSPOSE, `controls.js`): OUTPUT (`audio.setMasterLevel`, post-analyser
    node `masterOut`) · general pitch (existing) · BALANCE (`audio.setBalance`, synth vs source
    sub-buses `synthBus`/`sourceBus` split before `sum`).

## NEXT: the LOOPER (operator's spec: "record one loop, another, another — stack them")
Live layering, NOT a timeline editor (capture-never-edit law holds). Design:
- Reuse the TAPE capture pattern in `audio.js` (`startTape`/`stopTape`: ScriptProcessor taps
  `nodes.limiter`, accumulates PCM → AudioBuffer). Add parallel looper methods so it doesn't
  fight TAPE state:
  - `looperArm()`: if recording → bank the loop; else → start a capture.
  - `_loopStart()`: ScriptProcessor on `nodes.limiter` → mute sink; grab PCM.
  - `_loopStop()`: assemble buffer; `BufferSource{loop:true}` → gain → **`ctx.destination` directly**.
    (Direct-to-destination is deliberate: loops bypass the limiter/analyser so the NEXT capture
    stays clean and independent — layers don't cumulatively re-record each other.)
  - `looperClear()`: stop all loop sources, empty `this._loops`.
  - getters `looperRecording`, `looperCount`.
- UI: add a `<button id="loop">◉ LOOP</button>` in `index.html` right after the TAPE button
  (line ~129), and a handler in `main.js` mirroring the tape handler (`tapeBtn`, ~line 1602):
  click toggles record/bank, label shows `◉ LOOP` / `● REC` / `LOOP·N`. Add a clear affordance
  (Shift+click, or a small CLEAR). Loops land in time because the CLICK/BPM now exists.
- Lock loop length to the BPM/click if easy (first pass sets length, or quantise to bars).
- Caveat: loops-to-destination bypass MASTER output + limiter and won't show in the visuals —
  acceptable for v1; note it or route through a post-analyser looper bus later.

## Still deferred (from the original 15-point audit — operator's call, not blockers)
Spatial DSP (#3 — distance filtering/HRTF), node *dialogue* (#5 — inter-node coupling),
SUB decision (#8), Spectrum sculptor discoverability (#10). Latent bug: `applyPerf` writes
`chamberGain` raw instead of via `wetGain()` (audio.js ~1249,1270) — more audible now.
