// WebGL drawing: one shader, one mesh for the valley, and small dynamic meshes
// rebuilt each frame for light bridges, sunbeams, the tide and the player.
// Matrices are the four-by-four kind a camera needs, written out here so the
// game stays a handful of files with no library.

import { B, BLOCK_DEFS, CHASM_Z0, CHASM_Z1, DIRS, H, W, D, PLATEAU_Z0, PLATEAU_TOP, TOWER, plateauMix } from './world.js';

// Two airs: the golden haze of the valley, and the ember dusk of the plateau.
// Every vertex carries how far into the dusk it sits, so one draw covers both.
const FOG_COLOR = [0.91, 0.66, 0.44];
const FOG_DUSK = [0.52, 0.21, 0.29];

function perspective(fovDeg, aspect, near, far) {
  const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function lookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  // Column-major: each row of the rotation (x, y, z axes) starts at 0, 4 and 8.
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

const VERTEX_SHADER = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aFog;
uniform mat4 uView;
uniform mat4 uProj;
varying vec3 vColor;
varying float vFog;
varying float vFogMix;
void main() {
  vec4 view = uView * vec4(aPos, 1.0);
  gl_Position = uProj * view;
  vColor = aColor;
  vFogMix = aFog;
  vFog = clamp((-view.z - 22.0) / 66.0, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `
precision mediump float;
uniform vec3 uTint;
uniform float uAlpha;
uniform vec3 uFog;
uniform vec3 uFogDusk;
varying vec3 vColor;
varying float vFog;
varying float vFogMix;
void main() {
  vec3 fogColor = mix(uFog, uFogDusk, vFogMix);
  vec3 c = mix(vColor * uTint, fogColor, vFog * 0.8);
  gl_FragColor = vec4(c, uAlpha);
}`;

const FACE_SHADE = [0.9, 0.7, 1.0, 0.5, 0.82, 0.64];

// Stable per-mote noise for the weather field, so the air does not flicker.
function hash(n) {
  const s = Math.sin(n) * 43758.5453;
  return s - Math.floor(s);
}

function wrap(value, span) {
  return ((value % span) + span) % span;
}

// A stable per-block jitter keeps flat-coloured voxels from looking like paint.
function blockJitter(x, y, z) {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return 0.93 + (n - Math.floor(n)) * 0.14;
}
const FACE_CORNERS = [
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], // +x
  [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], // -x
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], // +y
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], // -y
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], // +z
  [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], // -z
];

class MeshBuilder {
  constructor() {
    this.positions = [];
    this.colors = [];
    this.fogs = [];
    this.fog = 0; // 0 golden valley air, 1 dusk plateau air; set per block
  }

  get count() {
    return this.positions.length / 3;
  }

  quad(p0, p1, p2, p3, color) {
    for (const [a, b, c] of [[p0, p1, p2], [p0, p2, p3]]) {
      for (const v of [a, b, c]) {
        this.positions.push(v[0], v[1], v[2]);
        this.colors.push(color[0], color[1], color[2]);
        this.fogs.push(this.fog);
      }
    }
  }

