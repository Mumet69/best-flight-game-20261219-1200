// Heads-up display and instrument panel: altitude, speed and heading tapes,
// lit gauges, a moving-map, mission card, menu and debrief screens.

import { ROUTES, CONTROLS_HELP, gradeForScore } from "./config.js";
import { angleDeltaDeg, bearingToDeg } from "./aircraft.js";

const PANEL = "rgba(13,24,38,0.82)";
const INK = "#f4f8fb";
const GOLD = "#ffd166";
const TEAL = "#2ee6c8";

function roundedPanel(ctx, x, y, w, h, radius = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,209,102,0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 12, colour = "#a9c4d6", align = "left", weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function drawCompassTape(ctx, view, plane) {
  const w = Math.min(520, view.width * 0.44);
  const x = view.width / 2 - w / 2;
  const y = 14;
  roundedPanel(ctx, x, y, w, 44, 12);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, 36, 9);
  ctx.clip();
  const pxPerDeg = w / 110;
  for (let deg = -70; deg <= 70; deg += 5) {
    const heading = ((Math.round(plane.headingDeg / 5) * 5 + deg) % 360 + 360) % 360;
    const offset = angleDeltaDeg(plane.headingDeg, heading);
    const tx = view.width / 2 + offset * pxPerDeg;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? GOLD : "rgba(220,238,248,0.65)";
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + 8);
    ctx.lineTo(tx, y + (major ? 22 : 16));
    ctx.stroke();
    if (major) {
      const names = { 0: "N", 30: "03", 60: "06", 90: "E", 120: "12", 150: "15", 180: "S", 210: "21", 240: "24", 270: "W", 300: "30", 330: "33" };
      label(ctx, names[heading] ?? String(heading / 10), tx, y + 37, 13, INK, "center", 800);
    }
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(view.width / 2 - 8, y + 2);
  ctx.lineTo(view.width / 2 + 8, y + 2);
  ctx.lineTo(view.width / 2, y + 13);
  ctx.closePath();
  ctx.fill();
  label(ctx, `HDG ${String(Math.round(plane.headingDeg)).padStart(3, "0")}°`,
    view.width / 2, y + 62, 13, GOLD, "center", 800);
}

function drawTape(ctx, x, y, h, value, step, unit, title, accent) {
  roundedPanel(ctx, x, y, 86, h, 12);
  label(ctx, title, x + 43, y + 20, 11, "#a9c4d6", "center", 800);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 26, 76, h - 62, 8);
  ctx.clip();
  const pxPerUnit = (h - 70) / (step * 6);
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const tickValue = base + i * step;
    const ty = y + h / 2 - (tickValue - value) * pxPerUnit;
    ctx.strokeStyle = "rgba(220,238,248,0.7)";
    ctx.beginPath();
    ctx.moveTo(x + 12, ty);
    ctx.lineTo(x + 28, ty);
    ctx.stroke();
    label(ctx, String(Math.max(0, tickValue)), x + 68, ty + 4, 12, INK, "right", 700);
  }
  ctx.restore();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + h / 2);
  ctx.lineTo(x + 16, y + h / 2 - 9);
  ctx.lineTo(x + 16, y + h / 2 + 9);
  ctx.closePath();
  ctx.fill();
  roundedPanel(ctx, x + 10, y + h - 34, 66, 26, 7);
  label(ctx, `${Math.round(value)} ${unit}`, x + 43, y + h - 16, 14, GOLD, "center", 800);
}

function drawReticleAndTarget(ctx, view, state, projector) {
  const cx = view.width / 2;
  const cy = view.height * 0.46;
  ctx.save();
  ctx.strokeStyle = "rgba(244,248,251,0.92)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.stroke();
  for (const [dx, dy] of [[-34, 0], [34, 0], [0, -34], [0, 34]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 0.55, cy + dy * 0.55);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
  }
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();

  const target = state.targets[state.activeIndex];
  if (target && state.phase === "flying") {
    const p = projector?.project(target.x, target.z, target.altitudeFt || 700);
    const bearing = bearingToDeg(state.plane.x, state.plane.z, target.x, target.z);
    const delta = angleDeltaDeg(state.plane.headingDeg, bearing);
    const distM = Math.hypot(target.x - state.plane.x, target.z - state.plane.z);
    let mx = cx + Math.max(-view.width * 0.36, Math.min(view.width * 0.36, delta * 7));
    let my = cy - 74;
    if (p && Math.abs(delta) < 52 && p.y > 70 && p.y < view.height * 0.78) {
      mx = p.x;
      my = Math.max(84, p.y - Math.max(34, target.radiusM * p.scale) - 26);
    }
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.rotate(-Math.PI / 4);
    label(ctx, `${(distM / 1000).toFixed(1)} km`, 0, -20, 13, GOLD, "center", 800);
    if (Math.abs(delta) > 24) {
      label(ctx, delta > 0 ? "TURN →" : "← TURN", 0, 30, 12, INK, "center", 800);
    }
  }
  ctx.restore();
}

