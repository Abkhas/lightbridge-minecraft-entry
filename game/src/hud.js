// Everything drawn flat over the valley: the title card, the run's heads-up
// display (relics, tide clock, minimap, hotbar), and its win and loss screens.

import { W, D, H, CHASM_Z0, CHASM_Z1, PLATEAU_Z0, BLOCK_DEFS } from './world.js';
import { RELIC_NAMES } from './relics.js';
import { TIDE_INTERVAL } from './tide.js';
import { DUSK_PHASE } from './weather.js';

export const DESIGN_WIDTH = 1280;
export const DESIGN_HEIGHT = 720;

const GOLD = '#ffd477';
const GOLD_SOFT = '#ffe9b0';
const INK = '#231a2f';
const DARK = 'rgba(26, 17, 38, 0.66)';
const VIOLET = '#7a52a8';
const CYAN = '#9df3ea';

function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

/** One run report line shared by the win and loss cards. */
function runReport(game) {
  const stats = game.stats ?? {};
  return `mined ${stats.mined ?? 0} · placed ${stats.placed ?? 0} · mirrors ${game.counts.mirrorPlaced} · unlit lost ${stats.lost ?? 0} · tide steps ${stats.tideSteps ?? 0}`;
}

/** Where the three boon cards sit, shared by the drawing and the click handler. */
export function boonCardRects(width, height) {
  const cardW = 300;
  const cardH = 208;
  const gap = 28;
  const left = width / 2 - (cardW * 3 + gap * 2) / 2;
  const y = height / 2 - 52;
  return [0, 1, 2].map((i) => ({ x: left + i * (cardW + gap), y, w: cardW, h: cardH }));
}

/** Where the Shrine's two cards sit, shared by the drawing and the click handler. */
export function shrineCardRects(width, height) {
  const cardW = 300;
  const cardH = 208;
  const gap = 36;
  const left = width / 2 - (cardW * 2 + gap) / 2;
  const y = height / 2 - 52;
  return [0, 1].map((i) => ({ x: left + i * (cardW + gap), y, w: cardW, h: cardH }));
}

export const HOTBAR = [
  { id: 'crystal', name: 'Sun Crystal', key: '1' },
  { id: 'mirror', name: 'Mirror', key: '2' },
  { id: 'prism', name: 'Prism', key: '3' },
  { id: 'stone', name: 'Stone', key: '4' },
  { id: 'lantern', name: 'Lantern', key: '5' },
];

function panel(ctx, x, y, w, h, radius = 14, fill = DARK) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function label(ctx, text, x, y, size, color, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function wrapLabel(ctx, text, x, y, size, color, maxWidth, lineHeight = 20) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  ctx.font = `500 ${size}px "Segoe UI", system-ui, -apple-system, sans-serif`;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.forEach((entry, i) => label(ctx, entry, x, y + i * lineHeight, size, color, 'center', 500));
}

function relicDiamond(ctx, cx, cy, r, state) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  if (state === 'lit') {
    ctx.fillStyle = GOLD;
    ctx.shadowColor = GOLD;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = GOLD_SOFT;
  } else if (state === 'taken') {
    ctx.fillStyle = 'rgba(58, 33, 78, 0.9)';
    ctx.fill();
    ctx.strokeStyle = VIOLET;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.6, cy - r * 0.6);
    ctx.lineTo(cx + r * 0.6, cy + r * 0.6);
    ctx.moveTo(cx + r * 0.6, cy - r * 0.6);
    ctx.lineTo(cx - r * 0.6, cy + r * 0.6);
    ctx.strokeStyle = 'rgba(190, 150, 230, 0.75)';
    ctx.stroke();
    return;
  } else {
    ctx.fillStyle = 'rgba(42, 30, 58, 0.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 226, 168, 0.5)';
  }
  ctx.lineWidth = 2;
  ctx.stroke();
}

