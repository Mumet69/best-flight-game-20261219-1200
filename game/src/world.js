// world.js — the Sundara archipelago: islands, volcano, lighthouse, runway,
// storm cells, drifting clouds and the courier routes threaded through them.
// Everything is generated from fixed seeds, so the map is the same for every
// pilot and the minimap always matches the terrain outside the window.
//
// World axes: x grows east, y grows north, z is altitude in metres.
// Heading 0 faces north and turns clockwise, like a real compass.

import { makeRng, rngRange, TAU, DEG } from "./util.js";

export const WORLD_RADIUS = 9500; // soft edge of the charted sea, metres

// Hand-placed hero islands give the map recognisable landmarks; seeded
// islets fill the gaps so no heading ever shows empty ocean for long.
const HERO_ISLANDS = [
  { name: "Sundara Main", x: 0, y: -2600, rx: 2100, ry: 1500, peak: 210, kind: "terraces", seed: 11 },
  { name: "Kawah Api", x: -3300, y: 900, rx: 1500, ry: 1350, peak: 640, kind: "volcano", seed: 23 },
  { name: "Terang Light", x: 3100, y: 1500, rx: 950, ry: 800, peak: 120, kind: "lighthouse", seed: 37 },
  { name: "Padi Steps", x: 1500, y: 3600, rx: 1750, ry: 1200, peak: 260, kind: "terraces", seed: 41 },
  { name: "Nelayan Bay", x: -1900, y: 4300, rx: 1400, ry: 1050, peak: 150, kind: "village", seed: 53 },
  { name: "Karst Teeth", x: 4300, y: -1400, rx: 1200, ry: 1600, peak: 330, kind: "karst", seed: 67 },
  { name: "Palm Atoll", x: -4600, y: -2400, rx: 1500, ry: 900, peak: 60, kind: "atoll", seed: 71 },
  { name: "Dua Saudara", x: 600, y: 6400, rx: 1900, ry: 1100, peak: 300, kind: "village", seed: 83 },
];

function scatterIslets(rng, count) {
  const islets = [];
  let guard = 0;
  while (islets.length < count && guard < count * 40) {
    guard += 1;
    const angle = rng() * TAU;
    const dist = rngRange(rng, 1800, WORLD_RADIUS - 900);
    const x = Math.sin(angle) * dist;
    const y = Math.cos(angle) * dist;
    const rx = rngRange(rng, 380, 950);
    const ry = rx * rngRange(rng, 0.6, 1.05);
    const crowded = [...HERO_ISLANDS, ...islets].some(
      (other) => Math.hypot(other.x - x, other.y - y) < other.rx + rx + 650,
    );
    if (crowded) continue;
    const kinds = ["terraces", "village", "karst", "atoll"];
    islets.push({
      name: "",
      x, y, rx, ry,
      peak: rngRange(rng, 55, 300),
      kind: kinds[Math.floor(rng() * kinds.length)],
      seed: 100 + islets.length * 7,
    });
  }
  return islets;
}

// The home runway sits on Sundara Main, pointing north so the courier
// departs over the bay and returns over the terraces.
export const RUNWAY = {
  x: 0,
  y: -2600,
  heading: 0, // radians, north
  length: 1150,
  width: 64,
  elevation: 24,
  name: "Sundara Strip 36",
};

export function runwayEnds() {
  const dx = Math.sin(RUNWAY.heading);
  const dy = Math.cos(RUNWAY.heading);
  const half = RUNWAY.length / 2;
  return {
    threshold: { x: RUNWAY.x - dx * half, y: RUNWAY.y - dy * half },
    far: { x: RUNWAY.x + dx * half, y: RUNWAY.y + dy * half },
    dx, dy,
  };
}

