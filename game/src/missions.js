// missions.js — the courier job itself: which ring is live, what threading
// it pays, how combos decay, when a parcel counts, and whether the final
// touchdown on Sundara Strip was a landing or a crash. Pure rules, no
// drawing, so the scoring can be reasoned about on its own.

import { clamp, wrapAngle, distance2d } from "./util.js";
import { RUNWAY, runwayEnds } from "./world.js";

export const SCORE_TABLE = {
  ringBase: 250,
  ringCentreBonus: 250, // scaled by how close to the middle you thread it
  parcel: 400,
  nearMiss: 90, // skimming a storm cell or the volcano without touching
  landingBase: 900,
  smoothLanding: 600,
  hullBonusPerPercent: 12,
  timeBonusPerSecond: 6,
};

export function createMission(route, rings) {
  return {
    route,
    rings,
    nextIndex: 0,
    score: 0,
    combo: 1,
    comboTimer: 0,
    timeLeft: route.timeLimit,
    elapsed: 0,
    parcelsDone: 0,
    parcelsTotal: rings.filter((ring) => ring.parcel).length,
    nearMisses: 0,
    landing: false, // true once every ring is threaded
    finished: false,
    outcome: null, // "landed" | "crashed" | "timeout" | "hull"
    landingQuality: null,
    bestCombo: 1,
  };
}

export function currentObjective(mission) {
  if (mission.landing) return "Bring her home — land on Strip 36";
  const ring = mission.rings[mission.nextIndex];
  if (!ring) return "Bring her home — land on Strip 36";
  return `Thread ring ${ring.index + 1} of ${mission.rings.length}`;
}

export function nextTarget(mission) {
  if (mission.landing || mission.nextIndex >= mission.rings.length) {
    const ends = runwayEnds();
    return {
      x: ends.threshold.x, y: ends.threshold.y, z: RUNWAY.elevation + 60,
      landing: true,
    };
  }
  const ring = mission.rings[mission.nextIndex];
  return { x: ring.x, y: ring.y, z: ring.z, landing: false, ring };
}

// Did the plane pass through the live ring this frame? We test the segment
// from last frame's position to this frame's against the ring plane, so a
// fast pass between frames still counts — and only counts once.
export function checkRingPass(mission, prev, now) {
  if (mission.landing) return null;
  const ring = mission.rings[mission.nextIndex];
  if (!ring) return null;
  const nx = Math.sin(ring.heading);
  const ny = Math.cos(ring.heading);
  const sidePrev = (prev.x - ring.x) * nx + (prev.y - ring.y) * ny;
  const sideNow = (now.x - ring.x) * nx + (now.y - ring.y) * ny;
  if (sidePrev === 0 || Math.sign(sidePrev) === Math.sign(sideNow)) {
    // Also accept a slow drift through the hoop volume.
    const d = Math.hypot(now.x - ring.x, now.y - ring.y, (now.z - ring.z) * 1.15);
    if (d > ring.radius * 0.72) return null;
    return scoreRing(mission, ring, d / ring.radius);
  }
  const t = Math.abs(sidePrev) / (Math.abs(sidePrev) + Math.abs(sideNow));
  const crossX = prev.x + (now.x - prev.x) * t;
  const crossY = prev.y + (now.y - prev.y) * t;
  const crossZ = prev.z + (now.z - prev.z) * t;
  // Distance from the ring centre in the ring's own plane.
  const across = (crossX - ring.x) * ny - (crossY - ring.y) * nx;
  const up = crossZ - ring.z;
  const offset = Math.hypot(across, up);
  if (offset > ring.radius) return null;
  return scoreRing(mission, ring, offset / ring.radius);
}

function scoreRing(mission, ring, offsetFrac) {
  ring.taken = true;
  mission.nextIndex += 1;
  const centreBonus = Math.round(SCORE_TABLE.ringCentreBonus * (1 - offsetFrac));
  const gained = (SCORE_TABLE.ringBase + centreBonus) * mission.combo;
  mission.score += gained;
  const usedCombo = mission.combo;
  mission.combo = Math.min(8, mission.combo + 1);
  mission.bestCombo = Math.max(mission.bestCombo, mission.combo);
  mission.comboTimer = 14;
  if (mission.nextIndex >= mission.rings.length) mission.landing = true;
  return {
    ring,
    gained,
    combo: usedCombo,
    centre: offsetFrac < 0.34,
    allDone: mission.landing,
  };
}

