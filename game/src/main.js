// main.js — Sundara Wings: an archipelago ring courier. You fly a little
// cream-and-vermilion taildragger through glowing courier rings strung over
// islands, a volcano and a lighthouse, grab parachute parcels, dodge storm
// cells, then bring her home to land on Sundara Strip 36 before the light
// (and the clock) runs out. Three routes: Dawn Courier, Storm Post and
// Night Mail. Keyboard and mouse, procedural sound, no assets, no network.

import { clamp, damp, wrapAngle, makeRng, formatClock, formatInt, fillRoundedPanel, TAU } from "./util.js";
import { buildWorld, buildRoute, skyPalette, terrainHeightAt, ROUTES, RUNWAY, runwayEnds, WORLD_RADIUS } from "./world.js";
import {
  createProjector, drawSky, drawDistantSilhouettes, drawSea, drawIsland,
  drawRunway, drawCourierRing, drawParcel, drawCloud, drawStormCell,
  drawBoat, drawBirdFlock,
} from "./terrain.js";
import { drawCourierPlane, drawCockpitFrame } from "./aircraft.js";
import {
  drawCompassTape, drawSpeedTape, drawAltitudeTape, drawMissionCard,
  drawMinimap, drawFlightDeck, drawReticleAndGuide, drawWarningBanner,
  drawFloatingScore, drawControlsHint,
} from "./hud.js";
import {
  createParticleSystem, spawnContrailPuff, spawnExhaustPuff,
  spawnRingSparkle, spawnParcelBurst, spawnSeaSpray, spawnTouchdownDust,
  spawnCelebration, updateParticles, drawParticles,
} from "./particles.js";
import {
  createMission, currentObjective, nextTarget, checkRingPass,
  checkParcelPickup, awardNearMiss, tickMissionClock, judgeTouchdown,
  finishWithLanding, missionRating, distanceToTarget,
} from "./missions.js";
import { createInput, readFlightControls, wasPressed, endInputFrame, CONTROL_LINES } from "./input.js";
import {
  createAudioEngine, startAudio, setMuted, updateEngineSound, playRingChime,
  playParcelPop, playNearMissWhoosh, playWarningBeep, playThunderRumble,
  playTouchdownThump, playCrashClatter, playVictoryFanfare, playUiClick,
} from "./audio.js";

const WIDTH = 1280;
const HEIGHT = 720;
const KNOTS_TO_MS = 0.514444;
const METRES_TO_FEET = 3.28084;

const canvas = document.getElementById("sky-canvas");
const ctx = canvas.getContext("2d");
const bootNote = document.getElementById("boot-note");

const world = buildWorld();
const particles = createParticleSystem();
const audio = createAudioEngine();
const fxRng = makeRng(424242);
const input = createInput(canvas, () => startAudio(audio));

const game = {
  mode: "title", // title | flying | paused | finished
  routeIndex: 0,
  palette: skyPalette("golden"),
  mission: null,
  rings: [],
  time: 0,
  cameraMode: "chase", // chase | cockpit
  popups: [],
  buttons: [],
  warning: "",
  warningColour: "#ff6a55",
  stormInside: false,
  nearMissArmed: false,
  finishSummary: null,
  hintTimer: 0,
  shot: null,
};

const plane = {
  x: 0, y: -3900, z: 620,
  heading: 0.25, pitch: 0.02, roll: 0,
  speedKnots: 112, throttle: 0.66,
  verticalSpeed: 0, hull: 100,
  propPhase: 0, rudder: 0, boost: false,
  prevX: 0, prevY: 0, prevZ: 620,
  contrailTimer: 0, exhaustTimer: 0,
};

function resetPlaneForRoute(route) {
  // Start airborne south of the strip, already trimmed for the first ring.
  plane.x = -420;
  plane.y = -4300;
  plane.z = 640;
  plane.heading = 0.18;
  plane.pitch = 0.02;
  plane.roll = 0;
  plane.speedKnots = 108;
  plane.throttle = 0.64;
  plane.verticalSpeed = 0;
  plane.hull = 100;
  plane.boost = false;
  plane.prevX = plane.x;
  plane.prevY = plane.y;
  plane.prevZ = plane.z;
  game.palette = skyPalette(route.sky);
}

function startRoute(index) {
  game.routeIndex = index;
  const route = ROUTES[index];
  game.rings = buildRoute(route, world);
  game.mission = createMission(route, game.rings);
  resetPlaneForRoute(route);
  game.mode = "flying";
  game.popups = [];
  game.finishSummary = null;
  game.hintTimer = 9;
  game.stormInside = false;
  addPopup(`${route.name}`, WIDTH / 2, 210, 30, "#ffd166");
  addPopup(route.blurb, WIDTH / 2, 248, 17, "#f7ecd4");
}

function addPopup(text, x, y, size, colour) {
  game.popups.push({ text, x, y, size, colour, age: 0, ttl: 2.4 });
  if (game.popups.length > 7) game.popups.shift();
}

