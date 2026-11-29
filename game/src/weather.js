// The sky over the valley: named weather that drifts across the run, and the
// named dusk phase the valley settles into once the sun has slid below the rim.
// The renderer reads weather for its motes and the HUD names both; neither
// touches the tide, the relics or the beam loop.

export const WEATHER_SECONDS = 42;

// Each weather carries how many motes cross the air, which way they drift, and
// the colour they catch. Names are this valley's own.
export const WEATHERS = [
  {
    id: 'hush',
    name: 'Still Hush',
    note: 'the air holds its breath',
    density: 0,
    fall: 0,
    driftX: 0,
    driftZ: 0,
    size: 0.09,
    brightness: 0.6,
    color: [1.0, 0.9, 0.62],
  },
  {
    id: 'ash',
    name: 'Ash Drift',
    note: 'warm ash wanders down the valley',
    density: 150,
    fall: 0.55,
    driftX: 0.18,
    driftZ: 0.35,
    size: 0.09,
    brightness: 0.95,
    color: [0.98, 0.76, 0.52],
  },
  {
    id: 'haze',
    name: 'Glass Haze',
    note: 'the sun goes white behind the haze',
    density: 110,
    fall: 0.08,
    driftX: 0.05,
    driftZ: -0.04,
    size: 0.15,
    brightness: 0.8,
    color: [1.0, 0.95, 0.78],
  },
  {
    id: 'cinder',
    name: 'Cinder Wind',
    note: 'embers rake across the meadow',
    density: 240,
    fall: -0.35,
    driftX: 1.5,
    driftZ: 0.7,
    size: 0.075,
    brightness: 1.05,
    color: [1.0, 0.58, 0.3],
    // Embers fall as visible rain, and the wind hurries the tide along with it.
    emberRain: true,
  },
];

export const DUSK_AT = 55;
export const DUSK_PHASE = {
  id: 'wane',
  name: 'The Ember Wane',
  note: 'the sun has slipped below the rim',
};

export function weatherAt(elapsed) {
  const index = Math.floor(Math.max(0, elapsed) / WEATHER_SECONDS) % WEATHERS.length;
  return WEATHERS[index];
}

export function duskPhaseAt(elapsed) {
  return elapsed >= DUSK_AT;
}
