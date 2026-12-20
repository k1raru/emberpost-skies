// The aeroplane: throttle, bank, pitch, stall, fuel, damage, ground handling.
// Arcade-honest: speed is earned by throttle and spent by climbing and turning.
import { PLANE, WORLD, clamp, wrapAngle } from "./config.js";
import { groundAt } from "./world.js";

export function newPlane(sortie) {
  const rw = WORLD.runway;
  return {
    x: rw.x, y: rw.elevation + 2.2, z: rw.z - rw.length / 2 + 60,
    heading: 0, pitch: 0, bank: 0,
    speed: 0, throttle: 0, vertical: 0,
    fuel: sortie.fuel, damage: 0,
    airborne: false, crashed: false, landed: false,
    stall: false, groundEffect: 0, touchdown: null,
    propAngle: 0, time: 0,
  };
}

// Returns events the main loop turns into sound and score: "liftoff",
// "touchdown" (with quality), "crash", "splash", "stall".
export function stepPlane(p, input, sortie, dt) {
  const events = [];
  if (p.crashed || p.landed) return events;
  p.time += dt;
  p.propAngle += dt * (4 + p.throttle * 46);

  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;
  p.fuel = Math.max(0, p.fuel - PLANE.fuelBurn * p.throttle * dt * (p.airborne ? 1 : 0.4));

  const bankTarget = input.bank * PLANE.maxBank;
  p.bank += clamp(bankTarget - p.bank, -dt * 2.6, dt * 2.6);
  const pitchTarget = input.pitch * PLANE.maxPitch;
  p.pitch += clamp(pitchTarget - p.pitch, -dt * PLANE.pitchRate * 2, dt * PLANE.pitchRate * 2);

  // Speed: engine pushes toward a throttle/pitch equilibrium; drag in turns.
  const equilibrium = p.throttle * PLANE.maxSpeed - Math.sin(p.pitch) * 34;
  const accel = (equilibrium - p.speed) * 0.22 - Math.abs(p.bank) * p.speed * 0.035;
  p.speed = clamp(p.speed + accel * dt, 0, PLANE.maxSpeed + 26);

  p.stall = p.airborne && p.speed < PLANE.stallSpeed;
  if (p.stall) p.pitch = clamp(p.pitch - dt * 0.5, -0.55, PLANE.maxPitch);

  const turn = Math.sin(p.bank) * PLANE.turnRate * clamp(p.speed / 55, 0, 1.25);
  p.heading = wrapAngle(p.heading + turn * dt);

  // Wind: a steady push plus gusts that grow with the sortie.
  const gust = Math.sin(p.time * 0.7) + Math.sin(p.time * 1.9 + 2) * 0.6;
  const windX = sortie.wind * (2.2 + gust * 1.4);
  const windZ = sortie.wind * Math.sin(p.time * 0.23) * 1.2;

  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  p.x += (fx * p.speed * Math.cos(p.pitch) + windX) * dt;
  p.z += (fz * p.speed * Math.cos(p.pitch) + windZ) * dt;
  p.vertical = Math.sin(p.pitch) * p.speed - (p.stall ? 7.5 : 0);
  p.y += p.vertical * dt;
  p.y = Math.min(p.y, WORLD.ceiling);

  const ground = groundAt(p.x, p.z);
  const clearance = p.y - ground;
  p.groundEffect = p.airborne && clearance < 26 ? 1 - clearance / 26 : 0;

  if (!p.airborne) {
    p.y = ground + 2.2;
    p.pitch = clamp(p.pitch, -0.05, 0.3);
    if (p.speed >= PLANE.rotateSpeed && input.pitch > 0.25) {
      p.airborne = true;
      events.push("liftoff");
    } else if (p.speed > 8 && clearance <= 2.3 && ground <= WORLD.seaLevel + 0.5) {
      p.crashed = true;
      events.push("splash");
    }
    return events;
  }

  if (clearance <= 2.2) {
    const rw = WORLD.runway;
    const onStrip =
      Math.abs(p.x - rw.x) < rw.width / 2 + 6 &&
      Math.abs(p.z - rw.z) < rw.length / 2 &&
      Math.abs(wrapAngle(p.heading)) < 0.32 || (
        Math.abs(p.x - rw.x) < rw.width / 2 + 6 &&
        Math.abs(p.z - rw.z) < rw.length / 2 &&
        Math.abs(wrapAngle(p.heading - Math.PI)) < 0.32);
    const sink = -p.vertical;
    if (ground <= WORLD.seaLevel + 0.5) {
      p.crashed = true;
      events.push("splash");
    } else if (sink > 9 || Math.abs(p.bank) > 0.62 || p.speed > 74) {
      p.damage = Math.min(100, p.damage + 55 + sink * 4);
      p.crashed = p.damage >= 100;
      p.airborne = false;
      p.y = ground + 2.2;
      p.speed *= 0.35;
      events.push(p.crashed ? "crash" : "hard");
    } else {
      p.airborne = false;
      p.y = ground + 2.2;
      p.touchdown = {
        onStrip, sink, speed: p.speed,
        quality: onStrip && sink < 2.2 ? "greased" : onStrip ? "firm" : "field",
      };
      if (!onStrip) p.damage = Math.min(100, p.damage + 14);
      if (sink > 4.5) p.damage = Math.min(100, p.damage + 18);
      events.push("touchdown");
    }
  }
  return events;
}

// After a touchdown the plane rolls out; a gentle stop on the strip with the
// rings done is a completed sortie, anywhere else she can take off again.
export function rollOut(p, dt) {
  p.speed = Math.max(0, p.speed - dt * (6 + p.speed * 0.25));
  p.x += Math.sin(p.heading) * p.speed * dt;
  p.z += Math.cos(p.heading) * p.speed * dt;
  p.y = groundAt(p.x, p.z) + 2.2;
  p.bank *= Math.max(0, 1 - dt * 3);
  p.pitch *= Math.max(0, 1 - dt * 3);
  return p.speed < 2.5;
}