// ------------------------------------------------------------------ physics
function windVector(route, time) {
  const from = 2.4 + Math.sin(time * 0.021) * 0.7; // veers slowly
  const gust = 1 + Math.sin(time * 0.9) * 0.22 + Math.sin(time * 2.7) * 0.1;
  const knots = route ? route.wind * gust : 2;
  return {
    knots,
    from,
    vx: -Math.sin(from) * knots * KNOTS_TO_MS,
    vy: -Math.cos(from) * knots * KNOTS_TO_MS,
  };
}

function updateFlight(dt, controls) {
  const route = game.mission ? game.mission.route : ROUTES[0];
  const wind = windVector(route, game.time);
  plane.prevX = plane.x;
  plane.prevY = plane.y;
  plane.prevZ = plane.z;

  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt, 0, 1);
  plane.boost = controls.boost && plane.throttle > 0.25;
  const targetSpeed = 52 + plane.throttle * 128 + (plane.boost ? 34 : 0);
  plane.speedKnots = damp(plane.speedKnots, targetSpeed, 0.55, dt);

  const stalled = plane.speedKnots < 57;
  const wantedRoll = controls.roll * 0.98;
  plane.roll = damp(plane.roll, wantedRoll, 3.4, dt);
  plane.rudder = damp(plane.rudder, controls.roll, 4, dt);
  let wantedPitch = controls.pitch * 0.4;
  if (stalled) wantedPitch = -0.34; // the nose drops, as noses do
  plane.pitch = damp(plane.pitch, wantedPitch, 2.6, dt);

  // Coordinated turn: bank is what turns the plane, faster when slow.
  const turnRate = Math.tan(clamp(plane.roll, -1.1, 1.1)) * 9.81
    / Math.max(plane.speedKnots * KNOTS_TO_MS, 18);
  plane.heading = wrapAngle(plane.heading + clamp(turnRate, -0.85, 0.85) * dt);

  const speedMs = plane.speedKnots * KNOTS_TO_MS;
  let climb = Math.sin(plane.pitch) * speedMs;
  if (stalled) climb -= 9;
  if (plane.speedKnots < 72) climb -= (72 - plane.speedKnots) * 0.14;
  plane.verticalSpeed = damp(plane.verticalSpeed, climb, 2.2, dt);

  plane.x += (Math.sin(plane.heading) * speedMs + wind.vx) * dt;
  plane.y += (Math.cos(plane.heading) * speedMs + wind.vy) * dt;
  plane.z += plane.verticalSpeed * dt;
  plane.z = Math.min(plane.z, 2600);
  plane.propPhase += dt * (14 + plane.throttle * 46 + (plane.boost ? 16 : 0));

  // Soft chart edge: a gentle headwind of common sense turns you back.
  const fromCentre = Math.hypot(plane.x, plane.y);
  if (fromCentre > WORLD_RADIUS) {
    const home = Math.atan2(-plane.x, -plane.y);
    plane.heading = damp(plane.heading, plane.heading + wrapAngle(home - plane.heading), 0.35, dt);
    game.warning = "EDGE OF THE CHART — TURN BACK";
    game.warningColour = "#ffd166";
  }

  emitFlightParticles(dt, wind);
  return { wind, stalled };
}

function emitFlightParticles(dt, wind) {
  plane.contrailTimer -= dt;
  plane.exhaustTimer -= dt;
  const backX = -Math.sin(plane.heading);
  const backY = -Math.cos(plane.heading);
  const sideX = Math.cos(plane.heading);
  const sideY = -Math.sin(plane.heading);
  if (plane.contrailTimer <= 0 && plane.z > 380 && plane.speedKnots > 88) {
    plane.contrailTimer = 0.045;
    for (const side of [-1, 1]) {
      spawnContrailPuff(particles,
        plane.x + sideX * side * 13 + backX * 4,
        plane.y + sideY * side * 13 + backY * 4,
        plane.z - 1.5,
        backX * 6 + wind.vx, backY * 6 + wind.vy, -0.6);
    }
  }
  if (plane.exhaustTimer <= 0) {
    plane.exhaustTimer = plane.hull < 45 ? 0.05 : 0.11;
    spawnExhaustPuff(particles,
      plane.x + backX * 7, plane.y + backY * 7, plane.z - 1,
      backX * 16 + wind.vx, backY * 16 + wind.vy, -1.5,
      plane.hull < 45);
  }
  // Sea spray when skimming the waves.
  if (plane.z < 26 && plane.speedKnots > 70 && fxRng() < 0.5) {
    spawnSeaSpray(particles, plane.x + backX * 10, plane.y + backY * 10, 3, fxRng);
  }
}

