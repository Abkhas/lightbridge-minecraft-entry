// The voxel valley: block ids, the world grid, its generation, and the small
// queries the rest of the game asks of it (solidity, raycasts, placement).
// Coordinates: x east, y up, z south. Every block is a 1x1x1 cell.

export const W = 48;
export const D = 48;
export const H = 24;

// The valley floor's top solid block, so the player stands at y = GROUND + 1.
export const GROUND = 9;
// The chasm runs east to west across the middle of the valley.
export const CHASM_Z0 = 19;
export const CHASM_Z1 = 30;
export const CHASM_FLOOR = 1;

export const SPAWN = { x: 24, y: GROUND + 2, z: 12 };

export const B = {
  AIR: 0,
  STONE: 1,
  TURF: 2,
  CLAY: 3,
  BASALT: 4,
  ORE: 5,
  CRYSTAL: 6,
  MIRROR: 7,
  PRISM: 8,
  PILLAR: 9,
  LANTERN: 10,
  TRUNK: 11,
  LEAF: 12,
};

export const BLOCK_DEFS = {
  [B.STONE]: { name: 'stone', color: [0.53, 0.47, 0.44], opaque: true, solid: true, mine: true },
  [B.TURF]: { name: 'sun turf', color: [0.63, 0.75, 0.28], opaque: true, solid: true, mine: true },
  [B.CLAY]: { name: 'ochre clay', color: [0.79, 0.52, 0.31], opaque: true, solid: true, mine: true },
  [B.BASALT]: { name: 'tide basalt', color: [0.20, 0.17, 0.27], opaque: true, solid: true, mine: false },
  [B.ORE]: { name: 'sun crystal vein', color: [1.0, 0.84, 0.38], opaque: true, solid: true, mine: true, glow: 0.7 },
  [B.CRYSTAL]: { name: 'sun crystal', color: [1.0, 0.94, 0.64], opaque: true, solid: true, mine: true, glow: 1.0 },
  [B.MIRROR]: { name: 'mirror', color: [0.74, 0.82, 0.88], opaque: false, solid: true, mine: true, glow: 0.2 },
  [B.PRISM]: { name: 'prism', color: [0.86, 0.93, 1.0], opaque: false, solid: true, mine: true, glow: 0.75 },
  [B.PILLAR]: { name: 'relic stone', color: [0.80, 0.74, 0.61], opaque: true, solid: true, mine: false },
  [B.LANTERN]: { name: 'lantern', color: [1.0, 0.72, 0.42], opaque: true, solid: true, mine: true, glow: 1.0 },
  [B.TRUNK]: { name: 'sunwood', color: [0.46, 0.31, 0.21], opaque: true, solid: true, mine: true },
  [B.LEAF]: { name: 'sunleaf', color: [0.88, 0.78, 0.26], opaque: true, solid: true, mine: true },
};

// Six facings, shared by mirrors (which bend a beam to it) and sun crystals.
export const DIRS = [
  { x: 1, y: 0, z: 0, name: '+x' },
  { x: -1, y: 0, z: 0, name: '-x' },
  { x: 0, y: 1, z: 0, name: 'up' },
  { x: 0, y: -1, z: 0, name: 'down' },
  { x: 0, y: 0, z: 1, name: '+z' },
  { x: 0, y: 0, z: -1, name: '-z' },
];

export const PILLARS = [
  { x: 9, z: 23, top: 7 },
  { x: 15, z: 25, top: 8 },
  { x: 24, z: 23, top: 9 },
  { x: 33, z: 25, top: 10 },
  { x: 31, z: 23, top: 11 },
  { x: 39, z: 25, top: 12 },
];

