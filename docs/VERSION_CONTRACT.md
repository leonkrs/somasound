# SOMA — the VERSION CONTRACT

Status: **the 2.4.0 migration below is specified, NOT activated.** The engine is
`SM-01 2.3.0`, hash `ec828b4d`. Nothing in this document is live code yet.

## Three versions, never conflated

    APP version      release / build distribution      package.json · 0.1.1
    ENGINE version   sealed reproduction semantics     moment.js · 2.3.0
    RECIPE version   serialized state grammar          recipe.v · 1

They move for different reasons and must never gate each other:

- **APP** moves on every shipped build. It is irrelevant to reproduction and
  **must never** refuse or alter a moment.
- **ENGINE** moves only when reproducible behaviour changes in a way an older
  client cannot interpret. Not because features exist.
- **RECIPE** moves when the serialized grammar gains structure an older reader
  would misread.

## How refusal actually works today

`openMoment()` (`src/engine/moment.js`) refuses on exactly two conditions:

1. the token carries no engine contract at all;
2. `m.engine.hash !== ENGINE.hash`.

The hash is `fnv1a(ENGINE_VERSION + '::' + suiteMaterial(SUITES))`. It covers
**the version string and the suite material only** — suite ids, chord offsets,
bloom flag, dwell. It does **not** cover wavetables, chamber IRs, envelopes,
routing, clamps or any other DSP. That is why the manual bump rule exists.

The comparison is a **bare equality with no ordering**. There is no forward or
backward window: any version change refuses in *both* directions. `strict:false`
bypasses refusal for inspection only (the "OPEN ON BENCH · MAY DIFFER" door).

## When ENGINE_VERSION moves — and when it must not

Adding optional recipe keys that default to legacy behaviour is **not** a
reason to bump. `applyRecipe` already guards every key defensively, so an
absent key simply never takes its branch, and `STILL` emits nothing and leaves
the sustained path untouched. An existing moment reproduces identically.

The bump is triggered by exactly one event: **the first time a sealed moment
can carry a material or figure.** At that instant a deployed 2.3.0 client would
open the token, silently ignore the unknown keys, and sound a structurally
poorer field — the silent divergence the contract exists to prevent.

## The migration law (to activate at that commit, not before)

At the commit where `material` / `figure` first enter `captureRecipe()`:

1. bump `ENGINE_VERSION` to `2.4.0`;
2. bump the recipe grammar to `v: 2`;
3. add **conditional** legacy compatibility for hash `ec828b4d`.

### Legacy acceptance is conditional, never a blanket allowlist

An unconditional set of accepted hashes is wrong: it would let a malformed
token bearing v2 behaviour in through the legacy door. Acceptance requires
**both** the legacy engine hash **and** a genuinely legacy recipe contract:

    accept a moment whose engine hash is ec828b4d
      ONLY IF  recipe.v === 1
      AND      it carries no active material, figure, body, room or form state

When both hold, normalise **at runtime** to:

    material = none
    figure   = STILL

A moment carrying the legacy hash *and* v2 behaviour is malformed — a forgery
or a corruption — and must be **refused**, not trusted.

### Do not rewrite what you did not author

Legacy moments are **never rewritten on opening**. Normalisation happens in
memory, for this playing only. The stored token keeps its original bytes and
its original engine stamp. A moment is someone's sealed record; opening it is
not permission to edit it.

### Why this is safe in both directions

- **new engine ← old moment** — accepted through the conditional door,
  normalised to none/STILL, reproduces as before.
- **old client ← new moment** — still refused, because deployed 2.3.0 clients
  only ever know their own hash. No code is needed on that side, and no silent
  divergence is possible.

The fix is forward-only and entirely under our control, which is why it works.

### The standing caveat

A hash may sit behind the legacy door **only** while recipes sealed under it
still reproduce identically. Any future change to the DSP of an *existing*
parameter must remove it — that is genuine incompatibility. The legacy door
must never become a blanket amnesty.

## Baseline coverage

`tests/moment.test.mjs` establishes the contract before any migration:
round-trip, recipe preservation, space/time anchors, missing-engine refusal,
foreign-hash refusal, future-engine refusal, suite-material mutation, order
canonicalisation, version-moves-the-hash, the `strict:false` bench door, and
the golden moment.

`tests/fixtures/moment-sm01-2.3.0.json` is a moment **genuinely sealed by
SM-01 2.3.0**. It is the baseline proving a future engine still opens
pre-2.4.0 moments. **Do not regenerate it** — regenerating under a later
engine destroys the very thing it exists to prove.

Migration work must additionally add forward/backward compatibility tests
before the bump lands.
