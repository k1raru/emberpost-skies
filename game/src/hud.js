// Instruments and overlays: compass tape, speed and altitude tapes, throttle,
// fuel and damage, minimap, target marker, warnings, title and debrief panels.
// Everything is drawn lit, like glass gauges at dawn.
import { WORLD, clamp, deg, feet, knots } from "./config.js";
import { groundAt } from "./world.js";

const INK = "#ffe9c4";
const DIM = "rgba(255,233,196,0.62)";
const PANEL = "rgba(16,22,38,0.72)";
const AMBER = "#ffc24d";
const GREEN = "#7be495";
const RED = "#ff6b5e";

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,201,110,0.4)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}
function text(ctx, s, x, y, size, color = INK, align = "center", weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Trebuchet MS, Segoe UI, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}

function compass(ctx, w, headingDeg) {
  const cw = Math.min(520, w * 0.52), x = w / 2 - cw / 2, y = 14;
  panel(ctx, x, y, cw, 46, 10);
  const pxPerDeg = cw / 120;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 6, y + 4, cw - 12, 38); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const hd = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    const sx = w / 2 + (hd - headingDeg > 180 ? hd - headingDeg - 360 : hd - headingDeg < -180 ? hd - headingDeg + 360 : hd - headingDeg) * pxPerDeg;
    const major = hd % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(sx, y + 30); ctx.lineTo(sx, y + (major ? 18 : 24)); ctx.stroke();
    if (major) {
      const label = { 0: "N", 90: "E", 180: "S", 270: "W" }[hd] || String(hd / 10).padStart(2, "0");
      text(ctx, label, sx, y + 15, 13, hd % 90 === 0 ? AMBER : INK);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 7, y + 40); ctx.lineTo(w / 2 + 7, y + 40); ctx.lineTo(w / 2, y + 30);
  ctx.closePath(); ctx.fill();
  text(ctx, `${String(Math.round(headingDeg)).padStart(3, "0")}°`, w / 2, y + 58, 15, AMBER);
}

function tape(ctx, x, y, h, value, step, fmt, label, dangerBelow = -Infinity) {
  panel(ctx, x, y, 74, h, 10);
  text(ctx, label, x + 37, y + 18, 11, DIM);
  const mid = y + h / 2 + 8;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 4, y + 22, 66, h - 28); ctx.clip();
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    const sy = mid - (v - value) * (h / (step * 7));
    ctx.strokeStyle = v < dangerBelow ? RED : DIM;
    ctx.beginPath(); ctx.moveTo(x + 48, sy); ctx.lineTo(x + 62, sy); ctx.stroke();
    text(ctx, fmt(v), x + 44, sy + 4, 12, v < dangerBelow ? RED : INK, "right", 600);
  }
  ctx.restore();
  ctx.fillStyle = "rgba(255,194,77,0.92)";
  ctx.beginPath(); ctx.roundRect(x + 8, mid - 14, 58, 28, 6); ctx.fill();
  text(ctx, fmt(Math.round(value)), x + 37, mid + 6, 17, "#241a08");
}

function bar(ctx, x, y, w, frac, color, label, valueText) {
  text(ctx, label, x, y - 5, 11, DIM, "left");
  text(ctx, valueText, x + w, y - 5, 11, INK, "right");
  ctx.beginPath(); ctx.roundRect(x, y, w, 11, 5);
  ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, w * clamp(frac, 0, 1)), 11, 5);
  ctx.fillStyle = color; ctx.fill();
}

