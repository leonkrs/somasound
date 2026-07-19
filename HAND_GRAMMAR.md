# SOMA.TONE Hand Grammar

Version 2.8.0 - experimental practitioner protocol (hybrid)

## The instrument, not a menu — finger-addressable facets

Depth lives in the hand, not in the UI. You do not travel to a station; you
ADDRESS a facet by which finger meets the thumb:

- **index → APERTURE** (the filter iris)
- **middle → SPACE** (the room — two hands to shape)
- **ring → SPECTRUM** (the partial comb)
- **pinky → NODES** (the voice constellation)

HOME is a neutral selector: the acoustic field holds while the hand chooses.
A finger-pinch there addresses one facet. Inside that station, every pinch shapes
the selected object; opening releases the grip but keeps the station. Only OPEN
at HOME, the breadcrumb, or `Esc` returns to the constellation. BINAURAL and
MASTER remain the two-hand, relational/guarded facets.

The camera is a threshold with a visible onset: entering HANDMADE opens an iris,
asks you to present your hand, and locks a TRACKING lamp when it sees one — never
a silent activation. And the codex draws HANDS, not symbols, for every shape.

Navigation is one rule: a breadcrumb always states where you are (HANDMADE › the
overlays and modes you have open › the selected facet), and a single tap on it
steps out one level — overlays first, then modes, then the selected facet, back
to neutral HOME. No per-mode escape to remember. (The instrument speaks in
engraved abstractions and drawn line-art — never emoji.)

The visible station strip and HOME constellation are deterministic touch targets.
`Shift+1` through `Shift+6` address APERTURE, SPACE, BINAURAL, SPECTRUM, NODES,
and MASTER in that order. `Esc` performs the same single back-step as the
breadcrumb. These are alternate ways to play the existing grammar, not new
states or verbs.


## The eight laws

An alphabet small enough to learn in minutes, a syntax deep enough to compose
with. The whole grammar reduces to eight sentences:

1. HOME holds the field; entering a station lets the hand play.
2. Enter a station to shape one thing.
3. Movement changes continuously; gesture gives the movement meaning.
4. Release leaves the sound where you placed it.
5. No hand lets the last state live.
6. A fist writes the state or the movement into memory.
7. Two hands create a relationship, not merely two controls.
8. Returning to something develops it; it does not reset it.

The eighth law is what makes SOMA a compositional instrument rather than an
expressive controller: the field persists, so returning to a station operates on
the transformed field, and inscribing a station's phrase again DEEPENS it (a new
generation) rather than replaying the same automation.

HANDMADE is a control mode for the existing instrument. It has two contextual
layers:

```
HOME         a neutral selector; tracking is visible and the field holds
STATION      movement plays; pinch shapes the selected object with precision
```

The HOME layer makes navigation stable. The station layer lets movement sound
only after an object has been intentionally selected.

## The continuous layer (active inside an entered station)

HOME never changes the sounding field. Tracking, hover, and gesture confidence
remain visible there, but motion is acoustically inert until a station is entered.

Every axis is smoothed, so jitter does not destabilise the sound:

| Signal | Source | Effect |
|---|---|---|
| pitch | horizontal position of the primary hand | carrier note (A aeolian, three registers) |
| brightness | vertical position | filter cutoff |
| intensity | hand size (nearer = larger) | voice level / drive |
| focus | pinch (thumb-index) | resonance |
| relation / space | two-hand span | chamber, echo, stereo width |
| accent | fast motion | one struck transient per gesture |
| chord | pose | VOICE / FIFTH / TRIAD / FIELD / LIFT / SUSPEND / WIDE |

The primary (intent) hand stays stable when hands cross - it is tracked by
continuity, not by which hand is on the right. When tracking is lost the last
sound holds and every transient timer resets, so a returning hand starts a
fresh gesture.

## The station grammar (on top of the bed)

1. **ENTER** - hold **one** hand inside a visible station for 700 ms. Every
   station is entered with a single hand.
