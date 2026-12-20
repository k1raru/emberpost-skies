// Emberpost Skies: the loop that ties pilot, plane, rings and score together.
// States: title -> flying -> debrief (landed / crashed) -> next sortie.
import { SORTIES, clamp } from "./config.js";
import { newPlane, stepPlane, rollOut } from "./flight.js";
import { makeInput } from "./input.js";
import { drawScene } from "./render.js";
import { drawHud, drawTitle, drawDebrief } from "./hud.js";
import { makeAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const input = makeInput(canvas);
const audio = makeAudio();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

let W = 0, H = 0;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener("resize", resize);
resize();

const game = {
  state: "title",
  sortieIndex: 0,
  sortie: SORTIES[0],
  plane: null,
  ringIndex: 0,
  score: 0,
  campaign: 0,
  mode: "chase",
  particles: [],
  message: "",
  messageUntil: 0,
  warn: "",
  time: 0,
  sortieTime: 0,
  debrief: null,
  paused: false,
  warnCooldown: 0,
};

function resetSortie(index) {
  game.sortieIndex = index;
  game.sortie = SORTIES[index];
  game.plane = newPlane(game.sortie);
  game.ringIndex = 0;
  game.score = 0;
  game.particles = [];
  game.sortieTime = 0;
  game.debrief = null;
  game.paused = false;
  say(`${game.sortie.name} — ${game.sortie.brief}`, 4.5);
  statusEl.textContent = `${game.sortie.name}. ${game.sortie.brief}`;
}
function say(msg, seconds = 3) {
  game.message = msg;
  game.messageUntil = game.time + seconds;
}
function burst(x, y, z, color, n = 26, size = 2.6) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    game.particles.push({
      x, y, z, color, size, life: 1,
      vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, vz: (Math.random() - 0.5) * 10,
    });
  }
}

function completeSortie(quality) {
  const p = game.plane;
  const landingBonus = quality === "greased" ? 600 : quality === "firm" ? 350 : 120;
  const fuelBonus = Math.round(p.fuel * 4);
  const careBonus = Math.round((100 - p.damage) * 3);
  const timeBonus = Math.max(0, 500 - Math.round(game.sortieTime * 2));
  game.score += landingBonus + fuelBonus + careBonus + timeBonus;
  game.campaign += game.score;
  const last = game.sortieIndex >= SORTIES.length - 1;
  game.debrief = {
    title: last ? "The mail is home. Campaign complete!" : "Sortie complete — mail delivered",
    lines: [
      `Landing: ${quality === "greased" ? "greased it on" : quality === "firm" ? "firm but honest" : "a field arrival"}  +${landingBonus}`,
      `Fuel to spare +${fuelBonus} · airframe care +${careBonus} · pace +${timeBonus}`,
      `Sortie score ${game.score} · campaign ${game.campaign}`,
      `Time ${Math.floor(game.sortieTime / 60)}:${String(Math.floor(game.sortieTime % 60)).padStart(2, "0")} · fuel ${Math.round(p.fuel)} · damage ${Math.round(p.damage)}%`,
    ],
    prompt: last ? "Press ENTER to fly the campaign again" : "Press ENTER for the next sortie",
    next: last ? 0 : game.sortieIndex + 1,
    resetCampaign: last,
  };
  game.state = "debrief";
  audio.fanfare();
}
function crashDebrief(kind) {
  game.debrief = {
    title: kind === "splash" ? "She's in the harbour" : "A bent aeroplane",
    lines: [
      kind === "splash"
        ? "The mail is wet, the pilot is swimming, the gulls are unimpressed."
        : "Too much sink, bank or speed on arrival. The strip forgives little.",
      `Rings threaded: ${game.ringIndex} of ${game.sortie.rings.length} · score ${game.score}`,
      "Ease the throttle, flare late, and land along the strip.",
    ],
    prompt: "Press ENTER to try the sortie again",
    next: game.sortieIndex,
    resetCampaign: false,
  };
  game.state = "debrief";
  audio.thud();
}

