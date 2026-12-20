// The view: a software 3D renderer on plain canvas. Dawn sky, island terrain,
// sea, village, lighthouse, beacon rings, the strip, and the mail plane herself
// in chase view (or her nose and prop in cockpit view).
import { WORLD, clamp, lerp, wrapAngle } from "./config.js";
import { terrainHeight, TREES, HOUSES, HANGARS, LIGHTHOUSE, CLOUDS } from "./world.js";

const FOG = [246, 183, 140];
const mix = (c, t) => `rgb(${c.map((v, i) => Math.round(lerp(v, FOG[i], t))).join(",")})`;

export function makeCamera(plane, mode) {
  if (mode === "cockpit") {
    return {
      x: plane.x, y: plane.y + 2.4, z: plane.z,
      heading: plane.heading, pitch: plane.pitch * 0.85, roll: plane.bank * 0.8,
    };
  }
  const back = 34, up = 11;
  return {
    x: plane.x - Math.sin(plane.heading) * back,
    y: plane.y + up - plane.pitch * 9,
    z: plane.z - Math.cos(plane.heading) * back,
    heading: plane.heading, pitch: plane.pitch * 0.55 - 0.06, roll: plane.bank * 0.45,
  };
}

function projector(cam, w, h) {
  const f = h * 0.95;
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
  const sr = Math.sin(cam.roll), cr = Math.cos(cam.roll);
  const raw = (x, y, z) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cx = dx * ch - dz * sh;
    const cz0 = dx * sh + dz * ch;
    return { cx, cy: dy * cp - cz0 * sp, cz: dy * sp + cz0 * cp };
  };
  const screen = (r) => {
    let sx = (r.cx / r.cz) * f, sy = -(r.cy / r.cz) * f;
    const rx = sx * cr - sy * sr, ry = sx * sr + sy * cr;
    return { x: w / 2 + rx, y: h / 2 + ry, z: r.cz, s: f / r.cz };
  };
  const P = (x, y, z) => {
    const r = raw(x, y, z);
    return r.cz < 4 ? null : screen(r);
  };
  // Polygon from world points, clipped against the near plane so terrain
  // beside or behind the camera can never smear across the sky.
  P.poly = (ctx, worldPts, fill) => {
    let pts = worldPts.map(([x, y, z]) => raw(x, y, z));
    const clipped = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const aIn = a.cz >= 6, bIn = b.cz >= 6;
      if (aIn) clipped.push(a);
      if (aIn !== bIn) {
        const t = (6 - a.cz) / (b.cz - a.cz);
        clipped.push({
          cx: a.cx + (b.cx - a.cx) * t,
          cy: a.cy + (b.cy - a.cy) * t,
          cz: 6,
        });
      }
    }
    if (clipped.length < 3) return;
    poly(ctx, clipped.map(screen), fill);
  };
  P.depth = (x, y, z) => raw(x, y, z).cz;
  return P;
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function terrainColor(hgt, slope, depth, x, z) {
  let c;
  if (hgt < 1.5) c = [38, 96, 128];                    // sea
  else if (hgt < 5) c = [222, 196, 140];               // sand
  else if (hgt < 46) c = [96, 148, 82];                // meadow
  else if (hgt < 105) c = [62, 116, 74];               // pine slopes
  else if (hgt < 175) c = [112, 104, 96];              // rock
  else c = [238, 240, 244];                            // snow caps
  const shade = clamp(1 - slope * 0.55 + ((x * 7 + z * 13) % 5) * 0.012, 0.62, 1.08);
  c = c.map((v) => clamp(v * shade, 0, 255));
  return mix(c, clamp(depth / 5200, 0, 0.82));
}

