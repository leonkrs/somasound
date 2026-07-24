// L-13 HANDMADE - a hybrid dialogue between hands and the sound field.
//
// HOME is a neutral selector: the field holds while the hand chooses. Inside a
// station, movement belongs to one acoustic noun: APERTURE filters, SPACE
// stretches the room, SPECTRUM sculpts partials, and NODES alone plays pitch. A
// visible grammar: position enters a station, an object appears, a held pinch
// SHAPES that one facet, a fist HOLDS the sound and marks the state, a swipe
// moves on, an open palm at HOME releases. Camera frames stay local and are
// never painted to the canvas.

import {
  HandProtocol,
  STATIONS,
  classifyHandPose,
  inferMudra,
} from '../engine/hand-protocol.js';
import { HandTutor } from '../engine/hand-tutor.js';
import { HandFollow } from '../engine/hand-follow.js';
import {
  HandTrackingClock,
  formatHandTrackingMetrics,
  handObservationEnabled,
} from '../engine/hand-tracking-clock.js';
import { HandLandmarkInterpolator } from '../engine/hand-landmark-interpolator.js';
import {
  handStationAtPoint,
  handStationShortcutIndex,
  handStationStripHit,
} from '../engine/hand-navigation.js';
import {
  renderHandmade,
  codexButtonRect,
  tutorButtonRect,
  fullButtonRect,
  ghostButtonRect,
  replayButtonRect,
  followButtonRect,
  clearTraceButtonRect,
  diagButtonRect,
  breadcrumbRect,
  crumbHasBack,
} from './handmade-visuals.js';
import { handDiagnostics } from '../engine/hand-diagnostics.js';

// Pinned MediaPipe 0.10.14 runtime and float16 hand model, bundled so the
// on-device hand sensor never needs a network after installation.
const MP_MODULE = new URL('../../assets/mediapipe/vision_bundle.mjs', import.meta.url).href;
// NO trailing slash: FilesetResolver joins `${base}/${file}` itself. With a
// trailing slash the loader URL carries a double slash, which the packaged
// asset table does not match — Tauri then serves the SPA fallback page in the
// loader's place and the engine dies with "ModuleFactory not set."
const MP_WASM = new URL('../../assets/mediapipe/wasm', import.meta.url).href;
const MP_MODEL = new URL('../../assets/mediapipe/hand_landmarker.task', import.meta.url).href;

export const handProtocol = new HandProtocol();
export const handTutor = new HandTutor();
export const handFollow = new HandFollow();
export { HandProtocol as HandGrammar, STATIONS, classifyHandPose, inferMudra };

