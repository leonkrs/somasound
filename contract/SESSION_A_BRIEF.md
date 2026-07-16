# SESSION_A_BRIEF.md — SUBSTRATE + PRACTICE
**Executor: Claude Code (Opus) · Contract: SOMA_CONTRACT.md v1.1.0 (read-only law)**

## Mandate
You own the ground: state, audio graph, persistence, session objects, and the two practice doors (BREATH, FIELD). You are the **only writer** to `FieldState`, `session/*`, `arrival/*`, and storage. Session B runs in parallel and talks to you exclusively through `intent/param` and `gesture/recognized` events — apply them through the store, never let anything mutate state directly.

Read the contract fully before writing any code. Where this brief and the contract disagree, the contract wins. Where something is unspecified, choose the smallest implementation that satisfies the acceptance criteria and leave a `// CONTRACT-GAP:` comment for the strategy table.

## Non-goals (owned by Session B — do not touch)
Gesture tracking/recognition, HANDMADE lens internals, tutor/études, SPECIMEN live mesh renderer, CYMATICS modes and mic capture. You expose the seams; B plugs into them.

---

## P0 — Contract scaffolding
1. **State store** implementing the `FieldState` schema, single-writer, with `intent/param` application (validate target/param against schema; reject unknowns with a logged warning, never a crash).
2. **Event bus** with the exact topics and writer rights from contract §5. Enforce writer rights in dev mode (throw if a module publishes outside its rights).
3. **Truth-status footer** — one component, consumed by every lens. Data-driven from the lens registry (§3). Composite statuses render as ordered chips: `COMPOSED + TRADITION + MEASURED`.
4. **Entrance** — intention groups `PRACTICE / PLAY / SHAPE / OBSERVE / SEAL` as the front door; lens rail retained as secondary navigation. Remove L·06 MAGNETIC from the rail; add a `POLARITY` mode stub inside ORBITAL (toggle + poles selection wired to `orbital.polarity`, minimal behavior: coupling parameter nudges pole voices' pitch/pan toward or away from each other).
5. **Storage adapter** (`soma:*` keys per §11), A-only writer.
6. **File-ownership skeleton + migration audit.** Carve `/src/core` (store · bus · engine · persistence), `/src/ui/truth`, `/src/entrance`. Enumerate every current `audio.set*` / `setVoice` mutation site (`controls.js`, pandora, breath, chamber, the shipped HANDMADE) and route each through `intent/param` or exempt it explicitly with `// DIRECT-WRITE:` + reason. B-owned directories (`/src/gesture`, `/src/lenses/{handmade,cymatics}`, specimen live renderer) exist and compile in isolation — the seams B plugs into. This makes "single writer" real, not aspirational.

**Accept when:** all 12 lenses show a correct footer; entrance renders five groups; a synthetic `intent/param` event from console updates state and audio; MAGNETIC gone from rail; storage round-trips a session stub; the migration audit lists every mutation site with its disposition; B-owned directories are import-clean.

## P1 — BREATH protocol engine + VORTEX 01
1. Implement the `Protocol` object (§6) and a protocol engine driving `BreathClock`: phase state machine, `breath/phase` events, per-phase `ParamCurve` application against phasePos.
2. Protocol picker inside BREATH: Resonance · Long Exhale · Box · **Vortex 01** · Free. Ship VORTEX 01 exactly as specified in §6 (arrival 90 s → 4/1/6/1 pattern → harmonic walk every 4 breaths → 2 min integration with pacer hidden, field still responding → seal prompt).
3. Visual: current phase, target curve vs measured curve when mic available (`breath.measuredCurve`), drift as gentle offset — no failure scores, no red. Clear beginning, passage, completion.
4. Completion → seal flow (P3 pipeline; stub acceptable at P1 behind the same call).
5. Language discipline: describe ("guides an exhale-emphasized practice"), never claim ("activates the vagus nerve"). Copy strings reviewed against §1 forbidden class.

**Accept when:** a full VORTEX 01 séance runs end-to-end; sound audibly follows phase maps (brightness/width open on inhale, spectrum descends on exhale); harmonic center steps every 4 breaths; pacer vanishes at integration while the field keeps responding; session records cycles completed.

## P2 — FIELD arrivals + TRADITION overlay
1. Implement the three arrival types (§7). MEASURED: mic band-energy detector (region → spectral band table, sustained ≥ threshold for N s). PRACTICED: cycle counter per region. FELT: mark buttons — felt / opened / moved / nothing.
2. **Hard rule enforced in code:** the arrival announcer requires an evidence payload; there is no code path that fires an arrival without one.
3. TRADITION overlay: separate toggleable layer for meridian/element correspondences, visibly labeled `TRADITION`, with a credit line field in its data format (content to be authored with practitioners — ship the mechanism with 2–3 placeholder entries marked as such).
4. Somatic passage object: ordered region list + dwell prescription (e.g. sternum → throat → jaw → crown, three breaths each) runnable as a guided sequence; arrivals recorded per region into the session.
5. Visual direction (contained scope): move the figure toward anatomical-folio register — layered line work, canon lines, annotation labels. Do not let art block function; function ships first.

**Accept when:** each arrival type can be triggered and lands in the session with kind + evidence; overlay toggles and is labeled; a passage runs start to finish and produces a saved body map.

## P3 — Seal pipeline + persistence
1. `session/mark` → Mark with field snapshot + arrivals. Seal → derive `SpecimenRecipe` (§8, v1.1.0): **engine-pinned** — seed = hash(`engine.version` + `engine.hash` + voices ratios + chain + spatial + marks), reusing `src/engine/moment.js` (do not stand up a second hash). Plus spectral profile, limb count from voices, tension from consonance, centroid, transients, breath period. Deterministic against a pinned engine: same recipe + same engine → same seed → same parameters.
2. Persist sessions/specimens; reload reproduces the recipe exactly, and **refuses with an explicit mismatch** when the engine hash differs — never a silent divergent specimen. Expose recipe to B's renderer via `session/sealed` and a read API.
3. Bank surface: list of sealed specimens with load.

**Accept when:** seal → reload → identical recipe hash; B's renderer (or a stub consumer) receives the recipe and live spectrum.

## Working discipline
Small commits per criterion. No new dependencies without a one-line justification. Keep the existing sound engine's character — you are re-plumbing, not re-voicing. Anything ambiguous: implement minimal, flag `// CONTRACT-GAP:`, continue.
