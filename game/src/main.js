// Aurora Skimmer — game loop, mission logic and screen flow.
// Routes: ring run, cargo drops, storm rescue and a crosswind landing.

import { ROUTES, SCORE, routeById } from "./config.js";
import { buildTargets, cloudField, villageLights, terrainHeightM } from "./world.js";
import {
  createAircraft, stepAircraft, windForRoute, distanceM, FT_PER_M,
} from "./aircraft.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { drawScene, drawAircraftChase, drawCockpitFrame, drawParticles } from "./render.js";
import { drawHud, drawMenu, drawDebrief, drawPause } from "./hud.js";

const canvas = document.getElementById("sky-canvas");
const ctx = canvas.getContext("2d");
const audio = createAudio();
const clouds = cloudField();
const lights = villageLights();

const state = {
  phase: "menu",
  selectedRoute: 0,
  route: ROUTES[0],
  plane: createAircraft(ROUTES[0].start),
  targets: buildTargets(ROUTES[0].id),
  activeIndex: 0,
  score: 0,
  combo: 1,
  bestCombo: 1,
  comboTimer: 0,
  elapsed: 0,
  cameraMode: "chase",
  particles: [],
  crates: [],
  cargoLeft: 0,
  toast: null,
  routeCards: [],
  clouds,
  lights,
  landedBonusPaid: false,
  shotMode: false,
};

function viewSize() {
  return { width: canvas.width, height: canvas.height };
}

function resizeCanvas() {
  const ratio = Math.min(1.6, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * ratio);
  canvas.height = Math.round(window.innerHeight * ratio);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function showToast(text, seconds = 2.6) {
  state.toast = { text, until: state.elapsed + seconds };
}

function startRoute(index) {
  state.selectedRoute = index;
  state.route = ROUTES[index];
  state.plane = createAircraft(state.route.start);
  state.targets = buildTargets(state.route.id);
  state.activeIndex = 0;
  state.score = 0;
  state.combo = 1;
  state.bestCombo = 1;
  state.comboTimer = 0;
  state.elapsed = 0;
  state.particles = [];
  state.crates = [];
  state.cargoLeft = state.route.goal === "cargo" ? state.route.targetCount + 2 : 0;
  state.landedBonusPaid = false;
  state.phase = "flying";
  showToast(`${state.route.title} — ${state.route.briefing}`, 3.6);
  audio.ensureStarted();
}

function award(points, reason) {
  const gained = points + (state.combo - 1) * SCORE.comboStep;
  state.score += gained;
  state.combo = Math.min(6, state.combo + 1);
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  state.comboTimer = 14;
  showToast(`${reason}  +${gained.toLocaleString("en-US")}`);
  return gained;
}

function burstAtScreen(x, y, colour, count = 26) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const speed = 55 + (i % 5) * 24;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 26,
      radius: 2.5 + (i % 4),
      colour,
      life: 0.9,
      maxLife: 0.9,
    });
  }
}

function completeObjective(target, projector) {
  target.done = true;
  const p = projector?.project(target.x, target.z, target.altitudeFt || 500);
  if (p) burstAtScreen(p.x, p.y, "#ffd166");
  if (target.kind === "ring") {
    award(SCORE.ring, `RING ${target.id + 1} CLEAN`);
    audio.chime("ring");
  } else if (target.kind === "beacon") {
    award(SCORE.beacon, "RESCUE BEACON REACHED");
    audio.chime("beacon");
  }
  const next = state.targets.findIndex((t) => !t.done);
  state.activeIndex = next === -1 ? state.targets.length : next;
  if (next === -1 && state.route.goal !== "landing") {
    showToast("ALL OBJECTIVES DONE — LAND AT HOME FIELD FOR THE BONUS", 4.5);
  }
}

function dropCargo() {
  if (state.phase !== "flying" || state.route.goal !== "cargo") return;
  if (state.cargoLeft <= 0) {
    showToast("NO CRATES LEFT — LAND AND RELOAD");
    return;
  }
  state.cargoLeft -= 1;
  state.crates.push({
    x: state.plane.x,
    z: state.plane.z,
    altitudeFt: state.plane.altitudeFt - 30,
    vx: Math.sin((state.plane.headingDeg * Math.PI) / 180) * state.plane.speedKnots * 0.42,
    vz: Math.cos((state.plane.headingDeg * Math.PI) / 180) * state.plane.speedKnots * 0.42,
    fallFpm: 0,
    landed: false,
  });
  showToast(`CRATE AWAY — ${state.cargoLeft} LEFT`, 1.6);
}

