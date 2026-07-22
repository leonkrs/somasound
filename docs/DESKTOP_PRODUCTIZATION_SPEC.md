# SOMA Studio — Desktop productization spec

Implementation contract for the native layer of `feat/tauri-desktop`.
Native side (this document's author) is built. Frontend side is assigned to
Codex in §16.

Status of every claim here: **verified** = exercised on this machine;
**built, unverified** = code exists and compiles but has not been run against
an installed build; **not built** = assigned work.

---

## 1 · Current architecture

SOMA remains a static HTML/CSS/JavaScript instrument. Tauri v2 wraps it; it
does not replace any part of it.

```
index.html + src/**  ──►  dist/  ──►  Tauri asset protocol  ──►  WebView2 / WKWebView
   (unchanged)          desktop-prepare.mjs                          │
                                                                     │ invoke()
                                                          src-tauri/src/commands.rs
                                                          src-tauri/src/soma.rs
                                                                     │
                                                          Documents/SOMA/**
```

- The acoustic engine is Web Audio, in `src/engine/audio.js`, untouched.
- There is **no bundler and no frontend build step**. `desktop-prepare.mjs`
  copies runtime files into `dist/`; that is the whole "build".
- Because there is no bundler, the frontend cannot `import` Tauri plugin JS
  packages. `app.withGlobalTauri` is therefore `true`, and all native access
  goes through `window.__TAURI__.core.invoke(...)`.
- The dialog and opener plugins are driven **from Rust only**. The webview is
  granted no plugin permissions; capabilities remain `core:default`.

Dev runs against `http://127.0.0.1:1420` (http-server). Production runs from
the bundled asset protocol. These are different origins — see §13.

---

## 2 · Ownership boundary

| Native (built) | Frontend (Codex) |
|---|---|
| `src-tauri/**` | `src/**`, `*.html` |
| Filesystem access, path resolution, sanitization, atomic writes | Choosing *what* to save and *when* |
| Native dialogs | Buttons that call them |
| `.soma` association + launch handling | `.soma` schema, parsing, versioning |
| Window/bundle/installer config | UI, layout, copy |
| Audio **device permission surface** | All audio DSP, routing, recording |

The native layer never parses `.soma`, never touches audio, and never decides
file naming policy beyond making a name legal.

---

## 3 · Directory structure

Created at startup, resolved via Tauri's path resolver (never a hard-coded
user name):

```
Documents/SOMA/
  Sessions/      .soma session documents
  Banks/         sound banks
  Room Prints/   FILE PLATE output
  Recordings/    live takes (TAPE) and processed input recordings
  Exports/       rendered mixes and stems
  Recovery/      autosave / crash recovery
```

Resolution order: `document_dir()` → `home_dir()/Documents` → `app_data_dir()`.
Shelf identifiers in the API are camelCase: `sessions`, `banks`, `roomPrints`,
`recordings`, `exports`, `recovery`.

---

## 4 · Native commands

All are called as `await window.__TAURI__.core.invoke(name, args)`.
Rust `snake_case` parameters arrive as `camelCase` from JS.

| Command | Args | Returns |
|---|---|---|
| `get_soma_directories` | — | `SomaDirectories` |
| `ensure_soma_directories` | — | `SomaDirectories` |
| `save_text_document` | `{ target, contents }` | `SavedDocument` |
| `save_binary_document` | `{ target, contents }` (base64) | `SavedDocument` |
| `read_text_document` | `{ path }` | `string` |
| `list_recent_documents` | `{ dir, limit? }` | `DocumentEntry[]` |
| `open_file_dialog` | `{ filters?, multiple? }` | `string[]` |
| `save_file_dialog` | `{ defaultName?, filters? }` | `string \| null` |
| `reveal_in_file_manager` | `{ path }` | `null` |
| `get_launch_document` | — | `string \| null` |

---

## 5 · Argument and return shapes

