// Tiny synthesised sounds, made with the Web Audio API at run time: no audio files, no
// network, nothing to download. The context is created on the first user gesture, and the
// mute button (or M) silences everything.

export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (!context) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') context.resume();
    return context;
  }

  function blip(frequency, duration, type, volume) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume || 0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  function noise(duration, volume) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = volume || 0.2;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
  }

  return {
    place() { blip(520, 0.07, 'triangle', 0.1); },
    spawn() { blip(330, 0.08, 'sine', 0.1); },
    snap() { noise(0.16, 0.25); blip(140, 0.12, 'sawtooth', 0.08); },
    thud() { blip(90, 0.12, 'sine', 0.14); },
    star() { blip(660, 0.12, 'sine', 0.12); setTimeout(() => blip(990, 0.18, 'sine', 0.12), 90); },
    erase() { blip(220, 0.06, 'square', 0.06); },
    setMuted(value) { muted = value; },
    get muted() { return muted; },
  };
}
