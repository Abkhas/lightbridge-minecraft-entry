// The valley walker: movement, gravity, block collision (light bridges count as
// ground), the third-person camera, and the reticle's mining ray.

import { SPAWN, W, D, H, idx } from './world.js';

const HALF_WIDTH = 0.3;
const BODY_HEIGHT = 1.72;
const WALK_SPEED = 5.4;
const SPRINT_SPEED = 8.2;
const GRAVITY = 27;
const JUMP_SPEED = 8.8;

export class Player {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = SPAWN.x + 0.5;
    this.y = SPAWN.y;
    this.z = SPAWN.z + 0.5;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = Math.PI;
    this.pitch = -0.16;
    this.onGround = false;
    this.walkPhase = 0;
    this.fellIn = false;
  }

  forwardVector() {
    return [-Math.sin(this.yaw), 0, -Math.cos(this.yaw)];
  }

  /** Where the reticle points: the camera's own view direction. */
  viewVector() {
    const [fx, , fz] = this.forwardVector();
    const cp = Math.cos(this.pitch);
    return [fx * cp, Math.sin(this.pitch), fz * cp];
  }

  collides(world, bridges, px, py, pz) {
    const minX = Math.floor(px - HALF_WIDTH + 0.001);
    const maxX = Math.floor(px + HALF_WIDTH - 0.001);
    const minY = Math.floor(py + 0.001);
    const maxY = Math.floor(py + BODY_HEIGHT - 0.001);
    const minZ = Math.floor(pz - HALF_WIDTH + 0.001);
    const maxZ = Math.floor(pz + HALF_WIDTH - 0.001);
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          if (world.solid(x, y, z)) return true;
          if (bridges && bridges.has(idx(x, y, z))) return true;
        }
      }
    }
    return false;
  }

  update(dt, world, bridges, controls) {
    const [fx, , fz] = this.forwardVector();
    const rx = -fz, rz = fx;
    let wishX = 0, wishZ = 0;
    if (controls.forward) { wishX += fx; wishZ += fz; }
    if (controls.back) { wishX -= fx; wishZ -= fz; }
    if (controls.right) { wishX += rx; wishZ += rz; }
    if (controls.left) { wishX -= rx; wishZ -= rz; }
    const wishLen = Math.hypot(wishX, wishZ);
    const speed = controls.sprint ? SPRINT_SPEED : WALK_SPEED;
    if (wishLen > 0) {
      wishX = (wishX / wishLen) * speed;
      wishZ = (wishZ / wishLen) * speed;
    }

    const accel = this.onGround ? 42 : 14;
    this.vx += (wishX - this.vx) * Math.min(1, accel * dt);
    this.vz += (wishZ - this.vz) * Math.min(1, accel * dt);
    if (Math.abs(this.vx) < 0.02) this.vx = 0;
    if (Math.abs(this.vz) < 0.02) this.vz = 0;

    if (controls.jump && this.onGround) {
      this.vy = JUMP_SPEED;
      this.onGround = false;
    }
    this.vy -= GRAVITY * dt;

    const startX = this.x, startY = this.y, startZ = this.z;
    this.x += this.vx * dt;
    if (this.collides(world, bridges, this.x, this.y, this.z)) {
      // One block of step: walking onto a light bridge should not need a jump.
      if (this.onGround && !this.collides(world, bridges, this.x, this.y + 1.05, this.z)) {
        this.y += 1.05;
      } else {
        this.x = startX;
        this.vx = 0;
      }
    }
    this.z += this.vz * dt;
    if (this.collides(world, bridges, this.x, this.y, this.z)) {
      if (this.onGround && !this.collides(world, bridges, this.x, this.y + 1.05, this.z)) {
        this.y += 1.05;
      } else {
        this.z = startZ;
        this.vz = 0;
      }
    }
    this.y += this.vy * dt;
    this.onGround = false;
    if (this.collides(world, bridges, this.x, this.y, this.z)) {
      this.y = startY;
      if (this.vy < 0) this.onGround = true;
      this.vy = 0;
    }

    const horizontal = Math.hypot(this.vx, this.vz);
    if (this.onGround && horizontal > 0.4) this.walkPhase += dt * horizontal * 2.4;
    else this.walkPhase *= 0.9;

    // A walker who drops into the gorge is set back on the rim, not lost.
    if (this.y < 0.6) {
      this.fellIn = true;
      this.reset();
    }
  }

  /** The camera sits behind the walker, pulled in when the rock is in the way. */
  camera(world, distance = 7.5) {
    const target = [this.x, this.y + 1.35, this.z];
    const [vx, vy, vz] = this.viewVector();
    let dist = distance;
    const steps = 24;
    for (let i = 3; i <= steps; i++) {
      const t = (i / steps) * distance;
      const px = target[0] - vx * t;
      const py = target[1] - vy * t;
      const pz = target[2] - vz * t;
      if (world.solid(Math.floor(px), Math.floor(py), Math.floor(pz))) {
        dist = Math.max(1.6, t - 0.5);
        break;
      }
    }
    return {
      eye: [target[0] - vx * dist, target[1] - vy * dist, target[2] - vz * dist],
      target,
      fov: 58,
    };
  }
}

export function clampPitch(pitch) {
  return Math.max(-1.2, Math.min(1.2, pitch));
}

export { W, D, H };