function gauge(ctx, cx, cy, radius, fraction, title, valueText, colour) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#0a1624";
  ctx.fill();
  ctx.strokeStyle = "rgba(190,220,240,0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const angle = Math.PI * 0.78 + (i / 10) * Math.PI * 1.44;
    const inner = radius * (i % 5 === 0 ? 0.72 : 0.82);
    ctx.strokeStyle = i > 8 ? "#ff7d6b" : "#cfe4f2";
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * radius * 0.92, cy + Math.sin(angle) * radius * 0.92);
    ctx.stroke();
  }
  const needleAngle = Math.PI * 0.78 + Math.min(1, Math.max(0, fraction)) * Math.PI * 1.44;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * radius * 0.78, cy + Math.sin(needleAngle) * radius * 0.78);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, title, cx, cy + radius + 15, 10, "#a9c4d6", "center", 800);
  label(ctx, valueText, cx, cy + radius * 0.52, 12, INK, "center", 800);
  ctx.restore();
}

function artificialHorizon(ctx, cx, cy, radius, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-plane.rollDeg * Math.PI) / 180);
  const pitchOffset = plane.pitchDeg * 1.7;
  ctx.fillStyle = "#3d7ea6";
  ctx.fillRect(-radius * 1.5, -radius * 1.5 + pitchOffset, radius * 3, radius * 1.5);
  ctx.fillStyle = "#8a5a33";
  ctx.fillRect(-radius * 1.5, pitchOffset, radius * 3, radius * 1.5);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-radius, pitchOffset);
  ctx.lineTo(radius, pitchOffset);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(190,220,240,0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.62, cy);
  ctx.lineTo(cx - radius * 0.2, cy);
  ctx.lineTo(cx - radius * 0.12, cy + radius * 0.14);
  ctx.moveTo(cx + radius * 0.62, cy);
  ctx.lineTo(cx + radius * 0.2, cy);
  ctx.lineTo(cx + radius * 0.12, cy + radius * 0.14);
  ctx.stroke();
  label(ctx, "ATTITUDE", cx, cy + radius + 15, 10, "#a9c4d6", "center", 800);
  ctx.restore();
}

function barMeter(ctx, x, y, w, fraction, title, colour) {
  label(ctx, title, x, y - 5, 10, "#a9c4d6", "left", 800);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, 10, 5);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(4, w * Math.min(1, Math.max(0, fraction))), 10, 5);
  ctx.fill();
}

