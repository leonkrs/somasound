# SESSION_B_BRIEF.md — PERCEPTION + PERFORMANCE
**Executor: Codex · Contract: SOMA_CONTRACT.md v1.1.0 (read-only law)**

## Mandate
You own what SOMA perceives and how it performs: the HANDMADE gesture language, the SPECIMEN live renderer, and the CYMATICS laboratory. You **consume** field state and **never write it**: no direct mutation of `FieldState`, no writes to `session/*`, `arrival/*`, or storage — everything you influence flows through `intent/param` and `gesture/recognized` events. This is a review-blocking rule, not a style preference.

Read the contract fully before writing code. Contract wins over this brief. Unspecified → smallest implementation satisfying acceptance, flagged `// CONTRACT-GAP:`.

## Non-goals (owned by Session A — do not touch)
State store, audio graph, persistence, entrance/rail, truth footer internals (you consume the component), BREATH, FIELD, session/seal logic, SpecimenRecipe derivation.

---

## P0 — Gesture pipeline + four-layer feedback
1. Hand tracking (MediaPipe Hands) → `gesture/frame` events. Recognition for all 8 glyphs of Grammar 1.0 (§9): MOVE, PINCH, FIST, OPEN, SWIPE, TURN, UNION, DIVIDE. Confidence per frame; hysteresis so glyphs don't flicker.
2. **Four-layer feedback, always visible while a hand is tracked:** tracked hand · believed gesture · selected sonic object · changing parameter. Canonical readout: `PINCH 82% — VOICE 03 — HARMONIC APERTURE 0.42`. If confidence < threshold, say so (`UNCERTAIN — hold the shape`), never guess silently.
3. Bindings publish `intent/param` per the glyph table — FIST hold publishes a mark *request* intent (A decides and records; you do not write session data).
4. Station model from the current L·13 (home, stations ◆1–◆8, HOLD %) preserved and made legible: entering a station names it and its parameter space on screen.

**Accept when:** all 8 glyphs recognized with visible confidence; the feedback line never disappears mid-interaction; sound responds via intents only (verified: zero direct state writes in the diff); a FIST hold produces a mark request that A's store acknowledges.

## P1 — Codex panel + tutor études
1. **In-lens codex:** the Grammar 1.0 table rendered as a chart — glyph, name, one-line meaning, the notation mark. This is the mudra-chart moment; it should read as a plate from a manual, always one tap away.
2. **Tutor loop** for the first three glyphs (PINCH, FIST, OPEN): demonstration (ghost hand performs) → trace (student copies over the ghost) → recognition (SOMA confirms) → exercise (one sonic task). Étude 01–03:
   - É·01 — PINCH: bring APERTURE to 2600 Hz and hold within Q 1.4 for 8 s.
   - É·02 — FIST: shape a state, seal it with a held fist, release with OPEN at home.
   - É·03 — phrase: PINCH → TURN → FIST, one continuous gesture sentence.
3. Progress state kept locally in your module and *reported* via intent for A to persist — you do not touch storage.
4. Language care per contract: SOMA's grammar is its own ergonomic language; any mudra/sign vocabulary appears only as credited `TRADITION` reference in the codex, never silently absorbed.

**Accept when:** a newcomer can complete É·01–É·03 unassisted; ghost-hand demonstration plays; recognition confirms each stage; completion reported via intent.

## P2 — SPECIMEN live renderer
1. Consume `SpecimenRecipe` (from A, §8) + live `audio/spectrum`. Base geometry deterministic from recipe (seed → same body every time); live deformation continuous from spectral bins with smoothing/inertia — the specimen breathes, it never pops or regenerates.
2. Mapping per §8: limbs = voices, surface tension = consonance, volume = amplitude, idle breathing = breath clock, scars = transients, color temperature = centroid, mutation amount = cycle chaos.
3. Same renderer serves live view (current field) and sealed view (a loaded recipe) — the "living sonic object" a client receives.
4. **Refuse-on-mismatch (v1.1.0):** a recipe whose `engine.hash` differs from the running engine renders an explicit refusal state (the specimen is not reproducible here — re-seal on the author's engine), never a best-effort divergent body. A gives you the mismatch; you show it.

**Accept when:** two seals of the same recipe render identical bodies; changing the sound visibly and smoothly deforms the live specimen; loading a sealed specimen reproduces it; a foreign-engine recipe renders the refusal state, not a divergent body.

## P3 — CYMATICS three modes + mic
1. `REFERENCE` — deterministic plate model: geometry/material presets, single tone or **summed top-N partials** (fixes the "one stable frequency" flatness honestly). Frequency glide sweeps the modes.
2. `LIVE` — your mic capture module (getUserMedia → analyser → `audio/mic-spectrum`): detected peaks drive superposed modes. Play a real instrument, watch the plate.
3. `COMPARE` — modeled reference overlaid with live spectral composition; A/B between two sounds.
4. Status labels per §10: REFERENCE = `MODELED`, LIVE = `MEASURED + MODELED`, COMPARE = both. The measured spectrum is the root of truth, never the plate — reflect this in copy.

**Accept when:** all three modes run; a sustained instrument note produces a stable live pattern and a glide animates it; COMPARE overlays cleanly; footer statuses correct per mode.

## Working discipline
Small commits per criterion. Zero direct state writes — grep the diff for store mutation before every commit. Performance floor: tracking + render ≥ 30 fps on a mid laptop; degrade glow before degrading feedback legibility. Anything ambiguous: minimal implementation, `// CONTRACT-GAP:`, continue.
