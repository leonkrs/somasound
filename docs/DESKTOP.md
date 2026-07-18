# SOMA Studio — Desktop shell

> Native API, `.soma` lifecycle, sound-input architecture and the frontend
> work assigned to Codex live in [DESKTOP_PRODUCTIZATION_SPEC.md](DESKTOP_PRODUCTIZATION_SPEC.md).

This branch wraps the existing SOMA.TONE instrument in **Tauri v2** without redesigning the interface or replacing the acoustic engine.

## What this first translation does

- keeps the current static HTML/CSS/JavaScript application intact;
- runs it inside a native Windows/macOS desktop shell;
- preserves the current Web Audio, canvas, local storage, camera and `.soma` browser workflows;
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

## Deliberately not included in this translation

- no interface redesign;
- no rewrite of the audio engine in Rust;
- no new microphone/guitar input path;
- no native `.soma` file association or double-click handler yet;
- no updater, licensing or account system;
- no final branding/icon/signing/notarization.

## Known offline blocker

`src/lenses/handmade.js` currently downloads MediaPipe Tasks Vision, its WASM files and the hand-landmarker model from external URLs. The desktop shell itself is local, but HANDMADE is not yet fully offline. The next offline pass should vendor those exact assets and change only their loading paths, preserving the current hand protocol and behavior.