function itemIcon(ctx, id, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  if (id === 'crystal') {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = GOLD_SOFT;
    ctx.shadowColor = GOLD;
    ctx.shadowBlur = 12;
    ctx.fillRect(-size * 0.3, -size * 0.3, size * 0.6, size * 0.6);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-size * 0.3, -size * 0.3, size * 0.6, size * 0.6);
  } else if (id === 'mirror') {
    ctx.fillStyle = '#cfdde8';
    ctx.fillRect(-size * 0.08, -size * 0.4, size * 0.16, size * 0.8);
    ctx.strokeStyle = 'rgba(255, 244, 210, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.36);
    ctx.lineTo(0, size * 0.36);
    ctx.stroke();
  } else if (id === 'prism') {
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.42);
    ctx.lineTo(size * 0.42, size * 0.3);
    ctx.lineTo(-size * 0.42, size * 0.3);
    ctx.closePath();
    ctx.fillStyle = 'rgba(214, 244, 255, 0.92)';
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (id === 'stone') {
    ctx.fillStyle = '#9a8b7c';
    ctx.fillRect(-size * 0.34, -size * 0.34, size * 0.68, size * 0.68);
    ctx.strokeStyle = '#6f6055';
    ctx.lineWidth = 2;
    ctx.strokeRect(-size * 0.34, -size * 0.34, size * 0.68, size * 0.68);
  } else if (id === 'lantern') {
    ctx.fillStyle = '#ffb057';
    ctx.shadowColor = '#ffb057';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#4a2c1c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.4);
    ctx.lineTo(0, -size * 0.26);
    ctx.moveTo(0, size * 0.26);
    ctx.lineTo(0, size * 0.4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMinimap(ctx, game, x, y, size) {
  panel(ctx, x - 8, y - 8, size + 16, size + 16, 12, 'rgba(24, 16, 34, 0.72)');
  const scale = size / W;
  for (let gz = 0; gz < D; gz++) {
    for (let gx = 0; gx < W; gx++) {
      let top = -1;
      for (let gy = H - 1; gy >= 0; gy--) {
        if (game.world.solid(gx, gy, gz)) { top = gy; break; }
      }
      if (top < 0) {
        ctx.fillStyle = '#170f22';
      } else {
        const def = BLOCK_DEFS[game.world.get(gx, top, gz)];
        const shade = 0.55 + Math.min(0.45, top / 16);
        const c = def ? def.color : [0.5, 0.5, 0.5];
        ctx.fillStyle = `rgb(${Math.round(c[0] * shade * 255)}, ${Math.round(c[1] * shade * 255)}, ${Math.round(c[2] * shade * 255)})`;
      }
      ctx.fillRect(x + gx * scale, y + gz * scale, scale + 0.6, scale + 0.6);
    }
  }

  // The tide across the gorge.
  const tide = game.tide.level / 16;
  ctx.fillStyle = `rgba(96, 52, 140, ${0.45 + tide * 0.4})`;
  ctx.fillRect(x + 3 * scale, y + CHASM_Z0 * scale, size - 6 * scale, (CHASM_Z1 - CHASM_Z0 + 1) * scale);

  // Light bridges.
  ctx.fillStyle = CYAN;
  for (const key of game.bridges) {
    const bx = key % W;
    const bz = Math.floor(key / W) % D;
    ctx.fillRect(x + bx * scale, y + bz * scale, scale + 0.8, scale + 0.8);
  }

  // Mirrors and prisms, then the relics, then the walker.
  for (const p of game.placements) {
    ctx.fillStyle = p.id === 'mirror' ? '#dfeaf2' : '#a8ecff';
    ctx.fillRect(x + p.x * scale - 0.5, y + p.z * scale - 0.5, scale + 1, scale + 1);
  }
  for (const relic of game.relics.positions) {
    ctx.beginPath();
    ctx.arc(x + relic.x * scale, y + relic.z * scale, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = relic.state === 'lit' ? GOLD : relic.state === 'taken' ? '#4a2f66' : '#e3d6ff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 12, 30, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  const px = x + game.player.x * scale;
  const pz = y + game.player.z * scale;
  ctx.save();
  ctx.translate(px, pz);
  ctx.rotate(-game.player.yaw);
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4.5, 5);
  ctx.lineTo(-4.5, 5);
  ctx.closePath();
  ctx.fillStyle = '#fff6e2';
  ctx.fill();
  ctx.strokeStyle = '#3a2a4a';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  // The map names the biome the walker is standing in; the shelf has its own.
  const zone = game.player.z >= PLATEAU_Z0 ? 'THE EMBER SHELF' : 'THE VALLEY';
  label(ctx, zone, x + size / 2, y + size + 4, 11, 'rgba(255, 233, 190, 0.75)', 'center', 700);
}

function drawHotbar(ctx, game, cx, y) {
  const slot = 62;
  const gap = 12;
  const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
  const left = cx - total / 2;
  HOTBAR.forEach((item, i) => {
    const x = left + i * (slot + gap);
    const selected = game.selected === i;
    panel(ctx, x, y - (selected ? 6 : 0), slot, slot, 10,
      selected ? 'rgba(84, 56, 30, 0.92)' : 'rgba(26, 17, 38, 0.72)');
    ctx.strokeStyle = selected ? GOLD : 'rgba(255, 226, 168, 0.22)';
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.strokeRect(x + 0.5, y - (selected ? 6 : 0) + 0.5, slot - 1, slot - 1);
    itemIcon(ctx, item.id, x + slot / 2, y + slot / 2 - (selected ? 6 : 0), slot);
    label(ctx, item.key, x + 7, y + 17 - (selected ? 6 : 0), 12, 'rgba(255, 240, 205, 0.8)', 'left', 700);
    const count = game.counts[item.id];
    if (count !== Infinity) {
      label(ctx, String(count), x + slot - 7, y + slot - 8 - (selected ? 6 : 0), 15,
        count > 0 ? GOLD_SOFT : 'rgba(255, 150, 150, 0.8)', 'right', 700);
    } else {
      label(ctx, '∞', x + slot - 7, y + slot - 8 - (selected ? 6 : 0), 15, GOLD_SOFT, 'right', 700);
    }
  });
}

/** One big line across the top of the cover frame, fitting whatever width it gets. */
function drawCoverCaption(ctx, game) {
  const { width } = game.viewport;
  const fade = ctx.createLinearGradient(0, 0, 0, 108);
  fade.addColorStop(0, 'rgba(18, 11, 28, 0.88)');
  fade.addColorStop(0.72, 'rgba(18, 11, 28, 0.5)');
  fade.addColorStop(1, 'rgba(18, 11, 28, 0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, 108);

  const line = 'Route the sun, walk the light bridge, six relics before the dark tide';
  let size = 36;
  ctx.font = `800 ${size}px Georgia, "Times New Roman", serif`;
  while (size > 20 && ctx.measureText(line).width > width - 96) {
    size -= 1;
    ctx.font = `800 ${size}px Georgia, "Times New Roman", serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(26, 15, 20, 0.5)';
  ctx.fillText(line, width / 2 + 2, 66);
  ctx.fillStyle = '#fff3cd';
  ctx.fillText(line, width / 2, 64);
  ctx.fillStyle = 'rgba(255, 212, 119, 0.75)';
  ctx.fillRect(width / 2 - 90, 78, 180, 2);
}

export function drawHUD(ctx, game) {
  const { width } = game.viewport;
  // The cover frame trades a little HUD for a single line that says the game in
  // one breath: its top row shifts down under the caption band.
  const cover = game.cover === true;
  const top = cover ? 84 : 0;
  // Relics, top left.
  panel(ctx, 24, 20 + top, 320, 84, 14);
  label(ctx, 'SUN RELICS', 42, 46 + top, 13, 'rgba(255, 233, 190, 0.8)', 'left', 700);
  label(ctx, `${game.relics.litCount}/6 LIT`, 42, 78 + top, 26, GOLD, 'left', 700);
  for (let i = 0; i < 6; i++) {
    relicDiamond(ctx, 190 + i * 24, 64 + top, 10, game.relics.state[i]);
  }

  // The day, the clock and the score: the run is a sequence of days now.
  panel(ctx, 24, 112 + top, 320, 68, 12);
  label(ctx, `DAY ${game.day}/${game.days}`, 42, 138 + top, 18, GOLD, 'left', 700);
  label(ctx, formatTime(game.stats.elapsed), 150, 138 + top, 15, 'rgba(255, 238, 205, 0.85)', 'left', 600);
  label(ctx, `SCORE ${game.score.toLocaleString()}`, 326, 138 + top, 14, GOLD_SOFT, 'right', 700);
  label(ctx, `SUN SHARDS ${game.shardCount}/8`, 42, 164 + top, 13, CYAN, 'left', 600);
  for (let i = 0; i < 8; i++) {
    const shard = game.shards[i];
    ctx.beginPath();
    ctx.arc(238 + i * 11, 160 + top, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = shard && shard.collected ? GOLD : 'rgba(157, 243, 234, 0.24)';
    ctx.fill();
  }

  // The tide, top centre; when the light holds a bridge, the panel grows two
  // lines: the count of held bridge cells and the one-line cause.
  const tideWidth = 300;
  const tideX = width / 2 - tideWidth / 2;
  const lightHeld = game.bridges.size;
  panel(ctx, tideX - 16, 20 + top, tideWidth + 32, lightHeld > 0 ? 122 : 86, 14);
  const interval = game.tide.interval ?? TIDE_INTERVAL;
  const fraction = Math.min(1, game.tide.countdown / interval);
  label(ctx, 'DARK TIDE', tideX, 43 + top, 12, 'rgba(202, 170, 236, 0.9)', 'left', 700);
  label(ctx, `${game.tide.countdown.toFixed(1)}s`, tideX + tideWidth, 43 + top, 15, '#dcc0ff', 'right', 700);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(tideX, 52 + top, tideWidth, 12);
  const barColor = fraction < 0.3 ? '#c07bff' : '#8fd2d8';
  ctx.fillStyle = barColor;
  ctx.fillRect(tideX, 52 + top, tideWidth * fraction, 12);
  ctx.strokeStyle = 'rgba(220, 200, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(tideX + 0.5, 52.5 + top, tideWidth - 1, 11);
  label(ctx, `WATER AT ${game.tide.level} · ${game.relics.takenCount} TAKEN · EVERY ${interval.toFixed(0)}s`, tideX, 78 + top, 11,
    'rgba(210, 186, 240, 0.75)', 'left', 600);
  // The sky names its weather and its phase so both are part of the run.
  label(ctx, `${game.weather.name} · ${game.dusk ? DUSK_PHASE.name : 'High Sun'}`, tideX, 96 + top, 11,
    game.dusk ? '#ffb27a' : 'rgba(210, 186, 240, 0.75)', 'left', 600);
  if (lightHeld > 0) {
    label(ctx, `LIGHT HELD ${lightHeld}`, tideX, 114 + top, 16, GOLD, 'left', 800);
    label(ctx, 'the bridge holds where the light reaches', tideX, 130 + top, 11, 'rgba(240, 200, 170, 0.8)', 'left', 500);
  }

  // Minimap, top right; the cover leaves it out to give the scene air.
  if (!cover) {
    drawMinimap(ctx, game, width - 24 - 176, 26, 176);

    // Placed counts under the minimap.
    panel(ctx, width - 24 - 176 - 8, 226, 192, 40, 10);
    label(ctx, `MIRRORS ${game.counts.mirrorPlaced}`, width - 24 - 168, 251, 13, '#dfeaf2', 'left', 700);
    label(ctx, `PRISMS ${game.counts.prismPlaced}`, width - 24 - 8, 251, 13, CYAN, 'right', 700);
  } else {
    // The cover keeps only the placed mirror/prism tally, in the freed corner.
    panel(ctx, width - 24 - 192, 20 + top, 192, 40, 10);
    label(ctx, `MIRRORS ${game.counts.mirrorPlaced}`, width - 24 - 184, 45 + top, 13, '#dfeaf2', 'left', 700);
    label(ctx, `PRISMS ${game.counts.prismPlaced}`, width - 24 - 8, 45 + top, 13, CYAN, 'right', 700);
  }

  // Objective and hotbar sit under the win banner, so the card owns that band.
  if (cover) {
    drawHotbar(ctx, game, width / 2, game.viewport.height - 86);
  } else if (game.state !== 'win') {
    panel(ctx, 24, game.viewport.height - 132, 392, 108, 14);
    label(ctx, game.objective.title, 42, game.viewport.height - 104, 13, GOLD, 'left', 700);
    game.objective.lines.forEach((line, i) => {
      label(ctx, line, 42, game.viewport.height - 82 + i * 20, 14, 'rgba(255, 238, 208, 0.85)', 'left', 500);
    });

    drawHotbar(ctx, game, width / 2, game.viewport.height - 86);
  }

  // Reticle.
  const rx = width / 2;
  const ry = game.viewport.height / 2;
  ctx.strokeStyle = 'rgba(255, 246, 220, 0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rx - 7, ry - 7, 14, 14);
  ctx.fillStyle = 'rgba(255, 246, 220, 0.95)';
  ctx.fillRect(rx - 1, ry - 1, 2, 2);

  // Facing hint while a mirror or crystal is aimed at.
  if (game.aimHint) {
    label(ctx, game.aimHint.text, rx, ry + 34, 13, 'rgba(255, 238, 205, 0.9)', 'center', 600);
  }

  // Toast.
  if (game.toast && game.toast.time > 0) {
    const alpha = Math.min(1, game.toast.time);
    ctx.globalAlpha = alpha;
    ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(game.toast.text).width + 52;
    panel(ctx, width / 2 - w / 2, 150, w, 46, 12, 'rgba(32, 20, 44, 0.82)');
    label(ctx, game.toast.text, width / 2, 180, 20, GOLD_SOFT, 'center', 700);
    ctx.globalAlpha = 1;
  }

  // The staged crest carries the rule itself, where the crumble is in frame.
  if (game.ruleBanner) {
    panel(ctx, width / 2 - 268, 128, 536, 44, 12, 'rgba(32, 20, 44, 0.82)');
    label(ctx, 'the tide takes what the light leaves', width / 2, 156, 17, GOLD_SOFT, 'center', 700);
  }

  if (game.paused) {
    ctx.fillStyle = 'rgba(16, 10, 24, 0.55)';
    ctx.fillRect(0, 0, width, game.viewport.height);
    label(ctx, 'PAUSED', width / 2, game.viewport.height / 2 - 6, 40, GOLD, 'center', 800);
    label(ctx, 'click the valley to take the mouse back', width / 2, game.viewport.height / 2 + 30, 15,
      'rgba(255, 240, 210, 0.8)', 'center', 500);
  }

  if (cover) drawCoverCaption(ctx, game);
}

export function drawTitle(ctx, game, time) {
  const { width, height } = game.viewport;
  const glow = 0.86 + 0.14 * Math.sin(time * 1.6);

  // Sun medallion behind the wordmark.
  ctx.save();
  ctx.globalAlpha = 0.55 * glow;
  const gradient = ctx.createRadialGradient(width * 0.5, 196, 10, width * 0.5, 196, 230);
  gradient.addColorStop(0, 'rgba(255, 240, 190, 0.95)');
  gradient.addColorStop(0.45, 'rgba(255, 190, 90, 0.35)');
  gradient.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(width * 0.5 - 240, 0, 480, 430);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.font = '800 104px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(46, 26, 18, 0.45)';
  ctx.fillText('LIGHTBRIDGE', width / 2 + 4, 232);
  ctx.fillStyle = '#fff4cf';
  ctx.fillText('LIGHTBRIDGE', width / 2, 228);

  label(ctx, 'a voxel valley of sun, mirrors and a rising dark', width / 2, 272, 21,
    'rgba(255, 233, 190, 0.92)', 'center', 500);
  label(ctx, 'LIGHT HOLDS what the sun leaves, the tide takes', width / 2, 298, 15, '#ffb27a', 'center', 700);

  // Three short lines: enough to start playing, little enough to see the valley.
  panel(ctx, width / 2 - 300, 318, 600, 150, 16, 'rgba(28, 18, 40, 0.58)');
  const lines = [
    ['MINE', 'crystals, bend mirrors, link prisms into a light bridge'],
    ['CROSS', 'that bridge to the six relics — one waits on the far shelf'],
    ['BEAT', 'the dark tide, then wake all six again on a faster day'],
  ];
  lines.forEach(([verb, rest], i) => {
    label(ctx, verb, width / 2 - 268, 356 + i * 36, 15, GOLD, 'left', 700);
    label(ctx, rest, width / 2 - 178, 356 + i * 36, 15, 'rgba(255, 240, 212, 0.88)', 'left', 500);
  });

  const pulse = 0.8 + 0.2 * Math.sin(time * 3);
  ctx.globalAlpha = pulse;
  label(ctx, 'CLICK TO BEGIN', width / 2, height - 140, 30, '#fff6dc', 'center', 800);
  ctx.globalAlpha = 1;
  if (game.best > 0) {
    label(ctx, `BEST RUN ${game.best.toLocaleString()}`, width / 2, height - 106, 15, GOLD, 'center', 700);
  }
  label(ctx, 'WASD move · Space jump · Left click mine · Right click build · 1-5 hotbar · R turn · Shift sprint',
    width / 2, height - 76, 13, 'rgba(255, 240, 214, 0.75)', 'center', 500);
}

/** Between days: the day is won, the next one is offered. */
export function drawDayBreak(ctx, game, time) {
  const { width, height } = game.viewport;
  ctx.fillStyle = 'rgba(255, 196, 92, 0.14)';
  ctx.fillRect(0, 0, width, height);
  const cardW = 620;
  panel(ctx, width / 2 - cardW / 2, height / 2 - 128, cardW, 256, 20, 'rgba(34, 22, 16, 0.86)');
  label(ctx, `DAY ${game.day} COMPLETE`, width / 2, height / 2 - 64, 42, '#fff2c8', 'center', 800);
  label(ctx, `You woke all six relics in ${formatTime(game.stats.elapsed)}.`, width / 2, height / 2 - 22, 17,
    'rgba(255, 240, 205, 0.9)', 'center', 500);
  label(ctx, 'Tomorrow the dark dims them again, and the tide comes quicker.',
    width / 2, height / 2 + 8, 15, 'rgba(255, 240, 205, 0.8)', 'center', 500);
  for (let i = 0; i < 6; i++) relicDiamond(ctx, width / 2 - 75 + i * 30, height / 2 + 44, 10, 'lit');
  ctx.globalAlpha = 0.8 + 0.2 * Math.sin(time * 3);
  label(ctx, game.day === 1 ? 'PRESS ENTER TO CHOOSE A BOON' : 'PRESS ENTER TO MEET THE NEXT DAY',
    width / 2, height / 2 + 92, 20, '#ffe9b0', 'center', 700);
  ctx.globalAlpha = 1;
}

/** Before day 2: three boons, one taken. */
export function drawBoons(ctx, game) {
  const { width, height } = game.viewport;
  ctx.fillStyle = 'rgba(24, 14, 38, 0.66)';
  ctx.fillRect(0, 0, width, height);
  label(ctx, 'CHOOSE A BOON BEFORE THE SECOND DAY', width / 2, height / 2 - 120, 32, '#fff2c8', 'center', 800);
  label(ctx, 'The light offers one gift; the dark keeps the rest.', width / 2, height / 2 - 86, 15,
    'rgba(255, 240, 205, 0.82)', 'center', 500);
  const cards = boonCardRects(width, height);
  const choices = game.boonChoices ?? [];
  choices.forEach((boon, i) => {
    const rect = cards[i];
    panel(ctx, rect.x, rect.y, rect.w, rect.h, 16, 'rgba(38, 24, 48, 0.88)');
    ctx.strokeStyle = 'rgba(255, 226, 168, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
    label(ctx, boon.name, rect.x + rect.w / 2, rect.y + 62, 26, GOLD, 'center', 800);
    wrapLabel(ctx, boon.note, rect.x + rect.w / 2, rect.y + 110, 14, 'rgba(255, 240, 212, 0.85)', rect.w - 44, 21);
    label(ctx, `KEY ${i + 1}`, rect.x + rect.w / 2, rect.y + rect.h - 22, 13, 'rgba(255, 233, 190, 0.7)', 'center', 700);
  });
  label(ctx, 'click a card · or press 1-3', width / 2, height / 2 + 200, 14, 'rgba(255, 240, 210, 0.7)', 'center', 500);
}

/** The third relic wakes a Shrine: two gifts, one taken for the rest of the run. */
export function drawShrine(ctx, game, time) {
  const { width, height } = game.viewport;
  ctx.fillStyle = 'rgba(22, 13, 34, 0.58)';
  ctx.fillRect(0, 0, width, height);
  const glow = 0.72 + 0.28 * Math.sin(time * 1.4);
  const halo = ctx.createRadialGradient(width / 2, height / 2 - 10, 20, width / 2, height / 2 - 10, 420);
  halo.addColorStop(0, `rgba(255, 205, 120, ${0.2 * glow})`);
  halo.addColorStop(1, 'rgba(255, 170, 80, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);
  label(ctx, 'THE SHRINE OFFERS TWO', width / 2, height / 2 - 120, 32, '#fff2c8', 'center', 800);
  label(ctx, 'A gift taken here holds for the rest of the run.', width / 2, height / 2 - 86, 15,
    'rgba(255, 240, 205, 0.82)', 'center', 500);
  const cards = shrineCardRects(width, height);
  const choices = game.shrineChoices ?? [];
  choices.forEach((boon, i) => {
    const rect = cards[i];
    panel(ctx, rect.x, rect.y, rect.w, rect.h, 16, 'rgba(40, 25, 42, 0.9)');
    ctx.strokeStyle = 'rgba(255, 210, 130, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
    label(ctx, boon.name, rect.x + rect.w / 2, rect.y + 62, 26, GOLD, 'center', 800);
    wrapLabel(ctx, boon.note, rect.x + rect.w / 2, rect.y + 110, 14, 'rgba(255, 240, 212, 0.85)', rect.w - 44, 21);
    label(ctx, `KEY ${i + 1}`, rect.x + rect.w / 2, rect.y + rect.h - 22, 13, 'rgba(255, 233, 190, 0.7)', 'center', 700);
  });
  label(ctx, 'click a card · or press 1-2', width / 2, height / 2 + 200, 14, 'rgba(255, 240, 210, 0.7)', 'center', 500);
}

export function drawWin(ctx, game) {
  const { width, height } = game.viewport;
  ctx.fillStyle = 'rgba(255, 196, 92, 0.18)';
  ctx.fillRect(0, 0, width, height);

  // The card is a low banner, not a centred box: the plateau's lit relic, ember
  // grove and beacon tower stay in view above it while the run's numbers sit
  // only where the hotbar and task panel used to be.
  const bannerY = height - 298;
  const bannerH = game.shardCount === 8 ? 306 : 286;
  panel(ctx, 40, bannerY, width - 80, bannerH, 20, 'rgba(34, 22, 16, 0.84)');
  label(ctx, 'EVERY RELIC BURNS', width / 2, bannerY + 52, 46, '#fff2c8', 'center', 800);
  label(ctx, `Three days, six relics a day, as ${game.weather.name} crosses ${game.dusk ? DUSK_PHASE.name : 'the high sun'}.`,
    width / 2, bannerY + 84, 16, 'rgba(255, 240, 205, 0.9)', 'center', 500);
  for (let i = 0; i < 6; i++) relicDiamond(ctx, width / 2 - 75 + i * 30, bannerY + 110, 10, 'lit');
  label(ctx, `lit all six in ${formatTime(game.stats.elapsed)} · tide rose ${game.stats.tideSteps} steps`,
    width / 2, bannerY + 146, 16, GOLD, 'center', 600);
  label(ctx, `SUN SHARDS ${game.shardCount}/8 · bonus +${(game.shardCount * 200).toLocaleString()} · SCORE ${game.score.toLocaleString()}`,
    width / 2, bannerY + 172, 15, CYAN, 'center', 600);
  // The run report: what was mined, built, lost to the tide and how long the water ran.
  label(ctx, runReport(game), width / 2, bannerY + 226, 14, 'rgba(255, 238, 205, 0.85)', 'center', 500);
  // The run's grade sits under its numbers; the shardkeeper line keeps its own place.
  const grade = game.grade ?? { label: 'STEADY', note: '' };
  // The win card's one line about the rule: the floor the light left is gone,
  // and the tide's take is what the run is graded against.
  label(ctx, `GRADE ${grade.label} — unlit lost ${game.stats.lost ?? 0} · ${grade.note}`,
    width / 2, bannerY + 200, 16, GOLD_SOFT, 'center', 700);
  if (game.shardCount === 8) {
    label(ctx, 'SHARDKEEPER — every sun shard found, none left in the dark',
      width / 2, bannerY + 248, 15, GOLD_SOFT, 'center', 700);
  }
  label(ctx, 'PRESS R TO WALK IT AGAIN', width / 2, game.shardCount === 8 ? bannerY + 274 : bannerY + 260, 22, '#fff6dc', 'center', 700);
}

export function drawLose(ctx, game) {
  const { width, height } = game.viewport;
  ctx.fillStyle = 'rgba(30, 12, 48, 0.44)';
  ctx.fillRect(0, 0, width, height);
  panel(ctx, width / 2 - 350, height / 2 - 176, 700, 352, 20, 'rgba(20, 12, 30, 0.82)');
  label(ctx, 'THE TIDE TOOK THE LAST LIGHT', width / 2, height / 2 - 112, 34, '#e2c9ff', 'center', 800);
  label(ctx, `DAY ${game.day} OF ${game.days} · ${game.relics.litCount} OF 6 RELICS LIT`,
    width / 2, height / 2 - 70, 17, GOLD, 'center', 700);
  label(ctx, `time ${formatTime(game.stats.elapsed)} · blocks mined ${game.stats.mined} · tide steps ${game.stats.tideSteps}`,
    width / 2, height / 2 - 30, 16, 'rgba(236, 220, 255, 0.9)', 'center', 500);
  label(ctx, runReport(game), width / 2, height / 2 - 8, 14, 'rgba(222, 204, 244, 0.85)', 'center', 500);
  ctx.fillStyle = 'rgba(122, 82, 168, 0.35)';
  ctx.fillRect(width / 2 - 270, height / 2 + 4, 540, 2);
  label(ctx, `SCORE ${game.score.toLocaleString()}`, width / 2, height / 2 + 50, 30, '#fff2c8', 'center', 800);
  label(ctx, `BEST RUN ${game.best.toLocaleString()}`, width / 2, height / 2 + 80, 16, '#bfa0e0', 'center', 600);
  // One cause line: name the relic the water reached, so the loss reads as a mistake.
  label(ctx, game.cause ?? 'CAUSE — the tide rose faster than a beam could be aimed.',
    width / 2, height / 2 + 112, 13, '#e8d3b4', 'center', 500);
  label(ctx, 'PRESS R TO TRY THE LIGHT AGAIN', width / 2, height / 2 + 146, 21, '#ffe9b0', 'center', 700);
}

export function drawRelicNames() {
  return RELIC_NAMES;
}
