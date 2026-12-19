// terrain.js — painting the archipelago from the chase camera: gradient sky
// and sun, glittering sea, layered islands with terraces, a smoking volcano,
// the lighthouse, villages, karst teeth, the home runway, courier rings,
// storm cells, clouds, boats and birds. All of it is plain canvas paths —
// no images — projected through one small pinhole camera.

import { clamp, lerp, wrapAngle, hash2, mixColour, TAU } from "./util.js";
import { RUNWAY, runwayEnds } from "./world.js";

// ------------------------------------------------------------------- camera
// The camera rides behind and above the plane. `roll` banks the horizon a
// little less than the aircraft so the world tilts without making pilots ill.
export function createProjector(camera, width, height) {
  const sinH = Math.sin(camera.heading);
  const cosH = Math.cos(camera.heading);
  const cx = width / 2;
  const horizonY = height * 0.46 + camera.pitch * height * 0.85;
  const focal = height * 1.02;
  const tilt = -camera.roll * 0.52;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  return {
    horizonY,
    focal,
    project(x, y, z) {
      const dx = x - camera.x;
      const dy = y - camera.y;
      const forward = dx * sinH + dy * cosH;
      if (forward < 16) return null;
      const right = dx * cosH - dy * sinH;
      const scale = focal / forward;
      let sx = cx + right * scale;
      let sy = horizonY + (camera.z - z) * scale;
      const ox = sx - cx;
      const oy = sy - horizonY;
      sx = cx + ox * cosT - oy * sinT;
      sy = horizonY + ox * sinT + oy * cosT;
      return { sx, sy, scale, forward, right };
    },
  };
}

function fogMix(colour, palette, forward) {
  // Aerial perspective: distant land melts toward the horizon colour.
  const t = clamp((forward - 2600) / 9000, 0, 0.82);
  return t <= 0.01 ? colour : mixColour(colour, palette.horizon, t);
}

// ---------------------------------------------------------------------- sky
export function drawSky(ctx, palette, camera, width, height, horizonY, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 60));
  grad.addColorStop(0, palette.zenith);
  grad.addColorStop(0.55, palette.mid);
  grad.addColorStop(1, palette.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Early stars fade in as the light goes.
  if (palette.ambient < 0.8) {
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 130; i += 1) {
      const hx = hash2(i, 7);
      const hy = hash2(i, 13);
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.7 + i));
      ctx.globalAlpha = (0.8 - palette.ambient) * twinkle * (1 - hy * 0.75);
      ctx.fillRect(hx * width, hy * horizonY * 0.72, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Sun disc with a wide warm halo, placed by its true azimuth.
  const rel = wrapAngle(palette.sunAzimuth - camera.heading);
  if (Math.abs(rel) < 1.35) {
    const sunX = width / 2 + Math.tan(rel) * height * 1.02;
    const sunY = horizonY - palette.sunHeight * height * 1.5 - camera.pitch * 120;
    const halo = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, height * 0.62);
    halo.addColorStop(0, "rgba(255,236,190,0.85)");
    halo.addColorStop(0.18, "rgba(255,196,110,0.42)");
    halo.addColorStop(1, "rgba(255,170,90,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#fff3cf";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,214,140,0.55)";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, TAU);
    ctx.fill();
  }
  return { sunRel: rel };
}