// Terrain height under a point: a smooth island dome plus the volcano cone.
// Used for collision, the terrain warning and ring placement.
export function terrainHeightAt(world, x, y) {
  let height = 0;
  for (const island of world.islands) {
    const nx = (x - island.x) / island.rx;
    const ny = (y - island.y) / island.ry;
    const d2 = nx * nx + ny * ny;
    if (d2 >= 1) continue;
    const dome = Math.pow(1 - d2, 1.35);
    let h = island.peak * dome;
    if (island.kind === "volcano") {
      const crater = Math.max(0, 1 - Math.sqrt(d2) / 0.34);
      h += island.peak * 0.55 * crater;
    }
    if (h > height) height = h;
  }
  // Flatten the strip so the runway never floats or sinks into the dome.
  const ends = runwayEnds();
  const along = (x - RUNWAY.x) * ends.dx + (y - RUNWAY.y) * ends.dy;
  const across = (x - RUNWAY.x) * ends.dy - (y - RUNWAY.y) * ends.dx;
  if (Math.abs(along) < RUNWAY.length * 0.62 && Math.abs(across) < RUNWAY.width * 1.7) {
    height = Math.min(height, RUNWAY.elevation);
  }
  return height;
}

function makeCloudField(rng, count, altitudeLow, altitudeHigh, dark) {
  const clouds = [];
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * TAU;
    const dist = Math.sqrt(rng()) * (WORLD_RADIUS - 400);
    clouds.push({
      x: Math.sin(angle) * dist,
      y: Math.cos(angle) * dist,
      z: rngRange(rng, altitudeLow, altitudeHigh),
      radius: rngRange(rng, 260, 720),
      puffs: 5 + Math.floor(rng() * 5),
      seed: Math.floor(rng() * 100000),
      dark: dark && rng() < 0.55,
      drift: rngRange(rng, 2.5, 6),
    });
  }
  return clouds;
}

function makeStormCells(rng, count) {
  const cells = [];
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * TAU;
    const dist = rngRange(rng, 2400, 7200);
    cells.push({
      x: Math.sin(angle) * dist,
      y: Math.cos(angle) * dist,
      z: rngRange(rng, 620, 980),
      radius: rngRange(rng, 620, 980),
      seed: Math.floor(rng() * 100000),
      flashSeed: rng() * 10,
    });
  }
  return cells;
}

function makeBoats(rng, count) {
  const boats = [];
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * TAU;
    const dist = rngRange(rng, 1200, 8000);
    boats.push({
      x: Math.sin(angle) * dist,
      y: Math.cos(angle) * dist,
      heading: rng() * TAU,
      speed: rngRange(rng, 3, 7),
      sail: rng() < 0.6,
      hue: rng(),
    });
  }
  return boats;
}

function makeBirdFlocks(rng, count) {
  const flocks = [];
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * TAU;
    const dist = rngRange(rng, 900, 6500);
    flocks.push({
      x: Math.sin(angle) * dist,
      y: Math.cos(angle) * dist,
      z: rngRange(rng, 260, 720),
      heading: rng() * TAU,
      count: 5 + Math.floor(rng() * 6),
      seed: rng() * 10,
    });
  }
  return flocks;
}

export function buildWorld() {
  const rng = makeRng(20261219);
  const islands = [...HERO_ISLANDS, ...scatterIslets(rng, 15)];
  return {
    islands,
    clouds: makeCloudField(rng, 90, 780, 1650, false),
    lowClouds: makeCloudField(rng, 26, 430, 760, true),
    storms: makeStormCells(rng, 5),
    boats: makeBoats(rng, 26),
    flocks: makeBirdFlocks(rng, 9),
  };
}

// ------------------------------------------------------------------ routes
// A route is a chain of glowing courier rings ending in a runway landing.
// Ring altitude and radius shrink as the route number grows, and later
// routes thread closer to storm cells and the volcano.
export const ROUTES = [
  {
    id: "dawn",
    name: "Route 1 · Dawn Courier",
    blurb: "Eight wide rings over calm water. Learn the little plane.",
    sky: "golden",
    rings: 8,
    ringRadius: 95,
    timeLimit: 300,
    wind: 2,
    stormDamage: 6,
  },
  {
    id: "storm",
    name: "Route 2 · Storm Post",
    blurb: "Twelve rings, live storm cells and a crosswind on final.",
    sky: "stormlight",
    rings: 12,
    ringRadius: 78,
    timeLimit: 360,
    wind: 6,
    stormDamage: 11,
  },
  {
    id: "night",
    name: "Route 3 · Night Mail",
    blurb: "Fourteen tight rings at dusk. Trust the instruments.",
    sky: "dusk",
    rings: 14,
    ringRadius: 64,
    timeLimit: 420,
    wind: 4,
    stormDamage: 9,
  },
];

