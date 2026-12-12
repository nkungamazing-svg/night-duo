'use strict';

/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */

const fs = require('node:fs');
const path = require('node:path');

// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
// แก้รายชื่อไฟล์ที่ไฟล์นี้ที่เดียว ไม่ต้องแก้ทุกเทสต์
const FARM_FILES = ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js'];

function readFarmSource() {
  return FARM_FILES
    .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n')
    .replace(/\r\n/g, '\n');
}

module.exports = { readFarmSource };