  /** A whole box, optionally turned about y, sized in blocks and centred on a cell centre. */
  box(cx, cy, cz, sx, sy, sz, color, rotY = 0, shade = 1) {
    const cos = Math.cos(rotY), sin = Math.sin(rotY);
    const point = (lx, ly, lz) => {
      const x = lx * sx, z = lz * sz;
      return [cx + x * cos - z * sin, cy + ly * sy, cz + x * sin + z * cos];
    };
    for (let f = 0; f < 6; f++) {
      const pts = FACE_CORNERS[f].map(([x, y, z]) => point(x - 0.5, y - 0.5, z - 0.5));
      const s = FACE_SHADE[f] * shade;
      this.quad(pts[0], pts[1], pts[2], pts[3], [color[0] * s, color[1] * s, color[2] * s]);
    }
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
    if (!this.gl) throw new Error('WebGL is not available in this browser');
    const gl = this.gl;
    this.program = this.createProgram(VERTEX_SHADER, FRAGMENT_SHADER);
    this.loc = {
      aPos: gl.getAttribLocation(this.program, 'aPos'),
      aColor: gl.getAttribLocation(this.program, 'aColor'),
      uView: gl.getUniformLocation(this.program, 'uView'),
      uProj: gl.getUniformLocation(this.program, 'uProj'),
      uTint: gl.getUniformLocation(this.program, 'uTint'),
      uAlpha: gl.getUniformLocation(this.program, 'uAlpha'),
      uFog: gl.getUniformLocation(this.program, 'uFog'),
      uFogDusk: gl.getUniformLocation(this.program, 'uFogDusk'),
      aFog: gl.getAttribLocation(this.program, 'aFog'),
    };
    this.staticBuffer = gl.createBuffer();
    this.staticCount = 0;
    this.glowBuffer = gl.createBuffer();
    this.glowCount = 0;
    this.playerBuffer = gl.createBuffer();
    this.playerCount = 0;
    // Grove tips and lantern heads found while meshing, so the glow pass can light them.
    this.groveGlow = [];
    this.lampGlow = [];
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
  }

