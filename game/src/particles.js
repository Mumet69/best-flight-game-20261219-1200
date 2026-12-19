// particles.js — contrails, ring sparkle, spray, smoke and celebration
// bursts. Particles live in world space and are projected with the same
// camera as the terrain, so a contrail really hangs behind the wingtips.

import { clamp } from "./util.js";

const MAX_PARTICLES = 900;

export function createParticleSystem() {
  return { list: [] };
}

function push(system, particle) {
  if (system.list.length >= MAX_PARTICLES) system.list.shift();
  system.list.push(particle);
}

export function spawnContrailPuff(system, x, y, z, vx, vy, vz) {
  push(system, {
    kind: "contrail", x, y, z, vx, vy, vz,
    life: 0, ttl: 2.6, size: 3.2, grow: 7,
  });
}

export function spawnExhaustPuff(system, x, y, z, vx, vy, vz, dark) {
  push(system, {
    kind: dark ? "smoke" : "exhaust", x, y, z, vx, vy, vz,
    life: 0, ttl: dark ? 1.8 : 0.9, size: 2.4, grow: dark ? 9 : 5,
  });
}

export function spawnRingSparkle(system, ring, rng) {
  for (let i = 0; i < 46; i += 1) {
    const a = rng() * Math.PI * 2;
    const speed = 14 + rng() * 42;
    push(system, {
      kind: "sparkle",
      x: ring.x + Math.cos(a) * ring.radius * 0.8,
      y: ring.y + Math.sin(a) * ring.radius * 0.8,
      z: ring.z + (rng() - 0.5) * ring.radius,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vz: (rng() - 0.3) * 26,
      life: 0, ttl: 0.9 + rng() * 0.8, size: 2.6, grow: -1.2,
    });
  }
}

export function spawnParcelBurst(system, parcel, rng) {
  for (let i = 0; i < 30; i += 1) {
    const a = rng() * Math.PI * 2;
    const speed = 10 + rng() * 34;
    push(system, {
      kind: "parcel",
      x: parcel.x, y: parcel.y, z: parcel.z,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vz: rng() * 30,
      life: 0, ttl: 1 + rng() * 0.7, size: 3.4, grow: -1.6,
    });
  }
}

export function spawnSeaSpray(system, x, y, z, rng) {
  for (let i = 0; i < 8; i += 1) {
    push(system, {
      kind: "spray", x, y, z,
      vx: (rng() - 0.5) * 22, vy: (rng() - 0.5) * 22, vz: 8 + rng() * 20,
      life: 0, ttl: 0.7 + rng() * 0.5, size: 2.2, grow: 4,
    });
  }
}

export function spawnTouchdownDust(system, x, y, z, rng) {
  for (let i = 0; i < 26; i += 1) {
    push(system, {
      kind: "dust", x, y, z,
      vx: (rng() - 0.5) * 30, vy: (rng() - 0.5) * 30, vz: 4 + rng() * 12,
      life: 0, ttl: 1.1 + rng() * 0.8, size: 3.6, grow: 8,
    });
  }
}

export function spawnCelebration(system, x, y, z, rng) {
  const kinds = ["sparkle", "parcel", "confetti"];
  for (let i = 0; i < 130; i += 1) {
    const a = rng() * Math.PI * 2;
    const speed = 16 + rng() * 66;
    push(system, {
      kind: kinds[i % kinds.length],
      x, y, z: z + rng() * 30,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vz: 22 + rng() * 48,
      life: 0, ttl: 1.6 + rng() * 1.4, size: 3.2, grow: -0.8,
    });
  }
}

export function updateParticles(system, dt, windX, windY) {
  const list = system.list;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.life += dt;
    if (p.life >= p.ttl) {
      list.splice(i, 1);
      continue;
    }
    const drag = p.kind === "sparkle" || p.kind === "confetti" ? 0.55 : 0.12;
    p.vx += (windX - p.vx) * drag * dt;
    p.vy += (windY - p.vy) * drag * dt;
    if (p.kind === "confetti" || p.kind === "parcel") p.vz -= 17 * dt;
    if (p.kind === "contrail" || p.kind === "smoke") p.vz += 2.4 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.size = Math.max(0.6, p.size + p.grow * dt);
  }
}

const PARTICLE_COLOURS = {
  contrail: "255,250,240",
  exhaust: "225,220,210",
  smoke: "70,66,72",
  sparkle: "255,205,92",
  parcel: "255,138,92",
  confetti: "120,220,255",
  spray: "220,242,255",
  dust: "222,198,160",
};

// `project(x, y, z)` returns {sx, sy, scale, forward} or null behind camera.
export function drawParticles(ctx, system, project) {
  for (const p of system.list) {
    const view = project(p.x, p.y, p.z);
    if (!view) continue;
    const fade = 1 - p.life / p.ttl;
    const radius = clamp(p.size * view.scale, 0.7, 90);
    const colour = PARTICLE_COLOURS[p.kind] || PARTICLE_COLOURS.sparkle;
    const alpha = (p.kind === "contrail" ? 0.34 : p.kind === "smoke" ? 0.4 : 0.85) * fade;
    if (p.kind === "sparkle" || p.kind === "confetti") {
      ctx.fillStyle = `rgba(${colour},${alpha})`;
      ctx.save();
      ctx.translate(view.sx, view.sy);
      ctx.rotate(p.life * 5 + p.x * 0.01);
      ctx.fillRect(-radius, -radius * 0.32, radius * 2, radius * 0.64);
      ctx.restore();
    } else {
      const grad = ctx.createRadialGradient(view.sx, view.sy, 0, view.sx, view.sy, radius);
      grad.addColorStop(0, `rgba(${colour},${alpha})`);
      grad.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(view.sx, view.sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
