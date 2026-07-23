# SOMA Studio 0.2.0 — Windows RC handoff

This document is the concise release handoff. Historical investigation remains
in the other handoff files; current contract truth lives in
`docs/VERSION_CONTRACT.md` and Mac translation instructions live in
`docs/MACOS_TRANSLATION.md`.

## Release identity

- App: **0.2.0**
- Engine: **SM-01 2.4.0**
- Engine hash: **`101c9e3e`**
- Recipe: **v2**
- Windows installer source commit: **`20617328cdfa1c7e5dbbec2f30958c39460c26d1`**
- Branch used for acceptance: **`codex/windows-final`**

## Implemented behavior

- Seven PLAYED instruments: SINE, TRIANGLE, SAW, SQUARE, PROPHET I,
  PROPHET II and STEINWAY.
- Named `SOMA.play` actions shared by computer keyboard, MIDI and future
  control surfaces.
- SOLO gates the automatic Field while preserving performed notes.
- WITH FIELD preserves performed notes plus current Field behavior.
- CHORDS applies active suite offsets to each pressed root, releases whole
  key-owned groups and enforces a 24-voice atomic ceiling.
- Generic MaterialVoice registry path: Prophet II loops five C1–C5 anchors;
  Steinway strikes one C2–C5 BufferSource per note with trim and natural tail.
- LOOP PLAYED requires CLOCKED PULSE, starts at the next bar, captures
  `playGain` only for exactly 4 or 8 bars, and banks a normal frozen layer.
- FREEZE listening is OVER or FROZEN ONLY. Capture monitoring temporarily
  restores only the selected source.
- TAPE PITCH / SPEED is an honest global playback-rate law from -12 to +12
  semitones and is unavailable while LOCK holds time.
- Recipe v2 seals selected Material, play mode and required chord state.
- Genuine 2.3.0/v1 Moments migrate only through the exact `ec828b4d`
  conditional door and are never rewritten.
- `applyPerf` and `setChamber` share the equal-power wet-gain law.
- Steinway provenance records only the operator's owned/controlled statement;
  the four anchors are public `role: played` assets.

## Verification status

- Automated suite: **227/227 passing** at the installer source commit.
- Focused chamber regression: **5/5 passing**; both `applyPerf` writes use
  the same equal-power `wetGain()` law as `setChamber`.
- `npm run desktop:prepare`: exit 0.
- `npm run desktop:build:windows`: exit 0.
- Rendered browser and installed-app QA: 1440, 1152 and 960 CSS px, then back
  to 1440. No document or right-rail overflow; SCHUMANN and CONCENTRATION
  remain complete; CHAIN never collides; compact spine wording restores.
- Installed-app WebAudio verification covered all seven instrument identities,
  releases, SOLO/WITH FIELD/CHORDS routing, chord ownership/ceiling, recipe v2
  round-trip, chamber law, exact 4B/8B PLAYED capture, rings, undo, OVER,
  FROZEN ONLY, capture monitoring, FREE/LOCK, global tape rate and TAPE input.
- A real packaged keyboard event created a three-oscillator SQUARE voice and
  key-up returned the played-voice count to zero. No console errors remained.

## Windows installer evidence

- Installer:
  `src-tauri/target/release/bundle/nsis/SOMA Studio_0.2.0_x64-setup.exe`
- Size: **70,744,533 bytes**
- Timestamp: **2026-07-23 16:21:24.1144019 +02:00**
- SHA-256:
  **`DF99FEF16FE251274C79BBD55582D77307CFAD28598FF8B565C608DCEF14E18F`**
- Installer source commit:
  **`20617328cdfa1c7e5dbbec2f30958c39460c26d1`**
- Chamber correction commit:
  **`a86e32e54c5db562c128810857bc6835ca67e4e8`**
- Upgrade path exercised: existing install was brought to 0.1.1, then the
  generated setup installed 0.2.0 over it at the same location. Registry,
  executable and uninstaller all report 0.2.0.

## Remaining acceptance limits

- No physical MIDI device was available. MIDI callbacks and tests use the same
  named note-on/note-off actions as the verified keyboard path.
- Windows display settings were not globally changed. The installed Tauri
  WebView was exercised at the required effective 1440/1152/960 CSS widths.
- Programmatic audio routing and non-empty capture passed; a human must still
  perform the subjective listening pass on the installed artifact.
- There was no pre-existing production deployment. A CLI discovery probe using
  `vercel ls --yes` unexpectedly created and linked the empty
  `echofields-projects/somatone` project to GitHub; it has zero deployments.
  Do not treat it as the established production target or publish to it until
  the operator explicitly confirms that project/domain.

## Mac session

Branch from the checkpoint SHA supplied with this handoff, never from a dirty
Windows tree. Limit the Mac branch to compatibility and packaged validation:

- camera/microphone usage strings and entitlements;
- Ogg/WKWebView decode verification;
- ScriptProcessor/TAPE/FREEZE/LOOP PLAYED validation;
- Retina aperture/scope/CAPTURE rings;
- unsigned private build and file/save/load checks.

If Mac discovers a shared PLAYED, FREEZE, recipe or audio defect, report it to
the Windows branch. Fix shared behavior once, rebuild Windows, then bring that
commit to Mac. Signing and notarization remain later.