// ------------------------------------------------------------- world upkeep
function updateAmbientWorld(dt) {
  for (const cloud of [...world.clouds, ...world.lowClouds]) {
    cloud.x += cloud.drift * dt;
    if (Math.hypot(cloud.x, cloud.y) > WORLD_RADIUS + 600) cloud.x = -cloud.x * 0.92;
  }
  for (const boat of world.boats) {
    boat.x += Math.sin(boat.heading) * boat.speed * dt;
    boat.y += Math.cos(boat.heading) * boat.speed * dt;
    if (Math.hypot(boat.x, boat.y) > WORLD_RADIUS) boat.heading += Math.PI;
  }
  for (const flock of world.flocks) {
    flock.x += Math.sin(flock.heading) * 11 * dt;
    flock.y += Math.cos(flock.heading) * 11 * dt;
    flock.heading += Math.sin(game.time * 0.13 + flock.seed) * 0.05 * dt;
    if (Math.hypot(flock.x, flock.y) > WORLD_RADIUS) flock.heading += Math.PI;
  }
}

function checkHazards(dt) {
  const mission = game.mission;
  const ground = terrainHeightAt(world, plane.x, plane.y);
  game.warning = "";
  let warningColour = "#ff6a55";

  // Storm cells: turbulence, hull damage, and a near-miss bonus for
  // threading the edge without going in.
  let insideStorm = false;
  let nearStorm = false;
  for (const cell of world.storms) {
    const d = Math.hypot(plane.x - cell.x, plane.y - cell.y);
    const vertical = Math.abs(plane.z - cell.z);
    if (d < cell.radius && vertical < 430) insideStorm = true;
    else if (d < cell.radius * 1.35 && vertical < 430) nearStorm = true;
  }
  if (insideStorm) {
    plane.roll += Math.sin(game.time * 11.3) * 0.55 * dt;
    plane.pitch += Math.sin(game.time * 9.1 + 2) * 0.3 * dt;
    plane.hull -= mission.route.stormDamage * dt;
    game.warning = "⚡ STORM CELL — CLIMB OUT";
    if (!game.stormInside) playThunderRumble(audio);
    game.nearMissArmed = false;
  } else if (nearStorm && !game.nearMissArmed) {
    game.nearMissArmed = true;
  } else if (!nearStorm && game.nearMissArmed) {
    game.nearMissArmed = false;
    const gained = awardNearMiss(mission);
    addPopup(`STORM SKIM +${gained}`, WIDTH / 2, 300, 19, "#7fe3ff");
    playNearMissWhoosh(audio);
  }
  game.stormInside = insideStorm;

  if (plane.speedKnots < 57) {
    game.warning = "STALL — NOSE DOWN, ADD POWER";
  } else if (plane.z - ground < 85 && plane.verticalSpeed < -4) {
    game.warning = "⚠ TERRAIN — PULL UP";
  } else if (plane.hull < 30) {
    game.warning = "HULL CRITICAL — LAND SOON";
    warningColour = "#ffd166";
  }
  if (game.warning) {
    game.warningColour = warningColour;
    playWarningBeep(audio, game.time);
  }

  // Ground and sea contact ends the flight, one way or the other.
  const surface = Math.max(ground, 0);
  if (plane.z <= surface + 4) {
    plane.z = surface + 4;
    if (mission.landing) {
      const verdict = judgeTouchdown(plane);
      mission.landingQuality = verdict;
      if (verdict.landed) {
        game.finishSummary = finishWithLanding(mission, plane.hull);
        spawnTouchdownDust(particles, plane.x, plane.y, plane.z, fxRng);
        spawnCelebration(particles, plane.x, plane.y, plane.z + 26, fxRng);
        playTouchdownThump(audio, verdict.quality < 0.4);
        playVictoryFanfare(audio);
      } else {
        mission.finished = true;
        mission.outcome = "crashed";
        game.finishSummary = { reason: verdict.reason };
        playCrashClatter(audio);
      }
    } else {
      mission.finished = true;
      mission.outcome = "crashed";
      game.finishSummary = { reason: ground > 6 ? "terrain" : "sea" };
      playCrashClatter(audio);
    }
    game.mode = "finished";
  }
  if (plane.hull <= 0 && !mission.finished) {
    mission.finished = true;
    mission.outcome = "hull";
    game.finishSummary = { reason: "hull" };
    game.mode = "finished";
    playCrashClatter(audio);
  }
}

function checkObjectives() {
  const mission = game.mission;
  const prev = { x: plane.prevX, y: plane.prevY, z: plane.prevZ };
  const now = { x: plane.x, y: plane.y, z: plane.z };
  const ringResult = checkRingPass(mission, prev, now);
  if (ringResult) {
    spawnRingSparkle(particles, ringResult.ring, fxRng);
    playRingChime(audio, ringResult.combo);
    addPopup(
      `${ringResult.centre ? "DEAD CENTRE" : "RING"} +${formatInt(ringResult.gained)}`,
      WIDTH / 2, 286, 26, ringResult.centre ? "#8dffb0" : "#ffd166",
    );
    if (ringResult.allDone) {
      addPopup("ALL RINGS — LAND ON STRIP 36", WIDTH / 2, 330, 22, "#8dffb0");
    }
  }
  const parcelResult = checkParcelPickup(mission, plane);
  if (parcelResult) {
    spawnParcelBurst(particles, parcelResult.parcel, fxRng);
    playParcelPop(audio);
    addPopup(`PARCEL ★ +${formatInt(parcelResult.gained)}`, WIDTH / 2, 322, 21, "#ffb98a");
  }
}

