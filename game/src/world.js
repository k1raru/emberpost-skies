// The archipelago: one height function every module trusts, plus the placed
// props (village, lighthouse, trees) that make the coast recognisable.
import { WORLD, clamp, lerp } from "./config.js";

// Deterministic value noise from integer lattice points.
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return lerp(
    lerp(hash2(ix, iz), hash2(ix + 1, iz), sx),
    lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), sx),
    sz,
  );
}
function fbm(x, z) {
  return (
    noise(x, z) * 0.55 +
    noise(x * 2.13 + 7.3, z * 2.13 + 2.9) * 0.28 +
    noise(x * 4.7 + 13.1, z * 4.7 + 5.7) * 0.17
  );
}

// Island masses: [x, z, radius, peak height]. The home island holds the strip.
const ISLANDS = [
  [0, 0, 1500, 120],
  [1500, 900, 1050, 210],
  [-1600, 900, 1150, 260],
  [900, -1500, 950, 170],
  [-1300, -1300, 900, 150],
  [2600, -500, 800, 190],
  [-2600, -300, 850, 230],
  [300, 2600, 1100, 240],
];

export function terrainHeight(x, z) {
  let h = -26; // seabed
  for (const [ix, iz, r, peak] of ISLANDS) {
    const d = Math.hypot(x - ix, z - iz) / r;
    if (d < 1.35) {
      const fall = Math.max(0, 1 - d * d);
      const ridge = 0.45 + fbm(x / 420, z / 420) * 1.15;
      h = Math.max(h, fall * fall * peak * ridge - 14);
    }
  }
  // Flatten the home field around the runway so the strip sits on a meadow.
  const rw = WORLD.runway;
  const dx = Math.abs(x - rw.x), dz = Math.abs(z - rw.z);
  const field = clamp(1 - Math.max(dx / 260, dz / (rw.length / 2 + 190)), 0, 1);
  if (field > 0) h = lerp(h, rw.elevation, Math.min(1, field * 1.6));
  return h;
}

export function groundAt(x, z) {
  return Math.max(WORLD.seaLevel, terrainHeight(x, z));
}

// Props are placed once, deterministically, on dry gentle ground.
function scatter(count, seed, minH, maxH) {
  const out = [];
  let s = seed;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967295;
  };
  let guard = count * 40;
  while (out.length < count && guard-- > 0) {
    const x = (rnd() - 0.5) * 5600;
    const z = (rnd() - 0.5) * 5600;
    const h = terrainHeight(x, z);
    if (h < minH || h > maxH) continue;
    if (Math.abs(x) < 190 && Math.abs(z) < 560) continue; // keep the strip clear
    out.push({ x, z, h, r: rnd() });
  }
  return out;
}

export const TREES = scatter(340, 1234567, 4, 130);
export const HOUSES = scatter(46, 987654, 5, 60).map((p, i) => ({
  ...p,
  w: 16 + p.r * 14,
  d: 13 + ((i * 37) % 10),
  roof: ["#a84a38", "#7d4a63", "#46617e", "#8c5a2b"][i % 4],
  wall: ["#e8dcc4", "#d9c8a8", "#cfe0e4", "#ead9c9"][i % 4],
}));

export const LIGHTHOUSE = { x: 1180, z: 620 };
LIGHTHOUSE.h = terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z);

export const HANGARS = [
  { x: -120, z: -190, w: 54, d: 40 },
  { x: -128, z: -95, w: 44, d: 34 },
  { x: 118, z: 150, w: 40, d: 30 },
].map((b) => ({ ...b, h: terrainHeight(b.x, b.z) }));

// Clouds drift slowly east; positions wrap around the flying area.
export const CLOUDS = scatter(60, 555111, -1000, 1000).map((p) => ({
  x: p.x, z: p.z, y: 430 + p.r * 260, s: 90 + p.r * 170,
}));