2. **OBJECT APPEARS** - the active control becomes visible.
3. **PINCH** - at HOME, a finger-pinch addresses its facet. Inside a station,
   every pinch shapes the selected object; it cannot silently select another.
   The grab uses hysteresis: it engages above 68% contact and releases below 55%.
4. **SHAPE** - movement changes only the active object, at higher precision than
   the bed; the bed continues to carry everything else.
5. **HOLD -> MARK** - a closed fist immediately **holds** the current sound
   (the bed stops moving it). Keeping the fist closed for 650 ms files a visible
   **state mark**. Recall is not implemented yet. A fist does not create an
   sounding layer; it holds and marks.
6. **NEXT / PREVIOUS** - release the pinch and swipe horizontally.
7. **RELEASE / HOME** - opening releases the current grip but keeps the station.
   Hold an open palm over the visible HOME mark for 800 ms to return.

Relational objects (SPACE, BINAURAL, MASTER) are entered with one hand and
*followed* by it, but they need a **second hand** to be shaped. MASTER also
requires two simultaneous pinches, so it can never move by accident.

## Station dictionary

| Station | Enter | Object | Shape | Complexity |
|---|---|---|---|---|
| APERTURE | one hand | filter iris | vertical = cutoff, horizontal = resonance, openness = gentle drive | foundation |
| SPACE | one hand, two to shape | room | span = chamber, height = echo, shared centre = width | relational |
| BINAURAL | one hand, two to shape | twin field | span = beat difference, shared height = carrier | relational |
| SPECTRUM | one hand | partial comb | horizontal = partial, vertical = amplitude | deep |
| NODES | one hand | voice constellation | pinch nearest node; horizontal = pitch/pan, vertical = level | emergent |
| MASTER | one hand, two pinches to arm | source | shared height = bounded bank level | guarded |

## Universal gesture dictionary

| Form | Meaning | Commit rule |
|---|---|---|
| a present hand | PLAY | continuous and immediate, smoothed |
| one hand held in a station | ENTER | inside the boundary for 700 ms |
| thumb-index contact | PINCH / SHAPE | engages above 68%, releases below 55% |
| closed fist | HOLD | immediate; a 650 ms hold files a state mark |
| open horizontal movement | NEXT / PREVIOUS | released, directional velocity, 750 ms cooldown |
| open palm at HOME | RELEASE | stable inside HOME for 800 ms |

## The four-layer readout

While a hand is tracked the instrument always shows one canonical line - the
grammar's proprioception, so the operator sees the proposed intention before it
commits. It states, in order, the three legible layers over the tracked hand
(the skeleton drawn in the aperture is the fourth):

```
<GESTURE> <confidence>% — <SELECTED OBJECT> — <CHANGING PARAMETER>
PINCH 82% — APERTURE · FILTER IRIS — IRIS 2600 HZ · Q 1.4
```

The believed gesture is one of MOVE, ENTER, PINCH, HOLD, RELEASE (the grammar's
verbs). The object is the chord and note at home, or the entered station and its
control. The parameter is the live value, in units - a measurement, never a mood.
The line never disappears: a lost hand reads `NO HAND - THE LAST STATE HOLDS`,
and a contact hovering inside the pinch hysteresis band reads
`UNCERTAIN - HOLD THE SHAPE` rather than guessing a glyph.

## The codex

The grammar dictionary is one tap away, on the `⌗ CODEX` tab. It renders as a
plate from the manual - the continuous layer, the shaping grammar, every station,
and the mudra layer, each with a schematic glyph and a one-line meaning. It reads
from the same table the engine acts on (`GRAMMAR_CODEX` in `hand-protocol.js`),
so the manual can never drift from the instrument, and the row for whatever the
operator is doing right now is lit - the manual points at itself.

## The tutor

The grammar teaches itself, on the `△ TUTOR` tab. It runs three études for the
load-bearing gestures - PINCH, FIST, OPEN - each the same loop: a ghost hand
DEMONSTRATES the gesture (a drawn skeleton, never the camera image), then it is
YOUR TURN to copy it, SOMA confirms via the four-layer readout, and one small
EXERCISE closes the étude:

