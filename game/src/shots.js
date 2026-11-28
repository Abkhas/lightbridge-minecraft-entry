// Screenshot scenes: ?shot=start|play|tide|end stages the game in a chosen
// moment so the four screenshots show the title, the twist at work, the tide
// closing in, and the win. Nothing here runs during normal play.

import { B } from './world.js';
import { RELIC_NAMES } from './relics.js';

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
    // Three rim crystals already aimed down the gorge light three relics; the
    // ruins' crystal-and-prism pair throws the walkable bridge in the middle.
    crystalAt(game, 9);
    crystalAt(game, 15, 16);
    crystalAt(game, 33, 16);
    set(game, 18, 10, 16, B.CRYSTAL, 4);
    set(game, 18, 10, 17, B.PRISM, 0);
    set(game, 18, 10, 32, B.PRISM, 0);
    game.recompute();
    game.tide.level = 6.4;
    game.tide.timer = 7.2;
    game.tide.steps = 2;
    game.counts.mirror = 9;
    game.counts.prism = 8;
    game.counts.crystal = 4;
    stand(game, 24.6, 16.6, Math.PI, -0.2);
    game.fixedCamera = camera(game, [23.5, 15.5, 9], [25, 8, 26]);
    game.toast = { text: `${game.relics.litCount} relics drink · the tide is at six`, time: 3.4 };
    return;
  }

  if (name === 'tide') {
    game.state = 'play';
    // Five relics are gone, the water is nearly over the last one, and the walker
    // stands on the north rim where the ruins' light bridge still spans the flood.
    for (let i = 0; i < 5; i++) game.relics.state[i] = 'taken';
    game.relics.state[5] = 'dark';
    game.tide.level = 11;
    game.tide.timer = 2.4;
    game.tide.steps = 8;
    game.stats.elapsed = 96;
    game.stats.tideSteps = 8;
    game.recompute();
    game.relics.state[5] = 'dark';
    stand(game, 30.5, 16.5, -2.24, -0.1);
    game.toast = { text: `${RELIC_NAMES[5]} is the last light standing`, time: 3.4 };
    return;
  }

  if (name === 'end') {
    game.state = 'win';
    crystalAt(game, 9);
    crystalAt(game, 15, 16);
    crystalAt(game, 33, 16);
    crystalAt(game, 39, 16);
    for (let i = 0; i < 6; i++) game.relics.state[i] = 'lit';
    game.recompute();
    for (let i = 0; i < 6; i++) game.relics.state[i] = 'lit';
    game.tide.level = 4;
    game.tide.timer = 15;
    game.stats.elapsed = 78.4;
    game.stats.tideSteps = 5;
    stand(game, 24.6, 16.6, Math.PI, -0.2);
    game.fixedCamera = camera(game, [23.5, 16, 7], [25, 8, 26]);
    game.toast = null;
    return;
  }

  // 'start': the title card over the valley, seen from above the north rim.
  game.state = 'title';
  game.fixedCamera = { eye: [24, 19.5, 3], target: [24, 5, 27], fov: 62 };
}

export const SHOT_NAMES = ['start', 'play', 'tide', 'end'];