export function idx(x, y, z) {
  return (y * D + z) * W + x;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class World {
  constructor(seed = 7) {
    this.seed = seed;
    this.blocks = new Uint8Array(W * H * D);
    this.facing = new Int8Array(W * H * D); // 0..5, only mirrors and crystals use it
    this.dirty = true;
  }

  inBounds(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < D;
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return B.AIR;
    return this.blocks[idx(x, y, z)];
  }

  facingAt(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    return this.facing[idx(x, y, z)];
  }

  set(x, y, z, id, face = 0) {
    if (!this.inBounds(x, y, z)) return;
    const i = idx(x, y, z);
    this.blocks[i] = id;
    this.facing[i] = face;
    this.dirty = true;
  }

  solid(x, y, z) {
    const def = BLOCK_DEFS[this.get(x, y, z)];
    return !!(def && def.solid);
  }

  opaque(x, y, z) {
    const def = BLOCK_DEFS[this.get(x, y, z)];
    return !!(def && def.opaque);
  }

  /** Carve the valley, the chasm, its six relic pillars and the ruins that show the mechanic. */
  generate() {
    const random = mulberry32(this.seed);
    this.blocks.fill(B.AIR);
    this.facing.fill(0);

    for (let x = 0; x < W; x++) {
      for (let z = 0; z < D; z++) {
        const edge = Math.min(x, W - 1 - x, z, D - 1 - z);
        let h = GROUND + (edge < 7 ? Math.round((7 - edge) * 0.85) : 0);
        // Gentle rolling ground, so the valley has shoulders to stand on.
        h += Math.round(Math.sin(x * 0.22) * 1.3 + Math.sin(z * 0.17 + 1.1) * 1.2 + Math.sin((x + z) * 0.11) * 0.9);
        if (h < GROUND - 1) h = GROUND - 1;
        if (h > GROUND + 6) h = GROUND + 6;
        for (let y = 0; y <= h; y++) {
          let id = B.STONE;
          if (y === 0) id = B.BASALT;
          else if (y === h) id = B.TURF;
          else if (y >= h - 2) id = B.CLAY;
          else if (y === h - 3) id = B.STONE;
          this.set(x, y, z, id);
        }
      }
    }

    // The chasm: a gorge cut clean through the valley, floored in dark basalt.
    for (let x = 3; x <= W - 4; x++) {
      for (let z = CHASM_Z0; z <= CHASM_Z1; z++) {
        for (let y = 0; y <= CHASM_FLOOR; y++) this.set(x, y, z, B.BASALT);
        for (let y = CHASM_FLOOR + 1; y < H; y++) this.set(x, y, z, B.AIR);
      }
    }
    // Horizontal strata down the chasm walls.
    for (let x = 3; x <= W - 4; x++) {
      for (const z of [CHASM_Z0 - 1, CHASM_Z1 + 1]) {
        for (let y = 2; y <= GROUND; y++) {
          if (this.get(x, y, z) === B.STONE && y % 3 === 0) this.set(x, y, z, B.BASALT);
          if (this.get(x, y, z) === B.STONE && y % 5 === 0) this.set(x, y, z, B.CLAY);
        }
      }
    }

    // Six relic pillars rising out of the chasm at six different heights.
    for (const p of PILLARS) {
      for (let y = 1; y <= p.top; y++) this.set(p.x, y, p.z, B.PILLAR);
      // A wider cap so each relic has a ledge to stand on.
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (p.top > 2) this.set(p.x + dx, p.top, p.z + dz, B.PILLAR);
      }
      this.set(p.x, p.top + 1, p.z, B.AIR);
    }

    // Sun crystal veins in the valley walls, within reach of the rims.
    const veins = 16;
    for (let i = 0; i < veins; i++) {
      const side = i % 4;
      let x, z;
      if (side === 0) { x = 4 + Math.floor(random() * 40); z = 6 + Math.floor(random() * 8); }
      else if (side === 1) { x = 4 + Math.floor(random() * 40); z = 33 + Math.floor(random() * 8); }
      else if (side === 2) { x = 6 + Math.floor(random() * 5); z = 10 + Math.floor(random() * 26); }
      else { x = 37 + Math.floor(random() * 5); z = 10 + Math.floor(random() * 26); }
      const y = GROUND - Math.floor(random() * 2);
      this.set(x, y, z, B.ORE);
      if (random() < 0.5) this.set(x, y + 1, z, B.ORE);
    }

    // Sunwood trees and boulders, kept back from the beam lanes.
    for (let i = 0; i < 14; i++) {
      const nearWall = random() < 0.5;
      const x = nearWall ? (random() < 0.5 ? 6 + Math.floor(random() * 6) : 36 + Math.floor(random() * 6))
        : 8 + Math.floor(random() * 32);
      const z = random() < 0.55 ? 6 + Math.floor(random() * 8) : 31 + Math.floor(random() * 8);
      if (Math.abs(x - 9) < 2 || Math.abs(x - 15) < 2 || Math.abs(x - 24) < 2 || Math.abs(x - 33) < 2) continue;
      const ground = this.heightAt(x, z);
      if (ground < 1) continue;
      const trunk = 3 + Math.floor(random() * 2);
      for (let y = 1; y <= trunk; y++) this.set(x, ground + y, z, B.TRUNK);
      for (let dy = trunk - 1; dy <= trunk + 1; dy++) {
        const radius = dy === trunk + 1 ? 1 : 2;
        for (let dx = -radius; dx <= radius; dx++) {
          for (let dz = -radius; dz <= radius; dz++) {
            const corner = Math.abs(dx) === radius && Math.abs(dz) === radius;
            if (corner && (dy === trunk + 1 || random() < 0.7)) continue;
            if (this.get(x + dx, ground + dy, z + dz) === B.AIR) this.set(x + dx, ground + dy, z + dz, B.LEAF);
          }
        }
      }
    }
    for (let i = 0; i < 10; i++) {
      const x = 6 + Math.floor(random() * 36);
      const z = random() < 0.5 ? 7 + Math.floor(random() * 9) : 31 + Math.floor(random() * 9);
      const ground = this.heightAt(x, z);
      for (let dy = 0; dy < 2; dy++) {
        if (this.get(x, ground + dy + 1, z) === B.AIR) this.set(x, ground + dy + 1, z, B.STONE);
      }
    }

    // Ruins by the chasm's north rim: the crystal and prism that already throw a
    // light bridge across the gap, so the mechanic is there from the first step.
    this.set(24, GROUND + 1, 17, B.CRYSTAL, 4);
    this.set(24, GROUND + 1, 18, B.PRISM, 0);
    this.set(24, GROUND + 1, 31, B.PRISM, 0);
    for (const [x, z] of [[21, 17], [27, 17], [21, 31], [27, 31]]) this.set(x, GROUND + 1, z, B.LANTERN);

    this.dirty = true;
    return this;
  }

  /** The highest solid block in a column, or -1 for a column over the chasm. */
  heightAt(x, z) {
    for (let y = H - 1; y >= 0; y--) {
      if (this.solid(x, y, z)) return y;
    }
    return -1;
  }

  /** The first solid cell along a ray, and the face it was hit on. */
  raycast(ox, oy, oz, dx, dy, dz, maxDist = 7) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = Math.abs(1 / (dx || 1e-9));
    const tDeltaY = Math.abs(1 / (dy || 1e-9));
    const tDeltaZ = Math.abs(1 / (dz || 1e-9));
    let tMaxX = (dx > 0 ? x + 1 - ox : ox - x) * tDeltaX;
    let tMaxY = (dy > 0 ? y + 1 - oy : oy - y) * tDeltaY;
    let tMaxZ = (dz > 0 ? z + 1 - oz : oz - z) * tDeltaZ;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < 256; i++) {
      if (this.solid(x, y, z)) return { x, y, z, nx, ny, nz, dist: Math.min(tMaxX, tMaxY, tMaxZ) };
      if (tMaxX < tMaxY && tMaxX < tMaxZ) { x += stepX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0; }
      else if (tMaxY < tMaxZ) { y += stepY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0; }
      else { z += stepZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ; }
      if (Math.min(tMaxX, tMaxY, tMaxZ) > maxDist) return null;
    }
    return null;
  }
}