function drawTerrain(ctx, P, cam, time) {
  const step = 72, range = 1650;
  const ox = Math.round(cam.x / step) * step, oz = Math.round(cam.z / step) * step;
  const cells = [];
  for (let gx = -range; gx < range; gx += step) {
    for (let gz = -range; gz < range; gz += step) {
      const x = ox + gx, z = oz + gz;
      const corners = [
        [x, z], [x + step, z], [x + step, z + step], [x, z + step],
      ].map(([px, pz]) => ({ x: px, z: pz, h: terrainHeight(px, pz) }));
      const depths = corners.map((c) => P.depth(c.x, Math.max(c.h, 0), c.z));
      if (depths.every((d) => d < 6)) continue;
      const depth = depths.reduce((a, d) => a + Math.max(d, 6), 0) / depths.length;
      if (depth > 3400) continue;
      cells.push({ corners, depth });
    }
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const { corners, depth } of cells) {
    const hAvg = corners.reduce((a, c) => a + c.h, 0) / 4;
    const slope = Math.max(...corners.map((c) => c.h)) - Math.min(...corners.map((c) => c.h));
    const pts = corners.map((c) => [c.x, Math.max(c.h, 0), c.z]);
    let col = terrainColor(hAvg, slope / step, depth, corners[0].x, corners[0].z);
    if (hAvg < 1.5) {
      const sparkle = 0.5 + 0.5 * Math.sin(time * 1.7 + corners[0].x * 0.05 + corners[0].z * 0.04);
      col = mix([36 + sparkle * 14, 100 + sparkle * 16, 134 + sparkle * 14], clamp(depth / 5200, 0, 0.82));
    }
    P.poly(ctx, pts, col);
  }
}

function drawRunway(ctx, P) {
  const rw = WORLD.runway, hw = rw.width / 2, hl = rw.length / 2, y = rw.elevation + 0.4;
  P.poly(ctx, [[-hw, y, -hl], [hw, y, -hl], [hw, y, hl], [-hw, y, hl]], "#3d4149");
  P.poly(ctx, [[-hw - 3, y - 0.2, -hl - 8], [-hw, y, -hl], [-hw, y, hl], [-hw - 3, y - 0.2, hl + 8]], "#2f333b");
  P.poly(ctx, [[hw, y, -hl], [hw + 3, y - 0.2, -hl - 8], [hw + 3, y - 0.2, hl + 8], [hw, y, hl]], "#2f333b");
  for (let z = -hl + 34; z < hl - 20; z += 62) {
    P.poly(ctx, [[-1.6, y + 0.15, z], [1.6, y + 0.15, z], [1.6, y + 0.15, z + 30], [-1.6, y + 0.15, z + 30]], "#f4ead2");
  }
  for (const end of [-hl + 12, hl - 30]) {
    for (let i = -3; i <= 3; i++) {
      if (!i) continue;
      P.poly(ctx, [[i * 5.4 - 1.7, y + 0.15, end], [i * 5.4 + 1.7, y + 0.15, end], [i * 5.4 + 1.7, y + 0.15, end + 18], [i * 5.4 - 1.7, y + 0.15, end + 18]], "#f8f3e2");
    }
  }
  ctx.fillStyle = "#ffd76a";
  for (let z = -hl; z <= hl; z += 52) {
    for (const sx of [-hw - 4, hw + 4]) {
      const p = P(sx, y + 1.2, z);
      if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 1.5, 1, 4), 0, 7); ctx.fill(); }
    }
  }
}

