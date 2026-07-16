# SOMA_CONTRACT.md
**Version: 1.1.0 · Status: FROZEN · Owner: strategy session only**

This file is law. Session A (Claude Code) and Session B (Codex) both build against it and neither may amend it. Any change to schemas, events, enums, or grammar returns to the strategy table and produces CONTRACT v1.1.0+. Each session brief pins the contract version it was written against.

---

## Δ · CONTRACT DELTA (v1.0.0 → v1.1.0)

- **§8 SpecimenRecipe is ENGINE-PINNED.** `engine{version,hash}` enters the seed; reload refuses on engine mismatch; the recipe **subsumes** the existing `src/engine/moment.js` + `record.js` layer (signed, versioned, reproducible) rather than standing up a parallel hash. Reason: `same recipe → same specimen` is false across engine changes (reverb IR, wavetable, suite content, asset manifest) without the pin — silent divergence is the one failure the truth-status system exists to forbid, turned on reproduction itself.
- **§4 `coherence` and `spatial.elevation` marked NOT YET PRODUCED.** Reason: a frozen field with no producer must not read as capability. Truth-status applied to the schema.
- **Downstream:** Session A persistence (recipe derivation, seed inputs, reload guard). Session B renderer must handle a refused recipe. Gesture / cymatics unaffected.

---

## 0 · IDENTITY

SOMA·TONE is **one instrument seen through lenses** — not a collection of visualizers.

> the specimen never changes — only the optics do.
> some optics observe · some teach · some prove.

Every lens must answer five questions or it does not ship:
1. What am I perceiving?
2. What can I change?
3. How do I know something happened?
4. What am I learning?
5. What can I save or perform?

---

## 1 · TRUTH-STATUS SYSTEM

Every lens carries a visible status footer. This is SOMA's epistemic signature — provenance on every screen, no faked sensing, ever.

```
MEASURED   derived from mic, MIDI, camera, or sensor input
MODELED    calculated representation (plate model, standing-wave estimate, ratios)
TRADITION  historical / practitioner-authored correspondence (TCM, mudras, Cousto, Solfeggio)
COMPOSED   artistic mapping authored by SOMA or a practitioner
FELT       reported by the participant — never detected by the machine
```

Rules:
- A lens may carry composite status (e.g. `COMPOSED + TRADITION overlay + MEASURED arrivals`).
- `TRADITION` content is credited, toggleable, and never rendered as measurement.
- Forbidden language class: "you are entering alpha", "your liver has reached its frequency". Permitted class: "delivering 10 Hz auditory modulation", "sustained vocal energy detected at 256 Hz ± tolerance".
- The footer component is built once (Session A) and consumed by all lenses.

---

## 2 · ENTRANCE — INTENTION, NOT LENS RAIL

The lens rail (L·01–L·13) remains available but is no longer the front door. Entrance groups:

```
PRACTICE   Breath · Field · Neural
PLAY       Handmade · Orbital · Cycle
SHAPE      Console · Chain · Spatial
OBSERVE    Cymatics · Topology
SEAL       Specimen
```

Beginner opens into PRACTICE or PLAY. Practitioner opens into an AUTHOR surface (later phase).

---

## 3 · LENS REGISTRY (v1.0 — twelve doors)

| ID | Lens | Purpose | Primary status |
|----|------|---------|----------------|
| L·01 | FIELD | somatic attention map | COMPOSED (+TRADITION, +MEASURED/FELT arrivals) |
| L·02 | TOPOLOGY | pressure / room-resonance map | MODELED |
| L·03 | ORBITAL | harmonic relationship navigator (+POLARITY mode) | MODELED |
| L·04 | CYMATICS | mode laboratory | MODELED / MEASURED / COMPARE |
| L·05 | NEURAL | auditory-stimulation monitor | MODELED (STIMULUS, not brain) |
| L·07 | BREATH | guided physiological composition | COMPOSED (+MEASURED breath curve) |
| L·08 | SPECIMEN | living fingerprint of a field | COMPOSED (deterministic from recipe) |
| L·09 | CONSOLE | direct spectral shaping | MEASURED |
| L·10 | CYCLE | temporal composition / controlled chaos | COMPOSED |
| L·11 | CHAIN | signal-path truth | MODELED |
| L·12 | SPATIAL | embodied choreography | MODELED |
| L·13 | HANDMADE | performative gesture language | MEASURED (hand) + COMPOSED (grammar) |

**L·06 MAGNETIC is folded into ORBITAL as `POLARITY` mode** (attraction/repulsion between voice poles). It regains an independent door only if it proves a distinct musical operation.

