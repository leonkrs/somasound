# SOMA.TONE

## A Design System for an Instrument That Observes Resonance

**Document SM-01 · Revision A · Laboratory for Somatic Acoustics**

---

## 00 · PREMISE

SOMA.TONE is not an application. It is an instrument recovered from an
alternate scientific history — one in which acoustics, biology, astronomy
and consciousness were never separated into different disciplines, and a
single laboratory kept building machines to observe the field that joins
them.

Every design decision in this document follows from one axiom:

> **The screen does not display content. The screen is a viewport onto a
> single invisible phenomenon — the resonance field — observed through
> interchangeable scientific lenses.**

The user never "uses features." The user **operates an instrument**:
excites the field with oscillators, breathes with it, and switches the
optical apparatus through which the same field is observed.

The feeling on first contact must be, precisely:

> "I don't know exactly what this machine does — but I trust it."

Trust is produced by restraint, by physical plausibility, and by the
total absence of decoration. Wonder is produced by the phenomenon, never
by the chrome around it.

---

## 01 · MATERIAL

The interface is built from four materials and nothing else.

**M1 — The Void.** Deep warm charcoal, leaning almost imperceptibly
violet. It is not "dark mode"; it is the darkness of an observatory dome,
of a microscope stage, of space in a NASA manual. It absorbs. It is never
pure black (#000 is a dead material) and never blue-grey (that is a
dashboard).

**M2 — The Trace.** Hairlines of ivory and mineral pigment: contour
lines, orbits, dendrites, field lines. Every line is a *measurement* —
it exists because a force exists. Line weight is 1px at rest, and only
amplitude may thicken it. A line that represents nothing is deleted.

**M3 — The Plate.** Instrument panels: flat, matte, edged with a single
1px rule in low-contrast grey. No shadows, no elevation, no blur, no
glass. Panels do not float above the void; they are bolted to it, like
the brushed-aluminium face of a Buchla module or a Rams amplifier. Depth
is communicated by *hierarchy of ink*, never by z-axis illusion.

**M4 — The Phosphor.** Light emitted by the phenomenon itself: node
glow, oscilloscope traces, cymatics grains. Phosphor is the only
material allowed to bloom, and its bloom is small, warm and physical —
the afterglow of a CRT, not a neon sign. Phosphor brightness is driven
exclusively by signal amplitude. Silence is dark.

Forbidden materials: gradients used as decoration, glassmorphism,
neumorphism, drop shadows, rounded "cards", photographic texture,
skeuomorphic metal. If a surface cannot be justified as void, trace,
plate or phosphor, it does not ship.

---

## 02 · COLOR — PIGMENT THEORY

Color in SOMA.TONE behaves like the pigment plates of a nineteenth-century
scientific atlas: desaturated, mineral, slightly aged, applied sparingly
over an ink drawing. Color is **matter**, not mood.

### Ground

| Token | Value | Use |
|---|---|---|
| `--void` | `#141218` | deepest ground, canvas |
| `--void-warm` | `#18151d` | panel ground |
| `--plate` | `#1c1922` | instrument plates |
| `--rule` | `#2b2733` | 1px structural rules |
| `--rule-soft` | `#242028` | secondary rules, grid |

### Ink

| Token | Value | Use |
|---|---|---|
| `--ivory` | `#e6e1d3` | primary readouts, headings |
| `--ivory-dim` | `#a39e91` | labels, secondary text |
| `--ash` | `#6c675f` | tertiary, disabled, grid annotations |

### Pigments (the frequency palette)

Each pigment is named for the material it is ground from. Pigments carry
*meaning by register*, never rainbow-mapped to chakras.

| Token | Value | Material | Assigned register |
|---|---|---|---|
| `--copper` | `#6fA08c` | oxidized copper | low register / earth harmonics |
| `--dust-blue` | `#7e94ad` | lapis washed with chalk | mid register / breath |
| `--amber` | `#c4a06a` | aged amber varnish | carrier / primary signal |
| `--sage` | `#98a683` | dried sage leaf | biological propagation |
| `--smoke` | `#8d7d9d` | smoke violet | high partials / field lines |
| `--iron` | `#a35f4d` | iron oxide red | alerts, extremes, saturation |

Rules of application:

1. **One pigment dominates per lens.** A second may support. Never three.
2. Pigments are applied at low alpha (0.2–0.7) over the void; full-strength
   pigment is reserved for the single most important trace on screen.
