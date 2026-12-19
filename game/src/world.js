// The Shattered Coast: deterministic islands, a volcano, a runway and targets.
// Terrain height is a pure function, so collision and rendering always agree.

import { WORLD, routeById } from "./config.js";

const ISLANDS = [
  { x: 0, z: 900, radius: 1500, height: 150, seed: 3 },
  { x: -2100, z: 2600, radius: 1150, height: 230, seed: 7 },
  { x: 1900, z: 3000, radius: 1250, height: 190, seed: 11 },
  { x: -900, z: 5200, radius: 1400, height: 300, seed: 17 },
  { x: 2600, z: 5200, radius: 1500, height: 620, seed: 23 },
  { x: 400, z: 7600, radius: 1700, height: 260, seed: 29 },
  { x: -3200, z: 700, radius: 900, height: 120, seed: 31 },
  { x: 3400, z: 900, radius: 950, height: 135, seed: 37 },
  { x: -2600, z: 7600, radius: 1200, height: 210, seed: 41 },
  { x: 3000, z: 8200, radius: 1300, height: 240, seed: 43 },
];

function smoothNoise(x, z, seed) {
  const a = Math.sin(x * 0.0016 + seed * 1.7) * Math.cos(z * 0.0013 - seed);
  const b = Math.sin((x + z) * 0.00055 + seed * 0.6);
  const c = Math.sin(x * 0.006 + seed) * Math.cos(z * 0.005 - seed * 2.1);
  return a * 0.55 + b * 0.3 + c * 0.15;
}

export function terrainHeightM(x, z) {
  let height = -26;
  for (const island of ISLANDS) {
    const dx = x - island.x;
    const dz = z - island.z;
    const dist = Math.hypot(dx, dz);
    if (dist > island.radius * 1.25) continue;
    const falloff = Math.max(0, 1 - dist / island.radius);
    const ridge = 0.72 + 0.28 * smoothNoise(x, z, island.seed);
    height = Math.max(height, -18 + island.height * Math.pow(falloff, 1.55) * ridge);
  }
  // Flatten the home field so the runway sits on honest ground.
  const fieldDist = Math.hypot(x * 1.5, z - 250);
  if (fieldDist < 850) {
    const blend = Math.min(1, Math.max(0, (fieldDist - 330) / 520));
    height = height * blend + 6 * (1 - blend);
  }
  return height;
}

export function isOverRunway(x, z) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) <= r.widthM / 2 && Math.abs(z - r.z) <= r.lengthM / 2;
}

export function surfaceNameAt(x, z) {
  if (isOverRunway(x, z)) return "runway";
  const h = terrainHeightM(x, z);
  if (h <= 2) return "sea";
  if (h < 16) return "beach";
  return "land";
}

function ringCourse() {
  return [
    { x: 0, z: 350, altitudeFt: 1250 },
    { x: -520, z: 1500, altitudeFt: 1420 },
    { x: -1250, z: 2650, altitudeFt: 1650 },
    { x: -350, z: 3850, altitudeFt: 1500 },
    { x: 850, z: 4700, altitudeFt: 1780 },
    { x: 1750, z: 5850, altitudeFt: 2050 },
    { x: 900, z: 7050, altitudeFt: 1850 },
    { x: -150, z: 8250, altitudeFt: 1600 },
  ].map((p, i) => ({ ...p, id: i, kind: "ring", radiusM: 95, done: false }));
}

function cargoCourse() {
  return [
    { x: -350, z: 1200, altitudeFt: 0 },
    { x: -1500, z: 2600, altitudeFt: 0 },
    { x: 600, z: 3400, altitudeFt: 0 },
    { x: 1850, z: 3050, altitudeFt: 0 },
    { x: -700, z: 5400, altitudeFt: 0 },
  ].map((p, i) => ({ ...p, id: i, kind: "cargo", radiusM: 170, done: false }));
}

function beaconCourse() {
  return [
    { x: 350, z: 900, altitudeFt: 1500 },
    { x: 1500, z: 2400, altitudeFt: 1900 },
    { x: 2350, z: 4300, altitudeFt: 2300 },
    { x: 800, z: 6400, altitudeFt: 2000 },
  ].map((p, i) => ({ ...p, id: i, kind: "beacon", radiusM: 260, done: false }));
}

export function buildTargets(routeId) {
  const route = routeById(routeId);
  if (route.goal === "rings") return ringCourse();
  if (route.goal === "cargo") return cargoCourse();
  if (route.goal === "beacons") return beaconCourse();
  return [{ id: 0, kind: "runway", x: 0, z: 0, altitudeFt: 0, radiusM: 500, done: false }];
}

export function cloudField(count = 46) {
  const clouds = [];
  let seed = 1234567;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < count; i++) {
    clouds.push({
      x: -5200 + next() * 10400,
      z: -1600 + next() * 11200,
      altitudeFt: 2300 + next() * 1700,
      widthM: 420 + next() * 760,
      puff: 0.55 + next() * 0.7,
    });
  }
  return clouds;
}

export function villageLights() {
  const lights = [];
  const towns = [
    { x: -420, z: 1050 }, { x: 520, z: 1500 }, { x: -1750, z: 2500 },
    { x: 1650, z: 2850 }, { x: -600, z: 5050 }, { x: 700, z: 7350 },
  ];
  let seed = 987654;
  const next = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  for (const town of towns) {
    for (let i = 0; i < 26; i++) {
      const x = town.x + (next() - 0.5) * 620;
      const z = town.z + (next() - 0.5) * 620;
      const h = terrainHeightM(x, z);
      if (h > 8) lights.push({ x, z, heightM: h + 7, warm: next() });
    }
  }
  return lights;
}

export const LANDMARKS = [
  { name: "Kestrel Light", x: WORLD.lighthouse.x, z: WORLD.lighthouse.z, kind: "lighthouse" },
  { name: "Mount Vesper", x: WORLD.volcano.x, z: WORLD.volcano.z, kind: "volcano" },
  { name: "Home Field", x: 0, z: 0, kind: "runway" },
];
