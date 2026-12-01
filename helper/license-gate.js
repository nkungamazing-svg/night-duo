/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Key-free build made with written authorization from the rights holder. See LICENSE.txt. */
globalThis.nightCampLicense = (() => {
  return {
    allowed: () => true,
    watch(callback) {
      if (typeof callback === 'function') callback(true, '');
    }
  };
})();