3. No pure hues. Every color passes through the "would this exist in a
   1907 mineralogy plate?" test.
4. `--iron` is semantically loaded (limit, saturation, warning) and is
   never used decoratively.

---

## 03 · TYPOGRAPHY

One family: **IBM Plex Mono** (fallbacks: Input Mono, Berkeley Mono,
`monospace`). Monospace is not an aesthetic choice; it is an instrument
requirement — readouts must not shift width as values change.

### Scale (strict, no intermediate sizes)

| Role | Size | Weight | Tracking | Case |
|---|---|---|---|---|
| Wordmark | 13px | 500 | 0.35em | UPPER |
| Section label | 10px | 500 | 0.25em | UPPER |
| Control label | 9px | 400 | 0.18em | UPPER |
| Readout value | 16px | 300 | 0.02em | tabular figures |
| Large readout | 28px | 200 | 0 | tabular figures |
| Annotation | 9px | 400 | 0.06em | mixed |

Rules:

- Nothing is bold. Emphasis is achieved by ivory-vs-dim, never weight.
- Nothing is larger than 28px. The phenomenon is the headline.
- All-caps labels always carry wide tracking; they are engraved, not typed.
- Numbers are the most honored typographic citizens: frequency, phase,
  ratio and amplitude readouts update live and are always visible.
- Language is laboratory language (see §09). No exclamation marks exist
  anywhere in the instrument.

---

## 04 · GEOMETRY & GRID

The layout is a **rack**, not a page.

```
┌──────────────────────────────────────────────────────────────┐
│ SOMA.TONE          FIELD STATUS READOUTS            SM-01    │  masthead 48px
├────────┬────────────────────────────────────────┬────────────┤
│ LENS   │                                        │ OSCILLATOR │
│ SELECT │                                        │ BANK       │
│        │            THE APERTURE                │            │
│ L·01   │      (the phenomenon, full bleed)      │ BREATH     │
│ L·02   │                                        │ CLOCK      │
│  ...   │                                        │            │
│ L·07   │                                        │ PRESETS    │
├────────┴────────────────────────────────────────┴────────────┤
│ TRANSPORT · oscilloscope strip · phase readouts              │  footer 56px
└──────────────────────────────────────────────────────────────┘
```

- **The Aperture** (center) is sacred. Nothing overlaps it except a faint
  reference grid and corner registration marks, like a microscope reticle.
- Side rails are fixed-width (168px left, 248px right), edged with 1px
  rules. They read as machined panels.
- An **8px base unit** governs everything. Panel padding 16px, control
  rows 32px, section gaps 24px.
- Negative space is a material. Target ink coverage of any panel: under
  40%. If a panel feels full, remove a control.
- Corner marks, tick rules and micro-annotations (`27°59′N`-style) are the
  only ornament permitted, because they are the ornament of measurement.
- Border radius: 0 everywhere. Nature curves; instruments do not.

---

## 05 · MOTION — THE PHYSICS CONSTITUTION

Nothing in SOMA.TONE is "animated." Things **move because forces act on
them**. The renderer is a physics report, not a motion-graphics reel.

### The five laws

1. **Inertia.** Every visible quantity approaches its target through a
   critically-damped spring (`x += (target − x) · k`, k ≈ 0.04–0.12).
   Nothing snaps. Nothing uses easing curves designed by hand — easing
   *emerges* from damping.
2. **Causality.** Every motion has a named driver: frequency → oscillation
   rate; amplitude → brightness and displacement; breath → tension,
   scale and orbital velocity; neighborhood → coupled resonance with
   propagation delay. If a motion has no driver, it is deleted.
3. **Delay.** Coupled elements respond to their neighbors with small
   phase lags (30–200ms). The lag is what makes the system read as
   *alive* rather than *programmed*.
4. **Dissipation.** Excitation decays exponentially. Patterns dissolve;
   they are never cleared. When sound stops, the field takes seconds to
   settle, like sand on a Chladni plate after the bow lifts.
5. **Continuity.** Lens switches are not page transitions. The field
   persists; only the optics change. Crossfade of the aperture over
   ~900ms with the incoming lens inheriting the full current state —
   phase, amplitude, breath — mid-flight.

### Tempo