```ts
type SomaDir = 'sessions' | 'banks' | 'roomPrints' | 'recordings'
             | 'exports' | 'recovery';

type SomaDirectories = {
  root: string; sessions: string; banks: string; roomPrints: string;
  recordings: string; exports: string; recovery: string;
};

// Where a write lands. Either dir+name, or a path already chosen in
// save_file_dialog. Supplying a path that was NOT chosen in a dialog is
// refused with code 'denied'.
type WriteTarget = {
  dir?: SomaDir;
  name?: string;
  path?: string;
  overwrite?: boolean;   // default false
};

type SavedDocument = {
  path: string;
  name: string;      // the name actually written
  renamed: boolean;  // true when the requested name was taken
};

type DocumentEntry = {
  path: string; name: string; bytes: number;
  modified: number | null;  // ms since epoch
};

type DialogFilter = { name: string; extensions: string[] };
```

Write semantics:

- Names are sanitized: path separators stripped, `<>:"/\|?*` and control
  characters replaced, trailing dots/spaces removed, Windows reserved names
  (`CON`, `COM1`, …) prefixed, length capped at 120 chars preserving the
  extension. Empty → `untitled`.
- **Nothing is ever silently overwritten.** With `overwrite: false` (default)
  a taken name steps aside to `name-2.soma`, and `renamed: true` is returned.
  Show that to the user.
- Writes are atomic: temp file in the same directory, then rename. An
  interrupted save leaves the previous file intact.
- Binary crosses IPC as **standard base64** (`contents`). A JSON number array
  is unusable for multi-megabyte audio.

Read semantics: a path is readable only if it is inside `Documents/SOMA/` or
was handed over by the user through `open_file_dialog` / launch. Anything else
returns `denied`. Parent-directory traversal is rejected outright.

---

## 6 · Error shape

Every command rejects with one object:

```ts
type SomaError = { code: string; message: string };
```

| `code` | Meaning |
|---|---|
| `io` | Filesystem failure; `message` is the OS text |
| `denied` | Outside the SOMA root, or a path not granted by a dialog |
| `not-found` | No file at that path |
| `bad-request` | Neither `dir`+`name` nor `path` supplied |
| `bad-base64` | `save_binary_document` payload did not decode |
| `dialog-failed` | The native dialog thread failed |
| `reveal-failed` | The OS file manager refused |
| `no-data-root` | No Documents/home/app-data directory resolvable |

Branch on `code`; show `message`. Never assume a rejection is a string.

---

## 7 · `.soma` document lifecycle

`.soma` stays a transparent, versioned, human-readable SOMA document. It is
not encrypted and not a native format — **the schema belongs to the frontend**.

```
new      → in-memory
save     → save_text_document { target: { dir:'sessions', name:'<name>.soma' } }
save as  → save_file_dialog → save_text_document { target: { path } }
open     → open_file_dialog → read_text_document { path }
launch   → get_launch_document → read_text_document { path }
re-open  → 'soma://open-document' event → read_text_document { path }
```

Saving is atomic and non-clobbering (§5). The native layer never validates or
migrates the contents; version negotiation is the frontend's job.

---

## 8 · File association behaviour

Declared in `bundle.fileAssociations` — ext `soma`, role `Editor`, mime
`application/x-soma`.

- **First launch by double-click:** the path arrives in `argv`. The native
  layer keeps it and hands it over once, on request, via
  `get_launch_document`. Call this during startup.
- **Double-click while SOMA is already open:** `tauri-plugin-single-instance`
  prevents a second instrument. The running window is focused and receives
  the event `soma://open-document` with the absolute path as payload:

  ```js
  await window.__TAURI__.event.listen('soma://open-document', ({ payload }) => {
    // payload: string — already read-granted
  });
  ```

  Register this listener **before** calling `get_launch_document`.
- Both paths are auto-granted for reading.
- Windows association registers under HKCU (per-user install, no elevation).

**Built, unverified.** Double-click behaviour must be tested against an
installed build (§9 of the acceptance checklist).

---

## 9 · Autosave and recovery

