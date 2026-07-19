// L-13 HANDMADE - a hybrid dialogue between hands and the sound field.
//
// HOME is a neutral selector: the field holds while the hand chooses. Inside a
// station, horizontal is pitch, vertical is brightness, hand size is intensity,
// pinch is focus, and a second hand opens relation - all smoothed. On top, a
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
  breadcrumbRect,
  crumbHasBack,
} from './handmade-visuals.js';

// Pinned MediaPipe 0.10.14 runtime and float16 hand model, bundled so the
// on-device hand sensor never needs a network after installation.
const MP_MODULE = new URL('../../assets/mediapipe/vision_bundle.mjs', import.meta.url).href;
const MP_WASM = new URL('../../assets/mediapipe/wasm/', import.meta.url).href;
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

  async activate() {
    if (this._active || this._status === 'CALIBRATING') return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this._status = 'UNAVAILABLE';
      this._detail = 'THIS BROWSER DOES NOT EXPOSE AN ON-DEVICE CAMERA';
      return;
    }
    const request = ++this._request;
    this._status = 'CALIBRATING';
    this._detail = 'LOADING HAND GRAMMAR V2 - CAMERA REMAINS LOCAL';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
      if (request !== this._request) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this._stream = stream;
      const landmarker = await this._makeLandmarker();
      if (request !== this._request) {
        this._stopStream();
        return;
      }
      if (!this._video) {
        this._video = document.createElement('video');
        this._video.playsInline = true;
        this._video.muted = true;
      }
      this._landmarker = landmarker;
      this._video.srcObject = stream;
      await this._video.play();
      this._active = true;
      this._startSensing();
      this._status = 'OBSERVING';
      this._detail = 'HOME HOLDS - ENTER TO PLAY - PINCH SHAPES - FIST HOLDS';
    } catch (error) {
      if (request !== this._request) return;
      this._active = false;
      this._status = 'CAMERA CLOSED';
      this._detail = error?.name === 'NotAllowedError'
        ? 'PERMISSION WAS NOT GIVEN - PRESS TO TRY AGAIN'
        : 'THE HAND SENSOR COULD NOT START - PRESS TO RETRY';
      this._stopStream();
    }
  },

  async _makeLandmarker() {
    if (this._landmarker) return this._landmarker;
    const { FilesetResolver, HandLandmarker } = await import(MP_MODULE);
    const vision = await FilesetResolver.forVisionTasks(MP_WASM);
    const options = delegate => HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MP_MODEL, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.60,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.50,
    });
    try { return await options('GPU'); }
    catch { return options('CPU'); }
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

  onPointer(type, x, y, w, h) {
    if (type !== 'down') return true;
    const inside = (rect) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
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
    const mediaTime = Number.isFinite(videoTime) ? videoTime : this._video.currentTime;
    if (!this._trackingClock.shouldSample(now, mediaTime)) return;
    const started = performance.now();
    try {
      const result = this._landmarker.detectForVideo(this._video, now);
      handProtocol.ingest(result?.landmarks || [], now, this._aspect);
      this._presentation.push(handProtocol.hands, now);
    } catch {
      // A late or duplicate camera timestamp simply misses one frame.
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
