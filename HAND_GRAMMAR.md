# SOMA.TONE Hand Grammar

Version 2.13.0 - experimental practitioner protocol (hybrid)

## The instrument, not a menu — finger-addressable facets

Depth lives in the hand, not in the UI. You do not travel to a station; you
ADDRESS a facet by which finger meets the thumb:

- **index → APERTURE** (the filter iris)
- **middle → SPACE** (the room — one hand sets it, two shape it)
- **ring → SPECTRUM** (the partial comb)
- **pinky → NODES** (the voice constellation)

HOME is a neutral selector: the acoustic field holds while the hand chooses.
A finger-pinch there addresses one of four objects. Inside that station, every
pinch shapes the selected object; opening releases the grip but keeps the
station. The PINKY returns: inside an object the index shapes and the pinky
leaves, and two fingers cannot collide. The pinky that entered NODES may not be
the pinky that leaves it — it must open once first. The HOME mark, the
breadcrumb and Esc remain as accelerators.
The camera is a threshold with a visible onset: entering HANDMADE opens an iris,
asks you to present your hand, and locks a TRACKING lamp when it sees one — never
a silent activation. And the codex draws HANDS, not symbols, for every shape.

Navigation is one rule: a breadcrumb always states where you are (HANDMADE › the
overlays and modes you have open › the selected facet), and a single tap on it
steps out one level — overlays first, then modes, then the selected facet, back
to neutral HOME. No per-mode escape to remember. (The instrument speaks in
engraved abstractions and drawn line-art — never emoji.)

The visible station strip and HOME constellation are deterministic touch targets.
Shift+1 through Shift+4 address APERTURE, SPACE, SPECTRUM, and NODES in that
order. Esc performs the same single back-step as the breadcrumb. These are
alternate ways to play the existing grammar, not new states or verbs.

## The eight laws

An alphabet small enough to learn in minutes, a syntax deep enough to compose
with. The whole grammar reduces to eight sentences:

1. HOME holds the field; entering a station lets the hand play.
2. Enter a station to shape one thing.
3. Movement changes only the selected object; gesture gives it meaning.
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

## The object-owned layer (active inside an entered station)

HOME never changes the sounding field. Tracking, hover, and gesture confidence
remain visible there, but motion is acoustically inert until a station is entered.

Every sensor signal is smoothed, but there is no shared acoustic bed underneath
the stations. The selected object is the only consumer:

| Object | Coarse movement | Pinched shaping | Explicit refusal |
|---|---|---|---|
| APERTURE | opening the hand opens the iris | cutoff and resonance | never changes pitch, room, or level |
| SPACE | height sets the room; two-hand span stretches it | chamber, echo, and width | never changes pitch or spectrum |
| SPECTRUM | position addresses the partial comb | partial and amplitude | never changes pitch, filter, or room |
| NODES | horizontal position and pose play root and chord | one voice node: pitch, level, and pan | the only object allowed to retune voices |

With two hands in NODES, their span sets the binaural frequency difference while
the current NODES carrier remains the tonal source. BINAURAL is a relationship,
not a fifth station. MASTER remains on the desktop bench, not in the hand menu.

The primary (intent) hand stays stable when hands cross - it is tracked by
continuity, not by which hand is on the right. When tracking is lost the last
sound holds and every transient timer resets, so a returning hand starts a
fresh gesture.

## The station grammar (exclusive ownership)

1. **ENTER** - hold **one** hand inside a visible station for 700 ms. Every
   station is entered with a single hand.
2. **OBJECT APPEARS** - the active control becomes visible.
3. **PINCH** - at HOME, a finger-pinch addresses its facet. Inside a station,
   every pinch shapes the selected object; it cannot silently select another.
   The grab uses hysteresis: it engages above 68% contact and releases below 55%.
4. **SHAPE** - movement changes only the active object, at higher precision;
   every other acoustic parameter holds.
5. **HOLD -> MARK** - a closed fist immediately **holds** the current sound
   (the selected object stops moving). Keeping the fist closed for 650 ms files
   a visible **state mark**. Recall is not implemented yet. A fist does not
   create an independent sounding layer; it holds and marks.
6. **NEXT / PREVIOUS** - release the pinch and swipe horizontally.
7. **RELEASE** - opening releases the current grip but keeps the station, and
   coarse play continues.
8. **RETURN** - a pinky contact returns to the constellation, immediately.
   Dominance decides it, not proximity: a pinky curled beside a working index is
   never the finger being read, so shaping is never interrupted. The pinky that
   entered NODES must open once before it can leave. The HOME mark, the
   breadcrumb and Esc are accelerators. A returning hand must open once before
   it can address a new object.

SPACE answers one hand — height sets the room — and a second hand adds echo and
 width. No selected object is ever silent.
NODES accepts one hand for root and chord; a second hand turns it into a
binaural/relational pair. APERTURE and SPECTRUM remain one-hand objects.

## Station dictionary

| Station | Enter | Object | Shape | Complexity |
|---|---|---|---|---|
| APERTURE | index pinch / Shift+1 | filter iris | openness = cutoff (the hand IS the iris), horizontal = resonance | foundation |
| SPACE | middle pinch / Shift+2 | room | one hand: height = chamber; two hands: span = chamber, height = echo, centre = width | relational |
| SPECTRUM | ring pinch / Shift+3 | partial comb | horizontal = partial, vertical = amplitude | deep |
| NODES | pinky pinch / Shift+4 | voice constellation (index/middle/ring name the three voices) | pose = chord; horizontal = root; pinched node = pitch, pan, level; two-hand span = binaural difference | emergent |

