// Rendering the Shattered Coast at dawn: sky, sea, islands, runway, rings,
// and the KS-7 Aurora Skimmer herself in chase view. Pure canvas, no assets.

import { WORLD } from "./config.js";
import { terrainHeightM, LANDMARKS } from "./world.js";
import { FT_PER_M, M_PER_FT, angleDeltaDeg } from "./aircraft.js";

export function makeProjector(view, plane) {
  const headingRad = (plane.headingDeg * Math.PI) / 180;
  const fwdX = Math.sin(headingRad);
  const fwdZ = Math.cos(headingRad);
  const rightX = Math.cos(headingRad);
  const rightZ = -Math.sin(headingRad);
  const focal = view.height * 1.12;
  const horizonY = view.height * 0.44 + plane.pitchDeg * view.height * 0.006;
  return {
    horizonY,
    project(x, z, altitudeFt = 0) {
      const dx = x - plane.x;
      const dz = z - plane.z;
      const forward = dx * fwdX + dz * fwdZ;
      if (forward < 9) return null;
      const right = dx * rightX + dz * rightZ;
      const scale = focal / forward;
      return {
        x: view.width / 2 + right * scale,
        y: horizonY - (altitudeFt - plane.altitudeFt) * M_PER_FT * scale,
        scale,
        forward,
      };
    },
  };
}

function drawSky(ctx, view, plane, elapsed) {
  const sky = ctx.createLinearGradient(0, 0, 0, view.height * 0.72);
  sky.addColorStop(0, "#131a3d");
  sky.addColorStop(0.34, "#27436e");
  sky.addColorStop(0.58, "#4f7d9b");
  sky.addColorStop(0.8, "#e8a06d");
  sky.addColorStop(1, "#ffd9a0");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.width, view.height);

  // Stars fading into dawn.
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const sx = ((i * 173.3) % view.width) + Math.sin(i * 7.1) * 6;
    const sy = (i * 97.7) % (view.height * 0.34);
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(elapsed * 0.7 + i));
    ctx.fillStyle = "#eaf2ff";
    ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
  }
  ctx.restore();

  // Aurora ribbons — the Skimmer's namesake.
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    const baseY = view.height * (0.1 + band * 0.055);
    for (let x = -40; x <= view.width + 40; x += 32) {
      const wave = Math.sin(x / 260 + elapsed * 0.35 + band * 1.4) * 26 +
        Math.sin(x / 97 - elapsed * 0.22) * 9;
      if (x === -40) ctx.moveTo(x, baseY + wave);
      else ctx.lineTo(x, baseY + wave);
    }
    ctx.strokeStyle = band === 1 ? "rgba(150,120,255,0.20)" : "rgba(84,255,196,0.24)";
    ctx.lineWidth = 26 - band * 6;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  ctx.restore();

  // Sunrise glow, fixed to the east so heading changes move it honestly.
  const sunDelta = angleDeltaDeg(plane.headingDeg, 78);
  if (Math.abs(sunDelta) < 95) {
    const sunX = view.width / 2 + (sunDelta / 62) * view.width * 0.5;
    const sunY = view.height * 0.44 + plane.pitchDeg * 4;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, view.height * 0.55);
    glow.addColorStop(0, "rgba(255,236,190,0.95)");
    glow.addColorStop(0.12, "rgba(255,196,120,0.55)");
    glow.addColorStop(1, "rgba(255,170,90,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, view.width, view.height * 0.78);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fillStyle = "#fff3cf";
    ctx.fill();
  }
}

function terrainColour(heightM, x, z) {
  const grain = Math.sin(x * 0.011 + z * 0.007) * 0.5 + Math.sin(z * 0.019 - x * 0.004) * 0.5;
  if (heightM <= 1.5) {
    const sparkle = Math.sin(x * 0.045) * Math.cos(z * 0.038);
    if (sparkle > 0.93) return "#4d9ec4";
    return grain > 0.25 ? "#226a99" : grain > -0.35 ? "#1f618f" : "#1b5784";
  }
  if (heightM < 14) return grain > 0 ? "#ecd6a2" : "#e0c48d";
  if (heightM < 55) return grain > 0.3 ? "#74b166" : grain > -0.3 ? "#67a45c" : "#5b9757";
  if (heightM < 130) return grain > 0.3 ? "#558f57" : grain > -0.3 ? "#4c8552" : "#43794e";
  if (heightM < 260) return grain > 0 ? "#407650" : "#386a4b";
  if (heightM < 430) return grain > 0 ? "#767162" : "#696557";
  return grain > 0 ? "#978d7d" : "#877e6f";
}

