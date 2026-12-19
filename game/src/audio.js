// audio.js — every sound is synthesised with WebAudio: a puttering radial
// engine, wind over the canopy, ring chimes, parcel pops, stall warnings and
// a little harbour-band fanfare. No audio files, no network, and the whole
// graph only starts after the pilot's first key press or click.

import { clamp } from "./util.js";

export function createAudioEngine() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    engineFilter: null,
    windGain: null,
    windFilter: null,
    muted: false,
    started: false,
    lastWarningAt: 0,
  };
}

function makeNoiseBuffer(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    // Slightly brown noise: softer than white, closer to slipstream.
    const white = Math.random() * 2 - 1;
    last = (last + 0.035 * white) / 1.035;
    data[i] = last * 3.1;
  }
  return buffer;
}

export function startAudio(engine) {
  if (engine.started) {
    if (engine.ctx && engine.ctx.state === "suspended") engine.ctx.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  const ctx = new Ctor();
  engine.ctx = ctx;
  engine.master = ctx.createGain();
  engine.master.gain.value = engine.muted ? 0 : 0.85;
  engine.master.connect(ctx.destination);

  // Radial engine: two detuned saws through a low-pass, pitch follows RPM.
  engine.engineFilter = ctx.createBiquadFilter();
  engine.engineFilter.type = "lowpass";
  engine.engineFilter.frequency.value = 420;
  engine.engineGain = ctx.createGain();
  engine.engineGain.gain.value = 0;
  engine.engineFilter.connect(engine.engineGain);
  engine.engineGain.connect(engine.master);
  engine.engineOsc = ctx.createOscillator();
  engine.engineOsc.type = "sawtooth";
  engine.engineOsc.frequency.value = 58;
  engine.engineOsc2 = ctx.createOscillator();
  engine.engineOsc2.type = "square";
  engine.engineOsc2.frequency.value = 29;
  const osc2Gain = ctx.createGain();
  osc2Gain.gain.value = 0.55;
  engine.engineOsc.connect(engine.engineFilter);
  engine.engineOsc2.connect(osc2Gain);
  osc2Gain.connect(engine.engineFilter);
  engine.engineOsc.start();
  engine.engineOsc2.start();

  // Wind: looping noise whose brightness and volume track airspeed.
  const windSource = ctx.createBufferSource();
  windSource.buffer = makeNoiseBuffer(ctx, 3);
  windSource.loop = true;
  engine.windFilter = ctx.createBiquadFilter();
  engine.windFilter.type = "bandpass";
  engine.windFilter.frequency.value = 640;
  engine.windFilter.Q.value = 0.55;
  engine.windGain = ctx.createGain();
  engine.windGain.gain.value = 0;
  windSource.connect(engine.windFilter);
  engine.windFilter.connect(engine.windGain);
  engine.windGain.connect(engine.master);
  windSource.start();

  engine.started = true;
}

export function setMuted(engine, muted) {
  engine.muted = muted;
  if (engine.master && engine.ctx) {
    engine.master.gain.setTargetAtTime(muted ? 0 : 0.85, engine.ctx.currentTime, 0.05);
  }
}

// Called every frame while flying; cheap setTargetAtTime smoothing only.
export function updateEngineSound(engine, throttle, speedKnots, boost, flying) {
  if (!engine.started || !engine.ctx) return;
  const now = engine.ctx.currentTime;
  const rpm = flying ? 0.32 + throttle * 0.85 + (boost ? 0.22 : 0) : 0;
  const baseHz = 46 + rpm * 74;
  engine.engineOsc.frequency.setTargetAtTime(baseHz, now, 0.09);
  engine.engineOsc2.frequency.setTargetAtTime(baseHz * 0.5, now, 0.09);
  engine.engineFilter.frequency.setTargetAtTime(300 + rpm * 950, now, 0.12);
  engine.engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, now, 0.14);
  const wind = flying ? clamp((speedKnots - 45) / 190, 0, 1) : 0;
  engine.windGain.gain.setTargetAtTime(wind * 0.16, now, 0.18);
  engine.windFilter.frequency.setTargetAtTime(420 + wind * 1250, now, 0.18);
}

function tone(engine, { freq, at = 0, dur = 0.22, type = "sine", gain = 0.16, slideTo = null }) {
  if (!engine.started || !engine.ctx) return;
  const ctx = engine.ctx;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  env.gain.setValueAtTime(0, start);
  env.gain.linearRampToValueAtTime(gain, start + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0008, start + dur);
  osc.connect(env);
  env.connect(engine.master);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

export function playRingChime(engine, combo) {
  // A rising pentatonic arpeggio that climbs with the combo multiplier.
  const base = 523.25 * Math.pow(2, Math.min(combo, 8) / 12);
  [1, 1.25, 1.5, 2].forEach((ratio, i) => {
    tone(engine, { freq: base * ratio, at: i * 0.07, dur: 0.34, type: "triangle", gain: 0.17 });
  });
}

export function playParcelPop(engine) {
  tone(engine, { freq: 660, dur: 0.16, type: "sine", gain: 0.18, slideTo: 1180 });
  tone(engine, { freq: 1320, at: 0.06, dur: 0.2, type: "triangle", gain: 0.1 });
}

export function playNearMissWhoosh(engine) {
  if (!engine.started || !engine.ctx) return;
  const ctx = engine.ctx;
  const source = ctx.createBufferSource();
  source.buffer = makeNoiseBuffer(ctx, 0.5);
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(380, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(1900, ctx.currentTime + 0.28);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, ctx.currentTime);
  env.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.12);
  env.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 0.45);
  source.connect(filter);
  filter.connect(env);
  env.connect(engine.master);
  source.start();
}

export function playWarningBeep(engine, nowSeconds) {
  if (nowSeconds - engine.lastWarningAt < 0.85) return;
  engine.lastWarningAt = nowSeconds;
  tone(engine, { freq: 880, dur: 0.13, type: "square", gain: 0.055 });
  tone(engine, { freq: 880, at: 0.18, dur: 0.13, type: "square", gain: 0.055 });
}

export function playThunderRumble(engine) {
  if (!engine.started || !engine.ctx) return;
  const ctx = engine.ctx;
  const source = ctx.createBufferSource();
  source.buffer = makeNoiseBuffer(ctx, 1.6);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 130;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, ctx.currentTime);
  env.gain.linearRampToValueAtTime(0.34, ctx.currentTime + 0.16);
  env.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 1.5);
  source.connect(filter);
  filter.connect(env);
  env.connect(engine.master);
  source.start();
}

export function playTouchdownThump(engine, hard) {
  tone(engine, { freq: hard ? 92 : 128, dur: 0.32, type: "sine", gain: hard ? 0.3 : 0.18, slideTo: 44 });
}

export function playCrashClatter(engine) {
  tone(engine, { freq: 180, dur: 0.5, type: "sawtooth", gain: 0.2, slideTo: 38 });
  playThunderRumble(engine);
}

export function playVictoryFanfare(engine) {
  const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    tone(engine, { freq, at: i * 0.16, dur: 0.42, type: "triangle", gain: 0.18 });
    tone(engine, { freq: freq / 2, at: i * 0.16, dur: 0.42, type: "sine", gain: 0.1 });
  });
}

export function playUiClick(engine) {
  tone(engine, { freq: 740, dur: 0.07, type: "triangle", gain: 0.09 });
}
