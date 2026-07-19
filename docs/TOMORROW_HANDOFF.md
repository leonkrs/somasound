# SOMA — Tomorrow Master Handoff

Checkpoint created 2026-07-19 after the HANDMADE performance-flow pass.

## First instruction tomorrow

Read this file completely before editing. Begin with physical testing of the installed Windows build. Tomorrow is a refinement and observation day, not another expansion pass. Do not add another interaction layer until the current grammar has been played and observed.

## Repository state

- Repository: C:\Users\echof\Desktop\02_PROJECTS\somatone
- Remote: https://github.com/echofield/somasound.git
- Working branch: feat/performance-flow
- Latest pushed commit: 9298cd1 fix(handmade): stabilize contextual hand grammar
- Parent checkpoint: 759c776 fix(flow): acknowledge tape and observation state
- Do not merge, force-push, reset, or discard existing work.
- Keep the current SOMA Studio naming until the separate naming migration.

Fresh installer built from commit 9298cd1:

C:\Users\echof\Desktop\02_PROJECTS\somatone\src-tauri\target\release\bundle\nsis\SOMA Studio_0.1.0_x64-setup.exe

Build timestamp: 2026-07-19 05:16 local time.
Size: 63,896,559 bytes.

## Verified state

Automatically verified:

- JavaScript tests: 103 passed, 0 failed.
- Syntax checks passed for the changed HANDMADE modules.
- npm run desktop:prepare passed.
- npm run desktop:build:windows passed.
- A fresh NSIS installer was produced.
- Commit 9298cd1 was pushed to origin/feat/performance-flow.
- The release build emitted only the known non-fatal Windows linker import-library message.

Implemented but not yet physically verified:

- Neutral HOME behavior.
- Persistent station after opening the hand.
- HOME-only finger addressing.
- Second-hand loss tolerance and pose hysteresis.
- CLEAR TRACE behavior.
- New TUTOR and CODEX discovery copy.
- Installed behavior of this exact build.

Do not describe these as physically verified until they have been tested with the installed app, camera, hands, mouse, and sound.

## HANDMADE 2.8 — governing boundary

HOME is selection, not performance. The field holds while choosing.

- HOME is acoustically neutral. Tracking, hover, confidence, and selection remain visible, but hand movement does not alter the field.
- Entering a station begins continuous hand modulation.
- Finger-addressing happens only at HOME.
- Once inside a station, every pinch shapes the selected object and cannot silently switch stations.
- Opening the hand releases the current grip but keeps the current station.
- Only open-palm dwell on the visible HOME target, the breadcrumb, or Esc returns to neutral HOME.
- Second-hand relations have brief tracking-loss tolerance and pose hysteresis.
- The footer reports 1 HAND, 2 HANDS, and temporary RELATION HOLD.
- GHOST exposes CLEAR TRACE. It removes only the unfinished live drawing; marks and inscribed phrases remain.
- The onset points toward TUTOR and CODEX without automatically opening the camera.
- HAND_GRAMMAR.md is version 2.8.0 and is the contract.

FIST was deliberately not redefined:

- immediate: HOLD;
- after 0.65 seconds: MARK;
- after 1.5 seconds: INSCRIBE.

MARK recall is not implemented, and the interface no longer promises it. Do not change FIST timing or add recall until physical testing clarifies the relationship between frozen marks and Law 8 development.

## Tomorrow — reinstall first

Close the current application and run the fresh NSIS installer. Opening the previously installed copy tests the old build.

Saved sessions should remain intact, but verify that in practice.

## Tomorrow — physical test order

Record observed facts, not expectations.

1. Launch normally and ENGAGE.
2. Open HANDMADE. Camera activation must follow an explicit action.
3. At HOME, move quickly and widely. The sound must remain unchanged.
4. Enter APERTURE. Movement must now play; pinch must shape APERTURE.
5. While inside APERTURE, make another finger-pinch. It must not change station.
6. Open the hand away from HOME. APERTURE must remain selected and the grip must release.
7. Hold an open palm over HOME. It must return to the neutral constellation and hold the field.
8. Repeat the flow in BINAURAL.
9. Introduce and briefly lose the second hand. Determine whether relation flicker is reduced without becoming sticky or dishonest.
10. Confirm the footer moves between 1 HAND, 2 HANDS, and RELATION HOLD.
11. Enable GHOST, draw, then CLEAR TRACE. Only the live trace should disappear.
12. Confirm marks and inscribed phrases survive CLEAR TRACE.
13. Open TUTOR and CODEX from first contact. Guidance must be findable but never forced.
14. Test Esc, breadcrumb, HOME tap, and open-palm HOME dwell. They must form one escape ladder.
15. Run several FIST cycles. Observe whether HOLD, MARK, and INSCRIBE are understandable before changing them.
16. Test mouse-only use. Record exactly where playing becomes rigid or administrative.
17. Confirm TAPE visibly acknowledges the actual saved result.
18. Check the remaining lenses, ORBITAL, ordinary sound, browser mode, and export behavior for regressions.