function drawInstrumentPanel(ctx, view, state) {
  const plane = state.plane;
  const panelH = 132;
  const y = view.height - panelH - 12;
  const x = 14;
  const w = view.width - 28;
  roundedPanel(ctx, x, y, w, panelH, 18);
  const gy = y + 58;
  const r = 42;
  artificialHorizon(ctx, x + 82, gy, r, plane);
  gauge(ctx, x + 196, gy, r, plane.speedKnots / 210, "AIRSPEED", `${Math.round(plane.speedKnots)} kt`, TEAL);
  gauge(ctx, x + 310, gy, r, plane.altitudeFt / 5200, "ALTIMETER", `${Math.round(plane.altitudeFt)} ft`, GOLD);
  gauge(ctx, x + 424, gy, r, plane.throttle, "THROTTLE", `${Math.round(plane.throttle * 100)}%`, "#ff9e7d");
  const vsiFraction = 0.5 + Math.max(-2000, Math.min(2000, plane.verticalFpm)) / 4000;
  gauge(ctx, x + 538, gy, r, vsiFraction, "VERT SPEED", `${Math.round(plane.verticalFpm)} fpm`, "#8ecbff");

  const meterX = x + 618;
  const meterW = Math.min(190, w - 618 - 196);
  if (meterW > 90) {
    barMeter(ctx, meterX, y + 34, meterW, plane.fuel / 100, `FUEL ${Math.round(plane.fuel)}%`,
      plane.fuel < 22 ? "#ff7d6b" : "#7bf1a8");
    barMeter(ctx, meterX, y + 68, meterW, plane.hull / 100, `HULL ${Math.round(plane.hull)}%`,
      plane.hull < 40 ? "#ff7d6b" : TEAL);
    const lamps = [
      ["GEAR", plane.gearDown, "#7bf1a8"],
      ["FLAP", plane.flaps > 0, GOLD],
      ["BOOST", plane.boosting, "#ff9e7d"],
      ["STALL", plane.stalled, "#ff4d4d"],
    ];
    lamps.forEach(([name, on, colour], i) => {
      const lx = meterX + i * ((meterW + 8) / 4);
      ctx.beginPath();
      ctx.roundRect(lx, y + 92, (meterW - 18) / 4, 24, 7);
      ctx.fillStyle = on ? colour : "rgba(255,255,255,0.09)";
      ctx.fill();
      label(ctx, name, lx + (meterW - 18) / 8, y + 108, 10, on ? "#14202e" : "#7d97ab", "center", 900);
    });
  }
  drawMinimap(ctx, view.width - 176, y + 14, 148, 104, state);
}

function drawMinimap(ctx, x, y, w, h, state) {
  roundedPanel(ctx, x, y, w, h, 12);
  label(ctx, "SHATTERED COAST", x + w / 2, y + 16, 9, "#a9c4d6", "center", 800);
  const toMap = (wx, wz) => ({
    x: x + w / 2 + (wx / 9000) * w,
    y: y + h - 12 - ((wz + 1400) / 10200) * (h - 34),
  });
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 20, w - 10, h - 26, 8);
  ctx.clip();
  ctx.fillStyle = "#174a6e";
  ctx.fillRect(x, y, w, h);
  const islands = [[0, 900, 25], [-2100, 2600, 19], [1900, 3000, 21], [-900, 5200, 23],
    [2600, 5200, 25], [400, 7600, 28], [-3200, 700, 15], [3400, 900, 16]];
  ctx.fillStyle = "#4c8a52";
  for (const [ix, iz, ir] of islands) {
    const p = toMap(ix, iz);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, ir * 0.66, ir * 0.48, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const runway = toMap(0, 0);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(runway.x, runway.y - 8);
  ctx.lineTo(runway.x, runway.y + 8);
  ctx.stroke();
  state.targets.forEach((target, i) => {
    const p = toMap(target.x, target.z);
    ctx.beginPath();
    ctx.arc(p.x, p.y, i === state.activeIndex ? 5 : 3.4, 0, Math.PI * 2);
    ctx.fillStyle = target.done ? "#7bf1a8" : i === state.activeIndex ? GOLD : "#d9ecf7";
    ctx.fill();
  });
  const planeP = toMap(state.plane.x, state.plane.z);
  ctx.save();
  ctx.translate(planeP.x, planeP.y);
  ctx.rotate((state.plane.headingDeg * Math.PI) / 180);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawMissionCard(ctx, view, state) {
  const route = state.route;
  const x = 16;
  const y = 16;
  const w = 336;
  roundedPanel(ctx, x, y, w, 104, 16);
  ctx.fillStyle = route.accent;
  ctx.fillRect(x, y, 7, 104);
  label(ctx, route.title, x + 20, y + 30, 19, INK, "left", 900);
  label(ctx, route.subtitle, x + 20, y + 52, 11.5, "#c4d9e8", "left", 600);
  const done = state.targets.filter((t) => t.done).length;
  const objective = route.goal === "landing"
    ? "Land on Home Field runway"
    : `${done} / ${route.targetCount} ${route.goal} complete`;
  label(ctx, objective, x + 20, y + 76, 14, route.accent, "left", 800);
  for (let i = 0; i < route.targetCount; i++) {
    ctx.beginPath();
    ctx.arc(x + 24 + i * 24, y + 92, 7, 0, Math.PI * 2);
    ctx.fillStyle = state.targets[i]?.done ? "#7bf1a8" : i === state.activeIndex ? GOLD : "rgba(255,255,255,0.22)";
    ctx.fill();
  }
  const sx = view.width - 250;
  roundedPanel(ctx, sx, 16, 234, 76, 16);
  label(ctx, "SCORE", sx + 18, 42, 11, "#a9c4d6", "left", 800);
  label(ctx, state.score.toLocaleString("en-US"), sx + 18, 72, 27, GOLD, "left", 900);
  label(ctx, formatClock(state.elapsed), sx + 216, 46, 20, INK, "right", 800);
  label(ctx, `par ${formatClock(route.parSeconds)}`, sx + 216, 68, 11, "#a9c4d6", "right", 700);
  if (state.combo > 1) {
    label(ctx, `COMBO ×${state.combo}`, sx + 216, 108, 14, TEAL, "right", 900);
  }
}

function drawWarnings(ctx, view, state) {
  const plane = state.plane;
  const warnings = [];
  if (plane.stalled) warnings.push("STALL — NOSE DOWN, ADD POWER");
  if (plane.fuel < 22 && plane.fuel > 0) warnings.push("LOW FUEL — LAND SOON");
  if (plane.fuel <= 0) warnings.push("FUEL EMPTY — GLIDE TO THE RUNWAY");
  if (plane.hull < 40) warnings.push("HULL DAMAGE CRITICAL");
  if (state.route.goal === "landing" && !plane.gearDown && plane.altitudeFt < 900) {
    warnings.push("GEAR UP — PRESS G");
  }
  warnings.slice(0, 2).forEach((text, i) => {
    const w = 430;
    const x = view.width / 2 - w / 2;
    const y = 104 + i * 40;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 32, 9);
    ctx.fillStyle = Math.sin(state.elapsed * 7) > -0.2 ? "rgba(154,38,30,0.88)" : "rgba(90,22,18,0.88)";
    ctx.fill();
    label(ctx, text, view.width / 2, y + 21, 14, "#ffffff", "center", 900);
  });
  if (state.toast && state.elapsed < state.toast.until) {
    const w = Math.min(520, view.width * 0.52);
    const x = view.width / 2 - w / 2;
    const y = view.height * 0.532;
    roundedPanel(ctx, x, y, w, 42, 14);
    label(ctx, state.toast.text, view.width / 2, y + 28, 16, GOLD, "center", 900);
  }
}

