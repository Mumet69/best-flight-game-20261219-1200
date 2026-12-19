// aircraft.js — the little courier plane herself: a high-wing taildragger in
// cream and vermilion, drawn from the chase camera with a spinning prop disc,
// glass canopy, struts, spatted wheels, blinking nav lights and a tail that
// wags with the rudder. Also the cockpit frame for the low camera.

import { clamp, TAU } from "./util.js";

// Draw the plane centred at (cx, cy), `size` roughly the wingspan in pixels.
// `pose` carries roll/pitch in radians, propPhase, throttle and damage soot.
export function drawCourierPlane(ctx, cx, cy, size, pose, time) {
  const roll = pose.roll;
  const pitch = pose.pitch;
  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 2.3) * size * 0.006);
  ctx.rotate(roll * 0.92);
  const s = size / 300; // design units: wingspan 300
  ctx.scale(s, s * (1 - Math.abs(pitch) * 0.12));

  const cream = "#fdf3dd";
  const creamShade = "#e8d3ac";
  const vermilion = "#d64533";
  const vermilionDark = "#a83224";
  const ink = "#2b2f3a";

  // Soft shadow of the wings on nothing — a faint ellipse grounds the plane
  // against bright sea when she is low.
  ctx.fillStyle = "rgba(20,30,50,0.16)";
  ctx.beginPath();
  ctx.ellipse(0, 58, 148, 17, 0, 0, TAU);
  ctx.fill();

  // Propeller disc, seen past the nose: a translucent shimmering ellipse
  // with two blade ghosts sweeping through it.
  const propY = -96 - pitch * 26;
  const propR = 62;
  const disc = ctx.createRadialGradient(0, propY, 4, 0, propY, propR);
  disc.addColorStop(0, "rgba(240,240,235,0.03)");
  disc.addColorStop(0.78, "rgba(240,240,235,0.08)");
  disc.addColorStop(0.97, "rgba(255,255,255,0.22)");
  disc.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.ellipse(0, propY, propR, propR * 0.94, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(70,64,58,0.4)";
  ctx.lineWidth = 5;
  for (let i = 0; i < 2; i += 1) {
    const a = pose.propPhase + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 10, propY + Math.sin(a) * 10);
    ctx.lineTo(Math.cos(a) * propR * 0.96, propY + Math.sin(a) * propR * 0.9);
    ctx.stroke();
  }

  // Main wing: one long plank with rounded tips, vermilion tips and a
  // cream centre section. Slight dihedral lifts the tips.
  const wingY = -34;
  const tipLift = 13 + Math.abs(roll) * 6;
  const wingGrad = ctx.createLinearGradient(-150, 0, 150, 0);
  wingGrad.addColorStop(0, vermilionDark);
  wingGrad.addColorStop(0.16, vermilion);
  wingGrad.addColorStop(0.3, cream);
  wingGrad.addColorStop(0.7, cream);
  wingGrad.addColorStop(0.84, vermilion);
  wingGrad.addColorStop(1, vermilionDark);
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-150, wingY - tipLift);
  ctx.quadraticCurveTo(-152, wingY - tipLift + 16, -136, wingY + 15);
  ctx.lineTo(-34, wingY + 24);
  ctx.lineTo(34, wingY + 24);
  ctx.lineTo(136, wingY + 15);
  ctx.quadraticCurveTo(152, wingY - tipLift + 16, 150, wingY - tipLift);
  ctx.quadraticCurveTo(70, wingY - 15, 0, wingY - 13);
  ctx.quadraticCurveTo(-70, wingY - 15, -150, wingY - tipLift);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(90,50,30,0.35)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Aileron hinge lines and roundels.
  ctx.strokeStyle = "rgba(90,50,30,0.3)";
  ctx.lineWidth = 1.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 88, wingY + 8);
    ctx.lineTo(side * 140, wingY - tipLift + 9);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(side * 112, wingY + 1, 11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = vermilion;
    ctx.beginPath();
    ctx.arc(side * 112, wingY + 1, 7.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★", side * 112, wingY + 1.5);
  }

  // Wing struts down to the fuselage.
  ctx.strokeStyle = creamShade;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 84, wingY + 12);
    ctx.lineTo(side * 19, 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 58, wingY + 15);
    ctx.lineTo(side * 19, 26);
    ctx.stroke();
  }

  // Fuselage: a tapered teardrop from spinner to tail post.
  const bodyGrad = ctx.createLinearGradient(-30, 0, 30, 0);
  bodyGrad.addColorStop(0, creamShade);
  bodyGrad.addColorStop(0.42, cream);
  bodyGrad.addColorStop(0.62, "#fffaf0");
  bodyGrad.addColorStop(1, creamShade);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -104 - pitch * 20);
  ctx.quadraticCurveTo(27, -88, 29, -46);
  ctx.quadraticCurveTo(30, 4, 20, 44);
  ctx.quadraticCurveTo(13, 74, 5, 96);
  ctx.lineTo(-5, 96);
  ctx.quadraticCurveTo(-13, 74, -20, 44);
  ctx.quadraticCurveTo(-30, 4, -29, -46);
  ctx.quadraticCurveTo(-27, -88, 0, -104 - pitch * 20);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(90,50,30,0.3)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Vermilion cheatline sweeping to the tail.
  ctx.fillStyle = vermilion;
  ctx.beginPath();
  ctx.moveTo(-29, -30);
  ctx.quadraticCurveTo(0, -16, 29, -30);
  ctx.quadraticCurveTo(27, 18, 15, 58);
  ctx.quadraticCurveTo(0, 44, -15, 58);
  ctx.quadraticCurveTo(-27, 18, -29, -30);
  ctx.closePath();
  ctx.globalAlpha = 0.92;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Engine cowling and spinner.
  ctx.fillStyle = vermilionDark;
  ctx.beginPath();
  ctx.ellipse(0, -92 - pitch * 20, 21, 17, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f4f1e6";
  ctx.beginPath();
  ctx.ellipse(0, -100 - pitch * 20, 8, 11, 0, 0, TAU);
  ctx.fill();

  // Canopy glass with a sky reflection and the pilot's helmet inside.
  const canopyY = -52;
  const glass = ctx.createLinearGradient(-18, canopyY - 26, 18, canopyY + 26);
  glass.addColorStop(0, "#bfe6f5");
  glass.addColorStop(0.45, "#5d93b8");
  glass.addColorStop(1, "#2e4d6e");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, canopyY - 34);
  ctx.quadraticCurveTo(19, canopyY - 24, 18, canopyY + 8);
  ctx.quadraticCurveTo(16, canopyY + 30, 0, canopyY + 34);
  ctx.quadraticCurveTo(-16, canopyY + 30, -18, canopyY + 8);
  ctx.quadraticCurveTo(-19, canopyY - 24, 0, canopyY - 34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = "#f2c14e"; // helmet
  ctx.beginPath();
  ctx.arc(0, canopyY + 4, 8.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#8a5a3b"; // scarf trailing in the slipstream
  ctx.beginPath();
  ctx.moveTo(4, canopyY + 10);
  ctx.quadraticCurveTo(16 + Math.sin(time * 7) * 3, canopyY + 20, 10, canopyY + 34);
  ctx.quadraticCurveTo(4, canopyY + 26, 0, canopyY + 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath();
  ctx.ellipse(-7, canopyY - 14, 4.6, 13, 0.4, 0, TAU);
  ctx.fill();
  // Canopy frame bars.
  ctx.strokeStyle = "rgba(30,36,48,0.75)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, canopyY - 34);
  ctx.lineTo(0, canopyY + 34);
  ctx.moveTo(-18, canopyY - 2);
  ctx.quadraticCurveTo(0, canopyY + 6, 18, canopyY - 2);
  ctx.stroke();

  // Fixed gear with wheel spats, tucked under the wing.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 16, 22);
    ctx.lineTo(side * 42, 52);
    ctx.stroke();
    ctx.fillStyle = vermilion;
    ctx.beginPath();
    ctx.ellipse(side * 45, 58, 13, 19, side * 0.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#f4f1e6";
    ctx.beginPath();
    ctx.ellipse(side * 45, 66, 7.5, 10, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(side * 45, 66, 3.4, 0, TAU);
    ctx.fill();
  }

  // Tailplane and fin; the rudder deflects with the turn.
  const rudder = clamp(pose.rudder || 0, -1, 1) * 9;
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(-58, 88);
  ctx.quadraticCurveTo(-60, 100, -46, 102);
  ctx.lineTo(46, 102);
  ctx.quadraticCurveTo(60, 100, 58, 88);
  ctx.quadraticCurveTo(0, 78, -58, 88);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(90,50,30,0.3)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = vermilion;
  ctx.beginPath();
  ctx.moveTo(-7, 96);
  ctx.quadraticCurveTo(-6, 58, 2, 40);
  ctx.quadraticCurveTo(12, 34, 15, 48);
  ctx.quadraticCurveTo(14, 76, 9 + rudder, 98);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.font = "700 13px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("★", 4, 66);
  ctx.fillStyle = ink;
  ctx.font = "700 8.5px 'Segoe UI', sans-serif";
  ctx.fillText("SW-1", 4, 82);

  // Navigation lights: red port, green starboard, white tail strobe.
  const strobe = (time * 1.4) % 1 < 0.07;
  const light = (x, y, colour, r, on) => {
    if (!on) return;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.55, 0, TAU);
    ctx.fill();
  };
  light(-149, wingY - tipLift + 6, "rgba(255,70,60,0.9)", 6, true);
  light(149, wingY - tipLift + 6, "rgba(80,255,140,0.9)", 6, true);
  light(0, 100, "rgba(255,255,255,0.95)", 7, strobe);
  // Beacon on the fin pulses amber.
  light(6, 42, "rgba(255,170,60,0.9)", 5, Math.sin(time * 5.2) > 0.25);

  // Damage soot streaks when the hull is hurt.
  if (pose.damage > 0.25) {
    ctx.fillStyle = `rgba(40,36,34,${0.34 * pose.damage})`;
    ctx.beginPath();
    ctx.ellipse(9, -70, 9, 30, 0.16, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-13, -6, 7, 24, -0.1, 0, TAU);
    ctx.fill();
  }

  // Boost flame licking from the exhausts.
  if (pose.boost) {
    for (const side of [-1, 1]) {
      const flame = ctx.createLinearGradient(side * 17, -66, side * 24, -18);
      flame.addColorStop(0, "rgba(160,220,255,0.85)");
      flame.addColorStop(0.5, "rgba(255,170,70,0.55)");
      flame.addColorStop(1, "rgba(255,120,50,0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * 13, -68);
      ctx.quadraticCurveTo(side * 26, -40, side * 20, -14 - Math.sin(time * 31 + side) * 5);
      ctx.quadraticCurveTo(side * 13, -38, side * 10, -62);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// Cockpit frame for the low camera: glareshield, pillars and a lit panel
// with three round gauges. The world stays visible over the nose.
export function drawCockpitFrame(ctx, width, height, state, time) {
  const panelTop = height * 0.78;
  ctx.fillStyle = "#232936";
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, panelTop + 46);
  ctx.quadraticCurveTo(width * 0.5, panelTop - 34, width, panelTop + 46);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,180,84,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelTop + 46);
  ctx.quadraticCurveTo(width * 0.5, panelTop - 34, width, panelTop + 46);
  ctx.stroke();
  // Windscreen pillars.
  ctx.fillStyle = "rgba(28,33,46,0.88)";
  for (const side of [0, 1]) {
    const x = side === 0 ? width * 0.028 : width * 0.972;
    ctx.save();
    ctx.translate(x, height * 0.52);
    ctx.rotate(side === 0 ? 0.16 : -0.16);
    ctx.fillRect(-9, -height * 0.55, 18, height * 0.62);
    ctx.restore();
  }
  // Three backlit gauges: airspeed, horizon ball, altimeter.
  const gauges = [
    { x: width * 0.5 - 168, label: "KNOTS", value: state.speedKnots, max: 220 },
    { x: width * 0.5, label: "HORIZON", value: null, max: 1 },
    { x: width * 0.5 + 168, label: "ALT FT", value: state.altitudeFt, max: 6000 },
  ];
  for (const gauge of gauges) {
    const gy = panelTop + 74;
    const r = 56;
    ctx.fillStyle = "#12161f";
    ctx.beginPath();
    ctx.arc(gauge.x, gy, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#ffb454";
    ctx.lineWidth = 2.4;
    ctx.stroke();
    if (gauge.value === null) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(gauge.x, gy, r - 6, 0, TAU);
      ctx.clip();
      ctx.translate(gauge.x, gy);
      ctx.rotate(-state.roll);
      ctx.fillStyle = "#4d86b8";
      ctx.fillRect(-r, -r + state.pitch * 90, r * 2, r);
      ctx.fillStyle = "#8a6a44";
      ctx.fillRect(-r, state.pitch * 90, r * 2, r);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r, state.pitch * 90);
      ctx.lineTo(r, state.pitch * 90);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gauge.x - 26, gy);
      ctx.lineTo(gauge.x - 8, gy);
      ctx.lineTo(gauge.x, gy + 7);
      ctx.lineTo(gauge.x + 8, gy);
      ctx.lineTo(gauge.x + 26, gy);
      ctx.stroke();
    } else {
      for (let i = 0; i <= 10; i += 1) {
        const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
        ctx.strokeStyle = "rgba(244,234,216,0.8)";
        ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
        ctx.beginPath();
        ctx.moveTo(gauge.x + Math.cos(a) * (r - 12), gy + Math.sin(a) * (r - 12));
        ctx.lineTo(gauge.x + Math.cos(a) * (r - 5), gy + Math.sin(a) * (r - 5));
        ctx.stroke();
      }
      const frac = clamp(gauge.value / gauge.max, 0, 1);
      const needle = Math.PI * 0.75 + frac * Math.PI * 1.5;
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(gauge.x, gy);
      ctx.lineTo(gauge.x + Math.cos(needle) * (r - 14), gy + Math.sin(needle) * (r - 14));
      ctx.stroke();
      ctx.fillStyle = "#f4ead8";
      ctx.font = "700 17px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(Math.round(gauge.value)), gauge.x, gy + 30);
    }
    ctx.fillStyle = "#ffb454";
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(gauge.label, gauge.x, gy + r + 17);
  }
  // A little brass compass card wobbling on the glareshield.
  const cx = width * 0.5;
  const cy = panelTop + 6;
  ctx.fillStyle = "#12161f";
  ctx.beginPath();
  ctx.arc(cx, cy, 25, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#c9a45c";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-state.heading + Math.sin(time * 3.1) * 0.02);
  ctx.fillStyle = "#ff6a55";
  ctx.beginPath();
  ctx.moveTo(0, -19);
  ctx.lineTo(5, 0);
  ctx.lineTo(-5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f4ead8";
  ctx.font = "700 11px 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("N", 0, -8);
  ctx.restore();
}