| Étude | Glyph | Exercise |
|---|---|---|
| É-01 | PINCH | enter APERTURE, pinch, and hold the iris near 2600 Hz / Q 1.4 |
| É-02 | FIST | close a fist to hold the sound and file a state mark |
| É-03 | OPEN | enter a station, then open a palm over HOME to release |

A newcomer can complete all three unassisted. The tutor only *reads* the field -
your own hand shapes the sound through the ordinary grammar; the loop never
mutates state itself. Progress is kept locally (a future migration reports it via
`intent` for the store to persist - the tutor never writes storage).

## State, phrase, and the two thresholds of the fist

A state is where you left the field: `SPACE · ROOM 20 · ECHO 30`. A PHRASE is the
trajectory that reached it - the movement, focus and commitment read as one
musical object. The fist inscribes both, at two thresholds of one gesture:

- a **short** hold (0.65 s) MARKS the state - a filed snapshot, not yet recallable;
- a **longer** hold (1.5 s) INSCRIBES the trajectory since you entered - the
  phrase. Both are previewed with a percentage as the fist is held.

The recorder (`hand-phrase.js`) keeps a rolling trace of the sounding hand - the
handprint - and freezes the preceding segment on inscription. Law 8 lives here:
inscribing over a station's existing phrase develops it (`GEN 2`, `GEN 3`) rather
than filing a duplicate.

## GHOST mode

`◈ GHOST` makes the invisible performance a visible, replayable score. It is not
a rhythm game; it is motion notation - oscilloscope poetry, every line a force:

- **LIVE TRACE** - the hand's recent path glows and fades like phosphor. NEAR/FAR
  scales the line, PINCH tightens it, the FIST plants a seal. Station colour
  follows wherever the hand is addressing.
- **AFTERIMAGE** - the phrases you inscribed persist faintly, a memory field; a
  developed phrase carries its generation count.
- **REPLAY** - `▷ REPLAY PHRASE` sends a ghost to retrace the last phrase, and
  the sound retraces with it (the recorded parameters re-drive the engine). Move
  your own hand, or press `■ STOP`, to take the field back.

## RELATION - the second hand (law 7)

The second hand is a relationship, not a second control. Its POSE names which of
three - deliberately only three - and a bridge drawn between the hands shows it.
The relation shapes the entered field:

- **MIRROR** (second hand open) - a symmetric field: the span between the hands
  opens the stereo width, the two hands poles of one thing.
- **COUNTERPOINT** (second hand pinch) - an independent partner voice: the second
  hand plays its own line (its horizontal is pitch, its height is level), a real
  two-voice counterpoint over the primary's chord.
- **BIND** (second hand fist) - the interval between the two is captured once,
  then the partner LOCKS to the primary and both move in parallel: two states
  evolving together. Opening the fist forgets the lock.

Three relations, no more - enough to speak, small enough to keep the immediacy.

## FOLLOW - the phrase as an exercise

`▷▷ FOLLOW PHRASE` turns replay into a challenge. A ghost leads along the phrase
at its recorded tempo; you chase it with your hand. Here the ghost does NOT drive
the sound - your own hand plays the bed, so following the ghost RECREATES the
phrase's sound. A lock line brightens as you close on the moving target, and an
accuracy meter reads how much of the phrase you traced on-path.

It is a somatic exercise, not a rhythm game: no misses, no combos - a calm meter
and a quiet verdict. A faithful trace reads `TRACED - THE PHRASE DEEPENS` and
earns the phrase a generation (law 8, now something you can practise toward); a
loose one reads `DRIFTED - FOLLOW AGAIN` and costs nothing. The verdict lingers a
moment, then the field is yours again.

## Roadmap - toward the full compositional language

The present grammar answers *how do I alter the present sound?* The next layer
answers *how does one action become a phrase, and one phrase transform into
another?* Deliberately NOT more gestures (that would destroy the immediacy) -
only:

- **FOLLOW, deeper** - hold-window matching (pinch and fist must land where the
  original did), phrase selection (follow any inscribed phrase, not only the
  last), and layered follows.
- **RELATION, deeper** - MIRROR opposition (not only symmetry), COUNTERPOINT with
  its own inscribed phrase, BIND across two saved states rather than two voices.