Record:

- latency;
- accidental station changes;
- relation false positives or flicker;
- unclear exits;
- whether the menu alters sound;
- whether the second hand is legible;
- whether Law 8 is felt when returning and re-inscribing;
- any mismatch between copy and actual behavior.

## Refinement rule

Fix only bounded failures that are physically observed.

Preserve:

- one AudioContext;
- local/offline behavior;
- explicit camera and microphone consent;
- the neutral HOME boundary;
- no guessed gesture during uncertainty;
- no silent value jump;
- every existing lens and sound path;
- stable engine compatibility and reproducibility;
- current product naming until migration is separately approved.

## Interaction north star — one grammar, many bodies

The hand laws are playing laws. Keyboard, mouse, MIDI, and hands should become dialects of one closed verb set:

1. SELECT — choose the noun.
2. TAKE — acquire it without jumping.
3. SHAPE — change it continuously.
4. RELEASE — leave it where placed.
5. MARK — file the state.
6. INSCRIBE — file the trajectory.
7. BACK — step out one level.
8. RETURN — revisit musical material; re-inscription develops it.

No device-specific verbs. A device may omit a verb, but must not invent one.

The fixed bench sentence:

Select without travelling, catch without jumping, shape without leaving, release without losing, return without resetting.

Important distinctions:

- One visible primary focus does not mean only one physical owner. MIDI or two hands may retain assignments while the interface explains one target.
- Soft takeover is essential for absolute MIDI controls.
- Mouse dragging should begin from the value already drawn and never jump.
- The right rail is the complete bench/library.
- A future 3–5-control focus strip near the aperture should project the same underlying parameters, never duplicate state.
- Interactive drawings must show their affordance.
- Observe-only surfaces should explicitly say OBSERVED — NOT SHAPED.
- Ordinary UI persistence is RESUME, not Law 8. Only musical return and re-inscription DEVELOP.
- Every important verb needs a keyboard path; arbitrary drawing does not need a pixel-equivalent keyboard imitation.
- Context may change the selected noun, never the meaning of the verb.

Later sequence, only after physical refinement:

1. Keyboard dialect.
2. Mouse TAKE / SHAPE / RELEASE flow and contextual focus strip.
3. MIDI learn with soft takeover.
4. Device-neutral phrase recording.

Future phrase structure:

- semantic actions;
- canonical parameter trajectory;
- optional input witness: hand landmarks, mouse path, key steps, or MIDI CC.

Do not implement this tomorrow unless physical observation establishes it as the next bounded need. Specify and version it first: PhraseRecorder and Law 8 are load-bearing.

## Bench laws

1. Selection precedes action and is visible.
2. A control is caught, not jumped.
3. Fine, normal, and coarse movement mean the same amount everywhere.
4. Contextual controls come to the player; the player does not leave the instrument.
5. An interactive drawing is a handle; an observational drawing explicitly refuses touch.
6. Nothing moves that the player did not move.
7. Returning to interface state resumes; returning to musical material may develop.
8. Core pointer verbs have key paths and share one printed dialect table.
9. A disabled or guarded control explains why.
10. Esc and breadcrumb form one consistent ladder.

These are testable laws, not an invitation to create more interface.

## Product north star

SOMA remains desktop-first, local-first, offline, account-free, and an acoustic instrument rather than a DAW.

Long architecture:

CATALOGUE -> INTERPRETER -> COMPOSER -> INSTRUMENT

Operational loop:

LISTEN -> INTERPRET -> REFER -> ADAPT -> PLAY -> OBSERVE

The interpreter must be legible:

- infer the situation, never the should;
- measure environment freely;
- infer human state cautiously and show confidence;
- require declared intent;
- keep MATCH rule-based or visibly scored;
- make EXPLAIN a readout of actual reasoning, never post-hoc narrative.

Medical observation and research are allowed. Unsupported medical promises are not. Preserve the claims ladder:

acoustic measurement -> modeled mechanism -> biomarker or proxy -> association or feasibility -> demonstrated clinical outcome

Never silently climb the ladder. Product indices remain product metrics unless validated separately as human outcomes.

The instrument is printed and stable. The catalogue may remain exploratory. A change to the engine hash is a deliberate reprint; disclosure, lenses, catalogue metadata, and a legible interpreter remain above that boundary.

## Tomorrow's success condition

Tomorrow succeeds if the installed build is honestly tested, the current grammar becomes more legible through small evidence-based refinements, and no new language is added merely because it is imaginable.