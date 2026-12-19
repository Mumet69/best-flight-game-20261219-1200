// Flight model for the KS-7 Aurora Skimmer.
// Throttle, pitch and bank trade against each other; stall, fuel and hull bite.

import { AIRCRAFT } from "./config.js";
import { terrainHeightM, isOverRunway } from "./world.js";

export const FT_PER_M = 3.28084;
export const M_PER_FT = 0.3048;
export const MS_PER_KNOT = 0.514444;

export function createAircraft(start) {
  return {
    x: start.x,
    z: start.z,
    altitudeFt: start.altitudeFt,
    headingDeg: start.headingDeg,
    speedKnots: start.speedKnots,
    throttle: 0.62,
    pitchDeg: 0,
    rollDeg: 0,
    verticalFpm: 0,
    fuel: 100,
    hull: 100,
    gearDown: false,
    flaps: 0,
    boosting: false,
    stalled: false,
    grounded: false,
    propPhase: 0,
  };
}

export function headingVector(headingDeg) {
  const rad = (headingDeg * Math.PI) / 180;
  return { x: Math.sin(rad), z: Math.cos(rad) };
}

export function angleDeltaDeg(fromDeg, toDeg) {
  let delta = (toDeg - fromDeg) % 360;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta;
}

export function bearingToDeg(fromX, fromZ, toX, toZ) {
  return ((Math.atan2(toX - fromX, toZ - fromZ) * 180) / Math.PI + 360) % 360;
}

export function distanceM(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function stepAircraft(plane, controls, wind, dt, events) {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  if (controls.throttleUp) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
  if (controls.throttleDown) plane.throttle = clamp(plane.throttle - dt * 0.7, 0, 1);
  plane.boosting = Boolean(controls.boost && plane.fuel > 0);

  const targetRoll = clamp(controls.bank * 52 + controls.mouseBank * 30, -64, 64);
  plane.rollDeg += (targetRoll - plane.rollDeg) * Math.min(1, dt * 3.4);
  const targetPitch = clamp(controls.pitch * 17 + controls.mousePitch * 9, -24, 22);
  plane.pitchDeg += (targetPitch - plane.pitchDeg) * Math.min(1, dt * 2.8);

  const turnRate = Math.tan((plane.rollDeg * Math.PI) / 180) * 13.5;
  plane.headingDeg = (plane.headingDeg + turnRate * dt + 360) % 360;

  const flapDrag = plane.flaps * 7;
  const gearDrag = plane.gearDown ? 6 : 0;
  const boostThrust = plane.boosting ? 34 : 0;
  const targetSpeed =
    34 + plane.throttle * 128 + boostThrust - plane.pitchDeg * 1.55 - flapDrag - gearDrag;
  plane.speedKnots += (targetSpeed - plane.speedKnots) * Math.min(1, dt * 0.55);
  plane.speedKnots = clamp(plane.speedKnots, 0, AIRCRAFT.neverExceedKnots + 18);

  const stallSpeed = AIRCRAFT.stallKnots - plane.flaps * 7;
  plane.stalled = plane.speedKnots < stallSpeed && plane.altitudeFt > 120;
  if (plane.stalled) {
    plane.pitchDeg = Math.max(-26, plane.pitchDeg - dt * 16);
    events.push({ type: "stall" });
  }

  const climbFpm =
    (plane.pitchDeg * plane.speedKnots * 1.85) +
    (plane.throttle - 0.42) * 620 -
    (plane.stalled ? 1500 : 0) -
    plane.flaps * 90;
  plane.verticalFpm += (climbFpm - plane.verticalFpm) * Math.min(1, dt * 1.6);
  plane.altitudeFt += (plane.verticalFpm / 60) * dt;

  const groundFt = Math.max(0, terrainHeightM(plane.x, plane.z)) * FT_PER_M;
  const dir = headingVector(plane.headingDeg);
  const groundSpeedMs = plane.speedKnots * MS_PER_KNOT;
  const gust = Math.sin(performance.now() / 1400) * wind.gustKnots;
  plane.x += (dir.x * groundSpeedMs + wind.xMs + gust * 0.22) * dt;
  plane.z += (dir.z * groundSpeedMs + wind.zMs) * dt;

  if (plane.fuel > 0) {
    const burn = AIRCRAFT.fuelBurnPerSecond * (0.35 + plane.throttle) *
      (plane.boosting ? AIRCRAFT.boostBurnMultiplier : 1);
    plane.fuel = Math.max(0, plane.fuel - burn * dt);
    if (plane.fuel === 0) events.push({ type: "fuel-empty" });
  } else {
    plane.throttle = Math.max(0, plane.throttle - dt * 0.4);
  }

  plane.propPhase = (plane.propPhase + dt * (6 + plane.throttle * 46)) % (Math.PI * 2);

  if (plane.altitudeFt <= groundFt + 4) {
    plane.altitudeFt = groundFt + 4;
    const onRunway = isOverRunway(plane.x, plane.z);
    const gentle = plane.verticalFpm > -620 && Math.abs(plane.rollDeg) < 16;
    if (onRunway && plane.gearDown && gentle && plane.speedKnots < 118) {
      plane.grounded = true;
      plane.speedKnots = Math.max(0, plane.speedKnots - dt * 26);
      plane.verticalFpm = 0;
      events.push({ type: "touchdown", smooth: plane.verticalFpm > -260 });
    } else if (plane.speedKnots > 34 || !gentle) {
      const damage = onRunway ? 34 : 58;
      plane.hull = Math.max(0, plane.hull - damage);
      events.push({ type: "crash", onRunway, damage });
      plane.speedKnots *= 0.35;
      plane.altitudeFt = groundFt + 90;
      plane.verticalFpm = 420;
    } else {
      plane.grounded = true;
      plane.speedKnots = Math.max(0, plane.speedKnots - dt * 18);
    }
  } else {
    plane.grounded = false;
  }
  plane.altitudeFt = Math.min(plane.altitudeFt, 6400);
  return plane;
}

export function windForRoute(route, elapsedSeconds) {
  const base = route.windKnots;
  const swing = Math.sin(elapsedSeconds / 9) * 0.35 + Math.sin(elapsedSeconds / 3.7) * 0.2;
  const crossKnots = base * (0.72 + swing);
  return {
    xMs: crossKnots * MS_PER_KNOT,
    zMs: -base * 0.18 * MS_PER_KNOT,
    gustKnots: route.id === "storm-rescue" ? 9 + Math.abs(swing) * 12 : 2.5,
    crossKnots,
  };
}