function drawBox(ctx, P, b, height, wall, roof) {
  const hw = b.w / 2, hd = b.d / 2, y0 = b.h, y1 = b.h + height;
  const c = [
    P(b.x - hw, y0, b.z - hd), P(b.x + hw, y0, b.z - hd),
    P(b.x + hw, y0, b.z + hd), P(b.x - hw, y0, b.z + hd),
  ];
  const t = [
    P(b.x - hw, y1, b.z - hd), P(b.x + hw, y1, b.z - hd),
    P(b.x + hw, y1, b.z + hd), P(b.x - hw, y1, b.z + hd),
  ];
  if (c.some((p) => !p) || t.some((p) => !p)) return;
  const depth = c[0].z;
  const fogT = clamp(depth / 5200, 0, 0.8);
  const shade = (hex, k) => {
    const n = parseInt(hex.slice(1), 16);
    return mix([((n >> 16) & 255) * k, ((n >> 8) & 255) * k, (n & 255) * k], fogT);
  };
  poly(ctx, [c[0], c[1], t[1], t[0]], shade(wall, 0.82));
  poly(ctx, [c[1], c[2], t[2], t[1]], shade(wall, 0.66));
  poly(ctx, [c[2], c[3], t[3], t[2]], shade(wall, 0.94));
  poly(ctx, [c[3], c[0], t[0], t[3]], shade(wall, 0.74));
  const ridgeA = P(b.x - hw, y1 + height * 0.55, b.z), ridgeB = P(b.x + hw, y1 + height * 0.55, b.z);
  poly(ctx, [t[3], t[2], ridgeB, ridgeA], shade(roof, 1));
  poly(ctx, [t[1], t[0], ridgeA, ridgeB], shade(roof, 0.78));
  // Lit windows: the village is awake for the mail.
  ctx.fillStyle = "rgba(255,205,110,0.95)";
  for (let i = 0; i < 3; i++) {
    const wp = P(b.x - hw + (i + 0.5) * (b.w / 3), y0 + height * 0.45, b.z + hd + 0.2);
    if (wp) ctx.fillRect(wp.x - wp.s * 1.1, wp.y - wp.s * 1.4, wp.s * 2.2, wp.s * 2.8);
  }
}

function drawProps(ctx, P, cam, time) {
  const items = [];
  for (const t of TREES) {
    const d = Math.hypot(t.x - cam.x, t.z - cam.z);
    if (d < 2100) items.push({ d, kind: "tree", o: t });
  }
  for (const hse of HOUSES) {
    const d = Math.hypot(hse.x - cam.x, hse.z - cam.z);
    if (d < 2600) items.push({ d, kind: "house", o: hse });
  }
  for (const hg of HANGARS) items.push({ d: Math.hypot(hg.x - cam.x, hg.z - cam.z), kind: "hangar", o: hg });
  items.push({ d: Math.hypot(LIGHTHOUSE.x - cam.x, LIGHTHOUSE.z - cam.z), kind: "light", o: LIGHTHOUSE });
  items.sort((a, b) => b.d - a.d);
  for (const { kind, o } of items) {
    if (kind === "tree") {
      const base = P(o.x, o.h, o.z), top = P(o.x, o.h + 17 + o.r * 13, o.z);
      if (!base || !top) continue;
      const wdt = clamp(base.s * (5 + o.r * 4), 1, 26);
      ctx.fillStyle = mix([34, 84, 52], clamp(base.z / 5200, 0, 0.8));
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x - wdt, base.y);
      ctx.lineTo(base.x + wdt, base.y);
      ctx.closePath();
      ctx.fill();
    } else if (kind === "house") {
      drawBox(ctx, P, o, 11, o.wall, o.roof);
    } else if (kind === "hangar") {
      drawBox(ctx, P, o, 17, "#8b97a3", "#5d6a76");
    } else {
      const base = P(o.x, o.h, o.z), top = P(o.x, o.h + 64, o.z);
      if (!base || !top) continue;
      const wdt = clamp(base.s * 7, 2, 40);
      for (let i = 0; i < 4; i++) {
        const yA = lerp(base.y, top.y, i / 4), yB = lerp(base.y, top.y, (i + 1) / 4);
        const wA = wdt * (1 - i * 0.13), wB = wdt * (1 - (i + 1) * 0.13);
        ctx.fillStyle = i % 2 ? "#c8452c" : "#f2ead8";
        ctx.beginPath();
        ctx.moveTo(base.x - wA, yA); ctx.lineTo(base.x + wA, yA);
        ctx.lineTo(base.x + wB, yB); ctx.lineTo(base.x - wB, yB);
        ctx.closePath(); ctx.fill();
      }
      const beamA = time * 0.55;
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x + Math.cos(beamA) * wdt * 15, top.y + Math.sin(beamA) * wdt * 3.2 - wdt * 1.6);
      ctx.lineTo(top.x + Math.cos(beamA) * wdt * 15, top.y + Math.sin(beamA) * wdt * 3.2 + wdt * 1.6);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#fff3b0";
      ctx.beginPath(); ctx.arc(top.x, top.y, clamp(wdt * 0.42, 2, 12), 0, 7); ctx.fill();
    }
  }
}