NEURAL vocabulary: `STIMULUS` view only. EEG-connected `MEASURED` mode is a future contract amendment.

---

## 4 · FIELD STATE SCHEMA (canonical live state)

Single source of truth. Session A owns the store. Single-writer discipline: **only the store mutates state; everyone else publishes intents.**

```ts
FieldState {
  carrier:   { freqHz: number, amplitude: number }
  voices:    Voice[]            // the sounding recipe
  breath:    BreathClock
  spectrum:  Float32Array       // analyser bins · MEASURED
  micSpectrum: Float32Array|null  // external input · MEASURED (published by B's capture module)
  coherence: number|null        // 0..1 phase-lock metric across voices · NOT YET PRODUCED (null until a MEASURED producer exists)
  chain:     { filterHz, q, drive, chamberWet, echo, pitchShift }   // pitchShift: NEW stage
  spatial:   { positions: Record<VoiceId,{angle,radius,elevation}>, spread: number }  // elevation NOT YET PRODUCED (engine is 2D pan/spread; null/0 until ambisonic)
  cycle:     { running: boolean, steps: number, lanes: Lane[],
               chaos: { probability, drift, mutation, entropy }, returnHomeAfter: number|null }
  orbital:   { ratios: Ratio[], polarity: { enabled: boolean, poles: VoiceId[], coupling: number } }
  session:   Session
}

Voice { id, freqHz, ratio: string|null, level, pan, spread, muted, waveform }

BreathClock {
  phase: 'inhale'|'turn'|'exhale'|'rest'|'free'
  phasePos: number              // 0..1 within phase
  periodSec: number
  protocolId: string|null
  measuredCurve: number[]|null  // mic-derived, when available · MEASURED
  drift: number                 // gentle offset vs target — never a failure score
}
```

---

## 5 · EVENT BUS

Topics and writer rights. Violating writer rights is a review-blocking defect.

```
field/updated          store → all          full or partial FieldState        writer: A store only
intent/param           any → store          { target, param, value, source }  B publishes, A applies
intent/lens            any → shell          { lensId }                        navigation
gesture/frame          B → all              { hand, landmarks, ts }           raw tracking
gesture/recognized     B → all              { glyph: GlyphId, confidence, target, param, value }
audio/spectrum         A engine → all       analyser frame
audio/mic-spectrum     B capture → all      mic analyser frame
breath/phase           A protocol engine    { phase, phasePos, cycleIndex }
session/mark           A only               { markId, state snapshot }
session/sealed         A only               { specimenRecipe }
arrival/*              A only               { regionId, kind: 'MEASURED'|'PRACTICED'|'FELT', evidence }
```

Session B **never** writes to `field/*`, `session/*`, `arrival/*`, or persistence. All B influence flows through `intent/param` and `gesture/recognized`.

---

## 6 · PROTOCOL OBJECT (breath practice)

```ts
Protocol {
  id: string, name: string, author: string, version: string,
  status: 'COMPOSED',
  arrival:   { durationSec: number, guidance: string }         // settle naturally
  pattern:   { inhale: number, hold1: number, exhale: number, hold2: number }  // seconds
  cycles:    number,
  driftTolerance: number,          // rendered as gentle drift, never red
  soundMap:  {                     // per-phase parameter curves against phasePos 0..1
     inhale:  ParamCurve[],        // e.g. aperture opens, higher partials emerge
     turn:    ParamCurve[],        // e.g. field rotates
     exhale:  ParamCurve[],        // e.g. spectrum descends, space contracts
     rest:    ParamCurve[]
  },
  harmonicWalk: { everyNBreaths: number, ratioStep: string }|null,
  integration: { durationSec: number, pacerVisible: false },   // field keeps responding
  seal: boolean,                   // completion offers Specimen seal
  notes: string, safety: string
}
ParamCurve { target: 'chain'|'spatial'|'voice'|'carrier', param: string, from: number, to: number, ease: string }
```

### VORTEX 01 — first authored score (ships with Session A)
Arrival 90 s natural · inhale 4 s / turn 1 s / exhale 6 s / rest 1 s · every 4 breaths the harmonic center moves one ratio step around the orbit · inhale opens brightness + width, exhale lowers harmonic density and draws the field toward the body · integration 2 min, pacer hidden, field still responding · seal → Specimen.

---

## 7 · ARRIVAL TYPES (FIELD)

```
MEASURED    sustained input energy in the region's spectral band ≥ threshold for N seconds (mic)
PRACTICED   prescribed breaths/cycles completed at this region
FELT        participant marks: felt / opened / moved / nothing
```

