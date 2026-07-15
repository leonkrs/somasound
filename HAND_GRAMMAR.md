# SOMA.TONE Hand Grammar

Version 2.0.0 - experimental practitioner protocol

HANDMADE is an additional control mode for the existing instrument. It is not
a pose-to-slider mapper. It is a small spatial language:

```
shape + movement + duration + position + nearby object + current station
  -> probable intention
```

The grammar always shows what it thinks the operator intends. Low-confidence
input is a preview and does not change the sound.

## The stable sentence

Every station uses the same sentence:

1. **ENTER** - hold a hand inside a visible station for 700 ms.
2. **OBJECT APPEARS** - the active control becomes visible.
3. **GRAB** - join thumb and index finger with confidence.
4. **MANIPULATE** - movement changes only the active object.
5. **FREEZE** - hold a closed fist for 650 ms to leave a sounding, visible layer.
6. **NEXT / PREVIOUS** - release the grab and swipe horizontally.
7. **RELEASE / HOME** - hold an open palm over the visible HOME mark for 800 ms.

Sound holds whenever a hand disappears or an intention is uncertain. There is
no random fallback and no global gesture that moves every synthesis parameter.

## Station dictionary

| Station | Entry | Object | Manipulation | Complexity |
|---|---|---|---|---|
| APERTURE | one hand | filter iris | vertical = cutoff, horizontal = resonance, openness = gentle drive | foundation |
| SPACE | two hands | room | span = chamber, height = echo, shared centre = width | relational |
| BINAURAL | two hands | twin field | span = beat difference, shared height = carrier | relational |
| SPECTRUM | one hand | partial comb | horizontal = partial, vertical = amplitude | deep |
| NODES | one hand | voice constellation | pinch nearest node; horizontal = pitch/pan, vertical = level | emergent |
| MASTER | two hands | source | two simultaneous pinches arm; shared height = bounded bank level | guarded |

Stations do not have equal complexity. APERTURE should be learnable in seconds.
SPACE and BINAURAL need a relation between hands. SPECTRUM exposes deeper sound
structure. NODES supports physical play and future emergence. MASTER requires a
deliberate bilateral action so it cannot be moved accidentally.

## Universal gesture dictionary

| Form | Meaning | Commit rule |
|---|---|---|
| hand held in a station | ENTER | inside the drawn boundary for 700 ms |
| thumb-index contact | GRAB | confidence at or above 68% |
| closed fist held | FREEZE | stable for 650 ms |
| open horizontal movement | NEXT / PREVIOUS | released, directional velocity, 750 ms cooldown |
| open palm at HOME | RELEASE | stable inside HOME for 800 ms |

These are verbs, not sound parameters. Their effect is determined by the
visible object and active station.

## Mudra layer

Mudras are higher-order phrases. Recognition is based on contact, extension,
symmetry, duration, and transition rather than a finger count alone.

| Code | Provisional form | Meaning | Current effect |
|---|---|---|---|
| M-01 | thumb-index contact with the other three fingers extended | FOCUS | four seconds of quantized, precise manipulation |
| M-02 | two open hands close together in a symmetric relation | UNION | four seconds of relational emphasis; from HOME it enters BINAURAL |

The neutral codes are deliberate. They are not claims about the meaning of a
traditional or sacred mudra. Naming and cultural interpretation require
research and practitioner participation before entering the stable dictionary.

## Bounded inference contract

The recognizer may infer only inside these limits:

- It may rank an intention from shape, motion, dwell, position, object, mode,
  and previous action.
- It must preview uncertain intentions visibly.
- It may commit only after the confidence and dwell rule for that verb.
- It may change only parameters owned by the active station.
- It must hold the last sound when tracking is lost.
- It must never select a random action to fill uncertainty.
- FREEZE and station navigation must not erase the existing sound.

## Camera and safety

The camera is an on-device sensor, not an image source. Frames are never drawn
inside the instrument and are not uploaded by SOMA.TONE. The sensor starts only
after an explicit press in HANDMADE and stops when the lens is left.

BINAURAL remains labelled for headphones. MASTER is bounded to existing voice
levels and the engine limiter remains the final safety stage.

## Growth path

The grammar is versioned because it is intended to become a practitioner
bridge, not a novelty interaction.

- 2.0 - contextual stations, stable verbs, freeze layers, bounded inference,
  provisional M-01 and M-02.
- 2.x - calibration profiles, handedness, gesture rehearsal, frozen-layer
  recall, explicit node creation and removal.
- 3.x - practitioner-authored phrases, scored transitions, longitudinal
  vocabulary learning, and validated mudra names where appropriate.

New forms should be added as dictionary entries with an observable commit rule.
They should not be hidden heuristics.
