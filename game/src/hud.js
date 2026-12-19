// hud.js — the lit instrument overlay: compass tape across the top, speed
// and altitude tapes at the edges, mission card, minimap, artificial
// horizon, throttle and hull bars, target arrow and warning banners.
// Everything is drawn in screen space after the world, in amber-on-ink so
// it stays readable against bright sea and dark storm alike.

import { clamp, wrapAngle, headingDegrees, compassPoint, formatClock, formatInt, fillRoundedPanel, TAU } from "./util.js";
import { RUNWAY, WORLD_RADIUS } from "./world.js";

const PANEL = "rgba(16,22,38,0.68)";
const PANEL_EDGE = "rgba(255,180,84,0.55)";
const AMBER = "#ffb454";
const CREAM = "#f7ecd4";
const CYAN = "#7fe3ff";
const GREEN = "#8dffb0";
const RED = "#ff6a55";

function label(ctx, text, x, y, size, colour, align = "left", weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", "Trebuchet MS", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

// ------------------------------------------------------------- compass tape
export function drawCompassTape(ctx, width, headingRad) {
  const w = 460;
  const x = width / 2 - w / 2;
  const y = 14;
  const h = 46;
  fillRoundedPanel(ctx, x, y, w, h, 10, PANEL, PANEL_EDGE);
  const heading = headingDegrees(headingRad);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 6, y + 4, w - 12, h - 8);
  ctx.clip();
  const pxPerDeg = 3.4;
  for (let deg = -70; deg <= 70; deg += 5) {
    const cardDeg = Math.round((heading + deg) / 5) * 5;
    const offset = ((cardDeg - heading + 540) % 360) - 180;
    const tx = width / 2 + offset * pxPerDeg;
    if (tx < x + 8 || tx > x + w - 8) continue;
    const shown = ((cardDeg % 360) + 360) % 360;
    const major = shown % 30 === 0;
    ctx.strokeStyle = major ? AMBER : "rgba(247,236,212,0.55)";
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(tx, y + h - 6);
    ctx.lineTo(tx, y + h - (major ? 17 : 11));
    ctx.stroke();
    if (major) {
      const text = shown % 90 === 0 ? compassPoint(shown) : String(shown / 10).padStart(2, "0");
      label(ctx, text, tx, y + 15, shown % 90 === 0 ? 17 : 13, shown % 90 === 0 ? "#ffd166" : CREAM, "center");
    }
  }
  ctx.restore();
  // Centre lubber line and the numeric heading readout.
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, y + h + 2);
  ctx.lineTo(width / 2 + 8, y + h + 2);
  ctx.lineTo(width / 2, y + h - 8);
  ctx.closePath();
  ctx.fill();
  fillRoundedPanel(ctx, width / 2 - 52, y + h + 8, 104, 30, 8, PANEL, PANEL_EDGE);
  label(ctx, `HDG ${String(Math.round(heading)).padStart(3, "0")}° ${compassPoint(heading)}`,
    width / 2, y + h + 24, 16, CREAM, "center");
}

// ------------------------------------------------------------------- tapes
function drawTape(ctx, x, y, w, h, value, step, unit, title, accent, dangerBelow) {
  fillRoundedPanel(ctx, x, y, w, h, 10, PANEL, PANEL_EDGE);
  label(ctx, title, x + w / 2, y + 17, 12, accent, "center");
  const centreY = y + h / 2 + 8;
  const pxPerUnit = (h - 90) / (step * 6);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, y + 30, w - 8, h - 62);
  ctx.clip();
  const first = Math.floor((value - step * 3.4) / step) * step;
  for (let v = first; v <= value + step * 3.4; v += step) {
    if (v < 0) continue;
    const ty = centreY - (v - value) * pxPerUnit;
    const major = Math.round(v / step) % 2 === 0;
    ctx.strokeStyle = dangerBelow !== null && v < dangerBelow ? RED : "rgba(247,236,212,0.75)";
    ctx.lineWidth = major ? 2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x + w - (major ? 20 : 13), ty);
    ctx.lineTo(x + w - 6, ty);
    ctx.stroke();
    if (major && Math.abs(ty - centreY) > 30) label(ctx, formatInt(v), x + 9, ty, 13, CREAM, "left", 600);
  }
  ctx.restore();
  // Current value window with a pointer.
  fillRoundedPanel(ctx, x + 5, centreY - 19, w - 10, 38, 7, "rgba(10,14,26,0.92)", accent);
  label(ctx, formatInt(value), x + w / 2, centreY - 2, 21, "#ffffff", "center");
  label(ctx, unit, x + w / 2, centreY + 13, 10, accent, "center");
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(x + w + 1, centreY - 7);
  ctx.lineTo(x + w + 11, centreY);
  ctx.lineTo(x + w + 1, centreY + 7);
  ctx.closePath();
  ctx.fill();
}

