# Claude Handoff — HANDMADE 2.9 Flow Arbitration

Date: 2026-07-19
Repository: C:\Users\echof\Desktop\02_PROJECTS\somatone
Branch: feat/performance-flow
Branch head before this documentation handoff: 849ac87
Implementation under review: 2cccbe0 fix(handmade): give each object acoustic ownership

## Role

Act first as a read-only interaction auditor and grammar arbiter. Do not edit code in the first response. Inspect the implementation, reconcile the physical observation with the state machine, and propose the smallest coherent correction. Wait for explicit approval before implementation.

## New physical observation — source of truth

The fresh HANDMADE 2.9 installed build has now been played.

What improved:

- The no-pitch-everywhere thesis is correct.
- APERTURE, SPACE, SPECTRUM, and NODES should continue to own distinct acoustic surfaces.
- NODES should remain the only place that changes pitch or chord.
- HOME should remain acoustically neutral; the menu must not modulate an already sounding field.
- Moving BINAURAL into a NODES relation and MASTER back to the desktop bench remains directionally correct.

What regressed:

- The operator cannot fluidly leave APERTURE and return to the general hand menu.
- Index-thumb contact previously felt like the obvious way back to the general menu.
- In 2.9, an in-station pinch is captured entirely as SHAPE, so the old embodied return is gone.
- The result moved from chaotic to dead: acoustic leakage is gone, but selection, return, and renewed play no longer form a continuous phrase.
- The operator's plain verdict is: now we cannot even play.

Do not argue with this observation using passing tests. The tests prove isolation; they do not prove flow.

## Likely implementation knot to inspect

Trace these paths before proposing anything:

- HandProtocol.ingest
- HandProtocol._updateFingerFacet
- HandProtocol._updatePlaying
- HandProtocol._updateHomeRelease
- HandProtocol.enterStation
- HandProtocol.releaseHome
- handmade._enterStation
- pointer, Shift, swipe, breadcrumb, and HOME-target paths
- HOME and station readout copy in handmade-visuals.js

The likely causal change is explicit:

- _updateFingerFacet now refuses re-addressing whenever phase is not home.
- Every pinch inside a station therefore shapes the selected object.
- Returning requires the open palm to dwell on the small HOME target for 0.8 seconds, a pointer tap, breadcrumb, or Esc.
- That rule stopped accidental switching but removed the fast one-hand return the operator had learned.

Also audit whether SPACE contributes to deadness: it can be entered with one hand, but its current acoustic mapping does nothing until a second hand appears. Isolation is correct; silence of agency may not be.

## Non-negotiable product laws

Preserve all of these:

1. HOME is an acoustically neutral selector.
2. There is no shared global pitch/chord bed under the stations.
3. NODES alone may change root, chord, or voice frequency.
4. APERTURE changes filter only.
5. SPACE changes room only.
6. SPECTRUM changes partial structure only.
7. BINAURAL is a NODES relation, not a fifth station.
8. MASTER remains on the desktop bench.
9. No new gesture soup. Use the smallest closed grammar.
10. No guessed action during uncertainty.
11. Release leaves the sound where it was placed.
12. The whole-hand trace remains visible.
13. Existing browser, camera-consent, tutor, Codex, GHOST, phrase, and Law 8 behavior must survive.

The acoustic-ownership commit is not to be reverted wholesale.

## The design conflict to arbitrate

Index-thumb pinch is currently doing two jobs that collide:

- the canonical TAKE / SHAPE gesture inside a station;
- the operator's remembered and desired return to the general menu.

Do not solve this by merely assigning another unexplained gesture. Decide how time, movement, position, or an explicit neutral state can separate MENU from SHAPE without making either late or accidental.

Evaluate at least these families, then choose one:

### A — Tap versus hold

- A short, stationary index-thumb contact returns to HOME.
- A held or moving pinch takes and shapes the current object.

Risk: shaping acquires latency, and an intended grab may accidentally exit.

### B — Release gate

