# SOMA — macOS 0.2.0 acceptance

Branch `codex/macos-0.2.0` — initial pass from handoff SHA
`d37bbe8916e61d109703906b979b3412a80cc918`, then rebased onto the shared RC
checkpoint `20617328` (engine 2.4 · recipe v2 · version 0.2.0 · chamber
curve fixed in `a86e32e5`).
Machine of record: macOS 26.3 (25D125) · Apple Silicon (arm64) ·
WebKit 605.1.15 · Node 22.22.3 · rustc 1.95.0 · Command Line Tools (no Xcode).

---

## RC re-validation (2026-07-23, after the rebase onto `20617328`)

The whole automated matrix was rerun on the RC base. Deltas against the
initial pass below — everything else held:

- **Tests: 227/227 on macOS** (was 204), including the focused chamber tests;
  `wetGain` verified at all four sites (`:254`, `:849`, `:1795`, `:1817`).
- **Decode: 47/47 again** (43 ogg + 4 mp3) on the live context.
- **PLAYED: all seven instruments sound** — `prophet2` and `steinway` are now
  playable (owned Steinway material shipped in the RC) and were measured with
  strong held levels alongside the original five.
- **FREEZE**: FREE banks a non-silent stereo layer (1.58 s); LOCK still
  closes on the bar line with a layer of **exactly 2.000 s** for a 2.0 s bar.
  A follow-up audibility probe pinned the frozen layer at the master:
  RMS 0.789 layer-only, 1.37 with a held note (`freezeLevel 1`).
- **Suspend/resume**: `suspended → running`, RMS 0.843 with sounding
  material after resume.
- **First-run flow**: with the entered flag set, the RC frontend routes
  through the library and auto-opens the CHŒUR session
  (`ins-prophet-choir`) — intended 0.2.0 behaviour, worth confirming by hand.
- **Correction to the initial pass**: the env table below reports
  `getUserMedia: function`, but exposure of `navigator.mediaDevices` in a
  WKWebView depends on the *host app's* usage strings, so the bare probe host
  cannot settle it either way (it reported `object` on one run, `undefined`
  on another, same engine). The packaged app carries both usage strings in
  its Info.plist — verified in the built bundle — and live capture remains a
  human-hour item.
- **Packaged 0.2.0**: `SOMA Studio_0.2.0_aarch64.dmg` (70 415 951 bytes)
  was produced with the project's own `bundle_dmg.sh` run with
  `--skip-jenkins`, because macOS TCC denied the Finder-styling AppleScript
  step (-1743) in this non-interactive session — functional layout (app +
  `/Applications` link), default icon placement; the styled variant returns
  on any interactive build. Mounted, installed to `/Applications` (in place),
  plist verified (`0.2.0`, floor `14.0`), ad-hoc linker signature. Launch
  observations, honestly: the very first `open` after the bundle copy exited
  silently within two minutes (no crash report, no stderr — most plausibly a
  copy/validation race); the two launches after that, one direct-exec and
  one via `open`, were stable and quit cleanly. The one-hour session starts
  with a fresh launch anyway — watch that first minute.

The sections below are the initial pass at the `d37bbe8` base, kept as the
baseline record.

Two layers: the **automated engine evidence** below was produced by the
WKWebView probe (`scripts/macos/wkprobe.m` + `scripts/macos/probe-driver.js`)
driving the real engine through `window.SOMA`; the **one-hour human session**
at the bottom is what remains deliberately human — ears, hands, feel.

Rerun the probe at any time:

    npm run desktop:prepare
    clang -fobjc-arc -framework Cocoa -framework WebKit -o /tmp/wkprobe scripts/macos/wkprobe.m
    /tmp/wkprobe --root dist --driver scripts/macos/probe-driver.js

The probe loads `dist/` in a real WKWebView configured like the packaged
app's webview — same `tauri://localhost` scheme registration, same autoplay
policy — so what it measures is the engine the `.app` actually runs on.

---

## Automated engine evidence (2026-07-23, probe exit 0, zero page errors)

### Environment under the packaged origin shape

| fact | observed |
|---|---|
| origin | `tauri://localhost` (`tauri:` protocol) |
| `isSecureContext` | **true** |
| `navigator.mediaDevices.getUserMedia` | **function** — HANDMADE / THE READING / ADAPTIVE are reachable |
| Web MIDI | `undefined` — WKWebView has none; `src/engine/midi.js:7` degrades to `{supported:false}` |
| `devicePixelRatio` | 2 (Retina) |
| `color-mix()` / `accent-color` / `backdrop-filter` | all supported |
| boot | 101 ms, **0 errors** |

### The audio gate and the master path

- `audio.engage()` → `engaged: true`, AudioContext `running`, 44100 Hz,
  audio clock advanced 0.502 s over a 500 ms wall-clock window.
- Bed after ENGAGE, read at the engine's own analyser (master → analyser →
  limiter): **RMS 0.230, peak 0.619** — the instrument sounds.
- `createScriptProcessor` present (TAPE and FREEZE depend on it).

### Decode sweep — every shipped audio asset, on the live context

**47 / 47 decode: 43 × `.ogg` OK, 4 × `.mp3` OK. Zero failures.**
Offline render of `assets/bank/blue_noise_bright.ogg` yields non-silent PCM
(RMS 0.00183, peak 0.012 — it is a quiet noise bed by design).

This is the empirical resolution of blocker #2 in
`docs/MACOS_TRANSLATION.md` on macOS 14+ WebKit; the bundle now declares
`minimumSystemVersion 14.0` (see `src-tauri/tauri.macos.conf.json`) because
WebKit gained Ogg Vorbis in Safari 17 / Sonoma. Ventura and earlier remain
unsupported by this build — the dual-format option stays a shared decision.