function checkRings() {
  const p = game.plane;
  if (!p.airborne || game.ringIndex >= game.sortie.rings.length) return;
  const [x, z, alt, radius] = game.sortie.rings[game.ringIndex];
  const d = Math.hypot(p.x - x, p.y - alt, p.z - z);
  if (d < radius * 0.95) {
    const centreBonus = Math.round(150 * (1 - d / radius));
    game.score += 250 + centreBonus;
    burst(x, alt, z, "#ffd76a", 30, 3);
    audio.ring();
    game.ringIndex++;
    if (game.ringIndex >= game.sortie.rings.length) {
      say("Every ring threaded — bring her home to the strip", 4);
    } else {
      say(`Ring threaded! +${250 + centreBonus} — next beacon lit`, 2.6);
    }
    statusEl.textContent = `Ring ${game.ringIndex} of ${game.sortie.rings.length} threaded.`;
  }
}

function update(dt) {
  game.time += dt;
  const pressed = input.poll();
  if (pressed.has("KeyC")) game.mode = game.mode === "chase" ? "cockpit" : "chase";
  if (pressed.has("KeyP") && game.state === "flying") game.paused = !game.paused;
  if (pressed.has("KeyR") && game.state === "flying") { resetSortie(game.sortieIndex); return; }

  if (game.state === "title") {
    // Idle on the strip, prop ticking over, dawn doing the showing off.
    game.plane.throttle = 0.16;
    game.plane.propAngle += dt * 11;
    if (pressed.has("Enter") || pressed.has("Space") || pressed.has("Pointer")) {
      audio.start();
      game.state = "flying";
      say("Throttle up with W, pull ↓ to climb once she rolls", 4);
    }
    return;
  }
  if (game.state === "debrief") {
    if (pressed.has("Enter") || pressed.has("Space") || pressed.has("Pointer")) {
      if (game.debrief.resetCampaign) game.campaign = 0;
      resetSortie(game.debrief.next);
      game.state = "title";
    }
    return;
  }
  if (game.paused) return;

  game.sortieTime += dt;
  const p = game.plane;
  const events = stepPlane(p, input, game.sortie, dt);
  for (const ev of events) {
    if (ev === "liftoff") { say("Airborne — climb for the first gold ring", 3); }
    if (ev === "hard") { audio.thud(); say("Heavy arrival! She can still fly — mind the damage", 3.4); }
    if (ev === "crash") crashDebrief("crash");
    if (ev === "splash") crashDebrief("splash");
    if (ev === "touchdown") {
      audio.thud();
      if (game.ringIndex >= game.sortie.rings.length && p.touchdown.onStrip) {
        say("Touchdown on the strip — roll her out", 3);
      } else if (!p.touchdown.onStrip) {
        say("Down in a field. Throttle up and take her off again", 3.4);
      }
    }
  }
  checkRings();

  // Rolling after a touchdown: stop on the strip to finish, or take off again.
  if (!p.airborne && !p.crashed && game.state === "flying" && p.touchdown) {
    if (p.throttle > 0.55 && p.speed < 30) {
      p.touchdown = null; // pilot chose to go around / depart again
    } else if (rollOut(p, dt)) {
      if (game.ringIndex >= game.sortie.rings.length && p.touchdown.onStrip) {
        completeSortie(p.touchdown.quality);
      } else {
        p.touchdown = null;
        p.throttle = 0;
        say(game.ringIndex >= game.sortie.rings.length
          ? "Stopped off the strip — taxi her back and land on it"
          : "Stopped. Rings still waiting — throttle up and go", 3.6);
      }
    }
  }

  // Warnings, in the order a pilot would want them.
  game.warnCooldown -= dt;
  game.warn = "";
  if (p.airborne && p.stall) game.warn = "⚠ STALL — nose down, add throttle";
  else if (p.airborne && p.y < 60 && p.vertical < -11) game.warn = "⚠ SINK RATE";
  else if (p.fuel < 16 && p.airborne) game.warn = "⚠ FUEL LOW";
  else if (p.damage > 72) game.warn = "⚠ AIRFRAME DAMAGE";
  if (game.warn && game.warnCooldown <= 0) { audio.warn(); game.warnCooldown = 1.6; }

  // Wingtip wake when she is working hard.
  if (p.airborne && p.speed > 40 && Math.random() < 0.75) {
    const side = Math.random() < 0.5 ? -1 : 1;
    game.particles.push({
      x: p.x + Math.cos(p.heading) * side * 13,
      y: p.y - 1, z: p.z - Math.sin(p.heading) * side * 13,
      color: "#ffffff", size: 1.5, life: 0.55, vx: 0, vy: -1.5, vz: 0,
    });
  }
  game.particles = game.particles.filter((pt) => (pt.life -= dt * 0.8) > 0);
  for (const pt of game.particles) {
    pt.x += (pt.vx || 0) * dt;
    pt.y += (pt.vy || 0) * dt;
    pt.z += (pt.vz || 0) * dt;
  }
  audio.update(p.throttle, p.speed, game.state === "flying");
  if (game.time > game.messageUntil) game.message = "";
}

