# SOMA — Version contract

Current Windows release boundary: app **0.2.0**, engine **SM-01 2.4.0**,
recipe **v2**, deterministic engine hash **`101c9e3e`**.

| identity | purpose | source |
|---|---|---|
| App 0.2.0 | packaging and distribution | `package.json`, Tauri config, Cargo package |
| SM-01 2.4.0 | audible reproduction contract | `src/engine/moment.js` |
| Recipe v2 | state grammar sealed into a Moment | `src/main.js`, `src/engine/moment.js` |

## What recipe v2 seals

Recipe v2 preserves the selected PLAYED instrument/material, play mode
(`solo | field | chords`), active harmonic chord index needed by CHORDS,
and the existing Field, suite, tuning, chamber and performance state.

Frozen audio remains deliberately ephemeral. PCM buffers are not stored in
Moment JSON or localStorage and are excluded from offline plate rendering.

## Engine hash

The hash is `fnv1a(ENGINE_VERSION + '::' + suiteMaterial(SUITES))`. It
covers the version and canonical suite material. It is a reproduction guard,
not a security signature.

Any change that can alter reproduced sound and is not already covered by the
suite material must move `ENGINE_VERSION`. App-only packaging and strictly
visual changes do not move it.

## Conditional v1 migration

The only legacy identity accepted by 2.4.0 is:

- engine name `SM-01`;
- engine version `2.3.0`;
- engine hash `ec828b4d`;
- a genuine recipe v1 with no active `material`, `figure`, `body`,
  `room`, `form`, `played` or `playMode` state.

An accepted v1 recipe is normalized in memory to legacy PLAYED
waveform/Prophet I behavior, `material = none`, play mode `field`, and
`figure = STILL`. Opening does not rewrite the stored Moment.

The engine refuses foreign hashes, unknown future recipe versions, and tokens
that claim the old hash while carrying v2 material or play-mode state. A
deployed 2.3.0 client likewise refuses the new 2.4.0 hash.

## Golden fixture and coverage

`tests/fixtures/moment-sm01-2.3.0.json` was genuinely sealed by SM-01 2.3.0.
Do not regenerate it.

`tests/moment.test.mjs` covers the golden migration, in-memory
normalization, v2 material/play-mode/chord round-trip, malformed old-hash/v2
refusal, future-version refusal, foreign-hash refusal, and the backward
refusal of the new hash.
