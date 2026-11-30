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
    // The cover's own light: a crystal on the north rim throws its beam south
    // across the chasm, and a prism on each rim holds the beam into a walkable
    // light bridge. The walker is caught mid-step on it, crossing the gorge.
    set(game, 10, 10, 17, B.CRYSTAL, 4);
    set(game, 10, 10, 18, B.PRISM, 0);
    set(game, 10, 10, 31, B.PRISM, 0);
    // The world's ruins bridge would double the held count; aim its crystal
    // north so only this span reads on the instrument.
    game.world.set(24, 10, 17, B.CRYSTAL, 5);
    // Two mirrors on the chasm floor, flanking the span and off every beam.
    set(game, 7, game.world.heightAt(7, 20) + 1, 20, B.MIRROR, 4);
    set(game, 13, game.world.heightAt(13, 28) + 1, 28, B.MIRROR, 4);
    // The dark side of the rule, at the walker's own feet: the nine unlit blocks
    // of the floor around the last lit cell go at once — a three-by-three patch
    // in front, behind and to both sides of the walker, every one bursting into
    // ember, sliding into the gorge and leaving a scorch, the fall staggered so
    // the collapse runs out from under them. The lit bridge never crumbles: it
    // is the only solid ground left to stand on.
    game.tide.level = 9.5;
    for (let x = 9; x <= 11; x++) {
      for (let z = 28; z <= 30; z++) {
        game.crumblePuffs.push({ x: x + 0.5, y: 9.7, z: z + 0.5, count: 40, seed: x * 5 + z, born: 0 });
        game.scorchMarks.push({ x: x + 0.5, z: z + 0.5, y: 9.6, born: 0, seed: x * 3 + z * 2 });
        game.sinkingBlocks.push({ x, y: 9, z, age: 0.1 + (z - 28) * 0.09 + (x - 9) * 0.03 });
      }
    }
    game.recompute();
    // Two relics still dark become the fifth and sixth of a strong run; if a
    // turned crystal left a different one dark, light that one instead.
    game.relics.state[4] = 'lit';
    game.relics.state[5] = 'lit';
    for (let i = 0; i < game.relics.state.length && game.relics.litCount < 5; i++) {
      if (game.relics.state[i] === 'dark') game.relics.state[i] = 'lit';
    }
    // Two shards carried out: 2 of 8, four hundred points on the score.
    game.shards[0].collected = true;
    game.shards[1].collected = true;
    game.stats.mined = 20;
    game.tide.timer = 7.2;
    game.tide.steps = 2;
    game.counts.mirror = 9;
    game.counts.prism = 8;
    game.counts.crystal = 4;
    game.stats.elapsed = 26;
    game.stats.placed = 17;
    game.stats.lost = 9;
    // The cover frame drops the Task box and the minimap and carries one line
    // across the top; the walker is the subject, mid-step on the last lit cell
    // with the collapse breaking loose on every side of their footing.
    game.cover = true;
    game.toast = null;
    stand(game, 10, 30.5, 0, -0.02, 11.02);
    game.player.walkPhase = Math.PI / 2; // frozen mid-stride
    // The camera stays close and low off the gorge's east side, level with the
    // bridge, so the stone breaking loose around the walker reads under their
    // feet rather than behind a deck — and so no rock spire stands between the
    // lens and the falling ground.
    game.fixedCamera = camera(game, [16, 10.3, 30], [10, 10.5, 30.5], 54);
    return;
  }

  if (name === 'crest') {
    game.state = 'play';
    // The tide has crested at the map's highest water and the walker crosses a
    // light bridge one step above it: the near miss the run is built around.
    set(game, 24, 19, 17, B.CRYSTAL, 4);
    set(game, 24, 19, 20, B.PRISM, 0);
    set(game, 24, 19, 29, B.PRISM, 0);
    // Turn the ruins crystal north so its own span does not double the held count.
    game.world.set(24, 10, 17, B.CRYSTAL, 5);
    // Under the walker's own feet the unlit ground goes: a three-by-three patch
    // around the last lit cell, plus one more ahead, burst into ember, slide out
    // from under the bridge and leave a scorch — in front, behind and to both
    // sides, the fall staggered so the collapse runs out from under the walker.
    // A mirror the walker set on the same span keeps MIRRORS off zero while it
    // goes.
    const crestFall = [[23, 26], [24, 26], [25, 26], [23, 27], [24, 27], [25, 27], [23, 28], [24, 28], [25, 28], [24, 25]];
    crestFall.forEach(([x, z], i) => {
      game.crumblePuffs.push({ x: x + 0.5, y: 18.7, z: z + 0.5, count: 40, seed: x * 3 + z * 7, born: 0 });
      game.scorchMarks.push({ x: x + 0.5, z: z + 0.5, y: 18.2, born: 0, seed: x * 7 + z * 3 });
      game.sinkingBlocks.push({ x, y: 18, z, age: 0.1 + i * 0.08 });
    });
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
    // Two shards carried out: 2 of 8, four hundred points on the score.
    game.shards[0].collected = true;
    game.shards[1].collected = true;
    game.stats.mined = 18;
    game.stats.placed = 22;
    game.stats.lost = 10;
    stand(game, 24.5, 28.5, 0, -0.05, 20.02);
    game.player.walkPhase = Math.PI / 2; // frozen mid-stride
    game.fixedCamera = camera(game, [17.5, 19.2, 30.5], [24.5, 19.9, 28.5], 54);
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
