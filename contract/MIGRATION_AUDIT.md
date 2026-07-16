# MIGRATION AUDIT — the single-writer gate

**Contract:** SOMA_CONTRACT.md v1.1.0 · **Wave:** 1 · P0 · **Owner:** Session A

The store (`src/core/store.js`) is the only sanctioned writer of `FieldState`.
This audit enumerates **every** live audio-mutation site in the instrument and
gives each exactly one disposition — **ROUTE** through `intent/param` (→ store →
engine) or **DIRECT-WRITE** exempt with a reason. No third path.

The store landed as an **additive seam first** (per the handoff watch note); the
flip is then done site-by-site so the single-writer invariant never rots
half-migrated. Sites already flipped are marked ✅.

Counts (live instrument loop only — the separate `pandora-page.js` and
`presets.js` surfaces are their own pages, audited when they adopt the store):
`main.js` 89 · `controls.js` 48 · `seance.js` 9 · engine per-frame drivers.

---

## Disposition policy

A FieldState **param** is the shaping surface — the knobs an operator or a
gesture turns. Those, and only those, ROUTE through the store. Everything else
is one of three exempt classes, because the FieldState schema has no field that
corresponds to it, so routing it would be dishonest plumbing:

1. **LIFECYCLE / TRANSPORT** — engage, standby, ceremonial onset/close, bells.
   Not a parameter; the session lifecycle. A owns it directly.
2. **ENGINE-INTERNAL per-frame** — the closed loop writing to itself (breath
   gain, suite chord glide, bass/figure notes, cycle performance mod, séance
   bias, MIDI voices). A engine → A engine. The store mirrors the *result* via
   `audio/spectrum` + `breath/phase`, never via intents.
3. **ASSET / IO / TIMBRE** — chamber IR swap, suite waveform, sculpt spectrum,
   ambience layers, Prophet A/B, bed/line-in/tape, capture. No schema field
   (some are future contract extensions); A owns them as engine assets.

**Field COMPOSITION** (a preset / session / recipe that sets many params at
once — `resetBench`, `startExperience`, `applyPandoraField`, `startBreath`,
`launchSession`, `applyRecipe`) is **EXEMPT from incremental intents** and
belongs to the recipe/seal pipeline (P3): it will compose by writing the store
once, then letting the store drive the engine. Tracked as P3, not flipped here.

---

## ROUTE — operator / gesture param shaping → `intent/param`

These map cleanly onto FieldState and MUST flow through the store. Mapping:

| Engine setter | intent target · param | Range (store clamp) |
|---|---|---|
| `setCutoff` | `chain · filterHz` | 200–8000 |
| `setResonance` | `chain · q` | 0.5–10 |
| `setDrive` | `chain · drive` | 1–2.5 |
| `setChamber` | `chain · chamberWet` | 0–1 |
| `setEcho` | `chain · echo` | 0–0.6 |
| `setSuiteSpread` | `spatial · spread` | 0–1 |
| `setVoice(0,{freq})` | `carrier · freqHz` | 30–2000 |
| `setVoice(0,{level})` | `carrier · amplitude` | 0–1 |
| `setVoice(i,{level\|pan\|freq\|wave\|on})` | `voice:<id> · level\|pan\|freqHz\|waveform\|muted` | per §4 |
| polarity nudge (was L·06) | `orbital · polarity.coupling\|enabled` | −1…1 / bool |

**Sites to flip (ROUTE):**

- `main.js` chamber VEIL slider (`chamberVeil` input → `setCutoff`) — ✅ **flipped this pass** (proof site).
- `main.js` keyboard `ArrowUp/ArrowDown` carrier nudge (`setVoice(0,{freq})`) — pending.
- `ui/controls.js` shaping sliders: cutoff, resonance, drive, chamber, echo,
  echoTime, suiteSpread, shimmer, detune, stem volumes, per-voice level/pan/
  freq/wave, beat, beatMode, masterTune — pending (largest batch; flip as one
  controls-refactor commit so the bench rebuilds against the store).
- `engine/hand-protocol.js` HANDMADE param writes — pending; these are **B**'s
  and must publish `intent/param`/`gesture/recognized`, never call `audio.set*`.
  Grep the B diff for `audio.set` before B commits (Session B brief, review-blocking).

`setEchoTime`, `setDetune`, `setShimmer`, `setStemVolume`, `setBeat`,
`setBeatMode`, `setMasterTune` are ROUTE targets whose FieldState homes are
**pending schema confirmation** (`chain.echoTime`, unison detune, shimmer, stem
mix, beat, master transpose are not yet named fields in §4). `// CONTRACT-GAP:`
— flagged for the strategy table; until named, they stay direct writes tagged
`// DIRECT-WRITE: pending §4 field` rather than inventing schema unilaterally.

---

## DIRECT-WRITE — exempt (reason per class)

### Lifecycle / transport (class 1)
`main.js`: `audio.engage` (×5), `audio.standby` (×3), `audio.engaged` reads
(×10), `ceremonialStart/Stop`, `audio.bell`, `startTape/stopTape`.
`// DIRECT-WRITE: session lifecycle — not a FieldState param.`

### Engine-internal per-frame (class 2)
- `main.js` loop `audio.setBreath(breath.value)` — the breath→engine coupling.
- `engine/suites.js` `setSuiteChord` — the chord pool glide (the five-voice law).
- `engine/arrange.js` `setBassNote` / `figureNote` — the arrangement stems.
- `engine/cycle.js` `applyPerf` — the CYCLE's performance modulation.
- `engine/seance.js` (×9) — the séance's own field automation + bias.
- `engine/midi.js`, `main.js` `midiNoteOn/Off` — MIDI voices.
`// DIRECT-WRITE: engine-internal closed loop (A→A); mirrored via audio/spectrum + breath/phase.`

### Asset / IO / timbre (class 3)
`setChamberIR`, `setSuiteWave`, `setSculpt`, `ambienceAdd/Remove/SetLevel/Clear/List`,
`setProphetReal`, `strike`, `loadBed/bedFromBuffer/stopBed/setBedLevel`,
`openInput/closeInput/captureInput/setInputLevel`, `waveFrom*`, `chamberFrom*`,
`setAdaptiveGain`, `bloomShimmer`.
`// DIRECT-WRITE: engine asset/IO — no FieldState field; future contract extension if promoted.`

### Field composition (bulk — P3 pipeline)
`resetBench`, `startExperience`, `applyPandoraField`, `startBreath`,
`launchSession`, `applyRecipe`, `captureRecipe`.
`// DIRECT-WRITE: bulk field composition → recipe/seal pipeline (P3), not incremental intents.`

---

## The gate (verify before B commits)

1. Every site above has exactly one disposition. ✅
2. The store is the only publisher of `field/updated` (enforced by the bus +
   `substrate.test.mjs`). ✅
3. Session B code (`/src/gesture`, `/src/lenses/{handmade,cymatics}`, specimen
   renderer) contains **zero** `audio.set*` / direct state writes — grep the B
   diff each commit. Seam stubs currently hold to this. ✅
4. Remaining ROUTE flips (controls.js batch, keyboard carrier, HANDMADE) land
   site-by-site, each with its own commit and the store as the writer.
