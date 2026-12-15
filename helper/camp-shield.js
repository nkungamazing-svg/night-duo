/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
(() => {
  'use strict';

  if (window.__nightCampCampShield) return;
  window.__nightCampCampShield = true;

  if (typeof window.addEventListener !== 'function') return;

  const inPanel = (event) => {
    try {
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      for (const node of path) {
        if (node && node.nodeType === 1 && typeof node.closest === 'function' &&
            node.closest('[data-nightcamp-helper]')) return true;
      }
    } catch (error) {
      // Fall through to the simpler checks below.
    }
    const target = event.target;
    if (target && typeof target.closest === 'function' && target.closest('[data-nightcamp-helper]')) return true;
    const active = (typeof document !== 'undefined') ? document.activeElement : null;
    if (active && typeof active.closest === 'function' && active.closest('[data-nightcamp-helper]')) return true;
    return false;
  };

  for (const type of ['keydown', 'keyup', 'keypress']) {
    const handler = (event) => {
      if (inPanel(event)) {
        event.stopImmediatePropagation();
        event.stopPropagation();
      }
    };
    window.addEventListener(type, handler, true);
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener(type, handler, true);
    }
  }
})();
