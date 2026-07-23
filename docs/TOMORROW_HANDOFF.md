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
- Windows release code checkpoint: **WINDOWS_RELEASE_COMMIT**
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

- Automated suite: **227/227 passing** at the release checkpoint.
- Rendered browser QA: 1440, 1152 and 960 CSS px, then 960 back to 1440.
- No document or right-rail overflow.
- SCHUMANN and CONCENTRATION remain complete.
- CHAIN caption does not collide with stance controls.
- PLAYED and CAPTURE drawers stay within the viewport.
- Compact readouts preserve mode semantics and restore full wording on widen.

## Windows acceptance still required

Do not call the release finished until these fields are replaced with evidence:

- Installer: **PENDING**
- Size / timestamp / SHA-256: **PENDING**
- Installed-over-0.1.1 packaged acceptance: **PENDING**
- Packaged UI/audio/recording/Moment acceptance: **PENDING**
- Accepted release commit: **PENDING**
- Production URL/deployment identifier: **PENDING**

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