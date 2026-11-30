// Every sound is synthesised with the Web Audio API — no audio files, no
// network. A short noise buffer is shared by the chops, the fire crackle and
// the wind; the rest are small oscillator phrases. Audio starts only after
// the first user gesture, so a staged screenshot never needs it.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let crackle = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      const len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      return false;
    }
    return true;
  }

  function noise(dur, filterFreq, gainValue, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  function tone(freq, dur, type, gainValue, slideTo = null, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    chop() { noise(0.09, 900, 0.5); tone(180, 0.07, 'triangle', 0.25, 90); },
    pickup() { tone(660, 0.09, 'sine', 0.3, 990); },
    craft() { tone(440, 0.1, 'square', 0.14); tone(587, 0.12, 'square', 0.14, null, 0.09); },
    eat() { tone(300, 0.12, 'sine', 0.3, 420); noise(0.08, 500, 0.2, 0.05); },
    bite() { tone(140, 0.22, 'sawtooth', 0.5, 55); noise(0.15, 300, 0.4); },
    spear() { noise(0.12, 2400, 0.35); },
    wolfDown() { tone(220, 0.3, 'sawtooth', 0.3, 60); },
    growl() { tone(70, 0.9, 'sawtooth', 0.22, 48); tone(93, 0.9, 'sawtooth', 0.12, 62, 0.1); },
    dawn() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'sine', 0.22, null, i * 0.13)); },
    win() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.7, 'triangle', 0.2, null, i * 0.16)); },
    lose() { [330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.22, null, i * 0.2)); },
    /** Start the fire crackle loop; call with a gain each frame to follow the nearest fire. */
    setCrackle(level) {
      if (!ensure() || muted) {
        if (crackle) { try { crackle.stop(); } catch { /* already stopped */ } crackle = null; }
        return;
      }
      if (level <= 0.01) {
        if (crackle) { try { crackle.stop(); } catch { /* already stopped */ } crackle = null; }
        return;
      }
      if (!crackle) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1400;
        filter.Q.value = 0.5;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(filter).connect(gain).connect(master);
        src.start();
        crackle = { src, gain };
      }
      crackle.gain.gain.setTargetAtTime(level * 0.16, ctx.currentTime, 0.2);
    },
  };
}
