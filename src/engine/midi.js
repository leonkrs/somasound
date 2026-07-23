// Web MIDI — the field played by hand. Any connected keyboard becomes
// an exciter: notes are real voices in the field (they sound, they
// glow, every lens sees them). The instrument must be ENGAGED first;
// a MIDI message is not a browser gesture.

export async function initMidi(audio, {
  onNote, onNoteOn, onNoteOff, onState, onEngage,
} = {}) {
  if (!navigator.requestMIDIAccess) return { supported: false };
  try {
    const access = await navigator.requestMIDIAccess();
    const handler = e => {
      const [status, d1, d2] = e.data;
      const cmd = status & 0xf0;
      if (cmd === 0x90 && d2 > 0) {
        // a played note is the gesture: bring the field up rather than refuse it
        if (!audio.engaged && onEngage) onEngage();
        if (!audio.nodes) return;
        if (onNoteOn) onNoteOn(d1, d2 / 127, status & 0x0f);
        else audio.midiNoteOn(d1, d2 / 127);
        if (onNote) onNote(d1, d2 / 127);
      } else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
        if (onNoteOff) onNoteOff(d1, status & 0x0f);
        else audio.midiNoteOff(d1);
      }
    };
    const attach = () => {
      for (const input of access.inputs.values()) input.onmidimessage = handler;
      if (onState) onState(access.inputs.size);
    };
    attach();
    access.onstatechange = attach;
    return { supported: true, access };
  } catch {
    return { supported: false };
  }
}
