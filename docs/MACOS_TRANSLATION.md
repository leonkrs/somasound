# SOMA — macOS translation brief

Translate the frozen Windows release; do not redesign it and do not build the
Mac artifact in the Windows session.

- App: **SOMA Studio 0.2.0**
- Engine: **SM-01 2.4.0** (`101c9e3e`)
- Recipe: **v2**
- Windows installer source commit: **`20617328cdfa1c7e5dbbec2f30958c39460c26d1`**
- Chamber correction commit: **`a86e32e54c5db562c128810857bc6835ca67e4e8`**
- Golden legacy identity: SM-01 2.3.0 / `ec828b4d`

## Audio bus graph

```text
bank + suite + bass + figure + noise ─ synthBus ┐
bed + input + ambience                ─ sourceBus├─ fieldGate ─┐
shimmer                              ─ shimmerGate            │
PLAYED synth/MaterialVoice           ─ playGain ──────────────┼─ sum
                                                             │
sum → filter → shaper → breath → dry/chamber/echo → liveBus ─┤
frozen BufferSources                              → freezeBus ─┤
                                                             ↓
master → analyser → adaptiveGain → OUTPUT → limiter → device + TAPE
```

BALANCE crossfades the complete PLAYED bus against the complete Field.
PLAYED level remains independent. Instrument selection never mutates Field
state.

## Performance laws

- **SOLO:** Field and other automatic background layers are gated; performed
  keyboard/MIDI notes remain audible.
- **WITH FIELD:** PLAYED and the current Field run together.
- **CHORDS:** Field is silent by default. The pressed note is a temporary root;
  the active suite chord offsets create one bounded voicing. Note-off releases
  every voice owned by that key. Repeats retrigger atomically. The ceiling is
  24 voices and steals complete oldest key groups, never orphan voices.

The generic MaterialVoice registry path serves keyboard, MIDI and named
application actions. Prophet II uses five C1–C5 looping anchors and the
declared 60-second loop. Steinway uses four C2–C5 struck anchors, one
BufferSource per note, recorded attack, trim calibration and natural release.
Prophet I's legacy continuous loop path is unchanged.

**LOOP PLAYED** accepts 4 or 8 bars only while PULSE is CLOCKED. ARM targets
the next bar, taps `playGain` only, trims at exact sample-time boundaries,
and banks an ordinary frozen layer managed by the existing rings, undo and
guarded clear. FREE PULSE refuses with `CLOCK PULSE TO LOOP PLAYED`.

FREEZE has one monitor law:

- **OVER:** live + frozen.
- **FROZEN ONLY:** frozen after banking; the selected capture source is
  temporarily monitored while recording, then live returns to mute.

**TAPE PITCH / SPEED** is global, -12 to +12 semitones, with
`playbackRate = 2^(semitones/12)`. Pitch and duration move together. Layer
phase/count remain coherent. It is unavailable in LOCK, which holds time.

The chamber regression is closed: `applyPerf` and `setChamber` both use
the equal-power `wetGain()` curve.

## Moment migration

Recipe v2 seals PLAYED instrument/material, play mode and required chord
state. The 2.3.0 golden fixture opens only through the conditional legacy
door: exact old hash plus genuine v1 with no material, figure, body, room,
form, played or play-mode state. Accepted v1 state is normalized only in
memory. Foreign hashes, future versions and old-hash/v2 payloads refuse.

Frozen PCM remains ephemeral: never in Moment JSON, localStorage or offline
plate rendering.

## Assets shipping

The bundle contains 43 Ogg assets and 4 MP3 chamber assets. The public bank
manifest has 39 entries. The newly public PLAYED-only owned recordings are:

- `steinway_c2.ogg` — 912,475 bytes
- `steinway_c3.ogg` — 743,723 bytes
- `steinway_c4.ogg` — 553,339 bytes
- `steinway_c5.ogg` — 426,191 bytes

They are recorded as the operator's owned and controlled recordings, with no
University of Iowa attribution and no broader rights claim.

## Windows reference artifact

The accepted Windows reference installer was built from
`20617328cdfa1c7e5dbbec2f30958c39460c26d1`:

- `src-tauri/target/release/bundle/nsis/SOMA Studio_0.2.0_x64-setup.exe`
- 70,744,533 bytes
- 2026-07-23 16:21:24.1144019 +02:00
- SHA-256
  `DF99FEF16FE251274C79BBD55582D77307CFAD28598FF8B565C608DCEF14E18F`

Automated tests were 227/227. The focused chamber suite is 5/5. Installed-app
programmatic acceptance passed at effective 1440/1152/960 CSS widths and
covered all instruments, keyboard note ownership, play modes, v2 round-trip,
4B/8B PLAYED loops, FREEZE monitoring/rate, TAPE capture and chamber parity.
No physical MIDI device was available, and subjective listening remains a
human acceptance item.

## macOS blockers and verification

1. **Camera/microphone usage strings.** Add truthful
   `NSMicrophoneUsageDescription` and `NSCameraUsageDescription` entries
   before exercising line input, scan or HANDMADE. Hardened distribution also
   needs audio-input/camera entitlements.
2. **Ogg in WKWebView.** Verify `decodeAudioData` for Prophet, Steinway and
   Field Ogg assets on the minimum supported macOS/WKWebView. Do not change the
   Windows bytes silently; dual-format assets are the bounded fallback.
3. **ScriptProcessor.** TAPE and FREEZE/LOOP PLAYED use deprecated
   `ScriptProcessorNode`. Validate non-empty capture, exact 4B/8B return,
   OVER/FROZEN ONLY, FREE drift and LOCK alignment in WKWebView.
4. **Retina canvas.** Validate aperture, scope and CAPTURE rings at DPR 2 for
   sharp scaling and correct hit regions.
5. **Audio and files.** Confirm the first ENGAGE gesture starts AudioContext,
   all seven instruments release cleanly, TAPE hears frozen layers, offline
   plates exclude loops, and save/load plus the 2.3.0 golden Moment work.
6. **Signing/notarization later.** An unsigned private build is sufficient for
   translation QA. Public distribution needs the established Apple signing,
   hardened runtime and notarization workflow.

Do not implement plugins, licensing, Figure kernel, Rooms, Forms, a visual
redesign or new looper editing during the Mac translation.
