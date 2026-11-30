// Screenshot scenes: ?shot=start|play|crest|win stages the game in a chosen
// moment so the four screenshots show the title with a best run, the ember
// shelf itself (lantern line, glowing grove, beacon tower, one shard), the tide
// at its crest under Ember Rain, and the win card with all eight shards. Nothing
// here runs during normal play.

import { B, idx } from './world.js';

function set(game, x, y, z, id, facing = 0) {
  game.world.set(x, y, z, id, facing);
  // Staged blocks count as the walker's own, so the light-holds rule reads true.
  game.placedBlocks.add(idx(x, y, z));
}

/** A sun crystal on the north rim, standing on the ground, aimed south down the gorge. */
function crystalAt(game, x, z = 15) {
  const ground = game.world.heightAt(x, z);
  set(game, x, ground + 1, z, B.CRYSTAL, 4);
  return ground + 1;
}

/** A staged camera, lifted clear of any hill it would otherwise sit inside. */
function camera(game, eye, target, fov = 62) {
  const ground = game.world.heightAt(Math.floor(eye[0]), Math.floor(eye[2]));
  return { eye: [eye[0], Math.max(eye[1], ground + 3.5), eye[2]], target, fov };
}

function stand(game, x, z, yaw, pitch, y = null) {
  const ground = game.world.heightAt(Math.floor(x), Math.floor(z));
  game.player.x = x;
  game.player.z = z;
  game.player.y = y ?? (ground < 0 ? 9 : ground) + 1.02;
  game.player.vx = 0;
  game.player.vz = 0;
  game.player.vy = 0;
  game.player.yaw = yaw;
  game.player.pitch = pitch;
  game.player.onGround = true;
}

export function stageShot(name, game) {
  if (name === 'play') {
    game.state = 'play';
    // Three rim crystals already aimed down the gorge light three relics, out of
    // frame behind the camera so the cover stays uncluttered.
    crystalAt(game, 9);
    crystalAt(game, 15, 16);
    crystalAt(game, 33, 16);
    // The cover's own light: a crystal north of the shelf throws its beam south
    // into a placed mirror, which turns it east along the shelf lip into a pair
    // of prisms. The stretch between the prisms hardens into a walkable light
    // bridge with the walker on it, heading for the dais.
    set(game, 24, 19, 33, B.CRYSTAL, 4);
    set(game, 24, 19, 39, B.MIRROR, 0);
    set(game, 27, 19, 39, B.PRISM, 0);
    set(game, 33, 19, 39, B.PRISM, 0);
    // The dark side of the rule, in frame on the left: the whole placed stone
    // span at the waterline caught mid-crumble — every block bursting into
    // ember, sliding under and leaving a scorch, the fall staggered left to
    // right so the collapse sweeps like a wave. The surge takes the whole span
    // at once, not a gap or two: the light is what holds a span, and none of
    // this one was lit.
    game.tide.level = 9.5;
    for (let x = 6; x <= 14; x++) {
      game.crumblePuffs.push({ x: x + 0.5, y: 9.7, z: 30.5, count: 40, seed: x * 5, born: 0 });
      game.scorchMarks.push({ x: x + 0.5, z: 30.5, y: 9.6, born: 0, seed: x * 3 });
      game.sinkingBlocks.push({ x, y: 9, z: 30, age: 0.1 + (x - 6) * 0.09 });
    }
    game.recompute();
    // A fourth relic on the far dais keeps the shelf part of the story in frame.
    game.relics.state[5] = 'lit';
    game.tide.timer = 7.2;
    game.tide.steps = 2;
    game.counts.mirror = 9;
    game.counts.prism = 8;
    game.counts.crystal = 4;
    game.stats.elapsed = 26;
    game.stats.mined = 12;
    game.stats.placed = 17;
    game.stats.lost = 9;
    // The cover frame drops the Task box and the minimap and carries one line
    // across the top; the walker stands on the lit bridge looking up the shelf.
    game.cover = true;
    game.toast = null;
    stand(game, 30.5, 39.5, Math.PI / 2, -0.02, 20.02);
    game.fixedCamera = camera(game, [10, 27, 14], [30, 9, 38], 70);
    return;
  }

  if (name === 'crest') {
    game.state = 'play';
    // The tide has crested at the map's highest water and the walker crosses a
    // light bridge one step above it: the near miss the run is built around.
    set(game, 24, 19, 17, B.CRYSTAL, 4);
    set(game, 24, 19, 20, B.PRISM, 0);
    set(game, 24, 19, 29, B.PRISM, 0);
    // Beside the lit span, the whole placed stone span at the waterline is
    // mid-crumble: every block bursting into ember, sliding under and leaving a
    // scorch, the fall staggered along the span so it sweeps like a wave. A
    // mirror the walker set on the span's line keeps the frame honest about the
    // loop — and keeps MIRRORS off zero while the stone goes under.
    for (let z = 20; z <= 29; z++) {
      game.crumblePuffs.push({ x: 27.5, y: 18.7, z: z + 0.5, count: 40, seed: z * 3, born: 0 });
      game.scorchMarks.push({ x: 27.5, z: z + 0.5, y: 18.6, born: 0, seed: z * 7 });
      game.sinkingBlocks.push({ x: 27, y: 18, z, age: 0.1 + (z - 20) * 0.08 });
    }
    set(game, 27, 19, 25, B.MIRROR, 4);
    game.recompute();
    // At the crest no dark relic is left for the water to take: five burn and
    // one is already gone. The only thing keeping the run alive is the bridge.
    game.relics.state = ['lit', 'lit', 'lit', 'lit', 'lit', 'taken'];
    game.tide.level = 18;
    game.tide.timer = 0.9;
    game.tide.steps = 12;
    // Ember Rain (weather index 3): the crest is staged under falling embers.
    game.stats.elapsed = 138;
    game.stats.tideSteps = 12;
    game.stats.mined = 18;
    game.stats.placed = 22;
    game.stats.lost = 10;
    stand(game, 24.5, 24.5, -Math.PI / 2, -0.05, 20.02);
    game.fixedCamera = camera(game, [44, 22, 25], [14, 17.5, 25], 64);
    game.ruleBanner = true; // the rule itself, over the crumbling span
    game.toast = null;
    return;
  }

  if (name === 'win') {
    game.state = 'win';
    // All six burn, all eight shards are found, and Ember Rain crosses The Ember
    // Wane: the win card sits low so the shelf's lit relic, glowing grove and
    // beacon tower stay in the frame above it, with the SHARDKEEPER line earned.
    game.relics.state = ['lit', 'lit', 'lit', 'lit', 'lit', 'lit'];
    for (const shard of game.shards) shard.collected = true;
    game.tide.level = 9;
    game.tide.timer = 8;
    game.tide.steps = 9;
    game.stats.elapsed = 140;
    game.stats.tideSteps = 9;
    // The numbers the run report line reads out on the card.
    game.stats.mined = 34;
    game.stats.placed = 26;
    game.stats.lost = 4;
    game.counts.mirrorPlaced = 6;
    stand(game, 30, 38, Math.PI, -0.1);
    game.fixedCamera = camera(game, [23, 24, 32], [33, 16, 43], 66);
    game.toast = null;
    return;
  }

  // 'start': the title card over the valley, seen from above the north rim, with
  // a best run on file so the card carries that line.
  game.state = 'title';
  game.best = 8640;
  game.fixedCamera = { eye: [24, 19.5, 3], target: [24, 5, 27], fov: 62 };
}

export const SHOT_NAMES = ['start', 'play', 'crest', 'win'];