// ------------------------------------------------------------------ drawing
function cameraForPlane() {
  if (game.cameraMode === "cockpit") {
    return {
      x: plane.x, y: plane.y, z: plane.z + 3,
      heading: plane.heading, pitch: plane.pitch * 0.8, roll: plane.roll * 0.85,
    };
  }
  const back = 118;
  return {
    x: plane.x - Math.sin(plane.heading) * back,
    y: plane.y - Math.cos(plane.heading) * back,
    z: plane.z + 30,
    heading: plane.heading, pitch: plane.pitch * 0.55, roll: plane.roll,
  };
}

function drawWorld() {
  const camera = cameraForPlane();
  const projector = createProjector(camera, WIDTH, HEIGHT);
  const { horizonY } = projector;
  const sky = drawSky(ctx, game.palette, camera, WIDTH, HEIGHT, horizonY, game.time);
  drawDistantSilhouettes(ctx, game.palette, camera, WIDTH, horizonY);
  drawSea(ctx, game.palette, camera, WIDTH, HEIGHT, horizonY, game.time, sky.sunRel);

  const drawables = [];
  const add = (x, y, z, draw, margin = 1400) => {
    const view = projector.project(x, y, z);
    if (!view) return;
    if (view.sx < -margin || view.sx > WIDTH + margin || view.sy < -margin || view.sy > HEIGHT + margin) return;
    drawables.push({ forward: view.forward, view, draw });
  };

  for (const island of world.islands) {
    add(island.x, island.y, 0, (view) => drawIsland(ctx, island, view, game.palette, game.time), 1700);
  }
  add(RUNWAY.x, RUNWAY.y, RUNWAY.elevation,
    () => drawRunway(ctx, projector.project, game.palette, game.time,
      Boolean(game.mission && game.mission.landing)), 1500);
  for (const boat of world.boats) {
    add(boat.x, boat.y, 0, (view) => drawBoat(ctx, boat, view, game.time), 300);
  }
  game.rings.forEach((ring, i) => {
    const state = ring.taken ? "taken"
      : game.mission && i === game.mission.nextIndex && !game.mission.landing ? "next" : "later";
    if (state === "taken" && game.mode === "title") return;
    add(ring.x, ring.y, ring.z,
      (view) => drawCourierRing(ctx, ring, view, camera, game.time, state), 900);
    if (ring.parcel && !ring.parcel.taken) {
      add(ring.parcel.x, ring.parcel.y, ring.parcel.z,
        (view) => drawParcel(ctx, ring.parcel, view, game.time), 400);
    }
  });
  for (const cell of world.storms) {
    add(cell.x, cell.y, cell.z, (view) => drawStormCell(ctx, cell, view, game.time), 1500);
  }
  for (const cloud of [...world.clouds, ...world.lowClouds]) {
    add(cloud.x, cloud.y, cloud.z, (view) => drawCloud(ctx, cloud, view, game.palette), 1300);
  }
  for (const flock of world.flocks) {
    add(flock.x, flock.y, flock.z, (view) => drawBirdFlock(ctx, flock, view, game.time), 400);
  }

  drawables.sort((a, b) => b.forward - a.forward);
  for (const item of drawables) item.draw(item.view);

  drawParticles(ctx, particles, projector.project);

  if (game.cameraMode === "cockpit" && game.mode !== "title") {
    drawCockpitFrame(ctx, WIDTH, HEIGHT, {
      speedKnots: plane.speedKnots,
      altitudeFt: plane.z * METRES_TO_FEET,
      roll: plane.roll, pitch: plane.pitch, heading: plane.heading,
    }, game.time);
  } else {
    const planeY = HEIGHT * 0.6 - plane.pitch * 60;
    const planeX = game.mode === "title" ? WIDTH * 0.7 : WIDTH / 2;
    drawCourierPlane(ctx, planeX, planeY, game.mode === "title" ? 420 : 452, {
      roll: plane.roll,
      pitch: plane.pitch,
      rudder: plane.rudder,
      propPhase: plane.propPhase,
      boost: plane.boost,
      damage: clamp(1 - plane.hull / 100, 0, 1),
    }, game.time);
  }
  return camera;
}

