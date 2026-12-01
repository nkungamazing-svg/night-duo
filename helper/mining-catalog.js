/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
const nightCampPickaxes = ['Iron', 'Steel', 'Moonsilver', 'Meteor'];

// Floor requirements and ore stats come from the official Wiki's Life Skills guide.
const nightCampMiningFloors = new Map([
  ['Fieldside Quarry F1', 1], ['Fieldside Quarry F2', 3], ['Fieldside Quarry F3', 6],
  ['Deep Silver Shaft B4', 13], ['Deep Silver Shaft B5', 16],
  ['Meteor Shaft F1', 18], ['Meteor Shaft F2', 20], ['Meteor Shaft F3', 23],
  ['Meteor Shaft F4', 25], ['Meteor Shaft F5', 26], ['Meteor Shaft F6', 27], ['Meteor Shaft F7', 28]
]);

const nightCampOreCatalog = (() => {
  const yard = 'Little Stone Yard';
  const floors = (name, start, end) =>
    Array.from({ length: end - start + 1 }, (_, i) => name + (start + i));
  const quarry = floors('Fieldside Quarry F', 1, 3);
  const ant = ['Ant Mine B1', 'Ant Mine B2', "Ant Mine B3 · Queen's Nest"];
  const silver = floors('Deep Silver Shaft B', 4, 5);
  const volcano = ['Volcano Crater F1', 'Volcano Crater F2 · Dragon Den', 'Sleeping Volcano'];
  const meteor = floors('Meteor Shaft F', 1, 7);
  const ore = (level, pickaxe, hits, iconColumn, maps) => ({ level, pickaxe, hits, iconColumn, maps });
  return new Map([
    ['Copper Ore', ore(1, 'Iron', 7, 28, [yard, ...quarry, 'Meadowside Bat Cave'])],
    ['Quartz', ore(3, 'Iron', 8, 29, [yard, ...quarry, 'Meadowside Bat Cave'])],
    ['Iron Ore', ore(6, 'Iron', 9, 30, [yard, ...quarry.slice(1), ...ant])],
    ['Amber', ore(10, 'Steel', 10, 26, [...ant, silver[0]])],
    ['Silver Ore', ore(13, 'Steel', 11, 31, [...silver, ...ant.slice(1)])],
    ['Moon Silver', ore(16, 'Steel', 12, 32, silver)],
    ['Spirit Crystal', ore(18, 'Moonsilver', 13, 33, [silver[1]])],
    ['Orange Crystal', ore(20, 'Moonsilver', 13, 34, ['Red Rock Cliffs'])],
    ['Obsidian', ore(23, 'Moonsilver', 15, 35, [...meteor.slice(0, 3), ...volcano])],
    ['Flame Ore', ore(25, 'Meteor', 16, 36, [...meteor, ...volcano])],
    ['Starfall Ore', ore(28, 'Meteor', 20, 37, [...meteor.slice(3), ...volcano.slice(0, 2),
      'Temple Puppet Works F2 · Workbench', 'Star Pit F1 · Glass Floor', 'Star Pit F2 · Heart of the Star',
      'Bell Tower F6'])]
  ]);
})();

// Public map IDs used by the Wiki and the game's map window.
const nightCampMiningMapIds = new Map([
  ['Red Rock Cliffs', 'canyon'], ['Ant Mine B3 · Queen\'s Nest', 'antmine3'],
  ['Sleeping Volcano', 'volcano'], ['Volcano Crater F1', 'lavavent1'],
  ['Volcano Crater F2 · Dragon Den', 'lavavent2'], ['Temple Puppet Works F2 · Workbench', 'puppet2'],
  ['Star Pit F1 · Glass Floor', 'grave1'], ['Star Pit F2 · Heart of the Star', 'grave2'],
  ['Bell Tower F6', 'bell6'], ['Meadowside Bat Cave', 'batcave'],
  ['Deep Silver Shaft B4', 'silver1'], ['Deep Silver Shaft B5', 'silver2'],
  ...Array.from({ length: 3 }, (_, i) => ['Fieldside Quarry F' + (i + 1), 'quarry' + (i + 1)]),
  ...Array.from({ length: 7 }, (_, i) => ['Meteor Shaft F' + (i + 1), 'meteor' + (i + 1)])
]);

const nightCampMiningMapAliases = new Map([
  ['Ant Mine B3', "Ant Mine B3 · Queen's Nest"],
  ['Abandoned Orange Crystal Mine', 'Red Rock Cliffs'],
  ['Volcano Crater 1', 'Volcano Crater F1'], ['Volcano Crater 2', 'Volcano Crater F2 · Dragon Den'],
  ['Puppet Workshop 2', 'Temple Puppet Works F2 · Workbench'],
  ['Star Pit 1', 'Star Pit F1 · Glass Floor'], ['Star Pit 2', 'Star Pit F2 · Heart of the Star'],
  ['Bell Tower 6', 'Bell Tower F6']
]);
