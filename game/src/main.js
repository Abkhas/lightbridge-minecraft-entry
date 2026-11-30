// LIGHTBRIDGE: the whole run, in one place. A bright voxel valley sits at
// golden hour with a chasm cut through it; you mine sun crystals, aim mirrors,
// link prisms into walkable light bridges, and race the dark tide to the six
// Sun Relics. This file owns the state, the loop and the clicks that change it.

import { World, B, BLOCK_DEFS, DIRS, PILLARS, PLATEAU_Z0, CHASM_Z0, CHASM_Z1, W, H, D, SPAWN, idx } from './world.js';
import { Renderer } from './render.js';
import { Player, clampPitch } from './player.js';
import { Relics, RELIC_NAMES } from './relics.js';
import { Tide, DAY_TIDE_INTERVALS } from './tide.js';
import { traceLight } from './beams.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { HOTBAR, boonCardRects, shrineCardRects, drawHUD, drawTitle, drawWin, drawLose, drawDayBreak, drawBoons, drawShrine } from './hud.js';
import { stageShot } from './shots.js';
import { weatherAt, duskPhaseAt, DUSK_PHASE } from './weather.js';

const PLACEABLE = {
  crystal: B.CRYSTAL,
  mirror: B.MIRROR,
  prism: B.PRISM,
  stone: B.STONE,
  lantern: B.LANTERN,
};

// A run is a sequence of days. The first wakes the six relics; each day after
// dims them again against a quicker tide (15s, 12s, then 10s).
const DAYS = 3;
const DAY_TITLES = ['THE FIRST DAY', 'THE SECOND DAY', 'THE LAST DAY'];

// The three boons offered before the second day starts; one is taken.
export const BOONS = [
  { id: 'longlight', name: 'Longlight', note: 'the tide waits four seconds longer, every day' },
  { id: 'pockets', name: 'Deep Pockets', note: 'eight more sun crystals and eight more mirrors' },
  { id: 'steady', name: 'Steady Hands', note: 'the dark dims only four relics, never all six' },
];

// Eight Sun Shards in spots the tide can see but the valley hides: the relic
// ledges over the gorge, the ember grove's crystal tops, and the chasm lips.
const SHARD_SPOTS = [
  { x: 9.5, z: 23.5, lift: 1.3, where: 'the First Dawn ledge' },
  { x: 33.5, z: 25.5, lift: 1.3, where: 'the Amber Crown ledge' },
  { x: 8.5, z: 45.5, lift: 2.2, where: 'the ember grove' },
  { x: 20.5, z: 46.5, lift: 2.2, where: 'the ember grove' },
  { x: 37.5, z: 43.5, lift: 2.2, where: 'the ember grove' },
  { x: 4.5, z: 18.5, lift: 1.2, where: 'the north tide line' },
  { x: 43.5, z: 31.5, lift: 1.2, where: 'the south tide line' },
  { x: 24.5, z: 33.5, lift: 1.2, where: 'the shelf foot' },
];