function updateCrates(dt, projector) {
  for (const crate of state.crates) {
    if (crate.landed) continue;
    crate.fallFpm = Math.min(2100, crate.fallFpm + dt * 2600);
    crate.altitudeFt -= (crate.fallFpm / 60) * dt;
    crate.x += crate.vx * dt;
    crate.z += crate.vz * dt;
    crate.vx *= 1 - dt * 0.55;
    crate.vz *= 1 - dt * 0.55;
    const groundFt = Math.max(0, terrainHeightM(crate.x, crate.z)) * FT_PER_M;
    if (crate.altitudeFt <= groundFt + 12) {
      crate.altitudeFt = groundFt + 12;
      crate.landed = true;
      const target = state.targets[state.activeIndex];
      if (target && target.kind === "cargo") {
        const dist = distanceM(crate, target);
        if (dist <= target.radiusM * 0.62) {
          target.done = true;
          award(SCORE.cargoDirectHit, "DIRECT HIT ON THE BEACON");
          audio.chime("cargo");
          const p = projector?.project(crate.x, crate.z, crate.altitudeFt);
          if (p) burstAtScreen(p.x, p.y, "#7bf1a8");
          const next = state.targets.findIndex((t) => !t.done);
          state.activeIndex = next === -1 ? state.targets.length : next;
          if (next === -1) showToast("ALL CRATES DELIVERED — LAND AT HOME FIELD", 4.5);
        } else if (dist <= target.radiusM * 1.5) {
          award(SCORE.cargoNearMiss, "NEAR MISS — SUPPLIES RECOVERED");
          audio.chime("cargo");
        } else {
          state.combo = 1;
          showToast("CRATE LOST IN THE SCRUB — LINE UP LOWER AND SLOWER", 3);
          audio.chime("warning");
        }
      }
    }
  }
}

function finishSortie(won, reason) {
  if (state.phase !== "flying") return;
  if (won && !state.landedBonusPaid) {
    state.landedBonusPaid = true;
    const timeBonus = Math.max(0, Math.round((state.route.parSeconds - state.elapsed) * 8));
    state.score += SCORE.landingBase + timeBonus +
      Math.round(state.plane.fuel * SCORE.fuelBonusPerUnit) +
      Math.round(state.plane.hull * SCORE.hullBonusPerPoint);
  }
  state.phase = won ? "complete" : "down";
  showToast(reason, 5);
  audio.chime(won ? "landing" : "crash");
}

function handleFlightEvents(events) {
  for (const event of events) {
    if (event.type === "crash") {
      state.combo = 1;
      showToast(event.onRunway
        ? "HARD ARRIVAL — GEAR, FLAPS AND A GENTLE FLARE NEXT TIME"
        : "TERRAIN STRIKE — HULL DAMAGED", 3.4);
      audio.chime("crash");
      if (state.plane.hull <= 0) finishSortie(false, "THE SKIMMER IS DOWN");
    }
    if (event.type === "touchdown") {
      const objectivesDone = state.targets.every((t) => t.done) || state.route.goal === "landing";
      if (objectivesDone && state.plane.speedKnots < 30) {
        finishSortie(true, event.smooth ? "GREASED IT ON" : "DOWN AND ROLLING");
      } else if (!objectivesDone) {
        showToast("TOUCHDOWN — OBJECTIVES REMAIN, CLIMB AWAY OR ROLL OUT", 3);
      }
    }
    if (event.type === "fuel-empty") {
      showToast("TANKS DRY — GLIDE FOR HOME FIELD", 4);
      audio.chime("warning");
    }
  }
}

function checkObjectives(projector) {
  const target = state.targets[state.activeIndex];
  if (!target || target.done) return;
  const horizontal = distanceM(state.plane, target);
  if (target.kind === "ring") {
    const altGap = Math.abs(state.plane.altitudeFt - target.altitudeFt);
    if (horizontal < target.radiusM && altGap < 300) completeObjective(target, projector);
  } else if (target.kind === "beacon") {
    if (horizontal < target.radiusM) completeObjective(target, projector);
  }
}

function updateFlight(dt, projector) {
  state.elapsed += dt;
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 1;
  }
  const controls = input.readControls();
  const wind = windForRoute(state.route, state.elapsed);
  const events = [];
  stepAircraft(state.plane, controls, wind, dt, events);
  handleFlightEvents(events);
  checkObjectives(projector);
  updateCrates(dt, projector);

  if (state.plane.grounded && state.plane.speedKnots < 9) {
    const objectivesDone = state.targets.every((t) => t.done) || state.route.goal === "landing";
    if (objectivesDone) finishSortie(true, "HOME FIELD — SORTIE COMPLETE");
    else if (state.plane.fuel <= 0) finishSortie(false, "STRANDED WITH DRY TANKS");
  }
  if (state.plane.hull <= 0) finishSortie(false, "THE SKIMMER IS DOWN");

  // Wingtip contrails at speed, exhaust shimmer on boost.
  const view = viewSize();
  if (state.plane.speedKnots > 96 && state.cameraMode === "chase") {
    for (const side of [-1, 1]) {
      state.particles.push({
        x: view.width / 2 + side * view.width * 0.235,
        y: view.height * 0.7,
        vx: side * 14,
        vy: 46,
        radius: state.plane.boosting ? 5 : 3.4,
        colour: state.plane.boosting ? "#ffb37d" : "#eaf4fa",
        life: 0.75,
        maxLife: 0.75,
      });
    }
  }
  audio.updateFlightSound(state.plane.throttle, state.plane.speedKnots, true);
}

