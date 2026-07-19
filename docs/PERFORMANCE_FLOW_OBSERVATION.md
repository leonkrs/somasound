# SOMA performance-flow observation

This is a five-minute, no-coaching check of the playing flow. It is deliberately
short: observe where the instrument fails to explain itself before adding more
grammar or controls.

## Setup

1. Use the installed desktop build when available; use the normal browser build
   only as a separately labelled comparison.
2. Open SOMA with `?observe=performance` so HANDMADE's detail line exposes
   render FPS, sensor FPS, inference time, and result age.
3. Use the target camera, display size, and audio device. Record those facts.
4. Start from a clean launch. Do not demonstrate gestures or shortcuts.
5. Capture the screen and the participant's hands with consent. Never capture or
   retain the raw camera feed inside SOMA.

## Five-minute run

Give only this prompt: **Make the instrument respond, find two different ways
to shape it, then return to where you began.**

Record timestamps for:

- first successful sound;
- first deliberate lens change;
- HANDMADE camera activation and first tracked hand;
- first intentional station entry;
- first visible pinch acknowledgement;
- first successful station change;
- first successful return to HOME;
- first use of Instrument depth or Bench, if discovered;
- every hesitation longer than three seconds, accidental exit, and request for
  help.

Do not rescue the participant during the first run. If they are fully blocked for
30 seconds, record the blocker before giving the smallest possible cue.

## Performance samples

Write down the four observation metrics after ten stable seconds in each state:

| State | Render FPS | Sensor FPS | Inference ms | Result age ms |
| --- | ---: | ---: | ---: | ---: |
| HANDMADE idle, one tracked hand | | | | |
| fast lateral movement | | | | |
| sustained pinch shaping | | | | |
| two-hand relation | | | | |

Target on the reference Windows machine: render at the display's 60 Hz cadence,
sensor near its capped 30 Hz cadence, and average inference at or below 8 ms.
Record misses as measurements, not impressions. A low camera frame rate must not
be reported as a render failure.

## Law 8 return test

With a performer, revisit the same HANDMADE station three times and inscribe a
phrase on each visit. Do not mention generations, accumulation, or the expected
result. After the third return, ask only: **What changed?**

Passing requires more than a correct GEN 2 / GEN 3 state in code. The performer
must feel that returning develops prior material rather than resetting it, and be
able to describe that accumulation without being taught the rule. If they cannot,
law 8 is automatically tested but not yet a validated product behavior.

## Decisions after three new participants

- Keep the current navigation if all three can change station and return HOME
  without coaching.
- Consider a deliberate universal release only if HOME recovery repeatedly
  fails. It must require a still open-palm dwell and must not fire during ordinary
  open-hand playing.
- Change disclosure only when the same control-search failure appears in at
  least two sessions.
- Change SPECIMEN's fixed 44-band budget only after measuring a sustained render
  miss with the bloom cache active. Never vary its detail with load.

## Result record

Label every conclusion as one of:

- physically verified;
- automatically tested;
- implemented but not physically verified;
- not implemented.

Record machine, build commit, display size, camera, run date, participant number,
metric table, observed blockers, and the single next change justified by the run.
