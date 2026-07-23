# SOMA — shared defects observed during the macOS 0.2.0 pass

Found while porting handoff commit `d37bbe8916e61d109703906b979b3412a80cc918`
to macOS (branch `codex/macos-0.2.0`). **Nothing here was fixed on the Mac
branch.** A shared defect is repaired once, on the shared release branch, then
brought back here — never forked behind a platform workaround.

> **RC update (2026-07-23).** The Mac branch has since been rebased onto the
> shared RC checkpoint `20617328` (engine 2.4, version 0.2.0). Items 1 and 2
> below are now resolved on that shared trunk and are kept for the record;
> items 3 and 4 still stand.

Machine of record: macOS 26.3 (25D125), Apple Silicon (arm64), WebKit 605.1.15,
Node 22.22.3, rustc 1.95.0.

---

## 1 · SERIOUS — `applyPerf` bypasses the equal-power chamber curve

**Status: RESOLVED upstream** in `a86e32e5` ("feat(performance): land PLAYED
modes and engine 2.4", part of the shared RC). Verified on the Mac base
`20617328`: both `applyPerf` writes now pass through `wetGain`
(`src/engine/audio.js:1795` and `:1817`), and the full suite — including the
focused chamber tests — runs 227/227 on macOS. The correction prompt
(`docs/CODEX_WINDOWS_CORRECTION_CHAMBER_CURVE.md`) is kept for the record
and must not be run.

Original escalation, for the record:

- **Where.** `src/engine/audio.js`
  - `:76` — `wetGain(v) = sin(clamp(v)·π/2)`, the equal-power room curve;
  - `:243` — applied on build ✓;
  - `:834` — applied in `setChamber` ✓;
  - `:1561` — `applyPerf` idle branch writes `this.chamber` **raw** ✗;
  - `:1582-1583` — `applyPerf` step branch writes
    `min(1, this.chamber + p.chamberAdd)` **raw** ✗.
- **Reproduction.** Engage. Note `nodes.chamberGain.gain` ≈ `wetGain(0.42)` =
  `0.613`. Run one CYCLE step (any perf with `chamberAdd = 0`). The gain ramps
  to `0.420` — the raw value — and stays there until the next `setChamber`.
- **Expected.** The room's send level always passes through `wetGain`; running
  the CYCLE with `chamberAdd = 0` must not move the room at all.
- **Actual.** The room drops `20·log10(0.420/0.613) ≈ −3.3 dB` at the default
  chamber setting the moment the CYCLE runs, and every recipe/perf write
  afterwards keeps the wrong law.
- **Cross-platform.** Certain. Pure Web Audio arithmetic, identical on
  WebView2 and WKWebView. Already flagged in `docs/MACOS_TRANSLATION.md`
  ("the chamber bug — located, quantified, still open", two sessions old).
- **Smallest repair.** Wrap both `setTargetAtTime` values in `wetGain(…)`.
  Two lines.
- **Regression tests.** A unit test pinning
  `applyPerf(null)` → `chamberGain == wetGain(chamber)` and
  `applyPerf(step)` → `chamberGain == wetGain(min(1, chamber + chamberAdd))`,
  run on both platforms; then one A/B listen on Windows to confirm the room
  no longer ducks when the CYCLE starts.

## 2 · COORDINATION — the release is called 0.2.0, the frozen tree says 0.1.1

**Status: SETTLED upstream** — `16422d9` ("chore(release): prepare SOMA
Studio 0.2.0 Windows RC") bumps the manifests to 0.2.0; the Mac branch now
builds `SOMA Studio_0.2.0_aarch64.dmg` from that shared metadata.

Original note, for the record — not a code defect and **not escalated**; it
had to be decided once, on the shared branch, before either installer was
handed to a tester as "0.2.0".

- `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (and
  `Cargo.lock`) all carry `0.1.1` at the handoff SHA; the historical Windows
  installers were even stamped `0.1.0`.
- Version metadata is on the do-not-touch list for this pass, so the Mac
  artifacts are honestly labelled what the tree says they are:
  `SOMA Studio_0.1.1_aarch64.dmg`. No file was renamed to claim 0.2.0.
- One shared commit should bump the three manifests (plus lockfiles) to the
  agreed release number; both platforms then rebuild from it.

## 3 · MINOR (shared, cosmetic, not escalated) — FREEZE rings draw at 1×

`index.html:230` fixes the `#freeze-rings` canvas backing store at 272×96 and
`drawFreezeRings` (`src/main.js:1901`) draws in those units, while the main
aperture path scales by `devicePixelRatio` (`src/main.js:206-222`). On any
display with DPR > 1 — every Retina Mac, and Windows at 150 % scaling alike —
the rings render at 1× and are upscaled slightly soft. Identical on both
platforms, purely cosmetic, listed here so it is not rediscovered as a "Mac
rendering bug".

## 4 · INFORMATIONAL — platform capability differences (no action)

- **Web MIDI does not exist in WKWebView** (`navigator.requestMIDIAccess`
  undefined). `src/engine/midi.js:7` already guards and reports
  `{ supported: false }` — hardware MIDI is a Windows-only capability until a
  native bridge is a deliberate shared decision.
- **Ogg Vorbis decodes in WKWebView only on macOS 14+** (Safari 17 WebKit).
  On this machine all 43 `.ogg` + 4 `.mp3` decode (see
  `docs/MACOS_0.2.0_ACCEPTANCE.md`). The Mac bundle therefore declares
  `minimumSystemVersion 14.0` — a packaging floor, not a behaviour change.
  The dual-format (`.m4a` beside `.ogg`) option in `docs/MACOS_TRANSLATION.md`
  stays open as a shared decision if Ventura-and-earlier support is ever
  wanted.