  createProgram(vsSource, fsSource) {
    const gl = this.gl;
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? 'shader failed');
      }
      return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'program failed');
    }
    return program;
  }

  resize(width, height) {
    const gl = this.gl;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(width * dpr));
    const h = Math.max(1, Math.floor(height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    this.aspect = w / h;
  }

  /** Rebuild the valley's opaque mesh: only the faces you could see are emitted. */
  rebuildStatic(world) {
    const mesh = new MeshBuilder();
    this.groveGlow = [];
    this.lampGlow = [];
    for (let y = 0; y < H; y++) {
      for (let z = 0; z < D; z++) {
        for (let x = 0; x < W; x++) {
          const id = world.get(x, y, z);
          if (id === B.AIR) continue;
          const def = BLOCK_DEFS[id];
          if (!def) continue;
          const jitter = blockJitter(x, y, z);
          // The shelf's blocks carry the dusk air with them, so the biome's haze
          // holds together whether you are standing on it or looking back at it.
          mesh.fog = plateauMix(z);
          if (id === B.MIRROR) {
            const face = DIRS[world.facingAt(x, y, z)] ?? DIRS[4];
            const alongX = face.x !== 0;
            const sx = alongX ? 0.16 : 0.94;
            const sz = alongX ? 0.94 : 0.16;
            mesh.box(x + 0.5, y + 0.5, z + 0.5, sx, 0.94, sz, def.color, 0, jitter);
            continue;
          }
          if (id === B.PRISM) {
            mesh.box(x + 0.5, y + 0.5, z + 0.5, 0.62, 0.62, 0.62, def.color, 0, 1.15 * jitter);
            continue;
          }
          if (id === B.LANTERN || id === B.EMBER_LAMP) {
            // Lantern heads keep their own small light in the glow pass.
            this.lampGlow.push([x + 0.5, y + 0.5, z + 0.5]);
          }
          if (id === B.CRYSTAL || id === B.LANTERN || id === B.EMBER_LAMP) {
            mesh.box(x + 0.5, y + 0.5, z + 0.5, 0.58, 0.7, 0.58, def.color, 0, 1.2 * jitter);
            continue;
          }
          if (id === B.DUSK_CRYSTAL) {
            // Slimmer and taller than a sun crystal, so the grove reads as a wood.
            const lean = Math.sin(x * 1.7 + z * 2.3) * 0.09;
            mesh.box(x + 0.5, y + 0.5, z + 0.5, 0.42, 0.94, 0.42, def.color, lean, 1.45 * jitter);
            // Remember the top of each stalk: the glow pass hangs an ember halo there.
            if (world.get(x, y + 1, z) !== B.DUSK_CRYSTAL) this.groveGlow.push([x + 0.5, y + 0.5, z + 0.5]);
            continue;
          }
          let tint = blockJitter(x, y, z);
          if (id === B.ORE) tint *= 1.08;
          if (id === B.TURF || id === B.LEAF || id === B.DUSK_TURF) {
            // Broad meadow patches, so the valley floor is fields rather than paint.
            tint *= 1.04 + Math.sin(x * 0.31 + 1.2) * Math.sin(z * 0.27) * 0.07;
          }
          for (let f = 0; f < 6; f++) {
            const d = DIRS[f];
            const neighbour = world.get(x + d.x, y + d.y, z + d.z);
            if (BLOCK_DEFS[neighbour] && BLOCK_DEFS[neighbour].opaque) continue;
            const s = FACE_SHADE[f] * tint;
            const corners = FACE_CORNERS[f].map(([cx, cy, cz]) => [x + cx, y + cy, z + cz]);
            mesh.quad(corners[0], corners[1], corners[2], corners[3], [
              def.color[0] * s,
              def.color[1] * s,
              def.color[2] * s,
            ]);
          }
        }
      }
    }
    this.upload(this.staticBuffer, mesh);
    this.staticCount = mesh.count;
    world.dirty = false;
  }

  upload(buffer, mesh) {
    const gl = this.gl;
    const data = new Float32Array(mesh.positions.length + mesh.colors.length + mesh.fogs.length);
    // Interleave: pos(3), color(3), dusk mix(1) per vertex.
    for (let i = 0; i < mesh.count; i++) {
      data[i * 7] = mesh.positions[i * 3];
      data[i * 7 + 1] = mesh.positions[i * 3 + 1];
      data[i * 7 + 2] = mesh.positions[i * 3 + 2];
      data[i * 7 + 3] = mesh.colors[i * 3];
      data[i * 7 + 4] = mesh.colors[i * 3 + 1];
      data[i * 7 + 5] = mesh.colors[i * 3 + 2];
      data[i * 7 + 6] = mesh.fogs[i];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  drawMesh(buffer, count, camera, tint, alpha) {
    if (!count) return;
    const gl = this.gl;
    const view = lookAt(camera.eye, camera.target, [0, 1, 0]);
    const proj = perspective(camera.fov ?? 58, this.aspect, 0.1, 220);
    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(this.loc.aPos);
    gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(this.loc.aColor);
    gl.vertexAttribPointer(this.loc.aColor, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(this.loc.aFog);
    gl.vertexAttribPointer(this.loc.aFog, 1, gl.FLOAT, false, 28, 24);
    gl.uniformMatrix4fv(this.loc.uView, false, view);
    gl.uniformMatrix4fv(this.loc.uProj, false, proj);
    gl.uniform3fv(this.loc.uTint, tint);
    gl.uniform1f(this.loc.uAlpha, alpha);
    gl.uniform3fv(this.loc.uFog, FOG_COLOR);
    gl.uniform3fv(this.loc.uFogDusk, FOG_DUSK);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  /** Light bridges, sunbeams and the tide: bright, blended, drawn after the valley. */
  drawGlow(scene, tint = [1, 1, 1]) {
    const mesh = new MeshBuilder();
    const time = scene.time ?? 0;
    const pulse = 0.85 + 0.15 * Math.sin(time * 4.5);

    for (const key of scene.bridges) {
      const x = key % W;
      const z = Math.floor(key / W) % D;
      const y = Math.floor(key / (W * D));
      const alpha = 0.5 + 0.12 * Math.sin(time * 2.2 + x * 0.7 + z * 0.5);
      // A walkable span, not a wire: a thick deck on broad piers, brighter at
      // the crown so the crossing reads as solid ground from a distance.
      mesh.box(x + 0.5, y + 0.94, z + 0.5, 1.04, 0.26, 1.04, [0.7, 1.0, 0.97], 0, alpha + 0.9);
      mesh.box(x + 0.5, y + 0.4, z + 0.5, 0.94, 0.86, 0.94, [0.38, 0.84, 0.92], 0, 1.0);
      mesh.box(x + 0.5, y + 0.12, z + 0.5, 0.62, 0.3, 0.62, [0.28, 0.66, 0.78], 0, 0.95);
    }
    for (const cell of scene.beamCells) {
      const [x, y, z] = cell;
      mesh.box(x + 0.5, y + 0.5, z + 0.5, 0.3, 0.3, 0.3, [1.0, 0.92, 0.6], 0, pulse + 0.4);
    }
    // The six Sun Relics, floating over their pillars; a lit one throws a shaft
    // of daylight up out of the gorge.
    for (const relic of scene.relics ?? []) {
      const bob = Math.sin(time * 1.8 + relic.index * 1.7) * 0.08;
      const cy = relic.y + bob;
      if (relic.state === 'lit') {
        // Halo, shaft, then the bright core last, so the core is not hidden
        // behind its own dim glow.
        mesh.box(relic.x, cy, relic.z, 1.7, 1.7, 1.7, [1.0, 0.6, 0.2], 0, 0.72);
        mesh.box(relic.x, 18 - (18 - cy) / 2, relic.z, 0.7, 18 - cy, 0.7, [1.0, 0.74, 0.26], 0, 0.7);
        mesh.box(relic.x, cy, relic.z, 0.9, 0.9, 0.9, [1.0, 0.78, 0.26], 0.6 + time * 0.5, 1.2);
      } else if (relic.state === 'taken') {
        mesh.box(relic.x, cy - 0.2, relic.z, 0.42, 0.42, 0.42, [0.22, 0.12, 0.3], 0.4, 0.9);
      } else {
        mesh.box(relic.x, cy, relic.z, 0.45, 0.45, 0.45, [0.72, 0.66, 0.9], 0.5 + time * 0.4, 1.05);
      }
    }

    // The tide: not flat purple but a luminous dark, a depth you can see into.
    // A lit rim runs where the water meets the chasm walls, and faint veins of
    // light drift over the surface, so the waterline reads from across the map.
    const level = scene.tideLevel;
    const swell = Math.sin(time * 1.4) * 0.05;
    const midX = (3 + (W - 4)) / 2;
    const midZ = (CHASM_Z0 + CHASM_Z1 + 1) / 2;
    const spanZ = CHASM_Z1 - CHASM_Z0 + 1.1;
    // Deep body, then a slightly lighter surface skin: dark, but the water has depth.
    mesh.box(midX, level - 0.5 + swell, midZ, W - 7, 1.0, spanZ, [0.055, 0.04, 0.11], 0, 1);
    mesh.box(midX, level + 0.03 + swell, midZ, W - 7, 0.06, spanZ + 0.05, [0.14, 0.09, 0.26], 0, 1);
    // The glowing edge where water meets land: north and south walls, then the
    // short ends, each a cool bead of light sitting on the waterline.
    const rim = 0.85 + 0.15 * Math.sin(time * 1.9);
    mesh.box(midX, level + 0.07 + swell, CHASM_Z0 + 0.12, W - 7, 0.09, 0.22, [0.34, 0.78, 0.92], 0, rim);
    mesh.box(midX, level + 0.07 + swell, CHASM_Z1 + 0.88, W - 7, 0.09, 0.22, [0.34, 0.78, 0.92], 0, rim);
    mesh.box(3.12, level + 0.07 + swell, midZ, 0.22, 0.09, spanZ, [0.3, 0.68, 0.86], 0, rim);
    mesh.box(W - 4.12, level + 0.07 + swell, midZ, 0.22, 0.09, spanZ, [0.3, 0.68, 0.86], 0, rim);
    // Faint veins on the surface: slow, uneven threads of light, not a pattern.
    for (let i = 0; i < 9; i++) {
      const vx = 6 + hash(i * 2.7 + 1.3) * (W - 14);
      const vz = CHASM_Z0 + 1.2 + hash(i * 4.1 + 0.9) * (CHASM_Z1 - CHASM_Z0 - 2.4);
      const len = 5 + hash(i * 3.3 + 2.1) * 11;
      const drift = Math.sin(time * 0.45 + i * 1.7) * 1.3;
      mesh.box(vx + drift, level + 0.085 + swell, vz, len, 0.03, 0.06,
        [0.42, 0.3, 0.78], 0, 0.85 + 0.12 * Math.sin(time * 0.8 + i));
    }

    // The plateau's light tower: an ember flame over the crown, visible from the
    // far rim as the landmark you walk toward.
    mesh.fog = 1;
    const flameY = TOWER.top + 1.6 + Math.sin(time * 1.3) * 0.14;
    mesh.box(TOWER.x + 0.5, flameY, TOWER.z + 0.5, 0.7, 1.1, 0.7, [1.0, 0.72, 0.34], 0.5 + time * 0.4, 1.9);
    mesh.box(TOWER.x + 0.5, flameY + 0.9, TOWER.z + 0.5, 0.36, 0.8, 0.36, [1.0, 0.55, 0.2], 0.4 - time * 0.3, 1.7);

    // The grove glows: every stalk tip carries its own ember halo, so the wood
    // reads as a field of light from across the shelf rather than orange sticks.
    for (const [gx, gy, gz] of this.groveGlow) {
      const breathe = 0.85 + 0.15 * Math.sin(time * 2.1 + gx * 1.3 + gz * 0.7);
      mesh.box(gx, gy + 0.34, gz, 0.16, 0.56, 0.16, [1.0, 0.88, 0.58], 0.4, 1.9 * breathe);
    }

    // Ember lamps and the valley's lanterns each carry a warm bead of light, so
    // the posts along the shelf read as a lit line even in a wide frame.
    for (const [lx, ly, lz] of this.lampGlow) {
      const flicker = 0.88 + 0.12 * Math.sin(time * 3.1 + lx * 2.3 + lz * 1.1);
      mesh.fog = plateauMix(lz);
      mesh.box(lx, ly + 0.1, lz, 0.62, 0.62, 0.62, [1.0, 0.62, 0.28], 0, 0.95 * flicker);
      mesh.box(lx, ly + 0.1, lz, 0.2, 0.26, 0.2, [1.0, 0.88, 0.56], 0, 1.9 * flicker);
    }

    // The shelf keeps its own air, whatever the sky is doing: ember motes lift
    // off the ember rock and drift, so the second biome is never quite still.
    for (let i = 0; i < 90; i++) {
      const rx = hash(i * 1.91 + 0.3);
      const rz = hash(i * 3.43 + 7.7);
      const ry = hash(i * 6.17 + 2.9);
      const spanZ = D - PLATEAU_Z0 + 2;
      const x = 2 + wrap(rx * (W - 4) + time * (0.12 + (i % 3) * 0.05), W - 4);
      const z = PLATEAU_Z0 - 1 + wrap(rz * spanZ, spanZ);
      const y = PLATEAU_TOP - 1.5 + wrap(ry * 8 + time * (0.18 + (i % 4) * 0.06), 8);
      mesh.fog = 1;
      mesh.box(x, y, z, 0.085, 0.085, 0.085, [1.0, 0.58, 0.26], i * 0.9, 1.35);
    }

    // Tide Wisps: drifting ember motes that gather where the light is missing —
    // around the lowest relic still dark, and over the stretch of gorge no light
    // bridge crosses. They are pure atmosphere: no AI, no effect on the water.
    for (const wisp of scene.wisps ?? []) {
      for (let i = 0; i < wisp.count; i++) {
        const phase = hash(i * 5.13 + wisp.seed * 1.7);
        const angle = time * (0.22 + phase * 0.3) + phase * Math.PI * 2;
        const radius = 0.45 + hash(i * 2.77 + wisp.seed * 0.31) * 1.05;
        const x = wisp.x + Math.cos(angle) * radius;
        const z = wisp.z + Math.sin(angle) * radius;
        const y = wisp.y + Math.sin(time * 0.9 + phase * 6.28) * 0.5 + (phase - 0.5) * 0.9;
        mesh.fog = plateauMix(z);
        mesh.box(x, y, z, 0.075, 0.075, 0.075, [1.0, 0.62, 0.32], i * 0.9, 1.5);
        if (phase > 0.72) mesh.box(x, y, z, 0.16, 0.16, 0.16, [1.0, 0.5, 0.24], 0, 0.75);
      }
    }

    // Sinking blocks: the shape of what the tide took, dropping and dimming
    // into ember for a breath, so a crumble is seen as well as counted.
    for (const block of scene.sinkingBlocks ?? []) {
      const t = Math.min(1, block.age / 1.1);
      const drop = t * t * 1.6;
      const size = 0.94 * (1 - t * 0.35);
      const ember = 1 - t * 0.7;
      mesh.fog = plateauMix(block.z + 0.5);
      mesh.box(block.x + 0.5, block.y + 0.5 - drop, block.z + 0.5, size, size, size,
        [0.5 + ember * 0.5, 0.32 + ember * 0.3, 0.24], t * 0.6, 0.9);
    }

    // Scorch marks: a short glowing scar on the waterline stone where a block
    // crumbled, fading over a few seconds like a coal left on the rim.
    for (const mark of scene.scorchMarks ?? []) {
      const age = time - mark.born;
      const fade = Math.max(0, 1 - age / 8);
      const flicker = 0.8 + 0.2 * Math.sin(time * 6 + mark.seed);
      mesh.fog = plateauMix(mark.z);
      mesh.box(mark.x, mark.y, mark.z, 0.7, 0.06, 0.7, [1.0, 0.5, 0.2], 0, 1.5 * fade * flicker);
      mesh.box(mark.x, mark.y + 0.05, mark.z, 0.3, 0.05, 0.3, [1.0, 0.8, 0.4], 0, 1.8 * fade * flicker);
    }

    // Sun Shards: a bright shard bobbing where the valley hides it, waiting to
    // be walked into. Collected ones stop drawing.
    for (const shard of scene.shards ?? []) {
      if (shard.collected) continue;
      mesh.fog = plateauMix(shard.z);
      const bob = Math.sin(time * 2.1 + shard.x) * 0.12;
      // Soft halo first, then the bright shard on top: a dim halo drawn last
      // would hide the shard behind its own glow.
      mesh.box(shard.x, shard.y + bob, shard.z, 1.1, 1.1, 1.1, [1.0, 0.55, 0.18], 0, 0.95);
      mesh.box(shard.x, shard.y + bob, shard.z, 0.42, 0.92, 0.42,
        [1.0, 0.84, 0.36], time * 1.1 + shard.z, 1.15);
    }

    // Weather: named motes drifting with the current condition, each carrying
    // the air of the biome it is over. Still Hush simply has none.
    const weather = scene.weather;
    if (weather && weather.density > 0) {
      const span = H + 6;
      for (let i = 0; i < weather.density; i++) {
        const rx = hash(i * 1.37 + 0.4);
        const rz = hash(i * 2.71 + 5.2);
        const ry = hash(i * 4.13 + 1.9);
        const x = wrap(rx * W + time * weather.driftX, W);
        const z = wrap(rz * D + time * weather.driftZ, D);
        const y = wrap(ry * span - time * weather.fall, span) - 3;
        mesh.fog = plateauMix(z);
        mesh.box(x, y, z, weather.size, weather.size, weather.size, weather.color, i * 0.7, weather.brightness);
      }
      // Ember Rain also falls as fast, long streaks the motes alone cannot read
      // as, so the phase is felt as well as named.
      if (weather.emberRain) {
        // One Sun Moth rides the ember rain: a slow, wing-lit drifter with its
        // own fixed path across the sky. No AI, no effect on the run.
        const mx = 6 + wrap(time * 0.8 + 12, W - 14);
        const mz = 24 + Math.sin(time * 0.22) * 6.5;
        const my = 17.5 + Math.sin(time * 0.55) * 1.1;
        const flap = 0.3 + 0.7 * Math.abs(Math.sin(time * 4.4));
        mesh.fog = plateauMix(mz);
        mesh.box(mx - 0.26, my, mz, 0.54 * flap, 0.05, 0.34, [1.0, 0.9, 0.62], 0.55, 1.8);
        mesh.box(mx + 0.26, my, mz, 0.54 * flap, 0.05, 0.34, [1.0, 0.9, 0.62], -0.55, 1.8);
        mesh.box(mx, my, mz, 0.11, 0.11, 0.3, [1.0, 0.98, 0.86], 0, 2.0);
        for (let i = 0; i < 110; i++) {
          const rx = hash(i * 3.17 + 0.8);
          const rz = hash(i * 5.31 + 2.4);
          const ry = hash(i * 7.71 + 4.1);
          const x = wrap(rx * W + time * 2.4, W);
          const z = wrap(rz * D + time * 1.1, D);
          const y = wrap(ry * (H + 10) - time * 9, H + 10) - 4;
          mesh.fog = plateauMix(z);
          mesh.box(x, y, z, 0.07, 0.5, 0.07, [1.0, 0.48, 0.18], 0, 1.4);
        }
      }
    }

    this.upload(this.glowBuffer, mesh);
    this.glowCount = mesh.count;
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.drawMesh(this.glowBuffer, this.glowCount, scene.camera, tint, 0.92);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  drawPlayer(scene, tint = [1, 1, 1]) {
    const p = scene.player;
    const mesh = new MeshBuilder();
    mesh.fog = plateauMix(p.z);
    const yaw = p.yaw;
    const swing = Math.sin(p.walkPhase) * 0.28;
    const lift = p.onGround ? 0 : 0.06;
    const base = [p.x, p.y, p.z];
    const put = (dx, dy, dz, sx, sy, sz, color, shade = 1) => {
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      mesh.box(base[0] + dx * cos - dz * sin, base[1] + dy + lift, base[2] + dx * sin + dz * cos,
        sx, sy, sz, color, yaw, shade);
    };
    // Boots, legs, tunic, arms, scarf, head: a valley walker in warm cloth.
    put(-0.16, 0.24 + swing * 0.12, 0, 0.22, 0.48, 0.24, [0.72, 0.42, 0.24]);
    put(0.16, 0.24 - swing * 0.12, 0, 0.22, 0.48, 0.24, [0.72, 0.42, 0.24]);
    put(0, 0.86, 0, 0.56, 0.7, 0.34, [0.93, 0.86, 0.68]);
    put(-0.36, 0.92 - swing * 0.18, 0, 0.16, 0.6, 0.2, [0.9, 0.79, 0.6]);
    put(0.36, 0.92 + swing * 0.18, 0, 0.16, 0.6, 0.2, [0.9, 0.79, 0.6]);
    put(0, 1.24, 0, 0.5, 0.12, 0.4, [0.83, 0.36, 0.28]);
    put(0, 1.5, 0, 0.44, 0.44, 0.44, [0.96, 0.78, 0.6], 1.02);
    put(0, 1.56, -0.24, 0.46, 0.16, 0.12, [0.99, 0.95, 0.78], 1.05);
    this.upload(this.playerBuffer, mesh);
    this.playerCount = mesh.count;
    this.drawMesh(this.playerBuffer, this.playerCount, scene.camera, tint, 1);
  }

  render(scene) {
    const gl = this.gl;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (scene.world.dirty) this.rebuildStatic(scene.world);
    // The dusk phase pulls the whole valley toward violet, not just the sky.
    const tint = scene.dusk ? [0.84, 0.72, 0.8] : [1, 1, 1];
    this.drawMesh(this.staticBuffer, this.staticCount, scene.camera, tint, 1);
    this.drawGlow(scene, tint);
    if (scene.showPlayer !== false) this.drawPlayer(scene, tint);
  }
}