function updateParticles(dt) {
  for (const particle of state.particles) {
    particle.x += (particle.vx ?? 0) * dt;
    particle.y += (particle.vy ?? 0) * dt;
    particle.vy = (particle.vy ?? 0) + 60 * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function drawCrates(projector) {
  for (const crate of state.crates) {
    const p = projector.project(crate.x, crate.z, crate.altitudeFt);
    if (!p) continue;
    const s = Math.max(5, 15 * p.scale);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (!crate.landed) {
      ctx.strokeStyle = "rgba(244,248,251,0.9)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -s * 1.25, s * 0.95, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.95, -s * 1.25);
      ctx.lineTo(-s * 0.4, -s * 0.45);
      ctx.moveTo(s * 0.95, -s * 1.25);
      ctx.lineTo(s * 0.4, -s * 0.45);
      ctx.stroke();
    }
    ctx.fillStyle = "#b07a3f";
    ctx.fillRect(-s * 0.55, -s * 0.5, s * 1.1, s);
    ctx.strokeStyle = "#6e4a22";
    ctx.lineWidth = Math.max(1, s * 0.09);
    ctx.strokeRect(-s * 0.55, -s * 0.5, s * 1.1, s);
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, -s * 0.5);
    ctx.lineTo(s * 0.55, s * 0.5);
    ctx.moveTo(s * 0.55, -s * 0.5);
    ctx.lineTo(-s * 0.55, s * 0.5);
    ctx.stroke();
    ctx.restore();
  }
}

function onAction(action, detail) {
  audio.ensureStarted();
  if (action.startsWith("route-")) {
    const index = Number(action.slice(6));
    if (state.phase === "menu") {
      state.selectedRoute = index;
      state.route = ROUTES[index];
      state.plane = createAircraft(state.route.start);
      state.targets = buildTargets(state.route.id);
    } else {
      startRoute(index);
    }
    return;
  }
  if (action === "click" && state.phase === "menu") {
    const view = viewSize();
    const px = detail.x * view.width;
    const py = detail.y * view.height;
    const card = state.routeCards.find(
      (c) => px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h,
    );
    if (card) {
      if (state.selectedRoute === card.index) startRoute(card.index);
      else {
        state.selectedRoute = card.index;
        state.route = ROUTES[card.index];
        state.plane = createAircraft(state.route.start);
        state.targets = buildTargets(state.route.id);
      }
    }
    return;
  }
  switch (action) {
    case "confirm":
      if (state.phase === "menu" || state.phase === "complete" || state.phase === "down") {
        startRoute(state.selectedRoute);
      }
      break;
    case "menu":
      state.phase = "menu";
      state.route = ROUTES[state.selectedRoute];
      state.plane = createAircraft(state.route.start);
      state.targets = buildTargets(state.route.id);
      state.activeIndex = 0;
      break;
    case "pause":
      if (state.phase === "flying") state.phase = "paused";
      else if (state.phase === "paused") state.phase = "flying";
      break;
    case "restart":
      if (state.phase !== "menu") startRoute(state.selectedRoute);
      break;
    case "mute":
      showToast(audio.toggleMute() ? "SOUND OFF" : "SOUND ON", 1.4);
      break;
    case "toggle-camera":
      state.cameraMode = state.cameraMode === "chase" ? "cockpit" : "chase";
      showToast(state.cameraMode === "cockpit" ? "COCKPIT CAMERA" : "CHASE CAMERA", 1.4);
      break;
    case "toggle-gear":
      if (state.phase === "flying") {
        state.plane.gearDown = !state.plane.gearDown;
        showToast(state.plane.gearDown ? "GEAR DOWN — THREE GREENS" : "GEAR UP", 1.6);
      }
      break;
    case "cycle-flaps":
      if (state.phase === "flying") {
        state.plane.flaps = (state.plane.flaps + 1) % 3;
        showToast(`FLAPS ${["UP", "TAKEOFF", "LANDING"][state.plane.flaps]}`, 1.6);
      }
      break;
    case "drop-cargo":
      dropCargo();
      break;
    default:
      break;
  }
}

const input = createInput(canvas, onAction);

function poseForScreenshot(shot) {
  state.shotMode = true;
  const poses = {
    1: () => {
      startRoute(0);
      Object.assign(state.plane, {
        x: -820, z: 1720, altitudeFt: 1500, headingDeg: 335, speedKnots: 128,
        throttle: 0.78, pitchDeg: 6, rollDeg: -19, verticalFpm: 640, fuel: 86, hull: 100,
      });
      state.targets[0].done = true;
      state.targets[1].done = true;
      state.activeIndex = 2;
      state.score = 3650;
      state.combo = 3;
      state.bestCombo = 3;
      state.elapsed = 62;
      showToast("RING 2 CLEAN  +1,350", 99);
    },
    2: () => {
      startRoute(3);
      Object.assign(state.plane, {
        x: 26, z: -860, altitudeFt: 385, headingDeg: 2, speedKnots: 82,
        throttle: 0.44, pitchDeg: -4, rollDeg: 5, verticalFpm: -520,
        fuel: 71, hull: 100, gearDown: true, flaps: 2,
      });
      state.cameraMode = "cockpit";
      state.score = 0;
      state.elapsed = 74;
      state.toast = null;
    },
    3: () => {
      startRoute(1);
      Object.assign(state.plane, {
        x: -1050, z: 1720, altitudeFt: 1180, headingDeg: 332, speedKnots: 102,
        throttle: 0.66, pitchDeg: 3, rollDeg: 23, verticalFpm: 180, fuel: 79, hull: 94,
      });
      state.targets[0].done = true;
      state.activeIndex = 1;
      state.cargoLeft = 5;
      state.crates = [{
        x: -1290, z: 2190, altitudeFt: 800, vx: 0, vz: 0, fallFpm: 900, landed: false,
      }];
      state.score = 1750;
      state.combo = 2;
      state.elapsed = 96;
      showToast("CRATE AWAY — DROP ZONE AHEAD", 99);
    },
    4: () => {
      startRoute(2);
      Object.assign(state.plane, {
        x: 1480, z: 3180, altitudeFt: 2140, headingDeg: 38, speedKnots: 134,
        throttle: 0.86, pitchDeg: 8, rollDeg: -27, verticalFpm: 820,
        fuel: 63, hull: 88, boosting: true,
      });
      state.targets[0].done = true;
      state.targets[1].done = true;
      state.activeIndex = 2;
      state.score = 2900;
      state.combo = 3;
      state.bestCombo = 4;
      state.elapsed = 118;
      showToast("RESCUE BEACON 3 — GUSTING CROSSWIND", 99);
    },
  };
  (poses[shot] ?? poses[1])();
  state.phase = "flying";
}

function drawStormRain(view) {
  if (state.route.id !== "storm-rescue" || state.phase === "menu") return;
  ctx.save();
  ctx.strokeStyle = "rgba(205,232,255,0.5)";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  const t = state.elapsed * 620;
  for (let i = 0; i < 130; i++) {
    const x = ((i * 149.7 + t * 0.55) % (view.width + 160)) - 80;
    const y = ((i * 211.3 + t) % (view.height + 90)) - 45;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 13, y + 30);
    ctx.stroke();
  }
  ctx.restore();
}