export function drawHud(ctx, view, state, projector) {
  drawCompassTape(ctx, view, state.plane);
  const tapeH = Math.min(300, view.height * 0.42);
  const tapeY = view.height * 0.24;
  drawTape(ctx, 16, tapeY, tapeH, state.plane.speedKnots, 20, "kt", "SPEED", TEAL);
  drawTape(ctx, view.width - 102, tapeY, tapeH, state.plane.altitudeFt, 500, "ft", "ALTITUDE", GOLD);
  drawReticleAndTarget(ctx, view, state, projector);
  drawMissionCard(ctx, view, state);
  drawWarnings(ctx, view, state);
  drawInstrumentPanel(ctx, view, state);
}

export function drawMenu(ctx, view, state) {
  ctx.save();
  const shade = ctx.createLinearGradient(0, 0, 0, view.height);
  shade.addColorStop(0, "rgba(10,18,36,0.34)");
  shade.addColorStop(0.62, "rgba(10,18,36,0.08)");
  shade.addColorStop(1, "rgba(10,18,36,0.58)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, view.width, view.height);

  label(ctx, "AURORA SKIMMER", view.width / 2, 92, 58, "#ffffff", "center", 900);
  label(ctx, "DAWN PATROL OVER THE SHATTERED COAST", view.width / 2, 126, 17, GOLD, "center", 800);
  label(ctx, "Four sorties. One little twin. Fuel, hull and pride on the line.",
    view.width / 2, 154, 15, "#e6f0f7", "center", 600);

  const cardW = Math.min(272, (view.width - 110) / 4);
  const cardH = 196;
  const startX = view.width / 2 - (cardW * 4 + 54) / 2;
  const y = view.height - cardH - 118;
  state.routeCards = ROUTES.map((route, i) => {
    const x = startX + i * (cardW + 18);
    const selected = i === state.selectedRoute;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 18);
    ctx.fillStyle = selected ? "rgba(20,42,64,0.94)" : "rgba(13,24,38,0.82)";
    ctx.fill();
    ctx.strokeStyle = selected ? route.accent : "rgba(190,220,240,0.4)";
    ctx.lineWidth = selected ? 3.5 : 1.5;
    ctx.stroke();
    ctx.fillStyle = route.accent;
    ctx.fillRect(x, y, cardW, 8);
    label(ctx, `ROUTE ${route.key}`, x + 18, y + 38, 12, route.accent, "left", 900);
    label(ctx, route.title, x + 18, y + 68, 21, INK, "left", 900);
    wrapText(ctx, route.subtitle, x + 18, y + 94, cardW - 36, 17, 13, "#c4d9e8");
    wrapText(ctx, route.briefing, x + 18, y + 140, cardW - 36, 16, 12, "#93b2c7");
    label(ctx, `par ${formatClock(route.parSeconds)} · wind ${route.windKnots} kt`,
      x + 18, y + cardH - 16, 11, GOLD, "left", 800);
    return { x, y, w: cardW, h: cardH, index: i };
  });

  label(ctx, "Press 1–4 or click a route, then ENTER to take off",
    view.width / 2, view.height - 78, 17, "#ffffff", "center", 800);
  const help = CONTROLS_HELP.map(([key, what]) => `${key} ${what}`).join("   ·   ");
  label(ctx, help, view.width / 2, view.height - 48, 10.5, "#c4d9e8", "center", 600);
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, size, colour) {
  ctx.fillStyle = colour;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = "left";
  const words = text.split(" ");
  let line = "";
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

export function drawDebrief(ctx, view, state) {
  ctx.save();
  ctx.fillStyle = "rgba(8,15,28,0.62)";
  ctx.fillRect(0, 0, view.width, view.height);
  const w = 560;
  const h = 430;
  const x = view.width / 2 - w / 2;
  const y = view.height / 2 - h / 2;
  roundedPanel(ctx, x, y, w, h, 22);
  const won = state.phase === "complete";
  label(ctx, won ? "SORTIE COMPLETE" : "SKIMMER DOWN", view.width / 2, y + 62, 34,
    won ? "#7bf1a8" : "#ff9e7d", "center", 900);
  label(ctx, state.route.title, view.width / 2, y + 94, 15, GOLD, "center", 800);
  ctx.beginPath();
  ctx.arc(view.width / 2, y + 172, 52, 0, Math.PI * 2);
  ctx.fillStyle = won ? "rgba(123,241,168,0.16)" : "rgba(255,125,107,0.16)";
  ctx.fill();
  ctx.strokeStyle = won ? "#7bf1a8" : "#ff7d6b";
  ctx.lineWidth = 3;
  ctx.stroke();
  label(ctx, gradeForScore(state.score), view.width / 2, y + 192, 56, INK, "center", 900);
  const rows = [
    ["Final score", state.score.toLocaleString("en-US")],
    ["Objectives", `${state.targets.filter((t) => t.done).length} / ${state.route.targetCount}`],
    ["Time", `${formatClock(state.elapsed)}  (par ${formatClock(state.route.parSeconds)})`],
    ["Fuel remaining", `${Math.round(state.plane.fuel)}%`],
    ["Hull remaining", `${Math.round(state.plane.hull)}%`],
    ["Best combo", `×${state.bestCombo}`],
  ];
  rows.forEach(([name, value], i) => {
    const ry = y + 258 + i * 27;
    label(ctx, name, x + 92, ry, 14, "#a9c4d6", "left", 700);
    label(ctx, value, x + w - 92, ry, 14, INK, "right", 800);
  });
  label(ctx, "ENTER fly it again · ESC route board", view.width / 2, y + h - 24, 14, GOLD, "center", 800);
  ctx.restore();
}

export function drawPause(ctx, view) {
  ctx.save();
  ctx.fillStyle = "rgba(8,15,28,0.55)";
  ctx.fillRect(0, 0, view.width, view.height);
  label(ctx, "PAUSED", view.width / 2, view.height / 2 - 8, 44, "#ffffff", "center", 900);
  label(ctx, "P resume · R restart · ESC route board", view.width / 2, view.height / 2 + 34, 15, GOLD, "center", 700);
  ctx.restore();
}