export function drawDistantSilhouettes(ctx, palette, camera, width, horizonY) {
  // Far island humps that only parallax with heading — the edge of the chart.
  ctx.fillStyle = mixColour(palette.landFar, palette.horizon, 0.55);
  ctx.globalAlpha = 0.75;
  for (let i = 0; i < 7; i += 1) {
    const bearing = i * 0.93 + hash2(i, 31) * 0.4;
    const rel = wrapAngle(bearing - camera.heading);
    if (Math.abs(rel) > 1.5) continue;
    const x = width / 2 + Math.tan(rel) * 735;
    const w = 190 + hash2(i, 37) * 320;
    const h = 16 + hash2(i, 41) * 44;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, horizonY + 2);
    ctx.quadraticCurveTo(x - w * 0.18, horizonY - h, x + w * 0.08, horizonY - h * 0.72);
    ctx.quadraticCurveTo(x + w * 0.3, horizonY - h * 0.4, x + w / 2, horizonY + 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------- sea
export function drawSea(ctx, palette, camera, width, height, horizonY, time, sunRel) {
  const top = Math.max(0, horizonY);
  const grad = ctx.createLinearGradient(0, top, 0, height);
  grad.addColorStop(0, palette.seaFar);
  grad.addColorStop(0.35, mixColour(palette.seaFar, palette.seaNear, 0.55));
  grad.addColorStop(1, palette.seaNear);
  ctx.fillStyle = grad;
  ctx.fillRect(0, top, width, height - top);

  // Sun glitter path: a column of sparkles under the sun's azimuth.
  if (Math.abs(sunRel) < 1.2) {
    const sunX = width / 2 + Math.tan(sunRel) * height * 1.02;
    ctx.strokeStyle = palette.glitter;
    ctx.lineCap = "round";
    for (let i = 0; i < 190; i += 1) {
      const row = hash2(i, 101);
      const y = top + 6 + Math.pow(row, 1.7) * (height - top - 10);
      const spread = 26 + (y - top) * 0.34;
      const x = sunX + (hash2(i, 103) - 0.5) * 2 * spread;
      const shimmer = 0.25 + 0.75 * Math.abs(Math.sin(time * 2.1 + i * 1.7));
      ctx.globalAlpha = 0.5 * shimmer * (1 - row * 0.35);
      ctx.lineWidth = 1 + row * 2.4;
      const len = 5 + row * 26;
      ctx.beginPath();
      ctx.moveTo(x - len / 2, y);
      ctx.lineTo(x + len / 2, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Gentle swell lines sliding past give the pilot a speed cue over water.
  ctx.strokeStyle = "rgba(255,255,255,0.13)";
  ctx.lineWidth = 1.4;
  const baseRow = Math.floor(camera.y / 260);
  for (let i = 0; i < 26; i += 1) {
    const wy = (baseRow + i) * 260;
    const relY = wy - camera.y;
    if (relY < 60) continue;
    const y = horizonY + (camera.z / relY) * height * 1.02;
    if (y > height + 20 || y < top + 2) continue;
    const offset = ((hash2(baseRow + i, 55) - 0.5) * width * 0.7
      - (camera.x % 900) * (height / Math.max(relY, 1)) * 0.4);
    ctx.globalAlpha = clamp(900 / relY, 0.08, 0.5);
    ctx.beginPath();
    ctx.moveTo(width / 2 + offset - 130, y);
    ctx.quadraticCurveTo(width / 2 + offset, y - 3, width / 2 + offset + 130, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ islands
function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(rx, 0.5), Math.max(ry, 0.4), 0, 0, TAU);
}

function drawTerraceArcs(ctx, cx, cy, rx, ry, lift, palette, seed) {
  // Rice-terrace contour bands stepping up the dome, alternating greens and
  // flooded mirror-bright paddies that catch the sky.
  const bands = 7;
  for (let i = bands; i >= 1; i -= 1) {
    const t = i / bands;
    const flooded = i > 1 && (i + seed) % 3 === 0;
    ctx.fillStyle = flooded
      ? mixColour(palette.seaFar, "#ffe9b8", 0.22)
      : mixColour(palette.landDark, palette.land, t * 0.9);
    // Each contour wanders a little, so terraces read as farmed hillside
    // rather than a printed target.
    const wanderX = (hash2(seed, i * 3) - 0.5) * rx * 0.14;
    const wanderY = (hash2(i * 5, seed) - 0.5) * ry * 0.16;
    const squash = 0.9 + hash2(seed + i, 9) * 0.18;
    ellipse(ctx, cx + wanderX, cy - lift * (1 - t) + wanderY, rx * t, ry * t * squash);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,244,200,0.35)";
    ctx.lineWidth = Math.max(1, ry * 0.012);
    ctx.stroke();
  }
}

function drawPalmDots(ctx, island, view, palette) {
  if (view.scale < 0.028) return;
  const count = Math.min(52, Math.floor(island.rx * view.scale * 0.34));
  ctx.fillStyle = mixColour(palette.landDark, "#0d2f1c", 0.25);
  ctx.globalAlpha = 0.75;
  for (let i = 0; i < count; i += 1) {
    const a = hash2(island.seed, i) * TAU;
    const r = Math.sqrt(hash2(i, island.seed)) * 0.86;
    const x = view.sx + Math.cos(a) * island.rx * view.scale * r;
    const y = view.sy + Math.sin(a) * island.ry * view.scale * r * 0.62
      - island.peak * view.scale * (1 - r * r) * 0.55;
    const s = clamp(view.scale * 19, 1.2, 5);
    ctx.beginPath();
    ctx.arc(x, y, s, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawVillage(ctx, island, view, palette, time) {
  if (view.scale < 0.03) return;
  const houses = 26;
  for (let i = 0; i < houses; i += 1) {
    const a = hash2(island.seed + 3, i) * TAU;
    const r = 0.25 + hash2(i, island.seed + 5) * 0.55;
    const x = view.sx + Math.cos(a) * island.rx * view.scale * r;
    const y = view.sy + Math.sin(a) * island.ry * view.scale * r * 0.6
      - island.peak * view.scale * (1 - r * r) * 0.5;
    const w = clamp(view.scale * 34, 2.5, 15);
    const h = w * 0.62;
    ctx.fillStyle = mixColour("#f3e2c2", palette.horizon, 0.18);
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = "#a64b32";
    ctx.beginPath();
    ctx.moveTo(x - w * 0.62, y - h);
    ctx.lineTo(x, y - h - w * 0.42);
    ctx.lineTo(x + w * 0.62, y - h);
    ctx.closePath();
    ctx.fill();
    if (palette.ambient < 0.85) {
      // Windows come on as the light goes — the village is awake.
      ctx.fillStyle = `rgba(255,205,110,${0.65 + 0.35 * Math.sin(time * 2 + i)})`;
      ctx.fillRect(x - w * 0.16, y - h * 0.62, Math.max(1.4, w * 0.3), Math.max(1.4, h * 0.34));
    }
  }
}

function drawVolcano(ctx, island, view, palette, time) {
  const rx = island.rx * view.scale;
  const baseY = view.sy;
  const summitY = view.sy - island.peak * 1.5 * view.scale;
  const grad = ctx.createLinearGradient(view.sx - rx, baseY, view.sx + rx, baseY);
  grad.addColorStop(0, fogMix(palette.landDark, palette, view.forward));
  grad.addColorStop(0.52, fogMix(mixColour(palette.land, "#6d5a4a", 0.45), palette, view.forward));
  grad.addColorStop(1, fogMix("#4c4038", palette, view.forward));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(view.sx - rx, baseY);
  ctx.quadraticCurveTo(view.sx - rx * 0.34, summitY + (baseY - summitY) * 0.34, view.sx - rx * 0.13, summitY);
  ctx.lineTo(view.sx + rx * 0.13, summitY);
  ctx.quadraticCurveTo(view.sx + rx * 0.38, summitY + (baseY - summitY) * 0.4, view.sx + rx, baseY);
  ctx.closePath();
  ctx.fill();
  // Crater glow and a lazy smoke column drifting with the wind.
  ctx.fillStyle = "#ff7a3c";
  ellipse(ctx, view.sx, summitY, rx * 0.13, Math.max(1.6, rx * 0.035));
  ctx.fill();
  ctx.fillStyle = "rgba(255,176,92,0.5)";
  ellipse(ctx, view.sx, summitY, rx * 0.2, Math.max(2.4, rx * 0.055));
  ctx.fill();
  for (let i = 0; i < 9; i += 1) {
    const phase = (time * 0.07 + i / 9) % 1;
    const px = view.sx + phase * rx * 0.85 + Math.sin(time * 0.4 + i) * 4;
    const py = summitY - phase * island.peak * 1.15 * view.scale;
    const pr = rx * (0.05 + phase * 0.17);
    ctx.fillStyle = `rgba(238,230,224,${0.34 * (1 - phase)})`;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(pr, 1), 0, TAU);
    ctx.fill();
  }
  // Lava threads down the flank at dusk.
  if (palette.ambient < 0.9) {
    ctx.strokeStyle = "rgba(255,122,60,0.8)";
    ctx.lineWidth = clamp(view.scale * 7, 1, 4);
    for (let i = 0; i < 3; i += 1) {
      const off = (i - 1) * rx * 0.16;
      ctx.beginPath();
      ctx.moveTo(view.sx + off * 0.4, summitY + 2);
      ctx.quadraticCurveTo(view.sx + off, (summitY + baseY) / 2, view.sx + off * 1.7, baseY - rx * 0.06);
      ctx.stroke();
    }
  }
}

function drawLighthouse(ctx, island, view, palette, time) {
  const baseY = view.sy - island.peak * view.scale * 0.72;
  const towerH = clamp(150 * view.scale, 4, 190);
  const towerW = towerH * 0.17;
  // Rotating beam first, so the tower paints over its root.
  const beamAngle = time * 0.55;
  const beamLen = towerH * 5.2;
  const lampX = view.sx;
  const lampY = baseY - towerH;
  for (const dir of [0, Math.PI]) {
    const a = beamAngle + dir;
    const ex = lampX + Math.cos(a) * beamLen;
    const ey = lampY + Math.sin(a) * beamLen * 0.16;
    const grad = ctx.createLinearGradient(lampX, lampY, ex, ey);
    grad.addColorStop(0, `rgba(255,240,190,${palette.ambient < 0.85 ? 0.5 : 0.2})`);
    grad.addColorStop(1, "rgba(255,240,190,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(lampX, lampY);
    ctx.lineTo(ex, ey - towerH * 0.13);
    ctx.lineTo(ex, ey + towerH * 0.13);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? "#f6efe2" : "#c8452c";
    const segY = baseY - (towerH / 5) * (i + 1);
    const wobble = towerW * (1 - i * 0.07);
    ctx.fillRect(view.sx - wobble / 2, segY, wobble, towerH / 5 + 1);
  }
  ctx.fillStyle = "#2b2f3a";
  ctx.fillRect(view.sx - towerW * 0.42, lampY - towerH * 0.09, towerW * 0.84, towerH * 0.1);
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath();
  ctx.arc(lampX, lampY - towerH * 0.03, Math.max(2, towerW * 0.3), 0, TAU);
  ctx.fill();
}

function drawKarstTeeth(ctx, island, view, palette) {
  const rx = island.rx * view.scale;
  for (let i = 0; i < 7; i += 1) {
    const t = i / 6 - 0.5;
    const spikeX = view.sx + t * rx * 1.5;
    const spikeH = island.peak * view.scale * (0.55 + hash2(island.seed, i) * 0.75);
    const spikeW = rx * (0.16 + hash2(i, island.seed) * 0.12);
    ctx.fillStyle = fogMix(mixColour(palette.land, "#5d6d5a", 0.4), palette, view.forward);
    ctx.beginPath();
    ctx.moveTo(spikeX - spikeW, view.sy);
    ctx.quadraticCurveTo(spikeX - spikeW * 0.3, view.sy - spikeH * 0.7, spikeX, view.sy - spikeH);
    ctx.quadraticCurveTo(spikeX + spikeW * 0.42, view.sy - spikeH * 0.62, spikeX + spikeW, view.sy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = fogMix(palette.land, palette, view.forward);
    ellipse(ctx, spikeX, view.sy - spikeH, spikeW * 0.55, spikeW * 0.2);
    ctx.fill();
  }
}

export function drawIsland(ctx, island, view, palette, time) {
  const rx = island.rx * view.scale;
  const ry = island.ry * view.scale * 0.52;
  if (rx < 2) return;
  // Shallow reef halo, then the sand rim, then the green dome.
  ctx.fillStyle = mixColour(palette.seaFar, "#7fd4c1", 0.45);
  ctx.globalAlpha = 0.55;
  ellipse(ctx, view.sx, view.sy + ry * 0.12, rx * 1.14, ry * 1.16);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = fogMix(palette.sand, palette, view.forward);
  ellipse(ctx, view.sx, view.sy, rx, ry);
  ctx.fill();

  const lift = island.peak * view.scale * 0.62;
  if (island.kind === "atoll") {
    ctx.fillStyle = mixColour(palette.seaFar, "#9fe8d8", 0.5);
    ellipse(ctx, view.sx, view.sy - lift * 0.2, rx * 0.66, ry * 0.62);
    ctx.fill();
    ctx.strokeStyle = fogMix(palette.land, palette, view.forward);
    ctx.lineWidth = Math.max(1.5, ry * 0.16);
    ellipse(ctx, view.sx, view.sy - lift * 0.2, rx * 0.82, ry * 0.78);
    ctx.stroke();
  } else if (island.kind === "volcano") {
    drawVolcano(ctx, island, view, palette, time);
  } else if (island.kind === "karst") {
    ctx.fillStyle = fogMix(palette.land, palette, view.forward);
    ellipse(ctx, view.sx, view.sy - lift * 0.3, rx * 0.86, ry * 0.8);
    ctx.fill();
    drawKarstTeeth(ctx, island, view, palette);
  } else {
    drawTerraceArcs(ctx, view.sx, view.sy, rx * 0.92, ry * 0.92, lift, palette, island.seed);
  }
  if (island.kind === "lighthouse") drawLighthouse(ctx, island, view, palette, time);
  if (island.kind === "village" || island.kind === "terraces") drawVillage(ctx, island, view, palette, time);
  drawPalmDots(ctx, island, view, palette);
}

// ------------------------------------------------------------------- runway
export function drawRunway(ctx, project, palette, time, highlight) {
  const ends = runwayEnds();
  const halfW = RUNWAY.width / 2;
  const sideX = ends.dy;
  const sideY = -ends.dx;
  const corner = (along, across) => project(
    RUNWAY.x + ends.dx * along + sideX * across,
    RUNWAY.y + ends.dy * along + sideY * across,
    RUNWAY.elevation,
  );
  const hl = RUNWAY.length / 2;
  const c1 = corner(-hl, -halfW);
  const c2 = corner(-hl, halfW);
  const c3 = corner(hl, halfW);
  const c4 = corner(hl, -halfW);
  if (!c1 || !c2 || !c3 || !c4) return;

  // Apron and strip.
  ctx.fillStyle = mixColour(palette.landDark, "#8a7a5c", 0.35);
  const a1 = corner(-hl - 90, -halfW - 70);
  const a2 = corner(-hl - 90, halfW + 70);
  const a3 = corner(hl + 90, halfW + 70);
  const a4 = corner(hl + 90, -halfW - 70);
  if (a1 && a2 && a3 && a4) {
    ctx.beginPath();
    ctx.moveTo(a1.sx, a1.sy); ctx.lineTo(a2.sx, a2.sy);
    ctx.lineTo(a3.sx, a3.sy); ctx.lineTo(a4.sx, a4.sy);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = highlight ? "#3d4450" : "#454b57";
  ctx.beginPath();
  ctx.moveTo(c1.sx, c1.sy); ctx.lineTo(c2.sx, c2.sy);
  ctx.lineTo(c3.sx, c3.sy); ctx.lineTo(c4.sx, c4.sy);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = highlight ? "#ffd166" : "rgba(255,255,255,0.65)";
  ctx.lineWidth = highlight ? 2.4 : 1.4;
  ctx.stroke();

  const pointAt = (along, across) => corner(along, across);
  // Threshold piano keys and the big 36.
  ctx.fillStyle = "#f4f1e6";
  for (let i = -3; i <= 3; i += 1) {
    if (i === 0) continue;
    const p1 = pointAt(-hl + 26, i * 8.4 - 2.6);
    const p2 = pointAt(-hl + 26, i * 8.4 + 2.6);
    const p3 = pointAt(-hl + 96, i * 8.4 + 2.6);
    const p4 = pointAt(-hl + 96, i * 8.4 - 2.6);
    if (!p1 || !p2 || !p3 || !p4) continue;
    ctx.beginPath();
    ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy);
    ctx.lineTo(p3.sx, p3.sy); ctx.lineTo(p4.sx, p4.sy);
    ctx.closePath(); ctx.fill();
  }
  const numberAt = pointAt(-hl + 190, 0);
  if (numberAt && numberAt.scale > 0.05) {
    ctx.save();
    ctx.translate(numberAt.sx, numberAt.sy);
    ctx.scale(1, 0.55);
    ctx.fillStyle = "rgba(244,241,230,0.92)";
    ctx.font = `700 ${clamp(120 * numberAt.scale, 8, 64)}px "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("36", 0, 0);
    ctx.restore();
  }
  // Centreline dashes.
  ctx.fillStyle = "rgba(244,241,230,0.9)";
  for (let along = -hl + 300; along < hl - 60; along += 120) {
    const p1 = pointAt(along, -1.8);
    const p2 = pointAt(along, 1.8);
    const p3 = pointAt(along + 62, 1.8);
    const p4 = pointAt(along + 62, -1.8);
    if (!p1 || !p2 || !p3 || !p4) continue;
    ctx.beginPath();
    ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy);
    ctx.lineTo(p3.sx, p3.sy); ctx.lineTo(p4.sx, p4.sy);
    ctx.closePath(); ctx.fill();
  }
  // Edge lights, PAPI pair and the approach light ladder.
  const blink = 0.55 + 0.45 * Math.sin(time * 4);
  for (let along = -hl; along <= hl; along += 115) {
    for (const across of [-halfW - 7, halfW + 7]) {
      const p = pointAt(along, across);
      if (!p) continue;
      ctx.fillStyle = `rgba(255,209,102,${blink})`;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, clamp(5 * p.scale, 1.2, 4.5), 0, TAU);
      ctx.fill();
    }
  }
  for (let i = 0; i < 4; i += 1) {
    const p = pointAt(-hl + 210, -halfW - 26 - i * 13);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? "#ff5a4e" : "#ffffff";
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, clamp(7 * p.scale, 1.6, 6), 0, TAU);
    ctx.fill();
  }
  for (let i = 1; i <= 6; i += 1) {
    const p = pointAt(-hl - i * 130, 0);
    if (!p) continue;
    const chase = (Math.floor(time * 3) + i) % 6 === 0;
    ctx.fillStyle = chase ? "#ffffff" : "rgba(255,209,102,0.85)";
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, clamp(6 * p.scale, 1.4, 5), 0, TAU);
    ctx.fill();
  }
}

// -------------------------------------------------------------------- rings
export function drawCourierRing(ctx, ring, view, camera, time, state) {
  // state: "next" (the live target), "later" (queued), "taken".
  const radiusPx = ring.radius * view.scale;
  if (radiusPx < 3) return;
  const facing = Math.abs(Math.cos(wrapAngle(ring.heading - camera.heading)));
  const squash = clamp(facing, 0.16, 1);
  const pulse = state === "next" ? 1 + Math.sin(time * 3.4) * 0.045 : 1;
  const rx = radiusPx * squash * pulse;
  const ry = radiusPx * pulse;
  const colours = {
    next: ["#ffd166", "#ff9f43", "rgba(255,190,80,"],
    later: ["#7fe3ff", "#2fa8c9", "rgba(110,215,255,"],
    taken: ["#8dffb0", "#3fae62", "rgba(120,255,170,"],
  }[state];

  // Light pillar so the next ring can be found across the whole bay.
  if (state === "next" && view.forward > 500) {
    const grad = ctx.createLinearGradient(view.sx, view.sy - ry * 2.6, view.sx, view.sy + ry * 1.4);
    grad.addColorStop(0, "rgba(255,209,102,0)");
    grad.addColorStop(0.5, "rgba(255,209,102,0.34)");
    grad.addColorStop(1, "rgba(255,209,102,0)");
    ctx.fillStyle = grad;
    const w = clamp(radiusPx * 0.16, 2, 26);
    ctx.fillRect(view.sx - w / 2, view.sy - ry * 2.6, w, ry * 4);
  }

  ctx.save();
  ctx.translate(view.sx, view.sy);
  ctx.rotate(-camera.roll * 0.52);
  // Halo, body, hot core.
  ctx.strokeStyle = `${colours[2]}0.28)`;
  ctx.lineWidth = clamp(radiusPx * 0.3, 3, 42);
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
  const body = ctx.createLinearGradient(0, -ry, 0, ry);
  body.addColorStop(0, colours[0]);
  body.addColorStop(1, colours[1]);
  ctx.strokeStyle = body;
  ctx.lineWidth = clamp(radiusPx * 0.13, 2, 20);
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = clamp(radiusPx * 0.035, 1, 5);
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();

  // Rotating chevrons invite the pilot through the middle.
  if (state !== "taken" && radiusPx > 16) {
    ctx.fillStyle = colours[0];
    for (let i = 0; i < 4; i += 1) {
      const a = time * 0.9 + (i * TAU) / 4;
      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      const s = clamp(radiusPx * 0.13, 3, 18);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.7);
      ctx.lineTo(s * 0.55, s * 0.45);
      ctx.lineTo(-s * 0.55, s * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();

  if (radiusPx > 20) {
    ctx.font = `700 ${clamp(radiusPx * 0.34, 11, 30)}px "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(20,24,40,0.55)";
    const label = state === "taken" ? "✓" : String(ring.index + 1);
    const ly = view.sy - ry - clamp(radiusPx * 0.3, 10, 26);
    ctx.beginPath();
    ctx.arc(view.sx, ly, clamp(radiusPx * 0.26, 10, 22), 0, TAU);
    ctx.fill();
    ctx.fillStyle = colours[0];
    ctx.fillText(label, view.sx, ly + 1);
  }
}

export function drawParcel(ctx, parcel, view, time) {
  const s = clamp(26 * view.scale, 2, 44);
  if (s < 3) return;
  const bob = Math.sin(time * 1.6 + parcel.x * 0.01) * s * 0.14;
  const x = view.sx;
  const y = view.sy + bob;
  // Glow so a parcel reads as treasure, not debris.
  const glow = ctx.createRadialGradient(x, y, 0, x, y, s * 2.1);
  glow.addColorStop(0, "rgba(255,170,90,0.5)");
  glow.addColorStop(1, "rgba(255,170,90,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, s * 2.1, 0, TAU); ctx.fill();
  // Parachute canopy and lines.
  ctx.fillStyle = "#ff8a5c";
  ctx.beginPath();
  ctx.arc(x, y - s * 0.72, s * 0.95, Math.PI, 0);
  ctx.quadraticCurveTo(x, y - s * 0.42, x - s * 0.95, y - s * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(x, y - s * 0.72, s * 0.95, Math.PI * 1.28, Math.PI * 1.72);
  ctx.lineTo(x, y - s * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,244,220,0.9)";
  ctx.lineWidth = Math.max(1, s * 0.05);
  for (const off of [-0.85, -0.3, 0.3, 0.85]) {
    ctx.beginPath();
    ctx.moveTo(x + off * s, y - s * 0.7);
    ctx.lineTo(x + off * s * 0.34, y + s * 0.1);
    ctx.stroke();
  }
  // The crate itself, stamped with a star.
  ctx.fillStyle = "#b07a45";
  ctx.fillRect(x - s * 0.42, y + s * 0.08, s * 0.84, s * 0.72);
  ctx.strokeStyle = "#7d5327";
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.strokeRect(x - s * 0.42, y + s * 0.08, s * 0.84, s * 0.72);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.42, y + s * 0.44);
  ctx.lineTo(x + s * 0.42, y + s * 0.44);
  ctx.stroke();
  ctx.fillStyle = "#ffe9a8";
  ctx.font = `700 ${s * 0.5}px "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★", x, y + s * 0.46);
}

// ------------------------------------------------------------- weather etc.
export function drawCloud(ctx, cloud, view, palette) {
  // Cap the on-screen size and fade clouds the camera is about to enter,
  // so flying through one is a wisp, not a grey wall.
  const rx = Math.min(cloud.radius * view.scale, cloud.dark ? 235 : 290);
  if (rx < 4) return;
  const ry = rx * 0.34;
  const shade = cloud.dark ? "#4c5568" : palette.cloudShade;
  const lit = cloud.dark ? "#7b8698" : palette.cloud;
  const nearFade = clamp((view.forward - 260) / 900, 0, 1);
  ctx.globalAlpha = (cloud.dark ? 0.9 : 0.86) * nearFade;
  for (let i = 0; i < cloud.puffs; i += 1) {
    const t = cloud.puffs === 1 ? 0 : i / (cloud.puffs - 1) - 0.5;
    const px = view.sx + t * rx * 1.5;
    const py = view.sy + Math.sin(hash2(cloud.seed, i) * TAU) * ry * 0.4;
    const pr = rx * (0.34 + hash2(i, cloud.seed) * 0.3) * (1 - Math.abs(t) * 0.45);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(px, py + pr * 0.22, pr, pr * 0.52, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = lit;
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.55, 0, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawStormCell(ctx, cell, view, time) {
  const rx = Math.min(cell.radius * view.scale, 430);
  if (rx < 6) return;
  const ry = rx * 0.36;
  // Rain curtain under the cell.
  const rain = ctx.createLinearGradient(0, view.sy, 0, view.sy + ry * 4.4);
  rain.addColorStop(0, "rgba(90,110,140,0.42)");
  rain.addColorStop(1, "rgba(90,110,140,0.03)");
  ctx.fillStyle = rain;
  ctx.beginPath();
  ctx.moveTo(view.sx - rx * 0.72, view.sy + ry * 0.4);
  ctx.lineTo(view.sx + rx * 0.72, view.sy + ry * 0.4);
  ctx.lineTo(view.sx + rx * 0.95, view.sy + ry * 4.4);
  ctx.lineTo(view.sx - rx * 0.5, view.sy + ry * 4.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(190,215,240,0.35)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 26; i += 1) {
    const hx = hash2(cell.seed, i);
    const fall = (time * 1.7 + hash2(i, cell.seed)) % 1;
    const x = view.sx + (hx - 0.5) * rx * 1.35 + fall * rx * 0.12;
    const y = view.sy + ry * 0.5 + fall * ry * 3.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - rx * 0.03, y + ry * 0.34);
    ctx.stroke();
  }
  // Anvil head, dark belly, lit rim.
  for (let i = 0; i < 8; i += 1) {
    const t = i / 7 - 0.5;
    const px = view.sx + t * rx * 1.6;
    const py = view.sy - Math.abs(t) * ry * -0.4 + Math.sin(i * 2.1) * ry * 0.16;
    const pr = rx * (0.4 - Math.abs(t) * 0.16);
    ctx.fillStyle = "#39435a";
    ctx.beginPath();
    ctx.ellipse(px, py + pr * 0.24, pr, pr * 0.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#5d6b84";
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.52, 0, 0, TAU);
    ctx.fill();
  }
  // Lightning: brief, seeded, never a strobe.
  const cycle = Math.floor(time * 0.5 + cell.flashSeed);
  const phase = (time * 0.5 + cell.flashSeed) % 1;
  if (hash2(cell.seed, cycle) > 0.62 && phase < 0.09) {
    const bx = view.sx + (hash2(cycle, cell.seed) - 0.5) * rx;
    ctx.strokeStyle = "rgba(255,246,200,0.95)";
    ctx.lineWidth = clamp(rx * 0.02, 1.4, 4);
    ctx.beginPath();
    let px = bx;
    let py = view.sy + ry * 0.4;
    ctx.moveTo(px, py);
    for (let seg = 0; seg < 5; seg += 1) {
      px += (hash2(cycle * 7 + seg, cell.seed) - 0.5) * rx * 0.22;
      py += ry * 0.72;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

export function drawBoat(ctx, boat, view, time) {
  const s = clamp(30 * view.scale, 1.6, 40);
  if (s < 2.4) return;
  const bob = Math.sin(time * 1.3 + boat.x * 0.02) * s * 0.06;
  const x = view.sx;
  const y = view.sy + bob;
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.beginPath();
  ctx.moveTo(x - s * 1.7, y + s * 0.34);
  ctx.quadraticCurveTo(x, y + s * 0.52, x + s * 1.7, y + s * 0.34);
  ctx.stroke();
  ctx.fillStyle = boat.hue < 0.5 ? "#8a4b32" : "#31556e";
  ctx.beginPath();
  ctx.moveTo(x - s, y);
  ctx.lineTo(x + s, y);
  ctx.lineTo(x + s * 0.68, y + s * 0.34);
  ctx.lineTo(x - s * 0.68, y + s * 0.34);
  ctx.closePath();
  ctx.fill();
  if (boat.sail) {
    ctx.strokeStyle = "#5d4630";
    ctx.lineWidth = Math.max(1, s * 0.07);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - s * 1.7);
    ctx.stroke();
    ctx.fillStyle = "#fdf6e3";
    ctx.beginPath();
    ctx.moveTo(x + s * 0.06, y - s * 1.66);
    ctx.quadraticCurveTo(x + s * 0.85, y - s * 0.8, x + s * 0.06, y - s * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffb454";
    ctx.beginPath();
    ctx.moveTo(x - s * 0.06, y - s * 1.5);
    ctx.quadraticCurveTo(x - s * 0.62, y - s * 0.8, x - s * 0.06, y - s * 0.1);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawBirdFlock(ctx, flock, view, time) {
  const s = clamp(15 * view.scale, 1.2, 17);
  if (s < 1.8) return;
  ctx.strokeStyle = "rgba(34,40,58,0.85)";
  ctx.lineWidth = Math.max(1, s * 0.14);
  ctx.lineCap = "round";
  for (let i = 0; i < flock.count; i += 1) {
    const side = i % 2 === 0 ? 1 : -1;
    const rank = Math.ceil(i / 2);
    const bx = view.sx + side * rank * s * 1.7;
    const by = view.sy + rank * s * 0.72 + Math.sin(time * 2 + i) * s * 0.14;
    const flap = Math.sin(time * 9 + flock.seed * 8 + i * 0.7) * s * 0.5;
    ctx.beginPath();
    ctx.moveTo(bx - s, by - flap);
    ctx.quadraticCurveTo(bx - s * 0.35, by + s * 0.22, bx, by);
    ctx.quadraticCurveTo(bx + s * 0.35, by + s * 0.22, bx + s, by - flap);
    ctx.stroke();
  }
}