- Open hand releases the object and arms navigation.
- The next index-thumb contact returns to HOME, after which finger-addressing selects a station.
- A pinch made while the object is actively taken continues shaping.

Risk: re-grabbing after a release may unexpectedly navigate.

### C — Spatial HOME acquisition

- Index-thumb pinch shapes everywhere except over an enlarged, forgiving HOME zone.
- Index-thumb contact in that zone returns immediately.
- The zone must be physically reachable without precision aiming.

Risk: still requires target travel and may not restore the desired bodily flow.

### D — Direct re-addressing with an explicit neutral

- A clearly detected open hand creates a brief neutral selection state.
- From that state, index/middle/ring/pinky contact selects a new object directly.
- Without the neutral, pinch shapes the current object.

Risk: the neutral must be legible and must not turn ordinary release into an unwanted station change.

You may propose a better fifth option, but it must use the existing verbs and explain why it avoids these collisions.

## Playability audit beyond navigation

The correction is not complete merely because HOME becomes reachable. Each selected object must produce immediate, legible agency without borrowing pitch from NODES:

- APERTURE: an unmistakable but bounded filter response.
- SPACE: determine whether one-hand coarse room shaping is required, with the second hand adding span or precision rather than being the only way to hear action.
- SPECTRUM: an unmistakable partial/timbre response on the currently sounding field.
- NODES: pitch, chord, node placement, and two-hand binaural difference.

The menu remains silent as a controller. The selected object must not feel silent or administrative.

## Required first response — no code

Return exactly:

1. The concrete cause of the dead-flow regression, with file and function references.
2. A compact state-transition diagram for HOME, SELECTED, TAKEN, RELEASED, and RETURNING.
3. A table showing what index-thumb, other finger-thumb contacts, open hand, fist, swipe, pointer, and keys mean in every state.
4. Two or three viable corrections with failure modes.
5. Your chosen correction and why it best matches the operator's physical expectation.
6. The smallest anticipated files to change.
7. Focused tests that would fail before the correction.
8. A physical five-minute acceptance script.
9. Any copy that would become dishonest after the change.
10. A clear stop line: no implementation until the operator approves the grammar.

## Acceptance criteria for the eventual implementation

Navigation:

- From any station, a one-handed return to HOME is discoverable and completes in at most one second.
- HOME to any of the four objects requires one clear selection action.
- APERTURE -> HOME -> SPACE and NODES -> HOME -> SPECTRUM can be performed repeatedly without mouse or keyboard.
- Pointer, Shift+1 through Shift+4, swipe, breadcrumb, Esc, and hand selection all resolve to the same four-object order.
- Selection highlight, readout, and acoustic owner change on the same committed transition.

Playing:

- After entering an object, useful acoustic movement begins immediately enough to feel played, not configured.
- Twenty ordinary shaping pinches do not accidentally leave the station.
- Twenty intended returns do not become shaping grabs.
- HOME movement makes zero engine calls.
- Pitch and chord calls occur only in NODES.
- Leaving NODES for SPACE, SPECTRUM, or APERTURE stops all further pitch/chord movement.
- One-hand SPACE behavior is consciously decided and tested, not left accidentally inert.
- No duplicate engine connections, no new AudioContext, and no sound-engine rewrite.

Honesty:

- The Codex, tutor, breadcrumb, footer, HOME target, station strip, and HAND_GRAMMAR.md state the same rule.
- No line says OPEN returns if the implemented return is index-thumb, and no line says PINCH shapes universally if one context reserves it for MENU.
- Automatic isolation tests and physical flow tests are both required. Neither substitutes for the other.

## Existing automatic baseline

Before this physical observation:

- JavaScript tests: 106 passed, 0 failed.
- Focused HANDMADE tests: 34 passed, 0 failed.
- Rust tests: 5 passed, 0 failed.
- Windows NSIS build passed.
- The branch was clean and pushed.

These results remain useful regression guards, but they did not test playability.

## Governing sentence

Keep the field honest, but give the hand somewhere to go.

Isolation without return is dead. Return without ownership is chaos. The correction must hold both.