export function drawSpeedTape(ctx, height, speedKnots) {
  drawTape(ctx, 16, height / 2 - 126, 92, 296, speedKnots, 10, "KNOTS", "AIRSPEED", CYAN, 55);
}

export function drawAltitudeTape(ctx, width, height, altitudeFt, verticalFpm) {
  drawTape(ctx, width - 108, height / 2 - 126, 92, 296, altitudeFt, 200, "FEET", "ALTITUDE", AMBER, null);
  // Vertical-speed readout tucked under the altitude tape.
  const x = width - 108;
  const y = height / 2 + 180;
  fillRoundedPanel(ctx, x, y, 92, 40, 9, PANEL, PANEL_EDGE);
  const arrow = verticalFpm > 60 ? "▲" : verticalFpm < -60 ? "▼" : "●";
  const colour = verticalFpm < -900 ? RED : CREAM;
  label(ctx, `${arrow} ${formatInt(Math.abs(verticalFpm))}`, x + 46, y + 14, 15, colour, "center");
  label(ctx, "FT / MIN", x + 46, y + 30, 9.5, AMBER, "center");
}

// -------------------------------------------------------------- mission card
export function drawMissionCard(ctx, mission) {
  const x = 16;
  const y = 14;
  const w = 336;
  const h = 132;
  fillRoundedPanel(ctx, x, y, w, h, 12, PANEL, PANEL_EDGE);
  label(ctx, mission.routeName.toUpperCase(), x + 16, y + 22, 13, AMBER);
  label(ctx, mission.objective, x + 16, y + 46, 17.5, "#ffffff");
  // Ring progress pips.
  const total = mission.ringsTotal;
  const pipW = Math.min(20, (w - 40) / Math.max(total, 1));
  for (let i = 0; i < total; i += 1) {
    const px = x + 16 + i * pipW;
    ctx.beginPath();
    ctx.arc(px + pipW / 2 - 2, y + 72, Math.min(7, pipW / 2 - 1.5), 0, TAU);
    if (i < mission.ringsDone) {
      ctx.fillStyle = GREEN;
      ctx.fill();
    } else if (i === mission.ringsDone && !mission.landing) {
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2.6;
      ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(247,236,212,0.4)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  label(ctx, `SCORE ${formatInt(mission.score)}`, x + 16, y + 102, 16.5, CREAM);
  if (mission.combo > 1) {
    const pulse = 1 + Math.sin(mission.time * 6) * 0.06;
    ctx.save();
    ctx.translate(x + 158, y + 102);
    ctx.scale(pulse, pulse);
    label(ctx, `COMBO ×${mission.combo}`, 0, 0, 15, "#ffd166");
    ctx.restore();
  }
  const timeColour = mission.timeLeft < 45 ? RED : CREAM;
  label(ctx, `⏱ ${formatClock(mission.timeLeft)}`, x + w - 16, y + 102, 17, timeColour, "right");
  if (mission.parcelsTotal > 0) {
    label(ctx, `★ parcels ${mission.parcelsDone}/${mission.parcelsTotal}`, x + w - 16, y + 72, 12.5, "#ffb98a", "right", 600);
  }
}

// ------------------------------------------------------------------ minimap
export function drawMinimap(ctx, width, height, world, plane, rings, nextIndex) {
  const size = 178;
  const x = width - size - 16;
  const y = 14;
  fillRoundedPanel(ctx, x, y, size, size + 26, 12, PANEL, PANEL_EDGE);
  label(ctx, "SUNDARA CHART", x + size / 2, y + 15, 11.5, AMBER, "center");
  const mapX = x + 9;
  const mapY = y + 26;
  const mapS = size - 18;
  const toMap = (wx, wy) => ({
    mx: mapX + mapS / 2 + (wx / WORLD_RADIUS) * (mapS / 2),
    my: mapY + mapS / 2 - (wy / WORLD_RADIUS) * (mapS / 2),
  });
  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX, mapY, mapS, mapS);
  ctx.clip();
  const seaGrad = ctx.createLinearGradient(mapX, mapY, mapX, mapY + mapS);
  seaGrad.addColorStop(0, "#2c5d84");
  seaGrad.addColorStop(1, "#1b3c5c");
  ctx.fillStyle = seaGrad;
  ctx.fillRect(mapX, mapY, mapS, mapS);
  // Range rings and cardinal ticks.
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 1;
  for (const frac of [0.33, 0.66, 1]) {
    ctx.beginPath();
    ctx.arc(mapX + mapS / 2, mapY + mapS / 2, (mapS / 2) * frac, 0, TAU);
    ctx.stroke();
  }
  label(ctx, "N", mapX + mapS / 2, mapY + 10, 11, "#ffd166", "center");
  for (const island of world.islands) {
    const p = toMap(island.x, island.y);
    const rx = (island.rx / WORLD_RADIUS) * (mapS / 2);
    const ry = (island.ry / WORLD_RADIUS) * (mapS / 2);
    ctx.fillStyle = island.kind === "volcano" ? "#8a6a52" : "#4d9a5f";
    ctx.beginPath();
    ctx.ellipse(p.mx, p.my, Math.max(rx, 1.6), Math.max(ry, 1.6), 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(242,212,146,0.8)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  for (const cell of world.storms) {
    const p = toMap(cell.x, cell.y);
    const r = (cell.radius / WORLD_RADIUS) * (mapS / 2);
    ctx.fillStyle = "rgba(70,84,110,0.55)";
    ctx.beginPath();
    ctx.arc(p.mx, p.my, r, 0, TAU);
    ctx.fill();
    label(ctx, "ϟ", p.mx, p.my, 13, "#ffe9a8", "center");
  }
  // Route line through the remaining rings to the strip.
  ctx.strokeStyle = "rgba(255,209,102,0.65)";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  const start = toMap(plane.x, plane.y);
  ctx.moveTo(start.mx, start.my);
  for (let i = nextIndex; i < rings.length; i += 1) {
    const p = toMap(rings[i].x, rings[i].y);
    ctx.lineTo(p.mx, p.my);
  }
  const strip = toMap(RUNWAY.x, RUNWAY.y);
  ctx.lineTo(strip.mx, strip.my);
  ctx.stroke();
  ctx.setLineDash([]);
  rings.forEach((ring, i) => {
    const p = toMap(ring.x, ring.y);
    ctx.beginPath();
    ctx.arc(p.mx, p.my, i === nextIndex ? 5 : 3.4, 0, TAU);
    ctx.fillStyle = ring.taken ? GREEN : i === nextIndex ? "#ffd166" : CYAN;
    ctx.fill();
    if (i === nextIndex) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  });
  // Runway glyph.
  ctx.save();
  ctx.translate(strip.mx, strip.my);
  ctx.rotate(RUNWAY.heading);
  ctx.fillStyle = "#f4f1e6";
  ctx.fillRect(-2, -8, 4, 16);
  ctx.restore();
  label(ctx, "36", strip.mx + 10, strip.my, 10, "#ffffff", "left");
  // The plane, as a little amber arrow with a heading whisker.
  const pp = toMap(plane.x, plane.y);
  ctx.save();
  ctx.translate(pp.mx, pp.my);
  ctx.rotate(plane.heading);
  ctx.fillStyle = "#ffb454";
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3.4);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,180,84,0.7)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(0, -20);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// ------------------------------------------- horizon ball, throttle and hull
export function drawFlightDeck(ctx, height, state) {
  const x = 16;
  const y = height - 150;
  const w = 252;
  const h = 134;
  fillRoundedPanel(ctx, x, y, w, h, 12, PANEL, PANEL_EDGE);
  // Artificial horizon.
  const hx = x + 58;
  const hy = y + 62;
  const hr = 44;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, TAU);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-state.roll);
  const pitchPx = state.pitch * 110;
  ctx.fillStyle = "#4d86b8";
  ctx.fillRect(-hr - 8, -hr - 8 + pitchPx, (hr + 8) * 2, hr + 8);
  ctx.fillStyle = "#8a6a44";
  ctx.fillRect(-hr - 8, pitchPx, (hr + 8) * 2, hr + 8);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-hr, pitchPx);
  ctx.lineTo(hr, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 1.4;
  for (const step of [-20, -10, 10, 20]) {
    const ly = pitchPx + step * 1.9;
    ctx.beginPath();
    ctx.moveTo(-14, ly);
    ctx.lineTo(14, ly);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(hx - 30, hy);
  ctx.lineTo(hx - 10, hy);
  ctx.lineTo(hx, hy + 8);
  ctx.lineTo(hx + 10, hy);
  ctx.lineTo(hx + 30, hy);
  ctx.stroke();
  label(ctx, "HORIZON", hx, y + h - 14, 10.5, AMBER, "center");

  // Throttle lever bar and hull integrity.
  const barX = x + 122;
  const barW = w - 140;
  label(ctx, "THROTTLE", barX, y + 26, 11, AMBER);
  fillRoundedPanel(ctx, barX, y + 36, barW, 16, 6, "rgba(255,255,255,0.12)", null);
  const thrGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  thrGrad.addColorStop(0, "#3fae62");
  thrGrad.addColorStop(0.72, "#ffd166");
  thrGrad.addColorStop(1, "#ff6a55");
  ctx.fillStyle = thrGrad;
  const thrW = Math.max(6, barW * clamp(state.throttle, 0, 1));
  fillRoundedPanel(ctx, barX, y + 36, thrW, 16, 6, thrGrad, null);
  label(ctx, `${Math.round(state.throttle * 100)}%`, barX + barW, y + 26, 12, CREAM, "right");

  label(ctx, "HULL", barX, y + 72, 11, AMBER);
  fillRoundedPanel(ctx, barX, y + 82, barW, 16, 6, "rgba(255,255,255,0.12)", null);
  const hullFrac = clamp(state.hull / 100, 0, 1);
  ctx.fillStyle = hullFrac > 0.55 ? "#8dffb0" : hullFrac > 0.28 ? "#ffd166" : RED;
  fillRoundedPanel(ctx, barX, y + 82, Math.max(6, barW * hullFrac), 16, 6, ctx.fillStyle, null);
  label(ctx, `${Math.round(state.hull)}%`, barX + barW, y + 72, 12, CREAM, "right");

  const windText = state.windKnots > 0.5
    ? `WIND ${Math.round(state.windKnots)} KT ${compassPoint(headingDegrees(state.windFrom))}`
    : "WIND CALM";
  label(ctx, windText, barX, y + h - 14, 11, CYAN, "left", 600);
}

// ----------------------------------------------------- reticle and guidance
export function drawReticleAndGuide(ctx, width, height, guide) {
  const cx = width / 2;
  const cy = height * 0.46;
  ctx.strokeStyle = "rgba(255,209,102,0.9)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  for (const [dx, dy] of [[-30, 0], [30, 0], [0, -30], [0, 30]]) {
    ctx.moveTo(cx + dx * 0.62, cy + dy * 0.62);
    ctx.lineTo(cx + dx, cy + dy);
  }
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(cx, cy, 2.6, 0, TAU);
  ctx.fill();

  if (!guide) return;
  // Arrow on a ring around the reticle pointing at the next objective,
  // with its distance — the courier's compass in the corner of the eye.
  const rel = wrapAngle(guide.bearing - guide.heading);
  const clamped = clamp(rel, -1.45, 1.45);
  const ax = cx + Math.sin(clamped) * 86;
  const ay = cy - Math.cos(clamped) * 62 + clamp(guide.climbHint, -1, 1) * -34;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(clamped);
  ctx.fillStyle = guide.landing ? GREEN : "#ffd166";
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(10, 9);
  ctx.lineTo(0, 3);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const distText = guide.distance > 950
    ? `${(guide.distance / 1000).toFixed(1)} KM`
    : `${Math.round(guide.distance)} M`;
  fillRoundedPanel(ctx, cx - 64, cy + 108, 128, 30, 8, PANEL, PANEL_EDGE);
  label(ctx, `${guide.landing ? "✈ LAND" : "◎ RING"} ${distText}`, cx, cy + 124, 14.5,
    guide.landing ? GREEN : "#ffd166", "center");
}