BINAURAL is a NODES relation. MASTER stays on the desktop bench. Neither appears
as an additional hand-menu station.

## Universal gesture dictionary

| Form | Meaning | Commit rule |
|---|---|---|
| a present hand inside a station | PLAY | continuous, smoothed, and owned by that object |
| one hand held in a station | ENTER | inside the boundary for 700 ms |
| thumb-index contact | PINCH / SHAPE | engages above 68%, releases below 55% |
| closed fist | HOLD | immediate; a 650 ms hold files a state mark |
| open horizontal movement | NEXT / PREVIOUS | released, directional velocity, 750 ms cooldown |
| pinky-thumb contact | RETURN | dominant contact above 68%, released below 55% |
| open palm at HOME | RETURN (accelerator) | stable inside HOME for 800 ms |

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
verbs). The object is FIELD HOLDS at HOME, or the entered station and its
control. The parameter is the live value, in units - a measurement, never a
mood.
The line never disappears: a lost hand reads `NO HAND - THE LAST STATE HOLDS`,
and a contact hovering inside the pinch hysteresis band reads
`UNCERTAIN - HOLD THE SHAPE` rather than guessing a glyph.

## The codex

The grammar dictionary is one tap away, on the `⌗ CODEX` tab. It renders as a
plate from the manual - object ownership, the shaping grammar, every station,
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

The second hand is a relationship, not a global second control. Its acoustic
meaning is scoped by the selected object:

- **SPACE** - the distance between hands stretches chamber, echo, and width.
- **NODES / MIRROR** - an open second hand widens the node field without
  inventing another pitch outside NODES.
- **NODES / COUNTERPOINT** - a pinched second hand plays an independent partner
  node.
- **NODES / BIND** - a fisted second hand captures the interval and follows the
  primary at that ratio.
- **NODES / BINAURAL DIFFERENCE** - two-hand span sets the beat difference; the
  carrier remains the current NODES tone.

APERTURE and SPECTRUM ignore relational acoustic mapping. The bridge may remain
visible as tracking feedback, but it cannot alter parameters those objects do
not own.

Three relation poses, no more - enough to speak, small enough to keep the
immediacy.

## FOLLOW - the phrase as an exercise

`▷▷ FOLLOW PHRASE` turns replay into a challenge. A ghost leads along the phrase
at its recorded tempo; you chase it with your hand. Here the ghost does NOT drive
the sound - your own hand plays the selected object, so following the ghost
RECREATES the phrase's sound. A lock line brightens as you close on the
moving target, and an accuracy meter reads how much of the phrase you traced
on-path.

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
| M-02 | two open hands close together in a symmetric relation | UNION | four seconds of relational emphasis; from HOME it enters SPACE |

The neutral codes are deliberate. They are not claims about the meaning of a
traditional or sacred mudra.

## Bounded contract

- HOME never changes the sounding field; an entered station lets the present
  hand shape it continuously and smoothly.
- A station may change only the parameters its object owns; there is no global
  pitch/chord layer beneath it.
- NODES is the only object allowed to retune voices or name a chord.
- Binaural difference belongs to a two-hand NODES relation, never a
  carrier-changing station.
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
explicit press in HANDMADE and stops when the lens is left. Binaural relations
remain labelled for headphones, and the engine limiter remains the final
safety stage.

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
- 2.9 - the acoustic ownership pass: four hand objects only; pitch and chord
  move exclusively in NODES; BINAURAL becomes a two-hand NODES relation;
  MASTER returns to the desktop bench; menu, fingers, shortcuts, and swipes
  share the same four-object order.

- 2.10 - the return pass: a returning hand must open once before it can address
  again, and SPACE answers one hand (height sets the room) while a second hand
  adds echo and width.
- 2.13 - the hand becomes the iris: APERTURE reads OPENNESS rather than height,
  so closing the hand closes the filter and opening it opens. Range narrowed to
  180-4140 Hz because this material has little energy above that and the old top
  third of the travel was inaudible. Paired with engine 2.2.0, where the chamber
  crossfades dry against wet instead of adding a parallel send.
- 2.12 - the verbs move onto separate fingers: the index shapes and the PINKY
  leaves, so shaping and leaving cannot collide at all. Timing and stillness had
  both failed because they shared a channel with play, and each fix needed
  another guard. Inside NODES the finger names the voice — index, middle, ring —
  because aiming at one of three drifting points was a pointing task no amount
  of stickiness could make fluid. Net: four tunables removed, none added.
- 2.11.1 - two hands are a relation, never a return: a stretch anchors one hand
  and motion is read from the primary, so the anchor read as stillness and
  ejected mid-gesture. NODES start wide and hold their claim under jitter.
- 2.11 - the return finds its gesture: a pinch held STILL lets go. Every object
  reads vertical movement, so no flick could carry the return without colliding
  with ordinary play; stillness is the one channel no object uses. One verb —
  hold — landing on the object at HOME and on its control inside, and releasing
  when it is asked for nothing.
- 2.x - hold-window matching in FOLLOW, deeper relations, calibration profiles,
  handedness, mark recall.
- 3.x - practitioner-authored phrases, scored transitions, validated mudra names,
  and the AIR instrument (MIDI / MPE / OSC to a DAW).