The instrument's resting tempo is the breath (default 4s in / 6s out).
All ambient motion is subordinated to it. Frequencies contribute fast
oscillation *within* envelopes that breathe slowly. The result: the
interface has a pulse and a respiration, like any organism worth
observing.

---

## 06 · THE LENS DOCTRINE

The seven modes are **not themes**. They are observation instruments
pointed at one phenomenon. Every lens reads from the same live state —
the oscillator bank, the analyser amplitude, the breath phase — and none
maintains private truth. Switching lens must feel like rotating the
turret of a microscope: the specimen never changes.

Each lens is specified by: *what it measures, its pigment, its physics,
and its ancestor plate.*

**L·01 — FIELD** · *the body's resonant topology*
A barely-visible human silhouette (single 1px ivory contour, alpha ~0.14).
Within it, luminous nodes — stars, not circles — joined by flowing
meridian paths that breathe. Node brightness follows amplitude; path
tension follows breath. Ancestors: Chinese meridian charts, stellar
atlases. Pigment: amber over copper.

**L·02 — TOPOLOGY** · *pressure and standing waves*
The full aperture becomes a living contour map. Each active frequency is
a source deforming the height-field; contour lines redraw continuously
as the terrain flexes. The body is implied by the disturbance, never
drawn. Ancestors: Everest contour plates, magnetic survey maps.
Pigment: dust-blue.

**L·03 — ORBITAL** · *harmonic relationships as celestial mechanics*
Every oscillator becomes a body in orbit around an invisible barycenter.
Orbital radius maps to frequency ratio against the carrier; simple
ratios (2:3, 3:4) visibly synchronize and draw faint resonance chords;
irrational ratios drift and precess. Breath modulates orbital velocity.
Ancestors: 17th-century lunar phase plates, orbital mechanics manuals.
Nothing resembles astrology. Pigment: ivory with smoke.

**L·04 — CYMATICS** · *the geometry of the standing field*
Chladni figures computed mathematically from the live frequencies —
grains migrating toward nodal lines of the vibrating plate. Patterns
form while the tone sounds and dissolve when it stops. No mandalas, no
symmetry pasted on: symmetry *emerges* from the wave equation or not at
all. Pigment: amber grains on void.

**L·05 — NEURAL** · *propagation through a living network*
One soma at center; dendrites grown by recursive branching, unique each
session. Each oscillation launches luminous pulses that propagate down
the arbor with realistic conduction delay; branches glow where signal
passes and darken as it dissipates. Ancestors: phase-contrast neuron
micrographs, Cajal drawings. Pigment: sage.

**L·06 — MAGNETIC** · *the field around the disturbance*
Force lines wrap the aperture as around a dipole; the implied body is
merely the disturbance in the field. Frequency bends line curvature,
amplitude compresses line spacing, breath slowly rotates the dipole
axis. Ancestors: iron-filing plates, ferrofluid photography,
magnetosphere diagrams. Pigment: smoke violet.

**L·07 — BREATH** · *temporal coherence*
Almost nothing. One luminous ribbon across the void that swells on the
inhale and settles on the exhale, with tiny harmonic ripples — the live
frequencies — traveling along its length. This is the instrument's
null lens: the phenomenon reduced to its slowest observable. Pigment:
dust-blue at whisper alpha.

**L·09 — CONSOLE** · *shaping the field directly* (rev. J)
The other lenses observe; this one shapes. To see is good, to shape is
better: the aperture becomes the operator's bench — a SPECTRUM
SCULPTOR (sixteen partials drawn with the hand, becoming the SCP
waveform any voice can speak), two XY fields (APERTURE: cutoff ×
drive; SPACE: chamber × echo), and the live analyser trace beneath
everything, so what is shaped is always measured against what actually
sounds. Still a laboratory: quantities everywhere, truth at the bottom.

**L·08 — SPECIMEN** · *the harmonic form itself* (rev. H, alive in rev. I)
The impossible object: a sphere displaced by real spherical harmonics
(Y(3,2)+Y(4,0)+Y(5,3)), its wireframe lattice forged in Blender as a
seamless turntable and shipped clean and ivory. Everything alive
happens in the lens, under the physics constitution: the carrier turns
it with inertia; rising amplitude and pokes *startle* it through a
critically-damped squash-and-stretch spring; each active voice sends a
jelly wave through its body (banded image displacement — a silent
specimen holds still); resonance ghosts shiver around it when the
field is loud; amplitude is its phosphor; the pigment is a wash —
amber, leaning iron at saturation. A creature under observation, not a
spinning asset. Forge: `blender/specimen.py`, headless.