function minimap(ctx, x, y, size, plane, sortie, ringIndex) {
  panel(ctx, x, y, size, size, 12);
  const scale = size / 5200;
  const mx = (wx) => x + size / 2 + wx * scale;
  const my = (wz) => y + size / 2 - wz * scale;
  // Coast blobs so the chart reads as the archipelago.
  ctx.fillStyle = "rgba(120,180,110,0.34)";
  for (const [ix, iz, r] of [[0, 0, 1500], [1500, 900, 1050], [-1600, 900, 1150], [900, -1500, 950], [-1300, -1300, 900]]) {
    ctx.beginPath(); ctx.arc(mx(ix), my(iz), r * scale, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = "rgba(255,240,210,0.9)";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(mx(0), my(-310)); ctx.lineTo(mx(0), my(310)); ctx.stroke();
  sortie.rings.forEach(([rx, rz], i) => {
    ctx.strokeStyle = i < ringIndex ? GREEN : i === ringIndex ? AMBER : "rgba(84,216,208,0.85)";
    ctx.lineWidth = i === ringIndex ? 3 : 2;
    ctx.beginPath(); ctx.arc(mx(rx), my(rz), i === ringIndex ? 8 : 6, 0, 7); ctx.stroke();
    text(ctx, String(i + 1), mx(rx), my(rz) + 3.5, 9, INK);
  });
  ctx.save();
  ctx.translate(mx(plane.x), my(plane.z));
  ctx.rotate(plane.heading);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, "N", x + size - 14, y + 18, 12, AMBER);
}

function gauge(ctx, cx, cy, r, frac, label, value, color) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = "rgba(10,14,24,0.88)"; ctx.fill();
  ctx.strokeStyle = "rgba(255,201,110,0.55)"; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = DIM;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10)); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, 7); ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 10, DIM);
  text(ctx, value, cx, cy + r * 0.78, 12, INK);
}

export function drawHud(ctx, w, h, state, view) {
  const { plane, sortie, ringIndex, score, mode, message, warn } = state;
  const headingDeg = deg(plane.heading);
  compass(ctx, w, headingDeg);
  tape(ctx, 16, h * 0.3, h * 0.4, knots(plane.speed), 20, (v) => String(v), "KNOTS", 52);
  tape(ctx, w - 90, h * 0.3, h * 0.4, feet(plane.y), 200, (v) => String(v), "ALT FT");

  // Sortie card, top-left.
  panel(ctx, 16, 14, 292, 74, 12);
  text(ctx, sortie.name, 30, 38, 16, INK, "left");
  text(ctx, ringIndex < sortie.rings.length
    ? `Ring ${ringIndex + 1} of ${sortie.rings.length} · score ${score}`
    : `All rings threaded · land her home · score ${score}`, 30, 60, 13.5, DIM, "left", 600);
  text(ctx, `AGL ${feet(Math.max(0, plane.y - groundAt(plane.x, plane.z)))} ft · VS ${Math.round(plane.vertical * 196.85)} fpm`, 30, 79, 12.5, DIM, "left", 600);

  // Engine card, bottom-left.
  const ey = h - 118;
  panel(ctx, 16, ey, 252, 102, 12);
  bar(ctx, 30, ey + 28, 224, plane.throttle, AMBER, "THROTTLE", `${Math.round(plane.throttle * 100)}%`);
  bar(ctx, 30, ey + 58, 224, plane.fuel / 100, plane.fuel < 22 ? RED : GREEN, "FUEL", `${Math.round(plane.fuel)}`);
  bar(ctx, 30, ey + 88, 224, plane.damage / 100, plane.damage > 55 ? RED : "#e8a13c", "DAMAGE", `${Math.round(plane.damage)}%`);

  minimap(ctx, w - 196, h - 196, 180, plane, sortie, ringIndex);

  // Target marker, clamped to the screen edge with a bearing arrow.
  if (view) {
    const dist = view.targetDistance > 1000
      ? `${(view.targetDistance / 1000).toFixed(1)} km`
      : `${Math.round(view.targetDistance)} m`;
    let tx = w / 2, ty = h * 0.3;
    if (view.targetScreen && Math.abs(view.targetBearing) < 1.25) {
      tx = clamp(view.targetScreen.x, 90, w - 90);
      ty = clamp(view.targetScreen.y, 96, h - 130);
    } else {
      tx = w / 2 + Math.sign(view.targetBearing || 1) * (w / 2 - 110);
    }
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(clamp(view.targetBearing, -1.2, 1.2));
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(10, 8); ctx.lineTo(0, 2); ctx.lineTo(-10, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, `${view.targetLabel} · ${dist}`, tx, ty + 30, 14, AMBER);
  }

  // Centre reticle.
  ctx.strokeStyle = "rgba(255,240,210,0.75)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 13, 0, 7);
  ctx.moveTo(w / 2 - 26, h / 2); ctx.lineTo(w / 2 - 17, h / 2);
  ctx.moveTo(w / 2 + 17, h / 2); ctx.lineTo(w / 2 + 26, h / 2);
  ctx.stroke();

  if (mode === "cockpit") {
    const gy = h - 86, r = 54;
    panel(ctx, w / 2 - 330, h - 168, 660, 168, 18);
    gauge(ctx, w / 2 - 240, gy, r, knots(plane.speed) / 200, "KNOTS", String(knots(plane.speed)), AMBER);
    gauge(ctx, w / 2 - 120, gy, r, (headingDeg % 360) / 360, "HEADING", `${String(Math.round(headingDeg)).padStart(3, "0")}°`, GREEN);
    gauge(ctx, w / 2, gy, r, feet(plane.y) / 3200, "ALT FT", String(feet(plane.y)), AMBER);
    gauge(ctx, w / 2 + 120, gy, r, plane.throttle, "THROTTLE", `${Math.round(plane.throttle * 100)}%`, "#e8a13c");
    gauge(ctx, w / 2 + 240, gy, r, plane.fuel / 100, "FUEL", String(Math.round(plane.fuel)), plane.fuel < 22 ? RED : GREEN);
  }

  if (warn) {
    const blink = Math.sin(performance.now() / 160) > -0.25;
    if (blink) {
      panel(ctx, w / 2 - 150, 96, 300, 42, 10);
      text(ctx, warn, w / 2, 124, 19, RED);
    }
  }
  if (message) {
    ctx.font = "700 20px Trebuchet MS, Segoe UI, sans-serif";
    const mw = Math.min(w - 40, ctx.measureText(message).width + 56);
    panel(ctx, w / 2 - mw / 2, h * 0.2, mw, 52, 12);
    text(ctx, message, w / 2, h * 0.2 + 34, 20, INK);
  }
}

