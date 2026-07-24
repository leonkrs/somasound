# SOMA Studio 0.2.0 RC2 — external Mac acceptance protocol

For Martial, on a Mac that is not the build machine. The engineering pass
proved the packaged HANDMADE pipeline initializes and processes synthetic
frames; what no machine can prove — a real hand shaping real sound from a
downloaded installation — is this protocol. Record observed facts, not
expectations.

Release label: **SOMA Studio 0.2.0 RC2 — private beta** ·
unsigned (ad-hoc only) · not notarized · not Mac App Store · arm64 ·
minimum macOS 14.

## A · File verification

1. Download `SOMA Studio_0.2.0_RC2_aarch64.dmg`.
2. In Terminal: `shasum -a 256 "SOMA Studio_0.2.0_RC2_aarch64.dmg"`.
3. Confirm the value matches the engineering report exactly. Stop if not.

## B · Installation

1. Open the DMG.
2. Drag SOMA Studio into Applications.
3. Eject the DMG.
4. Open SOMA Studio from Applications by ordinary double-click.
5. If blocked, Control-click the app → Open → Open.
6. If still blocked, record the exact macOS message, then — private-beta
   fallback only:
   `xattr -dr com.apple.quarantine "/Applications/SOMA Studio.app"`
7. Record the installation level required:
   **A** ordinary double-click · **B** Control-click → Open · **C** xattr.

## C · Camera

1. System Settings → Privacy & Security → Camera → SOMA Studio enabled.
2. Quit every other camera-using application.
3. Relaunch SOMA.
4. Enter HANDMADE (lens L·13) and press inside the aperture.
5. Record the displayed startup stage text.
6. On any failure the aperture names its exact stage (for example
   `CAMERA STREAM FAILED · NOTREADABLEERROR`, `MEDIAPIPE MODULE FAILED`,
   `HAND ENGINE FAILED`) and shows **⎘ COPY DIAGNOSTIC** — press it and
   paste the copied text into your report. It contains stages and error
   names only: no images, no landmarks, no personal paths.

## D · Real hand

Test: one open hand · moving hand · pinch · hand leaving and returning ·
a second activation · windowed · fullscreen.

Confirm, in order: the camera opens · OBSERVING appears · your hand is
represented live · at least one station is entered (index pinch = APERTURE)
· a hand-controlled parameter audibly changes the sound · leaving HANDMADE
closes the camera (indicator light off) · returning reopens it cleanly ·
everything still works after quitting and reopening SOMA.

## E · Core ten-minute smoke

ENGAGE · sound arrives · PROPHET II plays · STEINWAY plays · SOLO ·
WITH FIELD · CHORDS · one FREEZE layer banks and is audible · save ·
quit · reopen · reload the saved state.

## F · Startup and Back

- Fresh start with no recovery: the instrument appears without any panel;
  if startup takes a moment, a plain `SOMA — LOADING THE INSTRUMENT…`
  plate shows and disappears by itself.
- After force-quitting mid-session and relaunching: **PREVIOUS FIELD
  FOUND** offers **RESUME FIELD** / **START FRESH**. Escape must NOT make
  the panel disappear — it waits for your decision.
- RESUME FIELD restores the previous state; START FRESH enters a clean
  field.
- Escape closes only the topmost layer (drawer, codex, station,
  fullscreen — one step at a time). Command+[ does the same.
- OBSERVE/CHAMBER steps back to the bench; the sounding field never dies
  from a Back step.

## Result template

    INSTALLATION LEVEL:   A / B / C
    HANDMADE:             PASS / FAIL
    FAILED STAGE:         —
    COPIED DIAGNOSTIC:    —
    REAL HAND DETECTED:   YES / NO
    HAND SHAPED SOUND:    YES / NO
    CORE SMOKE:           PASS / FAIL
    STARTUP:              PASS / FAIL
    BACK:                 PASS / FAIL
    BLOCKER:              —
