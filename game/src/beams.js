// Sunlight: every placed sun crystal throws a beam in the direction it faces;
// mirrors bend it to their own facing, prisms let it through, and the stretch of
// beam between two prisms on one path hardens into a light bridge you can walk on.

import { B, BLOCK_DEFS, DIRS, H, PILLARS, W, D, idx } from './world.js';

export function relicCell(index) {
  const p = PILLARS[index];
  return [p.x, p.top + 1, p.z];
}

// A beam that crosses a relic's pillar at or above the relic pours its light
// down the stone and wakes the relic: the pillar is the relic's own sunshaft.
function relicIndexAt(x, y, z) {
  for (let i = 0; i < PILLARS.length; i++) {
    const p = PILLARS[i];
    if (p.x === x && p.z === z && y >= p.top + 1) return i;
  }
  return -1;
}

function traceOne(world, startX, startY, startZ, startFacing) {
  const cells = [];
  const prisms = [];
  const relics = [];
  let x = startX, y = startY, z = startZ;
  let dir = DIRS[startFacing] ?? DIRS[4];
  for (let step = 0; step < 220; step++) {
    const nx = x + dir.x, ny = y + dir.y, nz = z + dir.z;
    if (nx < 0 || ny < 0 || nz < 0 || nx >= W || ny >= H || nz >= D) break;
    x = nx; y = ny; z = nz;
    const id = world.get(x, y, z);
    if (id === B.MIRROR) {
      cells.push([x, y, z]);
      dir = DIRS[world.facingAt(x, y, z)] ?? dir;
      continue;
    }
    if (id === B.PRISM) {
      cells.push([x, y, z]);
      prisms.push([x, y, z]);
      continue;
    }
    if (id === B.CRYSTAL) break; // one crystal's light does not pour through another
    const def = BLOCK_DEFS[id];
    const relic = relicIndexAt(x, y, z);
    if (relic >= 0) relics.push(relic);
    if (def && def.solid) {
      cells.push([x, y, z]);
      break;
    }
    cells.push([x, y, z]);
  }
  return { cells, prisms, relics };
}

/** Every stretch of beam that ends at a mirror or a wall, and the bridges between prisms. */
export function traceLight(world) {
  const beamCells = [];
  const bridges = new Set();
  const litRelics = new Set();
  const segments = [];

  for (let y = 0; y < H; y++) {
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        if (world.get(x, y, z) !== B.CRYSTAL) continue;
        const facing = world.facingAt(x, y, z) % 6;
        const trace = traceOne(world, x, y, z, facing);
        segments.push({ from: [x, y, z], ...trace });
        for (const cell of trace.cells) beamCells.push(cell);
        for (const relic of trace.relics) litRelics.add(relic);
        for (let i = 1; i < trace.prisms.length; i++) {
          const [ax, ay, az] = trace.prisms[i - 1];
          const [bx, by, bz] = trace.prisms[i];
          const dx = Math.sign(bx - ax), dy = Math.sign(by - ay), dz = Math.sign(bz - az);
          let cx = ax, cy = ay, cz = az;
          for (let step = 0; step < 64; step++) {
            cx += dx; cy += dy; cz += dz;
            if (cx === bx && cy === by && cz === bz) break;
            bridges.add(idx(cx, cy, cz));
          }
        }
      }
    }
  }
  return { beamCells, bridges, litRelics, segments };
}

export function bridgeKey(x, y, z) {
  return idx(x, y, z);
}

export function bridgeCell(key) {
  return [key % W, Math.floor(key / (W * D)), Math.floor(key / W) % D];
}