export function drawTitle(ctx, w, h, sortie, totalScore) {
  const pw = Math.min(680, w * 0.9), ph = 430;
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2 - 30;
  panel(ctx, x, y, pw, ph, 20);
  text(ctx, "EMBERPOST SKIES", w / 2, y + 72, 46, "#ffd9a0");
  text(ctx, "The dawn mail run over the Gullrock archipelago", w / 2, y + 104, 17, DIM, "center", 600);
  text(ctx, sortie.name, w / 2, y + 148, 21, AMBER);
  text(ctx, sortie.brief, w / 2, y + 176, 15.5, INK, "center", 600);
  const lines = [
    "W / S — throttle        ↑ ↓ — stick (pull ↓ to climb)",
    "← → or A / D — bank     mouse — gentle steering",
    "C — chase / cockpit     P — pause     R — restart sortie",
    "Thread every gold ring, then land on the home strip.",
    "Watch the tank, the stall, and how hard she arrives.",
  ];
  lines.forEach((s, i) => text(ctx, s, w / 2, y + 222 + i * 30, 16, i < 3 ? INK : DIM, "center", 600));
  if (totalScore) text(ctx, `Campaign score so far: ${totalScore}`, w / 2, y + ph - 66, 15, GREEN);
  const pulse = 0.75 + Math.sin(performance.now() / 320) * 0.25;
  ctx.save(); ctx.globalAlpha = pulse;
  text(ctx, "Press ENTER or click to roll", w / 2, y + ph - 30, 21, AMBER);
  ctx.restore();
}

export function drawDebrief(ctx, w, h, title, lines, prompt) {
  const pw = Math.min(620, w * 0.9), ph = 120 + lines.length * 32 + 70;
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 20);
  text(ctx, title, w / 2, y + 58, 32, "#ffd9a0");
  lines.forEach((s, i) => text(ctx, s, w / 2, y + 104 + i * 32, 17, INK, "center", 600));
  const pulse = 0.75 + Math.sin(performance.now() / 320) * 0.25;
  ctx.save(); ctx.globalAlpha = pulse;
  text(ctx, prompt, w / 2, y + ph - 28, 19, AMBER);
  ctx.restore();
}