function drawHud() {
  const mission = game.mission;
  if (!mission) return;
  drawCompassTape(ctx, WIDTH, plane.heading);
  drawSpeedTape(ctx, HEIGHT, plane.speedKnots);
  drawAltitudeTape(ctx, WIDTH, HEIGHT, plane.z * METRES_TO_FEET, plane.verticalSpeed * METRES_TO_FEET * 60);
  drawMissionCard(ctx, {
    routeName: mission.route.name,
    objective: currentObjective(mission),
    ringsDone: mission.rings.filter((r) => r.taken).length,
    ringsTotal: mission.rings.length,
    landing: mission.landing,
    score: mission.score,
    combo: mission.combo,
    timeLeft: mission.timeLeft,
    parcelsDone: mission.parcelsDone,
    parcelsTotal: mission.parcelsTotal,
    time: game.time,
  });
  drawMinimap(ctx, WIDTH, HEIGHT, world, plane, game.rings, mission.nextIndex);
  const wind = windVector(mission.route, game.time);
  drawFlightDeck(ctx, HEIGHT, {
    roll: plane.roll, pitch: plane.pitch,
    throttle: plane.throttle, hull: plane.hull,
    windKnots: wind.knots, windFrom: wind.from,
  });
  const target = nextTarget(mission);
  drawReticleAndGuide(ctx, WIDTH, HEIGHT, {
    bearing: Math.atan2(target.x - plane.x, target.y - plane.y),
    heading: plane.heading,
    distance: distanceToTarget(mission, plane),
    landing: target.landing,
    climbHint: clamp((target.z - plane.z) / 420, -1, 1),
  });
  drawWarningBanner(ctx, WIDTH, game.warning, game.warningColour, game.time);
  drawFloatingScore(ctx, game.popups);
  if (game.hintTimer > 0 && game.mode === "flying") {
    drawControlsHint(ctx, WIDTH, HEIGHT, CONTROL_LINES);
  }
}