- **AIR instrument** (deferred) - an invisible-keyboard performance mode that
  speaks MIDI/MPE/OSC to a DAW. Out of scope for now.

With the second hand's three relations, the minimal complete grammar the strategy
called for is whole: an alphabet learnable in minutes, a syntax to compose with.

## Mudra layer

Mudras are higher-order phrases, recognised from contact, extension, symmetry
and duration rather than a finger count alone.

| Code | Provisional form | Meaning | Current effect |
|---|---|---|---|
| M-01 | thumb-index contact with the other three fingers extended | FOCUS | four seconds of quantized, precise shaping |
| M-02 | two open hands close together in a symmetric relation | UNION | four seconds of relational emphasis; from HOME it enters BINAURAL |

The neutral codes are deliberate. They are not claims about the meaning of a
traditional or sacred mudra.

## Bounded contract

- HOME never changes the sounding field; an entered station lets the present
  hand shape it continuously and smoothly.
- A station may sharpen only the parameters its object owns.
- The grab, the hold, the mark and the inscription are previewed with a percentage.
- The last sound holds when tracking is lost, and transient timers reset.
- A fist holds, marks the state, and inscribes the trajectory; it never claims an
  independent sounding layer.
- A phrase is inscribed from the sounding hand's own trace - never fabricated.
- Replay drives the sound only from recorded parameters; a live hand reclaims it.
- FOLLOW never drives the sound - your own hand does; the ghost is only a target.
- A phrase deepens only from an honest trace; a loose one costs nothing.
- The second hand is a relationship (MIRROR / COUNTERPOINT / BIND), never a
  duplicate of the first; its pose alone selects which, and only three exist.
- Navigation, marks and phrases never erase the existing sound.
- No random action is ever chosen to fill uncertainty.

## Camera and safety

The camera is an on-device sensor, not an image source. Frames are never drawn
inside the instrument and are not uploaded. The sensor starts only after an
explicit press in HANDMADE and stops when the lens is left. BINAURAL stays
labelled for headphones; MASTER is bounded to existing voice levels and the
engine limiter remains the final safety stage.

## Growth path

- 2.0 - contextual stations, stable verbs, bounded inference, M-01 / M-02.
- 2.1 - continuous smoothed bed under the stations, pinch hysteresis, stable
  primary through crossings, one-hand entry, honest fist (hold + mark),
  transient-timer reset on lost tracking.
- 2.2 - the canonical four-layer readout (gesture · object · parameter, with an
  honest UNCERTAIN and NO-HAND state), and the in-lens codex: the grammar
  dictionary as a manual plate, one tap away, lit at the live row.
- 2.3 - the tutor: ghost-hand demonstration and the PINCH / FIST / OPEN études,
  a guided loop a newcomer can finish unassisted.
- 2.4 - the compositional layer (STATE -> PHRASE -> RELATION): the eight laws,
  the fist's two thresholds (mark the state, inscribe the trajectory), law-8
  phrase development, and GHOST mode (live trace, afterimage, replay).
- 2.5 - FOLLOW: the phrase as a somatic exercise - chase the ghost, and a
  faithful trace deepens the phrase (law 8, earned).
- 2.6 - the three two-hand relations (MIRROR / COUNTERPOINT / BIND): the second
  hand's pose names a relationship, completing the minimal grammar.
- 2.7 - the instrument reframe: finger-addressable facets (index/middle/ring/
  pinky grip a facet — depth in the hand, not the UI), the camera onset ritual
  with a persistent TRACKING lamp, and a codex that draws hands, not symbols.
- 2.8 - HOME becomes an acoustically neutral selector. HOME-only finger
  addressing selects the noun; the entered station owns every later pinch;
  opening releases the grip, while only OPEN at HOME returns.
- 2.x - hold-window matching in FOLLOW, deeper relations, calibration profiles,
  handedness, mark recall.
- 3.x - practitioner-authored phrases, scored transitions, validated mudra names,
  and the AIR instrument (MIDI / MPE / OSC to a DAW).