const BEST_KEY = 'lightbridge.best';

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
    this.placedBlocks = new Set(); // cells the walker built; the tide judges these
    this.crumblePuffs = []; // short ember bursts where the light let go
    this.sinkingBlocks = []; // unlit blocks the tide took, falling for a breath before they go
    this.scorchMarks = []; // glowing scars at the waterline where a block crumbled
    this.toast = null;
    this.aimHint = null;
    this.stats = { elapsed: 0, tideSteps: 0, mined: 0, placed: 0, lost: 0 };
    this.time = 0;
    this.staged = false;
    this.paused = false;

    this.day = 1;
    this.daysCleared = 0;
    this.shards = SHARD_SPOTS.map((spot) => ({ ...spot, y: 0, collected: false }));
    this.boons = { longlight: false, pockets: false, steady: false };
    this.dimWave = [];
    this.rotatedThisWave = new Set();
    this.lastLight = null;
    this.best = this.loadBest();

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
    this.day = 1;
    this.daysCleared = 0;
    this.boons = { longlight: false, pockets: false, steady: false };
    this.world.generate();
    this.player.reset();
    this.relics.reset();
    this.tide.reset(this.dayInterval());
    this.counts.crystal = 3;
    this.counts.mirror = 14;
    this.counts.prism = 12;
    this.counts.lantern = 8;
    this.counts.stone = Infinity;
    this.selected = 0;
    this.facing = 4;
    this.stats = { elapsed: 0, tideSteps: 0, mined: 0, placed: 0, lost: 0 };
    this.placedBlocks = new Set();
    this.crumblePuffs = [];
    this.sinkingBlocks = [];
    this.scorchMarks = [];
    this.toast = null;
    this.weather = weatherAt(0);
    this.dusk = false;
    this.dimWave = [];
    this.rotatedThisWave = new Set();
    this.shards = SHARD_SPOTS.map((spot) => ({
      ...spot,
      y: Math.max(4, this.world.heightAt(Math.floor(spot.x), Math.floor(spot.z))) + spot.lift,
      collected: false,
    }));
    // The third relic wakes a Shrine once per run; a staged frame never opens it.
    this.shrineUsed = false;
    this.shrineChoices = [];
    this.lastTaken = null;
    this.cover = false;
    document.body.classList.remove('wane');
    this.recompute();
  }

  restart() {
    this.startRun();
    this.state = 'play';
    this.paused = false;
  }

  loadBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      return 0;
    }
  }

  /** The run's score: relics held, days cleared, shards found, and blocks mined. */
  get score() {
    return this.daysCleared * 1000 + this.relics.litCount * 120 + this.shardCount * 200 + this.stats.mined * 2;
  }

  get shardCount() {
    return this.shards.filter((shard) => shard.collected).length;
  }

  saveBest() {
    if (this.score > this.best) {
      this.best = this.score;
      try {
        localStorage.setItem(BEST_KEY, String(this.best));
      } catch {
        // A private window may refuse storage; the run still ends fine.
      }
    }
  }

  /** The day's tide clock, stretched by the Longlight boon. */
  dayInterval() {
    const day = Math.min(DAY_TIDE_INTERVALS.length - 1, Math.max(0, this.day - 1));
    return DAY_TIDE_INTERVALS[day] + (this.boons.longlight ? 4 : 0);
  }

  /** A fresh day: the tide falls back a little and runs on its quicker clock. */
  beginDay(day) {
    this.day = day;
    this.tide.reset(this.dayInterval());
    this.rotatedThisWave = new Set();
    this.dimWave = [];
    if (day > 1) {
      // The dark dims the relics one by one; each one's feeding crystal is
      // turned around, so the light has to be aimed at it again.
      let lit = this.relics.litIndices;
      if (this.boons.steady) lit = lit.slice(0, Math.max(0, lit.length - 2));
      this.dimWave = lit.map((index, n) => ({ index, delay: 0.9 + n * 0.55 }));
    }
    this.recompute();
    this.say(day > 1 ? `${DAY_TITLES[day - 1].toLowerCase()} begins — the relics dim` : '');
  }

  /** Dim one relic and turn the crystals that fed it around. */
  dimRelic(index) {
    if (!this.relics.dim(index)) return;
    for (const segment of this.lastLight?.segments ?? []) {
      if (!segment.relics.includes(index)) continue;
      const [x, y, z] = segment.from;
      const key = segment.from.join(',');
      if (this.rotatedThisWave.has(key)) continue;
      this.rotatedThisWave.add(key);
      // Turning it back the way it came guarantees the beam leaves the pillar
      // it was lighting instead of raking sideways into another relic.
      this.world.set(x, y, z, B.CRYSTAL, this.world.facingAt(x, y, z) ^ 1);
    }
    this.say(`${RELIC_NAMES[index]} dims — turn its crystal back`);
    this.recompute();
  }

  collectShards() {
    const eyeY = this.player.y + 0.9;
    for (const shard of this.shards) {
      if (shard.collected) continue;
      const reach = Math.hypot(shard.x - this.player.x, shard.y - eyeY, shard.z - this.player.z);
      if (reach < 1.7) {
        shard.collected = true;
        this.audio.relic();
        this.say(`sun shard ${this.shardCount}/8 — hidden in ${shard.where}`);
      }
    }
  }

  /** Daybreak: the day is won, so offer the next one instead of the win card. */
  daybreak() {
    this.daysCleared = Math.max(this.daysCleared, this.day);
    this.saveBest();
    this.state = 'daybreak';
    this.audio.win();
  }

  continueRun() {
    if (this.state !== 'daybreak') return;
    if (this.day === 1) {
      this.state = 'boon';
    } else {
      this.beginDay(this.day + 1);
      this.state = 'play';
    }
  }

  chooseBoon(index) {
    const boon = BOONS[index];
    if (!boon) return;
    this.boons[boon.id] = true;
    if (boon.id === 'pockets') {
      this.counts.crystal += 8;
      this.counts.mirror += 8;
    }
    this.say(`${boon.name} taken`);
    this.beginDay(2);
    this.state = 'play';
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
      if (this.state === 'boon') this.chooseBoon(index);
      else if (this.state === 'shrine') this.chooseShrine(index);
      else if (index >= 0 && index < HOTBAR.length) this.selected = index;
      return;
    }
    if (code === 'KeyR') {
      if (this.state === 'win' || this.state === 'lose') this.restart();
      else if (this.state === 'play') this.rotate();
      return;
    }
    if (code === 'Enter') {
      if (this.state === 'daybreak') this.continueRun();
      else if (this.state === 'title') {
        this.state = 'play';
        this.audio.ensure();
      }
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
    if (this.state === 'daybreak') {
      this.continueRun();
      return;
    }
    if (this.state === 'boon') {
      const index = this.boonAt(this.input.pointer?.x ?? -1, this.input.pointer?.y ?? -1);
      if (index >= 0) this.chooseBoon(index);
      return;
    }
    if (this.state === 'shrine') {
      const index = this.shrineAt(this.input.pointer?.x ?? -1, this.input.pointer?.y ?? -1);
      if (index >= 0) this.chooseShrine(index);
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
    this.placedBlocks.delete(idx(hit.x, hit.y, hit.z));
    this.stats.mined += 1;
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
    this.placedBlocks.add(idx(x, y, z));
    this.stats.placed += 1;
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

  /** Light holds. Every tide step, a placed block the light leaves at or below
   * the water crumbles into ember: no live beam on it, and it does not glow
   * itself. Terrain, relic pillars and the light bridge never crumble, at most
   * four blocks go per step, and never the block under the walker's feet. */
  crumbleUnlit() {
    const lit = new Set(this.beamCells.map(([x, y, z]) => idx(x, y, z)));
    const p = this.player;
    const feetY = Math.floor(p.y - 0.5);
    const feet = new Set();
    for (const dx of [-0.29, 0.29]) {
      for (const dz of [-0.29, 0.29]) {
        feet.add(idx(Math.floor(p.x + dx), feetY, Math.floor(p.z + dz)));
      }
    }
    const topY = Math.min(H - 1, Math.floor(this.tide.level));
    const victims = [];
    for (let y = 0; y <= topY; y++) {
      for (let z = 0; z < D; z++) {
        for (let x = 0; x < W; x++) {
          const key = idx(x, y, z);
          if (!this.placedBlocks.has(key)) continue; // world stone and pillars hold
          if (this.bridges.has(key) || lit.has(key)) continue; // the light bridge holds
          const id = this.world.get(x, y, z);
          if (BLOCK_DEFS[id]?.glow) continue; // crystal, lantern, prism, ember lamp hold
          if (feet.has(key)) continue; // the block under the walker's feet holds
          victims.push([x, y, z]);
        }
      }
    }
    let lost = 0;
    for (const [x, y, z] of victims) {
      if (lost >= 4) break;
      this.world.set(x, y, z, B.AIR);
      this.placedBlocks.delete(idx(x, y, z));
      // The crumble is seen, not just reported: the block bursts into the
      // existing ember wisps, hangs a breath while it sinks, and leaves a
      // glowing scorch on the waterline stone before the light lets it go.
      this.crumblePuffs.push({ x: x + 0.5, y: y + 0.7, z: z + 0.5, count: 26, seed: x * 3 + z * 7, born: this.time });
      this.sinkingBlocks.push({ x, y, z, age: 0 });
      this.scorchMarks.push({ x: x + 0.5, z: z + 0.5, y: Math.min(y + 0.6, this.tide.level + 0.1), born: this.time, seed: x * 5 + z * 3 });
      lost += 1;
    }
    if (lost > 0) {
      this.stats.lost += lost;
      this.say(`the tide takes ${lost} unlit block${lost === 1 ? '' : 's'}`);
      this.audio.mine();
      this.recompute();
    }
  }

  /** Re-trace the sunlight: bridges, lit relics, and what the HUD reports. */
  recompute() {
    const light = traceLight(this.world);
    this.lastLight = light;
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
    // The third relic wakes a roadside Shrine: two gifts from the same boon
    // vocabulary, one taken on the spot and kept for the rest of the run.
    if (!this.staged && !this.shrineUsed && this.state === 'play' && this.relics.litCount >= 3) {
      const pool = BOONS.filter((boon) => !this.boons[boon.id]);
      const start = this.day % Math.max(1, pool.length);
      this.shrineChoices = [pool[start], pool[(start + 1) % pool.length]].filter(Boolean);
      if (this.shrineChoices.length === 2) this.state = 'shrine';
    }
    this.checkEnd();
  }

  /** Take one of the Shrine's two gifts; it holds for the rest of the run. */
  chooseShrine(index) {
    const boon = this.shrineChoices[index];
    if (!boon) return;
    this.shrineUsed = true;
    this.boons[boon.id] = true;
    if (boon.id === 'pockets') {
      this.counts.crystal += 8;
      this.counts.mirror += 8;
    }
    if (boon.id === 'longlight') this.tide.setInterval(this.dayInterval());
    this.say(`${boon.name} taken at the shrine`);
    this.state = 'play';
  }

  /** Which Shrine card, if any, sits under a screen point. */
  shrineAt(x, y) {
    const rects = shrineCardRects(this.viewport.width, this.viewport.height);
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) return i;
    }
    return -1;
  }

  checkEnd() {
    if (this.state !== 'play') return;
    if (this.dimWave.length > 0) return; // the new day's dimming is still running
    if (this.relics.allLit) {
      if (this.day >= DAYS) {
        this.daysCleared = DAYS;
        this.saveBest();
        this.state = 'win';
        this.audio.win();
      } else {
        this.daybreak();
      }
    } else if (this.relics.allTaken) {
      this.saveBest();
      this.state = 'lose';
      this.audio.lose();
    }
  }

  /** Which boon card, if any, sits under a screen point. */
  boonAt(x, y) {
    const rects = boonCardRects(this.viewport.width, this.viewport.height);
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) return i;
    }
    return -1;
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
    this.collectShards();

    // The new day's dark arrives one relic at a time.
    if (this.dimWave.length > 0) {
      const stillWaiting = [];
      for (const wave of this.dimWave) {
        wave.delay -= dt;
        if (wave.delay <= 0) this.dimRelic(wave.index);
        else stillWaiting.push(wave);
      }
      this.dimWave = stillWaiting;
    }

    // Ember Rain hurries the water along; the day's own clock is the ceiling.
    const cinder = this.weather?.id === 'cinder';
    this.tide.setInterval(cinder ? Math.max(5, this.dayInterval() * 0.6) : this.dayInterval());

    const tide = this.tide.update(dt, this.relics);
    if (tide.stepped) {
      this.stats.tideSteps = this.tide.steps;
      this.audio.tide();
      this.crumbleUnlit(); // light holds: what the beam and glow leave, the tide takes
    }
    if (tide.taken >= 0) {
      this.lastTaken = { index: tide.taken, day: this.day, level: this.tide.level };
      this.say(`the tide takes ${RELIC_NAMES[tide.taken]} — no beam reached it`);
    }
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

  /** One cause line for the loss card: what the water reached before the light did. */
  causeLine() {
    if (this.lastTaken) {
      return `CAUSE — the tide reached ${RELIC_NAMES[this.lastTaken.index]} at water ${this.lastTaken.level} on day ${this.lastTaken.day}, and no beam came back.`;
    }
    return 'CAUSE — the tide rose faster than a beam could be aimed.';
  }

  /** One grade line for the win card, earned from the shards the run carried out. */
  get grade() {
    if (this.shardCount === 8) return { label: 'RADIANT', note: 'every sun shard carried out of the dark' };
    if (this.shardCount >= 4) return { label: 'GOLDEN', note: `${this.shardCount} of 8 sun shards carried out` };
    return { label: 'STEADY', note: 'all six relics woke before the water' };
  }

  /** Ember wisps pool at the lowest dark relic and over unbridged gorge, and
   * drift briefly where a block just crumbled into ember. */
  wisps() {
    const anchors = [];
    this.crumblePuffs = this.crumblePuffs.filter((puff) => this.time - puff.born < 3.2);
    this.sinkingBlocks = this.sinkingBlocks.filter((block) => block.age < 1.1);
    if (!this.staged) for (const block of this.sinkingBlocks) block.age += 1 / 60;
    this.scorchMarks = this.scorchMarks.filter((mark) => this.time - mark.born < 8);
    for (const puff of this.crumblePuffs) anchors.push(puff);
    const lowest = this.relics.lowestDark();
    if (lowest >= 0) {
      const pillar = PILLARS[lowest];
      anchors.push({ x: pillar.x + 0.5, y: pillar.top + 1.7, z: pillar.z + 0.5, count: 26, seed: lowest + 1 });
    }
    let placed = 0;
    for (let i = 0; i < 6 && placed < 4; i++) {
      const x = 6 + i * 7;
      let bridged = false;
      for (let z = CHASM_Z0; z <= CHASM_Z1 && !bridged; z++) {
        for (let y = 0; y < H; y++) {
          if (this.bridges.has((y * D + z) * W + x)) { bridged = true; break; }
        }
      }
      if (bridged) continue;
      anchors.push({ x: x + 0.5, y: this.tide.level + 1.3, z: (CHASM_Z0 + CHASM_Z1) / 2, count: 14, seed: 40 + i });
      placed += 1;
    }
    return anchors;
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
    if (this.dimWave.length > 0) status = 'the dark dims the relics — turn their crystals back';
    return {
      title: 'THE TASK',
      lines: [
        'Mine sun crystals, aim mirrors, link prisms into a bridge.',
        status,
        `Day ${this.day} of ${DAYS} · holding ${HOTBAR[this.selected].name} · right click builds · R turns`,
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
      shards: this.shards,
      sinkingBlocks: this.sinkingBlocks,
      scorchMarks: this.scorchMarks,
      wisps: this.state === 'win' || this.state === 'lose' ? [] : this.wisps(),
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
      day: this.day,
      daysCleared: this.daysCleared,
      days: DAYS,
      score: this.score,
      best: this.best,
      shards: this.shards,
      shardCount: this.shardCount,
      boons: this.boons,
      boonChoices: BOONS,
      shrineChoices: this.shrineChoices,
      cover: this.cover,
      cause: this.causeLine(),
      grade: this.grade,
    };
    this.hud.clearRect(0, 0, this.viewport.width, this.viewport.height);
    if (this.state === 'title') drawTitle(this.hud, view, this.time);
    else if (this.state === 'win') {
      drawHUD(this.hud, view);
      drawWin(this.hud, view);
    } else if (this.state === 'lose') {
      drawHUD(this.hud, view);
      drawLose(this.hud, view);
    } else if (this.state === 'daybreak') {
      drawHUD(this.hud, view);
      drawDayBreak(this.hud, view, this.time);
    } else if (this.state === 'boon') {
      drawHUD(this.hud, view);
      drawBoons(this.hud, view);
    } else if (this.state === 'shrine') {
      drawHUD(this.hud, view);
      drawShrine(this.hud, view, this.time);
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