Native provides the shelf and the atomic write; **policy is the frontend's**.

Expectation:
- Autosave the working session to `recovery/` on a timer and before window
  close, as a normal `.soma` document with `overwrite: true` and a stable
  name (e.g. `current.soma`) so recovery does not accumulate.
- On startup, if a recovery document exists and is newer than the last
  explicit save, offer to restore.
- Clear it after a clean explicit save.

Atomicity is already guaranteed, so a crash mid-autosave cannot corrupt the
previous recovery file.

---

## 10 · Sound-input architecture

**The engine already implements live input.** This was verified by reading
`src/engine/audio.js`; it is not new work. Do not rebuild it.

Existing signal path:

```
getUserMedia ─► MediaStreamSource ─► inputGain ─► sum ─► filter ─► shaper
   ─► breath ─► [chamber / echo] ─► master ─► analyser ─► adaptive
   ─► limiter ─┬─► ctx.destination        (what you hear)
               └─► tapeDest               (the tape head)
```

Live input therefore already passes through SOMA's whole existing signal path,
exactly as the product requires. Existing API on the engine instance:

| Member | Behaviour |
|---|---|
| `await openInput()` | getUserMedia with `echoCancellation/noiseSuppression/autoGainControl: false`, stereo; connects to `inputGain`; attaches a raw-input analyser |
| `closeInput()` | Ramps `inputGain` to 0, disconnects, **stops all tracks** |
| `inputMeter()` | RMS of the raw input, 0..~1 |
| `setInputLevel(v)` | The INPUT fader |
| `await captureInput(seconds)` | Lossless PCM grab into an `AudioBuffer` |
| `startTape()` / `stopTape()` | Live take of the processed output → `AudioBuffer` |
| `nodes.inputGain` | The injection point |
| `nodes.tapeDest` | `MediaStreamDestination` fed from the limiter |

Rules already satisfied by the existing code: monitoring is **off by default**
(`inputGain.gain.value = 0`), browser "helpfulness" is refused, tracks are
stopped on `closeInput()`.

**Codec decision — deliberately not MediaRecorder.** SOMA already records to
lossless PCM and encodes WAV via `encodeWav()` in `src/util/wav.js`; SAVE,
STEMS and TAPE all produce `.wav`. Introducing `MediaRecorder` would ship
WebM/Opus and be a *regression* in fidelity for an acoustic instrument.
v1 reuses the existing PCM → `encodeWav` path. No codec limitation to
document, because none is being introduced.

What is genuinely missing is small:

1. **Device selection.** `openInput()` takes no `deviceId`.
2. **Destination.** Takes are delivered as browser downloads, not into
   `Recordings/`.
3. **Teardown on window close.** `closeInput()` is not called on app exit.

---

## 11 · Expected engine injection API

Codex extends the existing engine minimally — no new engine, no duplication:

```js
// src/engine/audio.js
async openInput(deviceId)     // pass through to getUserMedia:
                              //   audio: { deviceId: { exact: deviceId }, ... }
                              // keep every existing constraint unchanged;
                              // when deviceId is undefined, behave exactly as today

// new, thin:
async listInputDevices()      // navigator.mediaDevices.enumerateDevices()
                              // filtered to kind === 'audioinput'
                              // MUST be called only AFTER openInput() has
                              // resolved once — labels are empty before
                              // permission is granted
```

Everything else (`closeInput`, `inputMeter`, `setInputLevel`, `startTape`,
`stopTape`) is used unchanged.

Feedback safety: monitoring must stay off until the user arms it, and the UI
must warn when input is armed without headphones — the engine comment already
states "Headphones, or feedback."

---

## 12 · Processed-recording lifecycle

```
arm      → openInput(deviceId)          (permission prompt on first use)
monitor  → setInputLevel(v)             (0 = armed but silent; default)
record   → startTape()                  (captures the processed output)
stop     → stopTape() → AudioBuffer
encode   → encodeWav(buffer)            → Uint8Array
deliver  → save into Recordings/        (native)  or download (browser)
disarm   → closeInput()                 (stops tracks)
close    → closeInput() on window close
```

