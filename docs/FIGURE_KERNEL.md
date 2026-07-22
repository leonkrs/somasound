# SOMA — the TEMPORAL KERNEL (Figure engine) · approved spec

Status: **approved, not yet implemented.** No Figure code may land until the
FREEZE performance pass is committed as an isolated unit.

This is SOMA's own small deterministic grammar of musical behaviour. Its
internal starting point is SOMA's existing Arranger (`src/engine/arrange.js` —
`arpSteps`, seeded by chord index, drawing pitches from the live field). It
does not copy or depend on any external live-coding system's source, APIs,
grammar, names or tests.

## The layer names

    MATERIAL   sonic matter            (PROPHET II, STEINWAY LITE)
    BODY       combined instrument     (materials joined by one figure)
    FIGURE     moment-to-moment behaviour
    ROOM       spatial and rhythmic law
    FORM       ordered evolution through Rooms
    PLATE      complete reproducible state

## The event

The kernel emits a neutral event. It is deliberately not note-shaped, so
silence, bloom, answer and spatial movement are all first-class.

```js
{
  id,            // figure instance + seed + step + ordinal + relation type
  step,          // integer kernel time — canonical
  offset,        // deterministic sub-step displacement (fraction of a step)
  durSteps,      // duration in steps, not seconds
  material,      // 'steinway' | 'prophet2' | null
  pitch: { fieldIndex, octave, detuneCents } | null,   // symbolic until render
  level,         // 0..1
  articulation,  // 'strike' | 'bloom' | 'sustain' | 'release'
  space: { x, y, z },                                   // 3D from day one
  relation: { type: 'seed'|'bloom'|'answer'|'echo', refId },
}
```

### 1. Time is logical, never accumulated seconds
`step` + `offset` + `durSteps` are the canonical representation. Consumers
resolve audio seconds from the tempo (clocked) or the internal FREE rate at
that point in time. Nothing accumulates floating seconds, so there is no drift
and a tempo change mid-render resolves coherently.

### 2. Pitch stays symbolic until rendering
`{ fieldIndex, octave, detuneCents }` — an index into the harmonic field, not a
frequency. The renderer resolves Hz from the field **active at that event's
time**. A resolved Hz may be cached for performance but is never the canonical
representation; the symbolic form is what travels in a plate.

### 3. Identity is deterministic and collision-free
One step may produce several events (an attack and its bloom). An id therefore
derives from *figure instance + seed + step + event ordinal + relation type*.
Same inputs always produce the same ids, so `relation.refId` is stable across
live and offline renders.

### 4. Space is 3D from the start
`{x, y, z}`. The first renderer may consume only `x`; the schema must already
carry Room depth, height and later performed-room gestures so no migration is
needed.

### 5. Articulation
`'strike' | 'bloom' | 'sustain' | 'release'` — how the material is engaged,
independent of which material it is.

## Silence
Silence is **the absence of events**, never a rest object and never a gain
duck. A figure that emits nothing across a span produces real silence. This is
the correction to SOMA's current tendency toward continuous pads.

## Memory
The generator has **no hidden mutable state.**

- *Generative memory* re-derives earlier events from seed and step. Recalling
  event *n−k* means recomputing it, not storing it.
- *Performer memory* may later enter as **explicit immutable history carried in
  context** — never as internal accumulation.

## Context
`generate(window, context) → Event[]` is a pure function. The context must be
architecturally capable of resolving, **at a given event time**:

- tempo,
- harmonic field,
- control state,
- explicit captured history.

MURMUR I need not implement all of these timelines, but nothing may assume a
single static chord for an entire offline render.

## One generator, two consumers
- **Live** — a lookahead scheduler (~25 ms tick, ~120 ms horizon) pulls
  `generate` and triggers each event with an explicit `when`.
- **Offline** — `renderMix` / `renderStems` call `generate` once over the whole
  span and schedule the list into the `OfflineAudioContext`.

Same pure function, same events. This is what keeps plates reproducible and is
why wall-clock scheduling may never be the source of truth.

**What determinism guarantees, precisely.** The generator guarantees an
**event-identical deterministic structure** — the same ids, steps, offsets,
durations, pitches, relations and levels for the same inputs. It does **not**
guarantee **byte-identical rendered audio** between real-time and offline
contexts, or across platforms and engine versions: sample rates, resampling,
denormals, IR convolution and voice-stealing all legitimately differ. A plate
reproduces the same *musical structure*, not the same waveform bytes.

## Figures are decision functions, not engines
The scheduler, schema and consumers never change. Each figure is one decision
per step.

    STILL       emits nothing — the sustained path is untouched (compatible)
    MURMUR      seeded emission at `density`; pitch walks 3–5 field indices
                within `span`; gaps fall out of low density; an attack may
                spawn a 'bloom' relation 60–180 ms later
    PENDULUM    two field indices alternating by step parity; `space.x`
                oscillates in phase
    TIDE        `density` becomes a slow function of time; silence returns
    FRACTURE    very low density, high level, long durSteps, refractory gap
    CANON       each seed event also emits an 'answer' relation later

Adding a figure is adding a function. ROOM later transforms an `Event[]`
(remapping space, imposing a lattice); FORM orders Rooms over time. Both
compose over the same list without a schema change — the test of whether the
atom is right.

## Scope of the first pass (MURMUR I)
Implement only what MURMUR I requires. Do not build Rooms, Forms or the full
Library UI. Do not hard-code the scheduler or schema around an arpeggio:
direction and span live *inside* MURMUR's decision function only.

Audition defaults: Steinway anchors C2–C5 (C6 only if useful) · OGG q5 ·
bloom follows the exact piano pitch · bloom 60–180 ms after attack · bloom on
~half the initial events · 3–5 pitches from the current field · low density ·
45–65% real silence · restrained deterministic drift · preserve the Steinway
attack through the aperture.
