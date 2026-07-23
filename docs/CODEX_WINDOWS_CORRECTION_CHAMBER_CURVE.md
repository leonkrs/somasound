# CODEX WINDOWS CORRECTION PROMPT — CHAMBER EQUAL-POWER CURVE BYPASS

> **RESOLVED — DO NOT RUN (2026-07-23).** The Windows session landed this
> correction inside `a86e32e5` (engine 2.4 / PLAYED modes) before this prompt
> was ever pasted, and the fix is verified on the Mac RC base `20617328`
> (`wetGain` at `src/engine/audio.js:1795` and `:1817`, suite 227/227).
> Kept for the record only.

Paste everything below this line into the Windows Codex session, verbatim.

---

You are correcting one precisely located shared audio defect in SOMA. This is
not a feature session, not a refactor session, and not a Mac session. One
defect, two lines, full verification.

## Source of truth

Repository: https://github.com/echofield/somasound
Base: the exact frozen Windows release SHA
`d37bbe8916e61d109703906b979b3412a80cc918`.

Branch from that SHA (e.g. `fix/chamber-wet-curve`). Do not branch from a
dirty tree, do not include unrelated work, do not touch version metadata.

## The defect

`src/engine/audio.js` defines the equal-power room curve at line 76:

    export const wetGain = v => Math.sin(Math.max(0, Math.min(1, v)) * Math.PI / 2);

It is applied on build (`:243`, `chamberGain.gain.value = wetGain(this.chamber)`)
and in `setChamber` (`:834`). But `applyPerf` writes the chamber send **raw**,
twice:

    :1561  this.nodes.chamberGain.gain.setTargetAtTime(this.chamber, t, 0.1);            // idle branch
    :1582  this.nodes.chamberGain.gain.setTargetAtTime(
    :1583      Math.min(1, this.chamber + p.chamberAdd), t, 0.08);                        // step branch

Because `wetGain(v) ≥ v` on [0, 1], the raw write is always quieter. At the
default `chamber = 0.42`: correct `0.613`, raw `0.420` — the room drops
≈ 3.3 dB the moment the CYCLE runs a step and stays wrong until the next
`setChamber` call.

## Reproduce before editing (mandatory)

1. Engage; read `SOMA.audio.nodes.chamberGain.gain.value` → ≈ `0.613` for
   chamber 0.42.
2. Run one CYCLE step whose perf has `chamberAdd = 0`.
3. Observe the gain settle to ≈ `0.420`. That observation is the defect.

## The smallest shared fix

Wrap both `applyPerf` writes in `wetGain(…)`:

- idle branch: `setTargetAtTime(wetGain(this.chamber), t, 0.1)`
- step branch: `setTargetAtTime(wetGain(Math.min(1, this.chamber + p.chamberAdd)), t, 0.08)`

Change nothing else. No engine-version bump: the equal-power curve is the
already-declared law (`build` and `setChamber` both apply it); this fix removes
an inconsistency, it does not change reproduction semantics that any sealed
moment relies on. If you believe otherwise, stop and say so rather than
bumping anything.

## Required verification

1. Add regression coverage in `tests/` pinning both branches:
   `applyPerf(null)` targets `wetGain(chamber)`, and a step targets
   `wetGain(min(1, chamber + chamberAdd))`.
2. Run the complete JavaScript suite (`npm test`) — all tests green.
3. Run `cargo check` and the Rust tests.
4. Rebuild the Windows NSIS installer (`npm run desktop:build:windows`),
   install it, and listen: with the CYCLE running, the room must no longer
   duck when the first step lands.
5. Report: the correction commit SHA, the test output, and the exact commit
   the Mac branch (`codex/macos-0.2.0`) must cherry-pick.

After the Mac branch cherry-picks that commit it will rerun its own
acceptance matrix (`docs/MACOS_0.2.0_ACCEPTANCE.md`).

Do not fold any other change into this correction.
