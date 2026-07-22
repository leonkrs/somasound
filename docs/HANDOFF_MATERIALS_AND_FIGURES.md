# SOMA — Handoff (2026-07-23)

**`feat/performance-flow` is merged into `main`** (`3c100d2`, a `--no-ff` merge of
97 commits) and pushed. The two branches are level; new work starts from `main`.
App **0.1.1** · engine **SM-01 2.3.0** (hash `ec828b4d`) · recipe **v1**.
Full suite: `node --test tests/*.test.mjs` → **204 pass**.
Commit as **Mars `<echofield@outlook.fr>`**, no AI trailer. Pushing is authorised.

### Deployment reality, checked 2026-07-23
Earlier notes said main deploys to Vercel prod. **No Vercel project exists under
the `recursive-100` team**, and the GitHub repo is **private**. So merging to main
publishes nothing today — the exposure that `.vercelignore` guards against is
*future*, not current. Keep the guard: it is exactly what gets forgotten on the
day the domain and Vercel go up. Re-check the deploy wiring before launch rather
than trusting either that note or this one.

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

## NEXT: Materials & Figures
Read **`docs/FIGURE_KERNEL.md`** (the event model) and **`docs/VERSION_CONTRACT.md`** (the migration law) before writing code. Both are approved and load-bearing.

Stages 1, 2, 2.5 and **3 are done**. The engine is still **SM-01 2.3.0 / `ec828b4d`** — creating materials is correctly not a bump.

### PROPHET II is the BRIGHT family (operator's call, 2026-07-22)
DARK is not used. Questions 2 and 3 of the old audition list (is DARK distinct;
does the bloom transform) died with that decision. C4 is kept, C6 stays deferred.

### ⚠ Correction: BRIGHT DOES have a C4 anchor
The previous note — *"the BRIGHT family has no C4 anchor, HAUTMED2 measures C3"* —
was **wrong, and it was an autocorrelation octave error.** Goertzel partial
magnitudes on `PROPHET_HAUTMED2_NEW.wav`:

    131 Hz  −83.5 dB   (nothing)      262 Hz  −1.2 dB      523 Hz  0.0 dB

A note has no fundamental 83 dB under its own partials. BRIGHT is bright enough
that the 2nd harmonic slightly exceeds the fundamental, so the period correlates
just as well at 2T. Control: true-C5 `AIGU2` reads −87.4 dB at 262 Hz, i.e.
genuinely absent. Range-constrained autocorrelation returns **261.80 Hz, +1
cent, confidence 0.99** — the highest in the family. *When a fundamental looks
an octave off, check the partials before believing it.*

### The register maps as shipped (`src/engine/material.js`)
Unlike DARK, **BRIGHT is essentially in tune** — 0 to +2 cents across the family,
so nothing "runs sharp" here.

    PROPHET II (BRIGHT)  C1 32.70 · C2 65.46 · C3 130.83 · C4 261.80 · C5 523.88
    STEINWAY LITE        C2 65.65 · C3 131.19 · C4 262.46 · C5 524.30

With C4 present, no pitch in C1–C5 is stretched more than **5.97 semitones** —
bounded by a tritone, pinned by a test. Prophet I keeps its **declared** values
and is pinned separately: re-measuring it would silently re-pitch every sealed
moment. Excluded: **NOISE** (unpitched, conf 0.57) · **LONGBASSE** (periodicity
collapses) · **LONGAIGU** (redundant with AIGU). C6 deferred (1.7 % → 0.7 %).

**Steinway loudness:** align the *onset*, never whole-file RMS. `C2 −1.9 · C3 −2.2 · C4 0 · C5 +2.2 dB` (60 % of the delta, so the natural 13 dB register decay survives). **C5 is the register that disappears.** These live as `trimDb` in the register map, not baked into the files.

🚫 **STEINWAY LITE IS DEVELOPMENT-ONLY. It must not ship in a commercial
release** until its commercial-use and attribution rights are verified, or its
samples are replaced. The files are University of Iowa Electronic Music Studios
recordings; that library is widely treated as free to use, but "widely treated
as" is not a licence, the bank manifest claims to be rights-clean, and SOMA is
about to be sold. This gates the Sunday Stripe link, not Stage 4 — build against
the material freely, just do not put it in a build anyone pays for.

### Loops: built per register, and the player must clamp them
The 60 s pads loop. Two constructions were built for every anchor — a straight
cut, and an equal-power crossfade where the wrap is a real continuation — and
**the one that measured better was kept**, because neither wins everywhere.
Seam quality as the wrap delta over the median sample motion in the 100 ms
around it (under ~3 is continuous):

    sub 3.08→0.31 · basse 17.47→2.52 · hautmed 8.61→0.05   (crossfade kept)
    basmed 1.21 · aigu 0.11                                (straight kept)

Also: **Vorbis decodes long.** Chrome returns up to 960 samples past the encoded
end, and looping through that padding breaks the seam (75th percentile vs 22nd
when clamped). New pads therefore carry `loopSeconds` and consumers must set
`loopEnd` from it, never from `buffer.duration`.

> 🔒 **PROPHET I IS EXCLUDED FROM THAT FIX — engine contract, not preference.**
> An earlier version of this pass clamped `loopEnd` in `setProphetReal`, which
> reads `PROPHET_PADS` and therefore touches **Prophet I only**. That is a real
> bug fix *and* an audible change to how moments sealed under SM-01 2.3.0
> reproduce. A fix that alters existing reproduction is still an alteration.
> Reverted: Prophet I loops the whole decoded buffer exactly as it always has.
> The corrected value lives on as `loopSecondsDeferred: 60` so it is not
> rediscovered, and two tests pin the split. Note the clamp never benefited
> Prophet II — nothing plays it through that path yet.

### Deferred to the next engine boundary
When `ENGINE_VERSION` next moves (2.4.0, at the first sealed `material`/`figure`):
- **clamp Prophet I's loop** to `loopSecondsDeferred` (60 s) in `setProphetReal`,
  and drop the field in favour of a plain `loopSeconds`;
- consider the same clamp for the ambience path (`audio.js:972`), which loops
  whole buffers for every field layer including `prophet_*` — same class of
  defect, same reason for waiting.
Declare it in the changelog for that bump. Do not slip it in earlier.

### What "verified" means for these materials
Verified: the files **load, decode, route and carry the spectral identity that
was measured** — `prophet2_hautmed` sounds a fundamental at 262 Hz with nothing
at 131 Hz, through the app's own chain. That is an identity check, not an
aesthetic one. **Whether PROPHET II is musically right, whether the bloom
transforms rather than stacks, and whether the seams are inaudible in practice
remain human listening decisions and are not settled by any measurement here.**

### Stage order (approved)
1. ~~engine-version audit~~ ✔ 2. ~~fundamentals~~ ✔ 3. ~~create PROPHET II + STEINWAY LITE~~ ✔ 4. explicit `when` scheduling 5. generalise the Arranger into a pure deterministic Figure generator 6. consume it from both the live lookahead scheduler and the offline renderer 7. STILL → PULSE → MURMUR 8. MURMUR I 9. minimum Library surface.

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
