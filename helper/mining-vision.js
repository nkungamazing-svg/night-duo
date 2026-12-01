/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
const nightCampMiningVision = (() => {
  'use strict';

  function playerBar({ data, width, height }, previous) {
    const health = i => data[i + 1] >= 178 && data[i + 1] - data[i] >= 54 &&
      data[i + 1] - data[i + 2] >= 52;
    const mana = i => data[i + 2] >= 164 && data[i + 2] - data[i] >= 46 &&
      data[i + 2] - data[i + 1] >= 23;
    const dark = i => Math.max(data[i], data[i + 1], data[i + 2]) < 112;
    const candidates = [];
    for (let y = 66; y < height - 58; y += 2) {
      let left = 0;
      for (let x = 0; x <= width; x++) {
        const i = (y * width + x) * 4;
        if (x < width && health(i)) continue;
        const length = x - left;
        if (length >= 31 && length <= 105) {
          const center = left + Math.round(length / 2);
          const bar = (y * width + center) * 4;
          for (let offset = 6; offset <= 19; offset++) {
            if (mana(bar + offset * width * 4) &&
                (dark(bar + (offset - 4) * width * 4) || dark(bar + (offset - 3) * width * 4)) &&
                mana(bar + offset * width * 4 - 28)) {
              if (candidates.every(candidate => Math.hypot(candidate.x - center, candidate.y - (y - 17)) > 12)) {
                candidates.push({ x: center, y: y - 17 });
              }
              break;
            }
          }
        }
        left = x + 1;
      }
    }
    if (!candidates.length) {
      for (let y = 80; y < height - 58; y += 2) {
        let left = 0;
        for (let x = 0; x <= width; x++) {
          if (x < width && mana((y * width + x) * 4)) continue;
          const length = x - left;
          if (length >= 42 && length <= 95 &&
              dark(((y - 6) * width + left + 8) * 4) &&
              dark(((y + 6) * width + left + 8) * 4)) {
            candidates.push({ x: left + Math.round(length / 2), y: y - 27 });
          }
          left = x + 1;
        }
      }
    }
    const anchor = previous || { x: width / 2, y: height * 0.56 };
    const nearest = candidates.sort((a, b) => Math.hypot(a.x - anchor.x, a.y - anchor.y) -
      Math.hypot(b.x - anchor.x, b.y - anchor.y))[0];
    return nearest && (!previous || Math.hypot(nearest.x - anchor.x, nearest.y - anchor.y) < 150) ? nearest : null;
  }

  // Bright glyph and dark stroke samples from the game's two-line Copper
  // mining prompt, at 677px viewport height. Each value encodes x*32 + y.
  const copperPrompt = [
    [[193,328,583,839,1283,1349,1479,1862,2245,2500,2632,2947,3080,3459,3590,3720,3975,4228,4360,4550],
      [586,1034,1866,2442,2826,3206,3338,3520,3659,3850,3970,4160,4226,4363],
      [280,471,536,664,790,855,1046,1300,1557,1687,2200,2584,2777,2966,3411,3542,3797,4120,4437,4568],
      [154,986,1877,2069,2266,2842,3418,3546,3674,3738,4122,4182,4379,4571]],
    [[199,389,582,712,968,1161,1480,1799,2053,2441,2632,2824,3076,3268,3591,3842,3976,4166,4357,4553],
      [264,450,640,963,1354,1672,1984,2370,2688,3072,3334,3658,3979,4362],
      [151,344,536,664,982,1049,1497,1813,1881,2329,2646,2713,2842,3093,3539,3733,3927,4181,4373,4566],
      [278,858,1494,1755,2005,2130,2326,2450,2578,2707,2970,3546,4117,4378]]
  ];

  function nearbyCopper({ data, width, height }, player) {
    const left = player ? Math.max(0, player.x - 156) : 0;
    const right = player ? Math.min(width - 147, player.x + 20) : width - 147;
    const top = player ? Math.max(65, player.y - 152) : 65;
    const bottom = player ? Math.min(height - 120, player.y - 36) : height - 120;
    const bright = i => data[i] >= 174 && data[i + 1] >= 151 && data[i + 2] >= 118 &&
      Math.abs(data[i] - data[i + 1]) < 44;
    const dark = i => Math.max(data[i], data[i + 1], data[i + 2]) < 107;
    let best;
    for (const pattern of copperPrompt) {
      const [title, outline, label, labelOutline] = pattern.map(points => points.map(n =>
        ((n % 32) * width + (n >> 5)) * 4));
      const count = (points, base, test) => points.reduce((n, offset) => n + Number(test(base + offset)), 0);
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const base = (y * width + x) * 4;
          if (!bright(base + title[0]) && !bright(base + title[3])) continue;
          const topScore = count(title, base, bright);
          if (topScore < 16 || count(outline, base, dark) < 8) continue;
          const bottomScore = count(label, base, bright);
          if (bottomScore < 15 || count(labelOutline, base, dark) < 7) continue;
          const score = topScore + bottomScore;
          if (!best || score > best.score) {
            best = { x: x + 74, y: y + 50, foot: y + 71, scale: 1, name: 'Copper Ore', inReach: true, score };
          }
        }
      }
    }
    return best;
  }

  function copperVeins({ data, width, height }, player) {
    const copper = (x, y) => {
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      return r > 116 && r - g >= 23 && g - b >= 13 && r - b >= 43;
    };
    const found = [];
    const at = (x, y, dx, dy, scale) => copper(x + Math.round(dx * scale), y + Math.round(dy * scale));
    function pocket(x, y, dx, dy, scale) {
      return [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]]
        .filter(([ox, oy]) => at(x, y, dx + ox, dy + oy, scale)).length;
    }
    function stoneOnGround(x, y, scale) {
      let stone = 0;
      for (let dy = 12; dy <= 42; dy += 4) {
        for (let dx = -18; dx <= 18; dx += 4) {
          const i = ((y + Math.round(dy * scale)) * width + x + Math.round(dx * scale)) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (r >= 53 && r <= 195 && Math.abs(r - g) < 24 && Math.abs(g - b) < 30 && r >= b - 7) stone++;
        }
      }
      if (stone < 23) return false;
      let ground = 0;
      for (const [dx, dy] of [[-26, 8], [26, 8], [-34, 26], [34, 26], [-35, 42], [35, 42], [0, 56]]) {
        const i = ((y + Math.round(dy * scale)) * width + x + Math.round(dx * scale)) * 4;
        if (data[i + 1] >= data[i] + 10 && data[i + 1] >= data[i + 2] - 2) ground++;
      }
      return ground >= 4;
    }
    const radius = 510;
    for (let y = Math.max(86, player.y - radius); y < Math.min(height - 115, player.y + radius); y += 3) {
      for (let x = Math.max(57, player.x - radius); x < Math.min(width - 57, player.x + radius); x += 3) {
        if (!copper(x, y)) continue;
        for (const scale of [1, 0.8, 1.25, 0.65, 1.5]) {
          if (pocket(x, y, 0, 0, scale) < 3 ||
              at(x, y, -14, 0, scale) || at(x, y, 14, 0, scale) ||
              at(x, y, 0, -11, scale)) continue;
          const left = pocket(x, y, -14, 25, scale);
          const right = pocket(x, y, 16, 25, scale);
          const baseLeft = pocket(x, y, -19, 43, scale);
          const baseRight = pocket(x, y, 17, 43, scale);
          if (Math.min(left, right, baseLeft, baseRight) < 1 ||
              left + right + baseLeft + baseRight < 10 ||
              at(x, y, 0, 54, scale) || !stoneOnGround(x, y, scale)) continue;
          const score = left + right + baseLeft + baseRight;
          const target = { x, y: y + Math.round(24 * scale), foot: y + Math.round(47 * scale),
            scale, score, name: 'Copper Ore' };
          const overlap = found.findIndex(ore => Math.hypot(ore.x - x, ore.y - target.y) < 34);
          if (overlap < 0) found.push(target);
          else if (found[overlap].score < score) found[overlap] = target;
        }
      }
    }
    return found.sort((a, b) => distance(a, player) - distance(b, player));
  }

  function distance(ore, player) {
    return Math.hypot(ore.x - player.x, ore.foot - player.y);
  }

  const sampleOffsets = [-19, -12, -5, 2, 9, 16].flatMap(y =>
    [-12, -6, 0, 6, 12].map(x => ({ x, y })));
  const quartz = [
    null, null, [193, 177, 190], [149, 155, 167], null,
    null, [164, 154, 163], [215, 183, 206], [225, 227, 248], null,
    [238, 226, 238], [209, 181, 196], [183, 153, 177], [227, 204, 222], null,
    [222, 194, 206], [238, 214, 210], [231, 184, 190], [242, 210, 211], [150, 124, 133],
    [205, 193, 179], [150, 141, 144], [196, 184, 162], [254, 243, 223], [193, 167, 152],
    [202, 180, 159], [139, 124, 117], [169, 156, 148], [192, 155, 139], [252, 218, 219]
  ];
  const quartzDay = [
    null, [223, 186, 193], [255, 230, 226], [249, 248, 243], null,
    [255, 242, 239], [255, 226, 217], [227, 173, 187], [255, 214, 210], null,
    [210, 168, 170], [222, 190, 179], [253, 210, 193], [255, 235, 228], [146, 117, 113],
    [158, 142, 117], [149, 138, 134], [254, 245, 228], [237, 213, 185], [255, 229, 218],
    [78, 52, 35], [171, 158, 152], [180, 162, 148], [218, 184, 175], [206, 173, 168],
    [220, 169, 165], [254, 227, 216], [91, 84, 76], [176, 165, 147], [142, 102, 92]
  ];

  function fingerprint(frame, x, y) {
    if (x < 16 || x > frame.width - 16 || y < 22 || y > frame.height - 22) return null;
    return sampleOffsets.map(({ x: dx, y: dy }) => {
      const i = ((y + dy) * frame.width + x + dx) * 4;
      return [frame.data[i], frame.data[i + 1], frame.data[i + 2]];
    });
  }

  function matchedVeins({ data, width, height }, types, samples) {
    const found = [];
    const profiles = types.flatMap(name => samples[name] ? [{ name, colors: samples[name] }]
      : name === 'Quartz' ? [quartz, quartzDay].map(colors => ({ name, colors })) : []);
    for (const { name, colors } of profiles) {
      if (!Array.isArray(colors) || colors.length !== sampleOffsets.length) continue;
      const anchors = colors.map((rgb, i) => ({ rgb, ...sampleOffsets[i] })).filter(entry => entry.rgb);
      if (anchors.length < 18) continue;
      for (const scale of [1, 0.85, 1.2]) {
        const offsets = anchors.map(({ rgb, x, y }) => ({
          rgb, delta: (Math.round(y * scale) * width + Math.round(x * scale)) * 4
        }));
        const anchor = offsets[Math.floor(offsets.length / 2)];
        const base = anchor.rgb.reduce((sum, value) => sum + value, 0);
        if (base < 45) continue;
        for (let y = 78; y < height - 68; y += 2) {
          for (let x = 32; x < width - 32; x += 2) {
            const index = (y * width + x) * 4;
            const i = index + anchor.delta;
            const gain = (data[i] + data[i + 1] + data[i + 2]) / base;
            if (gain < 0.68 || gain > 1.34) continue;
            let cost = 0;
            const limit = offsets.length * 53;
            for (const { rgb, delta } of offsets) {
              const j = index + delta;
              cost += Math.abs(data[j] - rgb[0] * gain) + Math.abs(data[j + 1] - rgb[1] * gain) +
                Math.abs(data[j + 2] - rgb[2] * gain);
              if (cost >= limit) break;
            }
            if (cost >= limit) continue;
            const ore = { name, x, y, foot: y + Math.round(24 * scale), scale, cost: cost / offsets.length };
            const overlap = found.findIndex(other => Math.hypot(other.x - x, other.y - y) < 39);
            if (overlap < 0) found.push(ore);
            else if (found[overlap].cost > ore.cost) found[overlap] = ore;
          }
        }
      }
    }
    return found;
  }

  function oreVeins(frame, player, types, samples) {
    const known = matchedVeins(frame, types, samples);
    const copper = types.includes('Copper Ore') ? copperVeins(frame, player) : [];
    const distinct = known.filter(ore => !copper.some(vein => Math.hypot(vein.x - ore.x, vein.y - ore.y) < 36));
    return [...distinct, ...copper].sort((a, b) => distance(a, player) - distance(b, player));
  }

  return { playerBar, nearbyCopper, copperVeins, oreVeins, distance, fingerprint };
})();