function frame(now) {
  const dt = clamp((now - (frame.last || now)) / 1000, 0, 0.05);
  frame.last = now;
  if (!shot) update(dt);
  else {
    game.time += dt;
    game.plane.propAngle += dt * 30;
  }
  const view = drawScene(ctx, W, H, {
    plane: game.plane, sortie: game.sortie, ringIndex: game.ringIndex,
    mode: game.mode, time: game.time, particles: game.particles,
  });
  if (game.state !== "title" || shot) {
    drawHud(ctx, W, H, {
      plane: game.plane, sortie: game.sortie, ringIndex: game.ringIndex,
      score: game.score, mode: game.mode,
      message: game.paused ? "Paused — P to resume" : game.message,
      warn: game.warn,
    }, view);
  }
  if (game.state === "title" && !shot) drawTitle(ctx, W, H, game.sortie, game.campaign);
  if (game.state === "debrief" && game.debrief) {
    drawDebrief(ctx, W, H, game.debrief.title, game.debrief.lines, game.debrief.prompt);
  }
  if (shot && !window.__shotReady) {
    frame.shotFrames = (frame.shotFrames || 0) + 1;
    if (frame.shotFrames > 6) window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

// Screenshot staging: real game states, posed for the dossier. The cover shows
// the chase view over the harbour with the strip and first ring ahead.
function stageShot(kind) {
  resetSortie(0);
  game.state = "flying";
  const p = game.plane;
  p.airborne = true;
  if (kind === "cover") {
    Object.assign(p, { x: -128, y: 160, z: 428, heading: 0.17, pitch: 0.05, bank: -0.16, speed: 63, throttle: 0.72, fuel: 91, vertical: 3.1 });
    game.ringIndex = 0;
    game.score = 0;
    say("Ring 1 ahead — thread the gold beacon", 99);
  } else if (kind === "rings") {
    Object.assign(p, { x: 452, y: 200, z: 1175, heading: 0.21, pitch: 0.02, bank: 0.38, speed: 68, throttle: 0.78, fuel: 84, vertical: 1.4 });
    game.ringIndex = 1;
    game.score = 640;
    say("Bank her through the beacon", 99);
  } else if (kind === "cockpit") {
    game.mode = "cockpit";
    Object.assign(p, { x: 760, y: 285, z: 330, heading: 0.58, pitch: 0.02, bank: 0.18, speed: 71, throttle: 0.8, fuel: 76, vertical: 1.2 });
    game.ringIndex = 2;
    game.score = 1290;
    say("Cockpit view — gauges lit, ring 3 ahead", 99);
  } else if (kind === "landing") {
    Object.assign(p, { x: 96, y: 104, z: -760, heading: -0.13, pitch: -0.1, bank: -0.08, speed: 42, throttle: 0.3, fuel: 47, damage: 9, vertical: -4.2 });
    game.ringIndex = game.sortie.rings.length;
    game.score = 2380;
    say("Final approach — flare over the threshold", 99);
  }
  game.messageUntil = game.time + 999;
}

resetSortie(0);
if (shot) stageShot(shot);
requestAnimationFrame(frame);