const shotParam = new URLSearchParams(window.location.search).get("shot");
if (shotParam) poseForScreenshot(Number(shotParam));

let lastTime = performance.now();
let lastProjector = null;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const view = viewSize();

  if (state.phase === "menu") {
    // Slow dawn orbit behind the route board.
    state.elapsed += dt;
    state.plane.headingDeg = (state.elapsed * 4.5) % 360;
    state.plane.altitudeFt = 1500 + Math.sin(state.elapsed * 0.4) * 120;
    state.plane.rollDeg = Math.sin(state.elapsed * 0.5) * 14;
    state.plane.pitchDeg = 3;
    state.plane.speedKnots = 116;
    state.plane.throttle = 0.68;
  } else if (state.phase === "flying" && !state.shotMode) {
    updateFlight(dt, lastProjector);
  } else if (state.phase === "flying" && state.shotMode) {
    state.elapsed += dt * 0.12;
  }
  updateParticles(dt);

  lastProjector = drawScene(ctx, view, state);
  drawStormRain(view);
  drawCrates(lastProjector);
  drawParticles(ctx, state.particles);
  if (state.cameraMode === "cockpit" && state.phase !== "menu") {
    drawCockpitFrame(ctx, view, state.plane, state.elapsed);
  } else if (state.phase !== "menu") {
    drawAircraftChase(ctx, view, state.plane, state.elapsed);
  }

  if (state.phase === "menu") {
    drawMenu(ctx, view, state);
  } else {
    drawHud(ctx, view, state, lastProjector);
    if (state.phase === "paused") drawPause(ctx, view);
    if (state.phase === "complete" || state.phase === "down") drawDebrief(ctx, view, state);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

export { state, startRoute };
