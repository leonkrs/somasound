# SOMA Studio — Desktop shell

> Native API, `.soma` lifecycle, sound-input architecture and the frontend
> work assigned to Codex live in [DESKTOP_PRODUCTIZATION_SPEC.md](DESKTOP_PRODUCTIZATION_SPEC.md).

This branch wraps the existing SOMA.TONE instrument in **Tauri v2** without redesigning the interface or replacing the acoustic engine.

## What this desktop pass does

- keeps the current static HTML/CSS/JavaScript application intact;
- runs it inside a native Windows/macOS desktop shell;
- preserves the current Web Audio, canvas, local storage and camera workflows;
- connects native and browser file delivery through one platform adapter;
- opens, validates, migrates and saves versioned `.soma` documents;
- handles cold-start and running-instance `.soma` launches;
- maintains bounded recent sessions and debounced local recovery;
- routes SAVE, STEMS, TAPE, FILE PLATE and processed-input WAV files through native shelves;
- vendors HANDMADE's MediaPipe module, WASM and hand-landmarker model for offline use;
- extends the existing PCM tape path with input-device choice, explicit monitoring and processed WAV recording;
- creates an NSIS Windows installer target;
- creates macOS `.app` and `.dmg` targets;
- declares macOS camera and microphone permission descriptions;
- prepares only runtime files for the final bundle.

## Run locally

Prerequisites: Node.js, Rust and the platform requirements listed by Tauri.

```bash
npm install
npm run desktop:dev
```

The existing browser version remains available exactly as before:

```bash
npx http-server -p 8080
```

## Build

Windows:

```bash
npm run desktop:build:windows
```

macOS:

```bash
npm run desktop:build:macos
```

The bundles are emitted under `src-tauri/target/release/bundle/`.

## Validation gate before merge

The branch is not release-ready until the following are exercised on physical machines:

1. the native window boots without a network request for the core instrument;
2. ENGAGE starts audio and every existing lens remains functional;
3. SAVE, STEMS, TAPE, FILE PLATE, LOAD, BANK and `.soma` upload still behave correctly;
4. local storage survives restart;
5. Windows WebView2 camera permission and HANDMADE work;
6. macOS camera permission and HANDMADE work;
7. sustained audio runs without clicks, dropouts or unexpected suspension;
8. Windows NSIS installation and uninstall are clean;
9. macOS `.app` and `.dmg` open correctly before signing/notarization work begins.

## Deliberately not included in this pass

- no interface redesign;
- no rewrite of the audio engine in Rust;
- no updater, licensing or account system;
- no final branding/icon/signing/notarization.

## Runtime assets and recording

HANDMADE uses the pinned MediaPipe Tasks Vision 0.10.14 module, WASM files and
hand-landmarker model under `assets/mediapipe/`. Its runtime loader contains no
external URL.

Live input reuses the instrument's existing `AudioContext`, input node and
post-limiter `tapeDest`. Recording remains lossless PCM encoded by the existing
`encodeWav()` path; this pass does not add `MediaRecorder`, WebM or Opus.
