# SOMA — Handoff (2026-07-22)

Branch `feat/performance-flow`, pushed to `origin` (github.com/echofield/somasound).
App **0.1.1** · engine **SM-01 2.3.0** (hash `ec828b4d`) · recipe **v1**.
Full suite: `node --test tests/*.test.mjs` → **168 pass**.
Commit as **Martial FOE**, no AI trailer. Pushing is authorised.

## Environment
- `cargo` lives at `C:\Users\echof\.cargo\bin` — **not on PATH**, prepend it.
- Installer: `npm run desktop:build:windows` → `src-tauri/target/release/bundle/nsis/SOMA Studio_0.1.1_x64-setup.exe`. In-place upgrade; keeps bank/sessions.
- Live window: `npm run desktop:dev`. Do **not** pipe through `tail` (kills the frontend server, orphans port 1420).
- Browser: `python serve.py 8094` (or 8093), or `npm run desktop:serve` on 1420.
  **Correction (2026-07-22): the preview pane DOES run rAF.** It still reports
  `visibilityState:"hidden"`, but measured 247 frames in 1.5 s (~165 fps, uncapped).
  The earlier "0 rAF frames" note was wrong and cost a session's worth of doubt —
  canvas work *can* be observed and screenshotted in the preview pane. `window.SOMA`
  exposes `audio`, `freeze`, `spine`, `captureRecipe` and more, so a canvas can be
  driven and read back with `getImageData` without touching the desktop build.
- ffmpeg **and** ffprobe are available.

## What this session built (all pushed)
`5e5d428` THE SPINE · `5676c11` PLAYED level + in-key keys · `d3ba323` VOICE/FIELD + findable takes · `efe598b` FREEZE wired · `2e1543b` record state/octave/432 · `a0b2e5a` kernel spec · `cf662a4` FREEZE routing · `02c2752` FREE/LOCK + guarded CLEAR · `886e1e1` version-contract tests · `a949305` desktop layout.

**The grammar.** TOP measures, BOTTOM governs. Masthead is emergent-only; the bottom is a 5-block SPINE (STATE · PULSE · TUNE · MIX · CAPTURE), each opening a drawer upward. PULSE (clock) is deliberately *not* BEAT (binaural, still in VOICES).

**FREEZE is complete and frozen.** Do not add looper features except regressions. Live signal collects on `liveBus` (where the capture tap listens); frozen layers return on `freezeBus`; both rejoin at `master`, so engage/standby, the analyser, OUTPUT and the limiter govern live and frozen alike. FREE keeps independent lengths and drift; LOCK arms to the next bar line and the first locked layer sets an N-bar cycle. `W` freezes, `X` undoes, `Shift+X` **held 900 ms** clears. All route through `SOMA.freeze.{arm,undo,clear}` for future MIDI pedals.

## ~~THE ONE THING NEVER VERIFIED~~ — ✔ VERIFIED 2026-07-22
✅ **The CAPTURE concentric rings work.** Observed in the preview pane (which runs
rAF after all — see Environment). Method, so it need never be re-derived:

    SOMA.audio.engage() → SOMA.freeze.arm() ×2 per layer → click #spine-capture
    → getImageData on #freeze-rings, twice, ~500 ms apart

Evidence: `looperLayers()` phase advances monotonically and wraps
(0.963→0.143), and the two layers advance at rates matching their own durations
(0.180/0.4 s for 2.219 s, 0.276/0.4 s for 1.451 s) — the cycles are genuinely
independent. The canvas paints 673 lit pixels and the pixel signature changes
between frames: the mark travels. Screenshots confirm nested rings, the amber
elapsed arc, the travelling mark and the layer count in the centre.

**Cosmetic, unfixed:** `#freeze-rings` is the only canvas that skips DPR scaling
(the sweep at `main.js:203-221` covers `aperture`, the lens canvases and `scope`
but not this one), so the rings read soft next to the scope. The rings also use
only a ~96 px circle inside a 272 px canvas, leaving the box looking empty either
side. Both are design calls, not bugs.

## NEXT: Materials & Figures — approved, specced, not started
Read **`docs/FIGURE_KERNEL.md`** (the event model) and **`docs/VERSION_CONTRACT.md`** (the migration law) before writing code. Both are approved and load-bearing.

Stage 1 (version audit) and Stage 2 (fundamentals) are **done**. Stage 2.5 (auditions) is **rendered and awaiting the operator's ears**.