// ----------------------------------------------------------------- warnings
export function drawWarningBanner(ctx, width, text, colour, time) {
  if (!text) return;
  const blink = 0.72 + 0.28 * Math.sin(time * 9);
  ctx.save();
  ctx.globalAlpha = blink;
  const w = 340;
  fillRoundedPanel(ctx, width / 2 - w / 2, 118, w, 42, 10, "rgba(60,16,12,0.82)", colour);
  label(ctx, text, width / 2, 140, 20, colour, "center");
  ctx.restore();
}

export function drawFloatingScore(ctx, popups) {
  for (const popup of popups) {
    const t = popup.age / popup.ttl;
    ctx.save();
    ctx.globalAlpha = 1 - t * t;
    label(ctx, popup.text, popup.x, popup.y - t * 64, popup.size, popup.colour, "center");
    ctx.restore();
  }
}

export function drawControlsHint(ctx, width, height, lines) {
  const w = 430;
  const h = 30 + lines.length * 21;
  const x = width / 2 - w / 2;
  const y = height - h - 14;
  fillRoundedPanel(ctx, x, y, w, h, 12, "rgba(16,22,38,0.62)", "rgba(255,180,84,0.35)");
  lines.forEach((line, i) => {
    label(ctx, line, width / 2, y + 24 + i * 21, 13.5, CREAM, "center", 600);
  });
}
