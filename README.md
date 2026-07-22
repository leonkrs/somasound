# SOMA.TONE · SM-01

An instrument for observing resonance, recovered from an alternate
scientific history. Not a meditation app. See [MANIFESTO.md](MANIFESTO.md)
— the design system this build is bound to.

## Run

Static, no build step, no dependencies. Serve the folder and open it:

```
npx http-server -p 8080
# or
python -m http.server 8080
```

Then open http://localhost:8080

(ES modules require a server; `file://` will not load.)

## Operate

- **ENGAGE / SPACE** — engage the tone (audio requires this gesture)
- **1–9** — rotate the observation lens
- **Shift+1–6 in HANDMADE** — choose APERTURE, SPACE, BINAURAL, SPECTRUM,
  NODES, or MASTER directly; **Esc** steps back through the same breadcrumb
- **L·13 HANDMADE** — a hybrid hand-dialogue mode. Select the lens, then press
  inside the aperture to open the on-device camera. A present hand already
  plays: horizontal is pitch, vertical is brightness, hand size is intensity,
  pinch is focus, a second hand opens space, motion strikes an accent — all
  smoothed and continuous. On top of that, hold one hand inside a visible
  station (APERTURE, SPACE, BINAURAL, SPECTRUM, NODES, MASTER) to enter it,
  pinch to shape its object, close the fist to hold the sound and mark the
  state, swipe for the next station, and hold an open palm at HOME to release.
  See [HAND_GRAMMAR.md](HAND_GRAMMAR.md) for the versioned dictionary and the
  provisional mudra layer.
- **↑ / ↓** — nudge the carrier frequency
- **click inside the aperture** — inject a local disturbance (a measurement poke)
- **EXPERIENCES** (top of rail) — one-tap binaural presets (Δ/θ/Schumann/α/β/γ):
  pick one and the instrument configures itself and plays. Headphones required.
- **Provenance tags** — every frequency source carries its epistemic tier
  (PHYSICS / PROVENANCE / ENTRAINMENT / TRADITION / MEASUREMENT / ORIENTATION);
  hover for the caveat. Frequency honesty is the moat.
- Right rail — harmonic suites: a library of ~100 loopable chord
  progressions across eleven families (NOCT / PRÉL / BERC / VALSE /
  MAZUR / BALL / MARCH / ÉTUD / ORGAN / PÉDAL / CHROM), browsed by
  family, DRAW for a random pull. Clock: BREATH (one chord per breath),
  BPM 40–180 (four beats per chord, − / + steppers, TAP tempo with a
  beat lamp, optional CLICK metronome), or 8/16 s. PITCH transposes the
  suite ±12 semitones over the carrier; suite voice HRM/GLS/VOX/SIN.
  Also:
  oscillator bank (3 voices × 7 waveforms), interaural beat (binaural
  carrier offset, Δ/θ/α/β/γ bands — headphones required), timbre
  (unison detune, soft-clip drive, breath-coupled lowpass aperture),
  breath clock ratios, planetary and meridian calibration series
- ARRANGEMENT — COMPLEXITY C1–C5 (pad → +bass → figuration in
  quarters/eighths/triplets) and five stem faders (FIELD / BASS /
  FIGURE / PEDAL / AIR)
- **SAVE / STEMS** (transport) — SAVE renders one full loop of the
  arrangement to a WAV; STEMS renders every layer to its own WAV and
  downloads them zipped together with the signed plate (mix.wav,
  stems/*.wav, plate.json)
- **FILE PLATE / LOAD** (transport) — capture the full instrument state
  as a signed observation plate (Ed25519, key never leaves the machine);
  the token reproduces the exact observation on any copy of the
  instrument. The certificate JSON downloads; the token also lands on
  the clipboard.

## The lenses

All seven read the same live state — oscillator bank, analyser
amplitude, breath phase. Switching lens rotates the optics; the
specimen never changes.

| | | observes |
|---|---|---|
| L·01 | FIELD | the body's resonant topology |
| L·02 | TOPOLOGY | pressure and standing waves |
| L·03 | ORBITAL | harmonic relationships as celestial mechanics |
| L·04 | CYMATICS | the geometry of the standing field |
| L·05 | NEURAL | propagation through a living network |
| L·06 | MAGNETIC | the field around the disturbance |
| L·07 | BREATH | temporal coherence |
| L·08 | SPECIMEN | the harmonic form itself (forged in Blender — `blender/specimen.py`) |
| L·13 | HANDMADE | a visible hand grammar shaping the existing synth |

## Structure

```
index.html            the rack
styles.css            materials: void, trace, plate, phosphor
src/main.js           the instrument loop + lens crossfade
src/engine/audio.js   signal path: 3 voices → breath gain → analyser → limiter
src/engine/hand-protocol.js deterministic station grammar + bounded inference
src/engine/breath.js  the breath clock (runs even at standby)
src/presets.js        planetary (Cousto) + meridian calibration series
src/lenses/*.js       the observation and performance lenses
src/lenses/handmade.js on-device sensor lifecycle → the hand protocol
src/lenses/handmade-visuals.js visible stations, objects, hands, state marks
src/ui/controls.js    laboratory controls
```

*every line is a force · every color is matter*
