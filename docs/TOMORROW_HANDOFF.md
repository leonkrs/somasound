# SOMA — Tomorrow Master Handoff


## 2026-07-20 ? MOOD rooms vertical slice
MOOD is now implemented as a separate, feature-gated desktop surface. It does
not extend the HANDMADE SPACE station and it is not another CHAMBER/IR preset.
Those existing systems were left unchanged by the MOOD pass.

The governing distinction is now executable:
- MOOD begins from silence or its authored BED. It has no sounding synth source
  and no mandatory drone.
- BODY is a seeded modal resonator bank.
- SPACE is a seeded four-line feedback delay network, not convolution.
- BED is an authored local ambience loop and remains separately switchable.
- PLACE IT routes input through SPACE only; RING IT routes BODY -> SPACE.
- COPPER COAST is the first authored room, with only COPPER LIGHT and WIND FRONT
  exposed to the player.
- `.room` files are human-readable, versioned, bounded, seeded, and round-trip
  without changing the compiled acoustic stance.
- Desktop audio files are selected through the native dialog and returned over
  Tauri IPC as a raw array buffer rather than a JSON byte array.
- `window.__SOMA_FEATURES__.mood = false` ships the doorway and page dark.

Verification: 142 JavaScript tests passed, 5 Rust tests passed, `cargo check --offline` passed,
desktop preparation passed, and the Windows NSIS build completed. Current installer:
`C:\Users\echof\Desktop\02_PROJECTS\somatone\src-tauri\target\release\bundle\nsis\SOMA Studio_0.1.0_x64-setup.exe`
(63,923,154 bytes, built 2026-07-20 23:10 local time).
Checkpoint updated 2026-07-19 after the HANDMADE acoustic-ownership pass.

## First instruction tomorrow

Read docs/CLAUDE_HANDMADE_FLOW_ARBITRATION.md completely before editing. HANDMADE 2.9 has now been physically played: acoustic ownership improved, but the hand can no longer return to the general menu fluidly and the instrument feels dead. Claude must arbitrate the state machine read-only before anyone edits code.

## Immediate physical correction — 2.9

The fresh 2.9 installed build has been played.

- Keep the thesis: pitch and chord belong only to NODES; HOME stays acoustically neutral.
- The regression is flow: inside APERTURE, index-thumb contact is captured as SHAPE and no longer provides the embodied return to the general menu.
- The operator moved from chaotic to dead and reports that the instrument can no longer be played fluidly.
- SPACE may add to the deadness because one hand selects it but produces no acoustic change until a second hand appears.
- Do not revert acoustic ownership. Resolve MENU versus SHAPE as a state-machine problem.
- Dedicated Claude prompt: docs/CLAUDE_HANDMADE_FLOW_ARBITRATION.md.
- Claude's first response must be a proposal with transitions, failure modes, tests, and a physical acceptance script. No code before approval.

## Repository state

- Repository: C:\Users\echof\Desktop\02_PROJECTS\somatone
- Remote: https://github.com/echofield/somasound.git
- Working branch: feat/performance-flow
- Latest implementation checkpoint: 2cccbe0 fix(handmade): give each object acoustic ownership
- Parent checkpoint: 759c776 fix(flow): acknowledge tape and observation state
- Do not merge, force-push, reset, or discard existing work.
- Keep the current SOMA Studio naming until the separate naming migration.

Historical 2.9 installer checkpoint from implementation commit 2cccbe0. The
generated path below is now occupied by the newer MOOD build described above:

C:\Users\echof\Desktop\02_PROJECTS\somatone\src-tauri\target\release\bundle\nsis\SOMA Studio_0.1.0_x64-setup.exe

Build timestamp: 2026-07-19 15:52 local time.
Size: 63,893,080 bytes.

The previous 05:16 installer is preserved as SOMA Studio_0.1.0_x64-setup.previous-20260719-0516.exe. Do not use it for the 2.9 test.

## Verified state

Automatically tested for HANDMADE 2.9:

- JavaScript tests: 106 passed, 0 failed.
- Focused HANDMADE ownership and navigation tests: 34 passed, 0 failed.
- Syntax checks passed for the changed HANDMADE modules.
- npm run desktop:prepare passed.
- cargo check completed.
- Rust tests: 5 passed, 0 failed.
- npm run desktop:build:windows passed after the locked prior installer was preserved under a backup filename.
- A fresh NSIS installer was produced from implementation commit 2cccbe0.
- Rust 1.97 emitted one non-fatal Windows import-library linker message during check, test, and release compilation. No Rust source changed.
- Automated transition coverage proves NODES -> SPACE -> APERTURE transfers acoustic ownership without retaining pitch, chord, or prior-station calls.
- Automated relation coverage proves binaural difference changes only inside NODES.

Physically verified on the prior installed 2.8 build:

- The installed application launches and HANDMADE reaches the local camera flow.
- The stabilized menu and return behavior are beginning to feel fluid.
- The visible full-hand trace is valuable and should remain.
- The decisive failure was acoustic bleed: several stations changed pitch or chord together, producing the perceived drunk-synth behavior.
- Second-hand recognition still felt weak in the physical test.
- This observation caused the 2.9 ownership pass.

Automatically tested in 2.9, but not yet individually confirmed through the full physical checklist:

- HOME is fully acoustically neutral, including its feedback copy.
- The hand menu contains four objects only: APERTURE, SPACE, SPECTRUM, NODES.
- Menu targets, index/middle/ring/pinky addressing, Shift+1 through Shift+4, and swipes share the same order.
- APERTURE alone changes cutoff and resonance.
- SPACE alone changes chamber, echo, and width.
- SPECTRUM alone changes the partial comb and never retunes a voice.
- NODES alone changes root, chord, voice pitch, level, and pan.
- BINAURAL is a two-hand relation inside NODES, not a separate station.
- MASTER remains on the desktop bench, not in the hand menu.

Describe only the observations above as physically verified. The individual station mappings and complete acceptance checklist remain unverified until tested deliberately.

## HANDMADE 2.9 — governing boundary

HOME is selection, not performance. The field holds while choosing.

There are exactly four hand objects, with exclusive acoustic ownership:

- APERTURE — filter iris: cutoff and resonance.
- SPACE — room: chamber, echo, and width; a second hand stretches it.
- SPECTRUM — partial comb: partial and amplitude.
- NODES — voice constellation: the only place for root, chord, voice pitch, level, and pan.

BINAURAL is a two-hand frequency-difference relation inside NODES. MASTER stays on the desktop bench. Neither is an additional hand-menu station.

The order is frozen across every selection path:

1. APERTURE — index — Shift+1.
2. SPACE — middle — Shift+2.
3. SPECTRUM — ring — Shift+3.
4. NODES — pinky — Shift+4.

Changing a menu feature changes acoustic ownership. The previous station must stop receiving hand movement immediately; its existing sound may hold, but its parameters may not continue changing.

Other grammar laws remain:

- Finger-addressing happens only at HOME.
- Once inside a station, every pinch shapes the selected object and cannot silently switch stations.
- Opening the hand releases the current grip but keeps the current station.
- Only open-palm dwell on the visible HOME target, HOME tap, the breadcrumb, or Esc returns to neutral HOME.
- Second-hand relations keep brief tracking-loss tolerance and pose hysteresis.
- The footer reports 1 HAND, 2 HANDS, and temporary RELATION HOLD.
- GHOST exposes CLEAR TRACE. It removes only the unfinished live drawing; marks and inscribed phrases remain.
- The onset points toward TUTOR and CODEX without automatically opening the camera.
- HAND_GRAMMAR.md is version 2.9.0 and is the contract.

FIST was deliberately not redefined:

- immediate: HOLD;
- after 0.65 seconds: MARK;
- after 1.5 seconds: INSCRIBE.

MARK recall is not implemented, and the interface no longer promises it. Do not change FIST timing or add recall until physical testing clarifies the relationship between frozen marks and Law 8 development.

## Next session — reinstall first

Close the current application and uninstall the currently installed build. Leave Delete the application data unchecked if the goal is to preserve sessions, recents, and recovery state. Then run:

C:\Users\echof\Desktop\02_PROJECTS\somatone\src-tauri\target\release\bundle\nsis\SOMA Studio_0.1.0_x64-setup.exe

Do not run the .previous-20260719-0516.exe backup. Opening the previously installed copy tests HANDMADE 2.8, not 2.9.

## Next session — physical test order

Record observed facts, not expectations.

1. Launch the newly installed build normally and ENGAGE.
2. Open HANDMADE. Camera activation must follow an explicit action.
3. At HOME, move quickly and widely. The sound and all engine parameters must remain unchanged.
4. Verify all four selection dialects use the same order: visible menu, index/middle/ring/pinky pinch, Shift+1 through Shift+4, and horizontal swipe.
5. Enter APERTURE. Movement and pinch may change only cutoff and resonance; pitch, chord, room, spectrum, and level must hold.
6. Enter SPACE. One hand may select it, but two hands are required to stretch chamber, echo, and width. Pitch and spectrum must hold.
7. Enter SPECTRUM. Movement and pinch must shape partial and amplitude without changing pitch, chord, filter, or room.
8. Enter NODES. Horizontal motion and pose may play root and chord; pinching a node may change only its pitch, level, and pan.
9. In NODES, add a second hand. Its span may set binaural difference. Confirm the carrier is not remapped as a separate BINAURAL station.
10. Change NODES -> SPACE -> APERTURE using the bottom menu. Listen specifically for pitch or chord movement after leaving NODES. There must be none.
11. Repeat the same transitions through Shift shortcuts and swipes. Selection highlight, station readout, and sounding behavior must change together.
12. Open the hand away from HOME. The selected station must remain active while its grip releases.
13. Use OPEN / TAP -> HOME, breadcrumb, and Esc. They must form one obvious escape ladder and HOME must become silent as a controller.
14. Introduce and briefly lose the second hand. Record recognition gaps, relation flicker, and any false persistence.
15. Enable GHOST, draw, then CLEAR TRACE. Only the unfinished live trace should disappear; marks and inscribed phrases must remain.
16. Open TUTOR and CODEX from first contact. Guidance must be findable but never forced, and the Codex must list four stations.
17. Run several FIST cycles. Observe whether HOLD, MARK, and INSCRIBE are understandable before changing them.
18. Confirm TAPE visibly acknowledges the actual saved result.
19. Test mouse-only use and fullscreen observation. Record exactly where playing becomes rigid or administrative.
20. Check every remaining lens, ORBITAL, ordinary sound, browser mode, and export behavior for regressions.

Record:

- latency;
- accidental station changes;
- cross-object acoustic leakage, especially pitch or chord outside NODES;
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

## Next-session success condition

The next session succeeds if the fresh 2.9 installer is honestly tested, the four objects feel acoustically distinct, menu changes and sound changes agree, and only physically observed failures receive bounded refinements.