Hard rule: **no arrival is ever announced without one of these three grounds.** No sensor → no MEASURED claim. TCM meridian/element content lives in a separate, credited `TRADITION` overlay.

---

## 8 · SESSION & SPECIMEN

```ts
Session {
  id, startedAt, protocolId: string|null,
  marks: Mark[],                       // Mark = { id, ts, fieldSnapshot, arrivals: Arrival[] }
  sealed: SpecimenRecipe|null
}

SpecimenRecipe {                       // deterministic AGAINST A PINNED ENGINE
  engine: { name: 'SM-01', version: string, hash: string }  // reproduction contract (moment.js)
  seed: string,                        // hash(engine.version + engine.hash + voices ratios + chain + spatial + marks)
  spectralProfile: number[],           // vertex field
  limbCount: number,                   // = active voices
  tension: number,                     // harmonic consonance
  centroid: number,                    // → color temperature
  transients: number[],                // → scars / ridges
  breathPeriod: number                 // → idle breathing of the mesh
}
```

Saving a Moment creates a Specimen. Sealing a session preserves it. Handing a session to a client hands them its living sonic object. Session A owns recipe derivation + persistence; Session B owns the live deformation renderer that consumes recipe + live spectrum. Deformation is continuous — no regeneration pops.

The recipe is **engine-pinned**. `engine.hash` is the fingerprint of the reproduction-critical material (suite content, wavetables, chamber IRs, asset manifest) — the existing `src/engine/moment.js` layer, not a second scheme. Reload against a different engine **REFUSES with an explicit mismatch**, never silently reproduces a divergent specimen. Sealed recipes are signable (Ed25519, `record.js`); the practitioner's public key is their identity, and a synchronised moment (present together at an instant) is the only unit bytes cannot copy — the seam where economics attach.

---

## 9 · GESTURE GRAMMAR 1.0

Versioned language, SOMA-proprietary. Ergonomic grammar of its own; mudra/sign-language vocabulary enters only via credited `TRADITION` material, never silently absorbed.

| Glyph | Name | Recognition | Sonic binding |
|-------|------|-------------|---------------|
| G·01 | MOVE | open hand translates | pitch / brightness / body position |
| G·02 | PINCH | thumb–index closure | select + shape one object |
| G·03 | FIST | full closure, held | hold → MARK state (fist holds the sound) |
| G·04 | OPEN | fist → open at home | release |
| G·05 | SWIPE | lateral fast pass | previous / next Moment |
| G·06 | TURN | wrist rotation | rotate harmonic or spatial field |
| G·07 | UNION | two hands converge | merge voices |
| G·08 | DIVIDE | two hands separate | split a field |

**Four-layer feedback — always visible while a hand is tracked:**
1. the tracked hand · 2. the gesture SOMA believes it sees · 3. the selected sonic object · 4. the parameter changing.

Canonical readout format: `PINCH 82% — VOICE 03 — HARMONIC APERTURE 0.42`

Learning progression (tutor): demonstration (ghost hand) → trace → recognition → exercise (one sonic task) → phrase (three glyphs) → performance (UI recedes unless confidence drops).

---

## 10 · VERIFICATION CHAIN

```
mic / instrument input
      ↓
CONSOLE analyser — MEASURED (root of truth)
      ↓
spectral peaks + pitch
      ↓
TOPOLOGY — MODELED interpretation
      ↓
CYMATICS — MODELED geometry
```

Cymatics modes: `REFERENCE` (deterministic plate: geometry, material, summed partials) · `LIVE` (mic peaks, top-N partials superposed) · `COMPARE` (overlay). The plate is never the source of truth; the measured spectrum is.

---

## 11 · PLATFORM & PERSISTENCE

Web / PWA now (Web Audio, MediaPipe Hands, getUserMedia). Tauri desktop only when real sessions expose browser limits. Persistence behind a storage adapter interface; **Session A is the only writer.** Keys: `soma:protocols:*`, `soma:sessions:*`, `soma:specimens:*`, `soma:bank:*`.

## 12 · FILE OWNERSHIP

```
/src/core        store · bus · audio engine · persistence        A
/src/entrance    intention groups + lens rail                    A
/src/ui/truth    status footer component                         A (all consume)
/src/lenses/breath · field                                       A
/src/lenses/specimen   recipe+seal: A · live renderer: B
/src/lenses/handmade · cymatics                                  B
/src/gesture     tracking · recognition · tutor                  B
/protocols/*.json   authored scores                              A
/contract/SOMA_CONTRACT.md                                       read-only law
```

— end of contract v1.0.0 —
