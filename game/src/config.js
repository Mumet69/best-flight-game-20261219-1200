// Aurora Skimmer — route cards, scoring rules and flight constants.
// One clear job: every number the rest of the game tunes itself by lives here.

export const WORLD = {
  seaLevel: 0,
  ceilingFt: 5200,
  runway: { x: 0, z: 0, headingDeg: 0, lengthM: 900, widthM: 46 },
  lighthouse: { x: -1450, z: 2350 },
  volcano: { x: 2600, z: 5200, heightM: 620, radiusM: 1500 },
};

export const AIRCRAFT = {
  name: "KS-7 Aurora Skimmer",
  cruiseKnots: 118,
  stallKnots: 52,
  neverExceedKnots: 196,
  maxThrottle: 1,
  fuelBurnPerSecond: 0.42,
  boostBurnMultiplier: 2.6,
};

export const ROUTES = [
  {
    id: "ring-run",
    key: "1",
    title: "DAWN RING RUN",
    subtitle: "Thread 8 aurora rings over the Shattered Coast",
    goal: "rings",
    targetCount: 8,
    parSeconds: 150,
    start: { x: 0, z: -900, altitudeFt: 1250, headingDeg: 0, speedKnots: 112 },
    windKnots: 4,
    accent: "#ffd166",
    briefing: "Bank early, keep the throttle honest, and chase the gold ring.",
  },
  {
    id: "cargo-coast",
    key: "2",
    title: "CARGO COAST",
    subtitle: "Drop 5 supply crates onto the island beacons",
    goal: "cargo",
    targetCount: 5,
    parSeconds: 210,
    start: { x: -700, z: -600, altitudeFt: 1550, headingDeg: 24, speedKnots: 104 },
    windKnots: 7,
    accent: "#7bf1a8",
    briefing: "Line up low and slow — press SPACE over a beacon to drop.",
  },
  {
    id: "storm-rescue",
    key: "3",
    title: "STORM RESCUE",
    subtitle: "Reach 4 rescue beacons in gusting crosswinds",
    goal: "beacons",
    targetCount: 4,
    parSeconds: 190,
    start: { x: 900, z: -500, altitudeFt: 1750, headingDeg: -18, speedKnots: 122 },
    windKnots: 19,
    accent: "#8ecbff",
    briefing: "Gusts will shove the Skimmer sideways. Crab into the wind.",
  },
  {
    id: "final-approach",
    key: "4",
    title: "FINAL APPROACH",
    subtitle: "One runway, one crosswind, one clean landing",
    goal: "landing",
    targetCount: 1,
    parSeconds: 120,
    start: { x: 260, z: -3200, altitudeFt: 1450, headingDeg: -6, speedKnots: 96 },
    windKnots: 11,
    accent: "#ff9e7d",
    briefing: "Gear down with G, flaps with F, flare over the threshold lights.",
  },
];

export const SCORE = {
  ring: 1200,
  cargoDirectHit: 1600,
  cargoNearMiss: 650,
  beacon: 1100,
  landingBase: 2400,
  smoothLandingBonus: 900,
  comboStep: 150,
  fuelBonusPerUnit: 6,
  hullBonusPerPoint: 9,
};

export function routeById(id) {
  return ROUTES.find((route) => route.id === id) ?? ROUTES[0];
}

export function gradeForScore(score) {
  if (score >= 11000) return "S";
  if (score >= 8500) return "A";
  if (score >= 6000) return "B";
  if (score >= 3500) return "C";
  return "D";
}

export const CONTROLS_HELP = [
  ["W / S", "throttle up / down"],
  ["A D or ← →", "bank and turn"],
  ["↑ ↓", "pitch"],
  ["Mouse", "gentle steering"],
  ["SHIFT", "boost (burns fuel)"],
  ["SPACE", "drop cargo"],
  ["G / F", "gear / flaps"],
  ["C", "chase / cockpit camera"],
  ["P / R / M", "pause / restart / mute"],
];