export function checkParcelPickup(mission, plane) {
  for (const ring of mission.rings) {
    const parcel = ring.parcel;
    if (!parcel || parcel.taken) continue;
    const d = Math.hypot(plane.x - parcel.x, plane.y - parcel.y, plane.z - parcel.z);
    if (d < 62) {
      parcel.taken = true;
      mission.parcelsDone += 1;
      const gained = SCORE_TABLE.parcel * mission.combo;
      mission.score += gained;
      mission.comboTimer = Math.max(mission.comboTimer, 8);
      return { parcel, gained };
    }
  }
  return null;
}

export function awardNearMiss(mission) {
  mission.nearMisses += 1;
  mission.score += SCORE_TABLE.nearMiss;
  return SCORE_TABLE.nearMiss;
}

export function tickMissionClock(mission, dt) {
  if (mission.finished) return;
  mission.elapsed += dt;
  mission.timeLeft = Math.max(0, mission.timeLeft - dt);
  if (mission.comboTimer > 0) {
    mission.comboTimer -= dt;
    if (mission.comboTimer <= 0 && mission.combo > 1) mission.combo = 1;
  }
  if (mission.timeLeft <= 0) {
    mission.finished = true;
    mission.outcome = "timeout";
  }
}

// Judge a touchdown: on the strip, aligned, gentle and not too fast is a
// landing; anything else is a story for the harbour bar.
export function judgeTouchdown(plane) {
  const ends = runwayEnds();
  const relX = plane.x - RUNWAY.x;
  const relY = plane.y - RUNWAY.y;
  const along = relX * ends.dx + relY * ends.dy;
  const across = relX * ends.dy - relY * ends.dx;
  const onStrip = Math.abs(along) < RUNWAY.length / 2 && Math.abs(across) < RUNWAY.width / 2 + 14;
  const headingError = Math.abs(wrapAngle(plane.heading - RUNWAY.heading));
  const aligned = headingError < 0.42 || headingError > Math.PI - 0.42;
  const sinkRate = -plane.verticalSpeed; // m/s, positive when descending
  const gentle = sinkRate < 7.5;
  const slowEnough = plane.speedKnots < 128;
  if (!onStrip) return { landed: false, reason: "off-strip", quality: 0 };
  if (!aligned) return { landed: false, reason: "sideways", quality: 0 };
  if (!gentle || !slowEnough) return { landed: false, reason: "too-hard", quality: 0 };
  const centreScore = 1 - Math.abs(across) / (RUNWAY.width / 2);
  const gentleScore = clamp(1 - sinkRate / 7.5, 0, 1);
  const quality = clamp(centreScore * 0.5 + gentleScore * 0.5, 0, 1);
  return { landed: true, reason: "touchdown", quality };
}

export function finishWithLanding(mission, hull) {
  const quality = mission.landingQuality ? mission.landingQuality.quality : 0.5;
  const landingPoints = SCORE_TABLE.landingBase + Math.round(SCORE_TABLE.smoothLanding * quality);
  const hullBonus = Math.round(hull) * SCORE_TABLE.hullBonusPerPercent;
  const timeBonus = Math.round(mission.timeLeft) * SCORE_TABLE.timeBonusPerSecond;
  mission.score += landingPoints + hullBonus + timeBonus;
  mission.finished = true;
  mission.outcome = "landed";
  return { landingPoints, hullBonus, timeBonus, quality };
}

// One to three stars for the results card, plus a courier rank title.
export function missionRating(mission, hull) {
  if (mission.outcome !== "landed") return { stars: 0, title: "Grounded" };
  const ringFrac = mission.rings.filter((r) => r.taken).length / mission.rings.length;
  let stars = 1;
  if (ringFrac >= 1 && hull > 45) stars = 2;
  if (ringFrac >= 1 && hull > 75 && mission.parcelsDone >= Math.ceil(mission.parcelsTotal / 2)) stars = 3;
  const titles = ["Harbour Hopper", "Bay Courier", "Sundara Ace"];
  return { stars, title: titles[stars - 1] };
}

export function distanceToTarget(mission, plane) {
  const target = nextTarget(mission);
  return distance2d(plane.x, plane.y, target.x, target.y);
}
