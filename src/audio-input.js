import { deliver } from './platform.js';
import { encodeWav } from './util/wav.js';

export const INPUT_DEVICE_KEY = 'somatone.input.device.v1';

function storageOrNull(storage) {
  if (storage !== undefined) return storage;
  try { return globalThis.localStorage || null; } catch { return null; }
}

export class AudioInputController {
  constructor(audio, options = {}) {
    this.audio = audio;
    this.storage = storageOrNull(options.storage);
    this.mediaDevices = options.mediaDevices || globalThis.navigator?.mediaDevices || null;
    this.deliver = options.deliver || ((bytes, name) =>
      deliver(bytes, name, 'audio/wav', 'recordings'));
    this.now = options.now || (() => new Date());
    this.devices = [];
    this.selectedDeviceId = this.storage?.getItem(INPUT_DEVICE_KEY) || '';
    this.armed = false;
    this.monitoring = false;
    this.recording = false;
    this.busy = false;
    this.status = 'INPUT IDLE';
    this.error = null;
    this.monitorLevel = Math.max(0.45, Number(audio.inputLevel) || 0);
    this.listener = null;
    this._deviceChange = () => void this.refreshDevices(true).catch(error => {
      this.setStatus('INPUT DEVICE REFRESH FAILED', error?.message || 'device-refresh-failed');
    });
    this.mediaDevices?.addEventListener?.('devicechange', this._deviceChange);
  }

  snapshot() {
    return {
      devices: this.devices.slice(), selectedDeviceId: this.selectedDeviceId,
      armed: this.armed, monitoring: this.monitoring,
      recording: this.recording, busy: this.busy,
      status: this.status, error: this.error,
    };
  }
  setListener(listener) { this.listener = listener; this.emit(); }
  emit() { this.listener?.(this.snapshot()); }
  setStatus(status, error = null) { this.status = status; this.error = error; this.emit(); }

  async refreshDevices(fromChange = false) {
    if (!this.armed) return this.devices;
    if (fromChange && !this.audio.inputOpen) {
      this.armed = false;
      this.monitoring = false;
      this.recording = false;
      this.devices = [];
      this.setStatus('ACTIVE INPUT REMOVED', 'input-device-removed');
      return this.devices;
    }
    this.devices = await this.audio.listInputDevices();
    if (fromChange && this.selectedDeviceId &&
        !this.devices.some(device => device.deviceId === this.selectedDeviceId)) {
      this.audio.closeInput();
      this.armed = false;
      this.monitoring = false;
      this.recording = false;
      this.setStatus('SELECTED INPUT REMOVED', 'selected-device-removed');
      return this.devices;
    }
    this.emit();
    return this.devices;
  }

  async arm() {
    if (this.armed || this.busy) return this.snapshot();
    this.busy = true;
    this.setStatus('REQUESTING INPUT…');
    this.audio.setInputLevel(0);
    try {
      try {
        await this.audio.openInput(this.selectedDeviceId || undefined);
      } catch (error) {
        if (!this.selectedDeviceId) throw error;
        this.selectedDeviceId = '';
        this.storage?.removeItem(INPUT_DEVICE_KEY);
        await this.audio.openInput();
      }
      this.armed = true;
      this.monitoring = false;
      this.audio.inputLevel = this.monitorLevel;
      await this.refreshDevices(false);
      this.setStatus('ARMED · MONITOR OFF · HEADPHONES BEFORE MONITOR');
      return this.snapshot();
    } catch (error) {
      this.audio.closeInput();
      this.armed = false;
      this.setStatus(
        error?.name === 'NotAllowedError' ? 'MICROPHONE PERMISSION DENIED' : 'INPUT COULD NOT OPEN',
        error?.name || 'input-open-failed');
      throw error;
    } finally {
      this.busy = false;
      this.emit();
    }
  }

  async selectDevice(deviceId) {
    this.selectedDeviceId = String(deviceId || '');
    try {
      if (this.selectedDeviceId) this.storage?.setItem(INPUT_DEVICE_KEY, this.selectedDeviceId);
      else this.storage?.removeItem(INPUT_DEVICE_KEY);
    } catch { /* local preference unavailable */ }
    if (this.armed) {
      this.audio.closeInput();
      this.armed = false;
      this.monitoring = false;
      await this.arm();
    } else {
      this.emit();
    }
  }

  toggleMonitor() {
    if (!this.armed) throw new Error('Arm an input before monitoring.');
    this.monitoring = !this.monitoring;
    this.audio.setInputLevel(this.monitoring ? this.monitorLevel : 0);
    if (!this.monitoring) this.audio.inputLevel = this.monitorLevel;
    this.setStatus(this.monitoring
      ? 'MONITOR ON · USE HEADPHONES — FEEDBACK RISK'
      : 'ARMED · MONITOR OFF');
    return this.monitoring;
  }

  record() {
    if (!this.armed) throw new Error('Arm an input before recording.');
    if (this.recording || this.audio.taping) throw new Error('The tape head is already in use.');
    if (!this.audio.startTape()) throw new Error('The processed recorder could not start.');
    this.recording = true;
    this.setStatus('RECORDING · PROCESSED SOMA OUTPUT · LOSSLESS PCM');
  }

  async stop() {
    if (!this.recording) return null;
    this.recording = false;
    this.busy = true;
    this.setStatus('ENCODING LOSSLESS WAV…');
    try {
      const buffer = this.audio.stopTape();
      if (!buffer) throw new Error('The recorder captured no audio.');
      const bytes = encodeWav(buffer);
      const stamp = this.now().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const name = 'somatone-input-' + stamp + '.wav';
      const saved = await this.deliver(bytes, name);
      this.setStatus(saved.renamed ? 'FILED AS ' + saved.name : 'FILED · ' + saved.name);
      return saved;
    } catch (error) {
      this.setStatus('RECORDING DELIVERY FAILED', error?.message || 'recording-failed');
      throw error;
    } finally {
      this.busy = false;
      this.emit();
    }
  }

  disarm() {
    if (this.recording) throw new Error('Stop the recording before disarming.');
    this.audio.setInputLevel(0);
    this.audio.closeInput();
    this.audio.inputLevel = this.monitorLevel;
    this.armed = false;
    this.monitoring = false;
    this.devices = [];
    this.setStatus('INPUT DISARMED · TRACKS RELEASED');
  }

  teardown() {
    if (this.recording) {
      try { this.audio.stopTape(); } catch { /* release a partial take */ }
    }
    this.recording = false;
    this.audio.setInputLevel(0);
    this.audio.closeInput();
    this.audio.inputLevel = this.monitorLevel;
    this.armed = false;
    this.monitoring = false;
    this.mediaDevices?.removeEventListener?.('devicechange', this._deviceChange);
    this.listener = null;
  }
}