function drawTerrain(ctx, view, plane, projector) {
  const rows = [30, 46, 68, 100, 146, 210, 300, 428, 606, 852, 1180, 1610, 2160, 2860, 3750, 4880, 6320, 8100];
  const headingRad = (plane.headingDeg * Math.PI) / 180;
  const fwdX = Math.sin(headingRad);
  const fwdZ = Math.cos(headingRad);
  const rightX = Math.cos(headingRad);
  const rightZ = -Math.sin(headingRad);
  const cols = 41;
  const grid = rows.map((forward) => {
    const points = [];
    for (let c = 0; c < cols; c++) {
      const lateral = (c / (cols - 1) - 0.5) * forward * 2.55;
      const wx = plane.x + fwdX * forward + rightX * lateral;
      const wz = plane.z + fwdZ * forward + rightZ * lateral;
      const h = terrainHeightM(wx, wz);
      const p = projector.project(wx, wz, Math.max(0, h) * FT_PER_M);
      points.push({ p, h, wx, wz });
    }
    return points;
  });
  for (let r = grid.length - 2; r >= 0; r--) {
    for (let c = 0; c < cols - 1; c++) {
      const a = grid[r][c];
      const b = grid[r][c + 1];
      const d = grid[r + 1][c + 1];
      const e = grid[r + 1][c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const avgH = (a.h + b.h + d.h + e.h) / 4;
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(d.p.x, d.p.y);
      ctx.lineTo(e.p.x, e.p.y);
      ctx.closePath();
      ctx.fillStyle = terrainColour(avgH, a.wx, a.wz);
      ctx.fill();
      if (avgH > 12) {
        ctx.strokeStyle = "rgba(20,50,35,0.16)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }
}

function drawRunway(ctx, plane, projector, elapsed) {
  const r = WORLD.runway;
  const hw = r.widthM / 2;
  const hl = r.lengthM / 2;
  const corners = [
    projector.project(r.x - hw, r.z - hl, 20),
    projector.project(r.x + hw, r.z - hl, 20),
    projector.project(r.x + hw, r.z + hl, 20),
    projector.project(r.x - hw, r.z + hl, 20),
  ];
  if (corners.some((p) => !p)) return;
  ctx.beginPath();
  corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = "#33383f";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = Math.max(1, corners[0].scale * 1.4);
  ctx.stroke();

  // Threshold piano keys and centreline dashes.
  ctx.fillStyle = "#f4f6f8";
  for (let i = -3; i <= 3; i++) {
    const a = projector.project(r.x + i * 5.4 - 1.6, r.z - hl + 8, 20);
    const b = projector.project(r.x + i * 5.4 + 1.6, r.z - hl + 8, 20);
    const c = projector.project(r.x + i * 5.4 + 1.6, r.z - hl + 62, 20);
    const d = projector.project(r.x + i * 5.4 - 1.6, r.z - hl + 62, 20);
    if (!a || !b || !c || !d) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }
  for (let z = -hl + 110; z < hl - 60; z += 95) {
    const a = projector.project(r.x - 1.1, r.z + z, 20);
    const b = projector.project(r.x + 1.1, r.z + z, 20);
    const c = projector.project(r.x + 1.1, r.z + z + 46, 20);
    const d = projector.project(r.x - 1.1, r.z + z + 46, 20);
    if (!a || !b || !c || !d) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }
  // Edge and approach lights, breathing in the dawn.
  for (let z = -hl; z <= hl; z += 75) {
    for (const side of [-1, 1]) {
      const p = projector.project(r.x + side * (hw + 4), r.z + z, 26);
      if (!p) continue;
      const pulse = 0.65 + 0.35 * Math.sin(elapsed * 3 + z / 60);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, p.scale * 2.2), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,214,130,${pulse})`;
      ctx.fill();
    }
  }
  for (let i = 1; i <= 5; i++) {
    const p = projector.project(r.x, r.z - hl - i * 70, 24);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.6, p.scale * 2.6), 0, Math.PI * 2);
    ctx.fillStyle = "#bfe8ff";
    ctx.fill();
  }
}

function drawLighthouse(ctx, projector, elapsed) {
  const mark = LANDMARKS[0];
  const groundFt = Math.max(0, terrainHeightM(mark.x, mark.z)) * FT_PER_M;
  const base = projector.project(mark.x, mark.z, groundFt);
  const top = projector.project(mark.x, mark.z, groundFt + 210);
  if (!base || !top) return;
  const w = Math.max(3, base.scale * 13);
  for (let i = 0; i < 5; i++) {
    const y0 = base.y + (top.y - base.y) * (i / 5);
    const y1 = base.y + (top.y - base.y) * ((i + 1) / 5);
    ctx.fillStyle = i % 2 ? "#f2ede2" : "#c7433c";
    ctx.fillRect(base.x - w / 2 + i * w * 0.035, y1, w - i * w * 0.07, y0 - y1);
  }
  ctx.beginPath();
  ctx.arc(top.x, top.y - w * 0.25, Math.max(2.5, w * 0.34), 0, Math.PI * 2);
  ctx.fillStyle = "#ffe9a8";
  ctx.fill();
  const beamAngle = elapsed * 0.55;
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = "#ffedb5";
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - w * 0.25);
  ctx.lineTo(top.x + Math.cos(beamAngle) * 330, top.y + Math.sin(beamAngle) * 60 + 46);
  ctx.lineTo(top.x + Math.cos(beamAngle) * 330, top.y + Math.sin(beamAngle) * 60 + 96);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawClouds(ctx, projector, clouds) {
  const sorted = [...clouds]
    .map((cloud) => ({ cloud, p: projector.project(cloud.x, cloud.z, cloud.altitudeFt) }))
    .filter((item) => item.p && item.p.forward < 8200)
    .sort((a, b) => b.p.forward - a.p.forward);
  for (const { cloud, p } of sorted) {
    const w = cloud.widthM * p.scale;
    if (w < 14) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(0.62, 0.22 + w / 1300);
    for (let i = -2; i <= 2; i++) {
      const px = p.x + i * w * 0.2;
      const py = p.y + Math.sin(i * 1.7 + cloud.x) * w * 0.035;
      const radius = w * (0.2 - Math.abs(i) * 0.028) * cloud.puff;
      const grad = ctx.createRadialGradient(px, py - radius * 0.35, 2, px, py, radius);
      grad.addColorStop(0, "rgba(255,246,235,0.95)");
      grad.addColorStop(0.65, "rgba(244,205,190,0.62)");
      grad.addColorStop(1, "rgba(220,190,205,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, py, radius * 1.45, radius * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawRing(ctx, projector, target, isActive, elapsed) {
  const p = projector.project(target.x, target.z, target.altitudeFt);
  if (!p) return;
  const radius = Math.max(7, target.radiusM * p.scale);
  ctx.save();
  ctx.translate(p.x, p.y);
  if (isActive) {
    const glow = ctx.createRadialGradient(0, 0, radius * 0.55, 0, 0, radius * 1.5);
    glow.addColorStop(0, "rgba(255,209,102,0)");
    glow.addColorStop(0.72, "rgba(255,209,102,0.30)");
    glow.addColorStop(1, "rgba(255,209,102,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineWidth = Math.max(2.5, radius * 0.085);
  ctx.strokeStyle = target.done ? "rgba(123,241,168,0.55)" : isActive ? "#ffd166" : "rgba(255,225,160,0.72)";
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.4, radius * 0.035);
  ctx.strokeStyle = target.done ? "#7bf1a8" : "#fff3cf";
  ctx.setLineDash([radius * 0.32, radius * 0.2]);
  ctx.lineDashOffset = -elapsed * radius * 0.55;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (isActive && radius > 26) {
    ctx.fillStyle = "#fff7dd";
    ctx.font = `700 ${Math.max(12, radius * 0.24)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(String(target.id + 1), 0, -radius - 10);
  }
  ctx.restore();
}

function drawGroundBeacon(ctx, projector, target, isActive, elapsed) {
  const groundFt = Math.max(0, terrainHeightM(target.x, target.z)) * FT_PER_M;
  const base = projector.project(target.x, target.z, groundFt);
  const top = projector.project(target.x, target.z, groundFt + 850);
  if (!base || !top) return;
  const colour = target.done ? "#7bf1a8" : isActive ? "#ffd166" : "#8ecbff";
  ctx.save();
  const beam = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
  beam.addColorStop(0, colour);
  beam.addColorStop(1, "rgba(255,255,255,0)");
  ctx.globalAlpha = isActive ? 0.5 : 0.3;
  ctx.fillStyle = beam;
  const halfW = Math.max(2, base.scale * (isActive ? 16 : 10));
  ctx.beginPath();
  ctx.moveTo(base.x - halfW, base.y);
  ctx.lineTo(base.x + halfW, base.y);
  ctx.lineTo(top.x + halfW * 0.24, top.y);
  ctx.lineTo(top.x - halfW * 0.24, top.y);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  const ringRadius = Math.max(8, target.radiusM * base.scale * (0.82 + 0.1 * Math.sin(elapsed * 3.2)));
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2, base.scale * 3);
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, ringRadius, ringRadius * 0.3, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (isActive) {
    ctx.fillStyle = "#fff7dd";
    ctx.font = "700 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(target.kind === "cargo" ? "DROP ZONE" : "RESCUE", base.x, base.y - ringRadius * 0.42 - 8);
  }
  ctx.restore();
}

function drawVillageLights(ctx, projector, lights) {
  ctx.save();
  for (const light of lights) {
    const p = projector.project(light.x, light.z, light.heightM * FT_PER_M);
    if (!p || p.forward > 6500) continue;
    ctx.globalAlpha = Math.min(0.9, 90 / Math.max(90, p.forward));
    ctx.fillStyle = light.warm > 0.5 ? "#ffd9a0" : "#fff0c8";
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, p.scale * 2.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBalloonsAndBirds(ctx, view, plane, projector, elapsed) {
  const balloons = [
    { x: -1750, z: 3300, altitudeFt: 2250, colour: "#e4572e" },
    { x: 2050, z: 4600, altitudeFt: 2550, colour: "#2a9d8f" },
    { x: -900, z: 6800, altitudeFt: 2400, colour: "#7b5ea7" },
  ];
  for (const balloon of balloons) {
    const bob = Math.sin(elapsed * 0.5 + balloon.x) * 45;
    const p = projector.project(balloon.x, balloon.z, balloon.altitudeFt + bob);
    if (!p) continue;
    const r = Math.max(4, 34 * p.scale);
    ctx.save();
    ctx.translate(p.x, p.y);
    for (let stripe = -2; stripe <= 2; stripe++) {
      ctx.fillStyle = stripe % 2 ? "#f6ead8" : balloon.colour;
      ctx.beginPath();
      ctx.ellipse(stripe * r * 0.34, 0, r * 0.38, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(40,30,25,0.7)";
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    ctx.moveTo(-r * 0.35, r * 0.82);
    ctx.lineTo(-r * 0.2, r * 1.35);
    ctx.moveTo(r * 0.35, r * 0.82);
    ctx.lineTo(r * 0.2, r * 1.35);
    ctx.stroke();
    ctx.fillStyle = "#7a5230";
    ctx.fillRect(-r * 0.28, r * 1.32, r * 0.56, r * 0.42);
    ctx.restore();
  }
  ctx.save();
  ctx.strokeStyle = "rgba(30,38,58,0.8)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const bx = view.width * 0.18 + i * 44 + Math.sin(elapsed * 0.8 + i) * 16;
    const by = view.height * 0.3 + Math.sin(elapsed * 2.2 + i * 1.3) * 9 + (i % 3) * 17;
    const flap = Math.sin(elapsed * 9 + i * 1.7) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap);
    ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
    ctx.stroke();
  }
  ctx.restore();
  void plane;
}

export function drawScene(ctx, view, state) {
  const { plane, targets, activeIndex, clouds, lights, elapsed } = state;
  const projector = makeProjector(view, plane);
  drawSky(ctx, view, plane, elapsed);
  ctx.save();
  ctx.translate(view.width / 2, view.height * 0.55);
  ctx.rotate((-plane.rollDeg * Math.PI) / 180 * 0.42);
  ctx.translate(-view.width / 2, -view.height * 0.55);
  drawTerrain(ctx, view, plane, projector);
  drawRunway(ctx, plane, projector, elapsed);
  drawVillageLights(ctx, projector, lights);
  drawLighthouse(ctx, projector, elapsed);
  targets.forEach((target, i) => {
    if (target.kind === "ring") drawRing(ctx, projector, target, i === activeIndex, elapsed);
    else if (target.kind === "cargo" || target.kind === "beacon") {
      drawGroundBeacon(ctx, projector, target, i === activeIndex, elapsed);
    }
  });
  drawBalloonsAndBirds(ctx, view, plane, projector, elapsed);
  drawClouds(ctx, projector, clouds);
  ctx.restore();
  return projector;
}

export function drawParticles(ctx, particles) {
  ctx.save();
  for (const particle of particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife) * 0.75;
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawAircraftChase(ctx, view, plane, elapsed) {
  const cx = view.width / 2;
  const cy = view.height * 0.678 + Math.sin(elapsed * 2.1) * 3;
  const size = Math.min(view.width, view.height * 1.6) * 0.242;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((plane.rollDeg * Math.PI) / 180 * 0.88);
  ctx.scale(1, 1 - Math.min(0.16, Math.abs(plane.pitchDeg) / 130));

  // Soft shadow-blob of dawn light beneath the airframe.
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = "#10182e";
  ctx.beginPath();
  ctx.ellipse(0, size * 0.24, size * 0.92, size * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const wingGradient = ctx.createLinearGradient(-size, 0, size, 0);
  wingGradient.addColorStop(0, "#155e75");
  wingGradient.addColorStop(0.5, "#2a9d8f");
  wingGradient.addColorStop(1, "#155e75");

  // Main wing, swept, with gold tips and lit ailerons.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * size * 0.08, -size * 0.05);
    ctx.lineTo(side * size * 1.02, size * 0.13);
    ctx.lineTo(side * size * 1.06, size * 0.24);
    ctx.lineTo(side * size * 0.3, size * 0.2);
    ctx.lineTo(side * size * 0.07, size * 0.16);
    ctx.closePath();
    ctx.fillStyle = wingGradient;
    ctx.fill();
    ctx.strokeStyle = "rgba(8,35,48,0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * size * 0.86, size * 0.105);
    ctx.lineTo(side * size * 1.02, size * 0.13);
    ctx.lineTo(side * size * 1.06, size * 0.24);
    ctx.lineTo(side * size * 0.88, size * 0.215);
    ctx.closePath();
    ctx.fillStyle = "#ffd166";
    ctx.fill();
    // Aileron deflection follows the bank.
    const deflect = plane.rollDeg * side * 0.0016;
    ctx.fillStyle = "rgba(240,248,255,0.85)";
    ctx.fillRect(
      side > 0 ? size * 0.58 : -size * 0.84,
      size * (0.185 + deflect),
      size * 0.26,
      size * 0.028,
    );
    // Engine nacelle and blurred propeller disc.
    const ex = side * size * 0.46;
    const ey = size * 0.075;
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = "#dfeaf2";
    ctx.beginPath();
    ctx.ellipse(ex, ey, size * 0.045, size * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(230,240,248,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(ex, ey, size * 0.045, size * 0.21, 0, 0, Math.PI * 2);
    ctx.stroke();
    const nacelle = ctx.createLinearGradient(ex - size * 0.07, ey, ex + size * 0.07, ey);
    nacelle.addColorStop(0, "#0f4c5c");
    nacelle.addColorStop(0.5, "#e9f2f5");
    nacelle.addColorStop(1, "#0f4c5c");
    ctx.fillStyle = nacelle;
    ctx.beginPath();
    ctx.ellipse(ex, ey + size * 0.035, size * 0.075, size * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex, ey, size * 0.032, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd166";
    ctx.fill();
    if (plane.boosting) {
      const flame = ctx.createLinearGradient(ex, ey + size * 0.12, ex, ey + size * 0.42);
      flame.addColorStop(0, "rgba(255,240,190,0.95)");
      flame.addColorStop(0.45, "rgba(255,150,70,0.75)");
      flame.addColorStop(1, "rgba(255,90,60,0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(ex - size * 0.045, ey + size * 0.13);
      ctx.lineTo(ex + size * 0.045, ey + size * 0.13);
      ctx.lineTo(ex, ey + size * (0.4 + Math.sin(elapsed * 31 + side) * 0.035));
      ctx.closePath();
      ctx.fill();
    }
  }

  // Fuselage: cream spine, teal belly, gold cheatline.
  const body = ctx.createLinearGradient(-size * 0.16, 0, size * 0.16, 0);
  body.addColorStop(0, "#b9cdd6");
  body.addColorStop(0.42, "#fdf6e9");
  body.addColorStop(0.72, "#e8dcc4");
  body.addColorStop(1, "#93aebc");
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.34);
  ctx.bezierCurveTo(size * 0.13, -size * 0.28, size * 0.17, -size * 0.02, size * 0.13, size * 0.2);
  ctx.bezierCurveTo(size * 0.09, size * 0.34, size * 0.045, size * 0.42, 0, size * 0.44);
  ctx.bezierCurveTo(-size * 0.045, size * 0.42, -size * 0.09, size * 0.34, -size * 0.13, size * 0.2);
  ctx.bezierCurveTo(-size * 0.17, -size * 0.02, -size * 0.13, -size * 0.28, 0, -size * 0.34);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = "rgba(20,45,60,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#e4572e";
  ctx.fillRect(-size * 0.028, -size * 0.3, size * 0.056, size * 0.68);

  // Canopy glass with dawn reflection and a visible pilot helmet.
  const canopy = ctx.createLinearGradient(-size * 0.09, -size * 0.3, size * 0.09, -size * 0.05);
  canopy.addColorStop(0, "#bfe8ff");
  canopy.addColorStop(0.45, "#2d6a8f");
  canopy.addColorStop(1, "#173f5c");
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.17, size * 0.088, size * 0.15, 0, 0, Math.PI * 2);
  ctx.fillStyle = canopy;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -size * 0.145, size * 0.038, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd166";
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.beginPath();
  ctx.ellipse(-size * 0.035, -size * 0.235, size * 0.026, size * 0.062, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Tailplane and tall striped fin.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * size * 0.04, size * 0.31);
    ctx.lineTo(side * size * 0.42, size * 0.4);
    ctx.lineTo(side * size * 0.43, size * 0.47);
    ctx.lineTo(side * size * 0.05, size * 0.42);
    ctx.closePath();
    ctx.fillStyle = "#1d7a8c";
    ctx.fill();
    ctx.strokeStyle = "rgba(8,35,48,0.6)";
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-size * 0.035, size * 0.42);
  ctx.lineTo(-size * 0.02, size * 0.08);
  ctx.quadraticCurveTo(0, size * 0.0, size * 0.045, size * 0.07);
  ctx.lineTo(size * 0.06, size * 0.42);
  ctx.closePath();
  ctx.fillStyle = "#e4572e";
  ctx.fill();
  ctx.strokeStyle = "rgba(90,30,20,0.6)";
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.font = `800 ${Math.round(size * 0.11)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("K7", size * 0.008, size * 0.27);

  // Gear legs and wheels when the gear is down.
  if (plane.gearDown) {
    ctx.strokeStyle = "#26313d";
    ctx.lineWidth = Math.max(3, size * 0.018);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * size * 0.3, size * 0.18);
      ctx.lineTo(side * size * 0.34, size * 0.36);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(side * size * 0.35, size * 0.4, size * 0.035, size * 0.055, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#161c24";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side * size * 0.35, size * 0.4, size * 0.016, 0, Math.PI * 2);
      ctx.fillStyle = "#cfd8de";
      ctx.fill();
    }
  }

  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = Math.sin(elapsed * 6.5) > 0.25;
  const lights = [
    { x: -size * 1.04, y: size * 0.19, colour: "#ff4d4d", on: true },
    { x: size * 1.04, y: size * 0.19, colour: "#39ff88", on: true },
    { x: 0, y: size * 0.45, colour: "#ffffff", on: blink },
  ];
  for (const light of lights) {
    if (!light.on) continue;
    const glow = ctx.createRadialGradient(light.x, light.y, 1, light.x, light.y, size * 0.09);
    glow.addColorStop(0, light.colour);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(light.x, light.y, size * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawCockpitFrame(ctx, view, plane, elapsed) {
  const { width, height } = view;
  ctx.save();
  // Nose and spinning prop arc ahead of the windscreen.
  ctx.fillStyle = "#fdf6e9";
  ctx.beginPath();
  ctx.moveTo(width * 0.425, height * 0.84);
  ctx.quadraticCurveTo(width * 0.5, height * 0.54, width * 0.575, height * 0.84);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e4572e";
  ctx.fillRect(width * 0.491, height * 0.585, width * 0.018, height * 0.25);
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = "#e8f2f8";
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.63, width * 0.028, height * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Canopy pillars and dashboard brow.
  ctx.fillStyle = "#14202e";
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, height * 0.3);
  ctx.lineTo(width * 0.07, height * 0.78);
  ctx.lineTo(width * 0.16, height);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(width, height);
  ctx.lineTo(width, height * 0.3);
  ctx.lineTo(width * 0.93, height * 0.78);
  ctx.lineTo(width * 0.84, height);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, height * 0.84);
  ctx.quadraticCurveTo(width / 2, height * 0.74, width, height * 0.84);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fillStyle = "#1b2a3a";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,209,102,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, height * 0.84);
  ctx.quadraticCurveTo(width / 2, height * 0.74, width, height * 0.84);
  ctx.stroke();
  void plane;
  void elapsed;
  ctx.restore();
}