**L·13 — HANDMADE** · *speaking to the field with the hands* (rev. L)
The camera is not an image source but a local measuring instrument: frames
never leave the browser and are never displayed. Only the measured hand trace
enters the aperture. The mode is a hybrid of two layers. A present hand already
plays the field continuously and smoothly — horizontal is pitch, vertical is
brightness, hand size is intensity, pinch is focus, a second hand opens space,
motion strikes an accent. On top of that continuous bed a visible grammar: one
hand held in a station (APERTURE, SPACE, BINAURAL, SPECTRUM, NODES, MASTER)
enters it, a pinch shapes the object that appears there with precision, and the
bed carries everything else. A held fist holds the current sound and files a
visible state mark — it does not create an independent sounding layer. A
released swipe moves to the previous or next station; an open palm held at HOME
releases. The operator sees the proposed intention and its confidence before it
commits.

Every station is entered with one hand; a relational object (SPACE, BINAURAL,
MASTER) is followed by one hand but shaped by two, and MASTER also needs two
simultaneous pinches so it can never move by accident. The continuous signals
are smoothed and the grab uses hysteresis, so jitter never destabilises the
sound; the primary hand stays stable when hands cross; and when tracking is
lost the last sound holds while the transient timers reset. Mudras occupy a
higher-order layer with neutral provisional codes. The mode owns the camera only
while its lens is selected. The versioned protocol lives in `HAND_GRAMMAR.md`.

---

## 07 · INTERACTION PHILOSOPHY

**The user is an operator, not a customer.**

- Controls are laboratory controls: values, units, steppers, toggles with
  engraved states. Every control shows its quantity (`136.10 Hz`,
  `RATIO 4:6`, `−12 dB`). Nothing is a lifestyle choice; everything is a
  parameter.
- **Direct excitation:** clicking/touching inside the aperture injects a
  local disturbance into the field — a measurement poke, like tapping a
  plate. The field responds in the current lens's vocabulary.
- **No onboarding, no tooltips, no empty states with mascots.** The
  instrument teaches by responding. A first-run instrument simply hums at
  standby and waits, one readout breathing.
- **Sound requires consent by gesture.** The instrument boots in STANDBY;
  the operator engages the tone with the transport control. Engagement is
  a physical act, not an autoplay.
- Presets are *calibration references*, not content: planetary presets
  (Cousto-derived orbital frequencies) and meridian series load labeled
  frequency sets into the oscillator bank with provenance shown.
- Keyboard is first-class: `1–7` rotate lenses, `SPACE` engages/holds the
  tone, arrows nudge the carrier. Operators use keys.
- **Observation plates.** The instrument's full state is a deterministic
  recipe. FILE PLATE captures it, signs it with a keypair that never
  leaves the machine, and issues a certificate; any copy of the
  instrument reproduces the observation exactly from its token. A plate
  is a filed lab record, never a "share".
- Latency budget: any operator action must produce a visible field
  response within 100ms, then settle by physics (§05). Immediate cause,
  inertial effect.

---

## 07b · THE READING & THE SÉANCE (rev. L)

The instrument's organ of perception, and what it does with it.

**The Reading.** For twenty-four seconds the camera observes the
operator and the room, and takes a MEASUREMENT, never a diagnosis:
motility (how much the body moves), lux and warmth (how much light the
room holds, and its temperature), the hour — and respiration, estimated
from the slow periodicity of the body's motion, the one biometric a
camera can honestly claim. Every value is displayed as it is measured;
what the pixels do not contain is reported UNRESOLVED. Nothing is
recorded; nothing leaves the machine. Refusing the camera is a valid
reading: the séance runs on the neutral vector.

**The Séance.** A scored program, 10 to 30 minutes, composed
deterministically from PROTOCOL × DURATION × READING. Protocols are
orientations of the field, not promises: DESCENTE (the long exhale),
IMMOBILE (stillness study), AUBE (activation, gently), CONTINUUM (held
attention). The composer speaks only in named mappings — a measured
respiration sets the opening breath ratio; motility sets the opening
density; warmth leans the pitch; lux scales the aperture; the night
lowers the carrier — and what cannot be explained is not used. Same
three inputs → the same séance, forever; the plate reproduces it. A
different person, a different evening → a different piece. The seed is
you, now. During a séance the conductor morphs the breath ratio and the
aperture continuously — nothing snaps — and moves through its suites as
MOVEMENTS. The instrument never claims the séance does anything but
sound and show; whatever it does beyond that belongs to the operator.