Native delivery:

```js
const bytes = encodeWav(audio.stopTape());
const b64 = base64FromBytes(bytes);           // chunked; see §13
await invoke('save_binary_document', {
  target: { dir: 'recordings', name: `somatone-take-${stamp()}.wav` },
  contents: b64,
});
```

---

## 13 · Browser fallback

The instrument must keep working with no Tauri present. One shim, one branch:

```js
export const isDesktop = typeof window.__TAURI__ !== 'undefined';

export async function deliver(bytes, name, type, dir) {
  if (!isDesktop) return downloadBytes(bytes, name, type);   // existing path
  const saved = await window.__TAURI__.core.invoke('save_binary_document', {
    target: { dir, name },
    contents: base64FromBytes(bytes),
  });
  return saved;   // { path, name, renamed }
}
```

Route the existing callers through it: SAVE/STEMS → `exports`, TAPE →
`recordings`, FILE PLATE → `roomPrints`, session save → `sessions`.

`base64FromBytes` must chunk — `String.fromCharCode(...bytes)` blows the call
stack on multi-megabyte WAVs. Use ~8 KB chunks, or `FileReader.readAsDataURL`.

Storage note: `localStorage` is per-origin. Dev (`http://127.0.0.1:1420`) and
the installed app (`https://tauri.localhost`) therefore have **separate**
stores. This is expected, not a bug, but it means dev-mode state does not
appear in the installed app.

---

## 14 · Windows / macOS differences

| | Windows | macOS |
|---|---|---|
| Webview | WebView2 (Edge/Chromium) | WKWebView |
| Origin | `https://tauri.localhost` | `tauri://localhost` |
| Installer | NSIS, per-user, no elevation | `.app` + `.dmg` |
| Association | HKCU registry | `CFBundleDocumentTypes` |
| Mic/camera consent | WebView2 prompt | OS prompt + `Info.plist` strings (present) |
| Drag and drop | `dragDropEnabled: false` **required** | same setting, applied both |
| Signing | Authenticode (not done) | codesign + notarization (not done) |

`dragDropEnabled: false` is set because Tauri's own config schema states:
"Disabling it is required to use HTML5 drag and drop on the frontend on
Windows." `src/main.js` listens for HTML5 `drop` and reads
`e.dataTransfer.files`, so without this the existing `.soma` drop target is
dead on desktop.

---

## 15 · Known limitations

1. **HANDMADE is not offline.** `src/lenses/handmade.js` fetches MediaPipe
   Tasks Vision, its WASM, and the hand-landmarker model from `cdn.jsdelivr.net`
   and `storage.googleapis.com`. Everything else runs local. Until those are
   vendored, "usable offline after installation" is true for the instrument
   but false for HANDMADE. This is the single largest gap against product law.
2. **Nothing is signed.** Windows SmartScreen will warn; macOS Gatekeeper will
   block without right-click → Open.
3. **`.soma` association: native half proven, round-trip not.** An installed
   build resolves a double-clicked `.soma`, and single-instance correctly
   refuses to open a second instrument. The *frontend* does not yet listen for
   `soma://open-document` or call `get_launch_document`, so the document is
   accepted and then ignored. Codex task 3 closes this.
7. **Uninstall leaves one empty registry key.** `HKCU\Software\Classes\.soma`
   survives with an empty default value and an empty `SOMA Document_backup`
   value. The association itself is correctly cleared — `.soma` reverts to an
   unknown type — so this is cosmetic residue from Tauri's upstream
   `FileAssociation.nsh` macro, not a broken association. Removing it would
   need a custom NSIS `installerHooks`; not worth it yet.
8. **The single-instance plugin creates a visible helper window**
   (`com.echofield.somastudio-siw`). It renders nothing, but it is the first
   window enumerated for the process, so `Process.MainWindowTitle` reports it
   instead of the instrument. Cosmetic; noted so it is not mistaken for a bug
   later.
