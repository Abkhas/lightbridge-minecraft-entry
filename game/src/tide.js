// The dark tide: it climbs the chasm one step every fifteen seconds, and the
// lowest relic still dark is the one the water swallows. Lighting a relic
// pushes the water back a step, which is the only breath you get. A later day
// starts with a quicker clock: 15 seconds, then 12, then 10.

import { PILLARS } from './world.js';

export const TIDE_INTERVAL = 15;
export const TIDE_START = 6;
export const DAY_TIDE_INTERVALS = [15, 12, 10];

export class Tide {
  constructor() {
    this.reset();
  }

  reset(interval = TIDE_INTERVAL) {
    this.interval = interval;
    this.level = TIDE_START;
    this.timer = interval;
    this.steps = 0;
    this.lastEvent = null;
  }

  /** The clock can quicken (a later day, the Cinder Wind); it never rewinds the water. */
  setInterval(seconds) {
    if (Math.abs(seconds - this.interval) < 0.01) return;
    this.interval = seconds;
    this.timer = Math.min(this.timer, seconds);
  }

  get countdown() {
    return Math.max(0, this.timer);
  }

  /** Advance the clock; returns { stepped, taken } for the frames that matter. */
  update(dt, relics) {
    const result = { stepped: false, taken: -1 };
    this.timer -= dt;
    if (this.timer > 0) return result;
    this.timer += this.interval;
    this.level = Math.min(18, this.level + 1);
    this.steps += 1;
    result.stepped = true;
    const lowest = relics.lowestDark();
    if (lowest >= 0 && this.level >= PILLARS[lowest].top + 1) {
      relics.take(lowest);
      result.taken = lowest;
    }
    return result;
  }

  /** Light burns the tide back: one step down and a fresh countdown. */
  pushBack() {
    if (this.level > TIDE_START) this.level -= 1;
    this.timer = this.interval;
  }
}
