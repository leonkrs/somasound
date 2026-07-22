# SOMA — macOS translation brief + audio audit

For the Mac pass on **app 0.1.1 / engine SM-01 2.3.0**. Port the frozen tree;
do not redesign. Findings below are from the Windows source — every one marked
**VERIFY** must be confirmed on the actual machine.

## The one fact that shapes everything
**Tauri on macOS renders in WKWebView (Safari), not Chromium.** Windows uses
WebView2 (Chromium). Every difference below descends from that.

---

# BLOCKERS — the app will not work until these are handled

## 1. Missing camera/microphone usage strings → hard crash, not a denial
`src-tauri/tauri.conf.json` has no macOS bundle section and no usage strings.
On macOS, calling `getUserMedia` without the matching Info.plist key does not
produce a graceful permission denial — **the OS terminates the process
immediately (a TCC kill).**

SOMA calls `getUserMedia` in **five** places:

    src/engine/audio.js:1128     line-in / audio input
    src/engine/mood-audio.js:272 mood input
    src/engine/scan.js:19, :94   camera — THE READING
    src/lenses/handmade.js:127   camera — the HANDMADE lens

So the app dies the first time anyone enables **ADAPTIVE** (STATE ENGINE),
opens **HANDMADE**, runs **THE READING**, or arms line-in.

**Fix.** Add to the macOS bundle config:

    NSMicrophoneUsageDescription — "SOMA listens to the room only while you
      ask it to. Nothing is recorded and nothing leaves this machine."
    NSCameraUsageDescription — "The STATE ENGINE estimates your state on this
      device. Nothing is recorded and nothing leaves this machine."

For a hardened-runtime / notarized build also add entitlements
`com.apple.security.device.audio-input` and `com.apple.security.device.camera`.
The strings are user-visible — keep the deadpan lab voice, and keep them true.

## 2. 34 Ogg Vorbis assets — Safari decoded these only from Safari 17 / macOS Sonoma
`assets/` holds **34 `.ogg`** files and 4 `.mp3`. Chromium decodes Ogg
everywhere; **WKWebView gained Ogg Vorbis only in Safari 17 (macOS Sonoma).**
On Ventura or earlier `decodeAudioData` rejects, and everything sourced from
the bank goes silent:

- the entire field library (NATURAL FIELDS, ROOM INTENTIONS, all ambience)
- **the Prophet I pads** (`prophet_*.ogg`) — so PROPHET REAL and STRIKE die too

The 4 chamber IRs are `.mp3` and are safe.

**VERIFY first — 30 seconds on the actual Mac.** In the dev window console:

```js
fetch('assets/bank/prophet_bas.ogg').then(r=>r.arrayBuffer())
  .then(b=>new AudioContext().decodeAudioData(b))
  .then(x=>console.log('OGG OK', x.duration), e=>console.log('OGG FAILS', e));
```

**If it fails**, in preference order:
1. **Ship dual format** — add `.m4a` (AAC) beside each `.ogg` and pick per
   platform. *Safest for the version contract: Windows bytes never change, so
   nothing about existing reproduction moves.*
2. Transcode the bank to `.m4a` outright. Simpler, but it changes what sounds
   on **both** platforms — a reproduction-affecting change the engine hash does
   **not** cover, so by the rule in `VERSION_CONTRACT.md` it would warrant an
   `ENGINE_VERSION` bump. Do not do this casually.
3. Require macOS Sonoma+. Cheapest, narrowest audience.

---

# VERIFY — likely differences, none fatal

| area | risk | check |
|---|---|---|
| `ScriptProcessorNode` ×3 | deprecated; TAPE and **FREEZE** both depend on it. Safari supports it but buffer delivery differs | freeze a layer, confirm it is not empty |
| `color-mix()` ×7 | Safari 16.2+. Below that the declaration is invalid → element simply loses its background | hover states, active spine block |
| `accent-color` ×3 | Safari 15.4+ | the LEVEL / OUTPUT sliders lose their amber tint |
| `backdrop-filter` | already `-webkit-` prefixed ✔ | the stance switch blur |
| Retina | `devicePixelRatio` 2 — check the canvas DPR path scales, not blurs | the aperture and the FREEZE rings |
| AudioContext autoplay | Safari needs a gesture; SOMA already gates on ENGAGE ✔ | audio starts on first ENGAGE |
| paths | `platform.js` uses the Tauri bridge, not raw paths ✔ | save a session, then SHOW IN FOLDER |

**Also confirm on Mac what could not be confirmed on Windows:** the CAPTURE
**concentric rings** (they draw only in the rAF loop; the preview pane runs
zero frames, so nobody has yet watched a ring orbit).

---

# AUDIO AUDIT (platform-independent)

## 🔴 The chamber bug — located, quantified, still open
`wetGain(v) = sin(v·π/2)` (audio.js:87) is the equal-power curve for the room.
It is applied correctly on build (`:254`) and in `setChamber` (`:845`) — but
**`applyPerf` writes the raw value twice:**

    audio.js:1566   setTargetAtTime(this.chamber, ...)                    ✗ raw
    audio.js:1587   setTargetAtTime(min(1, this.chamber + p.chamberAdd))  ✗ raw

Because `wetGain(v) ≥ v` across the whole range, the raw write is always
**quieter**. At the default `chamber = 0.42`: correct `0.613` vs raw `0.420` —
**the room drops ≈3.3 dB the moment the CYCLE runs a step, and stays wrong
until `setChamber` is called again.** Two lines. This is the highest-value
audio fix outstanding, and it has been open for two sessions.

## Gain staging
Nine sources sum before the safety stage:

    synthBus   bank · suite · bass · figure · play · noise
    sourceBus  bed · input · ambience
    limiter    threshold −6 dB · ratio 16:1 · knee 4 · attack 3 ms · release 250 ms

That is a genuine brickwall, so clipping is caught. **New characteristic worth
knowing:** frozen FREEZE layers now rejoin at `master`, so they feed the
limiter too — stacking many layers will make it pump. That is correct (it is
why we routed them there), and `masterOut` (OUTPUT) sits *before* the limiter,
so lowering OUTPUT is the operator's control over it.

## Smaller notes
- The figure's audibility problem is separately audited in
  `HANDOFF_MATERIALS_AND_FIGURES.md` (80 % note overlap, 30 ms attack).
- Loops are deliberately excluded from offline mix/stems and never serialized.
- `createStereoPanner`, `createPeriodicWave`, `createConvolver`,
  `createWaveShaper`, `createDynamicsCompressor` are all long-supported in
  Safari — no action.

---

# Suggested order for the Mac day
1. Add the usage strings **first** — without them the app dies on any camera or
   mic path, and you will misread that crash as something else.
2. Run the Ogg check. Decide the format strategy before touching anything else.
3. `npm run desktop:dev`, then walk: ENGAGE → play the letter keys → FREEZE two
   layers → open CAPTURE and **watch the rings** → TAPE → SHOW IN FOLDER →
   save/load a session → quit and reopen.
4. Only then build `.app` / `.dmg`. Unsigned is fine for private testing;
   public distribution wants signing + notarization.
5. Fix only compatibility. Any behaviour change belongs on the Windows tree
   first, so the two platforms never diverge.