4. **Binary IPC is base64** — ~33% overhead. Acceptable for takes; revisit if
   very long recordings become normal.
5. **No updater.** Installing a new version over an old one is untested.
6. **macOS is CI-compiled only.** Compilation is not runtime verification.

---

## 16 · Tasks assigned to Codex

1. **`deliver()` shim** (§13) with chunked base64, and route SAVE, STEMS,
   TAPE, FILE PLATE and session save through it. Browser path unchanged.
2. **Session save/open** against `sessions/`, using `save_file_dialog` /
   `open_file_dialog` for explicit Save As / Open. Surface `renamed: true`.
3. **Launch + re-open handling** (§8): listen for `soma://open-document`
   first, then call `get_launch_document` once at startup.
4. **Autosave to `recovery/`** (§9) with restore-on-startup.
5. **`openInput(deviceId)` + `listInputDevices()`** (§11) — minimal engine
   extension, no duplication.
6. **Input UI**: device picker, arm/disarm, monitor on/off (off by default),
   record/stop, save into `Recordings/`. Warn about feedback when armed.
7. **`closeInput()` on window close** so microphone tracks are released.
8. **A "Show in folder" affordance** using `reveal_in_file_manager`.
9. **Vendor MediaPipe** for HANDMADE — change only the loading paths, preserve
   the hand protocol and behaviour exactly (limitation 1).

Do not redesign the interface. Do not touch the acoustic engine beyond item 5.

---

## 17 · Acceptance checklist

Native, verified on this machine:

- [x] `cargo check` clean, no warnings
- [x] 5 unit tests pass (sanitization, traversal, reserved names, truncation, argv)
- [x] `npm install` clean from an empty tree
- [x] `npm run desktop:dev` launches; window renders the real instrument
- [x] No Rust panic; no missing local assets; only external requests are MediaPipe

Windows, verified against an **installed** build on this machine:

- [x] NSIS installer runs silently, per-user, **no elevation**
- [x] Installs to `%LOCALAPPDATA%\SOMA Studio`; Start Menu entry created
- [x] Version metadata correct (SOMA Studio · echofield · © echofield · 0.1.0)
- [x] Launches from the bundled asset protocol — no dev server, all local
      assets resolve
- [x] Native setup creates all six `Documents/SOMA` folders on first run
- [x] `.soma` association registers under HKCU and resolves on double-click
- [x] Single instance: double-clicking `.soma` while running does **not**
      open a second instrument
- [x] Launch → graceful close → cold start via the document
- [x] Uninstall removes binary, shortcut, ProgID and uninstall entry;
      user data in `Documents/SOMA` correctly preserved (one empty registry
      key remains — limitation 7)
- [x] Reinstall works; association restored

Windows, still requiring a **manual** pass (cannot be automated from here):

- [ ] Drag a `.soma` onto the window — the frontend `drop` handler fires
      (config is correct; the gesture itself is untested)
- [ ] Camera permission prompt; HANDMADE tracks hands
- [ ] Microphone permission prompt; input reaches the engine
- [ ] Save/load/stems/tape land in the right SOMA folders — **blocked until
      Codex task 1**, since the frontend still uses browser downloads
- [ ] `localStorage` survives restart
- [ ] Sustained audio: no clicks, dropouts or suspension
- [ ] True upgrade: install 0.1.1 over an installed 0.1.0 (only same-version
      reinstall has been exercised)

Requires a real Mac:

- [ ] Install from DMG; launch from Applications
- [ ] Gatekeeper behaviour (unsigned)
- [ ] Camera, microphone, audio
- [ ] Retina rendering; sleep/wake
- [ ] Save/export; `.soma` double-click
- [ ] Signing and notarization

Later, for Windows code signing: an OV or EV Authenticode certificate
(EV avoids SmartScreen reputation build-up), the signing chain wired into
`bundle.windows.certificateThumbprint` / `signCommand`, and the cert stored
as a CI secret rather than in the repository.