### Blocked on listening — do not integrate any sample until these return
Auditions are in the session scratchpad `auditions/` (10 files, shared phrase, SOMA's own `glass` IR, −20 LUFS). Regenerate with `mkaudition.mjs` if lost.
1. **DARK or BRIGHT** — which is PROPHET II?
2. Is DARK distinct from Prophet I *musically*? (Objectively it is: Prophet I is 96.3 % in 120–400 Hz; DARK is 64.7 % in 400 Hz–1.2 kHz.)
3. Does the bloom transform, or merely stack?
4. C4 — measured evidence says **keep it**: without it, 4.2 % of energy lands in 1.2–3.5 kHz as stretch artifact; with it, 0 %.
5. C6 — evidence says **defer**: only 1.7 % → 0.7 %.

### Measured fundamentals (use these, not the ideal C)
Both instruments run sharp. **Store the measured Hz in the register map** so `playbackRate = target / measured` self-corrects. *(Prophet I's `PROPHET_PADS` stores idealised values — correct for Prophet I, do not touch.)*

    PROPHET II DARK   SUB 32.71(C1) · BASSE 65.41(C2) · BASMED 130.88(C3)
                      HAUTMED 262.59(C4) · AIGU 524.83(C5)
    STEINWAY LITE     C2 65.65 · C3 131.19 · C4 262.46 · C5 524.30 · (C6 1052.61)

Excluded: **NOISE** (unpitched, conf 0.57) · **LONGBASSE** (periodicity collapses mid-file) · **LONGAIGU** (redundant with AIGU). The **BRIGHT family has no C4 anchor** — HAUTMED2 measures C3, not C4.

**Steinway loudness:** align the *onset*, never whole-file RMS. Applied compensation `C2 −1.9 · C3 −2.2 · C4 0 · C5 +2.2 · C6 +2.2 dB` (60 % of the delta, so the natural 13 dB register decay survives). **C5 is the register that disappears** — lowest onset and fastest decay.

### Stage order (approved)
1. ~~engine-version audit~~ ✔ 2. ~~fundamentals~~ ✔ 3. create PROPHET II + STEINWAY LITE 4. explicit `when` scheduling 5. generalise the Arranger into a pure deterministic Figure generator 6. consume it from both the live lookahead scheduler and the offline renderer 7. STILL → PULSE → MURMUR 8. MURMUR I 9. minimum Library surface.

**Bump `ENGINE_VERSION` to 2.4.0 only at the commit where `material`/`figure` first enter `captureRecipe()`** — and ship the conditional legacy door in that same commit. Legacy acceptance requires the `ec828b4d` hash **and** a genuinely v1 recipe with no material/figure/body/room/form; normalise in memory to `material=none, figure=STILL`; refuse malformed legacy-hash Moments bearing v2 behaviour; **never rewrite a stored Moment on opening.** `tests/fixtures/moment-sm01-2.3.0.json` is the golden baseline — **never regenerate it**.

## Audited, specified, NOT implemented
- **FIGURE PRESENCE** — the figure is inaudible because it plays only when `suiteActive` (so always under the loudest element, ~19 dB down), has a 30 ms attack, a triangle wave with almost no harmonics, and `dur = interval × 2 × gate` → **notes overlap by 80 %**, leaving no gaps. Proposed TRACE (≡ today exactly) / PRESENT / FORWARD combining level, attack, gate, accent, a duck, and bloom. ⚠ **The duck must not reuse `applyPerf`'s `gateDip`** — that dips `sum`, which contains the figure itself. Keep it **live-only until recipe-v2**, then default absent → `trace`.
- **DAY LAB — DROPPED (operator's call, 2026-07-22). Do not pick this up.** NIGHT LAB is the instrument's look, not a default awaiting an alternative. The audit is kept only so the decision is not re-litigated: 26 colour literals, 14 tokenised; blockers were 6 × `rgba(20,18,24,…)` modal scrims (which would stay black on paper), 4 hard-coded hex in `@keyframes`, and `--glow`/`--shadow`. The real cost was never the tokens — the six semantic accents are tuned against `#141218` and would each need a darker day variant. ~60–80 lines of design work for no musical return. If it ever returns, it is a Fable job, not an Opus one.

## Known and unfixed
- `applyPerf` writes `chamberGain` raw instead of via `wetGain()` (audio.js, ~line 1249/1270) — flagged two sessions ago, still open, more audible since 2.3.0.
- FREEZE uses the deprecated `ScriptProcessor` (works fine).
- Loops are excluded from offline mix/stems and never serialized — deliberate.

## Parked ideas
Landing/splash screen with load time (operator asked) · camera self-view · instrument selection · arpeggiator intensity · scale/chaos modes · BRIGHT family as a second material · LONGBASSE/NOISE as textures.

## The commercial arc
**Thu** Mac port of this frozen tree — compatibility only, no redesign; the macOS bundle must be built on a Mac. **Sat** licence keys: generate the Ed25519 keypair on the operator's own machine, embed only the public key, lift the signing leaf (canonicalize + verify) from `symione-pay/` on `feat/template-01-verified-handover` — **not** the stale `symi-one/` — and copy it, never depend on `@symione/sdk`. **Sun** domain + Vercel + Stripe payment link, manual fulfilment for the first buyers.

> SOMA v1 = an offline instrument, unlocked by a signed personal licence, up to three machines, no account.
