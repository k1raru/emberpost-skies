// Sound made from oscillators: engine thrum tied to throttle, wind with speed,
// a chime for a ring, a thud for a heavy arrival. Starts on first user gesture.

export function makeAudio() {
  let ctx = null, engine, engineGain, windGain, master;
  function start() {
    if (ctx) { ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return; }
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(low).connect(engineGain).connect(master);
    engine.start();
    const noise = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buf;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(band).connect(windGain).connect(master);
    noise.start();
  }
  function tone(freq, dur, type = "sine", vol = 0.22, slide = 0) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(master);
    o.start();
    o.stop(ctx.currentTime + dur);
  }
  return {
    start,
    update(throttle, speed, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(52 + throttle * 74, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.1 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.16, speed / 700) : 0, t, 0.15);
    },
    ring() { tone(880, 0.35); setTimeout(() => tone(1318, 0.45), 90); },
    warn() { tone(220, 0.18, "square", 0.08); },
    thud() { tone(90, 0.4, "sine", 0.4, -50); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, "triangle", 0.24), i * 140)); },
  };
}
