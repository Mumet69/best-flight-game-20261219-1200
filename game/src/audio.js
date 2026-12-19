// Procedural cockpit audio: engine hum, wind rush and mission chimes.
// No audio files — everything is synthesised after the first user gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();

    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 72;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(ctx.destination);
    windSource.start();
  }

  function updateFlightSound(throttle, speedKnots, flying) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(58 + throttle * 96, t, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.018 + throttle * 0.035 : 0, t, 0.1);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.05, speedKnots / 4200) : 0, t, 0.12);
  }

  function chime(kind) {
    if (!ctx || muted) return;
    const notes = {
      ring: [880, 1318],
      cargo: [660, 990],
      beacon: [784, 1175],
      landing: [523, 784, 1047],
      warning: [220, 196],
      crash: [110, 82],
    }[kind] ?? [880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.11;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  }

  function toggleMute() {
    muted = !muted;
    if (ctx && muted) {
      engineGain.gain.value = 0;
      windGain.gain.value = 0;
    }
    return muted;
  }

  return { ensureStarted, updateFlightSound, chime, toggleMute, isMuted: () => muted };
}
