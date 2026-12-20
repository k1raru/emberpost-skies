// Emberpost Skies: shared constants, the three sorties, and small math helpers.
// One job: numbers the other modules agree on.

export const WORLD = {
  seaLevel: 0,
  runway: { x: 0, z: 0, heading: 0, length: 620, width: 46, elevation: 14 },
  ceiling: 950,
  gravity: 9.81,
};

export const PLANE = {
  maxSpeed: 92,          // m/s at full throttle, level
  stallSpeed: 26,        // below this the wing stops holding her up
  rotateSpeed: 34,       // lift-off speed on the strip
  maxBank: 1.05,         // radians of roll the ailerons will hold
  turnRate: 0.62,        // rad/s of heading at full bank, scaled by speed
  pitchRate: 0.55,       // rad/s of pitch change
  maxPitch: 0.62,
  fuelBurn: 0.55,        // tank units per second at full throttle
  tank: 100,
};

// Each sortie: beacon rings to thread in order, then home to the strip.
// Ring: [x, z, altitude, radius]. Wind pushes sideways in gusts.
export const SORTIES = [
  {
    name: "Sortie 1 · First Light Post",
    brief: "Thread the gold rings over the harbour, then bring her home to the strip.",
    wind: 0.6,
    fuel: 100,
    rings: [
      [0, 900, 150, 46],
      [520, 1500, 190, 44],
      [1150, 1250, 230, 42],
      [1350, 350, 180, 42],
      [700, -450, 150, 44],
      [0, -1050, 170, 46],
    ],
  },
  {
    name: "Sortie 2 · The Low Valley Run",
    brief: "Low rings through the valley. Mind the ridges, mind the tank.",
    wind: 1.6,
    fuel: 88,
    rings: [
      [-350, 950, 105, 38],
      [-1050, 1450, 120, 36],
      [-1650, 800, 95, 34],
      [-1500, -150, 130, 36],
      [-800, -850, 110, 38],
      [150, -1250, 160, 42],
    ],
  },
  {
    name: "Sortie 3 · Gale over Gullrock",
    brief: "A hard crosswind and the lighthouse circuit. Earn the dawn.",
    wind: 3.4,
    fuel: 82,
    rings: [
      [650, 1050, 260, 40],
      [1550, 1750, 320, 38],
      [2150, 700, 240, 36],
      [1600, -650, 300, 38],
      [650, -1400, 220, 40],
      [-250, -950, 190, 42],
    ],
  },
];

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
export const deg = (rad) => ((rad * 180) / Math.PI % 360 + 360) % 360;
export const knots = (ms) => Math.round(ms * 1.94384);
export const feet = (m) => Math.round(m * 3.28084);
