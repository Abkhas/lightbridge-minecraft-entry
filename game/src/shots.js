// Screenshot scenes: ?shot=start|play|crest|win stages the game in a chosen
// moment so the four screenshots show the title, the twist at work with the
// dusk shelf in frame, the tide at its crest on the last relic, and the win
// screen over a shelf whose relic, grove and tower all read. Nothing here runs
// during normal play.

import { B, PLATEAU_TOP } from './world.js';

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
    // A crystal east of the dais throws its beam west across the sixth relic, so
    // the plateau's own relic burns in the same frame as the valley bridge
    // without standing between a northern camera and the beacon.
    set(game, 37, PLATEAU_TOP + 1, 41, B.CRYSTAL, 1);
    game.recompute();
    game.tide.level = 6.4;
    game.tide.timer = 7.2;
    game.tide.steps = 2;
    game.counts.mirror = 9;
    game.counts.prism = 8;
    game.counts.crystal = 4;
    stand(game, 24.6, 16.6, Math.PI, -0.2);
    // High over the north rim, far enough south to hold the chasm's bridge, the
    // shelf's relic, the ember grove and the light tower in one frame.
    game.fixedCamera = camera(game, [26, 23, 8], [28, 12, 38], 68);
    game.toast = { text: 'a light bridge holds · the shelf relic burns', time: 3.4 };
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
    game.stats.elapsed = 118;
    game.stats.tideSteps = 12;
    stand(game, 24.5, 24.5, Math.PI, -0.05, 20.02);
    game.fixedCamera = camera(game, [33, 20.4, 18.5], [24, 19.3, 25.5], 62);
    game.toast = { text: 'the tide crests and the light holds', time: 3.4 };
    return;
  }

  if (name === 'win') {
    game.state = 'win';
    // All six burn and the dusk phase has settled: the win card sits low so the
    // shelf's lit relic, ember grove and beacon tower all stay in the frame above it.
    game.relics.state = ['lit', 'lit', 'lit', 'lit', 'lit', 'lit'];
    game.tide.level = 9;
    game.tide.timer = 8;
    game.tide.steps = 9;
    game.stats.elapsed = 132;
    game.stats.tideSteps = 9;
    stand(game, 30, 38, Math.PI, -0.1);
    game.fixedCamera = camera(game, [20, 26, 28], [30, 16, 43], 64);
    game.toast = null;
    return;
  }

  // 'start': the title card over the valley, seen from above the north rim.
  game.state = 'title';
  game.fixedCamera = { eye: [24, 19.5, 3], target: [24, 5, 27], fov: 62 };
}

export const SHOT_NAMES = ['start', 'play', 'crest', 'win'];
