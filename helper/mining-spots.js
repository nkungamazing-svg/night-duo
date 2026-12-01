/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
const nightCampMiningSpots = (() => {
  'use strict';

  const storageKey = 'nightcamp-mining-spots-v1';
  const maxSpots = 64;
  // Sample terrain outside the vein, the character and the mining prompt.
  const positions = [[-136, -58], [126, -58], [-94, -10], [94, -10],
    [-147, 30], [147, 30], [-96, 78], [96, 78], [-45, 111], [45, 111]];
  const offsets = [-12, -6, 0, 6, 12];
  const sampleCount = offsets.length ** 2;
  const minLandmarks = 4;

  function terrain({ data, width, height }, x, y) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 12 || y < 12 || x + 12 >= width || y + 12 >= height) return null;
    const samples = offsets.flatMap(dy => offsets.map(dx => {
      const i = ((y + dy) * width + x + dx) * 4;
      return 0.30 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
    }));
    const mean = samples.reduce((sum, value) => sum + value, 0) / sampleCount;
    const contrast = Math.max(...samples) - Math.min(...samples);
    if (contrast < 27) return null;
    return samples.map(value => Math.round(100 * (value - mean) / contrast));
  }

  function matches(frame, ore, spot) {
    if (ore.name !== spot.ore) return false;
    const required = Math.max(minLandmarks, Math.ceil(spot.landmarks.length * 0.65));
    // A small offset accounts for slightly different detections of the vein's base.
    for (const [shiftX, shiftY] of [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4],
      [-4, -4], [-4, 4], [4, -4], [4, 4]]) {
      let matched = 0;
      let remaining = spot.landmarks.length;
      for (const { position, sample } of spot.landmarks) {
        const [dx, dy] = positions[position];
        const current = terrain(frame, ore.x + dx + shiftX, ore.foot + dy + shiftY);
        if (current && current.reduce((sum, value, i) => sum + Math.abs(value - sample[i]), 0) <= 11 * sampleCount) {
          if (++matched >= required) return true;
        }
        if (matched + --remaining < required) break;
      }
    }
    return false;
  }

  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (!Array.isArray(saved)) return [];
      return saved.slice(0, maxSpots).filter(spot => spot && typeof spot.zone === 'string' &&
        typeof spot.ore === 'string' && Array.isArray(spot.landmarks) &&
        spot.landmarks.length >= minLandmarks && spot.landmarks.length <= positions.length &&
        spot.landmarks.every(mark => mark && Number.isInteger(mark.position) && positions[mark.position] &&
          Array.isArray(mark.sample) && mark.sample.length === sampleCount && mark.sample.every(Number.isFinite)));
    } catch {
      return [];
    }
  }

  function inZone(zone, types) {
    return read().filter(spot => spot.zone === zone && types.includes(spot.ore));
  }

  function remember(zone, frame, ore) {
    const saved = read();
    const previous = saved.findIndex(spot => spot.zone === zone && matches(frame, ore, spot));
    if (previous === 0) return true;
    let spot;
    if (previous >= 0) {
      [spot] = saved.splice(previous, 1);
    } else {
      const landmarks = [];
      for (const [position, [dx, dy]] of positions.entries()) {
        const sample = terrain(frame, ore.x + dx, ore.foot + dy);
        if (sample) landmarks.push({ position, sample });
      }
      if (landmarks.length < minLandmarks) return false;
      spot = { zone, ore: ore.name, landmarks };
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify([spot, ...saved].slice(0, maxSpots)));
      return true;
    } catch {
      return false;
    }
  }

  return { inZone, matches, remember };
})();