**Experiences (rev. M).** The one-tap door, above the séance in the rail.
Someone arrives, selects a binaural preset, and the instrument configures
itself around an interaural beat, a musical bed and a room, then plays —
one gesture. The bands are named plainly by their beat (Δ 2, θ 6, Schumann
7.83, α 10, β 20, γ 40), carry the ENTRAINMENT tier, and require
headphones — the beat lives between the ears. Each is a deterministic
configuration, so a plate reproduces it exactly.

## 08 · SOUND — THE SIGNAL PATH

The audio engine is honest synthesis, described honestly:

- **Oscillator bank:** three voices (OSC·A carrier, OSC·B, OSC·C),
  each with frequency, waveform (SIN / TRI / SAW / SQR), and level.
  Defaults are gentle sine material.
- **Timbre (rev. B):** each voice carries a detuned unison pair
  (±8¢ default) for mineral richness; the summed bank passes a tanh
  soft-saturation stage (drive 1.0–2.5). Non-carrier voices drift
  slowly in the stereo field (0.27 Hz). A whisper of band-passed air
  rides the inhale. Nothing is a sample; everything is synthesized live.
- **Interaural beat (rev. B):** the carrier is a binaural pair — the
  right ear may be offset 0–40 Hz (Δ/θ/α/β/γ bands, Schumann 7.83).
  The beating exists between the ears, not in the air; stereo
  transducers required. Stated as measurement, never as therapy.
- **Spectra & aperture (rev. C):** three engraved custom spectra join
  the classical waveforms — HRM (full harmonic series), GLS (sparse
  bright partials), VOX (formant-weighted). The summed signal passes a
  lowpass aperture (200 Hz–8 kHz, resonant) that follows breath: the
  inhale opens it, the exhale settles it.
- **Harmonic suites (rev. C, library rev. D):** loopable chord fields
  in the nocturne register — a library of ~100 progressions across
  eleven families (NOCTURNE, PRÉLUDE, BERCEUSE, VALSE, MAZURKA,
  BALLADE, MARCHE, ÉTUDE, ORGANUM, PÉDALE, CHROMATIQUE), authored as
  roman-numeral symbols and compiled to five-note voicings by one rule
  so the whole library shares a voice. Chords are semitone offsets from
  the carrier shifted by PITCH (±12 st), so everything transposes live.
  A dedicated five-voice pool glides between fields — chords arrive,
  they never strike. Clocks: BREATH (one field per cycle — the harmony
  breathes), BPM (40–180, four beats per field, tap-settable, with a
  beat lamp and an optional laboratory click), or fixed seconds. DRAW
  pulls a random suite from the library. While a suite sounds, the
  manual bank ducks to a pedal beneath it, and every lens observes the
  full chord — the suite's notes are real voices in the field.
- **Arrangement (rev. E):** COMPLEXITY C1–C5 gates the stems — the pad
  alone, then a bass doubling the chord root, then figuration (a
  measured left hand in quarters, eighths, or triplets, pulsed by the
  BPM regardless of the chord clock). Five stem faders: FIELD, BASS,
  FIGURE, PEDAL, AIR. Everything deterministic; a plate reproduces the
  arrangement note for note.
- **The tape machine (rev. E):** SAVE prints one full loop of the
  arrangement to WAV through the identical signal path, breath
  simulated as automation. STEMS prints each layer to its own tape and
  files them in one archive together with the signed plate — the
  arrangement can be recompiled elsewhere, layer by layer.
- **The chamber (rev. G, rooms in rev. J):** the room the instrument
  exists in. SYNTH is the deterministic impulse (seeded noise, early
  reflections, a darkening tail). Four further rooms are made of sound
  itself — Sound-IP pads and textures (GLASS, DEEP, GRAIN, SHIMMER)
  used as convolution impulses, truncated and faded, so the instrument
  rings inside another instrument's voice. One CHAMBER fader; the live
  instrument and the tape machine share the exact same air.