const handmade = {
  id: 'L·13',
  name: 'HANDMADE',
  measure: 'hands play the field continuously - stations shape one thing at a time',
  provenance: 'measurement',
  _active: false,
  _status: 'IDLE',
  _detail: 'PRESS INSIDE THE APERTURE TO OPEN THE LOCAL HAND SENSOR',
  _landmarker: null,
  _video: null,
  _stream: null,
  _trackingClock: new HandTrackingClock(),
  _presentation: new HandLandmarkInterpolator(),
  _senseHandle: 0,
  _senseMode: null,
  _aspect: 1,
  _observePerformance: false,
  _request: 0,
  _codexOpen: false,
  _ghostOn: false,

  bind(audio, onChange) { handProtocol.bind(audio, onChange); },
  init() {
    this._observePerformance = handObservationEnabled();
    // the aperture re-measures itself when full screen comes and goes
    document.addEventListener('fullscreenchange', () => {
      window.dispatchEvent(new Event('resize'));
    });
  },

  get _fullscreen() { return !!document.fullscreenElement; },

  _toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch?.(() => {});
    } else {
      const frame = document.getElementById('aperture-frame');
      frame?.requestFullscreen?.().catch?.(() => {});
    }
  },

  // step out one level — the consistent BACK. Overlays first (most modal), then
  // modes, then fullscreen, then the gripped facet. One rule everywhere.
  _backStep() {
    if (this._codexOpen) { this._codexOpen = false; return; }
    if (handTutor.active) { handTutor.stop(); return; }
    if (handProtocol.recorder.isReplaying) { handProtocol.recorder.stopReplay(); return; }
    if (handFollow.running) { handFollow.stop(); return; }
    if (this._ghostOn) { this._ghostOn = false; handProtocol.recorder.stopReplay(); return; }
    if (this._fullscreen) { this._toggleFullscreen(); return; }
    if (handProtocol.phase === 'playing') { handProtocol.releaseHome(); return; }
  },

  _enterStation(index, via) {
    this._codexOpen = false;
    handTutor.stop();
    handFollow.stop();
    handProtocol.recorder.stopReplay();
    handProtocol.enterStation(index, via);
    if (!this._active) void this.activate();
  },

  // A stage-tagged failure: the catch in activate() maps it to a concise
  // public status while the diagnostics record keeps the underlying error.
  _stageFail(stage, error) {
    const wrapped = new Error(error?.message || String(error));
    wrapped.name = error?.name || 'Error';
    wrapped.stack = error?.stack;
    wrapped.handmadeStage = stage;
    return wrapped;
  },

  async activate() {
    if (this._active || this._status === 'CALIBRATING') return;
    const request = ++this._request;
    handDiagnostics.begin();
    handDiagnostics.note('ACTIVATION REQUESTED');
    if (!navigator.mediaDevices?.getUserMedia) {
      handDiagnostics.fail('MEDIA DEVICES AVAILABLE',
        { name: 'Unavailable', message: 'navigator.mediaDevices.getUserMedia is not exposed' });
      this._status = 'UNAVAILABLE';
      this._detail = 'THIS BROWSER DOES NOT EXPOSE AN ON-DEVICE CAMERA';
      return;
    }
    handDiagnostics.note('MEDIA DEVICES AVAILABLE');
    this._status = 'CALIBRATING';
    this._detail = 'LOADING HAND GRAMMAR V2 - CAMERA REMAINS LOCAL';
    try {
      // 1 · the camera — its failures must never wear the engine's name
      handDiagnostics.note('CAMERA REQUEST STARTED');
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        });
      } catch (error) {
        handDiagnostics.fail('CAMERA STREAM OPEN', error);
        throw this._stageFail('camera', error);
      }
      if (request !== this._request) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this._stream = stream;
      handDiagnostics.note('CAMERA STREAM OPEN');
      const track = stream.getVideoTracks()[0];
      if (!track || track.readyState !== 'live') {
        const error = { name: 'TrackNotLive', message: `video track readyState=${track?.readyState}` };
        handDiagnostics.fail('CAMERA TRACK READY', error);
        throw this._stageFail('track', error);
      }
      handDiagnostics.note('CAMERA TRACK READY', { readyState: track.readyState, muted: track.muted });
      // a track that dies mid-flight (camera unplugged, OS reclaim) must be
      // reported as itself, not discovered later as a frozen frame loop
      track.addEventListener('ended', () => {
        if (request !== this._request || !this._active) return;
        handDiagnostics.fail('CAMERA TRACK ENDED',
          { name: 'TrackEnded', message: 'the camera track ended while the sensor was open' });
        this._active = false;
        this._status = 'CAMERA TRACK ENDED';
        this._detail = 'THE CAMERA WAS TAKEN AWAY - PRESS TO RETRY';
        this._stopStream();
      });

      // 2 · the video element — awaited to a proven readiness boundary
      if (!this._video) {
        this._video = document.createElement('video');
        this._video.playsInline = true;
        this._video.muted = true;
        this._video.autoplay = true;
        handDiagnostics.note('VIDEO ELEMENT CREATED');
      }
      this._video.srcObject = stream;
      handDiagnostics.note('VIDEO STREAM ATTACHED');
      try {
        await this._awaitVideoReady(this._video, 8000);
      } catch (error) {
        handDiagnostics.fail('VIDEO METADATA READY', error,
          { w: this._video.videoWidth, h: this._video.videoHeight });
        throw this._stageFail('video-metadata', error);
      }
      if (request !== this._request) { this._stopStream(); return; }
      handDiagnostics.note('VIDEO METADATA READY',
        { w: this._video.videoWidth, h: this._video.videoHeight });
      try {
        await this._video.play();
      } catch (error) {
        handDiagnostics.fail('VIDEO PLAYING', error);
        throw this._stageFail('video-play', error);
      }
      if (request !== this._request) { this._stopStream(); return; }
      handDiagnostics.note('VIDEO PLAYING');

      // 3 · the hand engine — local module, wasm, model, delegate
      const landmarker = await this._makeLandmarker();
      if (request !== this._request) { this._stopStream(); return; }
      this._landmarker = landmarker;

      // 4 · frames
      this._active = true;
      this._startSensing();
      handDiagnostics.note('FRAME LOOP STARTED', { mode: this._senseMode });
      this._status = 'OBSERVING';
      this._detail = 'ONE OBJECT MOVES - PITCH ONLY IN NODES - FIST HOLDS';
      handDiagnostics.note('OBSERVING');
    } catch (error) {
      if (request !== this._request) return;
      this._active = false;
      const stage = error?.handmadeStage;
      const name = (error?.name || 'ERROR').toUpperCase();
      if (stage === 'camera') {
        this._status = error?.name === 'NotAllowedError'
          ? 'CAMERA CLOSED' : `CAMERA STREAM FAILED · ${name}`;
        this._detail = error?.name === 'NotAllowedError'
          ? 'PERMISSION WAS NOT GIVEN - PRESS TO TRY AGAIN'
          : 'THE CAMERA DID NOT OPEN - CLOSE OTHER CAMERA APPS AND RETRY';
      } else if (stage === 'track') {
        this._status = 'CAMERA TRACK ENDED';
        this._detail = 'THE CAMERA STOPPED IMMEDIATELY - PRESS TO RETRY';
      } else if (stage === 'video-metadata') {
        this._status = 'VIDEO METADATA FAILED';
        this._detail = 'THE CAMERA IMAGE NEVER ARRIVED - PRESS TO RETRY';
      } else if (stage === 'video-play') {
        this._status = `VIDEO START FAILED · ${name}`;
        this._detail = 'THE PREVIEW COULD NOT START - PRESS TO RETRY';
      } else if (stage === 'module') {
        this._status = 'MEDIAPIPE MODULE FAILED';
        this._detail = 'THE HAND ENGINE MODULE DID NOT LOAD - PRESS TO RETRY';
      } else if (stage === 'wasm') {
        this._status = 'WASM INITIALIZATION FAILED';
        this._detail = 'THE HAND ENGINE RUNTIME DID NOT START - PRESS TO RETRY';
      } else if (stage === 'model') {
        this._status = 'MODEL LOAD FAILED';
        this._detail = 'THE HAND MODEL DID NOT LOAD - PRESS TO RETRY';
      } else if (stage === 'engine') {
        this._status = 'HAND ENGINE FAILED';
        this._detail = 'GPU AND CPU BOTH REFUSED - PRESS TO RETRY';
      } else {
        this._status = 'CAMERA CLOSED';
        this._detail = 'THE HAND SENSOR COULD NOT START - PRESS TO RETRY';
        handDiagnostics.fail('ACTIVATION', error);
      }
      this._stopStream();
    }
  },

  // resolves when the attached stream has metadata AND non-zero dimensions
  _awaitVideoReady(video, timeoutMs) {
    if (video.readyState >= 1 && video.videoWidth > 0 && video.videoHeight > 0) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const started = performance.now();
      const poll = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) return resolve();
        if (performance.now() - started > timeoutMs) {
          return reject({ name: 'MetadataTimeout',
            message: `no video dimensions after ${timeoutMs}ms (readyState=${video.readyState})` });
        }
        setTimeout(poll, 50);
      };
      video.addEventListener('loadedmetadata', poll, { once: true });
      video.addEventListener('error', () =>
        reject({ name: 'VideoElementError', message: 'the video element reported an error' }),
        { once: true });
      poll();
    });
  },

  async _makeLandmarker() {
    if (this._landmarker) return this._landmarker;
    handDiagnostics.note('MEDIAPIPE MODULE RESOLVED', { url: 'assets/mediapipe/vision_bundle.mjs' });
    let FilesetResolver, HandLandmarker;
    try {
      ({ FilesetResolver, HandLandmarker } = await import(MP_MODULE));
    } catch (error) {
      handDiagnostics.fail('MEDIAPIPE MODULE IMPORTED', error);
      throw this._stageFail('module', error);
    }
    handDiagnostics.note('MEDIAPIPE MODULE IMPORTED');
    let vision;
    try {
      // the resolver picks the wasm variant from a SIMD probe; pre-flight the
      // chosen loader so a missing file (or a SPA fallback page served in its
      // place) names itself here instead of surfacing later as the engine's
      // opaque "ModuleFactory not set."
      const simd = await (FilesetResolver.isSimdSupported?.() ?? null);
      const variant = simd === false ? 'vision_wasm_nosimd_internal' : 'vision_wasm_internal';
      const loaderRes = await fetch(`${MP_WASM}/${variant}.js`);
      const head = (await loaderRes.clone().text()).slice(0, 24).trimStart();
      if (!loaderRes.ok || head.startsWith('<')) {
        throw {
          name: 'WasmLoaderUnavailable',
          message: `${variant}.js -> ${loaderRes.status}${head.startsWith('<') ? ' (a page came back, not a script)' : ''}`,
        };
      }
      handDiagnostics.note('WASM LOADER RESOLVED', { simd, variant });
      vision = await FilesetResolver.forVisionTasks(MP_WASM);
    } catch (error) {
      handDiagnostics.fail('WASM RESOLVER READY', error);
      throw this._stageFail('wasm', error);
    }
    handDiagnostics.note('WASM RESOLVER READY');
    // the model crosses as bytes so a missing or truncated file names itself
    let modelAssetBuffer;
    try {
      const res = await fetch(MP_MODEL);
      if (!res.ok) throw { name: 'ModelFetchError', message: `model fetch returned ${res.status}` };
      modelAssetBuffer = new Uint8Array(await res.arrayBuffer());
      if (!modelAssetBuffer.byteLength) {
        throw { name: 'ModelEmpty', message: 'the hand model file is empty' };
      }
    } catch (error) {
      handDiagnostics.fail('MODEL FETCHED', error);
      throw this._stageFail('model', error);
    }
    handDiagnostics.note('MODEL FETCHED', { bytes: modelAssetBuffer.byteLength });
    const options = delegate => HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetBuffer, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.60,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.50,
    });
    handDiagnostics.note('GPU DELEGATE STARTED');
    try {
      const landmarker = await options('GPU');
      handDiagnostics.note('GPU DELEGATE READY');
      return landmarker;
    } catch (gpuError) {
      handDiagnostics.fail('GPU DELEGATE FAILED', gpuError);
      handDiagnostics.note('CPU FALLBACK STARTED');
      try {
        const landmarker = await options('CPU');
        handDiagnostics.note('CPU FALLBACK READY');
        return landmarker;
      } catch (cpuError) {
        handDiagnostics.fail('CPU FALLBACK FAILED', cpuError);
        // both causes stay reportable: GPU in the previous record, CPU here
        throw this._stageFail('engine', cpuError);
      }
    }
  },

  deactivate() {
    this._request++;
    this._active = false;
    this._stopSensing();
    this._codexOpen = false;
    this._ghostOn = false;
    handTutor.stop();
    handFollow.stop();
    handProtocol.recorder.stopReplay();
    this._status = 'IDLE';
    this._detail = 'PRESS INSIDE THE APERTURE TO OPEN THE LOCAL HAND SENSOR';
    this._stopStream();
    handProtocol.resetPresence();
  },

  _stopStream() {
    this._stopSensing();
    if (this._stream) this._stream.getTracks().forEach(track => track.stop());
    this._stream = null;
    if (this._video) this._video.srcObject = null;
  },

  // any stage-specific failure state — the diagnostic action shows only here
  get _failedState() {
    return this._status !== 'IDLE' && this._status !== 'CALIBRATING'
      && this._status !== 'OBSERVING'
      && /FAILED|CLOSED|ENDED|UNAVAILABLE/.test(this._status);
  },

  async _copyDiagnostic() {
    const text = handDiagnostics.report({ status: this._status });
    try {
      await navigator.clipboard.writeText(text);
      this._detail = 'DIAGNOSTIC COPIED - PASTE IT INTO YOUR REPORT';
    } catch {
      // the console always carries it, even when the clipboard refuses
      console.info('[HANDMADE] diagnostic report\n' + text);
      this._detail = 'CLIPBOARD REFUSED - THE REPORT IS IN THE CONSOLE';
    }
  },

  onPointer(type, x, y, w, h) {
    if (type !== 'down') return true;
    const inside = (rect) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
    // COPY DIAGNOSTIC — only offered in a failure state, and it must not
    // retrigger an activation attempt
    if (this._failedState && inside(diagButtonRect(w, h))) {
      void this._copyDiagnostic();
      return true;
    }
    // the breadcrumb is the consistent way back: one tap steps out one level
    const ui = { codexOpen: this._codexOpen, tutor: handTutor, ghostOn: this._ghostOn, fullscreen: this._fullscreen };
    if (inside(breadcrumbRect(w)) && crumbHasBack(handProtocol, ui)) { this._backStep(); return true; }
    // tapping the HOME mark returns to the menu (the station constellation) —
    // an easy way back from the play without holding an open palm in the air
    if (handProtocol.phase === 'playing' && Math.hypot(x - w * 0.085, y - h * 0.105) < 30) {
      handProtocol.releaseHome();
      return true;
    }
    // the REPLAY control (only live in GHOST mode with a phrase inscribed):
    // a ghost retraces the last phrase and the sound retraces with it
    if (this._ghostOn && handProtocol.recorder.lastPhrase && inside(replayButtonRect(w))) {
      const rec = handProtocol.recorder;
      handFollow.stop();                               // replay and follow are exclusive
      if (rec.isReplaying) rec.stopReplay();
      else rec.startReplay(rec.lastPhrase, performance.now() / 1000);
      return true;
    }
    // the FOLLOW control: a ghost leads the phrase and you chase it — following
    // well recreates the sound and deepens the phrase
    if (this._ghostOn && handProtocol.recorder.lastPhrase && inside(followButtonRect(w))) {
      handProtocol.recorder.stopReplay();
      if (handFollow.running) handFollow.stop();
      else { handFollow.start(handProtocol.recorder.lastPhrase, performance.now() / 1000); if (!this._active) void this.activate(); }
      return true;
    }
    // CLEAR TRACE removes only the unfinished phosphor drawing. Filed marks and
    // inscribed phrases remain: cancellation is explicit and non-destructive.
    if (this._ghostOn && handProtocol.recorder.trace.length && inside(clearTraceButtonRect(w))) {
      handProtocol.recorder.clearTrace();
      handProtocol.recorder.markSegment(performance.now() / 1000);
      handProtocol.intention = 'TRACE CLEARED';
      handProtocol.phrase = 'INSCRIBED PHRASES AND MARKS REMAIN';
      return true;
    }
    // the GHOST tab reveals the visible score — the handprint, the inscribed
    // phrases, and replay. The sensor opens with it so there is a hand to trace
    if (inside(ghostButtonRect(w))) {
      this._ghostOn = !this._ghostOn;
      if (this._ghostOn) { this._codexOpen = false; if (!this._active) void this.activate(); }
      else handProtocol.recorder.stopReplay();
      return true;
    }
    // the FULL tab makes the aperture the whole glass — grammar, tutor and
    // codex all remain consultable inside it
    if (inside(fullButtonRect(w))) { this._toggleFullscreen(); return true; }
    // the TUTOR tab starts/stops the guided études — the ghost hand teaches, and
    // the sensor opens with it so you can practice straight away
    if (inside(tutorButtonRect(w))) {
      handTutor.toggle(performance.now() / 1000);
      if (handTutor.active) { this._codexOpen = false; if (!this._active) void this.activate(); }
      return true;
    }
    // the CODEX tab toggles the manual — reachable even before the sensor opens,
    // so a newcomer can read the grammar first
    if (inside(codexButtonRect(w))) {
      this._codexOpen = !this._codexOpen;
      return true;
    }
    // with the codex open, a tap anywhere else simply closes it
    if (this._codexOpen) { this._codexOpen = false; return true; }
    const direct = handProtocol.phase === 'home'
      ? handStationAtPoint(x, y, w, h)
      : handStationStripHit(x, y, w, h);
    if (direct >= 0) {
      this._enterStation(direct, 'DIRECT');
      return true;
    }
    if (!this._active) void this.activate();
    return true;
  },

  onKey(event) {
    const index = handStationShortcutIndex(event);
    if (index >= 0) {
      this._enterStation(index, 'SHORTCUT');
      return true;
    }
    if (event.code !== 'Escape') return false;
    const ui = { codexOpen: this._codexOpen, tutor: handTutor, ghostOn: this._ghostOn, fullscreen: this._fullscreen };
    if (!crumbHasBack(handProtocol, ui)) return false;
    this._backStep();
    return true;
  },

  _startSensing() {
    this._stopSensing();
    this._trackingClock.reset();
    this._presentation.reset();
    this._firstFrameSeen = false;
    this._firstInferenceSeen = false;
    this._handSeen = false;
    this._inferenceFailures = 0;
    if (!this._active || !this._video) return;
    if (typeof this._video.requestVideoFrameCallback === 'function') {
      this._senseMode = 'video';
      const senseFrame = (now, metadata) => {
        if (!this._active || this._senseMode !== 'video') return;
        this._sense(now, metadata?.mediaTime);
        this._senseHandle = this._video.requestVideoFrameCallback(senseFrame);
      };
      this._senseHandle = this._video.requestVideoFrameCallback(senseFrame);
      return;
    }
    this._senseMode = 'timer';
    const senseFrame = () => {
      if (!this._active || this._senseMode !== 'timer') return;
      this._sense(performance.now(), this._video?.currentTime);
      this._senseHandle = window.setTimeout(senseFrame, this._trackingClock.minIntervalMs);
    };
    this._senseHandle = window.setTimeout(senseFrame, 0);
  },

  _stopSensing() {
    if (this._senseMode === 'video' && this._senseHandle && this._video?.cancelVideoFrameCallback) {
      this._video.cancelVideoFrameCallback(this._senseHandle);
    } else if (this._senseMode === 'timer' && this._senseHandle) {
      window.clearTimeout(this._senseHandle);
    }
    this._senseHandle = 0;
    this._senseMode = null;
    this._presentation.reset();
  },

  _sense(now, videoTime) {
    if (!this._active || !this._landmarker || !this._video || this._video.readyState < 2) return;
    if (!this._firstFrameSeen) {
      this._firstFrameSeen = true;
      handDiagnostics.note('FIRST FRAME RECEIVED',
        { w: this._video.videoWidth, h: this._video.videoHeight });
    }
    const mediaTime = Number.isFinite(videoTime) ? videoTime : this._video.currentTime;
    if (!this._trackingClock.shouldSample(now, mediaTime)) return;
    const started = performance.now();
    try {
      const result = this._landmarker.detectForVideo(this._video, now);
      if (!this._firstInferenceSeen) {
        this._firstInferenceSeen = true;
        handDiagnostics.note('FIRST INFERENCE COMPLETED');
      }
      this._inferenceFailures = 0;
      const landmarks = result?.landmarks || [];
      if (!this._handSeen && landmarks.length) {
        this._handSeen = true;
        handDiagnostics.note('HAND DETECTED', { hands: landmarks.length });
      }
      handProtocol.ingest(landmarks, now, this._aspect);
      this._presentation.push(handProtocol.hands, now);
    } catch (error) {
      // A late or duplicate camera timestamp simply misses one frame — but a
      // loop that only ever throws must eventually say so instead of looking
      // like a camera that sees nothing.
      this._inferenceFailures = (this._inferenceFailures || 0) + 1;
      if (this._inferenceFailures === 30) {
        handDiagnostics.fail('INFERENCE FAILED', error);
        this._active = false;
        this._status = 'INFERENCE FAILED';
        this._detail = 'THE HAND ENGINE KEEPS REFUSING FRAMES - PRESS TO RETRY';
        this._stopStream();
      }
    } finally {
      const completed = performance.now();
      this._trackingClock.noteInference(completed - started, completed);
    }
  },

  render(ctx, w, h, s) {
    const now = performance.now();
    this._aspect = w / Math.max(1, h);
    this._trackingClock.noteRender(now);
    const presentationHands = this._presentation.sample(now);
    const detail = this._observePerformance
      ? formatHandTrackingMetrics(this._trackingClock.snapshot(now))
      : this._detail;
    handTutor.update(handProtocol, now / 1000);
    // a replaying phrase retraces the sound itself — driven every frame, even
    // with no hand present; the returned frame draws the ghost
    const replayFrame = handProtocol.driveReplay(now / 1000);
    // FOLLOW: the ghost leads and the player chases (their own hand plays the
    // bed); a good trace earns a generation
    const followFrame = handFollow.update(handProtocol, now / 1000);
    if (handFollow.pendingReward) {
      handProtocol.recorder.develop(handFollow.phrase);
      handFollow.pendingReward = false;
    }
    renderHandmade(ctx, w, h, s, handProtocol, this._status, detail, {
      codexOpen: this._codexOpen,
      tutor: handTutor,
      fullscreen: this._fullscreen,
      ghostOn: this._ghostOn,
      replayFrame,
      followFrame,
      presentationHands,
    });
  },

  get trackingPerformance() {
    return this._trackingClock.snapshot(performance.now());
  },

  get instrumentContext() {
    return handProtocol.station?.id || null;
  },
};

export default handmade;
