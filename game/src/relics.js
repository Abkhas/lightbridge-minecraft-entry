// The six Sun Relics: where they stand, whether the light has reached one, and
// whether the dark tide has swallowed it.

import { PILLARS } from './world.js';

export const RELIC_NAMES = ['First Dawn', 'Copper Eye', 'Hollow Star', 'Amber Crown', 'Long Noon', 'Last Ember'];

export class Relics {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = PILLARS.map(() => 'dark'); // 'dark' | 'lit' | 'taken'
  }

  get positions() {
    return PILLARS.map((p, i) => ({ index: i, x: p.x + 0.5, y: p.top + 1.4, z: p.z + 0.5, height: p.top + 1, state: this.state[i] }));
  }

  get litCount() {
    return this.state.filter((s) => s === 'lit').length;
  }

  get takenCount() {
    return this.state.filter((s) => s === 'taken').length;
  }

  get allLit() {
    return this.state.every((s) => s === 'lit');
  }

  get allTaken() {
    return this.state.every((s) => s === 'taken');
  }

  /** Lights every dark relic the beams cross; returns the indices newly lit. */
  light(indices) {
    const newly = [];
    for (const i of indices) {
      if (this.state[i] === 'dark') {
        this.state[i] = 'lit';
        newly.push(i);
      }
    }
    return newly;
  }

  /** The dark drinks one lit relic: a later day starts by dimming them one by one. */
  dim(index) {
    if (index >= 0 && this.state[index] === 'lit') {
      this.state[index] = 'dark';
      return true;
    }
    return false;
  }

  get litIndices() {
    const lit = [];
    this.state.forEach((state, i) => { if (state === 'lit') lit.push(i); });
    return lit;
  }

  /** The lowest relic the tide has not claimed and the light has not reached. */
  lowestDark() {
    let best = -1;
    for (let i = 0; i < this.state.length; i++) {
      if (this.state[i] !== 'dark') continue;
      if (best === -1 || PILLARS[i].top + 1 < PILLARS[best].top + 1) best = i;
    }
    return best;
  }

  take(index) {
    if (index >= 0 && this.state[index] === 'dark') {
      this.state[index] = 'taken';
      return true;
    }
    return false;
  }
}