// ------------------------------------------------------------------- screens
function panelTitle(text, x, y, size, colour = "#ffd166") {
  ctx.font = `800 ${size}px "Segoe UI", "Trebuchet MS", sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(30,20,10,0.45)";
  ctx.fillText(text, x + 3, y + 3);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

function bodyText(text, x, y, size, colour = "#f7ecd4", align = "left", weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", "Trebuchet MS", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

function drawButton(id, x, y, w, h, title, subtitle, selected) {
  const hover = input.mouse.inside
    && input.mouse.x >= x && input.mouse.x <= x + w
    && input.mouse.y >= y && input.mouse.y <= y + h;
  fillRoundedPanel(ctx, x, y, w, h, 13,
    selected ? "rgba(122,72,20,0.88)" : hover ? "rgba(38,48,74,0.9)" : "rgba(16,22,38,0.78)",
    selected || hover ? "#ffd166" : "rgba(255,180,84,0.45)");
  bodyText(title, x + 18, y + (subtitle ? 24 : h / 2), 18, "#ffffff");
  if (subtitle) bodyText(subtitle, x + 18, y + 48, 13.5, "#e8d9ba", "left", 500);
  game.buttons.push({ id, x, y, w, h });
  return hover;
}

function drawTitleScreen() {
  game.buttons = [];
  // A soft vignette keeps the menu readable over bright water.
  const shade = ctx.createLinearGradient(0, 0, WIDTH * 0.72, 0);
  shade.addColorStop(0, "rgba(12,16,30,0.62)");
  shade.addColorStop(1, "rgba(12,16,30,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  panelTitle("SUNDARA WINGS", 54, 86, 64);
  bodyText("Archipelago ring courier · golden hour mail run", 58, 132, 19, "#ffe9bd");
  bodyText("Thread the glowing rings, grab the parachute parcels,", 58, 168, 16, "#f7ecd4", "left", 500);
  bodyText("skirt the storm cells — then land her on Strip 36.", 58, 192, 16, "#f7ecd4", "left", 500);

  ROUTES.forEach((route, i) => {
    drawButton(`route-${i}`, 54, 232 + i * 86, 472, 72,
      `${i + 1}. ${route.name.split("· ")[1]} — ${route.rings} rings · ${formatClock(route.timeLimit)}`,
      route.blurb, game.routeIndex === i);
  });
  drawButton("start", 54, 500, 472, 58, "✈  TAKE OFF  (Enter)", null, true);
  bodyText("A/D bank · W/S climb & descend · Shift/Ctrl throttle · Space boost", 58, 592, 14.5, "#e8d9ba", "left", 500);
  bodyText("Hold the mouse to steer · C camera · P pause · M mute", 58, 618, 14.5, "#e8d9ba", "left", 500);
  bodyText("Best flown with sound on. The little plane is forgiving; the clock is not.", 58, 652, 13.5, "#cdbb96", "left", 500);
}

function drawPauseScreen() {
  game.buttons = [];
  ctx.fillStyle = "rgba(10,14,26,0.55)";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  fillRoundedPanel(ctx, WIDTH / 2 - 260, HEIGHT / 2 - 190, 520, 380, 18,
    "rgba(16,22,38,0.92)", "rgba(255,180,84,0.6)");
  panelTitle("PAUSED", WIDTH / 2 - 74, HEIGHT / 2 - 128, 40);
  bodyText("The mail can wait a moment.", WIDTH / 2, HEIGHT / 2 - 82, 16, "#e8d9ba", "center", 500);
  CONTROL_LINES.forEach((line, i) => {
    bodyText(line, WIDTH / 2, HEIGHT / 2 - 38 + i * 26, 15, "#f7ecd4", "center", 500);
  });
  drawButton("resume", WIDTH / 2 - 170, HEIGHT / 2 + 52, 340, 52, "▶  RESUME  (P)", null, true);
  drawButton("restart", WIDTH / 2 - 170, HEIGHT / 2 + 116, 340, 52, "↺  RESTART ROUTE  (R)", null, false);
}

function drawFinishedScreen() {
  game.buttons = [];
  const mission = game.mission;
  const landed = mission.outcome === "landed";
  ctx.fillStyle = "rgba(10,14,26,0.42)";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const x = WIDTH / 2 - 300;
  const y = 92;
  const w = 600;
  const h = 520;
  fillRoundedPanel(ctx, x, y, w, h, 20, "rgba(16,22,38,0.93)", landed ? "#8dffb0" : "#ff6a55");
  const headlines = {
    landed: "MAIL DELIVERED!",
    crashed: "DOWN IN THE ARCHIPELAGO",
    timeout: "OUT OF LIGHT",
    hull: "THE HULL GAVE UP",
  };
  panelTitle(headlines[mission.outcome] || "FLIGHT OVER", x + 36, y + 52, 36, landed ? "#8dffb0" : "#ff9a8a");
  const reasons = {
    "off-strip": "You touched down beside the strip. The goats were impressed; the postmaster was not.",
    sideways: "You arrived across the runway instead of along it.",
    "too-hard": "Too fast, too steep — the little plane folded a gear leg.",
    terrain: "The island rose to meet you.",
    sea: "A very wet landing, even by archipelago standards.",
    hull: "Storm damage finally shook something important loose.",
  };
  if (!landed && game.finishSummary && reasons[game.finishSummary.reason]) {
    bodyText(reasons[game.finishSummary.reason], x + 36, y + 92, 14.5, "#e8d9ba", "left", 500);
  }
  const rating = missionRating(mission, plane.hull);
  if (landed) {
    let stars = "";
    for (let i = 0; i < 3; i += 1) stars += i < rating.stars ? "★" : "☆";
    bodyText(stars, x + 36, y + 104, 40, "#ffd166");
    bodyText(`Rank: ${rating.title}`, x + 190, y + 106, 19, "#ffffff");
  }
  const rows = [
    ["Rings threaded", `${mission.rings.filter((r) => r.taken).length} / ${mission.rings.length}`],
    ["Parcels collected", `${mission.parcelsDone} / ${mission.parcelsTotal}`],
    ["Storm skims", String(mission.nearMisses)],
    ["Best combo", `×${mission.bestCombo}`],
    ["Flight time", formatClock(mission.elapsed)],
    ["Hull remaining", `${Math.max(0, Math.round(plane.hull))}%`],
  ];
  if (landed && game.finishSummary) {
    rows.push(["Landing points", formatInt(game.finishSummary.landingPoints)]);
    rows.push(["Hull bonus", formatInt(game.finishSummary.hullBonus)]);
    rows.push(["Time bonus", formatInt(game.finishSummary.timeBonus)]);
  }
  rows.forEach(([name, value], i) => {
    const ry = y + 152 + i * 30;
    bodyText(name, x + 36, ry, 15.5, "#cdbb96", "left", 500);
    bodyText(value, x + w - 36, ry, 16, "#ffffff", "right");
  });
  const scoreY = y + 152 + rows.length * 30 + 16;
  bodyText("FINAL SCORE", x + 36, scoreY, 15, "#ffb454");
  bodyText(formatInt(mission.score), x + w - 36, scoreY, 30, "#ffd166", "right");
  drawButton("again", x + 36, y + h - 78, 252, 54, "↺  FLY AGAIN  (R)", null, true);
  drawButton("title", x + w - 288, y + h - 78, 252, 54, "⌂  ROUTES  (Esc)", null, false);
}

// ------------------------------------------------------------- title autopilot
function updateTitleAutopilot(dt) {
  // A lazy scenic circuit so the title screen is a living postcard:
  // around the lighthouse, past the volcano, home over the terraces.
  const t = game.time * 0.045;
  const cx = Math.sin(t) * 2600;
  const cy = 700 + Math.cos(t * 0.83) * 2400;
  const nextT = t + 0.02;
  const nx = Math.sin(nextT) * 2600;
  const ny = 700 + Math.cos(nextT * 0.83) * 2400;
  const wantedHeading = Math.atan2(nx - cx, ny - cy);
  plane.roll = damp(plane.roll, clamp(wrapAngle(wantedHeading - plane.heading) * 1.6, -0.62, 0.62), 1.6, dt);
  plane.heading = damp(plane.heading, plane.heading + wrapAngle(wantedHeading - plane.heading), 0.9, dt);
  plane.x = cx;
  plane.y = cy;
  plane.z = 690 + Math.sin(game.time * 0.21) * 130;
  plane.pitch = Math.cos(game.time * 0.21) * 0.05;
  plane.speedKnots = 116;
  plane.throttle = 0.68;
  plane.propPhase += dt * 44;
  plane.rudder = plane.roll;
  emitFlightParticles(dt, { vx: 0, vy: 0 });
}

// -------------------------------------------------------------------- input
function handleUiInput() {
  for (const click of input.clicks) {
    const button = game.buttons.find((b) =>
      click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h);
    if (!button) continue;
    playUiClick(audio);
    if (button.id.startsWith("route-")) {
      game.routeIndex = Number(button.id.split("-")[1]);
      game.palette = skyPalette(ROUTES[game.routeIndex].sky);
      game.rings = buildRoute(ROUTES[game.routeIndex], world);
    } else if (button.id === "start") startRoute(game.routeIndex);
    else if (button.id === "resume") game.mode = "flying";
    else if (button.id === "restart" || button.id === "again") startRoute(game.routeIndex);
    else if (button.id === "title") toTitle();
  }
  if (game.mode === "title") {
    if (wasPressed(input, "Digit1")) selectRoute(0);
    if (wasPressed(input, "Digit2")) selectRoute(1);
    if (wasPressed(input, "Digit3")) selectRoute(2);
    if (wasPressed(input, "Enter")) startRoute(game.routeIndex);
  } else if (game.mode === "flying") {
    if (wasPressed(input, "KeyP") || wasPressed(input, "Escape")) game.mode = "paused";
    if (wasPressed(input, "KeyR")) startRoute(game.routeIndex);
    if (wasPressed(input, "KeyC")) {
      game.cameraMode = game.cameraMode === "chase" ? "cockpit" : "chase";
      addPopup(game.cameraMode === "cockpit" ? "COCKPIT CAMERA" : "CHASE CAMERA", WIDTH / 2, 250, 18, "#7fe3ff");
    }
  } else if (game.mode === "paused") {
    if (wasPressed(input, "KeyP") || wasPressed(input, "Escape") || wasPressed(input, "Enter")) game.mode = "flying";
    if (wasPressed(input, "KeyR")) startRoute(game.routeIndex);
  } else if (game.mode === "finished") {
    if (wasPressed(input, "KeyR") || wasPressed(input, "Enter")) startRoute(game.routeIndex);
    if (wasPressed(input, "Escape")) toTitle();
  }
  if (wasPressed(input, "KeyM")) {
    setMuted(audio, !audio.muted);
    addPopup(audio.muted ? "SOUND OFF" : "SOUND ON", WIDTH / 2, 250, 18, "#7fe3ff");
  }
}

function selectRoute(index) {
  game.routeIndex = index;
  game.palette = skyPalette(ROUTES[index].sky);
  game.rings = buildRoute(ROUTES[index], world);
  playUiClick(audio);
}

function toTitle() {
  game.mode = "title";
  game.mission = null;
  game.palette = skyPalette(ROUTES[game.routeIndex].sky);
  game.rings = buildRoute(ROUTES[game.routeIndex], world);
  plane.hull = 100;
  game.cameraMode = "chase";
}

// ------------------------------------------------------- screenshot scenes
// ?shot=1..4 freezes a composed, honest moment of the real game so the
// entry screenshots are renders of this exact code, never mock-ups.
function setupShotScene(shot) {
  game.shot = shot;
  game.time = 14.25;
  if (shot === 4) {
    game.routeIndex = 0;
    toTitle();
    game.time = 14.25;
    updateTitleAutopilot(0.016);
    // Park the postcard circuit at its prettiest heading: lighthouse ahead.
    plane.x = 1750; plane.y = 250; plane.z = 720;
    plane.heading = 0.62; plane.roll = -0.34; plane.pitch = 0.03;
    plane.rudder = -0.4;
    return;
  }
  if (shot === 1) {
    startRoute(0);
    const ring = game.rings[2];
    game.mission.nextIndex = 2;
    game.rings[0].taken = true;
    game.rings[1].taken = true;
    game.mission.score = 1750;
    game.mission.combo = 3;
    game.mission.timeLeft = 241;
    game.mission.parcelsDone = 1;
    // Offset to port so the live ring sits clear of the nose, upper right.
    plane.x = ring.x - Math.sin(ring.heading) * 920 - Math.cos(ring.heading) * 300;
    plane.y = ring.y - Math.cos(ring.heading) * 920 + Math.sin(ring.heading) * 300;
    plane.z = ring.z + 110;
    plane.heading = Math.atan2(ring.x - plane.x, ring.y - plane.y) - 0.34;
    plane.roll = -0.2;
    plane.pitch = 0.02;
    plane.speedKnots = 124;
    plane.throttle = 0.72;
    plane.hull = 96;
    game.popups = [{ text: "RING +750", x: WIDTH / 2, y: 238, size: 26, colour: "#ffd166", age: 0.4, ttl: 2.4 }];
  } else if (shot === 2) {
    startRoute(0);
    game.rings.forEach((ring) => { ring.taken = true; });
    game.mission.nextIndex = game.rings.length;
    game.mission.landing = true;
    game.mission.score = 6420;
    game.mission.combo = 5;
    game.mission.timeLeft = 96;
    game.mission.parcelsDone = 2;
    const ends = runwayEnds();
    plane.x = ends.threshold.x - ends.dx * 540;
    plane.y = ends.threshold.y - ends.dy * 540;
    plane.z = 128;
    plane.heading = RUNWAY.heading + 0.03;
    plane.roll = 0.06;
    plane.pitch = -0.045;
    plane.verticalSpeed = -3.2;
    plane.speedKnots = 86;
    plane.throttle = 0.34;
    plane.hull = 88;
    game.cameraMode = "cockpit";
  } else if (shot === 3) {
    startRoute(1);
    const ring = game.rings[5];
    game.mission.nextIndex = 5;
    game.rings.forEach((r, i) => { r.taken = i < 5; });
    game.mission.score = 4380;
    game.mission.combo = 4;
    game.mission.timeLeft = 218;
    game.mission.parcelsDone = 2;
    plane.x = ring.x - Math.sin(ring.heading) * 980 - Math.cos(ring.heading) * 260;
    plane.y = ring.y - Math.cos(ring.heading) * 980 + Math.sin(ring.heading) * 260;
    plane.z = ring.z + 170;
    plane.heading = Math.atan2(ring.x - plane.x, ring.y - plane.y) - 0.3;
    plane.roll = 0.3;
    plane.pitch = 0.02;
    plane.speedKnots = 138;
    plane.throttle = 0.8;
    plane.hull = 74;
    // A storm cell brooding off the starboard wing.
    world.storms[0].x = plane.x + Math.cos(plane.heading) * 2500 + Math.sin(plane.heading) * 3400;
    world.storms[0].y = plane.y - Math.sin(plane.heading) * 2500 + Math.cos(plane.heading) * 3400;
    world.storms[0].z = plane.z + 120;
  }
  plane.propPhase = 0.7;
  plane.rudder = plane.roll;
  game.hintTimer = 0;
  if (shot !== 1) game.popups = [];
  // Keep the composed frame clear of a cloud parked on the lens; distant
  // clouds stay, only the ones crowding the camera drift away.
  for (const cloud of [...world.clouds, ...world.lowClouds]) {
    if (Math.hypot(cloud.x - plane.x, cloud.y - plane.y) < 1900) {
      cloud.x += Math.sin(plane.heading + 2.2) * 3400;
      cloud.y += Math.cos(plane.heading + 2.2) * 3400;
    }
  }
  // Pre-roll a contrail so the frozen frame still shows motion.
  for (let i = 0; i < 46; i += 1) {
    const back = i * 13;
    for (const side of [-1, 1]) {
      spawnContrailPuff(particles,
        plane.x - Math.sin(plane.heading) * back + Math.cos(plane.heading) * side * 13,
        plane.y - Math.cos(plane.heading) * back - Math.sin(plane.heading) * side * 13,
        plane.z - 1.5 - i * 0.14, 0, 0, 0);
      const puff = particles.list[particles.list.length - 1];
      puff.life = i * 0.05;
      puff.size = 3.2 + i * 0.36;
    }
  }
}

// --------------------------------------------------------------------- loop
let lastTimestamp = null;

function frame(timestamp) {
  requestAnimationFrame(frame);
  if (lastTimestamp === null) lastTimestamp = timestamp;
  let dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
  lastTimestamp = timestamp;
  if (game.shot) dt = 0; // frozen composition for screenshots

  if (dt > 0) {
    game.time += dt;
    handleUiInput();
    updateAmbientWorld(dt);
    if (game.mode === "title") {
      updateTitleAutopilot(dt);
    } else if (game.mode === "flying") {
      const controls = readFlightControls(input, WIDTH, HEIGHT);
      updateFlight(dt, controls);
      tickMissionClock(game.mission, dt);
      checkObjectives();
      checkHazards(dt);
      if (game.mission.finished && game.mode === "flying") game.mode = "finished";
      game.hintTimer = Math.max(0, game.hintTimer - dt);
    }
    const wind = game.mission ? windVector(game.mission.route, game.time) : { vx: 0, vy: 0 };
    updateParticles(particles, dt, wind.vx, wind.vy);
    for (const popup of game.popups) popup.age += dt;
    game.popups = game.popups.filter((popup) => popup.age < popup.ttl);
    updateEngineSound(audio, plane.throttle, plane.speedKnots, plane.boost,
      game.mode === "flying" || game.mode === "title");
    endInputFrame(input);
  }

  drawWorld();
  if (game.mode === "title") {
    drawTitleScreen();
    drawFloatingScore(ctx, game.popups);
  } else {
    drawHud();
    if (game.mode === "paused") drawPauseScreen();
    if (game.mode === "finished") drawFinishedScreen();
  }
}

// --------------------------------------------------------------------- boot
const shotParam = new URLSearchParams(window.location.search).get("shot");
game.rings = buildRoute(ROUTES[0], world);
if (shotParam && ["1", "2", "3", "4"].includes(shotParam)) {
  setupShotScene(Number(shotParam));
} else {
  toTitle();
}
bootNote.remove();
requestAnimationFrame(frame);
