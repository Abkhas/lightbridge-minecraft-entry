// LIGHTBRIDGE: the whole run, in one place. A bright voxel valley sits at
// golden hour with a chasm cut through it; you mine sun crystals, aim mirrors,
// link prisms into walkable light bridges, and race the dark tide to the six
// Sun Relics. This file owns the state, the loop and the clicks that change it.

import { World, B, BLOCK_DEFS, DIRS, PILLARS, PLATEAU_Z0, W, H, D, SPAWN } from './world.js';
import { Renderer } from './render.js';
import { Player, clampPitch } from './player.js';
import { Relics, RELIC_NAMES } from './relics.js';
import { Tide } from './tide.js';
import { traceLight } from './beams.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { HOTBAR, drawHUD, drawTitle, drawWin, drawLose } from './hud.js';
import { stageShot } from './shots.js';
import { weatherAt, duskPhaseAt, DUSK_PHASE } from './weather.js';

const PLACEABLE = {
  crystal: B.CRYSTAL,
  mirror: B.MIRROR,
  prism: B.PRISM,
  stone: B.STONE,
  lantern: B.LANTERN,
};

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.hudCanvas = document.getElementById('hud');
    this.hud = this.hudCanvas.getContext('2d');
    this.viewport = { width: window.innerWidth, height: window.innerHeight };

    this.world = new World(7);
    this.player = new Player();
    this.relics = new Relics();
    this.tide = new Tide();
    this.renderer = new Renderer(this.canvas);
    this.audio = new Audio();

    this.state = 'title';
    this.selected = 0;
    this.facing = 4;
    this.counts = { crystal: 3, mirror: 14, prism: 12, stone: Infinity, lantern: 8, mirrorPlaced: 0, prismPlaced: 0 };
    this.bridges = new Set();
    this.beamCells = [];
    this.placements = [];
    this.toast = null;
    this.aimHint = null;
    this.stats = { elapsed: 0, tideSteps: 0 };
    this.time = 0;
    this.staged = false;
    this.paused = false;

    this.input = new Input(this.canvas, {
      onKey: (code) => this.onKey(code),
      onMouse: (button) => this.onMouse(button),
      onWheel: (dir) => {
        this.selected = (this.selected + (dir > 0 ? 1 : HOTBAR.length - 1)) % HOTBAR.length;
      },
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.startRun();
    this.state = 'title';
    this.camera = this.titleCamera();

    const shot = new URLSearchParams(window.location.search).get('shot');
    if (shot) {
      this.staged = true;
      stageShot(shot, this);
    }
    this.ready = false;
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.viewport = { width, height };
    this.renderer.resize(width, height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.hudCanvas.width = Math.floor(width * dpr);
    this.hudCanvas.height = Math.floor(height * dpr);
    this.hud.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  startRun() {
    this.world.generate();
    this.player.reset();
    this.relics.reset();
    this.tide.reset();
    this.counts.crystal = 3;
    this.counts.mirror = 14;
    this.counts.prism = 12;
    this.counts.lantern = 8;
    this.counts.stone = Infinity;
    this.selected = 0;
    this.facing = 4;
    this.stats = { elapsed: 0, tideSteps: 0 };
    this.toast = null;
    this.weather = weatherAt(0);
    this.dusk = false;
    document.body.classList.remove('wane');
    this.recompute();
  }

  restart() {
    this.startRun();
    this.state = 'play';
    this.paused = false;
  }

  /** Aim, build and rotate all read the same ray from the walker's eye. */
  aim() {
    const eye = [this.player.x, this.player.y + 1.5, this.player.z];
    const [dx, dy, dz] = this.player.viewVector();
    return this.world.raycast(eye[0], eye[1], eye[2], dx, dy, dz, 6.5);
  }

  intersectsPlayer(x, y, z) {
    const p = this.player;
    const half = 0.3;
    return (
      x + 1 > p.x - half && x < p.x + half &&
      z + 1 > p.z - half && z < p.z + half &&
      y + 1 > p.y && y < p.y + 1.72
    );
  }

  onKey(code) {
    if (code.startsWith('Digit')) {
      const index = Number(code.slice(5)) - 1;
      if (index >= 0 && index < HOTBAR.length) this.selected = index;
      return;
    }
    if (code === 'KeyR') {
      if (this.state === 'win' || this.state === 'lose') this.restart();
      else if (this.state === 'play') this.rotate();
      return;
    }
    if (code === 'Enter' && this.state === 'title') {
      this.state = 'play';
      this.audio.ensure();
      return;
    }
    if (code === 'KeyM' && this.state === 'play') this.paused = !this.paused;
  }

  onMouse(button) {
    this.audio.ensure();
    if (this.state === 'title') {
      this.state = 'play';
      this.paused = false;
      return;
    }
    if (this.state === 'win' || this.state === 'lose') {
      this.restart();
      return;
    }
    if (this.paused) {
      this.paused = false;
      return;
    }
    if (button === 'left') this.mine();
    else this.place();
  }

  mine() {
    const hit = this.aim();
    if (!hit) return;
    const id = this.world.get(hit.x, hit.y, hit.z);
    const def = BLOCK_DEFS[id];
    if (!def || !def.mine) {
      this.say('that stone holds the valley up');
      return;
    }
    this.world.set(hit.x, hit.y, hit.z, B.AIR);
    if (id === B.ORE || id === B.CRYSTAL) {
      this.counts.crystal += 1;
      this.say('sun crystal +1');
    } else if (id === B.DUSK_CRYSTAL) {
      // The grove's ember crystals work like the valley's, only warmer in the hand.
      this.counts.crystal += 1;
      this.say('ember crystal +1');
    } else if (id === B.MIRROR) {
      this.counts.mirror += 1;
    } else if (id === B.PRISM) {
      this.counts.prism += 1;
    } else if (id === B.LANTERN) {
      this.counts.lantern += 1;
    }
    this.audio.mine();
    this.recompute();
  }

  place() {
    const hit = this.aim();
    if (!hit) return;
    const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    if (!this.world.inBounds(x, y, z)) return;
    if (this.world.get(x, y, z) !== B.AIR) return;
    if (this.intersectsPlayer(x, y, z)) return;
    const item = HOTBAR[this.selected];
    if (this.counts[item.id] <= 0) {
      this.say(`no ${item.name.toLowerCase()} left`);
      return;
    }
    this.world.set(x, y, z, PLACEABLE[item.id], this.facing);
    if (this.counts[item.id] !== Infinity) this.counts[item.id] -= 1;
    this.audio.place();
    this.recompute();
  }

  rotate() {
    const hit = this.aim();
    if (hit) {
      const id = this.world.get(hit.x, hit.y, hit.z);
      if (id === B.MIRROR || id === B.CRYSTAL) {
        const facing = (this.world.facingAt(hit.x, hit.y, hit.z) + 1) % 6;
        this.world.set(hit.x, hit.y, hit.z, id, facing);
        this.audio.turn();
        this.recompute();
        return;
      }
    }
    this.facing = (this.facing + 1) % 6;
    this.audio.turn();
  }

  say(text) {
    this.toast = { text, time: 3.4 };
  }

  /** Re-trace the sunlight: bridges, lit relics, and what the HUD reports. */
  recompute() {
    const light = traceLight(this.world);
    this.bridges = light.bridges;
    this.beamCells = light.beamCells;
    const placements = [];
    let mirrors = 0, prisms = 0;
    for (let y = 0; y < H; y++) {
      for (let z = 0; z < D; z++) {
        for (let x = 0; x < W; x++) {
          const id = this.world.get(x, y, z);
          if (id === B.MIRROR) { mirrors += 1; placements.push({ id: 'mirror', x, z }); }
          else if (id === B.PRISM) { prisms += 1; placements.push({ id: 'prism', x, z }); }
        }
      }
    }
    this.placements = placements;
    this.counts.mirrorPlaced = mirrors;
    this.counts.prismPlaced = prisms;
    const newly = this.relics.light(light.litRelics);
    for (const index of newly) {
      this.tide.pushBack();
      this.say(`${RELIC_NAMES[index]} drinks the light`);
      this.audio.relic();
    }
    this.checkEnd();
  }

  checkEnd() {
    if (this.state !== 'play') return;
    if (this.relics.allLit) {
      this.state = 'win';
      this.audio.win();
    } else if (this.relics.allTaken) {
      this.state = 'lose';
      this.audio.lose();
    }
  }

  titleCamera() {
    const angle = -1.1 + Math.sin(this.time * 0.07) * 0.5;
    return {
      eye: [24 + Math.cos(angle) * 16, 22, 23 + Math.sin(angle) * 16],
      target: [24, 7, 23],
      fov: 58,
    };
  }

  update(dt) {
    this.time += dt;

    // The sky lives in CSS behind the clear canvas, so walking onto the shelf
    // turns the whole scene toward dusk: the second biome reads at a glance.
    document.body.classList.toggle('dusk', this.player.z >= PLATEAU_Z0);

    if (this.toast) {
      this.toast.time -= dt;
      if (this.toast.time <= 0) this.toast = null;
    }

    // The sky names itself as the run goes on: a weather condition on a slow
    // cycle, then the valley's dusk phase once the sun has slid below the rim.
    // Staged screenshots inherit the phase from their staged elapsed time.
    const weather = weatherAt(this.stats.elapsed);
    if (!this.staged && this.weather && weather.id !== this.weather.id) {
      this.say(`${weather.name.toLowerCase()} moves in`);
    }
    this.weather = weather;
    const dusk = this.state !== 'title' && duskPhaseAt(this.stats.elapsed);
    if (!this.staged && dusk && !this.dusk) this.say(`${DUSK_PHASE.name.toLowerCase()} begins`);
    this.dusk = dusk;
    document.body.classList.toggle('wane', dusk);

    if (this.fixedCamera) {
      this.camera = this.fixedCamera;
      return;
    }
    if (this.state === 'title') {
      this.camera = this.titleCamera();
      return;
    }

    const camera = this.player.camera(this.world, 7.6);
    this.camera = camera;
    if (this.staged) return;

    const [dx, dy] = this.input.takeLook();
    if (this.input.locked) {
      this.player.yaw -= dx * 0.0026;
      this.player.pitch = clampPitch(this.player.pitch - dy * 0.0022);
    }

    if (this.state !== 'play') return;
    if (this.paused) return;

    this.stats.elapsed += dt;
    this.player.update(dt, this.world, this.bridges, this.input.controls);
    if (this.player.fellIn) {
      this.player.fellIn = false;
      this.say('the dark spits you back onto the rim');
    }

    const tide = this.tide.update(dt, this.relics);
    if (tide.stepped) {
      this.stats.tideSteps = this.tide.steps;
      this.audio.tide();
    }
    if (tide.taken >= 0) this.say(`the tide swallows ${RELIC_NAMES[tide.taken]}`);
    this.checkEnd();

    const hit = this.aim();
    if (hit) {
      const id = this.world.get(hit.x, hit.y, hit.z);
      if (id === B.MIRROR || id === B.CRYSTAL) {
        const face = DIRS[this.world.facingAt(hit.x, hit.y, hit.z)] ?? DIRS[0];
        this.aimHint = { text: `${BLOCK_DEFS[id].name} points ${face.name} · R turns it` };
      } else {
        this.aimHint = null;
      }
    } else {
      this.aimHint = null;
    }
  }

  objective() {
    const lowest = this.relics.lowestDark();
    let status;
    if (lowest >= 0) {
      status = `Lowest dark relic: ${RELIC_NAMES[lowest]} · the tide takes it at water ${PILLARS[lowest].top + 1}`;
    } else if (this.relics.allLit) {
      status = 'every relic burns — the tide falls back';
    } else {
      const lost = this.relics.takenCount;
      status = `${lost} relic${lost === 1 ? '' : 's'} lost · keep the light ahead of the water`;
    }
    return {
      title: 'THE TASK',
      lines: [
        'Mine sun crystals, aim mirrors, link prisms into a bridge.',
        status,
        `Holding ${HOTBAR[this.selected].name} · right click builds · R turns`,
      ],
    };
  }

  render() {
    const scene = {
      world: this.world,
      camera: this.camera,
      bridges: this.bridges,
      beamCells: this.beamCells,
      tideLevel: this.tide.level,
      player: this.player,
      time: this.time,
      showPlayer: this.state !== 'title',
      relics: this.relics.positions,
      weather: this.weather,
      dusk: this.dusk,
    };
    this.renderer.render(scene);

    const view = {
      world: this.world,
      player: this.player,
      relics: this.relics,
      tide: this.tide,
      counts: this.counts,
      selected: this.selected,
      bridges: this.bridges,
      placements: this.placements,
      objective: this.objective(),
      toast: this.toast,
      aimHint: this.aimHint,
      stats: this.stats,
      viewport: this.viewport,
      paused: this.paused,
      state: this.state,
      weather: this.weather,
      dusk: this.dusk,
    };
    this.hud.clearRect(0, 0, this.viewport.width, this.viewport.height);
    if (this.state === 'title') drawTitle(this.hud, view, this.time);
    else if (this.state === 'win') {
      drawHUD(this.hud, view);
      drawWin(this.hud, view);
    } else if (this.state === 'lose') {
      drawHUD(this.hud, view);
      drawLose(this.hud, view);
    } else {
      drawHUD(this.hud, view);
    }
  }
}

const game = new Game();
window.__lightbridge = game;

let last = performance.now();
let frames = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  game.update(dt);
  game.render();
  frames += 1;
  if (!game.ready && frames >= 3) {
    game.ready = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyF') {
    document.documentElement.requestFullscreen?.();
  }
});

export { game, SPAWN, W, H, D };