- **The echo (rev. I):** a delayed answer (250/375/500 ms), darkened
  each return through a lowpass in the feedback loop. ECHO fader in
  TIMBRE; identical in the tape machine.
- **The arpeggiator (rev. I):** the figure, shaped by the operator —
  DIRECTION (UP / DOWN / UP·DN / DRAW — the draw is seeded by the
  chord index, so a plate reproduces it), RATE (1/4 to 1/16 of the
  BPM), SPAN (one or two octaves), GATE. Sounds from complexity C3;
  the offline renderer plays the identical hand.
- **The live tape (rev. G):** TAPE records the performance itself —
  pokes, drifts, lens changes, the unrepeatable take — from the
  limiter's output. The loop render is reproducible; the take is not.
  That asymmetry is the point.
- **MIDI (rev. G):** any connected keyboard excites the field. Notes
  are real voices — they sound through the same chain, they appear in
  every lens, they disturb the field where a hand would. ENGAGE first;
  a wire is not a gesture.
- **Envelope discipline:** every engage/release passes through 300ms+
  ramps. The instrument never clicks. Master limiter at −6 dBFS; this is
  a long-exposure instrument, not a siren.
- **Breath coupling:** a slow gain LFO shaped by the breath clock
  (inhale = swell, exhale = settle, ±2 dB) so the sound respires with
  the visuals.
- **Analysis:** one shared `AnalyserNode` feeds RMS amplitude and
  spectrum to every lens. The visuals never fake their data — what
  glows is what sounds.

---

## 09 · LANGUAGE

Copy is written by the laboratory, in the voice of its notebooks.

- Say **ENGAGE / STANDBY**, never Play/Stop. **LENS**, never mode or
  theme. **OPERATOR**, never user. **FIELD**, never energy. **SERIES**,
  never playlist.
- Annotations state measurements: `CARRIER 136.10 Hz · TERRA (ANNUM)`,
  `COHERENCE 0.87`, `RATIO 4:6`.
- Never promise outcomes. The instrument observes; it does not heal,
  balance, align or unlock. The word "chakra" does not appear in the
  product, the code, or the comments.
- Tone: half scientific, half poetic, entirely deadpan. One line of
  poetry is permitted per surface, engraved small, as a specimen label —
  e.g. `every line is a force · every color is matter`.

---

## 09b · PROVENANCE (rev. M) — binding

Frequency honesty is the moat. Every surface that implies an effect must
declare its epistemic weight, on a gradient from deterministic physics to
unverified tradition — a small engraved tag whose word is the caveat, with
the full one-line caveat in its tooltip. The gradient (`src/provenance.js`):

- **PHYSICS** — modal geometry, deterministic, no bodily claim (Cymatics,
  L·04). The rock.
- **PROVENANCE** — an attributed origin, not an efficacy claim (Planetary /
  Cousto series).
- **ENTRAINMENT** — real but modest; the parametrisation is the effect, not
  the frequency; stereo transducers required (Interaural Beat, Experiences).
- **TRADITION** — a traditional tuning ladder, unverified; the
  organ↔frequency mapping is folklore, not calibration (Meridian series —
  kept and labeled, never dressed as science).
- **MEASUREMENT** — a camera measurement, never a diagnosis (the Reading).
- **ORIENTATION** — an orientation of the field, not a clinical protocol
  (Séance protocols).

The tag never softens into marketing and never hardens folklore into a
citation it hasn't earned. A feature with no honest tier is not shipped.

---

## 10 · PROHIBITIONS

Kept short so it can be enforced.

1. No glossy gradients, glassmorphism, neumorphism, drop shadows.
2. No chakra graphics, rainbow scales, lotus/mandala clipart, zodiac.
3. No rounded cards, no floating action buttons, no mobile-app grammar.
4. No decorative rotation, parallax, confetti, or motion without a driver.
5. No bold type, no type above 28px, no second typeface.
6. No pure black, no pure white, no saturated hue.
7. No fake data — every visual quantity traces to the live signal.
8. No wellness vocabulary — healing, balancing, energy work, alignment.
9. No onboarding tours, badges, streaks, or gamification of any species.
10. No decoration. When in doubt: reveal a force, or remove the pixel.

---

*Laboratory for Somatic Acoustics · SM-01/A · set in IBM Plex Mono ·
every line is a force · every color is matter*
