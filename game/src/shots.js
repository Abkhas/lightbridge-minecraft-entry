// Screenshot scenes: ?shot=start|play|crest|win stages the game in a chosen
// moment so the four screenshots show the title with a best run, the ember
// shelf itself (lantern line, glowing grove, beacon tower, one shard), the tide
// at its crest under Ember Rain, and the win card with all eight shards. Nothing
// here runs during normal play.

import { B } from './world.js';

function set(game, x, y, z, id, facing = 0) {
  game.world.set(x, y, z, id, facing);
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
    game.recompute();
    // A fourth relic on the far dais keeps the shelf part of the story in frame.
    game.relics.state[5] = 'lit';
    game.tide.level = 6.4;
    game.tide.timer = 7.2;
    game.tide.steps = 2;
    game.counts.mirror = 9;
    game.counts.prism = 8;
    game.counts.crystal = 4;
    game.stats.elapsed = 26;
    // The cover frame drops the Task box and the minimap and carries one line
    // across the top; the walker stands on the lit bridge looking up the shelf.
    game.cover = true;
    game.toast = null;
    stand(game, 30.5, 39.5, -Math.PI / 2, -0.02, 20.02);
    game.fixedCamera = camera(game, [17, 22, 31], [29, 18.5, 40], 66);
    return;
  }

  if (name === 'crest') {
    game.state = 'play';
    // The tide has crested at the map's highest water and the walker crosses a
    // light bridge one step above it: the near miss the run is built around.
    set(game, 24, 19, 17, B.CRYSTAL, 4);
    set(game, 24, 19, 20, B.PRISM, 0);
    set(game, 24, 19, 29, B.PRISM, 0);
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
    stand(game, 24.5, 24.5, Math.PI, -0.05, 20.02);
    game.fixedCamera = camera(game, [44, 22, 25], [14, 17.5, 25], 64);
    game.toast = { text: 'the tide crests under the ember rain', time: 3.4 };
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