### PLAYED — every declared instrument through the real note path

`SOMA.play.set(id)` + `audio.midiNoteOn(69, 0.8)`, 400 ms held level:

| instrument | held RMS | held peak |
|---|---|---|
| sine | 0.211 | 0.515 |
| triangle | 0.194 | 0.330 |
| sawtooth | 0.135 | 0.330 |
| square | 0.083 | 0.224 |
| prophet1 | 0.057 | 0.115 |
| prophet2 | declared `playable: false` by the engine (pending material) — frozen behaviour |
| steinway | declared `playable: false` by the engine (STEINWAY LITE does not ship) — frozen behaviour |

After all notes off the master settled to RMS 0.084 / peak 0.136 — below
every held level; no hanging voices.

### FREEZE — capture, audibility, bar law

- **FREE**: arm → 1.6 s of live material → arm. One layer banked,
  duration 1.95 s, stereo, layer PCM **RMS 0.199 / peak 0.600** (non-silent
  by direct buffer read), master audible with the layer running, UNDO
  returns to zero layers.
- **LOCK**: `looperArm(2.0)` with a mid-bar closing press. The capture
  closed **itself** 2.003 s after the press and banked a layer of duration
  **2.000 s exactly** (1.000 × the bar) — the boundary is sample-accurate,
  as `_loopStart`/`_loopStop` promise.
- `looperClear()` empties the stack.

### Interruption path

`ctx.suspend()` → `suspended`; `ctx.resume()` → `running`; master signal
alive afterwards (RMS 0.085). The app is not permanently silenced by an
API-level suspension. (OS-level backgrounding, device unplug and system
volume moves remain in the human hour below.)

### Persistence primitive

`localStorage` round-trips under `tauri://localhost`.

---

## Packaged-artifact smoke (2026-07-23, this machine)

See the handoff report for the artifact paths and checksums. Verified from
the built artifacts rather than the dev tree:

- [x] `.dmg` mounts (`hdiutil attach`); `SOMA Studio.app` copies to
      `/Applications`; volume detaches
- [x] the copied app launches (`open`, process
      `/Applications/SOMA Studio.app/Contents/MacOS/soma-studio` up); the
      entrance page renders fully on first run
- [x] quit and second launch behave the same (fresh PID observed twice)
- [x] driven to the bench by keyboard (SPACE, frontmost process verified as
      `soma-studio` before and after the press): spine reads
      **STATE PLAYING · φ 0.18 · AMPLITUDE 0.406**, session clock running,
      PLAYED SINE, CAPTURE READY — the amplitude readout is the app's own
      analyser, so the *installed* artifact has live signal on its master
      path; a fresh CoreAudio built-in-speaker assertion appeared alongside
- [x] masthead shows `MIDI N/A` — the Web-MIDI absence degrades exactly as
      designed, in the packaged app
- [x] full interface renders crisply at DPR 2 (Retina screenshot reviewed:
      lens rail L-01…L-13, CYCLE lanes, EXPERIENCES / SÉANCE rails, spine)
- [x] `Info.plist` in the bundle carries both usage strings,
      `LSMinimumSystemVersion 14.0`, `CFBundleShortVersionString 0.1.1`
- [x] signature is the linker's ad-hoc one (no Developer ID, not notarized —
      by design for this phase)

What a machine cannot certify — how it *sounds* on speakers and headphones —
is exactly what the human hour below is for.

---

## The one-hour human session (owner, no developer tools)

Record observed facts, not expectations. Do not modify the product during
the session.

**00–10 · first contact.** Fresh launch from `/Applications`. ENGAGE — sound
must start on that first press. SPACE toggles standby. Play the letter row;
switch through every playable PLAYED instrument (`sine`, `triangle`,
`sawtooth`, `square`, `prophet1`); confirm `prophet2`/`steinway` present but
honestly marked pending. Shift+Up/Down moves the play octave.

**10–20 · the field.** Walk the lenses (digit keys). Load NATURAL FIELDS /
ROOM INTENTIONS ambiences — Ogg material must sound (this is the decode
verdict, now with ears). CHAMBER: enter, switch IRs, leave. The stance
switch (INSTRUMENT / OBSERVE) must not stick.

**20–35 · FREEZE.** W to arm, W to close; stack two or three layers; X
undoes the last; Shift+X held clears (releasing early must cancel). Switch
FREE ↔ LOCK and confirm a locked take closes on the bar line, not on the
press. Open CAPTURE and **watch the rings orbit** — the one thing no
machine on either platform had yet watched. Check FREEZE LEVEL.

**35–45 · persistence and the shell.** Save a session; SHOW IN FOLDER must
open Finder at the file. Quit, relaunch, reload it. Resize to the minimum
window; fullscreen and back. Minimise, background the app for a minute,
return — audio must recover. Unplug/replug headphones; move system volume.

**45–60 · free play.** No developer tools, just play. Listen for clicks,
dropouts, timing drift, silence. Note where playing feels rigid or
administrative. Close and reopen one final time.

### Findings

| severity | finding |
|---|---|
| BLOCKER | |
| SERIOUS | |
| MINOR | |
| POLISH | |

**Pass / fail decision:** ______

Known shared items already on file (do not re-log): the chamber `applyPerf`
curve bypass (escalated — `docs/CODEX_WINDOWS_CORRECTION_CHAMBER_CURVE.md`),
the 0.2.0-label vs 0.1.1-metadata decision, the 1× FREEZE-rings backing
store, and the absence of Web MIDI under WKWebView
(`docs/MACOS_SHARED_DEFECTS.md`).
