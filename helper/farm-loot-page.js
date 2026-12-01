/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
(() => {
  'use strict';

  let stopListening;
  document.addEventListener('nightcamp-helper:farm-loot-listen', event => {
    if (event.target !== document) return;
    if (event.detail === false) {
      stopListening?.();
      return;
    }
    if (event.detail !== true || stopListening) return;
    const feed = window.NC?.GainFeed;
    const original = feed?.row;
    if (typeof original !== 'function') return;

    let listening = true;
    function readGain(key, picture, name, quantity, ...rest) {
      const result = original.call(this, key, picture, name, quantity, ...rest);
      if (!listening || typeof key !== 'string') return result;
      const material = /^g:m:(bl_(?:rune|card)_[a-z0-9_]+)$/i.exec(key);
      const rune = /^g:r:([a-z0-9_]+):(\d+)$/i.exec(key);
      const id = material?.[1] || (rune && `bl_rune_${rune[1]}_${rune[2]}`);
      if (id && typeof name === 'string' && Number.isSafeInteger(quantity) && quantity > 0) {
        document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-loot', {
          detail: { id, name, quantity, icon: picture?.tagName === 'IMG' ? picture.src : '' }
        }));
      }
      return result;
    }
    feed.row = readGain;
    stopListening = () => {
      listening = false;
      if (feed.row === readGain) feed.row = original;
      stopListening = null;
    };
  });
})();