// Lay a route as a scenic loop: out past the lighthouse, around the volcano,
// over the terraces and home. Waypoints are authored, then jittered by seed
// so each route still feels hand-flown rather than plotted.
const ROUTE_WAYPOINTS = [
  [0, -900], [1500, 100], [2950, 1250], [2100, 2900], [900, 4300],
  [-900, 5000], [-2300, 3300], [-3150, 1300], [-2600, -600], [-1300, -1700],
  [400, 900], [2400, 4300], [-600, 6400], [-3600, 2600],
];

export function buildRoute(route, world) {
  const rng = makeRng(9000 + route.rings * 131);
  const rings = [];
  for (let i = 0; i < route.rings; i += 1) {
    const wp = ROUTE_WAYPOINTS[i % ROUTE_WAYPOINTS.length];
    const lap = Math.floor(i / ROUTE_WAYPOINTS.length);
    const x = wp[0] + rngRange(rng, -260, 260) + lap * 420;
    const y = wp[1] + rngRange(rng, -260, 260) - lap * 300;
    const ground = terrainHeightAt(world, x, y);
    const z = Math.max(ground + 300, rngRange(rng, 430, 980));
    rings.push({
      x, y, z,
      radius: route.ringRadius * rngRange(rng, 0.92, 1.08),
      index: i,
      taken: false,
      // Parcels hover just off some rings: a risk/reward detour for points.
      parcel: i % 3 === 1
        ? { x: x + rngRange(rng, -320, 320), y: y + rngRange(rng, -320, 320), z: z + rngRange(rng, -90, 130), taken: false }
        : null,
    });
  }
  // Face each ring along the line to the next one so threading it feels natural.
  for (let i = 0; i < rings.length; i += 1) {
    const next = rings[i + 1] || { x: RUNWAY.x, y: RUNWAY.y - 1600 };
    rings[i].heading = Math.atan2(next.x - rings[i].x, next.y - rings[i].y);
  }
  return rings;
}

export function skyPalette(skyName) {
  // One palette per route mood; terrain and HUD read the same colours so the
  // whole frame agrees about what time of day it is.
  if (skyName === "dusk") {
    return {
      name: "dusk",
      zenith: "#1d2450", mid: "#4b3a6e", horizon: "#e2703a", glow: "#ffb36b",
      seaFar: "#2c3a63", seaNear: "#16213f", glitter: "#ffc98a",
      landFar: "#3d4a63", land: "#2e5d46", landDark: "#1e4030", sand: "#c9a06b",
      cloud: "#8d7fa8", cloudShade: "#57496e", sunAzimuth: 268 * DEG, sunHeight: 0.06,
      ambient: 0.62,
    };
  }
  if (skyName === "stormlight") {
    return {
      name: "stormlight",
      zenith: "#33415e", mid: "#6d7d94", horizon: "#e8c39a", glow: "#ffe3ae",
      seaFar: "#49617c", seaNear: "#24384f", glitter: "#ffe9bd",
      landFar: "#5d7168", land: "#3d7350", landDark: "#2a5238", sand: "#d9b57e",
      cloud: "#c7ccd4", cloudShade: "#6b7686", sunAzimuth: 238 * DEG, sunHeight: 0.2,
      ambient: 0.85,
    };
  }
  return {
    name: "golden",
    zenith: "#2e5f9e", mid: "#7fb0d8", horizon: "#ffd9a0", glow: "#fff0c0",
    seaFar: "#3f7fae", seaNear: "#1d4e74", glitter: "#ffe9a8",
    landFar: "#7d9b7a", land: "#3f8a4f", landDark: "#27613a", sand: "#f2d492",
    cloud: "#fff6e8", cloudShade: "#d9b8a6", sunAzimuth: 252 * DEG, sunHeight: 0.16,
    ambient: 1,
  };
}