function drawRings(ctx, P, sortie, ringIndex, time) {
  sortie.rings.forEach(([x, z, alt, radius], i) => {
    const done = i < ringIndex, next = i === ringIndex;
    const centre = P(x, alt, z);
    if (!centre || centre.z < radius * 1.15) return;
    const ground = P(x, Math.max(terrainHeight(x, z), 0), z);
    if (ground && next) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,190,80,0.4)";
      ctx.setLineDash([6, 9]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(ground.x, ground.y); ctx.stroke();
      ctx.restore();
    }
    const pulse = next ? 1 + Math.sin(time * 4) * 0.045 : 1;
    const rPx = radius * centre.s * pulse;
    if (rPx < 3) return;
    ctx.save();
    ctx.lineWidth = clamp(centre.s * 3.4, 2, 15);
    ctx.strokeStyle = done ? "rgba(110,220,150,0.55)" : next ? "#ffc24d" : "rgba(84,216,208,0.8)";
    ctx.shadowColor = next ? "#ff9d2e" : "transparent";
    ctx.shadowBlur = next ? 22 : 0;
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, rPx, rPx * 0.94, 0, 0, 7);
    ctx.stroke();
    ctx.lineWidth *= 0.45;
    ctx.strokeStyle = done ? "rgba(190,255,210,0.5)" : next ? "#fff0c0" : "rgba(200,255,250,0.75)";
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, rPx, rPx * 0.94, 0, 0, 7);
    ctx.stroke();
    // Beacon lamps around the rim.
    ctx.fillStyle = next ? "#ffe9a8" : "rgba(190,255,248,0.9)";
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + time * (next ? 0.7 : 0.15);
      ctx.beginPath();
      ctx.arc(centre.x + Math.cos(a) * rPx, centre.y + Math.sin(a) * rPx * 0.94, clamp(centre.s * 1.7, 1.2, 6), 0, 7);
      ctx.fill();
    }
    if (next) {
      ctx.fillStyle = "#fff7dd";
      ctx.font = `700 ${clamp(centre.s * 13, 13, 30)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(String(i + 1), centre.x, centre.y - rPx - 12);
    }
    ctx.restore();
  });
}

function drawPlaneChase(ctx, w, h, plane, time) {
  const cx = w / 2 - plane.bank * w * 0.035;
  const cy = h * 0.585 + plane.pitch * h * 0.05 + Math.sin(time * 2.1) * 2;
  const s = Math.min(w, h) / 460;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.72);
  ctx.scale(s, s);
  // Wing, seen from behind-above: two tapered panels with roundels.
  const wing = (dir) => {
    ctx.beginPath();
    ctx.moveTo(dir * 14, -6);
    ctx.lineTo(dir * 148, 16);
    ctx.quadraticCurveTo(dir * 158, 24, dir * 146, 32);
    ctx.lineTo(dir * 16, 22);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -8, 0, 34);
    g.addColorStop(0, "#e8572a");
    g.addColorStop(1, "#b23a1d");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = "#f7e8c8";
    ctx.beginPath(); ctx.arc(dir * 108, 20, 13, 0, 7); ctx.fill();
    ctx.fillStyle = "#28536e";
    ctx.beginPath(); ctx.arc(dir * 108, 20, 8, 0, 7); ctx.fill();
    ctx.fillStyle = dir < 0 ? "#ff4b4b" : "#4bff88";
    ctx.beginPath(); ctx.arc(dir * 150, 24, 4.5, 0, 7); ctx.fill();
  };
  wing(-1); wing(1);
  // Tailplane and fin.
  ctx.fillStyle = "#c8451f";
  ctx.beginPath();
  ctx.moveTo(-58, 74); ctx.lineTo(58, 74); ctx.lineTo(44, 90); ctx.lineTo(-44, 90);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-5, 88); ctx.lineTo(0, 34); ctx.lineTo(7, 88);
  ctx.closePath();
  ctx.fillStyle = "#e8572a"; ctx.fill();
  ctx.fillStyle = "#f7e8c8";
  ctx.font = "700 17px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("✉", 1, 76);
  // Fuselage spine from tail to cowling.
  const body = ctx.createLinearGradient(-20, 0, 20, 0);
  body.addColorStop(0, "#9c3a20");
  body.addColorStop(0.5, "#f2e3c2");
  body.addColorStop(1, "#9c3a20");
  ctx.beginPath();
  ctx.moveTo(-17, 88);
  ctx.quadraticCurveTo(-21, 10, -13, -58);
  ctx.quadraticCurveTo(0, -76, 13, -58);
  ctx.quadraticCurveTo(21, 10, 17, 88);
  ctx.quadraticCurveTo(0, 97, -17, 88);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  // Canopy glass with dawn on it.
  const glass = ctx.createLinearGradient(0, -52, 0, 6);
  glass.addColorStop(0, "#bfe6f2");
  glass.addColorStop(0.55, "#3d7ea6");
  glass.addColorStop(1, "#1d4258");
  ctx.beginPath();
  ctx.ellipse(0, -22, 12.5, 31, 0, 0, 7);
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath(); ctx.ellipse(-4.5, -38, 3.6, 11, 0.25, 0, 7); ctx.fill();
  // Parcel crate strapped behind the canopy.
  ctx.fillStyle = "#8a5a33";
  ctx.fillRect(-13, 24, 26, 20);
  ctx.strokeStyle = "#5e3b1f";
  ctx.lineWidth = 2.4;
  ctx.strokeRect(-13, 24, 26, 20);
  ctx.beginPath(); ctx.moveTo(-13, 34); ctx.lineTo(13, 34); ctx.stroke();
  // Propeller blur disc at the nose.
  ctx.save();
  ctx.globalAlpha = 0.16 + plane.throttle * 0.12;
  ctx.fillStyle = "#20242c";
  ctx.beginPath(); ctx.ellipse(0, -72, 56, 9, 0, 0, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(30,34,42,0.55)";
  ctx.lineWidth = 3;
  const pa = plane.propAngle;
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * -54, -72 + Math.sin(pa) * 7);
  ctx.lineTo(Math.cos(pa) * 54, -72 - Math.sin(pa) * 7);
  ctx.stroke();
  ctx.restore();
}

function drawCockpitNose(ctx, w, h, plane) {
  const cx = w / 2, cy = h * 0.86 + plane.pitch * h * 0.04;
  const s = Math.min(w, h) / 420;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.35);
  ctx.scale(s, s);
  const cowl = ctx.createLinearGradient(0, -120, 0, 60);
  cowl.addColorStop(0, "#d94f24");
  cowl.addColorStop(1, "#7e2c14");
  ctx.beginPath();
  ctx.moveTo(-150, 90);
  ctx.quadraticCurveTo(-95, -95, 0, -118);
  ctx.quadraticCurveTo(95, -95, 150, 90);
  ctx.closePath();
  ctx.fillStyle = cowl;
  ctx.fill();
  ctx.fillStyle = "#f2e3c2";
  ctx.beginPath(); ctx.ellipse(0, -92, 20, 10, 0, 0, 7); ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.07 + plane.throttle * 0.06;
  ctx.fillStyle = "#14181f";
  ctx.beginPath(); ctx.ellipse(0, -112, 150, 17, 0, 0, 7); ctx.fill();
  ctx.restore();
  ctx.restore();
}

export function drawScene(ctx, w, h, state) {
  const { plane, sortie, ringIndex, mode, time, particles } = state;
  const cam = makeCamera(plane, mode);
  const P = projector(cam, w, h);

  // Dawn sky.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#27356e");
  sky.addColorStop(0.42, "#6f6aa8");
  sky.addColorStop(0.62, "#e88a5f");
  sky.addColorStop(0.74, "#f7bd7f");
  sky.addColorStop(1, "#2c5d78");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Sun low in the east; it swings across the sky as she turns.
  const sunBearing = wrapAngle(Math.PI / 2 - cam.heading);
  if (Math.abs(sunBearing) < 1.5) {
    const sx = w / 2 + Math.tan(sunBearing) * h * 0.95;
    const sy = h * 0.52 + cam.pitch * h * 0.8;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, h * 0.42);
    glow.addColorStop(0, "rgba(255,240,190,0.95)");
    glow.addColorStop(0.12, "rgba(255,196,110,0.55)");
    glow.addColorStop(1, "rgba(255,160,90,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath(); ctx.arc(sx, sy, h * 0.035, 0, 7); ctx.fill();
  }
  // Far sea to the horizon.
  P.poly(ctx, [
    [cam.x - 9000, 0, cam.z - 9000], [cam.x + 9000, 0, cam.z - 9000],
    [cam.x + 9000, 0, cam.z + 9000], [cam.x - 9000, 0, cam.z + 9000],
  ], mix([40, 102, 134], 0.45));

  drawTerrain(ctx, P, cam, time);
  drawRunway(ctx, P);
  drawProps(ctx, P, cam, time);
  drawRings(ctx, P, sortie, ringIndex, time);

  // Clouds, soft dawn-lit ellipses.
  const clouds = CLOUDS
    .map((c) => ({ c, p: P(c.x + (time * 6) % 600, c.y, c.z) }))
    .filter((o) => o.p && o.p.z > 220)
    .sort((a, b) => b.p.z - a.p.z);
  for (const { c, p } of clouds) {
    const rw = c.s * p.s, rh = rw * 0.24;
    ctx.save();
    ctx.globalAlpha = clamp(0.34 - p.z / 12000, 0.1, 0.3);
    ctx.fillStyle = "#ffedd8";
    for (const [ox, oy, k] of [[0, 0, 1], [-0.5, 0.22, 0.62], [0.5, 0.2, 0.68], [-0.18, -0.3, 0.6], [0.24, -0.26, 0.55], [0, 0.3, 0.8]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * rw, p.y + oy * rh, rw * k, rh * (k + 0.55), 0, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  // Wake and ring-burst particles.
  for (const pt of particles) {
    const p = P(pt.x, pt.y, pt.z);
    if (!p) continue;
    ctx.save();
    ctx.globalAlpha = clamp(pt.life, 0, 0.75);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(p.s * pt.size, 1, 22), 0, 7);
    ctx.fill();
    ctx.restore();
  }

  if (mode === "cockpit") drawCockpitNose(ctx, w, h, plane);
  else drawPlaneChase(ctx, w, h, plane, time);

  // Where the next objective sits on screen, for the HUD marker.
  const target = ringIndex < sortie.rings.length
    ? { x: sortie.rings[ringIndex][0], z: sortie.rings[ringIndex][1], y: sortie.rings[ringIndex][2], label: `Ring ${ringIndex + 1}` }
    : { x: WORLD.runway.x, z: WORLD.runway.z, y: WORLD.runway.elevation + 30, label: "Home strip" };
  const tp = P(target.x, target.y, target.z);
  const bearing = wrapAngle(Math.atan2(target.x - plane.x, target.z - plane.z) - plane.heading);
  return {
    targetScreen: tp ? { x: tp.x, y: tp.y } : null,
    targetBearing: bearing,
    targetDistance: Math.hypot(target.x - plane.x, target.z - plane.z, target.y - plane.y),
    targetLabel: target.label,
  };
}
