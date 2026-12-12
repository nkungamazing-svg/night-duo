/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
try {
  nightCampLicense.watch(mountNightCampHelper());
} catch (e) {
  console.error('[farm.js] mount failed:', e, e.stack);
  if (document.body) {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647;background:red;color:white;padding:8px;font-size:12px;max-width:100vw;word-break:break-all';
    d.textContent = 'MR.Camp error: ' + (e && e.message ? e.message : e) + (e && e.stack ? '\n' + e.stack.split('\n').slice(0,5).join('\n') : '');
    document.body.appendChild(d);
  }
}

function mountNightCampHelper() {
  'use strict';

  const preferencesKey = 'nightcamp-farm-helper-settings-v1';
  const farmAreasKey = 'nightcamp-farm-areas-v1';
  const farmHistoryKey = 'nightcamp-farm-helper-history-v1';
  const farmHistoryLimit = 20;
  const farmDailyKey = 'nightcamp-farm-helper-daily-v1';
  const farmDailyLimit = 30;
  const farmLootKey = 'nightcamp-farm-helper-loot-v1';
  const farmLootLimit = 100;
  const wikiLootIcons = {
    rune: 'https://play.nightcamp.app/wiki/assets/s2/cg_rune.webp',
    card: 'https://play.nightcamp.app/wiki/assets/p/i_slime.webp'
  };
  const mapCatalogVersion = 5;
  const thaiMapNames = {"Abandoned Apiary":"สวนรังผึ้งร้าง","Abandoned Beacon Tower":"หอสังเกตไฟร้าง","Abandoned Beaver Dam":"เขื่อนบีเวอร์ร้าง","Abandoned Camp Entrance":"ทางเข้าค่ายร้าง","Abandoned Camp, Fire Out":"ค่ายร้างไฟดับ","Abandoned Cliffside Windmill":"กังหันลมร้างริมผา","Abandoned Desert Bandit Fort":"ป้อมโจรทะเลทรายร้าง","Abandoned Floating Village":"หมู่บ้านลอยน้ำร้าง","Abandoned Gold Sluice":"รางร่อนทองร้าง","Abandoned Hillside Farm":"ไร่ร้างหลังเขา","Abandoned Hunter's Cabin":"กระท่อมพรานร้าง","Abandoned Logging Camp":"ค่ายตัดไม้ร้าง","Abandoned Migrant Camp":"ค่ายผู้อพยพร้าง","Abandoned Orange Crystal Mine":"เหมืองร้างผลึกส้ม","Abandoned Pens":"คอกสัตว์ร้าง","Abandoned Pulley Station":"สถานีรอกร้าง","Abandoned Pumpkin Cellar":"โรงบ่มฟักทองร้าง","Abandoned Salt Wharf":"ท่าเรือเกลือร้าง","Abandoned Shipyard":"อู่ต่อเรือร้าง","Abandoned Smithy":"โรงตีเหล็กร้าง","Abandoned Stilt Village":"หมู่บ้านเรือนเสาร้าง","Abandoned Stone Windmill":"กังหันลมหินร้าง","Abandoned Threshing Yard":"ลานนวดข้าวร้าง","Abandoned Travelers' Camp":"ค่ายนักเดินทางร้าง","Abandoned Village":"หมู่บ้านร้าง","Acorn Yard":"ลานลูกโอ๊ก","Amber Sap Forest":"ป่ายางอำพัน","Ammonite Fossil Beach":"หาดซากแอมโมไนต์","Ancient Stone Circle":"วงหินโบราณ","Ant Mine B1":"เหมืองมด ชั้น B1","Ant Mine B2":"เหมืองมด ชั้น B2","Ant Mine B3 · Queen's Nest":"เหมืองมด ชั้น B3 · รังนางพญา","Antlion Pit Field":"ทุ่งหลุมแมลงช้าง","Apple Hill Ascent":"ทางขึ้นเนินแอปเปิล","Apple Tree With Broken Swing":"ต้นแอปเปิลชิงช้าขาด","Ash Valley":"หุบเขาเถ้า","Ashen Gorge Edge":"ขอบหุบเถ้า","Ashfield":"ทุ่งเถ้าถ่าน","Avalanche Ridge":"สันเขาหิมะถล่ม","Backfence Slums":"ย่านคนจนหลังรั้ว","Basalt Cliff Foot":"เชิงผาหินบะซอลต์","Basalt Shore":"ฝั่งหินบะซอลต์","Bat King's Roost":"รังราชาค้างคาว","Battlefield Descent":"ทางลงสนามรบ","Bee Garden Fence":"รั้วสวนผึ้ง","Bell Tower City":"เมืองหอระฆัง","Bell Tower F1":"หอระฆัง ชั้น 1","Bell Tower F2":"หอระฆัง ชั้น 2","Bell Tower F3":"หอระฆัง ชั้น 3","Bell Tower F4":"หอระฆัง ชั้น 4","Bell Tower F5":"หอระฆัง ชั้น 5","Bell Tower F6":"หอระฆัง ชั้น 6","Bell Tower F7 · Summit":"หอระฆัง ชั้น 7 · ยอดหอ","Beneath the Poison Mother's Roots":"ใต้รากแม่พิษ","Black Iron Gate":"ประตูเหล็กดำ","Black Sand Beach":"หาดทรายดำ","Black Sheep Pen":"คอกแกะดำ","Black Stone Yard Edge":"ขอบลานหินดำ","Blackroot Forest":"ป่ารากดำ","Blacksmoke Vent":"ปากปล่องควันดำ","Blizzard Ridge":"สันเขาพายุหิมะ","Bog Witch's Hut":"กระท่อมแม่มดหนอง","Boiling Poison Mudpots":"บ่อโคลนพิษเดือด","Brewery Yard":"ลานหน้าโรงบ่ม","Broken Sword Memorial":"อนุสรณ์ดาบหัก","Broken Wagon Train":"ขบวนเกวียนหัก","Broken Windmill Pillar":"เสาหินกังหันหัก","Brook Source":"ต้นลำธาร","Caged Hanging Trees":"ดงต้นไม้แขวนกรง","Camp with the Fire Out":"แคมป์ที่ไฟดับ","Campfire Woods":"ป่ากองไฟ","Canal District":"ย่านริมคลอง","Candle Works":"โรงเทียน","Canyon Cart Road":"ทางเกวียนในหุบ","Cargo Dock":"ท่าขนของ","Carnivorous Plant Field Edge":"ขอบทุ่งพืชกินแมลง","Carved Pumpkin Pile":"กองฟักทองแกะสลัก","Catacombs F1":"สุสานใต้ดิน ชั้น 1","Catacombs F2 · King's Chamber":"สุสานใต้ดิน ชั้น 2 · ห้องราชา","Cave Behind the Falls":"ถ้ำหลังม่านน้ำ","Central Market Stall Yard":"ลานแผงตลาดกลาง","Chain Stud Yard":"ลานหมุดโซ่","Chained Floating Isle":"เกาะลอยล่ามโซ่","Charcoal Burning Yard":"ลานเผาถ่าน","Checkpoint Watchtower":"หอสังเกตการณ์ริมด่าน","Cherry and Maple Grove":"สวนเชอร์รี่กับเมเปิล","City Gate":"หน้าประตูเมือง","City Rooftops":"หลังคาเมือง","Clearbrook Frog Marsh":"บึงกบลำธารใส","Cliff Entrance":"ปากทางหน้าผา","Cliff Rope Bridge":"สะพานเชือกข้ามผา","Cliff Summit Path":"ทางขึ้นยอดผา","Cliff-Edge Rockpile":"กองหินบนขอบผา","Clock Tower Square":"ลานหอนาฬิกา","Coffin Mist Hollow":"หุบหมอกโลงศพ","Coffin Pile":"กองโลงศพ","Collapsed Barn":"โรงนาพัง","Cooled Lava Lake":"ทะเลสาบลาวาเย็น","Coral Reef Stone Path":"ทางเดินหินแนวปะการัง","Corn Maze":"เขาวงกตข้าวโพด","Cornfield":"ไร่ข้าวโพด","Courtyard Entrance":"ทางเข้าลาน","Cracked Glacier":"ธารน้ำแข็งแตก","Creekside Gravel Yard":"ลานกรวดริมธาร","Crossing Wait Yard":"ลานคนรอข้ามด่าน","Crystal Hall Entrance":"ทางเข้าโถงผลึก","Dark Forest Entrance":"ปากทางป่ามืด","Dark Lighthouse Isle":"เกาะประภาคารดับ","Dark Root Arbor":"ซุ้มรากดำ","Dark Tree Forest Edge":"ขอบป่าต้นไม้มืด","Dark Tree Gate":"ประตูต้นไม้ดำ","Deep Mine Entrance":"ปากเหมืองลึก","Deep Mushroom Ring":"วงเห็ดลึก","Deep Silver Shaft B4":"ปล่องเงินลึก ชั้น B4","Deep Silver Shaft B5":"ปล่องเงินลึก ชั้น B5","Diggers' Village":"หมู่บ้านคนขุดหลุม","Dormitory Yard":"ลานหน้าหอ","Dragon Egg Lake":"ทะเลสาบไข่มังกร","Dragon Nest Side":"ฝั่งรังมังกร","Dragon Tomb":"สุสานมังกร","Dried Wreath Field":"ทุ่งพวงหรีดแห้ง","Dried-Up Oasis":"โอเอซิสแห้งขอด","Driftash Gorge":"หุบเถ้าลอย","Dripping Sap Path":"ทางยางไม้หยด","Drowned Willow Forest":"ป่าต้นหลิวจมน้ำ","Dry Garden Fountain":"น้ำพุแห้งกลางสวน","Dry Well":"บ่อน้ำแห้ง","Duck-Hunting Blind":"ซุ้มซ่อนล่าเป็ด","Dust Gorge Mouth":"ปากหุบฝุ่น","Dye Pond Yard":"ลานบ่อย้อม","Dying Campfire at the Camp":"กองไฟมอดกลางค่าย","Eagle's Nest Peak":"ยอดรังอินทรี","Eel Fisher's Dock":"ท่าไม้คนจับปลาไหล","Eel Smokehouse":"กระท่อมรมควันปลาไหล","Egg Nest Valley":"หุบรังไข่","End of the Mine Rail":"ปลายรางเหมือง","Eternal Fire Tree":"ต้นไม้ไฟนิรันดร์","Explorers' Camp":"แคมป์นักสำรวจ","Fallen Giant Mushroom":"ต้นเห็ดยักษ์ล้ม","Far Floating Isle":"เกาะลอยไกล","Farm Fence":"รั้วไร่","Farm Front Meadow":"ทุ่งหญ้าหน้าไร่","Farmhouse Yard":"ลานบ้านไร่","Fern Gorge Mouth":"ปากหุบเฟิร์น","Fieldside Quarry F1":"เหมืองหินริมทุ่ง ชั้น 1","Fieldside Quarry F2":"เหมืองหินริมทุ่ง ชั้น 2","Fieldside Quarry F3":"เหมืองหินริมทุ่ง ชั้น 3","Firefly Falls":"น้ำตกหิ่งห้อย","Firefly Farm":"ฟาร์มหิ่งห้อย","Firefly Lotus Pond":"บ่อบัวหิ่งห้อย","Fishermen's Dock":"ท่าน้ำคนหาปลา","Flesh Tunnel Mouth":"ปากอุโมงค์เนื้อ","Flooded Mine Pump Room":"ห้องสูบน้ำเหมืองท่วม","Fluff Flower Field Edge":"ขอบทุ่งปุยดอกไม้","Forest Camp":"ค่ายกลางป่า","Forest Moon Spring":"บ่อน้ำจันทร์กลางป่า","Fountain Square":"จัตุรัสน้ำพุ","Frozen Lake":"ทะเลสาบน้ำแข็ง","Garden Gate":"ประตูสวน","Geode Hall":"โถงหินจีโอด","Giant Amber Tree":"ต้นอำพันยักษ์","Giant Carnivorous Plant Field":"ทุ่งพืชกินแมลงยักษ์","Giant Chain Pillar":"เสาโซ่ยักษ์","Giant Cocoon Tree":"ต้นรังไหมยักษ์","Giant Dandelion":"ดอกแดนดิไลออนยักษ์","Giant Dandelion Field":"ทุ่งดอกแดนดิไลออนยักษ์","Giant Eagle Nest":"รังอินทรียักษ์","Giant Fern Gorge":"หุบเฟิร์นยักษ์","Giant Fern in the Gorge":"เฟิร์นยักษ์กลางหุบ","Giant Fossil Sunk in the Earth":"ฟอสซิลยักษ์จมดิน","Giant Geode":"จีโอดยักษ์","Giant Honeycomb Tree":"ต้นไม้รวงผึ้งยักษ์","Giant Mangrove Tree":"ต้นโกงกางยักษ์","Giant Millstone Yard":"ลานหินโม่ยักษ์","Giant Mushroom Forest Edge":"ขอบป่าเห็ดยักษ์","Giant Nest Stone Pillar":"เสาหินรังยักษ์","Giant Oak Forest":"ป่าโอ๊กยักษ์","Giant Pitcher Plant":"หม้อพืชยักษ์","Giant Pumpkin Patch":"แปลงฟักทองยักษ์","Giant Ribs Gorge":"หุบซี่โครงยักษ์","Giant Root at the Forest Edge":"รากยักษ์ขอบป่า","Giant Rose Arbor":"ซุ้มกุหลาบยักษ์","Giant Salt Pile":"กองเกลือยักษ์","Giant Sand Pit":"หลุมทรายยักษ์","Giant Scarecrow Yard":"ลานหุ่นไล่กายักษ์","Giant Shell":"เปลือกหอยยักษ์","Giant Sluice Gear":"เฟืองยักษ์ประตูน้ำ","Giant Split Watermelon":"แตงโมยักษ์ผ่าซีก","Giant Water Pump":"เครื่องสูบน้ำยักษ์","Giant Weeping Willow":"หลิวยักษ์ร้องไห้","Giant White-Smoke Stump":"ตอไม้ยักษ์ควันขาว","Giant Wooden Flume":"รางน้ำไม้ยักษ์","Glacier Edge":"ขอบธารน้ำแข็ง","Glowshroom Forest":"ป่าเห็ดเรืองแสง","Glowshroom Root Pond":"สระรากเห็ดเรืองแสง","Glutton's Nest":"รังเจ้าตะกละ","Gnawed Stump":"ตอไม้ถูกแทะ","Gold Digger Path":"ทางขุดทอง","Gorge Mouth":"ปากหุบ","Gravekeeper's House":"บ้านผู้เฝ้าสุสาน","Gravewatch Tower":"หอเฝ้าหลุมศพ","Graveyard Entrance":"ทางเข้าสุสาน","Great Beached Ship":"เรือใหญ่เกยตื้น","Great Boiling Mud Pit":"บ่อโคลนเดือดใหญ่","Great Cage Tree":"ต้นไม้กรงใหญ่","Great Chimney":"ปล่องไฟใหญ่","Great Crystal Chamber":"ห้องผลึกใหญ่","Great Log Dam":"เขื่อนท่อนไม้ใหญ่","Great Lotus Marsh":"บึงบัวใหญ่","Great Raft House":"บ้านแพหลังใหญ่","Great Reef Rock":"หินโสโครกใหญ่","Great Smokestack":"ปล่องควันใหญ่","Great Warehouse":"โกดังใหญ่","Great Waterfall Curtain":"ม่านน้ำตกใหญ่","Great Wreath Stone Gate":"ประตูหินพวงหรีดใหญ่","Hanging Mine Rails":"ทางรางเหมืองแขวน","Harbor Yard":"ลานท่าเรือ","Harborside Crane":"ปั้นจั่นริมท่า","Hardpacked Sand Path":"ทางทรายแข็ง","Head-High Grassland":"ทุ่งหญ้าสูงท่วมหัว","Head-High Reed Thicket":"ดงกกท่วมหัว","Heart of the Ancient Forest":"ใจกลางป่าโบราณ","Heart of the Canyon":"ใจกลางหุบผา","Heart of the Poison Swamp":"ใจกลางหนองพิษ","Hilltop Flower Arbor":"ซุ้มดอกไม้กลางเนิน","Hot Steam Path":"ทางไอน้ำร้อน","Hunter's Hut Front":"หน้ากระท่อมพราน","Hunter's Trail":"ทางเดินพราน","Ice Waterfall":"น้ำตกน้ำแข็ง","In the Labyrinth":"ในเขาวงกต","Inn Front":"หน้าโรงเตี๊ยม","Inner Mushroom Forest":"ป่าเห็ดชั้นใน","Island Harbor":"ท่าเรือเกาะ","Keeper's House Front":"หน้าบ้านผู้เฝ้า","Lake Arena":"เวทีประลองกลางทะเลสาบ","Lake Island":"เกาะกลางทะเลสาบ","Lighthouse Foot":"ตีนประภาคาร","Lighthouse Island Stone Pier":"ท่าหินเกาะประภาคาร","Little Stone Yard":"ลานหินเล็ก","Log Pile in the Creek":"กองซุงติดลำธาร","Logjam Creek":"ลำธารซุงติด","Lost Travelers' Cairn":"กองหินคนหลงทาง","Mangrove Forest Edge":"ขอบป่าชายเลน","Market Entrance":"ทางเข้าตลาด","Market of No Morning":"ตลาดเช้าที่ไม่มีเช้า","Maze Entrance":"ทางเข้าเขาวงกต","Meadowside Bat Cave":"ถ้ำค้างคาวริมทุ่ง","Meteor Shaft F1":"ปล่องดาวตก ชั้น 1","Meteor Shaft F2":"ปล่องดาวตก ชั้น 2","Meteor Shaft F3":"ปล่องดาวตก ชั้น 3","Meteor Shaft F4":"ปล่องดาวตก ชั้น 4","Meteor Shaft F5":"ปล่องดาวตก ชั้น 5","Meteor Shaft F6":"ปล่องดาวตก ชั้น 6","Meteor Shaft F7":"ปล่องดาวตก ชั้น 7","Migrant Road":"ถนนผู้อพยพ","Mine Lift Shaft":"ปล่องลิฟต์เหมือง","Mist Gorge Mouth":"ปากหุบหมอก","Mistcap Falls Summit":"ยอดน้ำตกหมอกลอย","Moat Bank":"ริมคูเมือง","Moon Well Edge":"ขอบบ่อน้ำจันทร์","Moonlit Lotus Marsh":"บึงบัวใต้จันทร์","Moonlit Meadow":"ทุ่งหญ้าแสงจันทร์","Moonlit Melon Patch":"ไร่แตงโมใต้จันทร์","Moonshadow Marsh":"บึงเงาจันทร์","Mountain Pass Mouth":"ปากช่องเขา","Mud Pit Edge":"ขอบบ่อโคลน","Muddy Road":"ทางดินโคลน","Mushroom King Yard":"ลานราชาเห็ด","Mushroom Pond Bank":"ริมสระเห็ด","Mushroom Web Curtain":"ม่านใยเห็ด","Nameless Graveyard":"สุสานคนนิรนาม","Nightbloom Hill":"เนินดอกไม้กลางคืน","North of the Thick Mist":"ฝั่งเหนือหมอกหนา","Northmist Peak":"ยอดเขาหมอกเหนือ","Northward Trail":"เส้นทางขึ้นเหนือ","Oak Stump Squirrel Tower":"ตอโอ๊กหอคอยกระรอก","Oasis Edge":"ขอบโอเอซิส","Observatory Foundation":"ฐานหอสังเกตการณ์","Obsidian Flats":"ลานหินออบซิเดียน","Oil Marsh Edge":"ขอบหนองน้ำมัน","Old Battlefield":"สนามรบเก่ากลางทุ่ง","Old Grave Row":"แถวหลุมศพเก่า","Old Graveyard Behind the Hill":"สุสานเก่าหลังเนิน","Old Graveyard Gate":"ประตูสุสานเก่า","Old Harbor":"ท่าเรือเก่า","Old Royal Tomb":"สุสานหลวงเก่า","Old Sluice Gate":"ประตูน้ำเก่า","Old Stone Tower":"หอหินเก่า","Orange Crystal Deep Mine":"เหมืองลึกผลึกส้ม","Our Farmhouse Yard":"ลานบ้านไร่ของเรา","Our Vegetable Plot":"แปลงผักของเรา","Outer Cornfield":"ทุ่งข้าวโพดรอบนอก","Outer Wall District":"ย่านนอกกำแพง","Owl Observatory F1":"หอดูดาวนกฮูก ชั้น 1","Owl Observatory F2":"หอดูดาวนกฮูก ชั้น 2","Owl Observatory F3 · Star Dome":"หอดูดาวนกฮูก ชั้น 3 · โดมดาว","Path Back to the Ancient Forest":"ทางกลับป่าโบราณ","Path Back to the Meadow":"ทางกลับทุ่งหญ้า","Path Back to the Mushroom Forest":"ทางกลับป่าเห็ด","Path from the Pens":"ทางจากคอกสัตว์","Pear Orchard":"สวนสาลี่","Pillar-House Village Center":"กลางหมู่บ้านเรือนเสา","Pine Forest Edge":"ชายป่าสน","Pitch-Black Southern Forest":"ป่าใต้ที่มืดสนิท","Poison Bog Edge":"ขอบหนองพิษ","Poison Brewing Yard":"ลานต้มพิษ","Poison Cocoon Forest":"ป่ารังไหมพิษ","Poison Gatherers' Village":"หมู่บ้านคนเก็บพิษ","Poison Mangrove Swamp":"หนองพิษป่าชายเลน","Poison Village Entrance":"ทางเข้าหมู่บ้านพิษ","Primeval Forest":"ป่าดึกดำบรรพ์","Primeval Hot Springs":"บ่อน้ำร้อนดึกดำบรรพ์","Pterosaur Roost Cliff":"ผารังเทอโรซอร์","Pump Windmill Yard":"ลานกังหันสูบน้ำ","Pumpkin Patch":"ไร่ฟักทอง","Puppet Room":"ห้องหุ่นไม้","Purple Heather Moor":"ทุ่งเฮเทอร์ม่วง","Purple Spore Hollow":"หุบสปอร์ม่วง","Raft Dock Entrance":"ท่าแพทางเข้า","Rail Path to the Camp":"ทางรางเข้าค่าย","Rail Path to the Pump Room":"ทางรางลงห้องสูบน้ำ","Red Rock Cliffs":"ผาหินแดง","Reed Thicket Path":"ทางเดินในดงกก","Reef Rocks":"แนวหินโสโครก","Ridge Ascent":"ทางขึ้นสันเขา","Riverbank":"ริมฝั่งแม่น้ำ","Riverside Mill":"โรงสีริมน้ำ","Riverside Smokehouse":"โรงรมควันริมน้ำ","Road to the Threshing Yard":"ทางไปลานนวดข้าว","Roadside Inn":"โรงเตี๊ยมกลางทาง","Roadside Rest Pavilion":"ศาลาพักริมทาง","Roadside Slime Field":"ทุ่งสไลม์ริมทาง","Roof Edge":"ขอบหลังคา","Root Forest Entrance":"ทางเข้าป่าราก","Rootfire Yard":"ลานรากชิงไฟ","Rope Bridge End":"ปลายสะพานเชือก","Rose Thorn Path":"ทางหนามกุหลาบ","Rotten Plank Path":"ทางไม้กระดานผุ","Ruined Chapel Graveyard":"เนินสุสานโบสถ์ร้าง","Ruined Chapel Yard":"ลานโบสถ์ร้าง","Ruined Stable":"คอกม้าพัง","Salt Bridge Checkpoint":"ด่านสะพานเกลือ","Salt Paddy Bank":"คันนาเกลือ","Salt Warehouse":"โกดังเกลือ","Sand Dune Before the Fort":"เนินทรายหน้าป้อม","Sandstone Pillar Gorge":"หุบเสาหินทราย","Sandstone Pillar Grove":"ดงเสาหินทราย","Scorpion King Pit":"หลุมราชาแมงป่อง","Shadow Gate":"ปากทางเงา","Shadowmist Lake":"ทะเลสาบหมอกเงา","Shepherd's Hut":"กระท่อมคนเลี้ยงแกะ","Ship Graveyard Isle":"เกาะสุสานเรือ","Shipwreck Beach":"หาดซากเรือ","Shipwreck Pile Entrance":"ทางเข้ากองซากเรือ","Shipwreck in the Mist":"ซากเรือในหมอก","Silent Farm":"ไร่เงียบงัน","Silent Shadow Path":"ทางเดินเงาไร้เสียง","Silkweb Path":"ทางใยไหม","Sleeping Volcano":"ภูเขาไฟหลับ","Sluice Gate Walkway":"ทางเดินริมประตูน้ำ","Small Harbor":"ท่าเรือเล็ก","Smokestack Ascent":"ทางขึ้นปล่องควัน","Smoldering Burnt Forest":"ป่าไหม้ถ่านคุ","Snow-Crushed Hut":"กระท่อมโดนหิมะทับ","Snowbound Hut":"กระท่อมจมหิมะ","Snowy Pine Forest":"ป่าสนหิมะ","Spore Gorge Descent":"ทางลงหุบสปอร์","Spore Tower Mushrooms":"เห็ดหอคอยสปอร์","Spring Cave":"ถ้ำตาน้ำ","Spring Cave Mouth":"ปากถ้ำตาน้ำ","Sprite Mushroom Village":"หมู่บ้านเห็ดพราย","Stable Yard":"ลานคอกม้า","Stacked Boat Pile":"กองเรือซ้อนสูง","Star Pit F1 · Glass Floor":"หลุมดาว ชั้น 1 · พื้นแก้ว","Star Pit F2 · Heart of the Star":"หลุมดาว ชั้น 2 · ใจกลางดาว","Statue Garden Gate":"ประตูสวนรูปปั้น","Stepped Falls":"น้ำตกขั้นบันได","Stepped Limestone Yard":"ลานหินปูนขั้นบันได","Still Moat":"คูเมืองน้ำนิ่ง","Still-Burning Forest":"ป่าที่ยังไหม้","Stilled Windmill":"กังหันลมหยุดหมุน","Stone Circle in the Field":"วงหินกลางทุ่ง","Stone Frog Yard":"ลานกบหิน","Stone Hut With Grass Roof":"กระท่อมหินหลังคาหญ้า","Stone Path in the Field":"ทางหินกลางทุ่ง","Stone Pier in the Lava":"ท่าหินกลางลาวา","Storm Shelter":"ที่หลบพายุ","Stump Field Edge":"ขอบทุ่งตอไม้","Sunken Drawbridge":"สะพานชักจม","Sunken Stone Path":"ทางหินจมน้ำ","Tall Grass Field Edge":"ขอบทุ่งหญ้าสูง","Tannery Alley":"ตรอกโรงฟอก","Tannery District":"ย่านโรงฟอกหนัง","Tar Bog":"หนองน้ำมันดิน","Temple District":"ย่านวิหาร","Temple District Gate":"ประตูย่านวิหาร","Temple Ledger Hall F1":"หอบัญชีใต้วิหาร ชั้น 1","Temple Ledger Hall F2 · Ledger Room":"หอบัญชีใต้วิหาร ชั้น 2 · ห้องบัญชี","Temple Puppet Works F1 · Cells":"โรงหุ่นใต้วิหาร ชั้น 1 · ห้องขัง","Temple Puppet Works F2 · Workbench":"โรงหุ่นใต้วิหาร ชั้น 2 · โต๊ะช่าง","The Highlands":"ที่ราบสูง","The House With a Lantern Still Lit":"บ้านที่ยังมีตะเกียง","The North":"ทางเหนือ","The Red South":"แดนใต้สีแดง","Thorned Flesh Hollow":"โพรงเนื้อหนาม","Thornrose Hill":"เนินกุหลาบหนาม","Tidal Mangrove":"ป่าชายเลนน้ำขึ้น","Travelers' Graveyard":"สุสานคนเดินทาง","Twin Obsidian Pillars":"เสาออบซิเดียนคู่","Under the Clock Tower":"ใต้หอนาฬิกา","Under the Fallen Mushroom Cap":"ใต้หมวกเห็ดล้ม","Under the Giant Ribs":"ใต้ซี่โครงยักษ์","Under the Water-Pump Wheel":"ใต้กังหันสูบน้ำ","Underground Workers' Camp":"ค่ายคนงานใต้ดิน","Unfinished Ship Frame":"โครงเรือไม่เสร็จ","Venom Mother Roots":"รากต้นแม่พิษ","Venom Root Cave B1":"ถ้ำรากแม่พิษ B1","Venom Root Cave B2 · Heart":"ถ้ำรากแม่พิษ B2 · หัวใจ","Village Entrance":"ทางเข้าหมู่บ้าน","Volcano Crater F1":"ปล่องภูเขาไฟ ชั้น 1","Volcano Crater F2 · Dragon Den":"ปล่องภูเขาไฟ ชั้น 2 · ถ้ำมังกร","Wanderers' Tent":"เต็นท์คนเร่ร่อน","Warden's Castle":"ปราสาทเจ้าด่าน","Waterfall Pool":"แอ่งน้ำตก","Waterfall Rock Yard":"ลานหินริมน้ำตก","Waterfall Steps":"ขั้นบันไดน้ำตก","Waterfall Summit Path":"ทางขึ้นยอดน้ำตก","Waterfall's End":"ปลายน้ำตก","Waterfront Warehouses":"ย่านโกดังริมน้ำ","Watermelon Farm Entrance":"ทางเข้าไร่แตงโม","Way Down to the Pumpkin Farm":"ทางลงไร่ฟักทอง","Weeping Fountain":"น้ำพุร้องไห้","Weeping Statue Garden":"สวนรูปปั้นร้องไห้","Well Yard Entrance":"ทางเข้าลานบ่อน้ำ","Wet Cliffside Path":"ทางเปียกริมหน้าผา","Whistlewind Cliff Plains":"ทุ่งลมหวีดหน้าผา","Whistling Pillar Pass":"ช่องเขาเสาหินหวีด","Whistling Stone Pillar":"เสาหินรูหวีด","White Bell Yard":"ลานระฆังขาว","White Salt Flats":"นาเกลือขาว","White Statue Garden":"สวนรูปปั้นขาว","Whitesmoke Stump Field":"ทุ่งตอไม้ควันขาว","Wild Apple Hill":"เนินแอปเปิลป่า","Wildfire Edge":"ขอบไฟป่า","Windborne Rock Isle":"เกาะหินลอยลม","Windmill Village":"หมู่บ้านกังหันลม","Windswept Cliff Top":"ยอดผาลมแรง","Windy Path":"ทางลมแรง","Wooden Bridge Entrance":"สะพานไม้ทางเข้า","Wooden Bridgehead":"หัวสะพานไม้","Wooden Fort on the Rock":"ป้อมไม้บนหิน","Wooden River Bridge":"สะพานไม้ข้ามแม่น้ำ","Woodpile Yard":"ลานกองไม้","Wreath Field Entrance":"ทางเข้าทุ่งพวงหรีด","Wrecked Wagon Train":"ขบวนเกวียนล่ม"};
  const gameUsesThai = () => /^th\b/i.test(document.documentElement.lang || '') ||
    /[\u0E00-\u0E7F]/.test(visible('#sq [data-f="zone"]')?.textContent || '');
  const mapLabel = name => gameUsesThai() ? (thaiMapNames[name] || name) : name;
  const mapBase = name => name?.split(' · ', 1)[0].trim().toLowerCase();
  const mapNameIndex = new Map();
  for (const [english, thai] of Object.entries(thaiMapNames)) {
    mapNameIndex.set(mapBase(english), english);
    mapNameIndex.set(mapBase(thai), english);
  }
  const mapAliases = value => {
    const base = mapBase(value);
    if (!base) return [];
    const english = mapNameIndex.get(base);
    return english ? [base, mapBase(english), mapBase(thaiMapNames[english])] : [base];
  };
  const canonicalMapName = value => {
    const english = mapNameIndex.get(mapBase(value));
    return english || value;
  };
  const subzoneParent = value => farmSubzones.get(value) || farmSubzones.get(canonicalMapName(value));
  const mapSortModes = {
    'level-asc': { field: 'level', direction: 1 },
    'level-desc': { field: 'level', direction: -1 },
    'exp-asc': { field: 'exp', direction: 1 },
    'exp-desc': { field: 'exp', direction: -1 }
  };
  const mapFitStates = {
    fit: { text: 'เหมาะกับเลเวล', pattern: ThaiPatterns.mapFit.fit },
    hard: { text: 'ยังยาก', pattern: ThaiPatterns.mapFit.hard },
    easy: { text: 'ง่ายไป EXP น้อย', pattern: ThaiPatterns.mapFit.easy }
  };
  const starterMaps = [
    { name: 'Pumpkin Patch', region: 'woods' },
    { name: 'Ant Mine B1', region: 'woods', path: ['farm', 'antmine1'] },
    ...['Brook Source', 'Clearbrook Frog Marsh', 'Logjam Creek',
      'Spring Cave', 'Head-High Grassland', 'Moonlit Meadow']
      .map(name => ({ name, region: 'woods' }))
  ];
  const farmSubzones = new Map([
    ['Giant Pumpkin Patch', 'Pumpkin Patch'],
    ['Cornfield', 'Pumpkin Patch'],
    ['Abandoned Logging Camp', 'Logjam Creek'],
    ['Waterfall Rock Yard', 'Stepped Falls'],
    ['Rope Bridge End', 'Cliff Rope Bridge']
  ]);
  const learnedFarmAreas = readFarmAreas();
  const forestCampZone = ThaiPatterns.forestCampZone;
  const farmPotions = ['ยาแดง', 'ยาฟ้า'];
  const potionColors = ['Red', 'Blue'];
  const potionSettingsOrder = [1, 0];
  const brewAmounts = [10, 50, 100];
  const shopQuantityLimit = 9999;
  const shopRetryDelayMs = 2000;
  const brewPauseMs = 1000;
  const brewRetryAfterMs = 45000;
  const brewConfirmTimeoutMs = 65000;
  const farmRetryDelayMs = 10000;
  const farmRetryLimit = 3;
  const farmRecoveryDelayMs = 30000;
  const farmRestartDelayMs = 30000;
  const farmRestartLimit = 3;
  const farmRestartResetMs = 10 * 60 * 1000;
  const postReviveWarpSettleMs = 1500;
  const helperWarpCooldownMs = 1550; // The game ignores another warp within 1,500 ms.
  const warpAttemptLimit = 3; // ลองวาร์ปซ้ำได้สูงสุด 3 รอบ ถ้าเกมยังไม่ย้ายแมพ (เซิร์ฟปิงเยอะ) แล้วค่อยเดิน
  // สุ่ม ±5 ให้จังหวะและเกณฑ์ไม่ซ้ำเป๊ะทุกครั้ง (หน้าตั้งค่ายังโชว์ค่าที่ผู้ใช้ตั้งเสมอ)
  // shift(value, amount, min, max) = value + จำนวนเต็มสุ่มใน -amount..+amount แล้วจำกัดใน [min, max]
  // หน่วยตามค่าที่ตั้ง: เกณฑ์ % ใช้ 0.05, คะแนนซ่อมและจำนวนขวดใช้ 5
  function shift(value, amount, min, max) {
    return Math.min(max, Math.max(min, value + Math.round((Math.random() * 2 - 1) * amount)));
  }
  // จำนวนซื้อ/ต้มต่อชนิด: สุ่ม ±5 ขวด ไม่ต่ำกว่า 1 (ต้นฉบับตรวจเพดานร้านมาแล้วที่จุดซื้อ)
  const jitteredPotionOrder = potions =>
    potions.map(potion => ({ ...potion, quantity: shift(potion.quantity, 5, 1, potion.quantity + 5) }));
  // รอสุ่มหน่วงในช่วง [minMs, maxMs] เช็กหยุด/ตายทุก 250 ms เหมือน waitFor
  async function jitterPause(signal, minMs, maxMs) {
    const until = performance.now() + minMs + Math.random() * (maxMs - minMs);
    while (performance.now() < until) {
      checkRunning(signal);
      checkAlive();
      await new Promise(resolve => setTimeout(resolve, Math.min(250, until - performance.now())));
    }
  }
  // เกณฑ์ % สุ่มครั้งเดียวตอนเริ่มรอบ แล้วใช้ค่าคงที่ตลอดรอบ (สุ่มตอนตรวจซ้ำจะกระโดดจนทริกผิดจังหวะ)
  // ถ้ายังไม่มีรอบทำงาน (กดทดสอบตรง) ให้ใช้ค่าที่ตั้งไว้ตรง ๆ
  let runThresholds = null;
  function rollRunThresholds() {
    runThresholds = {
      sellAt: shift(sellAt, 0.05, 0.4, 0.9),
      repairAt: shift(repairAt, 5, 10, 100),
      travelHealAt: shift(travelHealAt, 0.05, 0.3, 0.7),
      lowWarpAt: shift(lowWarpAt, 0.05, 0.1, 0.4),
      hpPotion: shift(hpPotion, 0.05, 0, 1),
      spPotion: shift(spPotion, 0.05, 0, 1),
    };
  }
  const activeSellAt = () => runThresholds ? runThresholds.sellAt : sellAt;
  const activeRepairAt = () => runThresholds ? runThresholds.repairAt : repairAt;
  const activeTravelHealAt = () => runThresholds ? runThresholds.travelHealAt : travelHealAt;
  const activeLowWarpAt = () => runThresholds ? runThresholds.lowWarpAt : lowWarpAt;
  const runOnce = action => action();
  const switchToShop = Symbol('switch to shop');
  const licenseLocked = Symbol('license locked');
  let run;
  let runDone;
  let licenseStop;
  let autoHandoff;
  let restartTimer = null;
  let restartCount = 0;
  let runStartedAt = 0;
  let farmRun = null; // รอบฟาร์มล่าสุด { action, destination } ไว้เริ่มใหม่เมื่อบอทหยุดเอง
  let shopTripPending = false;
  let scanning = false;
  let catalogScan;
  let startedAuto = false;
  let recording;
  let walkingToDestination = false;
  let lastHelperWarpAt = -Infinity;
  let nextReportCloseAt = 0;
  let tryReportCross = false;
  let trackingFarm = false;
  let farmSayCount = 0; // นับข้อความ say() ไว้ให้ watchdog ฝั่งขั้นงานรู้ว่ามีคืบหน้า
  let farmHistory = [];
  let farmLoot = [];
  let farmDaily = [];
  let stopVoice;
  let preferences = {};
  try {
    preferences = JSON.parse(localStorage.getItem(preferencesKey)) || {};
  } catch {
    // The helper still works when browser storage is unavailable.
  }
  try {
    const history = JSON.parse(localStorage.getItem(farmHistoryKey));
    if (Array.isArray(history)) {
      farmHistory = history.filter(entry => Number.isSafeInteger(entry?.at) &&
        entry.at >= 0 && entry.at <= 8640000000000000 && typeof entry.message === 'string')
        .slice(0, farmHistoryLimit);
    }
  } catch {
    // Keep an in-memory history if storage is unavailable.
  }
  try {
    const saved = JSON.parse(localStorage.getItem(farmLootKey));
    if (Array.isArray(saved)) farmLoot = saved.slice(0, farmLootLimit).map(normalizeFarmLoot).filter(Boolean);
  } catch {
    // Loot history is still available in the current tab.
  }
  try {
    const savedDaily = JSON.parse(localStorage.getItem(farmDailyKey));
    if (Array.isArray(savedDaily)) {
      farmDaily = savedDaily.filter(entry => typeof entry?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.day))
        .map(entry => ({
          day: entry.day,
          minutes: Number.isFinite(entry.minutes) ? Math.max(0, entry.minutes) : 0,
          expPercent: Number.isFinite(entry.expPercent) ? Math.max(0, entry.expPercent) : 0,
          netCoins: Number.isFinite(entry.netCoins) ? entry.netCoins : 0,
          kills: Number.isFinite(entry.kills) ? Math.max(0, entry.kills) : 0,
          deaths: Number.isFinite(entry.deaths) ? Math.max(0, entry.deaths) : 0,
          rare: Number.isFinite(entry.rare) ? Math.max(0, entry.rare) : 0
        })).slice(0, farmDailyLimit);
    }
  } catch {
    // Daily summary remains in memory for this tab.
  }
  let panelSide = preferences.panelSide === 'right' ? 'right' : 'left';
  let restockEnabled = preferences.restockEnabled === true;
  let restockMethod = preferences.restockMethod === 'buy' ? 'buy' : 'brew';
  let noDiscordNotify = preferences.noDiscordNotify === true;
  const savedMinimumPotionsBeforeSale = preferences.minimumPotionsBeforeSale;
  let minimumPotionsBeforeSale = Number.isSafeInteger(savedMinimumPotionsBeforeSale) &&
    savedMinimumPotionsBeforeSale >= 0 ? savedMinimumPotionsBeforeSale : 300;
  let restockSettings = potionColors.map((_, index) => {
    const saved = preferences.restockSettings?.[index];
    return {
      size: ['off', 'S', 'M', 'L'].includes(saved?.size) ? saved.size : 'S',
      threshold: Number.isSafeInteger(saved?.threshold) && saved.threshold >= 0 ? saved.threshold : 10,
      quantity: brewAmounts.includes(saved?.quantity) ? saved.quantity : 50,
      times: Number.isSafeInteger(saved?.times) && saved.times > 0 ? saved.times : 1
    };
  });
  let purchaseSettings = potionColors.map((_, index) => {
    const saved = preferences.purchaseSettings?.[index];
    return {
      size: ['off', 'S', 'M', 'L'].includes(saved?.size) ? saved.size : restockSettings[index].size,
      threshold: Number.isSafeInteger(saved?.threshold) && saved.threshold >= 0 ? saved.threshold : restockSettings[index].threshold,
      quantity: Number.isSafeInteger(saved?.quantity) && saved.quantity > 0 ? saved.quantity : 100
    };
  });
  const potionSizeOptions = '<option value="off">ข้ามยาชนิดนี้</option><option>S</option><option>M</option><option>L</option>';
  const ratioPref = (value, fallback, min = 0, max = 1) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.round(number * 100) / 100));
  };
  const ratioOptions = max => Array.from({ length: Math.round(max / 0.05) + 1 }, (_, index) => {
    const value = Number((index * 0.05).toFixed(2));
    return `<option value="${value}">${value ? Math.round(value * 100) + '%' : 'ไม่ใช้'}</option>`;
  }).join('');
  // เพดาน 85%: สุ่ม ±5% สูงสุดถึง 90% ถึง 90% เกมบังคับหยุด AUTO อยู่แล้ว ต้องกลับค่ายก่อน
  const sellAtOptions = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]
    .map(value => `<option value="${value}">${Math.round(value * 100)}%</option>`).join('');
  const repairAtOptions = [10, 20, 30, 50]
    .map(value => `<option value="${value}">${value}%</option>`).join('');
  const travelHealAtOptions = [0.3, 0.4, 0.5, 0.6, 0.7]
    .map(value => `<option value="${value}">${value * 100}%</option>`).join('');
  const lowWarpAtOptions = [0.1, 0.15, 0.2, 0.25, 0.3, 0.4]
    .map(value => `<option value="${value}">${value * 100}%</option>`).join('');
  let sellAt = ratioPref(preferences.sellAt, 0.85, 0.4, 0.85);
  // เกณฑ์เงินสด: ถึงเกณฑ์นี้แล้วฝากวัสดุแทนขาย กันตายเสียเงินสด 1% ของเงินทั้งหมด
  // 0 = ปิด (ขายตามเดิมทุกครั้ง) · อ่านผิด/อ่านไม่ได้ = ขายตามเดิม ไม่เดา
  const coinPref = value => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  };
  let sellCoinLimit = coinPref(preferences.sellCoinLimit);
  // ลำดับขั้นกลับค่ายที่ลากสลับได้ · ขายวัสดุล็อกเป็นขั้นแรกเสมอ (ต้องเปิดร้านและอ่านยอดเงินก่อน) ไม่อยู่ในรายการนี้
  const campStepIds = ['sellEquip', 'depositEquip', 'depositMaterials', 'repair'];
  const campStepOrder = (saved) => {
    const valid = (Array.isArray(saved) ? saved : []).filter(id => campStepIds.includes(id));
    return [...new Set([...valid, ...campStepIds])];
  };
  let campOrder = campStepOrder(preferences.campOrder);
  let repairAt = [10, 20, 30, 50].includes(Number(preferences.repairAt)) ? Number(preferences.repairAt) : 20;
  let travelHealAt = ratioPref(preferences.travelHealAt, 0.5, 0.3, 0.7);
  let lowWarpEnabled = preferences.lowWarp === true;
  let lowWarpAt = ratioPref(preferences.lowWarpAt, 0.2, 0.1, 0.4);
  let hpPotion = ratioPref(preferences.hpPotion, 0.5, 0, 1);
  let spPotion = ratioPref(preferences.spPotion, 0.2, 0, 1);
  let autoRest = preferences.autoRest === true;

  const panel = document.createElement('aside');
  panel.dataset.nightcampHelper = '';

  const helperToggleStyle = document.createElement('style');
  helperToggleStyle.textContent = 'html.nightcamp-helper-off [data-nightcamp-helper]{display:none!important}';
  document.head.append(helperToggleStyle);
  panel.style.cssText = 'position:fixed;top:166px;left:12px;z-index:2147483647;max-width:calc(100vw - 12px)';
  const helperPhrases = ['ยินดีรับใช้', 'วันนี้อากาศดี', 'พร้อมลุย', 'ลุยเลย!', 'ขอให้โชคดี', 'พักบ้างนะ', 'ฟาร์มสนุกดี', 'ตั้งใจทำงาน', 'คืนนี้สดใส', 'ระวังมอนนะ'];
  const pickHelperPhrase = () => helperPhrases[Math.floor(Math.random() * helperPhrases.length)];
  const logo = (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function')
    ? chrome.runtime.getURL('nightcamp-logo.png')
    : 'nightcamp-logo.png';
  const root = panel.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { font: 13.5px/1.45 'Segoe UI', system-ui, sans-serif; color: #e8edf5; pointer-events: auto }
      details { width: fit-content; max-width: calc(100vw - 12px) }
      :host(.dock-right) details { display: flex; flex-direction: column; align-items: flex-end; }
      summary { display: block; box-sizing: border-box; width: 54px; height: 54px; padding: 0;
        overflow: hidden; border: 1px solid #3d4f6f; border-radius: 14px; background: linear-gradient(135deg, #1a2332, #0f1724);
        box-shadow: 0 4px 12px #0008, 0 0 0 1px rgba(255,215,0,0.06);
        cursor: grab; touch-action: none; user-select: none; transition: box-shadow .2s ease, transform .15s ease; }
      summary:hover { box-shadow: 0 6px 16px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,215,0,0.12), 0 0 12px rgba(255,215,0,0.15); transform: translateY(-1px); }
      summary::-webkit-details-marker { display: none }
      summary:active { cursor: grabbing }
      summary img { display: block; width: 100%; height: 100%; object-fit: cover; pointer-events: none }
      .settings { width: 420px; max-width: calc(100vw - 34px); max-height: min(520px, calc(100vh - 100px));
        overflow-y: auto; margin-top: 5px; border: 1px solid #61749a; border-radius: 9px;
        padding: 7px 9px; background: #172841; box-shadow: 0 5px 16px #0007; font-size: 12.5px; box-sizing: border-box; }
      .settings [hidden], dialog [hidden] { display: none }
      header { color: #ffda82; font-weight: 700 }
      small { color: #bed0e8; font-weight: 400 }
      select, button, input[type="search"], dialog input[type="number"] { box-sizing: border-box; width: 100%; margin: 6px 0;
        padding: 6px 8px; border-radius: 5px; font: inherit }
      button { background: #ffcc55; color: #14233a; border: 0; font-weight: 700; cursor: pointer }
      button[data-record] { background: #253d5b; color: #f4f6fc }
      .settings select, .settings button, .settings input[type="search"] { margin: 3px 0; padding: 4px 6px }
      .utility-row { display: flex; gap: 5px; justify-content: flex-end; margin-top: 3px }
      .utility-row button, button[data-load-maps] { width: auto; font-size: 11.5px;
        background: #283f60; color: #f4f6fc }
       .farm-spot-actions { justify-content: flex-start; flex-wrap: wrap; }
      button[data-go-shop]:disabled { opacity: .55; cursor: default }
      button[data-map-picker]::after { content: '▾'; flex: none }
      button[data-map-picker][aria-expanded="true"]::after { content: '▴' }
      .map-picker-menu { padding: 4px; border: 1px solid #2d3f5a; border-radius: 8px; background: #0a1420; }
      input[type="search"] { background: #f4f6fc; color: #14233a; border: 1px solid #8799b3 }
      .map-results { max-height: 112px; overflow-y: auto;
        border-radius: 6px; padding: 2px; background: #0a1420; border: 1px solid #2d3f5a; }
      .map-results button { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1px 6px;
        margin: 0; text-align: left; background: transparent;
        color: #f4f6fc; font-weight: 500; overflow-wrap: anywhere }
      .map-results button:hover, .map-results button:focus-visible { background: #365173 }
      .map-result-meta { color: #b9cee9; font-size: 10px; font-weight: 400; white-space: nowrap }
      .map-results button[data-map-fit="fit"] { color: #a5e6b6 }
      .map-results button[data-map-fit="hard"] { color: #ffb0b0 }
      .map-results button[data-map-fit="easy"] { color: #aebbcf }
      .map-result-fit { font-size: 10px; font-weight: 400 }
      .map-results small { display: block; padding: 4px 6px }
      .map-picker-actions { display: flex; gap: 5px; align-items: center; flex-wrap: wrap }
      .map-picker-actions button { flex: none; white-space: nowrap; }
      label { display: block; margin-top: 6px }
      p { margin: 6px 0 0; overflow-wrap: anywhere }
      .ore-info { display: grid; grid-template-columns: 24px 1fr; align-items: center;
        gap: 7px; margin: 6px 0 8px; color: #bed0e8; font-size: 12px }
      .ore-icon { width: 24px; height: 24px; background-repeat: no-repeat }
      .ore-info a { color: #ffda82 }
      .restock-toggle { display: flex; align-items: start; gap: 5px }

      dialog { box-sizing: border-box; width: 460px; max-width: calc(100vw - 24px); max-height: calc(100dvh - 28px);
        overflow: auto;
        background: #10141c; color: #e9edf7; border: 1px solid #1f2637; border-radius: 12px; padding: 16px;
        box-shadow: 0 12px 36px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,215,0,0.04); }
      dialog::backdrop { background: #070e19a8 }
      dialog h2 { color: #ffd184; margin: 0 0 12px; font-size: 17px; font-weight: 700; letter-spacing: 0.2px; }
      dialog fieldset { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 10px;
        border: 1px solid #2a3a4f; border-radius: 6px; margin: 0 0 10px; padding: 5px 10px }
      dialog legend { color: #ffd184; padding: 0 5px }
      dialog input[type="number"], dialog select { border: 1px solid #3a4e6f;
        background: #0e1a2b; color: #eaf1ff; }
      dialog select option { background: #132136; color: #eaf1ff; }
      dialog input[type="checkbox"] { accent-color: #f0a13a; width: 17px; height: 17px; }
      .restock-actions { display: flex; gap: 8px; position: sticky; bottom: -16px; z-index: 1;
        margin: 10px -16px -16px; padding: 10px 16px 16px; background: #10141c; border-top: 1px solid #1f2637; }
      .restock-actions button { min-height: 34px; border-radius: 9px; background: #141926;
        border: 1px solid #1f2637; color: #e9edf7; font-size: 13px; font-weight: 600; }
      .restock-actions button:hover { background: #1b2230; border-color: #2f3a4e; }
      .restock-actions button[type="submit"] { background: #ffd184; border-color: #ffd184; color: #1a1206; font-weight: 700; }
      .restock-actions button[type="submit"]:hover { background: #ffdfa0; border-color: #ffdfa0; }
      .farm-history { list-style: none; margin: 8px 0; padding: 0 }
      .farm-summary-table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin: 6px 0 }
      .farm-summary-table th, .farm-summary-table td { padding: 4px 6px; border-bottom: 1px solid #2d3f5a; text-align: right; white-space: nowrap }
      .farm-summary-table th:first-child, .farm-summary-table td:first-child { text-align: left }
      .farm-history li { padding: 6px 4px; border-bottom: 1px solid #2d3f5a; overflow-wrap: anywhere; transition: background .12s ease; }
      .farm-history li:hover { background: #1a2840; }
      .farm-history time { display: block; color: #bed0e8; font-size: 11px }
      .farm-loot li { display: grid; grid-template-columns: 30px minmax(0, 1fr); align-items: center; gap: 8px }
      .farm-loot img { width: 30px; height: 30px; object-fit: contain }
      /* --- UI system unified (ทุกหน้า) --- */
      .settings { --muted:#a9c6e5; --faint:#93a6c2; }
      .settings :is(p, small, label, .tab-hint) { color:var(--muted); }
      .settings details, .settings section { margin:0; }
      .settings .tab-panel { min-width:0; }
      .settings .cb-grid { display:grid; grid-template-columns:1fr 1fr; gap:6px; margin:4px 0; }
      .settings .cb-grid > .cb-row { margin-top:0; min-width:0; }
      .settings .cb-row span, .settings .cb-row { overflow-wrap:anywhere; }
      .farm-summary-table { table-layout:fixed; }
      .farm-summary-table th, .farm-summary-table td { overflow:hidden; text-overflow:ellipsis; }
      /* Photos in Downloads/หน้าจอ: dialog 460px squeezed 7 columns; headers clipped.
         Give summary dialog more width, explicit column widths, and allow header wrap. */
      .farm-summary-table th:nth-child(1), .farm-summary-table td:nth-child(1) { width: 21%; }
      .farm-summary-table th:nth-child(2), .farm-summary-table td:nth-child(2) { width: 11%; }
      .farm-summary-table th:nth-child(3), .farm-summary-table td:nth-child(3) { width: 12%; }
      .farm-summary-table th:nth-child(4), .farm-summary-table td:nth-child(4) { width: 20%; }
      .farm-summary-table th:nth-child(5), .farm-summary-table td:nth-child(5) { width: 11%; }
      .farm-summary-table th:nth-child(6), .farm-summary-table td:nth-child(6) { width: 11%; }
      .farm-summary-table th:nth-child(7), .farm-summary-table td:nth-child(7) { width: 14%; }
      .farm-summary-table thead th { white-space: normal; overflow-wrap: anywhere; line-height: 1.25; }
      .farm-summary-table tr.no td { color: #7e92b0; }
      .farm-summary-table tr.no td:nth-child(2) { text-align: left; }
      /* Long checkbox labels with a trailing % select: keep select on first line, label wraps. */
      .settings .cb-row > select { flex:none; margin-left:auto; min-width:58px; width:58px; }
      .settings .cb-grid .cb-row { align-items: flex-start; }
      /* Settings rows with a trailing select: label wraps, select stays on the first line. */
      .settings .cb-row.cb-with-select { flex-wrap: nowrap; align-items: center; }
      .settings .cb-row.cb-with-select > span { min-width: 0; overflow-wrap: anywhere; }
      .settings .cb-filler { color: var(--faint); font-size: 11px; border: 0; background: transparent; padding: 3px 5px; display: flex; align-items: center; }
      .settings .cb-long-deposit { flex-wrap: wrap; }
      .settings .cb-long-deposit > span { min-width: 0; }
      /* --- compact dark layout + tabs --- */
      .settings { width: 420px; max-width: calc(100vw - 30px);
        overscroll-behavior: contain; scroll-padding-top: 46px; box-sizing: border-box; }
      .settings label { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px;
        margin-top: 6px; font-size: 12.5px; line-height: 1.4; color: #d6e3f5; }
      .settings label > select, .settings label > input { margin-top: 3px; }
      .settings select { min-height: 32px; }
      .settings select, .settings input[type="search"], .settings input[type="number"] {
        background: #0e1a2b; color: #eaf1ff; border: 1px solid #3a4e6f; }
      .settings select option { background: #132136; color: #eaf1ff; }
      .settings button { min-height: 36px; padding: 7px 9px; border: 1px solid #2d3f5a;
        background: #1e2d44; color: #eaf1ff; font-size: 12.5px; font-weight: 600;
        border-radius: 8px; touch-action: manipulation; user-select: none;
        transition: background .12s ease, border-color .12s ease, transform .08s ease, box-shadow .12s ease;
        overflow-wrap: break-word; white-space: normal; word-break: break-word; }
      .settings button:hover { background: #263a56; border-color: #4a658c; box-shadow: 0 2px 6px rgba(0,0,0,0.2); }
      .settings button:active { transform: translateY(1px); background: #1a2b42; }
      .settings button:focus-visible, .settings select:focus-visible, .settings input:focus-visible {
        outline: 2px solid #ffd700; outline-offset: 2px; box-shadow: 0 0 0 4px rgba(255,215,0,0.15); }
      .settings button:disabled { opacity: .5; cursor: not-allowed; transform: none; }
      .tab-panel[hidden] { display: none; }
      .tab-hint { margin: 2px 0 4px; color: #93a6c2; font-size: 11.5px; line-height: 1.5; }
      .section-title { display: block; margin: 6px 0 2px; padding: 4px 8px; border-radius: 8px; background: linear-gradient(90deg, rgba(255,215,0,0.15), rgba(255,215,0,0.02)); color: #ffd700; font-size: 12px; font-weight: 700; letter-spacing: 0.4px; box-shadow: 0 1px 4px rgba(0,0,0,0.2); text-shadow: 0 0 8px rgba(255,215,0,0.25); }
      .mode-row { display: flex; align-items: center; gap: 6px; margin: 4px 0 6px; flex-wrap: wrap; }
      .mode-row button[data-map-picker] { flex: 1 1 auto; min-width: 0; }
      .potion-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 4px 0; }
      .potion-row label { margin-top: 0; font-size: 11.5px; }
      .potion-row select { min-height: 30px; font-size: 11.5px; }
      /* more visible checkboxes */
      .settings .grade-chip { display:inline-flex; align-items:center; gap:2px; margin-left:2px; padding:2px 7px 2px 3px;
        border:1px solid var(--dash-line); border-radius:999px; background:var(--dash-panel-2); cursor:pointer; }
      .settings .grade-chip:has(input:checked) { border-color:#4a3a1c; background:#141a22; color:var(--dash-ink); }
      .check-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 4px 0; align-items: center; }
      .check-grid label { margin-top: 0; }
      .map-picker-btn, .save-spot-btn { width: auto !important; min-height: 30px; padding: 4px 8px; font-size: 11.5px; font-weight: 600; border-radius: 6px; cursor: pointer; white-space: nowrap; flex: none; }
      .test-actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
      .test-actions button { width: 100%; min-width: 0; min-height: 30px; font-size: 11px;
        padding: 4px 6px; white-space: normal; line-height: 1.2; overflow-wrap: break-word; word-break: break-word;
        text-align: left; display: flex; align-items: center; gap: 4px; border-radius: 6px;
        transition: background .15s ease, border-color .15s ease, transform .1s ease, box-shadow .15s ease; }
      .test-actions button:hover { background: #263a56; border-color: #5a7aa6; transform: translateY(-1px); box-shadow: 0 2px 6px rgba(0,0,0,0.2); }
      .test-log { list-style: none; margin: 4px 0 6px; padding: 0; max-height: 100px; overflow-y: auto;
        border: 1px solid #2d3f5a; border-radius: 6px; background: #0a1420; padding: 4px 6px; font-size: 11px; }
      .test-log li { padding: 2px 0; border-bottom: 1px dashed #1f2f4a; color: #a9c6e5; }
      .test-log li:last-child { border-bottom: 0; }
      .test-log time { color: #7c8aa4; margin-right: 4px; font-variant-numeric: tabular-nums; }
      button[data-map-picker] { display: flex; align-items: center; justify-content: space-between; gap: 5px;
        text-align: left; min-height: 27px }
      .map-picker-actions select { flex:1; min-width:0; box-sizing:border-box; background: #0e1a2b; color: #eaf1ff; border: 1px solid #3a4e6f; }
      .settings .map-results button { background: transparent; border: 0; color: #eaf1ff; }
      .settings .map-results button:hover, .settings .map-results button:focus-visible { background: #2b4466; }
      .settings .utility-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 6px; }
      .settings .utility-row > button { width: 100%; min-height: 34px; overflow-wrap: break-word; white-space: normal; word-break: break-word; }
      .settings .utility-row > button:only-child { grid-column: 1 / -1; }
      .settings small { color: #93a6c2; font-size: 11px; }
      .settings .restock-toggle { display: flex; align-items: center; gap: 6px; }
      .settings .discord-mute { display: flex; align-items: center; gap: 6px; margin: 9px 0 0;
        padding: 7px 8px; border: 1px solid #2a3d5a; border-radius: 7px;
        background: #0d1929; font-size: 11.5px; color: #c9d7ea; }
      /* no pulse: keep appearance calm / not like a bot overlay */
      summary.is-running { box-shadow: 0 3px 10px #0007, inset 0 0 0 1px #ffffff0d; }
      /* status dot on floating button */
      summary { position: relative; }
      summary::after { content: ''; position: absolute; right: 4px; bottom: 4px; width: 10px; height: 10px;
        border-radius: 50%; background: #6b7a90; border: 2px solid rgba(13,25,41,0.9);
        transition: background .25s, box-shadow .25s; }
      summary.is-running::after { background: #4ade80; box-shadow: 0 0 6px rgba(74,222,128,0.5); }
      /* no hover scale: keep calm */
      /* slide/fade panel open (override UA display:none so transitions run) */
      .settings { display: block !important; }
      details.is-minimized .settings { display: none !important; }
      details .settings { box-sizing: border-box; max-height: 0; opacity: 0; overflow: hidden;
        transform: translateY(-6px); margin-top: 0;
        transition: max-height .24s ease, opacity .18s ease, transform .18s ease, margin .18s ease;
        pointer-events: none; }
      details[open] .settings { max-height: min(520px, calc(100vh - 100px));
        opacity: 1; transform: translateY(0); margin-top: 5px; pointer-events: auto; overflow-y: auto; }
      /* minimize mode */
      details.is-minimized .settings { display: none !important; }
      details.is-minimized summary { width: 40px; height: 40px; border-radius: 50% !important; overflow: hidden; padding: 0; clip-path: circle(50%); }
      details.is-minimized summary img { border-radius: 50% !important; object-fit: cover; width: 100%; height: 100%; clip-path: circle(50%); display: block; }
      details.is-minimized summary::before { display: none; }
      /* contrast bump */
      .test-log { font-size: 11.5px; }
      .test-log li { line-height: 1.45; }
      /* minimize button */
      /* keep copy/debug buttons visible while scrolling long test log */
      .copy-row { display: flex; gap: 5px; position: sticky; bottom: 0;
        background: #172841; padding-top: 4px; z-index: 2; }
      .copy-row button { flex: 1 1 0; min-height: 26px; font-size: 11.5px; }
      /* empty state styling */
      .test-log li:only-child { color: #7c8aa4; font-style: italic; text-align: center; }
      /* drag affordance */
      summary { cursor: grab; }
      summary::before { content: '⋮⋮'; position: absolute; top: 2px; left: 50%; transform: translateX(-50%);
        font-size: 8px; color: #6b7a90; letter-spacing: -1px; pointer-events: none; opacity: 0.6; }
          @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; } }
      /* --- แดชบอร์ดควบคุมงาน MR.Camp — โทเคนตาม DESIGN.md (โหมด Operate)
         บล็อกนี้อยู่ท้ายสุดและชนะกฎ .settings ด้านบนทั้งหมด: แก้ .settings ให้แก้ที่นี่
         ห้ามเพิ่มกฎ .settings เปล่า ๆ หลังบล็อกนี้ (ยกเว้นกฎ :host(.dock-apart) ด้านล่าง) --- */
      .settings { --dash-bg:#080a0f; --dash-panel:#10141c; --dash-panel-2:#141926; --dash-line:#1f2637; --dash-line-soft:#171d29;
        --dash-ink:#e9edf7; --dash-muted:#8b95ab; --dash-faint:#77839b; --dash-gold:#ffd184;
        --dash-green:#3ddc97; --dash-red:#ff5d73; --dash-focus:#ffd184; --dash-radius:9px;
        display:flex !important; flex-direction:column; gap:0; padding:0; overflow:hidden !important;
        background:var(--dash-bg); border:1px solid var(--dash-line); border-radius:10px;
        box-shadow:0 16px 40px rgba(0,0,0,.55); font-size:13px; line-height:1.5; }
      .settings header { order:-2; flex:none; display:flex; align-items:center; gap:6px 8px;
        margin:0; padding:11px 12px 12px; border:0; border-bottom:1px solid var(--dash-line);
        border-radius:0; background:var(--dash-panel); box-shadow:none; }
      .settings header .head-left { display:flex; align-items:baseline; gap:8px; min-width:0; margin-right:auto; }
      .settings header .head-left > span { font-size:14px; font-weight:700; letter-spacing:.2px; color:var(--dash-ink); white-space:nowrap; }
      .settings header .head-left > span::before { content:''; display:inline-block; width:6px; height:6px; margin-right:6px;
        border-radius:50%; background:var(--dash-green); vertical-align:1px; }
      .settings header [data-helper-phrase] { display:none; }
      .settings > [data-status-text] { order:40; flex:none; min-width:0; margin:8px 12px 10px; padding:8px 10px 8px 26px;
        border:1px solid var(--dash-line); border-radius:8px; background:var(--dash-panel-2); color:var(--dash-ink); font-size:13px; font-weight:600; line-height:1.5;
        white-space:normal; overflow-wrap:anywhere; position:relative; min-height:32px; box-shadow: inset 0 1px 3px rgba(0,0,0,.25); }
      .settings > [data-status-text]::before { content:''; position:absolute; left:12px; top:14px; width:7px; height:7px;
        border-radius:50%; background:var(--dash-green); }
      .settings > [data-status-text][data-status-state="running"]::before { background:var(--dash-gold); }
      /* สีข้อความตามสถานะจริง: ready พร้อม · running กำลังทำ · done เสร็จ · error พัง · warn เตือน · stopped/skipped หยุด/ข้าม */
      .settings > [data-status-text][data-status-state="running"] { color:var(--dash-gold); border-color:#54452a; }
      .settings > [data-status-text][data-status-state="done"] { color:var(--dash-green); border-color:#2a6b4d; }
      .settings > [data-status-text][data-status-state="error"] { color:var(--dash-red); border-color:#6e2a36; }
      .settings > [data-status-text][data-status-state="warn"] { color:#ffab5e; border-color:#6e4a2a; }
      .settings > [data-status-text][data-status-state="stopped"] { color:var(--dash-muted); }
      .settings > [data-status-text][data-status-state="skipped"] { color:var(--dash-faint); }
      .settings .head-actions { display:flex; gap:6px; flex:none; }
      .settings .head-actions .min-btn { width:auto; min-width:30px; min-height:30px; padding:0; border-radius:8px;
        font-size:14px; font-weight:700; background:#1b2230; border:1px solid #39445c; color:var(--dash-ink); box-shadow:0 1px 3px rgba(0,0,0,.35); }
      .settings .head-actions .min-btn:hover { background:#232c3d; border-color:#55627e; color:#fff; }
      .settings .main-tip { margin: 14px 0 0; padding: 9px 10px; border: 1px solid var(--dash-line); border-radius: var(--dash-radius);
        background: var(--dash-panel-2); color: var(--dash-muted); font-size: 12px; line-height: 1.55; }
      .settings .main-tip strong { color: var(--dash-gold); font-weight: 700; }
      .settings .tabs { position:static; order:-1; display:grid; grid-template-columns:repeat(4,1fr); gap:0; flex:none;
        margin:0; padding:0 6px; border:0; border-bottom:1px solid var(--dash-line); border-radius:0;
        background:var(--dash-panel); box-shadow:none; }
      .settings .tabs button { width:auto; min-height:34px; margin:0; padding:4px 2px; border:0; border-radius:0;
        background:transparent; color:var(--dash-muted); font-size:13px; font-weight:600;
        box-shadow:inset 0 -2px 0 transparent; transition:color .14s ease; }
      .settings .tabs button:hover { background:transparent; color:var(--dash-ink); }
      .settings .tabs button.is-active { background:transparent; color:var(--dash-gold); box-shadow:inset 0 -2px 0 var(--dash-gold); }
      .settings .tab-panel { flex:1 1 auto; min-height:0; overflow-y:auto; padding:14px 12px 16px;
        scrollbar-width:thin; scrollbar-color:#2b3446 transparent; }
      .settings .tab-panel::-webkit-scrollbar { width:8px; }
      .settings .tab-panel::-webkit-scrollbar-thumb { background:#2b3446; border-radius:8px; }
      .settings .tab-panel::-webkit-scrollbar-thumb:hover { background:#3a465c; }
      .settings .tab-panel::-webkit-scrollbar-track { background:transparent; }
      .settings section[data-farm-settings], .settings section[data-mine-settings], .settings section[data-quest-settings] {
        padding:0; border:0; border-radius:0; background:transparent; }
      .settings .section-title { display:block; margin:20px 0 8px; padding:0 0 6px;
        border:0; border-bottom:1px solid var(--dash-line); background:transparent; color:var(--dash-faint);
        font-size:12px; font-weight:600; letter-spacing:.02em; text-transform:none;
        text-shadow:none; box-shadow:none; text-align:left; }
      .settings .section-title:first-child { margin-top:0; }
      .settings label.cb-row, .settings .cb-filler { display:flex; align-items:center; gap:4px 8px; flex-wrap:wrap;
        min-height:32px; margin-top:4px; padding:6px 10px; border-radius:var(--dash-radius);
        border:1px solid var(--dash-line-soft); background:var(--dash-panel-2); font-size:13px; }
      .settings label.cb-row { transition:background .14s ease, border-color .14s ease; }
      .settings label.cb-row:hover { background:#1a212d; border-color:var(--dash-line); }
      .settings label.cb-row:has(> input[type="checkbox"]:checked) { border-color:#54452a; background:#181d26; }
      .settings .cb-grid, .settings .check-grid { gap:6px; margin-top:6px; }
      .settings :is(select, input[type="search"], input[type="number"]) { min-height:28px; border-radius:8px;
        border:1px solid var(--dash-line); background:var(--dash-bg); color:var(--dash-ink); font-size:13px;
        font-variant-numeric:tabular-nums; }
      .settings button { min-height:32px; border-radius:var(--dash-radius); border:1px solid var(--dash-line);
        background:var(--dash-panel-2); color:var(--dash-ink); font-size:13px; font-weight:600; box-shadow:none; }
      .settings button:hover { background:#1b2230; border-color:#2f3a4e; }
      .settings button[data-start] { min-height:42px; border-radius:var(--dash-radius); font-size:14px; font-weight:700;
        background:var(--dash-gold); border-color:var(--dash-gold); color:#1a1206; letter-spacing:.1px;
        box-shadow:0 1px 0 rgba(255,255,255,.18) inset, 0 6px 16px rgba(0,0,0,.32); }
      .settings button[data-start]:hover { background:#ffdfa0; border-color:#ffdfa0; }
      .settings button[data-start].is-stop { background:var(--dash-red); border-color:var(--dash-red); color:#fff5f5; }
      .settings button[data-start].is-stop:hover { background:#ff7286; border-color:#ff7286; }
      .settings button[data-start]:disabled { background:#1a1d24; border-color:#262b36; color:#6b7385; }
      .settings .main-start { order:20; flex:none; padding:8px 12px 10px; border-top:1px solid var(--dash-line); background:var(--dash-panel); }
      .settings .main-start button[data-start] { width:100%; }
      .settings .shop-restock-row { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; gap:6px; margin-top:6px; }
      .settings .shop-restock-row button { min-height:32px; }
      .settings .mode-head { display:flex; align-items:center; gap:8px; }
      .settings .mode-head .section-title { flex:1 1 auto; margin:0; }
      .settings .mode-head select { flex:none; width:auto; min-width:104px; min-height:30px; }
      .settings .boss-escape-group { gap:6px; margin-top:14px; padding:10px; border:1px solid #24382e;
        border-radius:var(--dash-radius); background:#0d1411; }
      .settings .boss-escape-map { color:#a3b8ab; font-size:12px; }
      .settings .boss-escape-suitability { color:var(--dash-green); font-size:12px; }
      .settings .mode-row button { min-height:32px; border-radius:var(--dash-radius); }
      .settings .map-picker-menu { padding:8px; border:1px solid var(--dash-line); border-radius:var(--dash-radius); background:var(--dash-panel); }
      .settings .map-results button[data-map-fit="fit"] { border-color:#2a6b4d; background:#0f241a; }
      .settings .map-results button[data-map-fit="hard"] { border-color:#6e3a30; background:#241311; }
      .settings .map-results button[data-map-fit="easy"] { border-color:#5a4a1e; background:#1d1809; }
      .settings .test-actions { gap:6px; }
      .settings .history-views { display:grid; grid-template-columns:repeat(3,1fr); gap:4px; margin:0 0 12px; }
      .settings .history-views button { min-height:30px; padding:4px 2px; font-size:12px; }
      .settings .history-views button[aria-pressed="true"] { background:#181d26; border-color:#54452a; color:var(--dash-gold); }
      .settings .history-views button[aria-pressed="false"] { background:var(--dash-panel-2); border-color:var(--dash-line); color:var(--dash-muted); }
      .settings [data-history-summary-view] { overflow-x:auto; }
      .settings .farm-history li { padding:6px 8px; border:1px solid var(--dash-line-soft); border-radius:var(--dash-radius); background:var(--dash-panel-2); }
      .settings .farm-history time { color:var(--dash-faint); }
      .settings dialog { border-radius:16px; }
      .settings :is(button, select, input):focus-visible {
        outline:2px solid var(--dash-focus); outline-offset:2px; box-shadow:0 0 0 4px rgba(255,209,132,.18); }
      .settings ::selection { background:#3a3018; color:#ffeec4; }
      .settings .cb-row.grp-potion { border-color:#43303a; background:var(--dash-panel-2); }
      .settings .cb-row.grp-shop { border-color:#43391f; background:var(--dash-panel-2); }
      .settings .cb-row.grp-sell-equip { border-color:#33304f; background:var(--dash-panel-2); }
      .settings .cb-row.grp-potion:hover, .settings .cb-row.grp-shop:hover,
      .settings .cb-row.grp-sell-equip:hover { background:#1a212d; }
      .settings .camp-flow { position:relative; display:grid; gap:8px; margin-top:6px; padding-left:24px; }
      .settings .camp-flow::before { content:""; position:absolute; left:9px; top:8px; bottom:8px; width:2px;
        background:var(--dash-line); border-radius:2px; }
      .settings .camp-endpoint { padding:8px 10px; border:1px solid #54452a; border-radius:var(--dash-radius);
        background:#181d26; color:var(--dash-gold); font-size:13px; font-weight:700; }
      .settings .camp-endpoint-head { display:flex; align-items:center; gap:8px; }
      .settings .camp-endpoint [data-camp-reset], .settings .camp-endpoint [data-camp-test] { width:auto; padding:2px 8px; min-height:24px;
        font-size:11.5px; font-weight:600; background:transparent; border:1px solid #54452a; color:var(--dash-gold); }
      .settings .camp-endpoint:not(.camp-endpoint--start) { display:flex; align-items:center; }
      .settings .camp-endpoint [data-camp-test] { margin-left:auto; }
      .settings .camp-endpoint [data-camp-start-caret] { margin-left:auto; flex:none; width:34px; height:34px; padding:0; border-radius:50%;
        border:1px solid #54452a; background:transparent; color:var(--dash-gold); font-size:16px; font-weight:700; line-height:1; cursor:pointer;
        display:flex; align-items:center; justify-content:center; }
      .settings .camp-endpoint [data-camp-reset]:hover, .settings .camp-endpoint [data-camp-test]:hover,
      .settings .camp-endpoint [data-camp-start-caret]:hover { background:#1b2230; border-color:var(--dash-gold); }
      .settings .camp-start-body { display:none; margin-top:8px; }
      .settings .camp-endpoint.is-open .camp-start-body { display:block; }
      .settings .camp-start-list { margin:0; padding-left:18px; color:var(--dash-muted); font-size:12px; font-weight:400; line-height:1.55; }
      .settings .camp-steps { display:grid; gap:8px; }
      .settings .camp-step { position:relative; padding:8px 10px; border:1px solid var(--dash-line-soft); border-radius:var(--dash-radius);
        background:var(--dash-panel-2); }
      .settings .camp-step::before { content:attr(data-camp-num); position:absolute; left:-24px; top:8px;
        width:20px; height:20px; border-radius:50%; border:1px solid var(--dash-line); z-index:1;
        background:var(--dash-panel); color:var(--dash-faint); font-size:11px; font-weight:700;
        display:flex; align-items:center; justify-content:center; }
      .settings .camp-step.is-open { border-color:#54452a; }
      .settings .camp-step.is-open::before { border-color:#54452a; color:var(--dash-gold); }
      .settings .camp-step:not(.camp-step--locked) { cursor:grab; }
      .settings .camp-step:not(.camp-step--locked):active { cursor:grabbing; }
      .settings .camp-step--locked { cursor:default; border-color:#54452a; }
      .settings .camp-step.dragging { border-color:#ffbe5c; box-shadow:0 0 0 2px #ffbe5c88, 0 3px 10px #0008; opacity:.85; }
      .settings .camp-step-head { display:flex; align-items:center; gap:8px; width:100%; margin:0; padding:0;
        color:var(--dash-ink); font-size:13px; font-weight:700; text-align:left; user-select:none; }
      .settings .camp-step:not(.camp-step--locked) .camp-step-head:hover { color:var(--dash-gold); }
      .settings .camp-step-head .camp-step-caret { margin-left:auto; flex:none; width:34px; height:34px; padding:0; border-radius:50%;
        border:1px solid var(--dash-line); background:var(--dash-panel); color:var(--dash-gold); font-size:16px; font-weight:700;
        display:flex; align-items:center; justify-content:center; line-height:1; cursor:pointer; }
      .settings .camp-step-head .camp-step-caret:hover { border-color:var(--dash-gold); }
      .settings .camp-step-head .camp-step-state { color:var(--dash-muted); font-size:11px; font-weight:400; }
      .settings .camp-path { margin-top:10px; padding:8px 10px; border:1px solid var(--dash-line-soft);
        border-radius:var(--dash-radius); background:var(--dash-panel-2); }
      .settings .camp-path-label { display:block; color:var(--dash-faint); font-size:11px; margin-bottom:6px; }
      .settings .camp-path-chips { display:flex; flex-wrap:wrap; gap:4px; align-items:center; }
      .settings .camp-path-chip { padding:2px 8px; border-radius:999px; border:1px solid var(--dash-line);
        background:var(--dash-panel); color:var(--dash-muted); font-size:12px; }
      .settings .camp-path-chip.is-first { border-color:#54452a; background:#181d26; color:var(--dash-gold); font-weight:700; }
      .settings .camp-path-chip.is-open { border-color:var(--dash-gold); color:var(--dash-gold); }
      .settings .camp-path-chip.is-done { border-color:#2a6b4d; background:#0f241a; color:var(--dash-green); }
      .settings .camp-path-chip.is-running { border-color:var(--dash-gold); background:#ffd184; color:#1a1206; font-weight:700; }
      .settings .camp-path-chip.is-skipped { border-color:var(--dash-line); background:transparent; color:var(--dash-faint); text-decoration:line-through; }
      .settings .camp-path-arrow { color:var(--dash-faint); font-size:11px; }
      .settings .camp-step-body { display:none; margin-top:6px; }
      .settings .camp-step.is-open .camp-step-body { display:block; }
      .settings .camp-step-body .camp-step-detail { display:grid; gap:4px; margin-top:4px; }
      .settings .camp-step-body .camp-step-detail .cb-row { margin-top:0; }
      .settings .camp-step-main, .settings .camp-step-note { display:flex; align-items:center; gap:4px 8px; flex-wrap:wrap;
        min-height:28px; font-size:13px; }
      .settings .camp-step-note { color:var(--dash-muted); }
      .settings input[type="checkbox"] { flex:none; width:18px; height:18px; margin:0 2px 0 0;
        accent-color:var(--dash-gold); cursor:pointer; }
      .settings .cb-row.is-important { border-color:#54452a; background:#181d26; color:var(--dash-ink); }
      .settings .cb-row.is-important:hover { border-color:#6b5a34; background:#1a202a; }
      .settings .map-picker-btn, .settings .save-spot-btn { background:var(--dash-panel-2); border:1px solid var(--dash-line); color:var(--dash-ink); }
      .settings .map-picker-btn:hover, .settings .save-spot-btn:hover { background:#1b2230; border-color:#2f3a4e; }
      /* --- แยกจอแบบในรูป: ไม่มีปุ่มไอคอนลอย แผงชิดบน-ล่างเต็มจอ เกมหดไปข้างที่ไม่มีแผง ---
         summary (ไอคอนลอย) ถูกซ่อนในโหมดนี้ และแผง settings สูงเต็ม 100vh ชิดขอบ 0px ทั้งบนและล่าง
         โหมดครึ่งจอ: แผงทับเกมเฉย ๆ ไม่แตะ panelLeft/panelTop ที่บันทึกไว้ --- */
      :host(.dock-apart) details { width: min(420px, calc(100vw - 12px)); height: 100vh; }
      :host(.dock-apart) details summary { display: none !important; }
      :host(.dock-apart) details .settings { width: 420px; max-width: calc(100vw - 12px);
        height: 100vh; max-height: 100vh; margin-top: 0; border-radius: 0; border-top-width: 0; border-bottom-width: 0; }
      :host(.dock-apart) details[open] .settings { height: 100vh; max-height: 100vh; }
      :host(.dock-apart) details.is-minimized { height: auto; }
      :host(.dock-apart) details:not([open]) .settings { display: none !important; }
      :host(.dock-apart) { pointer-events: none; }
      /* dialog is a sibling of details, so it needs its own pointer-events back */
      :host(.dock-apart) dialog { pointer-events: auto; }
      :host(.dock-apart) details { position: relative; transition: transform .24s cubic-bezier(.2,.8,.2,1); }
      :host(.dock-apart.dock-right.dock-hidden) details { transform: translateX(calc(100% - 18px)); }
      :host(.dock-apart.dock-left.dock-hidden) details { transform: translateX(calc(-100% + 18px)); }
      /* hidden: clip the 19px of panel edge that stays on screen until the slide ends, then hide it */
      :host(.dock-apart.dock-hidden) details .settings { clip-path: inset(0 0 0 19px);
        visibility: hidden; transition: visibility 0s linear .24s; }
      /* dock-tab อยู่นอก .settings โทเคน --dash-* จึงไปไม่ถึง: ค่าทองด้านล่างตั้งใจให้ตรง --dash-gold / สว่าง #ffdfa0 / ตัวหนังสือ #1a1206 */
      .dock-tab { display: none; }
      :host(.dock-apart) .dock-tab { display: flex; align-items: center; justify-content: center; position: absolute; top: 50%;
        transform: translateY(-50%); width: 18px; height: 60px; padding: 0; margin: 0; border: 1px solid #ffd184;
        background: #ffd184; color: #1a1206; font-size: 18px; font-weight: 700; line-height: 1; cursor: pointer; z-index: 6;
        box-shadow: 0 0 10px rgba(255,209,132,.35), 0 4px 12px rgba(0,0,0,.45); }
      :host(.dock-apart.dock-right) .dock-tab { left: -10px; border-radius: 9px 0 0 9px; border-right-width: 0; }
      :host(.dock-apart.dock-right.dock-hidden) .dock-tab { left: 0; }
      :host(.dock-apart.dock-left) .dock-tab { right: -10px; border-radius: 0 9px 9px 0; border-left-width: 0; }
      :host(.dock-apart.dock-left.dock-hidden) .dock-tab { right: 0; }
      :host(.dock-apart.dock-right:not(.dock-hidden)) .dock-tab::before { content: '›'; }
      :host(.dock-apart.dock-right.dock-hidden) .dock-tab::before { content: '‹'; }
      :host(.dock-apart.dock-left:not(.dock-hidden)) .dock-tab::before { content: '‹'; }
      :host(.dock-apart.dock-left.dock-hidden) .dock-tab::before { content: '›'; }
      :host(.dock-apart) .dock-tab:hover { background: #ffdfa0; }
      :host(.dock-apart) .dock-tab:focus-visible { outline: 2px solid #ffd184; outline-offset: 2px; }
      :host(.dock-apart.dock-right) details { align-items: stretch; width: 420px; max-width: calc(100vw - 12px); pointer-events: none; }
      :host(.dock-apart.dock-right) details > * { pointer-events: auto; }
      :host(.dock-apart.dock-left) details { align-items: stretch; width: 420px; max-width: calc(100vw - 12px); pointer-events: none; }
      :host(.dock-apart.dock-left) details > * { pointer-events: auto; }
</style>
    <details>
      <summary aria-label="MR.Camp" title="คลิกเพื่อเปิด · ลากเพื่อย้าย">
        <img src="${logo}" alt="" draggable="false">
      </summary>
      <button type="button" class="dock-tab" data-dock-tab title="พับ MR.Camp" aria-label="พับ MR.Camp"></button>
      <div class="settings">
      <header><div class="head-left"><span>MR.Camp</span> <small data-helper-phrase>${pickHelperPhrase()}</small></div><div class="head-actions"><button type="button" class="min-btn" data-panel-side title="ย้ายแผงไปด้านขวา" aria-label="ย้ายแผงไปด้านขวา">⇥</button><button type="button" class="min-btn" data-minimize title="ย่อแผง" aria-label="ย่อแผง">−</button></div></header>
      <div class="tabs" role="tablist" aria-label="เมนู MR.Camp">
        <button type="button" class="is-active" data-helper-tab="main" role="tab" aria-selected="true">หลัก</button>
        <button type="button" data-helper-tab="settings" role="tab" aria-selected="false">ตั้งค่า</button>
        <button type="button" data-helper-tab="test" role="tab" aria-selected="false">ทดสอบ</button>
        <button type="button" data-helper-tab="history" role="tab" aria-selected="false">ประวัติ</button>
      </div>
      <div class="tab-panel" data-helper-panel="main">
      <div class="mode-head">
      <span class="section-title">โหมดการทำงาน</span>
        <select aria-label="โหมดการทำงาน" data-mode>
          <option value="farm">ฟาร์ม</option>
          <option value="mine">ขุด</option>
          <option value="quest">เควส</option>
        </select>
      </div>
      <div class="mode-row">
        <button type="button" data-map-picker aria-expanded="false" aria-controls="nightcamp-map-picker" class="map-picker-btn">แมพ</button>
        <button type="button" data-toggle-farm-spot class="save-spot-btn">ปักหมุด</button>
      </div>
      <div class="cb-grid">
        <label class="cb-row" title="ใช้เหรียญตามราคาที่เกมแสดง ถ้าวาร์ปไม่ได้จะเดิน"><input type="checkbox" data-farm-warp> วาร์ปไปแมพฟาร์มเมื่อทำได้</label>
        <label class="cb-row is-important" title="ถ้าบอทหยุดเองจากข้อผิดพลาด จะเริ่มฟาร์มใหม่อัตโนมัติ สูงสุด 3 ครั้ง"><input type="checkbox" data-auto-restart> เริ่มใหม่เมื่อหยุด</label>
      </div>
      <select aria-label="แผนที่ฟาร์ม" hidden></select>
      <small data-farm-spot-label hidden></small>
      <div id="nightcamp-map-picker" class="map-picker-menu" data-map-menu hidden>
        <input type="search" data-map-search aria-label="ค้นหาแผนที่ฟาร์ม" aria-controls="nightcamp-map-results"
          placeholder="พิมพ์ชื่อแมพ…" autocomplete="off" spellcheck="false">
        <div class="map-results" id="nightcamp-map-results" data-map-results role="group"
          aria-label="ผลการค้นหาแผนที่" hidden></div>
         <div class="map-picker-actions">
           <select data-map-sort aria-label="เรียงผลค้นหาแมพ">
             <option value="match">ตามคำค้น</option>
             <option value="level-asc">เลเวลน้อยก่อน</option>
             <option value="level-desc">เลเวลมากก่อน</option>
             <option value="exp-desc">EXP มากก่อน</option>
             <option value="exp-asc">EXP น้อยก่อน</option>
           </select>
           <button type="button" data-load-maps>โหลดแมพจากเกม</button>
         </div>
         <div class="utility-row farm-spot-actions">
           <button type="button" data-hide-farm-map>ลบแมพที่เลือก</button>
           <button type="button" data-restore-farm-maps hidden>คืนแมพที่ลบ</button>
         </div>
      </div>

      <div class="boss-escape-group">
        <label class="cb-row boss-escape-toggle" title="เจอบอสเกิดตอนฟาร์ม: หยุด AUTO แล้ววาร์ปไปแมพสำรองที่เลือกไว้ในแชนแนลเดิม ฟาร์มต่อที่นั่น บอสหมดเวลาแล้วกลับจุดเดิม ไม่จอดค่าย"><input type="checkbox" data-boss-escape> <span>หนีบอสไปแมพสำรอง</span></label>
        <label class="boss-escape-map" data-boss-escape-map-row hidden title="แมพสำรองตอนหนีบอส ต้องวาร์ปได้และไม่เป็นดัน เลือกจากแมพที่เหมาะกับเลเวล EXP ขึ้น เหมาะสมกับเวลา ใช้แมพเดียวกันทุกจอ (เก็บในไฟล์กลางของโปรแกรม)"><span>แมพสำรองหนีบอส</span> <select data-boss-escape-map aria-describedby="nightcamp-boss-suitability" aria-label="แมพสำรองหนีบอส"></select></label>
        <small class="boss-escape-suitability" id="nightcamp-boss-suitability" data-boss-suitability hidden></small>
      </div>
      <p class="main-tip" data-main-tip><strong>💡 ทิป:</strong> โปรแกรมสุ่มเกณฑ์ทุกอย่างนิดหน่อยในแต่ละรอบ (เช่น ขาย 85% อาจเริ่มที่ 80–90%) เพื่อให้จังหวะไม่ซ้ำเดิม ค่าที่ตั้งไว้ไม่เปลี่ยนครับ</p>
      </div>
      <div class="main-start">
        <button type="button" data-start>▶ เริ่มฟาร์ม</button>
      </div>
      <p role="status" data-status-text data-status-state="ready">พร้อม</p>
      <div class="tab-panel" data-helper-panel="settings" hidden>
      <section data-farm-settings>
        <span class="section-title">ยา & การพัก</span>
          <div class="potion-row">
            <label>ยาแดง <select data-hp-potion>${ratioOptions(1)}</select></label>
            <label>ยาฟ้า <select data-sp-potion>${ratioOptions(1)}</select></label>
          </div>
          <div class="check-grid">
            <label class="cb-row"><input type="checkbox" data-auto-rest> นั่งพักเมื่อยาหมด</label>

          </div>
          <div class="cb-grid">
            <label class="cb-row cb-with-select grp-potion"><input type="checkbox" data-travel-heal> <span>ยาแดงระหว่างทาง</span> <select data-travel-heal-at>${travelHealAtOptions}</select></label>
            <label class="cb-row cb-with-select grp-potion"><input type="checkbox" data-low-warp> <span>วาร์ปเลือดน้อย</span> <select data-low-warp-at>${lowWarpAtOptions}</select></label>
            <label class="cb-row restock-toggle grp-potion"><input type="checkbox" data-restock> เติมยา</label>
            <span class="cb-filler" aria-hidden="true">เติมยาเมื่อยาหมดก่อนขาย</span>
          </div>

          <div class="shop-restock-row">
            <button type="button" data-go-shop title="วาร์ปกลับค่ายกลางป่า 20 เหรียญ แล้วเดินไปร้านลุงโกโก้">ไปร้าน</button>
            <button type="button" data-restock-edit hidden>ตั้งค่าเติมยา</button>
          </div>

        <span class="section-title">ขาย & ซ่อม</span>
          <p class="tab-hint">ลากทั้งแถบของขั้นเพื่อสลับลำดับ · กดปุ่ม + / − ด้านขวาเพื่อเปิดค่าข้างใน (ทีละขั้น) · ขั้นขายวัสดุล็อกไว้ ย้ายไม่ได้</p>
          <div class="camp-flow" data-camp-flow>
            <div class="camp-endpoint camp-endpoint--start" aria-label="จุดเริ่ม">
              <div class="camp-endpoint-head"><span>กลับค่าย</span><button type="button" data-camp-start-caret aria-expanded="false" title="ดูเหตุที่ทำให้กลับค่าย" aria-label="ดูเหตุที่ทำให้กลับค่าย">+</button><button type="button" data-camp-reset title="เรียงขั้นกลับค่ายเป็นลำดับแรก ขายวัสดุ → ขายอุปกรณ์ → ฝากอุปกรณ์ → ฝากวัสดุ → ซ่อม">ค่าเริ่มต้น</button></div>
              <div class="camp-start-body"><ul class="camp-start-list">
                <li>กระเป๋าหนักถึงเกณฑ์ขาย <b data-camp-start-sellat></b></li>
                <li>ยาหมดหรือยาใกล้หมด</li>
                <li>เลือดต่ำตอนเปิดวาร์ปหนีตาย <b data-camp-start-lowwarpat></b></li>
                <li>ความทนต่ำ ต้องซ่อม <b data-camp-start-repairat></b></li>
                <li>เติมยาแบบคราฟ ต้องไปจุดคราฟ</li>
                <li>เควสสั่งให้วาร์ปไปค่าย</li>
                <li>ตัวละครล้ม ใช้ปุ่มกลับค่ายของเกม</li>
                <li>กดปุ่มไปร้าน หรือปุ่มทดสอบเอง</li>
              </ul></div>
            </div>
            <div class="camp-step camp-step--locked" data-camp-fixed="sellMaterials" data-camp-num="1">
              <div class="camp-step-head" title="ล็อกไว้ ย้ายลำดับไม่ได้">
                <span class="camp-step-title">ขายวัสดุ</span><span class="camp-step-state">ล็อกขั้นแรก</span><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ขายวัสดุ">+</button>
              </div>
              <div class="camp-step-body">
                <span class="camp-step-note">ล็อกไว้เป็นขั้นแรก ย้ายลำดับไม่ได้ · ต้องเปิดร้านลุงโกโก้และอ่านยอดเงินก่อน จึงจะขายหรือฝากวัสดุแทนขายได้</span>
                <label class="camp-step-main" title="ขายวัสดุเมื่อกระเป๋าถึงเกณฑ์ที่ตั้งไว้"><input type="checkbox" data-sell> <span>ขายวัสดุเมื่อกระเป๋าถึง</span> <select data-sell-at>${sellAtOptions}</select></label>
                <label class="cb-row cb-with-select grp-shop" title="เงินสดในตัวถึงเกณฑ์นี้แล้วจะฝากวัสดุแทนขาย เพราะตายแล้วเสียเงินสด 1% ของเงินทั้งหมด · 0 หรือว่าง = ปิด ขายตามเดิม"><span>ฝากแทนขายเมื่อเงินสดถึง</span> <input type="number" data-sell-coin-limit min="0" step="1000" inputmode="numeric" placeholder="0 = ปิด"> <span>เหรียญ</span></label>
              </div>
            </div>
            <div class="camp-steps" data-camp-steps>
              <div class="camp-step" data-camp-step="sellEquip" draggable="true">
                <div class="camp-step-head" title="ลากทั้งแถบเพื่อสลับลำดับ"><span class="camp-step-title">ขายอุปกรณ์</span><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ขายอุปกรณ์">+</button></div>
                <div class="camp-step-body">
                  <label class="camp-step-main" title="ทุกครั้งที่กลับค่ายไปขายของหรือซื้อยา ตอนอยู่ร้านลุงโกโก้และติ๊กช่องนี้ไว้ จะขายอุปกรณ์ตามเกรดที่ติ๊ก ไม่รอให้กระเป๋าหนักถึงเกณฑ์"><input type="checkbox" data-sell-equip> ขายอุปกรณ์ทุกครั้งที่กลับค่าย</label>
                  <div class="camp-step-detail">
                    <span data-sell-equip-grades></span>
                    <label class="cb-row grp-sell-equip" title="เปิดปุ่มเก็บชิ้นดีสุดของแต่ละอย่างในจอขายหลายชิ้น"><input type="checkbox" data-sell-equip-keepbest checked> เก็บชิ้นดีสุดของแต่ละอย่าง</label>
                    <label class="cb-row grp-sell-equip" title="เปิดปุ่มรวมชิ้นที่ตีบวกแล้วในจอขายหลายชิ้น"><input type="checkbox" data-sell-equip-enhanced> รวมชิ้นที่ตีบวกแล้ว</label>
                  </div>
                </div>
              </div>
              <div class="camp-step" data-camp-step="depositEquip" draggable="true">
                <div class="camp-step-head" title="ลากทั้งแถบเพื่อสลับลำดับ"><span class="camp-step-title">ฝากอุปกรณ์</span><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ฝากอุปกรณ์">+</button></div>
                <div class="camp-step-body">
                  <label class="camp-step-main" title="ทุกครั้งที่กลับค่ายไปขายของหรือซื้อยา ตอนอยู่ร้านลุงโกโก้และติ๊กช่องนี้ไว้ จะฝากอุปกรณ์ในกระเป๋า (ไม่รวมที่สวมอยู่) เข้าคลัง ไม่รอให้กระเป๋าหนักถึงเกณฑ์"><input type="checkbox" data-deposit-equip> ฝากอุปกรณ์ไม่ได้สวมทุกครั้งที่กลับค่าย</label>
                </div>
              </div>
              <div class="camp-step" data-camp-step="depositMaterials" draggable="true">
                <div class="camp-step-head" title="ลากทั้งแถบเพื่อสลับลำดับ"><span class="camp-step-title">ฝากวัสดุ</span><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ฝากวัสดุ">+</button></div>
                <div class="camp-step-body">
                  <label class="camp-step-main" title="ติ๊กไว้แล้ว ตอนอยู่ร้านลุงโกโก้จะฝากวัสดุเมื่อยังหนักถึงเกณฑ์ขาย หรือเงินสดถึงเกณฑ์ฝากแทนขาย · ไม่ติ๊กจะไม่ฝากวัสดุเลย"><input type="checkbox" data-deposit-materials> ฝากวัสดุเมื่อยังหนักถึงเกณฑ์</label>
                </div>
              </div>
              <div class="camp-step" data-camp-step="repair" draggable="true">
                <div class="camp-step-head" title="ลากทั้งแถบเพื่อสลับลำดับ"><span class="camp-step-title">ซ่อม</span><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ซ่อม">+</button></div>
                <div class="camp-step-body">
                  <label class="camp-step-main" title="ซ่อมเมื่อความทนของอาวุธเหลือถึงเปอร์เซ็นต์ที่ตั้งไว้"><input type="checkbox" data-auto-repair> ซ่อมเมื่ออาวุธเหลือ <select data-repair-at>${repairAtOptions}</select></label>
                  <label class="camp-step-main" title="ติ๊กแล้วทุกครั้งที่กลับค่ายจะเดินไปซ่อมทันที ไม่รอความทนต่ำกว่าที่ตั้งไว้ · ไม่มีอะไรต้องซ่อมจะข้ามเอง"><input type="checkbox" data-repair-every> ซ่อมทุกครั้งที่กลับค่าย</label>
                </div>
              </div>
            </div>
            <div class="camp-endpoint" aria-label="จุดจบ"><span>กลับไปฟาร์ม</span><button type="button" data-camp-test title="ลองรันงานกลับค่ายตามลำดับที่ลากเรียงไว้: ขายวัสดุขั้นแรก แล้วขั้นที่เหลือตามลำดับจิ๊กซอ">ทดสอบ</button></div>
            <div class="camp-path" data-camp-path>
              <span class="camp-path-label">เส้นทางปัจจุบัน</span>
              <span class="camp-path-chips" data-camp-path-chips></span>
            </div>
          </div>
      </section>
      <section data-mine-settings hidden>
        <div class="cb-grid">
          <label>แร่ที่ต้องการขุด <select data-ore></select></label>
          <label>จุดขุด <select data-mine-map></select></label>
        </div>
        <div class="ore-info">
          <span class="ore-icon" data-ore-icon aria-hidden="true"></span>
          <div><span data-ore-details></span>
            <a href="https://play.nightcamp.app/wiki/life.html#mine" target="_blank" rel="noopener">คู่มือขุดแร่</a>
          </div>
        </div>
        <div class="cb-grid">
          <label class="cb-row"><input type="checkbox" data-warp> ใช้วาร์ปด้วยเหรียญเกม</label>
          <label class="cb-row"><input type="checkbox" data-hop> เปลี่ยนแชนแนลเมื่อหาแร่ไม่เจอ</label>
        </div>
        <label>เมื่อกระเป๋าถึง 70%
          <select data-mine-materials>
            <option value="keep">เก็บวัสดุไว้</option>
            <option value="sell">ขายวัสดุทั้งหมด</option>
          </select>
        </label>
        <button type="button" data-record hidden>จำรูปสายแร่</button>
        <small data-known-spots>ยังไม่มีจุดแร่ที่จำไว้</small>
      </section>
      <section data-quest-settings hidden>
        <p>ใช้ Quest AUTO ของเกม เมื่อเควสให้แจกแต้มจะรีเซ็ต แล้วลง STR ก่อน AGI</p>
      </section>
      </div>

      <div class="tab-panel" data-helper-panel="test" hidden>
        <span class="section-title">ทดสอบการทำงาน</span>
        <p class="tab-hint">ทดสอบการทำงานจริง 1 ครั้ง · ใช้เหรียญ/เวลาในเกมตามปกติ</p>
        <div class="test-actions">
          <button type="button" data-test-sell title="ทดสอบทำตามที่ติ๊กไว้ที่ร้านทันที 1 ครั้ง: ขายวัสดุเมื่อติ๊กขายวัสดุ, ฝากวัสดุเมื่อน้ำหนักถึงเกณฑ์, ขาย/ฝากอุปกรณ์ตามที่ติ๊ก">กลับร้านตามที่ติ๊ก</button>
          <button type="button" data-test-sell-equip title="ทดสอบขายอุปกรณ์ตามเกรดที่ติ๊กไว้ทันที 1 ครั้ง (ยืนใกล้ร้านลุงโกโก้)">ขายอุปกรณ์</button>
          <button type="button" data-test-deposit-equip title="ทดสอบฝากอุปกรณ์ที่ไม่ได้สวมเข้าคลังทันที 1 ครั้ง (“ฝากทั้งหมด” ฝากเฉพาะของในกระเป๋า เกมไม่แตะชิ้นที่สวมอยู่)">ฝากอุปกรณ์</button>
          <button type="button" data-test-repair title="ทดสอบซ่อมอาวุธทันที 1 ครั้ง">ซ่อมอาวุธ</button>
          <button type="button" data-test-warp title="ทดสอบวาร์ปไปค่ายกลางป่า 1 ครั้ง">Warp</button>
          <button type="button" data-test-restock title="ทดสอบเติมยาที่ค่าย 1 ครั้ง">Restock</button>
          <button type="button" data-test-mine title="ทดสอบขุดแร่ 1 รอบ">ขุดแร่</button>
          <button type="button" data-test-quest title="ทดสอบ Auto Quest เนื้อเรื่อง">Auto Quest</button>
          <button type="button" data-test-snapshot title="ถ่ายจอของจอนี้ตอนนี้ เก็บไว้ศึกษาในโฟลเดอร์ logs ของโปรแกรม พร้อมจด log">ถ่ายจอ</button>
          <button type="button" data-test-discord title="ส่ง DM ทดสอบด้วยค่าที่บันทึกไว้">Discord</button>
          <button type="button" data-test-close-news title="ทดสอบปิดหน้าต่างที่ค้างของจอนี้เท่านั้น: ข่าวสาร, ขายหลายชิ้น/กระเป๋า/สวมใส่, สรุปฟาร์ม, แผนที่, Crafting/Repair, Life Skill, AUTO. ไม่วาร์ป ไม่ขายของ. หน้าร้าน/คลังให้ใช้ปุ่มปิดร้านและคลังแยกต่างหาก">ปิดจอที่ค้าง</button>
          <button type="button" data-test-close-shop title="ทดสอบปิดหน้าร้านและหน้าต่างคลังของจอนี้เท่านั้น (shop/shopbag/store). ไม่ขายของ ไม่ฝากของ">ปิดร้านและคลัง</button>
        </div>
        <label class="discord-mute"><input type="checkbox" data-no-discord> ไม่ส่งข้อความ Discord</label>
        <small>สถานะล่าสุด</small>
        <p role="status" data-test-status>พร้อม</p>
        <small>บันทึกทดสอบ (ล่าสุด 5 รายการ)</small>
        <ul class="test-log" data-test-log></ul>
        <div class="copy-row">
          <button type="button" data-test-copy title="คัดลอกสถานะและบันทึกทดสอบทั้งหมด">คัดลอกบันทึก</button>
          <button type="button" data-test-debug title="คัดลอกข้อมูลดีบัก (zone/weight/auto/level + log)">คัดลอก Debug Info</button>
        </div>
      </div>
      <div class="tab-panel" data-helper-panel="history" hidden>
        <span class="section-title">ประวัติฟาร์ม</span>
        <div class="history-views" role="group" aria-label="เลือกประวัติที่ต้องการดู">
          <button type="button" data-history-activity aria-pressed="true">สถานะฟาร์ม</button>
          <button type="button" data-history-loot aria-pressed="false">รูนและการ์ด</button>
          <button type="button" data-history-summary aria-pressed="false">สรุป 7 วัน</button>
        </div>
        <section data-history-summary-view hidden>
          <p data-summary-current>ยังไม่ได้เปิด AUTO</p>
          <table class="farm-summary-table">
            <thead><tr><th>วัน</th><th>ฟาร์ม</th><th>EXP</th><th>เหรียญสุทธิ</th><th>มอน</th><th>ตาย</th><th>ของหายาก</th></tr></thead>
            <tbody data-summary-body></tbody>
          </table>
          <p class="tab-hint">EXP เป็น % ของเลเวลที่เริ่มรอบ · เหรียญสุทธิ = ได้ − ใช้ · ของหายาก = รูนและการ์ดที่เก็บได้ · เก็บในเครื่องนี้</p>
        </section>
        <section data-history-activity-view>
          <p data-history-empty>ยังไม่มีประวัติการฟาร์ม</p>
          <ul class="farm-history" data-history-list hidden></ul>
        </section>
        <section data-history-loot-view hidden>
          <p data-loot-empty>ยังไม่ได้รับรูนหรือการ์ดระหว่างฟาร์ม</p>
          <ul class="farm-history farm-loot" data-loot-list hidden></ul>
        </section>
        <label class="cb-row"><input type="checkbox" data-stop-voice> เปิดเสียงเตือนเมื่อบอทหยุดเอง</label>
        <p data-voice-feedback role="status" hidden></p>
        <div class="utility-row">
          <button type="button" data-voice-preview>ทดสอบเสียง</button>
        </div>
      </div>
      </div>
    </details>
    <dialog aria-labelledby="restock-title" data-restock-dialog>
      <form data-restock-form>
        <h2 id="restock-title">ตั้งค่าเติมยาอัตโนมัติ</h2>
        <label>วิธีเติมยา <select data-restock-method><option value="brew">แลกยา</option><option value="buy">ซื้อยาจากลุงโกโก้</option></select></label>
        <section data-brew-settings>
        <label>เติมก่อนขายเมื่อเหลือต่ำกว่า (ขวด)
          <input data-minimum-potions-before-sale type="number" min="0" step="1" required
            aria-describedby="restock-before-sale-help">
        </label>
        <small id="restock-before-sale-help">ใช้กับขนาดยาแดงและยาฟ้าที่เลือก ตั้ง 0 เพื่อข้ามการเติมก่อนขาย</small>
        ${potionSettingsOrder.map(index => `
          <fieldset data-restock-potion="${index}">
            <legend>${farmPotions[index]}</legend>
            <label>ขนาดยา <select name="size">${potionSizeOptions}</select></label>
            <label>กลับเมื่อเหลือไม่เกิน <input name="threshold" type="number" min="0" step="1" required></label>
            <label>ขวดต่อครั้ง <select name="quantity">${brewAmounts.map(amount => `<option>${amount}</option>`).join('')}</select></label>
            <label>จำนวนครั้งที่แลก <input name="times" type="number" min="1" step="1" required></label>
          </fieldset>`).join('')}
        </section>
        <section data-purchase-settings hidden>
          ${potionSettingsOrder.map(index => `
            <fieldset data-purchase-potion="${index}">
              <legend>${farmPotions[index]} (${index === 0 ? 'HP' : 'SP'})</legend>
              <label>ขนาดยา <select name="size">${potionSizeOptions}</select></label>
              <label>กลับเมื่อเหลือไม่เกิน <input name="threshold" type="number" min="0" step="1" required></label>
              <label>ซื้อครั้งละ (ขวด) <input name="quantity" type="number" min="1" max="${shopQuantityLimit}" step="1" required></label>
            </fieldset>`).join('')}
        </section>
        <p role="alert" data-restock-error hidden></p>
        <div class="restock-actions">
          <button type="button" data-restock-cancel class="restock-cancel">ยกเลิก</button>
          <button type="submit">ตกลง</button>
        </div>
      </form>
    </dialog>
  `;

  const disclosure = root.querySelector('details');
  const helperPhrase = root.querySelector('[data-helper-phrase]');
  disclosure.addEventListener('toggle', () => {
    if (disclosure.open && helperPhrase) helperPhrase.textContent = pickHelperPhrase();
  });
  const summary = root.querySelector('summary');
  const title = root.querySelector('header span');
  const minimizeButton = root.querySelector('[data-minimize]');
  const MINIMIZED_KEY = 'nightcamp-helper-minimized-v1';
  let minimized = false;
  try { minimized = localStorage.getItem(MINIMIZED_KEY) === '1'; } catch {}
  function applyMinimized() {
    disclosure.classList.toggle('is-minimized', minimized);
    if (minimizeButton) minimizeButton.textContent = minimized ? '+' : '−';
    if (minimizeButton) minimizeButton.title = minimized ? 'ขยายแผง' : 'ย่อแผง';
  }
  if (minimized) applyMinimized();
  if (minimizeButton) {
    minimizeButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (panel.classList.contains('dock-apart')) { setDockHidden(true); return; }
      minimized = !minimized;
      try { localStorage.setItem(MINIMIZED_KEY, minimized ? '1' : '0'); } catch {}
      applyMinimized();
    });
  }
  // When minimized, clicking the floating button expands the panel again.
  summary.addEventListener('click', (event) => {
    if (!minimized) return;
    event.preventDefault();
    event.stopPropagation();
    minimized = false;
    try { localStorage.setItem(MINIMIZED_KEY, '0'); } catch {}
    applyMinimized();
    disclosure.open = true;
  }, true);
  // Keep tooltip in sync with minimized state.
  const origApply = applyMinimized;
  applyMinimized = function () {
    origApply();
    summary.title = minimized
      ? 'MR.Camp (ย่อ) — คลิกเพื่อขยาย'
      : (run ? 'MR.Camp · ทำงานอยู่ — คลิกเพื่อเปิด · ลากเพื่อย้าย'
             : 'MR.Camp — คลิกเพื่อเปิด · ลากเพื่อย้าย');
  };
  applyMinimized();
  const historyPanel = root.querySelector('[data-helper-panel="history"]');
  const historyList = root.querySelector('[data-history-list]');
  const historyEmpty = root.querySelector('[data-history-empty]');
  const historyActivityButton = root.querySelector('[data-history-activity]');
  const historyLootButton = root.querySelector('[data-history-loot]');
  const historySummaryButton = root.querySelector('[data-history-summary]');
  const historyActivityView = root.querySelector('[data-history-activity-view]');
  const historyLootView = root.querySelector('[data-history-loot-view]');
  const historySummaryView = root.querySelector('[data-history-summary-view]');
  const summaryBody = root.querySelector('[data-summary-body]');
  const summaryCurrent = root.querySelector('[data-summary-current]');
  const lootList = root.querySelector('[data-loot-list]');
  const lootEmpty = root.querySelector('[data-loot-empty]');
  const stopVoiceToggle = root.querySelector('[data-stop-voice]');
  const noDiscordToggle = root.querySelector('[data-no-discord]');
  const voiceFeedback = root.querySelector('[data-voice-feedback]');
  stopVoiceToggle.checked = preferences.stopVoice !== false;
  noDiscordToggle.checked = noDiscordNotify;
  const modeSelect = root.querySelector('[data-mode]');
  const farmSettings = root.querySelector('[data-farm-settings]');
  const mineSettings = root.querySelector('[data-mine-settings]');
  const questSettings = root.querySelector('[data-quest-settings]');
  const miningMaterials = root.querySelector('[data-mine-materials]');
  const oreSelect = root.querySelector('[data-ore]');
  const oreIcon = root.querySelector('[data-ore-icon]');
  const oreDetails = root.querySelector('[data-ore-details]');
  const mineMapSelect = root.querySelector('[data-mine-map]');
  const warpToggle = root.querySelector('[data-warp]');
  const hopToggle = root.querySelector('[data-hop]');
  const recordButton = root.querySelector('[data-record]');
  const knownSpotsLabel = root.querySelector('[data-known-spots]');
  const mapSelect = root.querySelector('select[aria-label="แผนที่ฟาร์ม"]');
  const mapPicker = root.querySelector('[data-map-picker]');
  const mapMenu = root.querySelector('[data-map-menu]');
  const mapSearch = root.querySelector('[data-map-search]');
  const mapSort = root.querySelector('[data-map-sort]');
  const mapResults = root.querySelector('[data-map-results]');
  const toggleFarmSpotButton = root.querySelector('[data-toggle-farm-spot]');
  const clearFarmSpotButton = root.querySelector('[data-clear-farm-spot]');
  const farmSpotLabel = root.querySelector('[data-farm-spot-label]');
  const hideFarmMapButton = root.querySelector('[data-hide-farm-map]');
  const restoreFarmMapsButton = root.querySelector('[data-restore-farm-maps]');
  const farmWarpToggle = root.querySelector('[data-farm-warp]');
  const hpPotionSelect = root.querySelector('[data-hp-potion]');
  const spPotionSelect = root.querySelector('[data-sp-potion]');
  const autoRestToggle = root.querySelector('[data-auto-rest]');
  const sellToggle = root.querySelector('[data-sell]');
  const depositEquipToggle = root.querySelector('[data-deposit-equip]');
  const depositMaterialsToggle = root.querySelector('[data-deposit-materials]');
  const sellEquipToggle = root.querySelector('[data-sell-equip]');
  const sellEquipKeepBestToggle = root.querySelector('[data-sell-equip-keepbest]');
  const sellEquipEnhancedToggle = root.querySelector('[data-sell-equip-enhanced]');
  const sellEquipGradesBox = root.querySelector('[data-sell-equip-grades]');
  const sellEquipGrades = [1, 2, 3, 4].map(grade => {
    const label = document.createElement('label');
    label.className = 'grade-chip';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.dataset.sellEquipGrade = String(grade);
    box.checked = grade === 1;
    label.append(box, document.createTextNode(' เกรด ' + grade));
    sellEquipGradesBox?.append(label);
    return box;
  });
  const sellEquipGradeInputs = [...sellEquipGrades];
  const sellAtSelect = root.querySelector('[data-sell-at]');
  const sellCoinLimitInput = root.querySelector('[data-sell-coin-limit]');
  const campStepsBox = root.querySelector('[data-camp-steps]');
  const campStepEls = campStepsBox
    ? [...campStepsBox.querySelectorAll('[data-camp-step]')]
    : [];
  const campAllStepEls = () => [...root.querySelectorAll('[data-camp-fixed], [data-camp-step]')];
  const campPathChips = root.querySelector('[data-camp-path-chips]');
  // ชิปเส้นทาง + บล็อกขั้น: สถานะงานจริง (is-running กำลังทำ · is-done เสร็จ · is-skipped ข้ามเพราะไม่มีของ/ไม่ลด)
  let campRunState = {};
  const setCampRunStep = id => {
    for (const key of Object.keys(campRunState)) {
      if (campRunState[key] === 'running' && key !== id) delete campRunState[key];
    }
    if (id) campRunState[id] = 'running';
    refreshCampPath();
  };
  const doneCampRunStep = id => {
    if (campRunState[id] === 'running') campRunState[id] = 'done';
    refreshCampPath();
  };
  const skippedCampRunStep = id => {
    if (campRunState[id] === 'running') campRunState[id] = 'skipped';
    refreshCampPath();
  };
  const clearCampRunPath = () => { campRunState = {}; refreshCampPath(); };
  const refreshCampNumbers = () => {
    const all = campAllStepEls();
    all.forEach((el, index) => { el.dataset.campNum = String(index + 1); });
    refreshCampPath();
  };
  const refreshCampPath = () => {
    if (!campPathChips) return;
    const all = campAllStepEls();
    const names = all.map(el => {
      const id = el.dataset.campFixed || el.dataset.campStep || '';
      const run = id ? campRunState[id] : '';
      return { el, id, run,
        name: el.querySelector('.camp-step-title')?.textContent.trim() || id };
    });
    // reuse chip elements (don't wipeChild -> status class stays) · ลำดับงานจริง = campOrder + ล็อกแรก
    const byId = new Map([...campPathChips.querySelectorAll('[data-camp-chip]')]
      .map(chip => [chip.dataset.campChip, chip]));
    const frag = document.createDocumentFragment();
    names.forEach(({ el, id, run, name }, index) => {
      if (index > 0) {
        const arrow = document.createElement('span');
        arrow.className = 'camp-path-arrow';
        arrow.textContent = '→';
        frag.append(arrow);
      }
      let chip = byId.get(id);
      if (!chip) {
        chip = document.createElement('span');
        chip.dataset.campChip = id;
      }
      chip.className = 'camp-path-chip' +
        (index === 0 ? ' is-first' : '') +
        (el.classList.contains('is-open') ? ' is-open' : '') +
        (run === 'running' ? ' is-running' : run === 'done' ? ' is-done' : run === 'skipped' ? ' is-skipped' : '');
      chip.textContent = name;
      frag.append(chip);
    });
    campPathChips.replaceChildren(frag);
  };
  const setCampStepOpen = (stepEl, open) => {
    stepEl.classList.toggle('is-open', open);
    const caret = stepEl.querySelector('[data-camp-caret]');
    if (caret) {
      caret.setAttribute('aria-expanded', String(open));
      caret.textContent = open ? '−' : '+';
    }
  };
  // เปิดได้ทีละขั้น: กดปุ่ม + / − ของขั้นนั้นกางขั้นนั้นและปิดขั้นอื่นทั้งหมด (กดหัวข้อไม่เปิด ใช้ลากสลับลำดับ)
  for (const el of campAllStepEls()) {
    el.querySelector('[data-camp-caret]')?.addEventListener('click', () => {
      const willOpen = !el.classList.contains('is-open');
      for (const other of campAllStepEls()) setCampStepOpen(other, false);
      if (willOpen) setCampStepOpen(el, true);
      refreshCampPath();
    });
  }
  const applyCampOrder = () => {
    if (!campStepsBox) return;
    const byId = new Map(campStepEls.map(el => [el.dataset.campStep, el]));
    for (const id of campOrder) {
      const el = byId.get(id);
      if (el) campStepsBox.append(el);
    }
    refreshCampNumbers();
  };
  applyCampOrder();
  // ตัวเลขในรายการกลับค่าย = ค่าที่ผู้เล่นตั้ง (ไม่รวมการสุ่ม ±5% ตอนเริ่มรอบ)
  const campStartNumbers = {
    sellat: root.querySelector('[data-camp-start-sellat]'),
    repairat: root.querySelector('[data-camp-start-repairat]'),
    lowwarpat: root.querySelector('[data-camp-start-lowwarpat]'),
  };
  const refreshCampStartNumbers = () => {
    if (campStartNumbers.sellat) campStartNumbers.sellat.textContent = Math.round(sellAt * 100) + '%';
    if (campStartNumbers.repairat) campStartNumbers.repairat.textContent = repairAt + '%';
    if (campStartNumbers.lowwarpat) campStartNumbers.lowwarpat.textContent =
      Math.round(lowWarpAt * 100) + '% ' + (lowWarpEnabled ? '(เปิด)' : '(ปิด)');
  };
  refreshCampStartNumbers();
  const campStart = root.querySelector('.camp-endpoint--start');
  const campStartCaret = campStart?.querySelector('[data-camp-start-caret]');
  campStartCaret?.addEventListener('click', () => {
    const open = campStart.classList.toggle('is-open');
    campStartCaret.setAttribute('aria-expanded', String(open));
    campStartCaret.textContent = open ? '−' : '+';
  });
  root.querySelector('[data-camp-reset]')?.addEventListener('click', () => {
    campOrder = campStepOrder(campStepIds);
    applyCampOrder();
    saveSettings();
  });
  const autoRepairToggle = root.querySelector('[data-auto-repair]');
  const repairEveryToggle = root.querySelector('[data-repair-every]');
  const repairAtSelect = root.querySelector('[data-repair-at]');
  const travelHealToggle = root.querySelector('[data-travel-heal]');
  const travelHealAtSelect = root.querySelector('[data-travel-heal-at]');
  const lowWarpToggle = root.querySelector('[data-low-warp]');
  const bossEscapeToggle = root.querySelector('[data-boss-escape]');
  const bossEscapeMapRow = root.querySelector('[data-boss-escape-map-row]');
  const syncBossEscapeMapRow = () => {
    if (bossEscapeMapRow) bossEscapeMapRow.hidden = !bossEscapeToggle.checked;
  };
  const bossEscapeMapSelect = root.querySelector('[data-boss-escape-map]');
  // ค่ากลางจาก main: ใช้เฉพาะตอนช่องเลือกของจอนั้นว่าง (ประกาศตรงนี้เพราะ fillBossEscapeMaps เรียกตั้งแต่เปิดจอ)
  let bossEscapeMap = '';
  const bossEscapeSuitability = root.querySelector('[data-boss-suitability]');
  const lowWarpAtSelect = root.querySelector('[data-low-warp-at]');
  const autoRestartToggle = root.querySelector('[data-auto-restart]');
  const restockToggle = root.querySelector('[data-restock]');
  const restockEdit = root.querySelector('[data-restock-edit]');
  const restockDialog = root.querySelector('[data-restock-dialog]');
  const restockForm = root.querySelector('[data-restock-form]');
  const restockMethodSelect = root.querySelector('[data-restock-method]');
  const brewSettingsSection = root.querySelector('[data-brew-settings]');
  const purchaseSettingsSection = root.querySelector('[data-purchase-settings]');
  const restockError = root.querySelector('[data-restock-error]');
  const minimumPotionsBeforeSaleInput = root.querySelector('[data-minimum-potions-before-sale]');
  const restockFields = potionColors.map((_, index) => Object.fromEntries(
    ['size', 'threshold', 'quantity', 'times'].map(name => [name,
      root.querySelector(`[data-restock-potion="${index}"] [name="${name}"]`)])));
  const purchaseFields = potionColors.map((_, index) => Object.fromEntries(
    ['size', 'threshold', 'quantity'].map(name => [name,
      root.querySelector(`[data-purchase-potion="${index}"] [name="${name}"]`)])));
  const startButton = root.querySelector('[data-start]');
  const testRepairButton = root.querySelector('[data-test-repair]');
  const testSellButton = root.querySelector('[data-test-sell]');
  const testDepositEquipButton = root.querySelector('[data-test-deposit-equip]');
  const testSellEquipButton = root.querySelector('[data-test-sell-equip]');
  const testCampFlowButton = root.querySelector('[data-camp-test]');
  const testWarpButton = root.querySelector('[data-test-warp]');
  const testRestockButton = root.querySelector('[data-test-restock]');
  const testMineButton = root.querySelector('[data-test-mine]');
  const testQuestButton = root.querySelector('[data-test-quest]');
  const testDiscordButton = root.querySelector('[data-test-discord]');
  const testSnapshotButton = root.querySelector('[data-test-snapshot]');
  const testCloseNewsButton = root.querySelector('[data-test-close-news]');
  const testCloseShopButton = root.querySelector('[data-test-close-shop]');
  const goShopButton = root.querySelector('[data-go-shop]');
  const testLogEntries = [];
  const equipDebugEntries = [];
  function renderTestLog() {
    if (!testLogList) return;
    const items = testLogEntries.slice(-5).reverse();
    testLogList.replaceChildren(...items.map(entry => {
      const li = document.createElement('li');
      const time = document.createElement('time');
      const at = new Date(entry.at);
      time.textContent = at.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      li.append(time, document.createTextNode(entry.message));
      return li;
    }));
    if (!items.length) {
      const li = document.createElement('li');
      li.textContent = 'ยังไม่มีบันทึก';
      testLogList.replaceChildren(li);
    }
  }
  const loadButton = root.querySelector('[data-load-maps]');
  const status = root.querySelector('[role="status"]');
  const testStatus = root.querySelector('[data-test-status]');
  const testLogList = root.querySelector('[data-test-log]');
  const testCopyButton = root.querySelector('[data-test-copy]');
  const testDebugButton = root.querySelector('[data-test-debug]');
  const maps = new Map(starterMaps.map(entry => [entry.name, entry]));
  const cachedMaps = Array.isArray(preferences.catalog) ? preferences.catalog : [];
  for (const entry of cachedMaps) {
    if (typeof entry?.name === 'string' && typeof entry.region === 'string' &&
        typeof entry.group === 'string' && Array.isArray(entry.path) &&
        entry.path.length > 0 && entry.path.every(id => typeof id === 'string')) {
      maps.set(entry.name, entry);
    }
  }
  let catalogLoaded = preferences.mapCatalogVersion === mapCatalogVersion && cachedMaps.length > 0;
  let catalogLevel = Number.isSafeInteger(preferences.mapCatalogLevel) ? preferences.mapCatalogLevel : null;
  const farmSpots = new Map((Array.isArray(preferences.farmSpots) ? preferences.farmSpots : [])
    .filter(spot => typeof spot?.map === 'string' && typeof spot.name === 'string' &&
      Number.isFinite(spot.x) && Number.isFinite(spot.y))
    .map(spot => [spot.map, spot]));
  const hiddenFarmMaps = new Set(Array.isArray(preferences.hiddenFarmMaps) ?
    preferences.hiddenFarmMaps.filter(key => typeof key === 'string') : []);
  const ores = nightCampOreCatalog;
  const oreSamples = { ...preferences.oreSamples };
  const builtinOres = new Set(['Copper Ore', 'Quartz']);
  if (mapMenu) mapMenu.hidden = true;
  mapSort.value = Object.hasOwn(mapSortModes, preferences.mapSort) ? preferences.mapSort : 'match';
  fillMapPicker(preferences.map);
  farmWarpToggle.checked = preferences.farmWarp === true;
  hpPotionSelect.value = String(hpPotion);
  spPotionSelect.value = String(spPotion);
  autoRestToggle.checked = autoRest;
  sellToggle.checked = preferences.sell === true;
  depositEquipToggle.checked = preferences.depositEquip === true;
  // เก่า: ไม่มีค่า = ฝากวัสดุเมื่อหนักถึงเกณฑ์เหมือนเดิม ไม่ตัดทริปที่เคยพึ่งการฝากวัสดุ
  depositMaterialsToggle.checked = preferences.depositMaterials !== false;
  sellEquipToggle.checked = preferences.sellEquip === true;
  // ค่าเริ่มต้น: เก็บชิ้นดีสุดเปิด, รวมชิ้นตีบวกปิด (พฤติกรรมเดิมก่อนมีช่องนี้)
  sellEquipKeepBestToggle.checked = preferences.sellEquipKeepBest !== false;
  sellEquipEnhancedToggle.checked = preferences.sellEquipEnhanced === true;
  for (const box of sellEquipGradeInputs) {
    box.checked = Array.isArray(preferences.sellEquipGrades)
      ? preferences.sellEquipGrades.includes(Number(box.dataset.sellEquipGrade))
      : box.dataset.sellEquipGrade === '1';
  }
  sellAtSelect.value = String(sellAt);
  if (sellCoinLimitInput) sellCoinLimitInput.value = sellCoinLimit ? String(sellCoinLimit) : '';
  autoRepairToggle.checked = preferences.autoRepair === true;
  if (repairEveryToggle) repairEveryToggle.checked = preferences.repairEvery === true;
  repairAtSelect.value = String(repairAt);
  travelHealToggle.checked = preferences.travelHeal === true;
  travelHealAtSelect.value = String(travelHealAt);
  lowWarpToggle.checked = lowWarpEnabled;
  lowWarpAtSelect.value = String(lowWarpAt);
  const bossEscapeEnabled = preferences.bossEscape === true;
  const bossEscapeMapName = typeof preferences.bossEscapeMap === 'string' ? preferences.bossEscapeMap : '';
  bossEscapeToggle.checked = bossEscapeEnabled;
  syncBossEscapeMapRow();
  fillBossEscapeMaps(bossEscapeMapName);
  lowWarpAtSelect.disabled = !lowWarpEnabled;
  autoRestartToggle.checked = preferences.autoRestart === true;
  restockToggle.checked = restockEnabled;
  if (restockEdit) restockEdit.hidden = !restockEnabled;
  modeSelect.value = ['mine', 'quest'].includes(preferences.mode) ? preferences.mode : 'farm';
  miningMaterials.value = preferences.miningMaterials === 'sell' ? 'sell' : 'keep';
  oreSelect.append(new Option('ขุดทั้งหมดตามเลเวล', 'all'));
  for (const [name, ore] of ores) oreSelect.append(new Option(name + ' · Lv ' + ore.level, name));
  oreSelect.value = ores.has(preferences.ore) ? preferences.ore : 'all';
  warpToggle.checked = preferences.warp !== false;
  hopToggle.checked = preferences.miningHop !== false;
  fillMiningMaps(nightCampMiningMapAliases.get(preferences.mineMap) || preferences.mineMap);
  const saveSettings = () => {
    try {
      localStorage.setItem(preferencesKey, JSON.stringify({
        map: mapSelect.value, mapSort: mapSort.value, farmWarp: farmWarpToggle.checked,
        stopVoice: stopVoiceToggle.checked, noDiscordNotify,
        farmSpots: [...farmSpots.values()],
        hiddenFarmMaps: [...hiddenFarmMaps],
        sell: sellToggle.checked, depositEquip: depositEquipToggle.checked, depositMaterials: depositMaterialsToggle.checked,
        sellEquip: sellEquipToggle.checked,
        sellEquipGrades: sellEquipGradeInputs.filter(box => box.checked).map(box => Number(box.dataset.sellEquipGrade)),
        sellEquipKeepBest: sellEquipKeepBestToggle.checked,
        sellEquipEnhanced: sellEquipEnhancedToggle.checked,
        autoRepair: autoRepairToggle.checked, repairEvery: !!(repairEveryToggle && repairEveryToggle.checked),
        travelHeal: travelHealToggle.checked, autoRestart: autoRestartToggle.checked,
        sellAt, sellCoinLimit, campOrder, repairAt, travelHealAt, lowWarp: lowWarpEnabled, lowWarpAt,
        bossEscape: bossEscapeToggle.checked, bossEscapeMap: bossEscapeMapSelect.value,
        hpPotion, spPotion, autoRest,
        restockEnabled, restockMethod, restockSettings, purchaseSettings, minimumPotionsBeforeSale,
        mode: modeSelect.value, miningMaterials: miningMaterials.value, ore: oreSelect.value,
        mineMap: mineMapSelect.value, warp: warpToggle.checked, miningHop: hopToggle.checked, oreSamples,
        panelSide,
        panelLeft: Number.parseFloat(panel.style.left), panelTop: Number.parseFloat(panel.style.top),
        catalog: [...maps.values()].filter(entry => entry.group),
        mapCatalogVersion: catalogLoaded ? mapCatalogVersion : undefined,
        mapCatalogLevel: catalogLoaded ? catalogLevel : undefined
      }));
    } catch {
      // Keep the current settings for this page.
    }
  };
  mapSelect.addEventListener('change', () => {
    setMapMenu(false);
    saveSettings();
  });
  mapPicker.addEventListener('click', () => {
    if (mapPicker.disabled) return;
    setMapMenu(mapMenu ? mapMenu.hidden : true);
    if (!mapMenu.hidden) {
      mapSearch.focus();
      refreshMapCatalog();
    }
  });
  mapSearch.addEventListener('input', renderMapSearch);
  toggleFarmSpotButton.addEventListener('click', () => {
    if (run) return;
    const spot = savedFarmSpot(mapSelect.value);
    if (spot) {
      farmSpots.delete(spot.map);
      updateFarmSpotLabel();
      saveSettings();
      toggleFarmSpotButton.textContent = 'ปักหมุด';
      say('ลบจุดฟาร์มที่บันทึกแล้ว');
      return;
    }
    const zone = currentZone();
    const position = farmSpotGame('capture');
    if (!position || returnToCamp()) {
      say('ยังอ่านตำแหน่งไม่ได้ · ให้เข้าเกมและยืนที่จุดฟาร์มก่อน');
      return;
    }
    const knownMap = [...maps.values()].find(entry => entry.path?.at(-1) === position.map);
    let name = knownMap?.name;
    if (!name) {
      const label = zone && maps.has(zone) && !maps.get(zone).path ? zone : position.name || zone || position.map;
      name = maps.get(label)?.path ? label + ' (' + position.map + ')' : label;
      maps.set(name, {
        name, path: position.path, region: position.region || '',
        group: position.group || 'แมพที่บันทึก'
      });
    }
    hiddenFarmMaps.delete(position.map);
    hiddenFarmMaps.delete(name);
    farmSpots.set(position.map, { map: position.map, name, zone: zone || name, x: position.x, y: position.y });
    setMapMenu(false);
    fillMapPicker(name);
    saveSettings();
    toggleFarmSpotButton.textContent = 'ลบหมุด';
    say('บันทึกแมพและจุดฟาร์ม · ' + mapLabel(name));
  });
  hideFarmMapButton.addEventListener('click', () => {
    if (run) return;
    const entry = maps.get(mapSelect.value);
    if (!entry) return;
    hiddenFarmMaps.add(entry.path?.at(-1) || entry.name);
    fillMapPicker();
    saveSettings();
    say('นำ ' + mapLabel(entry.name) + ' ออกจากรายการแล้ว');
  });
  restoreFarmMapsButton.addEventListener('click', () => {
    if (run || !hiddenFarmMaps.size) return;
    hiddenFarmMaps.clear();
    fillMapPicker(mapSelect.value);
    saveSettings();
    say('คืนแมพที่ลบเข้ารายการแล้ว');
  });
  // กันแป้นพิมพ์รั่วไปเกม: ชนิดปุ่มที่ต้องหยุด + ตัวดักร่วมทุกจุด (แผง, ช่องค้นหา, dialog)
  const KEY_TYPES = ['keydown', 'keyup', 'keypress'];
  function shieldKeyboard(els) {
    for (const el of Array.isArray(els) ? els : [els])
      for (const type of KEY_TYPES) el.addEventListener(type, event => event.stopPropagation());
  }
  mapSort.addEventListener('change', () => {
    renderMapSearch();
    saveSettings();
  });
  mapSort.addEventListener('keydown', event => event.stopPropagation());
  mapSearch.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      setMapMenu(false);
      mapPicker.focus();
    } else if (event.key === 'Enter' || event.key === 'ArrowDown') {
      event.preventDefault();
      const first = mapResults.querySelector('button');
      if (event.key === 'Enter') first?.click();
      else first?.focus();
    }
  });
  mapResults.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      setMapMenu(false);
      mapPicker.focus();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = event.key === 'ArrowUp'
        ? event.target.previousElementSibling || mapSearch : event.target.nextElementSibling;
      next?.focus();
    }
  });
  shieldKeyboard([mapSearch, mapResults, mapSort]);
  farmWarpToggle.addEventListener('change', saveSettings);
  hpPotionSelect.addEventListener('change', () => {
    hpPotion = ratioPref(hpPotionSelect.value, hpPotion, 0, 1);
    saveSettings();
    applyAutoPotionLines();
  });
  spPotionSelect.addEventListener('change', () => {
    spPotion = ratioPref(spPotionSelect.value, spPotion, 0, 1);
    saveSettings();
    applyAutoPotionLines();
  });
  autoRestToggle.addEventListener('change', () => {
    autoRest = autoRestToggle.checked;
    saveSettings();
    applyAutoPotionLines();
  });
  sellToggle.addEventListener('change', saveSettings);
  depositEquipToggle.addEventListener('change', saveSettings);
  depositMaterialsToggle.addEventListener('change', saveSettings);
  sellEquipToggle.addEventListener('change', saveSettings);
  // ลากสลับลำดับได้ทั้งแถบหัวข้อของขั้น · ปุ่ม + / − และช่องตั้งค่าข้างในห้ามลาก (กันชนกับเปิด/ปิดและตั้งค่า)
  let draggedCampStep = null;
  for (const el of campStepEls) {
    el.addEventListener('pointerdown', event => {
      el.draggable = !event.target.closest('input, select, textarea, label, button');
    });
    el.addEventListener('dragstart', event => {
      draggedCampStep = el;
      el.classList.add('dragging');
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('dragend', () => {
      draggedCampStep = null;
      el.classList.remove('dragging');
      campOrder = campStepOrder(
        [...campStepsBox.querySelectorAll('[data-camp-step]')].map(node => node.dataset.campStep));
      refreshCampNumbers();
      saveSettings();
    });
    el.addEventListener('dragover', event => {
      if (!draggedCampStep || draggedCampStep === el) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const after = (event.clientY || 0) > rect.top + rect.height / 2;
      if (after) el.after(draggedCampStep);
      else el.before(draggedCampStep);
    });
  }
  for (const box of sellEquipGradeInputs) box.addEventListener('change', saveSettings);
  sellAtSelect.addEventListener('change', () => {
    sellAt = ratioPref(sellAtSelect.value, sellAt, 0.4, 0.85);
    refreshCampStartNumbers();
    saveSettings();
  });
  sellCoinLimitInput?.addEventListener('change', () => {
    sellCoinLimit = coinPref(sellCoinLimitInput.value);
    sellCoinLimitInput.value = sellCoinLimit ? String(sellCoinLimit) : '';
    saveSettings();
  });
  autoRepairToggle.addEventListener('change', saveSettings);
  repairEveryToggle?.addEventListener('change', saveSettings);
  repairAtSelect.addEventListener('change', () => {
    repairAt = Number(repairAtSelect.value) || repairAt;
    refreshCampStartNumbers();
    saveSettings();
  });
  travelHealToggle.addEventListener('change', saveSettings);
  travelHealAtSelect.addEventListener('change', () => {
    travelHealAt = ratioPref(travelHealAtSelect.value, travelHealAt, 0.3, 0.7);
    saveSettings();
  });
  lowWarpToggle.addEventListener('change', () => {
    lowWarpEnabled = lowWarpToggle.checked;
    lowWarpAtSelect.disabled = !lowWarpEnabled;
    refreshCampStartNumbers();
    saveSettings();
  });
  lowWarpAtSelect.addEventListener('change', () => {
    lowWarpAt = ratioPref(lowWarpAtSelect.value, lowWarpAt, 0.1, 0.4);
    refreshCampStartNumbers();
    saveSettings();
  });
  autoRestartToggle.addEventListener('change', saveSettings);
  bossEscapeToggle.addEventListener('change', () => {
    syncBossEscapeMapRow();
    saveSettings();
  });
  bossEscapeMapSelect.addEventListener('change', () => {
    fillBossEscapeMaps(bossEscapeMapSelect.value);
    writeBossEscapeMap(bossEscapeMapSelect.value);
    saveSettings();
  });
  function showRestockMethod() {
    const buying = restockMethodSelect.value === 'buy';
    if (brewSettingsSection) brewSettingsSection.hidden = buying;
    if (purchaseSettingsSection) purchaseSettingsSection.hidden = !buying;
    minimumPotionsBeforeSaleInput.disabled = buying;
    for (const fields of restockFields) for (const field of Object.values(fields)) field.disabled = buying;
    for (const fields of purchaseFields) for (const field of Object.values(fields)) field.disabled = !buying;
    if (restockError) restockError.hidden = true;
  }
  function showRestockSettings() {
    restockMethodSelect.value = restockMethod;
    minimumPotionsBeforeSaleInput.value = String(minimumPotionsBeforeSale);
    for (const [index, fields] of restockFields.entries()) {
      for (const [name, field] of Object.entries(fields)) field.value = String(restockSettings[index][name]);
    }
    for (const [index, fields] of purchaseFields.entries()) {
      for (const [name, field] of Object.entries(fields)) field.value = String(purchaseSettings[index][name]);
    }
    showRestockMethod();
    restockDialog.showModal();
  }
  restockMethodSelect.addEventListener('change', showRestockMethod);
  restockToggle.addEventListener('change', () => {
    if (restockToggle.checked) showRestockSettings();
    else {
      restockEnabled = false;
      if (restockEdit) restockEdit.hidden = true;
      saveSettings();
    }
  });
  restockEdit.addEventListener('click', showRestockSettings);
  restockDialog.addEventListener('close', () => {
    restockToggle.checked = restockEnabled;
    if (restockEdit) restockEdit.hidden = !restockEnabled;
  });
  shieldKeyboard(restockDialog);
  root.querySelector('[data-restock-cancel]').addEventListener('click', () => restockDialog.close());
  restockForm.addEventListener('submit', event => {
    event.preventDefault();
    const buying = restockMethodSelect.value === 'buy';
    const minimum = buying ? minimumPotionsBeforeSale : minimumPotionsBeforeSaleInput.valueAsNumber;
    if (!Number.isSafeInteger(minimum) || minimum < 0) {
      restockError.textContent = 'ใส่จำนวนขวดก่อนขายเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป';
      if (restockError) restockError.hidden = false;
      return;
    }
    const settings = (buying ? purchaseFields : restockFields).map(fields => ({
      size: fields.size.value, threshold: Number(fields.threshold.value), quantity: Number(fields.quantity.value),
      ...(buying ? {} : { times: Number(fields.times.value) })
    }));
    const valid = settings.some(potion => potion.size !== 'off') && settings.every(({ size, threshold, quantity, times }) =>
      ['off', 'S', 'M', 'L'].includes(size) && Number.isSafeInteger(threshold) && threshold >= 0 &&
      (buying ? Number.isSafeInteger(quantity) && quantity > 0 && quantity <= shopQuantityLimit : brewAmounts.includes(quantity) &&
        Number.isSafeInteger(quantity * times) && times > 0 && Number.isInteger(times)));
    if (!valid) {
      restockError.textContent = 'เลือกขนาดยาอย่างน้อยหนึ่งชนิดและตรวจจำนวนที่ตั้งไว้';
      if (restockError) restockError.hidden = false;
      return;
    }
    minimumPotionsBeforeSale = minimum;
    restockMethod = buying ? 'buy' : 'brew';
    if (buying) purchaseSettings = settings;
    else restockSettings = settings;
    restockEnabled = true;
    saveSettings();
    restockDialog.close();
  });
  warpToggle.addEventListener('change', saveSettings);
  hopToggle.addEventListener('change', saveSettings);
  mineMapSelect.addEventListener('change', () => {
    showOreDetails();
    showKnownSpots();
    saveSettings();
  });
  miningMaterials.addEventListener('change', saveSettings);
  oreSelect.addEventListener('change', () => {
    fillMiningMaps(mineMapSelect.value);
    showKnownSpots();
    saveSettings();
  });
  modeSelect.addEventListener('change', () => {
    setMapMenu(false);
    updateMode();
    if (modeSelect.value === 'mine') showKnownSpots();
    saveSettings();
    say('พร้อม');
    if (modeSelect.value === 'farm' && !catalogLoaded && hudAuto()) void loadMaps();
  });
  updateMode();
  historyActivityButton.addEventListener('click', () => showFarmHistory(false));
  historyLootButton.addEventListener('click', () => showFarmHistory(true));
  historySummaryButton?.addEventListener('click', () => showFarmHistory('summary'));
  stopVoiceToggle.addEventListener('change', saveSettings);
  noDiscordToggle.addEventListener('change', () => {
    noDiscordNotify = noDiscordToggle.checked;
    saveSettings();
  });
  root.querySelector('[data-voice-preview]').addEventListener('click', async () => {
    if (voiceFeedback) voiceFeedback.hidden = true;
    if (await playStopVoice()) return;
    voiceFeedback.textContent = 'เล่นเสียงไม่ได้ · ลองรีเฟรชเกมแล้วทดสอบอีกครั้ง';
    if (voiceFeedback) voiceFeedback.hidden = false;
  });
  // แป้นพิมพ์ที่พิมพ์ใน MR.Camp ต้องไม่รั่วไปเกม (เกมเปิดหน้าต่างตามปุ่ม เช่น M/I):
  // ดักที่แผงทั้งแผงแบบ capture หยุด keydown/keyup/keypress เฉพาะเหตุการณ์ที่เป้าอยู่ในแผง
  for (const type of KEY_TYPES) {
    panel.addEventListener(type, event => {
      if (panel.contains(event.target)) event.stopPropagation();
    }, true);
  }
  let panelDockHidden = false;
  document.body.append(panel);
  document.documentElement.classList.remove('nightcamp-helper-off');
  positionPanel(preferences.panelLeft, preferences.panelTop);
  disclosure.addEventListener('toggle', () => positionPanel());
  window.addEventListener('resize', () => positionPanel());
  let drag;
  let movedPanel = false;
  summary.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    movedPanel = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
      left: panel.offsetLeft, top: panel.offsetTop };
    summary.setPointerCapture(event.pointerId);
  });
  summary.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    if (!movedPanel && Math.hypot(x, y) < 5) return;
    movedPanel = true;
    // ลากจริงเท่านั้นจึงปลดการจัดชิดขอบ (คลิกเปิดเมนูต้องยังชิดด้านเดิม)
    panel.classList.remove('dock-left', 'dock-right', 'dock-apart');
    panelDockHidden = false;
    panel.classList.remove('dock-hidden');
    positionPanel(drag.left + x, drag.top + y);
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    if (movedPanel) {
      saveSettings();
      // ปล่อยเมาส์ = พุ่งเข้าขอบที่ใกล้ที่สุดทันที
      if (!disclosure.open) dockPanel(true);
    } else {
      scheduleDock(300);
    }
  }
  summary.addEventListener('pointerup', endDrag);
  summary.addEventListener('pointercancel', event => {
    endDrag(event);
    movedPanel = false;
  });
  summary.addEventListener('click', event => {
    if (!movedPanel) return;
    event.preventDefault();
    movedPanel = false;
  });

  // โหมดครึ่งจอ: แผงทับจอเกมเฉย ๆ ไม่แตะขนาด/ตำแหน่งเกมเลย (ชื่อตำแหน่งที่บันทึก panelLeft/panelTop ไม่ถูกแตะ)
  // พับ = details เลื่อนออกนอกขอบเหลือแท็บ 18px พร้อมอนิเมชัน · ปุ่มย่อในโหมดนี้เรียก setDockHidden(true)
  function setDockHidden(hidden) {
    panelDockHidden = Boolean(hidden);
    panel.classList.toggle('dock-hidden', panelDockHidden);
    const tab = root.querySelector('[data-dock-tab]');
    if (tab) {
      const label = panelDockHidden ? 'เปิด MR.Camp' : 'พับ MR.Camp';
      tab.title = label;
      tab.setAttribute('aria-label', label);
      tab.setAttribute('aria-expanded', String(!panelDockHidden));
    }
  }
  function applyDockApart(open) {
    panel.classList.toggle('dock-apart', open);
    if (!open) { panelDockHidden = false; panel.classList.remove('dock-hidden'); return; }
    const side = panelSide;
    panel.classList.toggle('dock-left', side === 'left');
    panel.classList.toggle('dock-right', side === 'right');
    const width = Math.min(420, Math.max(240, window.innerWidth - 12));
    panel.style.transform = '';
    panel.style.top = '0px';
    panel.style.left = side === 'left' ? '0px' : Math.max(0, window.innerWidth - width) + 'px';
    panel.style.setProperty('--nc-panel-max', window.innerHeight + 'px');
  }
  function positionPanel(left = panel.offsetLeft, top = panel.offsetTop) {
    if (panel.classList.contains('dock-apart') && disclosure.open) {
      applyDockApart(true);
      return;
    }
    if (!Number.isFinite(left)) left = 12;
    if (!Number.isFinite(top)) top = 166;
    panel.style.left = Math.max(6, Math.min(left, window.innerWidth - panel.offsetWidth - 6)) + 'px';
    const maxTop = disclosure.open
      ? Math.max(6, window.innerHeight - 74 - 220)
      : Math.max(6, window.innerHeight - panel.offsetHeight - 6);
    top = Math.max(6, Math.min(top, maxTop));
    panel.style.top = top + 'px';
    // Keep the scrolling panel inside the game viewport; otherwise the bottom
    // actions (เริ่ม / ทดสอบ) sit off-screen and cannot be clicked.
    // 74px = summary button (54) + its gap/margin (5) + bottom breathing room (15).
    panel.style.setProperty('--nc-panel-max', Math.max(220, window.innerHeight - top - 74) + 'px');
  }

  /* --- แท็บ หลัก / ทดสอบ / ประวัติ --- */
  const tabButtons = [...root.querySelectorAll('[data-helper-tab]')];
  const tabPanels = [...root.querySelectorAll('[data-helper-panel]')];
  const showHelperTab = name => {
    for (const button of tabButtons) {
      const active = button.dataset.helperTab === name;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
    for (const tabPanel of tabPanels) if (tabPanel) tabPanel.hidden = tabPanel.dataset.helperPanel !== name;
    if (name === 'history') {
      const view = historyLootView && !historyLootView.hidden ? true
        : (historySummaryView && !historySummaryView.hidden ? 'summary' : false);
      showFarmHistory(view);
    }
    positionPanel();
  };
  for (const button of tabButtons) {
    button.addEventListener('click', () => showHelperTab(button.dataset.helperTab));
  }

  /* --- ยุบเข้าขอบจอเมื่อพับแผงและไม่ได้ใช้งาน --- */
  panel.style.transition = 'transform 280ms cubic-bezier(.2, .8, .2, 1)';
  let docked = false;
  let pointerInside = false;
  let focusInside = false;
  let dockTimer = 0;

  const dockDialogOpen = () => restockDialog.open;
  const canDock = () => !disclosure.open && !drag && !dockDialogOpen()
    && !pointerInside && !focusInside;

  function dockSide() {
    const center = panel.offsetLeft + panel.offsetWidth / 2;
    return center <= window.innerWidth / 2 ? 'left' : 'right';
  }

  function undockPanel() {
    clearTimeout(dockTimer);
    dockTimer = 0;
    if (!docked) return;
    docked = false;
    // เก็บ class ด้านไว้ เพื่อให้แผงเปิดออกจากขอบด้านเดิมและปุ่มยังชิดขอบ
    panel.classList.remove('is-docked');
    panel.style.transform = '';
  }

  // ย้ายตัวแผงไปชิดขอบจริง (ไม่ใช่แค่ translate หลบเล็กน้อย)
  // แล้วค่อย translate ให้เหลือติ่งโผล่ — ค่า panelLeft/panelTop ที่บันทึกไว้ไม่ถูกแตะ
  function applyDockPosition(side) {
    panel.classList.remove('dock-apart');
    panelDockHidden = false;
    panel.classList.remove('dock-hidden');
    panel.classList.toggle('dock-left', side === 'left');
    panel.classList.toggle('dock-right', side === 'right');
    const left = side === 'left' ? 0 : Math.max(0, window.innerWidth - panel.offsetWidth);
    panel.style.left = `${left}px`;
    const top = Math.max(6, Math.min(panel.offsetTop, window.innerHeight - panel.offsetHeight - 6));
    panel.style.top = `${top}px`;
    panel.style.transform = side === 'left'
      ? 'translateX(calc(-100% + 15px))'
      : 'translateX(calc(100% - 15px))';
  }

  function dockPanel(force = false) {
    clearTimeout(dockTimer);
    dockTimer = 0;
    if (!force && !canDock()) return;
    docked = true;
    panel.classList.add('is-docked');
    applyDockPosition(dockSide());
  }

  function scheduleDock(delay = 300) {
    clearTimeout(dockTimer);
    dockTimer = 0;
    if (!canDock()) return;
    dockTimer = setTimeout(dockPanel, delay);
  }

  panel.addEventListener('pointerenter', () => {
    pointerInside = true;
    undockPanel();
  });
  panel.addEventListener('pointerleave', () => {
    pointerInside = false;
    scheduleDock(180);
  });
  panel.addEventListener('focusin', () => {
    focusInside = true;
    undockPanel();
  });
  panel.addEventListener('focusout', () => {
    focusInside = false;
    scheduleDock(180);
  });
  document.addEventListener('pointermove', event => {
    if (!docked) return;
    const rect = panel.getBoundingClientRect();
    const pad = 32;
    if (event.clientX >= rect.left - pad && event.clientX <= rect.right + pad &&
        event.clientY >= rect.top - pad && event.clientY <= rect.bottom + pad) {
      undockPanel();
      pointerInside = false;
      clearTimeout(dockTimer);
      dockTimer = setTimeout(() => { if (!pointerInside && !focusInside) dockPanel(); }, 700);
    }
  }, true);
  window.addEventListener('resize', () => {
    if (docked) applyDockPosition(dockSide());
  });

  summary.addEventListener('pointerdown', undockPanel);
  disclosure.addEventListener('toggle', () => {
    applyDockApart(disclosure.open);
    if (disclosure.open) {
      undockPanel();
    } else {
      // ปิดเมนูแล้วปลดโฟกัสที่ค้างอยู่ในแผง ไม่งั้นแผงจะค้างไม่ยอมยุบเข้าขอบ
      if (root.activeElement && typeof root.activeElement.blur === 'function') {
        root.activeElement.blur();
      }
      focusInside = false;
      scheduleDock(120);
    }
  });
  for (const dialog of [restockDialog]) {
    dialog.addEventListener('close', () => scheduleDock(180));
  }
  for (const selector of ['[data-restock-edit]']) {
    root.querySelector(selector)?.addEventListener('click', () => {
      pointerInside = true;
      undockPanel();
    });
  }
  restockToggle.addEventListener('change', () => {
    if (restockToggle.checked) {
      pointerInside = true;
      undockPanel();
    }
  });
  // เปิดแผงค้างในคอลัมน์ขวาตั้งแต่เริ่ม ไม่ต้องกดไอคอนลอย — ล้างค่าย่อที่บันทึกไว้ด้วย
  if (minimized) {
    minimized = false;
    try { localStorage.setItem(MINIMIZED_KEY, '0'); } catch {}
    applyMinimized();
  }
  const panelSideButton = root.querySelector('[data-panel-side]');
  function syncPanelSideButton() {
    if (!panelSideButton) return;
    const atRight = panelSide === 'right';
    panelSideButton.textContent = atRight ? '⇤' : '⇥';
    panelSideButton.title = atRight ? 'ย้ายแผงไปด้านซ้าย' : 'ย้ายแผงไปด้านขวา';
    panelSideButton.setAttribute('aria-label', panelSideButton.title);
  }
  syncPanelSideButton();
  panelSideButton?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    panelSide = panelSide === 'left' ? 'right' : 'left';
    saveSettings();
    syncPanelSideButton();
    if (panel.classList.contains('dock-apart') && disclosure.open) applyDockApart(true);
  });
  root.querySelector('[data-dock-tab]')?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDockHidden(!panelDockHidden);
  });
  disclosure.open = true;
  applyDockApart(true);
  undockPanel();

  function fillMiningMaps(selected) {
    const available = oreSelect.value === 'all'
      ? [...new Set([...ores.values()].flatMap(ore => ore.maps))]
      : ores.get(oreSelect.value).maps;
    mineMapSelect.replaceChildren(new Option('แผนที่ที่อยู่ตอนนี้', 'here'));
    // value ต้องเป็นชื่ออังกฤษ (ใช้ค้น entry) แต่ข้อความที่แสดงแปลตามภาษาเกม
    for (const name of available) mineMapSelect.append(new Option(mapLabel(name), name));
    mineMapSelect.value = selected === 'here' || available.includes(selected) ? selected : available[0];
    if (recordButton) recordButton.hidden = oreSelect.value === 'all';
    recordButton.textContent = oreSamples[oreSelect.value] ? 'บันทึกรูปสายแร่ใหม่' : 'จำรูปสายแร่';
    showOreDetails();
  }

  function showOreDetails() {
    const ore = ores.get(oreSelect.value);
    const floorLevel = nightCampMiningFloors.get(mineMapSelect.value) || 0;
    if (ore) {
      // Native 24×24 preview tiles from the Wiki's material atlas.
      oreIcon.style.backgroundImage = 'url("https://play.nightcamp.app/wiki/data/wiki_mats.webp?v=20261121070657180")';
      oreIcon.style.backgroundSize = '2040px 408px';
      oreIcon.style.backgroundPosition = `-${24 * ore.iconColumn}px -96px`;
      oreDetails.textContent = `Mining Lv ${Math.max(ore.level, floorLevel)} · พลั่ว ${ore.pickaxe}+ · ${ore.hits} ครั้ง · `;
    } else {
      oreIcon.style.backgroundImage = 'url("https://play.nightcamp.app/wiki/assets/p/l_ore.webp")';
      oreIcon.style.backgroundSize = 'contain';
      oreIcon.style.backgroundPosition = 'center';
      oreDetails.textContent = floorLevel ? 'ชั้นนี้ต้อง Mining Lv ' + floorLevel + '+ · ' : '';
    }
  }

  function updateMode() {
    if (farmSettings) farmSettings.hidden = modeSelect.value !== 'farm';
    if (mineSettings) mineSettings.hidden = modeSelect.value !== 'mine';
    if (questSettings) questSettings.hidden = modeSelect.value !== 'quest';
  }

  const mapSelector = '#sq [data-sq="map"]';
  const shopWindowKeys = ['shop', 'shopbag', 'store'];
  // หน้าจอตอนขายอุปกรณ์หลายชิ้น: ปิด bulk/กระเป๋า/หน้าใส่หลังขายเสร็จด้วย
  const equipSaleWindowKeys = ['bulk', 'bag', 'equip'];
  const gameWindow = key => visible(`#sq [data-sq="${key}"]`);
  const mapWindow = () => visible(mapSelector);
  const shopWindow = () => gameWindow('shop');
  const autoWindow = () => visible('#sq [data-sq="auto"]');
  const craftWindow = () => visible('#sq [data-sq="craft"]');

  // ถามข้อมูลร้าน/โรงตีเหล็กจาก main world (camp-page.js อ่าน window.NC ได้)
  // response เป็น synchronous เพราะ listener ตอบกลับทันที; null = ยังไม่มี bridge
  function campBridge(payload) {
    let response;
    const receive = event => {
      try { response = JSON.parse(event.detail); } catch { response = null; }
    };
    document.addEventListener('nightcamp-helper:camp-result', receive, { once: true });
    try {
      document.dispatchEvent(new CustomEvent('nightcamp-helper:camp', { detail: JSON.stringify(payload) }));
    } catch {
      response = null;
    } finally {
      document.removeEventListener('nightcamp-helper:camp-result', receive);
    }
    return response;
  }
  function campState({ rows = false } = {}) {
    const response = campBridge({ action: 'state', rows });
    return response && response.ok && response.state ? response.state : null;
  }
  function applyAutoPotionLines() {
    return campBridge({ action: 'auto-lines', hp: runThresholds?.hpPotion ?? hpPotion,
      sp: runThresholds?.spPotion ?? spPotion, rest: autoRest });
  }
  let repairProbeAt = 0;
  let repairProbeValue = null;
  function resetRepairProbe() {
    // หลังซ่อม ให้เว้นการเตือนหนึ่งรอบก่อนอ่านค่าความทนใหม่ กัน loop จาก snapshot ที่ยังไม่อัปเดต
    repairProbeAt = performance.now();
    repairProbeValue = false;
  }
  const lifeWindow = () => visible('#sq [data-sq="life"]');
  const channelWindow = () => visible('#sq [data-sq="chan"]');
  const weightPrompt = () => visible('#sq [data-sq="premstop"] button[data-pjs="walk"]');
  const hudAuto = () => visible('#sq button[data-a="autoT"]');
  const currentZone = () => visible('#sq [data-f="zone"]')?.textContent.trim();
  const genericZone = zone => /\b(?:entrance|exit)\b|ทางเข้า|ทางออก/i.test(zone || '');

  function readFarmAreas() {
    try {
      const saved = JSON.parse(localStorage.getItem(farmAreasKey));
      if (Array.isArray(saved)) return new Map(saved.filter(entry => Array.isArray(entry) &&
        typeof entry[0] === 'string' && (typeof entry[1] === 'string' || entry[1] === null)));
    } catch {
      // The current session can still learn when storage is unavailable.
    }
    return new Map();
  }

  function rememberFarmArea(zone, area) {
    if (!zone || !area || maps.has(zone) || genericZone(zone) || forestCampZone.test(zone) || mapMatches(zone, area)) return;
    const saved = readFarmAreas();
    const prior = saved.has(zone) ? saved.get(zone) : learnedFarmAreas.get(zone);
    const learned = prior === undefined || mapMatches(prior, area) ? area : null;
    learnedFarmAreas.set(zone, learned);
    if (saved.get(zone) === learned) return;
    saved.set(zone, learned);
    try { localStorage.setItem(farmAreasKey, JSON.stringify([...saved])); } catch {}
  }

  function atDestination(destination, departure) {
    const zone = currentZone();
    if (mapMatches(zone, destination) || mapMatches(subzoneParent(zone), destination)) return true;
    // The map can still show the last farming area just after returning to camp.
    if (!zone || forestCampZone.test(zone) || maps.has(zone) || maps.has(canonicalMapName(zone))) return false;

    const recommendation = visible('#sq [data-a="w-map"]')?.innerText;
    if (recommendation && /\bYou are here\b|คุณอยู่ที่นี่|อยู่ที่นี่|คุณอยู่นี่/i.test(recommendation) &&
        recommendation.split('\n').some(line => mapMatches(line, destination))) return true;

    const visibleArea = mapArea(mapWindow());
    if (visibleArea) return mapMatches(visibleArea, destination);

    if (departure?.zone && zone !== departure.zone && !genericZone(zone) &&
        mapMatches(learnedFarmAreas.get(zone) || learnedFarmAreas.get(canonicalMapName(zone)), destination)) return true;

    // A game build may refresh the map header while the panel is hidden.
    const hiddenArea = departure?.area && mapArea(document.querySelector(mapSelector));
    return Boolean(zone && zone !== departure?.zone && !mapMatches(hiddenArea, departure?.area) &&
      mapMatches(hiddenArea, destination));
  }

  // ชื่อโซนซ้ำกันได้: แมพฟาร์ม "ป่ารากดำ" มีโซน "ลานกองไฟ" ชื่อเดียวกับค่าย
  // จึงต้องยืนยันด้วย map ID ของเกมก่อน แล้วค่อยใช้ชื่อโซนเป็นทางสำรอง
  function atForestCampNow() {
    const live = farmSpotGame('read');
    if (live && typeof live.map === 'string') return live.map === 'camp';
    const state = campState();
    if (state && state.mapId) return state.mapId === 'camp';
    const area = mapArea(mapWindow());
    if (area) return mapMatches(area, 'Forest Camp');
    return forestCampZone.test(currentZone() || '');
  }
  const autoOn = () => {
    const button = hudAuto();
    if (!button) return false;
    // UI ใหม่: ปุ่ม AUTO ติดคลาส on ตอนเปิดอยู่ · UI เดิมดูป้าย ON ใน [data-f="afon"]
    if (button.classList.contains('on')) return true;
    const label = button.querySelector('[data-f="afon"]');
    return Boolean(label && !label.hidden && label.getClientRects().length);
  };

  function showKnownSpots(zone = mineMapSelect.value === 'here' ? currentZone() : mineMapSelect.value) {
    const types = oreSelect.value === 'all' ? [...ores.keys()] : [oreSelect.value];
    const count = zone ? nightCampMiningSpots.inZone(zone, types).length : 0;
    knownSpotsLabel.textContent = count ? `จำจุดแร่แล้ว ${count} จุด · ${mapLabel(zone)}` : 'ยังไม่มีจุดแร่ที่จำไว้';
  }

  function visible(selector, scope = document) {
    return [...scope.querySelectorAll(selector)].find(element =>
      element.getClientRects().length && getComputedStyle(element).visibility === 'visible');
  }

  function gameButton(pattern, scope = document, { includeDisabled = false } = {}) {
    return [...scope.querySelectorAll('button')].find(button =>
      (includeDisabled || !button.disabled) && button.getClientRects().length &&
      getComputedStyle(button).visibility === 'visible' &&
      pattern.test(button.innerText.trim()));
  }

  function fillMapPicker(selected) {
    mapSelect.replaceChildren();
    const groups = new Map();
    const available = [];
    for (const entry of maps.values()) {
      if (isHiddenFarmMap(entry)) continue;
      available.push(entry.name);
      let group = groups.get(entry.region);
      if (!group) {
        group = document.createElement('optgroup');
        group.label = mapLabel(entry.group || 'Campfire Forest');
        groups.set(entry.region, group);
        mapSelect.append(group);
      }
      group.append(new Option(mapLabel(entry.name), entry.name));
    }
    mapSelect.value = available.includes(selected) ? selected :
      available.includes('Pumpkin Patch') ? 'Pumpkin Patch' : available[0] || '';
    // แมพหลักเปลี่ยน -> แมพสำรองต้องตัดแมพนั้นออกและล้างค่าที่ซ้ำให้
    fillBossEscapeMaps(bossEscapeMapSelect.value);
    renderMapSearch();
  }

  function isHiddenFarmMap(entry) {
    return hiddenFarmMaps.has(entry.name) || hiddenFarmMaps.has(entry.path?.at(-1));
  }

  function setMapMenu(open) {
    if (mapMenu) mapMenu.hidden = !open;
    mapPicker.setAttribute('aria-expanded', String(open));
    mapSearch.value = '';
    renderMapSearch();
  }

  function normalizeMapName(value) {
    return value.toLowerCase().replace(/[‘’]/g, "'").replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ').trim();
  }

  function farmCharacterLevel() {
    const text = visible('#sq [data-f="lvs"]')?.textContent.trim();
    const level = text?.match(/^(?:Lv\.?|เลเวล)\s*(\d+)/i)?.[1];
    return level ? Number(level) : null;
  }

  function savedFarmSpot(name) {
    const id = maps.get(name)?.path?.at(-1);
    return id ? farmSpots.get(id) : [...farmSpots.values()].find(spot => spot.name === name);
  }

  function updateFarmSpotLabel() {
    const spot = savedFarmSpot(mapSelect.value);
    if (toggleFarmSpotButton) toggleFarmSpotButton.textContent = spot ? 'ลบหมุด' : 'ปักหมุด';
    if (farmSpotLabel) farmSpotLabel.hidden = !spot;
    if (farmSpotLabel) farmSpotLabel.textContent = spot ? 'จุดที่บันทึก · ' + mapLabel(spot.zone || spot.name) : '';
  }

  function farmSpotGame(action, spot) {
    let response;
    const receive = event => { response = JSON.parse(event.detail); };
    document.addEventListener('nightcamp-helper:farm-spot-result', receive, { once: true });
    try {
      document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-spot', { detail: JSON.stringify({
        action, map: spot?.map, x: spot?.x, y: spot?.y
      }) }));
    } finally {
      document.removeEventListener('nightcamp-helper:farm-spot-result', receive);
    }
    return response;
  }

  // บอสเกิดในแมพปัจจุบัน: อ่านจากสแน็ปช็อตเกมผ่าน farm-spot-page (action 'boss')
  // คืน null = อ่านไม่ได้/ไม่มีบอส ต้องไม่หนี ไม่มีข้อมูลห้ามเดา
  function liveBossHere() {
    try {
      const found = farmSpotGame('boss');
      return Array.isArray(found) && found.length ? found[0] : null;
    } catch { return null; }
  }

  // แมพสำรองที่ปลอดภัย: มี EXP เหมาะกับเลเวล (fit) และค่า EXP เป็นบวก ไม่ใช่ดัน
  // ดันแยกด้วยโครง path: ดันมีชั้นย่อยที่ต้องเลือกต่อ ใช้เฉพาะแมพตื้นที่วาร์ปตรงได้
  // ข้อความในช่องเลือกแมพ: ชื่อแมพ + เลเวล + EXP + ความเหมาะสม (ชุดเดียวกับรายการแมพหลัก)
  // มีเฉพาะตอนแคตตาล็อกตรงเลเวลปัจจุบันเท่านั้น ไม่งั้นตัดส่วนที่ไม่มีออก ไม่แต่งเลขเอง
  function bossEscapeOptionLabel(entry) {
    const hasStats = catalogLevel !== null && catalogLevel === farmCharacterLevel();
    const parts = [entry.level, hasStats && Number.isFinite(entry.exp) ? 'EXP ' + entry.exp + '%' : '',
      hasStats && Object.hasOwn(mapFitStates, entry.fit) ? mapFitStates[entry.fit].text : '']
      .filter(Boolean);
    return mapLabel(entry.name) + (parts.length ? ' · ' + parts.join(' · ') : '');
  }
  function fillBossEscapeMaps(choice) {
    // แมพหลักที่เลือกอยู่จะไม่โผล่ในแมพสำรอง (หนีบอสไปแมพเดียวกันไม่มีประโยชน์)
    const mainMap = mapSelect.value;
    const candidates = [...maps.values()].filter(entry => bossEscapeCandidate(entry) && entry.name !== mainMap);
    // แมพที่เหมาะกับเลเวลมาก่อน แล้ว EXP มากไปน้อย · ไม่มีข้อมูลให้เรียงตามชื่อไว้ก่อน
    const fitRank = entry => entry.fit === 'fit' ? 0 : 1;
    candidates.sort((a, b) => fitRank(a) - fitRank(b) ||
      (Number.isFinite(b.exp) ? b.exp : -1) - (Number.isFinite(a.exp) ? a.exp : -1) ||
      String(a.name).localeCompare(String(b.name)));
    bossEscapeMapSelect.innerHTML = '<option value="">— ยังไม่เลือกแมพสำรอง —</option>' +
      candidates.map(entry => `<option value="${entry.name}">${bossEscapeOptionLabel(entry)}</option>`).join('');
    bossEscapeMapSelect.value = choice && candidates.some(entry => entry.name === choice) ? choice : '';
    if (!bossEscapeMapSelect.value) bossEscapeMap = '';
    const picked = maps.get(bossEscapeMapSelect.value);
    bossEscapeSuitability.textContent = picked ? bossEscapeOptionLabel(picked) : '';
    bossEscapeSuitability.hidden = !picked;
  }
  function bossEscapeCandidate(entry) {
    if (!entry || !entry.path?.length || !entry.group) return false;
    if (entry.name === 'Forest Camp' || /camp/i.test(entry.path.at(-1) || '')) return false;
    if (entry.fit === 'hard' || entry.fit === 'easy') return false;
    if (!(Number(entry.exp) > 0)) return false;
    // ไม่ใช่ดัน: path ของดันลึกหลายชั้นและต้องเลือกชั้นย่อยต่อ ใช้เฉพาะแมพตื้นที่วาร์ปตรงได้
    if (entry.path.length > 3) return false;
    return true;
  }

  function atSavedFarmSpot(spot, position = farmSpotGame('read', spot)) {
    return position?.map === spot.map && !position.walking && position.near;
  }

  async function walkToSavedFarmSpot(signal, spot, onPoll) {
    const position = await waitFor(signal, () => {
      const current = farmSpotGame('read', spot);
      return current?.map === spot.map && current;
    }, 8000, 'ยังยืนยันว่าเข้าแมพหรือชั้นของจุดฟาร์มไม่ได้', 150, false, onPoll);
    if (atSavedFarmSpot(spot, position)) return;
    const error = 'เดินไม่ถึงจุดฟาร์มที่บันทึกไว้';
    say('กำลังเดินไปจุดที่บันทึก · ' + mapLabel(spot.zone || spot.name));
    if (!farmSpotGame('walk', spot)) throw new Error(error + ' · เกมหาเส้นทางเข้าจุดไม่ได้');
    try {
      let stoppedAt;
      await waitFor(signal, () => {
        const current = farmSpotGame('read', spot);
        if (!current) return false;
        if (atSavedFarmSpot(spot, current)) return true;
        if (current.map !== spot.map) throw new Error(error + ' · ตัวละครเปลี่ยนแมพ');
        if (current.walking) stoppedAt = undefined;
        else {
          // The last position update may arrive just after the game's route ends.
          if (stoppedAt == null) stoppedAt = performance.now();
          if (performance.now() - stoppedAt >= 1000) {
            throw new Error(error + ' · ยังห่าง ' + Math.round(current.distance) + ' หน่วย');
          }
        }
      }, 45000, error, 150, false, onPoll);
    } catch (failure) {
      if (failure instanceof GameWaitTimeout) throw new Error(error);
      throw failure;
    } finally {
      farmSpotGame('stop');
    }
  }

  function renderMapSearch() {
    const query = normalizeMapName(mapSearch.value);
    mapPicker.textContent = mapLabel(mapSelect.value) || 'เลือกแมพฟาร์ม';
    mapPicker.setAttribute('aria-label', mapSelect.value ? 'เลือกแมพฟาร์ม · ' + mapLabel(mapSelect.value) : 'เลือกแมพฟาร์ม');
    hideFarmMapButton.disabled = !mapSelect.value;
    if (restoreFarmMapsButton) restoreFarmMapsButton.hidden = !hiddenFarmMaps.size;
    updateFarmSpotLabel();
    mapResults.replaceChildren();
    if (mapResults) mapResults.hidden = mapMenu.hidden;
    if (mapMenu.hidden) return;

    const words = query.split(' ');
    const hasCurrentStats = catalogLevel !== null && catalogLevel === farmCharacterLevel();
    const sort = mapSortModes[mapSort.value];
    const results = [];
    for (const entry of maps.values()) {
      if (isHiddenFarmMap(entry)) continue;
      const { name, level, exp } = entry;
      const key = normalizeMapName(name + ' ' + mapLabel(name));
      if (words.every(word => key.includes(word))) {
        const rank = query ? (key === query ? 0 : key.startsWith(query) ? 1 : 2) : Number(name !== mapSelect.value);
        const range = sort?.field === 'level' ? /^Lv (\d+)(?:–(\d+)|(\+))?$/.exec(level) : null;
        const value = sort?.field === 'level' ? Number(range?.[1]) :
          hasCurrentStats && sort?.field === 'exp' ? exp : undefined;
        const rangeEnd = range?.[3] ? Infinity : Number(range?.[2] ?? range?.[1]);
        results.push({ entry, rank, value, rangeEnd });
      }
    }
    results.sort((a, b) => {
      if (sort) {
        const hasA = Number.isFinite(a.value);
        const hasB = Number.isFinite(b.value);
        if (hasA !== hasB) return hasA ? -1 : 1;
        if (hasA && a.value !== b.value) return sort.direction * (a.value - b.value);
        if (hasA && sort.field === 'level' && a.rangeEnd !== b.rangeEnd) {
          return sort.direction * (a.rangeEnd - b.rangeEnd);
        }
      }
      return a.rank - b.rank;
    });
    for (const { entry: { name, level, exp, fit } } of results) {
      const result = document.createElement('button');
      result.type = 'button';
      result.textContent = mapLabel(name);
      const expLabel = hasCurrentStats && Number.isFinite(exp) ? 'EXP ' + exp + '%' : '';
      if (level || expLabel) {
        const metadata = document.createElement('span');
        metadata.className = 'map-result-meta';
        metadata.textContent = [level, expLabel].filter(Boolean).join(' · ');
        if (expLabel) metadata.title = 'EXP here ' + exp + '%';
        result.append(metadata);
      }
      if (hasCurrentStats && Object.hasOwn(mapFitStates, fit)) {
        result.setAttribute('data-map-fit', fit);
        const suitability = document.createElement('span');
        suitability.className = 'map-result-fit';
        suitability.textContent = mapFitStates[fit].text;
        result.append(suitability);
      }
      result.addEventListener('click', () => {
        if (mapSelect.disabled || !maps.has(name) || isHiddenFarmMap(maps.get(name))) return;
        mapSelect.value = name;
        fillBossEscapeMaps(bossEscapeMapSelect.value);
        setMapMenu(false);
        saveSettings();
        mapPicker.focus();
      });
      mapResults.append(result);
    }
    if (!results.length) {
      const message = document.createElement('small');
      message.textContent = 'ไม่พบชื่อแผนที่';
      mapResults.append(message);
    }
  }

  function weight() {
    const element = visible('#sq [data-f="wt"]') || visible('[data-f="wt"]') || visible('#wt') || visible('.weight');
    const text = element?.textContent?.replaceAll(',', '') || '';
    const match = text.match(/(\d+)\s*\/\s*(\d+)/);
    if (match && Number(match[2]) > 0) return Number(match[1]) / Number(match[2]);
    // บางหน้าจอเกมแสดงแค่เปอร์เซ็นต์ ไม่มีน้ำหนักเต็ม
    const percent = text.match(/(\d+(?:\.\d+)?)\s*%/);
    return percent ? Number(percent[1]) / 100 : null;
  }

  function renderFarmHistory() {
    if (historyEmpty) historyEmpty.hidden = farmHistory.length > 0;
    if (historyList) historyList.hidden = !farmHistory.length;
    historyList.replaceChildren(...farmHistory.map(({ at, message }) => {
      const item = document.createElement('li');
      const detail = document.createElement('span');
      detail.textContent = message;
      item.append(historyTime(at), detail);
      return item;
    }));
  }

  function historyTime(at) {
    const time = document.createElement('time');
    const date = new Date(at);
    time.dateTime = date.toISOString();
    time.textContent = date.toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'medium' });
    return time;
  }

  function showFarmHistory(showLoot) {
    const showSummary = showLoot === 'summary';
    const loot = showLoot === true;
    if (historyActivityView) historyActivityView.hidden = loot || showSummary;
    if (historyLootView) historyLootView.hidden = !loot;
    if (historySummaryView) historySummaryView.hidden = !showSummary;
    historyActivityButton.setAttribute('aria-pressed', String(!loot && !showSummary));
    historyLootButton.setAttribute('aria-pressed', String(loot));
    historySummaryButton?.setAttribute('aria-pressed', String(showSummary));
    if (showSummary) {
      renderFarmSummary();
    } else if (loot) {
      renderFarmLoot();
      lootList.scrollTop = 0;
    } else {
      renderFarmHistory();
      historyList.scrollTop = 0;
    }
  }

  // สรุปย้อนหลัง 7 วัน: อ่านจาก farmDaily + farmLoot (รูน/การ์ด) ที่เก็บในเครื่องนี้
  function farmDayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  function farmDailyEntry(day) {
    let entry = farmDaily.find(item => item.day === day);
    if (!entry) {
      entry = { day, minutes: 0, expPercent: 0, netCoins: 0, kills: 0, deaths: 0, rare: 0 };
      farmDaily.unshift(entry);
      farmDaily = farmDaily.slice(0, farmDailyLimit);
    }
    return entry;
  }
  function saveFarmDaily() {
    try { localStorage.setItem(farmDailyKey, JSON.stringify(farmDaily)); } catch {}
  }
  function renderFarmSummary() {
    if (!summaryBody) return;
    const rareByDay = {};
    for (const item of farmLoot) {
      const day = farmDayKey(new Date(item.at));
      rareByDay[day] = (rareByDay[day] || 0) + (item.quantity || 1);
    }
    const rows = [];
    for (let offset = 0; offset < 7; offset++) {
      const date = new Date();
      date.setDate(date.getDate() - offset);
      const day = farmDayKey(date);
      const entry = farmDaily.find(item => item.day === day);
      const rare = (entry?.rare || 0) + (rareByDay[day] || 0);
      const has = Boolean(entry && (entry.minutes > 0 || entry.kills > 0 || rare > 0));
      const label = date.toLocaleDateString('th-TH', { weekday: 'short', day: '2-digit', month: '2-digit' });
      const row = document.createElement('tr');
      if (!has) {
        row.className = 'no';
        const cell = document.createElement('td');
        cell.textContent = label;
        const empty = document.createElement('td');
        empty.colSpan = 6;
        empty.textContent = 'ไม่มีข้อมูล';
        row.append(cell, empty);
      } else {
        const values = [label,
          `${Math.round(entry.minutes)} น.`,
          `${(entry.expPercent || 0).toFixed(1)}%`,
          Math.round(entry.netCoins || 0).toLocaleString('en-US'),
          Math.round(entry.kills || 0).toLocaleString('en-US'),
          Math.round(entry.deaths || 0).toLocaleString('en-US'),
          rare.toLocaleString('en-US')];
        for (const value of values) {
          const cell = document.createElement('td');
          cell.textContent = value;
          row.append(cell);
        }
      }
      rows.push(row);
    }
    summaryBody.replaceChildren(...rows);
    if (summaryCurrent) summaryCurrent.textContent = autoOn() ? 'กำลังเปิด AUTO · กำลังนับข้อมูลจากหน้าจอเกม' : `ยังไม่ได้เปิด AUTO · อ่าน EXP ล่าสุด ${farmDailyExpPercent() ?? '—'}%`;
  }

  function farmLootIcon(icon) {
    if (typeof icon !== 'string' || icon.length > 350) return '';
    try {
      const url = new URL(icon);
      if (url.origin === 'https://play.nightcamp.app' && !url.username && !url.password &&
          /\.(?:png|webp|avif|jpe?g)$/i.test(url.pathname)) return url.href;
    } catch {
      // Older entries may have no image.
    }
    return '';
  }

  function normalizeFarmLoot(entry) {
    if (typeof entry?.id !== 'string' || !/^bl_(?:rune|card)_[a-z0-9_]{1,95}$/i.test(entry.id) ||
        typeof entry.name !== 'string' || !entry.name.trim() || typeof entry.map !== 'string' ||
        !Number.isSafeInteger(entry.quantity) || entry.quantity < 1 || !Number.isSafeInteger(entry.at) ||
        entry.at < 0 || entry.at > 8640000000000000) return null;
    return { id: entry.id, name: entry.name.trim().slice(0, 120), quantity: entry.quantity,
      map: entry.map.trim().slice(0, 120), at: entry.at, icon: farmLootIcon(entry.icon) };
  }

  function renderFarmLoot() {
    if (lootEmpty) lootEmpty.hidden = farmLoot.length > 0;
    if (lootList) lootList.hidden = !farmLoot.length;
    lootList.replaceChildren(...farmLoot.map(({ id, name, quantity, map, at, icon }) => {
      const item = document.createElement('li');
      const image = document.createElement('img');
      const fallback = wikiLootIcons[id.startsWith('bl_rune_') ? 'rune' : 'card'];
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      if (icon) image.addEventListener('error', () => { image.src = fallback; }, { once: true });
      image.src = icon || fallback;
      const detail = document.createElement('span');
      const title = document.createElement('b');
      title.textContent = `${name} +${quantity.toLocaleString('en-US')}`;
      const time = historyTime(at);
      if (map) time.textContent += ' · ' + map;
      detail.append(title, time);
      item.append(image, detail);
      return item;
    }));
  }

  function recordFarmLoot(event, signal, destination) {
    if (event.target !== document || signal.aborted || !nightCampLicense.allowed() || !autoOn()) return;
    const entry = normalizeFarmLoot({ ...event.detail, map: currentZone() || destination, at: Date.now() });
    if (!entry) return;
    farmLoot.unshift(entry);
    if (farmLoot.length > farmLootLimit) farmLoot.length = farmLootLimit;
    try {
      localStorage.setItem(farmLootKey, JSON.stringify(farmLoot));
    } catch {
      // Keep the current tab's history when storage is unavailable.
    }
    if (!historyPanel.hidden && !historyLootView.hidden) renderFarmLoot();
  }

  function recordFarmEvent(message) {
    if (typeof message !== 'string' || !message.trim()) return;
    const entry = message.trim().slice(0, 300);
    if (farmHistory[0]?.message === entry) return;
    farmHistory.unshift({ at: Date.now(), message: entry });
    if (farmHistory.length > farmHistoryLimit) farmHistory.length = farmHistoryLimit;
    try {
      localStorage.setItem(farmHistoryKey, JSON.stringify(farmHistory));
    } catch {
      // History remains viewable while the game tab is open.
    }
    try {
      console.log('__NIGHTCAMP_HELPER_EVENT__' + JSON.stringify({ at: Date.now(), message: entry }));
    } catch {
      // Console may be unavailable; the Helper keeps running.
    }
    if (!historyPanel.hidden && !historyActivityView.hidden) renderFarmHistory();
  }

  // นับสรุปรายวันแบบ telemetry: อ่าน HUD จริงเป็นช่วง แล้วสะสม delta ของ EXP/เหรียญ/มอน
  // EXP อ่านจากข้อความ EXP% ใน #sq (รูปแบบเดียวกับ lib/night-power และ presence)
  let farmDailyLastTickAt = null;
  let farmDailyExpStart = null;
  let farmDailyCoinsStart = null;
  let farmDailyWeightStart = null;
  const farmDailyHudText = () => visible('#sq')?.innerText || '';
  const farmDailyCoins = () => {
    const hud = readNumber(farmDailyHudText().match(/เหรียญ[^\d]{0,12}([\d,]+)/)?.[1]);
    if (hud !== null && hud !== undefined) return hud;
    const el = readNumber(visible('#sq [data-f="coins"]')?.textContent.trim());
    return el !== null && el !== undefined ? el : shopCoins();
  };
  const farmDailyExpPercent = () => {
    const match = farmDailyHudText().match(/\bEXP\s*([\d.,]+)\s*%/i);
    if (match) return Number(match[1].replace(',', '.'));
    const who = visible('#sq [data-f="who"]')?.textContent || '';
    const fromWho = who.match(/EXP\s*(\d+(?:\.\d+)?)\s*%/i);
    return fromWho ? Number(fromWho[1]) : null;
  };
  function tickFarmDaily(message) {
    if (!autoOn()) { farmDailyLastTickAt = null; return; }
    const entry = farmDailyEntry(farmDayKey());
    const now = Date.now();
    if (farmDailyLastTickAt !== null) {
      const minutes = Math.min((now - farmDailyLastTickAt) / 60000, 5);
      if (minutes > 0) entry.minutes += minutes;
    }
    farmDailyLastTickAt = now;
    const coins = farmDailyCoins();
    if (coins !== null) {
      if (farmDailyCoinsStart === null) farmDailyCoinsStart = coins;
      entry.netCoins = (entry.netCoins || 0) + (coins - farmDailyCoinsStart);
      farmDailyCoinsStart = coins;
    }
    const exp = farmDailyExpPercent();
    if (exp !== null) {
      if (farmDailyExpStart === null) farmDailyExpStart = exp;
      // เลเวลอัพทำให้ % ร่วง ให้ถือว่านับส่วนที่ขาดไปแล้วเต็มรอบแทนการทิ้ง
      entry.expPercent = (entry.expPercent || 0) + (exp >= farmDailyExpStart ? exp - farmDailyExpStart : exp + 100 - farmDailyExpStart);
      farmDailyExpStart = exp;
    }
    // ไม่เดาจำนวนมอนจากน้ำหนักกระเป๋า: น้ำหนักเพิ่มไม่ได้แปลว่าฆ่ามอนเท่าจำนวนนั้น
    // นับเฉพาะข้อความสถานะที่บอกจำนวนฆ่าชัดเจนด้านล่าง
    if (/ตาย|เสียชีวิต|ล้ม/.test(message || '')) entry.deaths += 1;
    const killMatch = (message || '').match(/ฆ่า\s*([\d,]+)\s*(?:ตัว|มอน)/);
    if (killMatch) entry.kills = Math.max(entry.kills, Number(killMatch[1].replaceAll(',', '')) || 0);
    saveFarmDaily();
    if (!historyPanel.hidden && historySummaryView && !historySummaryView.hidden) renderFarmSummary();
  }
  setInterval(() => { try { tickFarmDaily(''); } catch {} }, 5000);
  // ข้อความ "กำลังฟาร์มที่ ..." ต้องโชว์ตัวที่กำลังตีตัวล่าสุดทุกวินาที
  // เขียนเฉพาะในป้ายสถานะ ไม่ผ่าน say() จะได้ไม่ดันล็อก/ประวัติและไม่นับเป็นความคืบหน้า watchdog
  setInterval(() => {
    if (!/^กำลังฟาร์มที่\s/.test(status.textContent || '')) return;
    const base = status.textContent.replace(/ · ตี\s*[·:].*$/, '');
    const target = farmTargetText();
    status.textContent = target ? base + ' · ' + target : base;
  }, 1000);

  // Watchdog เต็ม: จับอาการนิ่งเงียบที่ไม่มีข้อความผิดพลาด (โปรแกรมเดิมกู้เฉพาะขั้นที่พังให้เห็น)
  // ฝั่งฟาร์ม (AUTO เปิด ไม่มีหน้าต่างงาน): 90 วิ เตือน+ถ่ายภาพ · 180 วิ ปิด AUTO ให้เกมเปิดฟาร์มใหม่
  //   · 300 วิ ยกเลิกทั้งรอบแล้วเริ่มรอบฟาร์มใหม่ผ่าน scheduleFarmRestart เดิม (จำกัด 3 ครั้ง/10 นาทีเท่าเดิม
  //   ตันซ้ำกว่านั้นระบบเดิมจะหยุดรอคนตรวจเอง)
  // ฝั่งขั้นงานอื่น (ขาย/ฝาก/คราฟ/เดินทาง/ระหว่างขั้น): ไม่มีความคืบหน้า 240 วิ เตือน · 300 วิ ยกเลิกทั้งรอบเริ่มใหม่
  // ขั้นยืนนิ่งปกติไม่ฟ้องผิด: ขาย/ฝาก/คราฟ/ซ่อมมีหน้าต่างงานเปิดและ AUTO ปิดก่อนเข้า · เดินทางมีธงเดินหรือแผนที่เปิด
  //   · นั่งพักยาหมดหยุดนับ · ขั้นจริงทุกขั้นมีเวลารอสูงสุด 180 วิ จึงตั้งเส้นเตือน/กู้ไว้เกินนั้น
  // สัญญาณคืบหน้า: EXP% / เหรียญ / น้ำหนัก / ชื่อแมพ / ตำแหน่งขยับตั้งแต่ 80 หน่วย / ข้อความฆ่าหรือตาย / ข้อความ say() ใหม่ / ชุดหน้าต่างเปลี่ยน
  const farmStuckWarnMs = 90000;
  const farmStuckReopenMs = 180000;
  const farmStuckRestartMs = 300000;
  const farmStuckGraceMs = 15000;
  const farmPhaseWarnMs = 240000;
  const farmPhaseRestartMs = 300000;
  const farmWatchRecoverSignal = Symbol('farm-watch-recover');
  // ตัวจำกัดเวลาต่อรอบ (กันบัญชี): ถึงขีดแล้วหยุดทั้งรอบ ห้ามเริ่มใหม่อัตโนมัติและห้ามใช้ทางกู้ของ watchdog
  // หน่วยเป็นนาทีในช่องเลือก ค่า 0 = ปิดตัวจำกัด (รันไม่จำกัดเหมือนเดิม)
  // ชื่อหน้าต่างจริงในเกมเท่านั้น: แท็บ Brew/Repair อยู่ในหน้าต่าง craft ไม่ใช่หน้าต่างแยก
  const farmWatchBlockingWindows = ['shop', 'shopbag', 'store', 'bulk', 'bag', 'equip',
    'craft', 'life', 'map', 'chan', 'premstop', 'news', 'auto', 'status'];
  let farmWatch = null;
  let farmPhaseWatch = null;
  let watchRestartCount = 0; // เพดานเริ่มรอบใหม่ของ watchdog เอง แยกจาก restartCount ของระบบเดิม
  let watchdogGaveUp = false; // กันข้อความ/ภาพซ้ำทุก 5 วินาทีหลังครบเพดานกู้
  function farmWatchReset() { farmWatch = null; }
  function farmPhaseReset() { farmPhaseWatch = null; }
  function farmWatchProgress() {
    if (farmWatch) { farmWatch.lastProgressAt = Date.now(); farmWatch.warned = false; farmWatch.stage = 0; }
  }
  function farmWatchResetCounts() { watchRestartCount = 0; watchdogGaveUp = false; }
  function farmWatchLog(stage, detail, extra = {}) {
    try {
      console.log('__NIGHTCAMP_HELPER_WATCHDOG__' + JSON.stringify({ at: Date.now(), stage, detail, ...extra }));
    } catch {}
  }
  // กู้ขั้นสูงสุด: ยกเลิกทั้งรอบด้วยสัญญาณเฉพาะ watchdog ให้ runHelper จบและล้างหน้าจอก่อน
  // แล้ว scheduleFarmRestart เดิมจะเริ่มรอบฟาร์มใหม่จากปลายทางเดิม (วาร์ป/เดินทาง/เปิด AUTO ตามทางปกติ)
  function farmWatchAbortRun(reason, detail, snapshotReason) {
    if (!run || run.signal.aborted || modeSelect.value !== 'farm') return false;
    if (watchRestartCount >= farmRestartLimit) {
      if (!watchdogGaveUp) {
        watchdogGaveUp = true;
        farmWatchLog('give-up', detail + ' · กู้ครบเพดานแล้ว รอตรวจเอง', { reason });
        requestSnapshot(snapshotReason + '-giveup', detail);
        say('นิ่งซ้ำหลังกู้ครบ ' + farmRestartLimit + ' ครั้ง · หยุดรอตรวจด้วยตัวเอง');
      }
      return false;
    }
    watchdogGaveUp = false;
    watchRestartCount += 1;
    farmWatchLog('abort-restart', detail + ' · กู้ครั้งที่ ' + watchRestartCount,
      { reason, watchdogRestarts: watchRestartCount });
    requestSnapshot(snapshotReason, detail);
    say('นิ่งไม่หาย · ยกเลิกทั้งรอบแล้วเริ่มใหม่ผ่านระบบเดิม · ครั้งที่ ' + watchRestartCount);
    run.abort(farmWatchRecoverSignal);
    return true;
  }
  function farmWatchPosition() {
    const pos = farmSpotGame('read');
    return pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)
      ? { map: pos.map || '', x: pos.x, y: pos.y } : null;
  }
  function farmWatchMoved(a, b) {
    if (!a || !b) return false;
    if (a.map && b.map && a.map !== b.map) return true;
    return Math.hypot(a.x - b.x, a.y - b.y) >= 80;
  }
  function farmWatchTick() {
    try {
      if (modeSelect.value !== 'farm' || scanning || recording || !nightCampLicense.allowed()) {
        farmWatchReset(); farmPhaseReset(); return;
      }
      const scope = visible('#sq');
      if (!scope) { farmWatchReset(); farmPhaseReset(); return; }
      const openWindows = [...scope.querySelectorAll('[data-sq]')]
        .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
        .map(el => el.dataset.sq);
      const blockingOpen = openWindows.some(name => farmWatchBlockingWindows.includes(name));
      const farmingNow = trackingFarm && autoOn() && !walkingToDestination && !blockingOpen;
      if (!farmingNow) {
        farmWatchReset();
        if (!run || run.signal.aborted) { farmPhaseReset(); return; }
        farmPhaseTick(openWindows);
        return;
      }
      farmPhaseReset();
      // นั่งพักเมื่อยาหมด: เกมพักตัวอยู่กับที่โดยไม่มี EXP/เหรียญเพิ่ม เป็นเรื่องปกติ
      // อ่านตัวเลขในช่องลัด pot1/pot2 แบบเดียวกับ potionShortage() ใน farm() (ไม่ผูกขนาดยา S/M/L)
      if (autoRest) {
        const shortcutEmpty = [1, 2].every(slot =>
          visible(`#sq button[data-a="pot${slot}"] [data-f="n"]`)?.textContent.trim() === '0');
        if (shortcutEmpty) {
          if (farmWatch) farmWatch.lastProgressAt = Date.now();
          return;
        }
      }
      const coinsRaw = farmDailyCoins();
      const snapshot = {
        exp: farmDailyExpPercent(),
        coins: typeof coinsRaw === 'number' ? coinsRaw : null,
        load: weight(),
        zone: currentZone() || '',
        pos: farmWatchPosition()
      };
      if (snapshot.exp === null && snapshot.coins === null && snapshot.load === null) {
        farmWatchReset();
        return;
      }
      const now = Date.now();
      if (!farmWatch) {
        farmWatch = { ...snapshot, firstAt: now, lastProgressAt: now, warned: false, stage: 0 };
        return;
      }
      const progressed =
        (snapshot.exp !== null && farmWatch.exp !== null && snapshot.exp !== farmWatch.exp) ||
        (snapshot.coins !== null && farmWatch.coins !== null && snapshot.coins !== farmWatch.coins) ||
        (snapshot.load !== null && farmWatch.load !== null && snapshot.load !== farmWatch.load) ||
        (snapshot.zone && farmWatch.zone && snapshot.zone !== farmWatch.zone) ||
        farmWatchMoved(snapshot.pos, farmWatch.pos);
      if (progressed) {
        farmWatch = { ...snapshot, firstAt: farmWatch.firstAt, lastProgressAt: now, warned: false, stage: 0 };
        farmWatchResetCounts();
        return;
      }
      if (farmWatch.exp === null && snapshot.exp !== null) farmWatch.exp = snapshot.exp;
      if (farmWatch.coins === null && snapshot.coins !== null) farmWatch.coins = snapshot.coins;
      if (farmWatch.load === null && snapshot.load !== null) farmWatch.load = snapshot.load;
      if (!farmWatch.zone && snapshot.zone) farmWatch.zone = snapshot.zone;
      if (!farmWatch.pos && snapshot.pos) farmWatch.pos = snapshot.pos;
      if (now - farmWatch.firstAt < farmStuckGraceMs) return;
      const detail = 'AUTO เปิดแต่อย่างไม่ขยับ · EXP ' + (snapshot.exp === null ? 'อ่านไม่ได้' : snapshot.exp + '%') +
        ' · เหรียญ ' + (snapshot.coins === null ? 'อ่านไม่ได้' : snapshot.coins) +
        ' · น้ำหนัก ' + (snapshot.load === null ? 'อ่านไม่ได้' : Math.round(snapshot.load * 100) + '%') +
        ' · แมพ ' + (snapshot.zone || 'ไม่ทราบ') +
        ' · ตำแหน่ง ' + (snapshot.pos ? Math.round(snapshot.pos.x) + ',' + Math.round(snapshot.pos.y) : 'อ่านไม่ได้') +
        ' · หน้าต่างเปิด: ' + (openWindows.join(',') || 'ไม่มี');
      const idleMs = now - farmWatch.lastProgressAt;
      // ขั้น 3: ยังนิ่งหลังลองเปิด AUTO ใหม่แล้ว -> ยกเลิกทั้งรอบ เริ่มรอบฟาร์มใหม่ผ่านระบบเดิม
      if (idleMs >= farmStuckRestartMs && farmWatch.stage < 3) {
        farmWatchReset();
        farmWatchAbortRun('farm-stuck', detail + ' · 300 วิ', 'farm-stuck-restart');
        return;
      }
      // ขั้น 2: ปิด AUTO ก่อน เกมจะเปิดฟาร์มใหม่เองผ่าน farmUntilHeavy (เดินเข้าจุดที่บันทึกถ้ามีหมุด) ไม่ต้องกดแข่งกับรอบหลัก
      if (idleMs >= farmStuckReopenMs && farmWatch.stage < 2) {
        farmWatch.stage = 2;
        farmWatchLog('reopen-auto', detail + ' · 180 วิ', { reason: 'farm-stuck', auto: true });
        requestSnapshot('farm-stuck-reopen', detail);
        say('ฟาร์มนิ่ง 180 วิ · ปิด AUTO ให้เกมเปิดฟาร์มใหม่');
        try {
          if (autoOn() && run && !run.signal.aborted) press(run.signal, hudAuto(), 'ปิด AUTO เพื่อเปิดใหม่ไม่ได้');
        } catch {
          farmWatch.stage = 1;
          return;
        }
        return;
      }
      // ขั้น 1: เตือนครั้งเดียวต่อรอบค้าง
      if (farmWatch.warned || idleMs < farmStuckWarnMs) return;
      farmWatch.warned = true;
      farmWatch.stage = 1;
      farmWatchLog('warn', detail + ' · 90 วิ', {
        reason: 'farm-stuck', auto: true,
        exp: snapshot.exp, coins: snapshot.coins, load: snapshot.load, zone: snapshot.zone
      });
      requestSnapshot('farm-stuck', detail);
      say('เตือน: ฟาร์มนิ่ง 90 วิทั้งที่ AUTO เปิดอยู่ · ถ่ายภาพไว้ตรวจแล้ว · จะลองเปิด AUTO ใหม่ถ้ายังนิ่งต่อ');
    } catch {
      farmWatchReset(); farmPhaseReset();
    }
  }
  // ฝั่งขั้นงานอื่น: รอบกำลังรันแต่ไม่มีข้อความใหม่และหน้าจอไม่เปลี่ยนเกินเส้นเวลา -> เตือนแล้วกู้ขั้นสูงสุด
  function farmPhaseTick(openWindows) {
    const now = Date.now();
    const snap = {
      say: farmSayCount,
      windows: openWindows.join(','),
      zone: currentZone() || '',
      load: weight(),
      pos: farmWatchPosition()
    };
    if (!farmPhaseWatch) {
      farmPhaseWatch = { ...snap, firstAt: now, lastProgressAt: now, warned: false };
      return;
    }
    const watch = farmPhaseWatch;
    const progressed = snap.say !== watch.say || snap.windows !== watch.windows ||
      (snap.zone && watch.zone && snap.zone !== watch.zone) ||
      (snap.load !== null && watch.load !== null && snap.load !== watch.load) ||
      farmWatchMoved(snap.pos, watch.pos);
    if (progressed) {
      farmPhaseWatch = { ...snap, firstAt: watch.firstAt, lastProgressAt: now, warned: false };
      farmWatchResetCounts();
      return;
    }
    if (snap.pos && !watch.pos) watch.pos = snap.pos;
    if (now - watch.firstAt < farmStuckGraceMs) return;
    const idleMs = now - watch.lastProgressAt;
    const detail = 'ขั้นงานนิ่ง · หน้าต่าง: ' + (openWindows.join(',') || 'ไม่มี') +
      ' · แมพ ' + (snap.zone || 'ไม่ทราบ') +
      ' · น้ำหนัก ' + (snap.load === null ? 'อ่านไม่ได้' : Math.round(snap.load * 100) + '%');
    if (idleMs >= farmPhaseRestartMs) {
      farmPhaseReset();
      farmWatchAbortRun('phase-stuck', detail + ' · 300 วิ', 'phase-stuck-restart');
      return;
    }
    if (idleMs >= farmPhaseWarnMs && !watch.warned) {
      watch.warned = true;
      farmWatchLog('warn', detail + ' · 240 วิ', { reason: 'phase-stuck' });
      requestSnapshot('phase-stuck', detail);
      say('เตือน: ขั้นงานนิ่ง 240 วิ · ถ่ายภาพไว้ตรวจแล้ว · จะเริ่มรอบใหม่ถ้ายังนิ่งต่อ');
    }
  }
  setInterval(() => { try { farmWatchTick(); } catch {} }, 5000);


  async function playStopVoice() {
    try {
      if (!stopVoice) stopVoice = new Audio((typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') ? chrome.runtime.getURL('farm-stopped-th.wav') : 'farm-stopped-th.wav');
      if (!stopVoice.paused) return true;
      stopVoice.currentTime = 0;
      await stopVoice.play();
      return true;
    } catch {
      return false;
    }
  }

  // ถ่ายจอไว้ศึกษา: ส่งสัญญาณให้โปรแกรมหลักถ่ายหน้านี้ตอนนี้ แล้วเก็บเป็น PNG ในโฟลเดอร์ logs
  // โปรแกรมหลักจับคู่ภาพกับบรรทัด log ให้ด้วยชื่อเหตุการณ์และเวลาเดียวกัน
  let snapshotLastAt = 0;
  function requestSnapshot(reason, detail) {
    if (globalThis.__NIGHTCAMP_SNAPSHOT_DISABLED__) return;
    const now = Date.now();
    if (now - snapshotLastAt < 3000) return; // กันถ่ายรัวซ้ำเหตุการณ์เดิมใน 3 วินาที
    snapshotLastAt = now;
    try {
      const visibleWindows = visible('#sq')
        ? [...visible('#sq').querySelectorAll('[data-sq]')]
            .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
            .map(el => el.dataset.sq)
        : [];
      console.log('__NIGHTCAMP_HELPER_SNAPSHOT__' + JSON.stringify({
        at: now, reason: String(reason || 'manual').slice(0, 80),
        detail: String(detail || '').slice(0, 300),
        status: String(status.textContent || '').slice(0, 300),
        mode: modeSelect.value, map: mapSelect.value || '',
        windows: [...new Set(visibleWindows)],
        weight: weight(), auto: autoOn(),
      }));
    } catch {}
  }

  // ชื่อตัวที่เกมกำลังตีอยู่ เห็นสดจาก HUD: [data-f="afs"] ขึ้นแบบ "ตี · แมงมุมใยเรือง" และเปลี่ยนเรื่อย ๆ
  const farmTargetText = () => {
    const text = (visible('#sq [data-f="afs"]')?.innerText || '').replace(/\s+/g, ' ').trim();
    return /^ตี\s*[·:]\s*.+/.test(text) ? text : '';
  };
  // ต่อท้ายเฉพาะข้อความ "กำลังฟาร์มที่ ..." · ข้อความอื่นไม่แตะ
  const withFarmTarget = message => {
    const text = String(message || '');
    if (!/^กำลังฟาร์มที่\s/.test(text) || / · ตี\s*[·:]/.test(text)) return text;
    const target = farmTargetText();
    return target ? text + ' · ' + target : text;
  };

  function say(message) {
    // สีสถานะจับจากข้อความตั้งต้น ไม่รวมชื่อตัวที่ต่อท้ายไป
    const text = String(message || '');
    status.textContent = withFarmTarget(text);
    message = status.textContent;
    status.dataset.statusState =
      /ข้ามไปขั้นต่อไป|ข้ามไปขั้นถัดไป/.test(text) ? 'skipped' :
      // แดงเฉพาะข้อความที่รอบหยุดจริงหรือล้มเหลวแบบจบรอบ · คำกว้างแบบ วาร์ปไม่ได้/เดินต่อ ไม่แดง
      /หยุดรอตรวจด้วยตัวเอง|หยุดที่ค่าย|ลองใหม่ครบ|ทดสอบ.*ไม่สำเร็จ|คัดลอกไม่สำเร็จ|สั่งซ่อมไม่สำเร็จ|ไปหาบอสไม่สำเร็จ|เกมหยุด AUTO · .*กำลังรอลองใหม่/.test(text) ? 'error' :
      text === 'หยุดแล้ว' || /กดหยุดฟาร์ม|หยุดฟาร์มเพื่อไปร้าน/.test(text) ? 'stopped' :
      /สำเร็จ|เสร็จ|ครบแล้ว|เข้าคลังครบ|ฟื้นแล้ว/.test(text) ? 'done' :
      /เลือดต่ำ|ยาใกล้หมด|จะหมด|ใกล้หมด/.test(text) ? 'warn' :
      run || /กำลัง|เริ่ม|เดินไป|วาร์ป|ขาย|ฝาก|ซ่อม|ซื้อ/.test(text) ? 'running' :
      /พร้อม/.test(text) ? 'ready' : 'ready';
    const stamped = `${new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} · ${message}`;
    if (testStatus) testStatus.textContent = stamped;
    testLogEntries.push({ at: Date.now(), message: String(message || '') });
    if (testLogEntries.length > 50) testLogEntries.shift();
    renderTestLog();
    title.textContent = run ? 'MR.Camp · ทำงานอยู่' : 'MR.Camp';
    if (autoOn()) trackingFarm = true;
    farmSayCount++;
    tickFarmDaily(message);
    if (/ฆ่า\s*[\d,]+\s*(?:ตัว|มอน)|ตาย|เสียชีวิต|ล้ม/.test(message || '')) farmWatchProgress();
    if (/เกมหยุด AUTO · /.test(message || '')) farmWatchReset();
    if (trackingFarm) recordFarmEvent(message);
  }

  function reportHelperState(state, message, extra) {
    if (state === 'stopped') requestSnapshot('stopped', String(message || '').slice(0, 300));
    try {
      console.log('__NIGHTCAMP_HELPER_STATUS__' + JSON.stringify({
        state, message: String(message || '').slice(0, 300), at: Date.now(), ...(extra || {})
      }));
    } catch {
      // Console may be unavailable; the Helper keeps running.
    }
  }

  class CharacterDown extends Error {}
  class GameWaitTimeout extends Error {}
  class PotionsEmpty extends Error {}
  class RepairRequested extends Error {}
  class LowHpWarp extends Error {}
  class BossEscapeNeeded extends Error {
    constructor(boss) { super('เจอบอสเกิด'); this.boss = boss; }
  }
  // แมพสำรองหนีบอสมาจาก main ไฟล์เดียว: ทุกจอรับค่าเดียวกัน จึงวาร์ปไปแมพเดียวกันในแชนแนลเดิม
  // แต่ละจอแยก persist:slotN localStorage ในจอจึงใช้แชร์ข้ามจอไม่ได้
  // ส่งกลับ main ด้วย console.log แบบเดียวกับช่อง __NIGHTCAMP_HELPER_* อื่น ๆ
  // ค่าในช่องเลือกบนหน้าจอนี้คือค่าที่ผู้ใช้เห็นและเลือกไว้จริง ใช้เป็นหลัก
  // ค่าจาก main เป็นค่ากลางข้ามจอเท่านั้น: ถ้าช่องนี้ว่าง ให้ใช้ค่ากลางแทน
  const readBossEscapeMap = () => bossEscapeMapSelect.value || bossEscapeMap;
  const writeBossEscapeMap = name => {
    bossEscapeMap = typeof name === 'string' ? name : '';
    try { console.log('__NIGHTCAMP_HELPER_BOSS_ESCAPE_SET__' + JSON.stringify({ map: bossEscapeMap })); } catch {}
  };
  document.addEventListener('nightcamp-helper:boss-escape-map', event => {
    if (event.target !== document) return;
    let payload = null;
    try { payload = JSON.parse(event.detail); } catch { payload = null; }
    if (!payload || payload.source !== 'main' || typeof payload.map !== 'string') return;
    bossEscapeMap = payload.map;
    // ช่องว่างเท่านั้นถึงเติมค่ากลางลงช่อง ห้ามทับค่าที่จอนี้เลือกไว้
    if (!bossEscapeMapSelect.value && bossEscapeToggle.checked) {
      bossEscapeMapSelect.value = bossEscapeMap !== mapSelect.value && maps.has(bossEscapeMap) ? bossEscapeMap : '';
    }
  });
  // ขอค่าปัจจุบันจาก main ตอนเปิดจอ (จอเปิดใหม่จะไม่พลาดค่าที่ตั้งไว้จากจอออื่น)
  try { console.log('__NIGHTCAMP_HELPER_BOSS_ESCAPE_GET__'); } catch {}
  class RestockRequested extends Error {
    constructor(potions, shortage) {
      super('ยาถึงเกณฑ์เติม');
      this.potions = potions;
      this.shortage = shortage;
    }
  }
  const returnToCamp = () => gameButton(ThaiPatterns.returnToCamp,
    document, { includeDisabled: true });

  function checkAlive() {
    if (returnToCamp()) throw new CharacterDown('ตัวละครล้ม');
  }

  function checkRunning(signal) {
    if (signal.aborted || ((run?.signal === signal || autoHandoff?.signal === signal) &&
      !nightCampLicense.allowed())) throw new Error('หยุดแล้ว');
  }

  async function waitFor(signal, read, timeoutMs, error, intervalMs = 250, recovering = false, onPoll) {
    const deadline = performance.now() + timeoutMs;
    do {
      checkRunning(signal);
      if (run?.signal === signal && modeSelect.value === 'farm') dismissFarmReport(signal);
      if (!recovering) checkAlive();
      onPoll?.();
      const result = read();
      if (result) return result;
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    } while (performance.now() < deadline);
    throw new GameWaitTimeout(error);
  }

  function farmStepRunner(signal) {
    if (!autoRestartToggle.checked) return runOnce;
    return async function runStep(action, { allowDefeated = false, confirmationOnly = false } = {}) {
      for (let retry = 0; ; retry++) {
        try {
          return await action();
        } catch (error) {
          if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
          const recovering = retry >= farmRetryLimit;
          if (recovering && confirmationOnly) {
            throw new Error(error.message + ` · ลองใหม่ครบ ${farmRetryLimit} ครั้งแล้ว`);
          }
          const delay = recovering ? farmRecoveryDelayMs : farmRetryDelayMs;
          const retryMessage = recovering ? 'รอกู้การทำงานต่อ' : `ลองใหม่ ${retry + 1}/${farmRetryLimit}`;
          say(`${error.message} · ${retryMessage} ใน ${delay / 1000} วินาที`);
          const retryAt = performance.now() + delay;
          let nextPotionAt = 0;
          await waitFor(signal, () => {
            const now = performance.now();
            if (now >= retryAt) return true;
            if (!allowDefeated && travelHealToggle.checked && now >= nextPotionAt &&
                !forestCampZone.test(currentZone() || '') && useTravelPotion(signal)) {
              nextPotionAt = now + 1000;
            }
            return false;
          }, delay + 1000, error.message, 250, allowDefeated);
        }
      }
    };
  }

  async function verifyGameAction(signal, runStep, read, timeoutMs, message, intervalMs,
    { protectFromDeath = runStep !== runOnce, onPoll } = {}) {
    try {
      return await runStep(() => waitFor(signal, read, timeoutMs, message, intervalMs, false, onPoll),
        { confirmationOnly: true });
    } catch (error) {
      // A defeat during confirmation must not send the same transaction again.
      if (protectFromDeath && error instanceof CharacterDown) throw new Error(message);
      throw error;
    }
  }

  async function respawn(signal, resumeMessage, runStep = runOnce, { retryClick = false } = {}) {
    startedAuto = false;
    walkingToDestination = false;
    say('ตัวละครล้ม · กำลังกลับค่าย');
    dismissFarmReport(signal);
    const characterReady = () => Boolean(hudAuto() && currentZone() && weight() !== null &&
      healthRatio({ hudOnly: true }) !== 0);
    const canReturn = action => action && !action.disabled && action.getAttribute('aria-disabled') !== 'true';
    let nextClickAt = 0;
    const requestReturn = action => {
      press(signal, action, 'กดกลับค่ายไม่ได้');
      nextClickAt = performance.now() + 5000;
    };
    await runStep(async () => {
      const button = await waitFor(signal, () => {
        const action = returnToCamp();
        if (!action) return characterReady();
        return canReturn(action) && action;
      }, 20000, 'เกมยังไม่เปิดให้กด Return to Camp', 250, true);
      if (button === true) return;
      requestReturn(button);
      await waitFor(signal, () => {
        const action = returnToCamp();
        if (!action) return characterReady();
        if (retryClick && canReturn(action) && performance.now() >= nextClickAt) requestReturn(action);
        return false;
      }, retryClick ? 60000 : 20000, 'ยังฟื้นตัวละครไม่สำเร็จ กรุณาตรวจหน้าจอเกม', 250, true);
    }, { allowDefeated: true });
    say('ฟื้นแล้ว · ' + resumeMessage);
  }

  function press(signal, button, error) {
    checkRunning(signal);
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') {
      throw new GameWaitTimeout(error);
    }
    button.click();
  }

  function pressWarp(signal, button, error) {
    press(signal, button, error);
    lastHelperWarpAt = performance.now();
  }

  // เฟรมหน้าต่างเกมปิดกากบาทที่ mousedown ก่อน click (แบบเดียวกับ closeFarmMap):
  // กด click ตรง ๆ หน้าข่าวสารไม่ปิด · ส่ง mousedown ก่อน ถ้า handler กันค่าเริ่มต้นไว้ถือว่ารับแล้ว ไม่กดซ้ำ
  function pressWindowClose(signal, close, error) {
    checkRunning(signal);
    if (!close || close.disabled || close.getAttribute('aria-disabled') === 'true') {
      throw new GameWaitTimeout(error);
    }
    const handled = !close.dispatchEvent(new MouseEvent('mousedown', {
      bubbles: true, cancelable: true, button: 0, buttons: 1
    }));
    if (!handled && close.isConnected) close.click();
  }

  function closeWindow(signal, key) {
    const window = gameWindow(key);
    if (window) pressWindowClose(signal, visible('button[data-sqb="close"]', window), 'ปิดหน้าต่างเกมไม่ได้');
  }

  async function openWindow(signal, action, getWindow, onPoll) {
    if (getWindow()) return getWindow();
    // UI ใหม่: ตัวเปิดแผนที่ M เป็น div ใส่ canvas ไม่ใช่ button แล้ว
    const selector = `#sq button[data-a="${action}"], #sq [data-a="${action}"]`;
    if (!visible(selector)) {
      press(signal, visible('#sq button[data-a="menu"]'), 'ไม่พบเมนูเกม กรุณาเข้าเล่นก่อน');
    }
    const interval = onPoll ? 100 : 250;
    const menuItem = await waitFor(signal, () => visible(selector), 2500, 'ไม่พบปุ่มในเมนูเกม', interval, false, onPoll);
    press(signal, menuItem, 'เปิดเมนูเกมไม่ได้');
    return waitFor(signal, getWindow, 3000, 'หน้าต่างเกมไม่เปิด', interval, false, onPoll);
  }

  function mapLabelName(label) {
    return label.replace(/(?:\s*·\s*|\s+)(?:No monsters|ไม่มีมอนสเตอร์)\s*$/iu, '')
      .replace(/\s*·\s*(?:Lv\b|Safe\b|เลเวล|ปลอดภัย).*|\s+(?:Lv|เลเวล)\s*\d+.*$/is, '').trim();
  }

  function mapName(button) {
    const label = button.querySelector('.mw-tag b')?.textContent ||
      button.getAttribute('aria-label') || button.title || button.textContent;
    return mapLabelName(label);
  }

  async   function openMapDetails(signal, map, button, onPoll) {
    const expected = mapName(button);
    const normalized = normalizeMapName(expected);
    const startedAt = performance.now();
    press(signal, button, 'เลือกแผนที่ไม่ได้');
    return waitFor(signal, () => {
      if (mapWindow() !== map) throw new Error('แผนที่ถูกปิด');
      const info = map.querySelector('[data-f="info"]');
      const card = map.querySelector('[data-f="card"]');
      const heading = card?.querySelector('.th') || info?.querySelector(':scope > :first-child > .th') || info?.querySelector('.th');
      if (!heading) return null;
      // เกมไทยอาจห่อชื่อแผนที่ด้วย <b>/<span>; อ่าน textContent ทั้งก้อนแทน text node ตรง ๆ
      const name = mapLabelName((heading.textContent || '').trim());
      if (!name) return null;
      if (!normalized || normalizeMapName(name) === normalized || mapMatches(name, expected)) return name;
      // ชื่อจากปุ่มกับหัวแผงอาจต่าง suffix กัน (เช่น ชั้น/พื้นที่) — ถ้าแผงวาดเสร็จแล้ว
      // ให้เชื่อปุ่มที่เพิ่งคลิก เพราะนั่นคือแผนที่ที่เกมเลือกจริง
      return performance.now() - startedAt >= 900 ? expected : null;
    }, 5000, 'รายละเอียดแผนที่ยังไม่ขึ้น · ' + expected, 50, false, onPoll);
  }

  function readFarmMapStats(map) {
    // UI ใหม่: ป้าย Lv/EXP อยู่ในการ์ด [data-f="card"] นอก [data-f="info"] เดิม
    const tagRoot = map.querySelector('[data-f="card"]') || map.querySelector('[data-f="info"]');
    const tags = [...(tagRoot || map).querySelectorAll('.tag')]
      .map(tag => tag.textContent.trim());
    const range = tags.map(label => label.match(ThaiPatterns.mapLevel)?.[1]).find(Boolean);
    const percent = tags.map(label => label.match(ThaiPatterns.mapExp)?.[1]).find(Boolean);
    const fit = Object.keys(mapFitStates).find(state => tags.some(tag => mapFitStates[state].pattern.test(tag)));
    return {
      level: range ? 'Lv ' + range.replace(/\s*[-–—]\s*/, '–') : undefined,
      exp: percent === undefined ? undefined : Number(percent),
      fit
    };
  }

  function regionTab(map, id) {
    return [...map.querySelectorAll('button.tab[data-r]')]
      .find(button => button.dataset.r === id && button.getClientRects().length);
  }

  function mapPins(map) {
    return [...map.querySelectorAll('button.mw-pin[data-map]')]
      .filter(button => !button.disabled && button.getClientRects().length);
  }

  function dungeonButtons(map) {
    return [...map.querySelectorAll('[data-f="info"] button[data-map]')]
      .filter(button => button.getClientRects().length && !button.disabled);
  }

  async function loadMaps(request) {
    const duringRun = typeof request?.throwIfAborted === 'function';
    if (!nightCampLicense.allowed() || scanning || (run && !duringRun)) return;
    scanning = true;
    loadButton.disabled = true;
    if (!duringRun) startButton.disabled = true;
    catalogScan = duringRun ? null : new AbortController();
    const signal = duringRun ? request : catalogScan.signal;
    const characterLevel = farmCharacterLevel();
    const wasOpen = Boolean(mapWindow());
    let originalRegion;
    let map;
    try {
      say('กำลังอ่านแผนที่จากเกม…');
      map = await openWindow(signal, 'M', mapWindow);
      originalRegion = visible('button.tab.on[data-r]', map)?.dataset.r;
      const regions = [...map.querySelectorAll('button.tab[data-r]')]
        .filter(button => button.getClientRects().length)
        .map(button => ({ region: button.dataset.r, group: button.innerText.trim() }));
      if (!regions.length) throw new Error('ไม่พบแท็บภูมิภาค');
      const found = new Map();
      for (const region of regions) {
        if (mapWindow() !== map) throw new Error('แผนที่ปิดระหว่างโหลดรายชื่อ');
        press(signal, regionTab(map, region.region), 'เปิดภูมิภาคไม่ได้');
        const pins = await waitFor(signal, () => {
          if (!regionTab(map, region.region)?.classList.contains('on')) return null;
          const pins = mapPins(map);
          return pins.length && pins;
        }, 2500, 'อ่านแผนที่ในภูมิภาคไม่ได้');
        const visited = new Set();
        for (const { dataset: { map: id } } of pins) {
          if (visited.has(id)) continue;
          const pin = mapPins(map).find(button => button.dataset.map === id);
          if (pin) await readBranch(pin, []);
        }

        async function readBranch(button, parents) {
          const id = button.dataset.map;
          const name = await openMapDetails(signal, map, button);
          visited.add(id);
          const path = [...parents, id];
          if (visible('button[data-go="drops"]', map)) {
            found.set(name, { name, ...region, path, ...readFarmMapStats(map) });
          }
          const children = dungeonButtons(map).map(child => child.dataset.map);
          let parentOpen = true;
          for (const childId of children) {
            if (visited.has(childId)) continue;
            // Selecting a floor replaces the buttons in its parent's details.
            if (!parentOpen) await selectMap(signal, map, name, { ...region, path });
            const child = dungeonButtons(map).find(candidate => candidate.dataset.map === childId);
            if (!child) continue;
            await readBranch(child, path);
            parentOpen = false;
          }
          if (visited.size % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      if (!found.size) throw new Error('ไม่พบแผนที่ที่มีมอนสเตอร์');
      const selected = mapSelect.value;
      const selectedId = maps.get(selected)?.path?.at(-1);
      const namesById = new Map([...found.values()].map(entry => [entry.path.at(-1), entry.name]));
      for (const [name, entry] of maps) {
        const currentName = namesById.get(entry.path?.at(-1));
        if (currentName && currentName !== name) maps.delete(name);
        else {
          delete entry.exp;
          delete entry.fit;
        }
      }
      for (const entry of found.values()) maps.set(entry.name, entry);
      catalogLoaded = true;
      catalogLevel = characterLevel;
      fillBossEscapeMaps(bossEscapeMapSelect.value);
      fillMapPicker(namesById.get(selectedId) || selected);
      saveSettings();
      say('พบแผนที่ฟาร์ม ' + maps.size + ' แห่ง');
    } catch (error) {
      say(error.message);
    } finally {
      try {
        if (!signal.aborted && map && mapWindow() === map) {
          if (wasOpen) regionTab(map, originalRegion)?.click();
          else closeFarmMap(signal);
        }
      } finally {
        scanning = false;
        catalogScan = null;
        if (!duringRun) loadButton.disabled = startButton.disabled = false;
      }
    }
  }

  function refreshMapCatalog() {
    if (modeSelect.value !== 'farm' || !hudAuto()) return;
    const level = farmCharacterLevel();
    if (!catalogLoaded || (level !== null && level !== catalogLevel)) void loadMaps();
  }

  disclosure.addEventListener('toggle', () => {
    if (disclosure.open && modeSelect.value === 'mine') showKnownSpots();
    if (disclosure.open) refreshMapCatalog();
  });
  loadButton.addEventListener('click', loadMaps);

  // คำขอวาร์ปไปแมพบอสจากหน้าบอสใน telemetry (main.js ส่งแมพที่หาเจอแล้วมาให้)
  let bossTravelController = null;
  function bossDestinationEntry(payload) {
    // ยอมรับเฉพาะแมพที่ telemetry ส่งมาแล้ว main ยืนยันกับเกม: โครง path ต้องตรง mapId ทุกชั้น
    const pathIds = Array.isArray(payload.path) ? payload.path.filter(id => typeof id === 'string' && id) : [];
    if (!payload.mapId || pathIds.at(-1) !== payload.mapId) return null;
    const byPath = (entry) => {
      const ids = entry?.path || [];
      return ids.length === pathIds.length && ids.every((id, i) => id === pathIds[i]);
    };
    let entry = [...maps.values()].find(byPath) ||
      [...maps.values()].find(e => e.path?.at(-1) === payload.mapId);
    if (!entry) {
      if (!payload.name || !payload.region || !pathIds.length) return null;
      entry = { name: payload.name, region: payload.region, path: [...pathIds] };
    }
    if (entry.path?.at(-1) !== payload.mapId) return null;
    if (Array.isArray(entry.path) && entry.path.length && !byPath(entry)) {
      entry = { ...entry, path: [...pathIds] };
    }
    return entry;
  }
  function requestBossTravel(payload) {
    // ต้องมาจาก telemetry ผ่าน main เท่านั้น: ไม่มีรหัสนี้ = ไม่เดินทางอัตโนมัติ
    if (!payload || payload.source !== 'telemetry') return;
    if (!Number.isInteger(payload.tabId)) return;
    if (typeof payload.mapId !== 'string' || !payload.mapId) return;
    if (!nightCampLicense.allowed()) return say('ยังใช้งานไม่ได้ · ตรวจไลเซนส์ก่อน');
    // งานปัจจุบันกำลังวิ่ง: หยุดให้เองเหมือนผู้ใช้กดปุ่ม "หยุด" แล้วรอให้จบจริงก่อนไปหาบอส
    // (เดิมปฏิเสธทันที ผู้ใช้ต้องกดหยุดแล้วกดแมพบอสซ้ำเอง)
    if (scanning) return say('กำลังอ่านแผนที่ · รอสักครู่แล้วกดแมพบอสอีกครั้ง');
    if (recording) return say('กำลังจำรูปสายแร่ · กดยกเลิกก่อน');
    const entry = bossDestinationEntry(payload);
    const destination = entry?.name;
    if (!destination) return say('แมพบอสจาก telemetry ไม่ตรงกับเกม · ไม่เดินทาง');
    if (bossTravelController) bossTravelController.abort();
    const controller = new AbortController();
    bossTravelController = controller;
    // เลิกวาร์ปเมื่อผู้ใช้กดเริ่ม MR.Camp งานปกติใหม่: กันชนกับ run หลัก
    // (run ที่สั่งหยุดเพื่อไปหาบอสในบล็อกด้านล่างไม่นับ)
    const stopRequestedRun = run;
    const giveWay = setInterval(() => { if (run && run !== stopRequestedRun) controller.abort(); }, 500);
    void (async () => {
      try {
        if (run) {
          say('หยุดงานปัจจุบันแล้วไปหาบอส · ' + mapLabel(entry.name));
          run.userStop = true;
          run.abort();
          // รอให้ runHelper จบและปล่อย UI จริงก่อนแตะหน้าจอเกม ไม่งั้นสองงานชนกัน
          let waited = 0;
          while (run && !controller.signal.aborted) {
            await new Promise(resolve => setTimeout(resolve, 200));
            waited += 200;
            if (waited >= 30000) throw new Error('งานปัจจุบันยังไม่หยุด · ไม่ไปหาบอส');
          }
          if (controller.signal.aborted) return;
        }
        const runStep = farmStepRunner(controller.signal);
        await runStep(async () => {
          await stopAutoBefore(controller.signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนไปหาบอส');
        });
        const label = payload.bossName ? 'บอส ' + payload.bossName : 'แมพบอส';
        say('กำลังไปหา' + label + ' · ' + mapLabel(destination) + ' · จาก telemetry');
        maps.set(destination, entry);
        mapSelect.value = destination;
        const warpPlan = farmWarpToggle.checked ? { revivedAt: null, sent: false } : null;
        await runStep(() => travel(controller.signal, destination, null, warpPlan, null));
        if (controller.signal.aborted) return;
        const liveAfter = farmSpotGame('read');
        const bossMapId = entry.path?.at(-1);
        if (bossMapId && liveAfter?.map && liveAfter.map !== bossMapId) {
          return say('ยังไม่ถึงแมพบอส · อยู่ ' + (liveAfter.map || 'ไม่ทราบแมพ'));
        }
        // ถึงแมพบอสแล้ว: เปิด AUTO ทันทีด้วยทางเดิมของสายฟาร์ม (Whole Map + มอนทั้งหมด)
        // เช็ก map id จริงก่อน: อ่านได้แต่ไม่ตรง = ยังไม่เปิดเด็ดขาด
        if (bossMapId && liveAfter?.map === bossMapId) {
          say('map id ตรงแมพบอส · ถึง ' + mapLabel(destination) + ' แล้ว · กำลังเปิด AUTO');
        } else {
          say('ถึงแมพของ' + label + 'แล้ว · กำลังเปิด AUTO');
        }
        if (!autoOn()) {
          await runStep(() => startFarming(controller.signal, null, null));
        }
        say('กำลังฟาร์มที่ ' + mapLabel(destination) + ' · แมพบอส · ไม่กลับไปฟาร์มเดิม');
      } catch (error) {
        if (!controller.signal.aborted) say('ไปหาบอสไม่สำเร็จ · ' + (error?.message || error));
      } finally {
        clearInterval(giveWay);
        if (bossTravelController === controller) bossTravelController = null;
      }
    })();
  }
  document.addEventListener('nightcamp-helper:boss-travel', event => {
    let payload = null;
    try { payload = JSON.parse(event.detail); } catch { payload = null; }
    if (payload && event.target === document) requestBossTravel(payload);
  });

  // คำสั่งจาก Discord (main.js ตรวจแล้วว่าเป็นเจ้าของแอปเท่านั้นก่อนส่งมา)
  // รับเฉพาะ source 'discord' ที่มี requestId แล้วตอบกลับด้วย nightcamp-helper:remote-result รหัสเดียวกัน
  document.addEventListener('nightcamp-helper:remote-command', event => {
    if (event.target !== document) return;
    let payload = null;
    try { payload = JSON.parse(event.detail); } catch { payload = null; }
    if (!payload || payload.source !== 'discord') return;
    const requestId = typeof payload.requestId === 'string' && payload.requestId ? payload.requestId : null;
    if (!requestId) return;
    const reply = (data) => {
      try {
        console.log('__NIGHTCAMP_HELPER_REMOTE_RESULT__' + JSON.stringify({ requestId, ...data }));
      } catch { /* ignore */ }
      try {
        document.dispatchEvent(new CustomEvent('nightcamp-helper:remote-result', {
          detail: JSON.stringify({ requestId, ...data })
        }));
      } catch { /* ignore */ }
    };
    if (payload.action === 'status') {
      // อ่านสดครั้งเดียวต่อค่า: ค่าไหนอ่านไม่ได้ให้เป็น null/ว่าง แล้ว main จะบอกว่าไม่ทราบ ไม่เดาแทน
      const safe = (read, fallback) => { try { return read(); } catch { return fallback; } };
      const liveWeight = safe(() => weight(), null);
      const liveAuto = safe(() => autoOn(), null);
      const hpRatio = safe(() => healthRatio({ hudOnly: true }), null);
      const readPotions = slot => {
        const text = safe(() => visible(`#sq button[data-a="pot${slot}"] [data-f="n"]`)?.textContent.trim(), '') || '';
        return /^\d+$/.test(text) ? Number(text) : null;
      };
      const openWins = safe(() => [...document.querySelectorAll('#sq [data-sq]')]
        .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
        .map(el => el.dataset.sq), []);
      reply({
        ok: true,
        action: 'status',
        running: Boolean(run),
        // เวลาตั้งแต่เริ่มรอบนี้ (วินาที) ใช้บอกว่ารันมานานแค่ไหนแล้ว
        runSeconds: run && runStartedAt ? Math.max(0, Math.round((performance.now() - runStartedAt) / 1000)) : null,
        auto: liveAuto,
        hpPct: hpRatio === null || hpRatio === undefined ? null : Math.round(hpRatio * 100),
        zone: safe(() => currentZone(), '') || '',
        channel: safe(() => currentChannel(), null),
        pot1: readPotions(1),
        pot2: readPotions(2),
        weightPct: liveWeight === null || liveWeight === undefined ? null : Math.round(liveWeight * 100),
        expPct: safe(() => farmDailyExpPercent(), null),
        coins: safe(() => farmDailyCoins(), null),
        openWindows: openWins.filter(Boolean),
        mode: modeSelect.value,
        mapSelected: mapSelect.value || '',
        bossTravel: Boolean(bossTravelController),
        statusText: String(status.textContent || '').trim().slice(0, 200)
      });
      return;
    }
    if (payload.action === 'stop') {
      const wasRunning = Boolean(run);
      const wasBossTravel = Boolean(bossTravelController);
      if (bossTravelController) bossTravelController.abort();
      if (run) {
        run.userStop = true;
        run.abort();
        startButton.disabled = true;
      }
      if (!wasRunning && !wasBossTravel) {
        reply({ ok: false, action: 'stop', message: 'MR.Camp ไม่ได้ทำงานอยู่' });
      } else {
        reply({ ok: true, action: 'stop', message: wasRunning ? 'กำลังหยุด MR.Camp' : 'กำลังหยุดการเดินทางไปหาบอส' });
      }
      return;
    }
    if (payload.action === 'start') {
      if (!nightCampLicense.allowed()) return reply({ ok: false, action: 'start', message: 'ยังใช้งานไม่ได้ · ตรวจไลเซนส์ก่อน' });
      if (run) return reply({ ok: false, action: 'start', message: 'MR.Camp กำลังทำงานอยู่แล้ว' });
      if (bossTravelController) return reply({ ok: false, action: 'start', message: 'กำลังเดินทางไปหาบอสอยู่ · รอให้จบก่อน' });
      if (scanning) return reply({ ok: false, action: 'start', message: 'กำลังอ่านแผนที่ · รอสักครู่' });
      if (recording) return reply({ ok: false, action: 'start', message: 'กำลังจำรูปสายแร่ · ยกเลิกก่อน' });
      if (shopTripPending) return reply({ ok: false, action: 'start', message: 'กำลังไปร้านอยู่ · รอสักครู่' });
      if (modeSelect.value === 'farm' && !mapSelect.value) {
        return reply({ ok: false, action: 'start', message: 'ยังไม่ได้เลือกแมพฟาร์ม · เปิด MR.Camp ในโปรแกรมไปเลือกก่อน' });
      }
      startButton.click();
      reply({
        ok: Boolean(run),
        action: 'start',
        message: run
          ? 'เริ่มแล้ว · ' + (modeSelect.value === 'farm' ? mapSelect.value : modeSelect.value)
          : 'เริ่มไม่สำเร็จ · ' + String(status.textContent || '').trim()
      });
      return;
    }
  });

  async function waitForPostReviveWarp(signal, revivedAt, onPoll) {
    const readyAt = Math.max((revivedAt ?? 0) + postReviveWarpSettleMs, lastHelperWarpAt + helperWarpCooldownMs);
    const ready = () => performance.now() >= readyAt && farmSpotGame('warp-ready') !== false;
    if (ready()) return;
    say('ฟื้นแล้ว · กำลังรอเกมพร้อมวาร์ป');
    try {
      await waitFor(signal, ready, 6000, 'เกมยังไม่พร้อมวาร์ปหลังฟื้นตัวละคร', 100, false, onPoll);
    } catch (error) {
      // รอครบแล้วยังไม่ขึ้นพร้อมวาร์ป: ถ้าตัวละครไม่ตายและอยู่ที่ค่าย/จุดเกิดแล้ว ให้เดินหน้าต่อ
      // การเปิดแผนที่และกดวาร์ปขั้นต่อไปเช็กปุ่มจริงอีกชั้นอยู่แล้ว ไม่ติดอยู่หน้าขั้นรอนี้
      const alive = !(returnToCamp()) && healthRatio({ hudOnly: true }) !== 0;
      if (!(error instanceof GameWaitTimeout) || !alive || !atForestCampNow()) throw error;
    }
  }

  async function confirmFarmWarp(signal, destination, departure, arrived, spot, onPoll, afterRevive, watching) {
    const checkAfter = performance.now() + 8000;
    const outcome = await waitFor(signal, () => {
      if (arrived(departure)) return 'arrived';
      if (watching) {
        const state = farmSpotGame('warp-state');
        if (state === 'not-queued' || state === 'temporary-refusal' || state === 'refused') return state;
      }
      // A different subzone inside camp is not evidence of arrival after reviving.
      const zone = currentZone();
      if (performance.now() >= checkAfter && (spot ? farmSpotGame('read') : zone)) return 'unconfirmed';
      if (!afterRevive && !spot && zone && zone !== departure.zone) return 'unconfirmed';
    }, 10000, 'เกมยังโหลดหลังสั่งวาร์ปไป ' + mapLabel(destination), 150, false, onPoll);
    if (outcome !== 'unconfirmed' || spot) return outcome;
    await openWindow(signal, 'M', mapWindow, onPoll);
    const readUntil = performance.now() + 1500;
    await waitFor(signal, () => arrived(departure) || performance.now() >= readUntil,
      1800, 'ยังอ่านตำแหน่งหลังวาร์ปไม่ได้', 100, false, onPoll);
    return arrived(departure) ? 'arrived' : 'unconfirmed';
  }

  // จุดวาร์ปใกล้ปลายทางที่สุดตามเส้นทางแมพ: ancestor ร่วมที่ยาวที่สุดของ path ปลายทาง
  // (แมพที่ยังไม่เคยไปจะไม่มีปุ่มวาร์ป แต่แมพพ่อ/ปู่บนเส้นทางมักวาร์ปได้)
  function nearestWarpAncestors(entry) {
    const path = Array.isArray(entry?.path) ? entry.path.filter(id => typeof id === 'string' && id) : [];
    if (path.length < 2) return [];
    const targetId = path.at(-1);
    const byId = new Map();
    for (const candidate of maps.values()) {
      const cpath = Array.isArray(candidate.path) ? candidate.path.filter(id => typeof id === 'string' && id) : [];
      if (cpath.length) byId.set(cpath.at(-1), candidate);
    }
    const out = [];
    for (let shared = path.length - 1; shared >= 1; shared--) {
      const ancestorId = path[shared - 1];
      if (ancestorId === targetId) continue;
      const candidate = byId.get(ancestorId) || { name: ancestorId, region: entry.region, path: path.slice(0, shared) };
      const cpath = candidate.path || [];
      if (cpath.length && cpath.length !== shared) continue;
      if (!cpath.every((mapId, index) => mapId === path[index])) continue;
      out.push({ entry: candidate, id: ancestorId, shared, remaining: path.length - shared });
    }
    return out.sort((a, b) => b.shared - a.shared);
  }

  function nearestWarpAncestor(entry) {
    return nearestWarpAncestors(entry)[0] || null;
  }

  // ตัวหมายบนหมุดแมพ: เกมบอกตรง ๆ ว่าแมพนั้น "เคยมาแล้ว · วาร์ปได้"
  // UI เดิมอยู่บน <i class="mw-seen" data-nat-title=...> UI ใหม่ย้ายไป title= ตรง ๆ
  function warpablePinIds(map) {
    const ids = new Set();
    const scope = map && map.querySelectorAll ? map : document;
    for (const mark of scope.querySelectorAll('i.mw-seen')) {
      const title = mark.getAttribute('data-nat-title') || mark.getAttribute('title') || '';
      if (!title.includes('เคยมาแล้ว') || !title.includes('วาร์ปได้')) continue;
      const pin = mark.closest('button[data-map]');
      const id = pin?.dataset.map;
      if (typeof id === 'string' && id) ids.add(id);
    }
    return ids;
  }

  function nearbyWarpablePins(map, targetId, seenById) {
    const panel = mapWindow() || map;
    if (!panel || !targetId || !seenById || !seenById.size) return [];
    const pins = mapPins(panel);
    const targetPin = pins.find(pin => pin.dataset.map === targetId);
    if (!targetPin) return [];
    const targetRect = targetPin.getBoundingClientRect();
    const byId = new Map();
    for (const candidate of maps.values()) {
      const candidateId = candidate.path?.at(-1);
      if (typeof candidateId === 'string' && candidateId) byId.set(candidateId, candidate);
    }
    const targetEntry = byId.get(targetId);
    return pins
      .filter(pin => pin.dataset.map && pin.dataset.map !== targetId && seenById.has(pin.dataset.map))
      .map(pin => {
        const rect = pin.getBoundingClientRect();
        return {
          id: pin.dataset.map,
          entry: byId.get(pin.dataset.map) || { name: mapName(pin) || pin.dataset.map, region: targetEntry?.region, path: [pin.dataset.map] },
          distance: Math.hypot(rect.left + rect.width / 2 - targetRect.left - targetRect.width / 2, rect.top + rect.height / 2 - targetRect.top - targetRect.height / 2)
        };
      })
      .filter(item => item.entry?.name)
      .sort((a, b) => a.distance - b.distance);
  }

  // ป้าย "ทางไป N วาร์ป:" ใน HUD เกม (#sq [data-a="w-map"] .xl) บอก chain จริงจากเกม
  // ตัวอย่าง: ทางไป 4 วาร์ป: A > B > C > D (ลูกศร <i class="qi" data-q="chev_r"> คั่น)
  // ใช้ป้ายนี้หาจุดวาร์ปใกล้ปลายทาง แทนการเดาจากระยะหมุดบนหน้าจอ
  function routeHintText() {
    // ป้าย "ทางไป N วาร์ป:" อยู่ได้ทั้งบน HUD (#sq) และในหน้าต่างแผนที่
    // หา .xl ตัวที่ข้อความมี "ทางไป" จริง ไม่สนว่าแผนที่เปิดอยู่หรือไม่
    const candidates = document.querySelectorAll('#sq [data-a="w-map"] .xl, [data-a="w-map"] .xl, .xl');
    let el = [...candidates].find(node => /ทางไป|Route/i.test(node.textContent || ''));
    if (!el) {
      const box = document.querySelector('#sq [data-a="w-map"]');
      if (box && /ทางไป|Route/i.test(box.textContent || '')) el = box;
    }
    if (!el) return '';
    // ชื่อแมพอยู่ใน <b> คั่นด้วย <i class="qi" data-q="chev_r"> (ไม่มีข้อความ)
    // textContent จึงติดกันหมด ต้องแทรกตัวคั่นก่อนอ่าน
    const clone = el.cloneNode(true);
    for (const icon of clone.querySelectorAll('i.qi')) {
      icon.replaceWith(document.createTextNode(' > '));
    }
    return clone.textContent.replace(/\s+/g, ' ').trim();
  }

  function routeHintChain() {
    const text = routeHintText();
    const match = text.match(/ทางไป\s*\d+\s*วาร์ป\s*:\s*(.+)|Route[^:]*:\s*(.+)/i);
    const body = (match?.[1] || match?.[2] || '').trim();
    if (!body) return [];
    const parts = body.split(/[>›»]/).map(name => name.trim()).filter(Boolean);
    if (parts.length > 1) return parts;
    // ไม่มีตัวคั่น (ชื่อแมพติดกัน): แยกด้วยชื่อแมพที่รู้จักใน catalog
    const known = new Set();
    for (const entry of maps.values()) {
      known.add(entry.name);
      if (thaiMapNames[entry.name]) known.add(thaiMapNames[entry.name]);
    }
    for (const thai of Object.values(thaiMapNames)) known.add(thai);
    const names = [...known].filter(name => name.length > 1).sort((a, b) => b.length - a.length);
    const out = [];
    let rest = body;
    while (rest) {
      const hit = names.find(name => rest.startsWith(name));
      if (hit) {
        out.push(hit);
        rest = rest.slice(hit.length).trim();
      } else {
        const space = rest.indexOf(' ');
        if (space < 0) break;
        rest = rest.slice(space + 1).trim();
      }
    }
    return out.length > 1 ? out : parts;
  }

  // หา entry ใน catalog จากชื่อที่ป้าย "ทางไป" บอก (รองรับชื่อไทย/อังกฤษ)
  function routeHintEntries() {
    const chain = routeHintChain();
    const out = [];
    for (const name of chain) {
      const entry = maps.get(name) || maps.get(canonicalMapName(name)) ||
        [...maps.values()].find(candidate => mapMatches(candidate.name, name) || mapMatches(name, candidate.name));
      if (entry && !out.some(item => item.entry === entry)) out.push({ name, entry, id: entry.path?.at(-1) });
    }
    return out;
  }

  async function nearestWarpButton(signal, map, nearId, assistBeforeAuto) {
    await waitForWarpCooldown();
    const ready = () => {
      const panel = mapWindow() || map;
      const button = panel && visible(`button[data-warp="${CSS.escape(nearId)}"]`, panel);
      const price = button?.innerText.trim() || '';
      return button && !button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
        /(?:\d|ฟรี|free)/i.test(price) && { button, price };
    };
    try {
      return await waitFor(signal, ready, 6000, 'จุดใกล้สุดยังไม่มีปุ่มวาร์ปที่กดได้', 150, false, assistBeforeAuto);
    } catch (error) {
      if (error instanceof GameWaitTimeout) return null;
      throw error;
    }
  }

  async function travel(signal, destination, assistBeforeAuto, warpPlan, spot) {
    // Saved points use the game world's map ID. The map header can still show the previous world.
    const preferWarp = warpPlan && !warpPlan.sent;
    const afterRevive = warpPlan && warpPlan.revivedAt !== null;
    const entry = maps.get(destination);
    let targetMap = spot?.map || entry?.path?.at(-1);
    const arrived = departure => {
      // ยืนยันด้วย map ID จากเกมก่อนเสมอ: ชื่อโซนในเกมไทยอาจเป็น "ลานหินเล็ก"
      // หรือ "ทางเข้า..." ทำให้การเทียบชื่อพลาดแล้ว MC เข้าใจว่ายังเดินทางอยู่
      const live = farmSpotGame('read');
      const actualMap = live?.map;
      if (targetMap && actualMap) return actualMap === targetMap;
      if (actualMap === 'camp' && !forestCampZone.test(destination)) return false;
      return atDestination(destination, departure);
    };
    // เช็กถึงจุดวาร์ปใกล้สุด: เชื่อ live map id ก่อน ชื่อโซนเป็นทางสำรอง (ใช้ร่วม 3 จุดใน travel)
    const arrivedNearWarp = (nearId, name, departure) => () => {
      const live = farmSpotGame('read')?.map;
      return live ? live === nearId : atDestination(name, departure);
    };
    if (preferWarp && afterRevive && !arrived()) await waitForPostReviveWarp(signal, warpPlan.revivedAt, assistBeforeAuto);
    if (spot) {
      await waitFor(signal, () => farmSpotGame('read'), 8000,
        'ยังอ่านตำแหน่งตัวละครก่อนเดินทางไม่ได้', 150, false, assistBeforeAuto);
    }
    if (!arrived()) {
      let map = await openWindow(signal, 'M', mapWindow);
      if (arrived()) {
        if (mapMatches(mapArea(map), destination)) rememberFarmArea(currentZone(), destination);
      } else {
        let id = await selectMap(signal, map, destination, entry);
        if (spot && id !== spot.map) throw new Error('แผนที่หรือชั้นที่เลือกไม่ตรงกับจุดฟาร์มที่บันทึกไว้');
        // ใช้ id จริงที่เกมเลือก เพื่อยืนยันการวาร์ปโดยไม่ต้องพึ่งชื่อโซนภาษาไทย
        targetMap = id;
        const warpButton = () => {
          const panel = mapWindow();
          return panel && visible(`button[data-warp="${CSS.escape(id)}"]`, panel);
        };
        const warpOffer = () => {
          const button = warpButton();
          const price = button?.innerText.trim() || '';
          // The game prints the cost as "20 เหรียญ" (Thai) or "Warp · 20" / "Free" (English).
          return button && !button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
            /(?:\d|ฟรี|free)/i.test(price) && { button, price };
        };
        const readWarpOffer = async () => {
          const offer = warpOffer();
          if (offer || !afterRevive || !warpButton()) return offer;
          say('กำลังรอราคาและปุ่มวาร์ปไป ' + mapLabel(destination));
          try {
            return await waitFor(signal, warpOffer, 1800, 'ปุ่มวาร์ปยังใช้งานไม่ได้', 100, false, assistBeforeAuto);
          } catch (error) {
            if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
            return null;
          }
        };
        let offer = preferWarp && await readWarpOffer();
        if (preferWarp && afterRevive && !offer) {
          say(warpButton() ? 'ปุ่มวาร์ปยังใช้งานไม่ได้ · เดินต่อ' : 'ไม่พบปุ่มวาร์ปไป ' + mapLabel(destination) + ' · เดินต่อ');
        }
        for (let attempt = 0; offer && attempt < warpAttemptLimit; attempt++) {
          const departure = { zone: currentZone(), area: mapArea(map), map: farmSpotGame('read')?.map ?? null };
          say('กำลังวาร์ปไป ' + mapLabel(destination) + ' · ' + offer.price.replace(/\s+/g, ' '));
          const watching = afterRevive && farmSpotGame('warp-watch', { map: id }) === true;
          let outcome;
          try {
            pressWarp(signal, offer.button, 'กดวาร์ปไป ' + mapLabel(destination) + ' ไม่ได้');
            warpPlan.sent = true; // Warp that never moved the character may be tried again below.
            if (watching) farmSpotGame('warp-state'); // Restore the native send function immediately after the click.
            outcome = await confirmFarmWarp(signal, destination, departure, arrived, spot,
              assistBeforeAuto, afterRevive, watching);
          } finally {
            if (watching) farmSpotGame('warp-unwatch');
          }
          if (outcome === 'arrived') {
            if (mapMatches(mapArea(mapWindow()), destination)) rememberFarmArea(currentZone(), destination);
            await dismissFarmMap(signal);
            return;
          }
          // ตรวจว่าเกมย้ายแมพจริงไหม: ถ้ายังอยู่แมพเดิม (เช่นเซิร์ฟปิงเยอะ) ให้ลองวาร์ปใหม่
          const liveMap = farmSpotGame('read')?.map ?? null;
          const sameMap = !liveMap || !departure.map || liveMap === departure.map;
          if (sameMap && attempt + 1 < warpAttemptLimit) {
            say('ยังอยู่แมพเดิมหลังวาร์ป · ลองวาร์ปใหม่ ' + (attempt + 1) + '/' + (warpAttemptLimit - 1));
            await waitForPostReviveWarp(signal, warpPlan.revivedAt, assistBeforeAuto);
            map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
            if (arrived(departure)) {
              await dismissFarmMap(signal);
              return;
            }
            id = await selectMap(signal, map, destination, entry);
            offer = await readWarpOffer();
            if (!offer) say('ปุ่มวาร์ปยังใช้งานไม่ได้ · เดินต่อ');
            continue;
          }
          if (afterRevive) {
            say(outcome === 'unconfirmed' ? 'เกมยังไม่ยืนยันว่าถึงแมพหลังวาร์ป · เดินต่อ' : 'เกมไม่รับวาร์ป · เดินต่อ');
          } else if (attempt > 0) {
            say('วาร์ปไม่สำเร็จ ' + (attempt + 1) + ' รอบ · เดินไปแทน');
          }
          map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
          if (arrived(departure)) {
            await dismissFarmMap(signal);
            return;
          }
          id = await selectMap(signal, map, destination, entry);
          offer = null;
        }
        if (afterRevive && mapWindow() !== map) {
          map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
          id = await selectMap(signal, map, destination, entry);
        }
        if (atDestination(destination, { zone: null, area: null })) {
          if (mapMatches(mapArea(mapWindow()), destination)) rememberFarmArea(currentZone(), destination);
          await dismissFarmMap(signal);
          return;
        }
        // วาร์ปตรงปลายทางไม่ได้ (ยังไม่เคยไป): หาจุดวาร์ปใกล้สุดบนเส้นทางก่อนเดิน
        if (preferWarp && !spot) {
          if (!catalogLoaded && !scanning) {
            say('ยังไม่มีรายการแมพ · กำลังอ่านจากเกมเพื่อหาจุดวาร์ปใกล้สุด');
            await loadMaps(signal);
          }
          const liveEntry = maps.get(destination) || entry;
          const seenById = warpablePinIds(mapWindow() || map);
          const ancestors = nearestWarpAncestors(liveEntry)
            .sort((a, b) => (seenById.has(b.id) ? 1 : 0) - (seenById.has(a.id) ? 1 : 0));
          const nearby = nearbyWarpablePins(mapWindow() || map, id, seenById);
          // ป้าย "ทางไป" บอก chain จริง แต่ป้ายจะขึ้นหลังกดปุ่มนำทางเท่านั้น
          // (button[data-route="<ปลายทาง>"] ชื่อ "นำทางไปที่นี่") ต้องกดนำทางก่อนอ่านป้าย
          let routeChain = routeHintChain();
          if (!routeChain.length) {
            const panel = mapWindow() || map;
            const routeBtn = panel && (visible('button[data-route="' + CSS.escape(id) + '"]', panel) ||
              gameButton(ThaiPatterns.navigateHere, panel));
            if (routeBtn && !routeBtn.disabled) {
              press(signal, routeBtn, 'กดปุ่มนำทางไปที่นี่ไม่ได้');
              say('กดนำทางก่อนดูเส้นทาง · ไป ' + mapLabel(destination));
              try {
                await waitFor(signal, () => routeHintChain().length ? true : null, 4000, '', 250, false, assistBeforeAuto);
              } catch (routeError) {
                if (signal.aborted || !(routeError instanceof GameWaitTimeout)) throw routeError;
              }
              routeChain = routeHintChain();
              if (!routeChain.length) {
                say('กดนำทางแล้วแต่ป้ายทางไปยังไม่ขึ้น · ลองวิธีอื่นต่อ');
              }
            }
          }
          const routeEntries = routeHintEntries();
          // ลองทุกจุดในสาย "ทางไป" จากใกล้ปลายทางสุดไปไกลสุด:
          // จุดใกล้สุดวาร์ปไม่ได้ (ยังไม่เคยไป) ให้ลองจุดถัดไป ไม่ใช่เดินจากจุดปัจจุบันทันที
          const routeCandidates = routeEntries.slice().reverse()
            .filter((item, index, arr) => item.id && item.id !== id &&
              !mapMatches(item.entry.name, destination) &&
              arr.findIndex(other => other.id === item.id) === index);
          const routeNear = routeCandidates[0] || null;
          if (routeNear) {
            say('ป้ายทางไปบอกจุดใกล้สุด ' + mapLabel(routeNear.entry.name) + ' · chain: ' + routeChain.map(name => mapLabel(name)).join(' > '));
          }
          if (!ancestors.length && !nearby.length && !routeNear) {
            say('ไม่รู้จักเส้นทางพ่อของแมพนี้ · ไม่ลองจุดวาร์ปใกล้สุด และไม่มีหมุดข้างๆ ที่วาร์ปได้');
            map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
            id = await selectMap(signal, map, destination, liveEntry);
            targetMap = id;
          } else if (routeNear && !ancestors.length) {
            let warpedRoute = false;
            for (let ci = 0; ci < routeCandidates.length; ci++) {
              const routeCand = routeCandidates[ci];
              if (signal.aborted) throw new Error('หยุดแล้ว');
              if (ci === 0) {
                say('วาร์ปตรงไป ' + mapLabel(destination) + ' ไม่ได้ · ใช้จุดใกล้สุดตามป้ายทางไป ' + mapLabel(routeCand.entry.name));
              } else {
                say('จุดใกล้สุดตามป้ายทางไปวาร์ปไม่ได้ · ลองจุดถัดไปตามป้ายทางไป ' + mapLabel(routeCand.entry.name));
              }
              let nearId;
              let nearOffer = null;
              try {
                map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
                nearId = await selectMap(signal, map, routeCand.entry.name, routeCand.entry);
                nearOffer = await nearestWarpButton(signal, map, nearId, assistBeforeAuto);
              } catch (nearError) {
                if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
                nearOffer = null;
              }
              if (!nearOffer) {
                say('จุดตามป้ายทางไป ' + mapLabel(routeCand.entry.name) + ' วาร์ปไม่ได้ · ลองจุดถัดไปตามป้ายทางไป');
                continue;
              }
              say('กำลังวาร์ปไปจุดใกล้สุด ' + mapLabel(routeCand.entry.name) + ' · ' + nearOffer.price.replace(/\s+/g, ' ') + ' · ตามป้ายทางไป');
              await waitForWarpCooldown();
              const dep = { zone: currentZone(), area: mapArea(map), map: farmSpotGame('read')?.map ?? null };
              pressWarp(signal, nearOffer.button, 'กดวาร์ปไปจุดตามป้ายทางไปไม่ได้');
              warpPlan.sent = true;
              try {
                await waitFor(signal, arrivedNearWarp(nearId, routeCand.entry.name, dep), 12000, 'วาร์ปไปจุดตามป้ายทางไปไม่สำเร็จ', 250, false, assistBeforeAuto);
                say('ถึงจุดใกล้สุดตามป้ายทางไปแล้ว · เดินต่อไป ' + mapLabel(destination));
                warpedRoute = true;
                break;
              } catch (nearError) {
                if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
                say('วาร์ปไปจุดใกล้สุดตามป้ายทางไปไม่สำเร็จ · ลองจุดถัดไปตามป้ายทางไป');
              }
            }
            if (!warpedRoute) say('จุดใกล้สุดตามป้ายทางไปทุกจุดวาร์ปไม่ได้ · เดินจากจุดปัจจุบัน');
            map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
            id = await selectMap(signal, map, destination, entry);
            targetMap = id;
          } else if (!ancestors.length) {
            say('วาร์ปตรงไป ' + mapLabel(destination) + ' ไม่ได้ · หาจุดวาร์ปใกล้สุดข้างๆ ' + mapLabel(nearby[0].entry.name));
            let warpedNearby = false;
            for (const nearPin of nearby.slice(0, 3)) {
              if (signal.aborted) throw new Error('หยุดแล้ว');
              let nearId;
              let nearOffer = null;
              try {
                map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
                nearId = await selectMap(signal, map, nearPin.entry.name, nearPin.entry);
                nearOffer = await nearestWarpButton(signal, map, nearId, assistBeforeAuto);
              } catch (nearError) {
                if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
                nearOffer = null;
              }
              if (!nearOffer) {
                say('หมุดข้างๆ ' + mapLabel(nearPin.entry.name) + ' วาร์ปไม่ได้ · ลองหมุดถัดไป');
                continue;
              }
              say('กำลังวาร์ปไปหมุดข้างๆ ' + mapLabel(nearPin.entry.name) + ' · ' + nearOffer.price.replace(/\s+/g, ' ') + ' · ตัวหมายวาร์ปได้');
              await waitForWarpCooldown();
              const dep = { zone: currentZone(), area: mapArea(map), map: farmSpotGame('read')?.map ?? null };
              pressWarp(signal, nearOffer.button, 'กดวาร์ปไปหมุดข้างๆ ไม่ได้');
              warpPlan.sent = true;
              try {
                await waitFor(signal, arrivedNearWarp(nearId, nearPin.entry.name, dep), 12000, 'วาร์ปไปหมุดข้างๆ ไม่สำเร็จ', 250, false, assistBeforeAuto);
                say('ถึงหมุดข้างๆ แล้ว · เดินต่อไป ' + mapLabel(destination));
                warpedNearby = true;
              } catch (nearError) {
                if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
                say('วาร์ปไปหมุดข้างๆ ไม่สำเร็จ · เดินจากจุดปัจจุบัน');
              }
              break;
            }
            if (!warpedNearby) say('จุดใกล้สุดวาร์ปไม่ได้ · เดินจากจุดปัจจุบัน');
            map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
            id = await selectMap(signal, map, destination, entry);
            targetMap = id;
          } else {
          for (const near of ancestors) {
            if (signal.aborted) throw new Error('หยุดแล้ว');
            if (near.id === id) continue;
            if (near === ancestors[0]) {
              say('วาร์ปตรงไป ' + mapLabel(destination) + ' ไม่ได้ · หาจุดวาร์ปใกล้สุด');
            }
            let nearId;
            let nearOffer = null;
            try {
              map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
              nearId = await selectMap(signal, map, near.entry.name, near.entry);
              nearOffer = await nearestWarpButton(signal, map, nearId, assistBeforeAuto);
            } catch (nearError) {
              if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
              nearOffer = null;
            }
            if (!nearOffer) {
              if (near !== ancestors.at(-1)) {
                say('อีกจุดที่ใกล้กว่าวาร์ปไม่ได้ · ลองจุดถัดไป ' + mapLabel(near.entry.name));
              } else {
                say('จุดใกล้สุดวาร์ปไม่ได้ · เดินจากจุดปัจจุบัน');
              }
              continue;
            }
            say('กำลังวาร์ปไปจุดใกล้สุด ' + mapLabel(near.entry.name) + ' · ' + nearOffer.price.replace(/\s+/g, ' ') +
              (seenById.has(near.id) ? ' · ตัวหมายวาร์ปได้' : ''));
            await waitForWarpCooldown();
            const dep = { zone: currentZone(), area: mapArea(map), map: farmSpotGame('read')?.map ?? null };
            pressWarp(signal, nearOffer.button, 'กดวาร์ปไปจุดใกล้สุดไม่ได้');
            warpPlan.sent = true;
            try {
              await waitFor(signal, arrivedNearWarp(nearId, near.entry.name, dep), 12000, 'วาร์ปไปจุดใกล้สุดไม่สำเร็จ', 250, false, assistBeforeAuto);
              say('ถึงจุดวาร์ปใกล้สุดแล้ว · เดินต่อไป ' + mapLabel(destination));
            } catch (nearError) {
              if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
              say('วาร์ปไปจุดใกล้สุดไม่สำเร็จ · เดินจากจุดปัจจุบัน');
            }
            break;
          }
          // ไม่ว่าจะวาร์ปจุดใกล้สุดได้หรือเดินจากจุดปัจจุบัน ต้องกลับไปเลือกปลายทางก่อนสั่งเดิน
          map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
          id = await selectMap(signal, map, destination, entry);
          targetMap = id;
          }
        }
        say('กำลังเดินไป ' + mapLabel(destination));
        const departure = { zone: currentZone(), area: mapArea(map) };
        await beginMapWalk(signal, map, id, { snapshotOnFailure: true });
        walkingToDestination = true;
        await dismissFarmMap(signal);
        await waitForFarmArrival(signal, destination, departure, assistBeforeAuto, spot, id);
        walkingToDestination = false;
      }
    }
    await dismissFarmMap(signal);
  }

  async function waitForFarmArrival(signal, destination, departure, assistBeforeAuto, spot, targetMapId) {
    const liveMapId = () => farmSpotGame('read')?.map;
    // เชื่อ map id จริงจากเกมก่อนชื่อโซนภาษาไทย: id ตรง = ถึงแล้ว ไม่ต้องเดาชื่ออีก
    const expectedMap = spot?.map || targetMapId || maps.get(destination)?.path?.at(-1);
    const arrivedByMapId = () => {
      const live = liveMapId();
      if (typeof live !== 'string' || !live) return null; // อ่านไม่ได้ -> เข้า fallback ชื่อ
      if (expectedMap) return live === expectedMap;
      return null;
    };
    if (arrivedByMapId() === true) return;
    const nextAreaCheck = new Map();
    const closeTravelMap = watchFarmMap(signal);
    const deadline = performance.now() + 180000;
    const timeout = spot ? 'ยังยืนยันว่าเดินถึงแมพหรือชั้นของจุดฟาร์มไม่ได้' : 'ยังยืนยันว่าเดินถึง ' + mapLabel(destination) + ' ไม่ได้';
    if (spot) {
      await waitFor(signal, () => {
        if (farmSpotGame('read')?.map === spot.map) return true;
        closeTravelMap();
      }, 180000, timeout, 300, false, assistBeforeAuto);
      return;
    }
    while (performance.now() < deadline) {
      const result = await waitFor(signal, () => {
        const byId = arrivedByMapId();
        if (byId === true) return true;
        if (byId === false) { closeTravelMap(); return false; }
        if (atDestination(destination, departure)) return true;
        const zone = currentZone();
        if (zone && zone !== departure.zone && performance.now() >= (nextAreaCheck.get(zone) ?? 0) &&
            !forestCampZone.test(zone) && !maps.has(zone) && !maps.has(canonicalMapName(zone)) &&
            !farmSubzones.has(zone) && !farmSubzones.has(canonicalMapName(zone))) return zone;
        closeTravelMap();
      }, Math.max(1, deadline - performance.now()), timeout, 300, false, assistBeforeAuto);
      if (result === true) return;

      // live map id ตรงกับปลายทางแล้ว แม้ชื่อโซนยังไม่ตรง
      if (arrivedByMapId() === true) return;

      // The world-map header can lag the HUD when a new subzone first appears.
      nextAreaCheck.set(result, performance.now() + 5000);
      let arrived = false;
      try {
        await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
        const refreshUntil = performance.now() + 1500;
        const outcome = await waitFor(signal, () => {
          if (arrivedByMapId() === true) return 'arrived';
          if (currentZone() !== result || !mapWindow()) return 'changed';
          if (atDestination(destination, departure)) return 'arrived';
          return performance.now() >= refreshUntil && 'pending';
        }, 1750, timeout, 100, false, assistBeforeAuto);
        if (arrivedByMapId() === true) arrived = true;
        if (outcome === 'changed' && currentZone() === result && !mapWindow()) {
          nextAreaCheck.set(result, Infinity);
        }
        if (outcome === 'arrived') {
          if (mapMatches(mapArea(mapWindow()), destination)) rememberFarmArea(result, destination);
          arrived = true;
        }
      } catch (error) {
        if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
      } finally {
        if (!signal.aborted) await dismissFarmMap(signal);
      }
      if (arrivedByMapId() === true) return;
      if (arrived && currentZone() === result) return;
    }
    throw new GameWaitTimeout(timeout);
  }

  function useTravelPotion(signal, threshold = activeTravelHealAt()) {
    if (autoOn()) return false;
    const hp = healthRatio({ hudOnly: true });
    if (!(hp > 0 && hp <= threshold)) return false;
    const potion = visible('#sq button[data-a="pot1"]');
    if (!potion || potion.disabled || potion.getAttribute('aria-disabled') === 'true') return false;
    const count = visible('[data-f="n"]', potion)?.textContent.trim();
    if (!count || !/^\d+(?:,\d{3})*$/.test(count) || Number(count.replaceAll(',', '')) <= 0) return false;
    press(signal, potion, 'กดใช้ยาแดงระหว่างเดินทางไม่ได้');
    return true;
  }

  function closeFarmMap(signal) {
    if (signal.aborted) return false;
    const map = mapWindow();
    const close = map && (visible('button[data-sqb="close"][aria-label="Close"]', map) ||
      visible('button[data-sqb="close"]', map));
    if (!close || close.disabled || close.getAttribute('aria-disabled') === 'true') return false;
    // The game's window frame handles the cross on mousedown, before click.
    const handled = !close.dispatchEvent(new MouseEvent('mousedown', {
      bubbles: true, cancelable: true, button: 0, buttons: 1
    }));
    if (!handled && mapWindow() === map && close.isConnected) press(signal, close, 'ปิด World Map ไม่ได้');
    return true;
  }

  function watchFarmMap(signal, duration = Infinity) {
    const deadline = performance.now() + duration;
    let nextCloseAt = 0;
    return () => {
      const now = performance.now();
      if (now < deadline && now >= nextCloseAt && closeFarmMap(signal)) nextCloseAt = now + 500;
    };
  }

  async function dismissFarmMap(signal) {
    if (!closeFarmMap(signal)) return;
    await new Promise(resolve => setTimeout(resolve, 180));
    closeFarmMap(signal);
  }

  async function selectMap(signal, map, destination, entry, onPoll) {
    const region = regionTab(map, entry.region);
    if (region && !region.classList.contains('on')) {
      press(signal, region, 'เปิดภูมิภาคของแผนที่ไม่ได้');
    }
    const path = entry.path || [];
    const pin = await waitFor(signal, () => mapPins(map).find(pin =>
      path.length ? pin.dataset.map === path[0] : mapMatches(mapName(pin), destination)),
    3000, 'ไม่พบแผนที่ ' + destination, 250, false, onPoll);
    await openMapDetails(signal, map, pin, onPoll);
    for (const id of path.slice(1)) {
      const dungeon = await waitFor(signal, () =>
        dungeonButtons(map).find(button => button.dataset.map === id),
      2500, 'ไม่พบทางเข้าดันเจี้ยน ' + destination, 250, false, onPoll);
      await openMapDetails(signal, map, dungeon, onPoll);
    }
    return path.at(-1) || pin.dataset.map;
  }

  async function beginMapWalk(signal, map, id, { snapshotOnFailure = false } = {}) {
    // เกมต้องกดปุ่มนำทางก่อน เส้นทางจึงจะขึ้น:
    // <button class="ghost bt pr" data-route="<mapId>">นำทางไปที่นี่</button>
    // กดปุ่มนี้ก่อน แล้วค่อยรอปุ่มเดิน (data-go / Go there) ตามเดิม
    // snapshotOnFailure: เฉพาะเส้นทางฟาร์ม (travel) ถ่ายภาพตอนพลาดไว้ศึกษา
    // ทางขุดแร่ไม่ส่งค่านี้ จึงไม่ถ่ายตามที่สั่งไว้
    const failSnapshot = stage => {
      if (!snapshotOnFailure || signal.aborted) return;
      try { requestSnapshot('begin-walk-failed', stage + ' id=' + id); } catch {}
    };
    const routeButton = () => {
      const byRoute = visible('button[data-route="' + CSS.escape(id) + '"]', map);
      if (byRoute && !byRoute.disabled) return byRoute;
      return gameButton(ThaiPatterns.navigateHere, map);
    };
    let routed = false;
    try {
      const route = await waitFor(signal, routeButton, 3500, 'ไม่พบปุ่มนำทางไปที่นี่ · ใช้ทางเดิม', 150, false);
      press(signal, route, 'กดปุ่มนำทางไปที่นี่ไม่ได้');
      routed = true;
      say('กดนำทางแล้ว · รอปุ่มเดินไป ' + (route.dataset.route || id));
    } catch (error) {
      if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
      // ไม่มีปุ่มนำทางในเกมเวอร์ชันนี้ -> ใช้ทางเดิมด้านล่าง
    }
    void routed;
    let viewDrops;
    try {
      viewDrops = await waitFor(signal, () =>
        visible('button[data-go="drops"]', map),
      3000, 'แผนที่นี้ไม่มีรายการมอนสเตอร์สำหรับสั่งเดิน');
      press(signal, viewDrops, 'เปิดรายการมอนสเตอร์ไม่ได้');
    } catch (error) {
      failSnapshot('drops-not-found');
      throw error;
    }
    const walkButtonWaitMs = 12000;
    let walk;
    try {
      walk = await waitFor(signal, () => {
        const selected = visible('button[data-mdmap].on', map);
        if (selected?.dataset.mdmap !== id) return null;
        // Prefer the real "Go there" action. The old fallback picked the first
        // data-go button, which can be a tab/close button instead of walking.
        const goThere = gameButton(ThaiPatterns.goThere, map);
        if (goThere) return goThere;
        const nav = gameButton(ThaiPatterns.navigateHere, map);
        if (nav) return nav;
        return [...map.querySelectorAll('button[data-go]')].find(button =>
          button.dataset.go !== 'drops' && button.dataset.go !== 'monsters' &&
          !button.dataset.sqb && button.getClientRects().length) || null;
      }, walkButtonWaitMs, 'ไม่พบปุ่มเดินอัตโนมัติไปแผนที่ที่เลือก');
      press(signal, walk, 'เริ่มเดินทางไม่ได้');
    } catch (error) {
      failSnapshot('walk-not-found');
      throw error;
    }
    // Give the game a frame to register navigation before the map closes;
    // closing in the same tick can cancel the walk and leave the bot stuck.
    await new Promise(resolve => setTimeout(resolve, 450));
  }

  function dismissFarmReport(signal) {
    const panel = gameWindow('report');
    if (!panel) {
      nextReportCloseAt = 0;
      tryReportCross = false;
      return;
    }
    const now = performance.now();
    if (now < nextReportCloseAt) return;
    const ok = visible('button[data-a="ok"]', panel);
    const cross = visible('button[data-sqb="close"]', panel);
    const buttons = tryReportCross ? [cross, ok] : [ok, cross];
    const close = buttons.find(button => button && !button.disabled && button.getAttribute('aria-disabled') !== 'true');
    if (!close) return;
    nextReportCloseAt = now + 450;
    tryReportCross = close !== cross;
    press(signal, close, 'ปิดสรุปรอบฟาร์มไม่ได้');
  }

  // หน้าข่าวสารเกม [data-sq="news"] ขึ้นเองครั้งแรกที่กลับถึงค่ายกลางป่า (เข้าเกมครั้งแรกล็อกค้าง)
  // ปุ่มปิดจริง: <button class="ghost wb" data-sqb="close" aria-label="ปิด"> เหมือนหน้าขายหลายชิ้น
  // ปิดก่อนเริ่มเดิน/เปิดร้าน ไม่งั้นหน้าข่าวค้างบัง ต้องกดปิดเองทุกครั้งที่เข้าเกมจากแมพฟาร์ม
  async function dismissNewsWindow(signal) {
    const deadline = performance.now() + 4000;
    let closedSince;
    while (!signal.aborted && performance.now() < deadline) {
      checkAlive();
      const now = performance.now();
      const panel = gameWindow('news');
      if (!panel) {
        if (closedSince == null) closedSince = now;
        if (now - closedSince >= 750) return;
      } else {
        closedSince = undefined;
        const close = visible('button[data-sqb="close"][aria-label="ปิด"]', panel) ||
          visible('button[data-sqb="close"]', panel);
        if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
          try { pressWindowClose(signal, close, 'กดปิดหน้าข่าวสารไม่ได้'); } catch { return; }
        }
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    if (gameWindow('news')) {
      say('ปิดหน้าข่าวสารไม่สำเร็จ · ไปขั้นต่อไป');
      requestSnapshot('news-close-failed');
    }
  }

  function closeShopWindows(signal) {
    for (const key of shopWindowKeys) {
      const panel = gameWindow(key);
      if (!panel) continue;
      const close = visible('button[data-sqb="close"][aria-label="Close"]', panel) ||
        visible('button[data-sqb="close"]', panel);
      if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
        pressWindowClose(signal, close, 'กดปิดหน้าต่างร้านค้าไม่ได้');
      }
    }
  }

  // ปิดหน้าจอขายอุปกรณ์หลายชิ้นที่เหลือค้างหลังขายเสร็จ: bulk, bag, equip
  // วิธีหลัก: กดปุ่มกากบาท [data-sqb="close"] ของหน้าขายหลายชิ้น (bulk) เองก่อน
  // ปุ่มจริง: <button class="ghost wb" data-sqb="close" aria-label="ปิด"> (ปุ่มปิดของหน้า ขายหลายชิ้น)
  // ค้นในหน้า bulk ก่อน แล้วค่อย bag/equip; ตก I ได้ครั้งเดียวเฉพาะตอน bag ยังเปิดอยู่
  // I เป็น toggle: ห้ามกดซ้ำเมื่อ bag ปิดแล้ว จะเปิดกระเป๋าใหม่ทันที
  // ปิดไม่ได้ก็ปล่อยผ่าน ไม่หยุดรอบ: ขั้นต่อไปในร้านอาจยังใช้หน้าต่างร้านต่อ
  async function dismissEquipSaleWindows(signal) {
    const deadline = performance.now() + 9000;
    let closedSince;
    let triedBagToggle = false;
    let crossFailedLastRound = false;
    // ปุ่มปิดของหน้า ขายหลายชิ้น ตามปุ่มจริงที่ให้มา: aria-label="ปิด" ไม่ใช่ "Close"
    const bulkCloseButton = () => {
      const bulk = gameWindow('bulk');
      if (!bulk) return null;
      return visible('button[data-sqb="close"][aria-label="ปิด"]', bulk) ||
        visible('button[data-sqb="close"]', bulk);
    };
    while (!signal.aborted && performance.now() < deadline) {
      checkAlive();
      const now = performance.now();
      if (!equipSaleWindowKeys.some(gameWindow)) {
        crossFailedLastRound = false;
        if (closedSince == null) closedSince = now;
        if (now - closedSince >= 750) return;
      } else {
        closedSince = undefined;
        // วิธีหลักรอบแรก: กดปุ่มกากบาทของหน้า bulk เองเลย (ปุ่มที่ให้มา aria-label="ปิด")
        // กดสำเร็จจบรอบทันที ไม่กด I ซ้ำในรอบเดียวกัน
        const bulkClose = bulkCloseButton();
        if (bulkClose && !bulkClose.disabled && bulkClose.getAttribute('aria-disabled') !== 'true') {
          try {
            pressWindowClose(signal, bulkClose, 'กดปิดหน้าขายหลายชิ้นไม่ได้');
            await new Promise(resolve => setTimeout(resolve, 300));
            continue;
          } catch { crossFailedLastRound = true; /* กดปุ่มปิด bulk ไม่สำเร็จ: ลอง I ต่อ */ }
        }
        // ตอน bag ยังเปิดอยู่เท่านั้น (I เป็น toggle: bag ปิดแล้วห้ามกดซ้ำ จะเปิดใหม่)
        // กด I ไม่สำเร็จค่อยตกไปกดกากบาท bag/equip ต่อในรอบเดียวกัน
        if (!triedBagToggle && gameWindow('bag')) {
          const bagButton = visible('#sq [data-a="I"]');
          const bagOk = bagButton && !bagButton.disabled && bagButton.getAttribute('aria-disabled') !== 'true';
          // รอบแรก bag เปิดอยู่: กด I เลย รอบถัดไปหลังกด I: bag ควรปิด ถ้ายังเปิดแปลว่า I ไม่ปิดให้
          if (bagOk && (!crossFailedLastRound || !triedBagToggle)) {
            try {
              press(signal, bagButton, 'กดปิดกระเป๋าไม่ได้');
              triedBagToggle = true;
              await new Promise(resolve => setTimeout(resolve, 300));
              continue;
            } catch { triedBagToggle = true; /* กด I ไม่สำเร็จ: กดกากบาทต่อ */ }
          }
        }
        let crossTriedThisRound = false;
        let crossFailedThisRound = false;
        for (const key of equipSaleWindowKeys) {
          const panel = gameWindow(key);
          if (!panel) continue;
          crossTriedThisRound = true;
          const close = visible('button[data-sqb="close"][aria-label="ปิด"]', panel) ||
            visible('button[data-sqb="close"][aria-label="Close"]', panel) ||
            visible('button[data-sqb="close"]', panel);
          if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
            try { pressWindowClose(signal, close, 'กดปิดหน้าต่างขายอุปกรณ์ไม่ได้'); } catch { crossFailedThisRound = true; }
          } else {
            crossFailedThisRound = true;
          }
        }
        crossFailedLastRound = crossTriedThisRound && crossFailedThisRound;
        // ถ้าเพิ่งกด I ไปแล้ว bag ยังไม่ปิดในรอบนี้ ห้ามกด I ซ้ำ (toggle จะเปิดใหม่หลังปิดช้า)
        if (triedBagToggle && gameWindow('bag') && !crossFailedLastRound) crossFailedLastRound = true;
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    if (equipSaleWindowKeys.some(gameWindow)) {
      say('ปิดหน้าจอขายอุปกรณ์ไม่ครบ · ไปขั้นต่อไป');
      requestSnapshot('close-failed');
    }
  }
  async function dismissSaleWindows(signal) {
    const deadline = performance.now() + 6000;
    let closedSince;
    let triedShopCross = false;
    let triedShopKey = false;
    while (!signal.aborted && performance.now() < deadline) {
      checkAlive();
      const now = performance.now();
      if (shopWindowKeys.some(gameWindow)) {
        closedSince = undefined;
        const shop = shopWindow();
        const canvas = shop && triedShopCross && !triedShopKey && modeSelect.value === 'farm' && visible('canvas#view');
        if (canvas) {
          triedShopKey = true;
          await nightCampMining.holdKeys(canvas, ['b'], 55, signal).catch(() => {});
        } else {
          closeShopWindows(signal);
          if (shop) triedShopCross = true;
        }
      } else {
        if (closedSince == null) closedSince = now;
        if (now - closedSince >= 750) return;
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
  }

  const walkToCocoButton = shop => gameButton(ThaiPatterns.walkToCoco,
    shop, { includeDisabled: true });

  async function openUncleCocoShop(signal, selectSell = false, onTravelPoll) {
    if (gameWindow('news')) await dismissNewsWindow(signal);
    const shop = await openWindow(signal, 'B', shopWindow, onTravelPoll);
    if (selectSell) {
      const tab = visible('button[data-tab="sell"]', shop);
      if (tab && !tab.classList.contains('on')) press(signal, tab, 'เปิดแท็บขายไม่ได้');
    }
    try {
      const walk = walkToCocoButton(shop);
      if (walk) {
        press(signal, walk, 'เดินไปหาลุงโกโก้ไม่ได้');
        walkingToDestination = true;
      }
      await waitFor(signal, () => {
        const current = shopWindow();
        return current && !walkToCocoButton(current);
      }, 150000, 'ยังเดินไปไม่ถึงร้านลุงโกโก้', 400, false, onTravelPoll);
    } finally {
      // เคลียร์ธงเดินทุกทาง: เดิมเคลียร์เฉพาะตอนสำเร็จ หมดเวลาจะค้าง true ข้ามรอบ
      walkingToDestination = false;
    }
  }

  async function returnToShop(signal) {
    try {
      checkAlive();
      dismissFarmReport(signal);
      if (!atForestCampNow()) {
        say('กำลังวาร์ปกลับค่าย 20 เหรียญ');
        await warpToForestCamp(signal);
      }
    } catch (error) {
      if (signal.aborted || !(error instanceof CharacterDown)) throw error;
      await respawn(signal, 'ฟื้นแล้ว · กำลังไปหาลุงโกโก้');
    }
    if (autoOn()) press(signal, hudAuto(), 'ปิด AUTO ในค่ายไม่ได้');
    const shopState = campState();
    let directWalk = false;
    if (shopState && shopState.shop && shopState.shop.api && !shopState.shop.canStock) {
      const walked = campBridge({ action: 'walk-shop' });
      if (walked && walked.ok && walked.walking) {
        directWalk = true;
        say('กำลังเดินไปร้านลุงโกโก้');
        const runStep = farmStepRunner(signal);
        await runStep(() => waitFor(signal, () => {
          const current = campState();
          return current && current.shop && current.shop.canStock;
        }, 60000, 'ยังเดินไปถึงร้านลุงโกโก้ไม่ได้', 300));
      }
    }
    if (!directWalk) say('กำลังเดินไปร้านลุงโกโก้');
    await openUncleCocoShop(signal);
    return 'ถึงร้านลุงโกโก้แล้ว';
  }

  // คลังของ: ปุ่ม "ฝากทั้งหมด" ต้องกดยืนยันอีกกรอบภายใน 1-2 วินาที
  // หน้าต่างคลังมีแท็บ อุปกรณ์ / วัสดุ / ยา — ฝากวัสดุต้องอยู่แท็บวัสดุ
  const depositLabel = /^ฝาก(?:วัสดุ|อุปกรณ์)?ทั้งหมด$|^Deposit all$/i;
  const depositConfirmLabel = /^กดอีกครั้ง|^กดซ้ำ|^Press again/i;
  const depositTabLabel = /^(?:วัสดุ|คลังวัสดุ|Materials)$/i;
  const depositEquipTabLabel = /^(?:อุปกรณ์|คลังอุปกรณ์|Equipment)$/i;
  // ค้นทั้งร้านและหน้าต่างคลัง เพราะหน้าต่างคลังเปิดพร้อมร้าน
  const storageRoot = () => visible('#sq [data-sq="store"]') || shopWindow() || visible('#sq');
  const storageButtons = () => {
    const root = storageRoot();
    if (!root) return [];
    return [...root.querySelectorAll('button, [data-tab]')].filter(button =>
      button.getClientRects().length && getComputedStyle(button).visibility === 'visible');
  };
  const depositPrimary = () => storageButtons().find(button =>
    !button.disabled && depositLabel.test(button.innerText.trim()) &&
    !depositConfirmLabel.test(button.innerText)) || null;
  const storeTabForStorage = kind => {
    const store = visible('#sq [data-sq="store"]');
    if (!store) return null;
    const label = kind === 'อุปกรณ์' ? depositEquipTabLabel : depositTabLabel;
    return [...store.querySelectorAll('button, [data-tab]')].find(button =>
      button.getClientRects().length && getComputedStyle(button).visibility === 'visible' &&
      label.test(button.innerText.trim())) || null;
  };
  const activeStoreTab = kind => {
    const tab = storeTabForStorage(kind);
    return tab && tab.classList.contains('on') ? tab : null;
  };
  // ปุ่มฝากทั้งหมดปิดอยู่ = แท็บนี้ไม่มีของให้ฝาก เกมปิดปุ่มไว้เอง (log 12:48)
  // เช็กเฉพาะในแท็บที่กำลังฝากขึ้น on จริงเท่านั้น ปุ่มปิดอีกแท็บห้ามตัดสินว่าแท็บนี้ว่าง
  const depositEmptyOnTab = kind => {
    if (!activeStoreTab(kind)) return null;
    const store = visible('#sq [data-sq="store"]');
    return [...store.querySelectorAll('button')].find(button =>
      button.getClientRects().length && getComputedStyle(button).visibility === 'visible' &&
      button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
      depositLabel.test(button.innerText.trim()) &&
      !depositConfirmLabel.test(button.innerText)) || null;
  };
  const depositConfirm = () => storageButtons().find(button =>
    !button.disabled && depositConfirmLabel.test(button.innerText.trim())) || null;
  const depositTab = () => storageButtons().find(button =>
    depositTabLabel.test(button.innerText.trim())) || null;
  const depositEquipTab = () => storageButtons().find(button =>
    depositEquipTabLabel.test(button.innerText.trim())) || null;
  // แท็บว่างจริงไหม: เช็กเฉพาะแท็บที่กำลังฝาก ห้ามตัดสินจากปุ่มของอีกแท็บ
  // ฝากอุปกรณ์แต่ติดอยู่แท็บวัสดุ ปุ่มฝากวัสดุยังกดได้ -> เดิมตีว่าว่างแล้วข้ามเงียบ ไม่เคยฝากอุปกรณ์
  // ข้อความว่างเฉพาะของแท็บนั้นเท่านั้น (ไม่มีอุปกรณ์ / ไม่มีวัสดุ) จึงข้ามเงียบได้
  const storageEmptyOnTab = kind => {
    const root = visible('#sq [data-sq="store"]') || shopWindow();
    if (!root) return false;
    const text = (root.innerText || root.textContent || '');
    if (kind === 'อุปกรณ์' && /ไม่มีอุปกรณ์|no equipment/i.test(text)) return true;
    if (kind === 'วัสดุ' && /ไม่มีวัสดุ|no materials/i.test(text)) return true;
    return false;
  };

  async function openStorageWindow(signal, onPoll, kind = 'วัสดุ') {
    // log 20:32: หน้าขายอุปกรณ์ bulk/bag/equip ค้างทับอยู่ ปุ่มฝากในคลังโดนบังจนหาไม่เจอ
    // ปิดหน้าค้างก่อนเสมอ แล้วค่อยหาคลัง/ปุ่มฝากต่อ
    if (equipSaleWindowKeys.some(gameWindow)) await dismissEquipSaleWindows(signal);
    // หลังขายอุปกรณ์ bulk/bag/equip ปิดแล้ว แต่ร้าน/คลังอาจถูกปิดตามไปด้วย
    // (log 12:32: store เปิดอยู่ตอน dump ขายอุปกรณ์ แต่ขั้นฝากวัสดุต่อมาหาปุ่มฝากไม่เจอ)
    // ฝากวัสดุ = store ต้องอยู่แท็บวัสดุ ฝากอุปกรณ์ = store ต้องอยู่แท็บอุปกรณ์
    // ต้องรอจนแท็บเป้าหมายขึ้น on จริงเท่านั้นจึงคืน true เหมือน depositOnTab
    // ห้ามคืน true จากปุ่มฝากใด ๆ บนจอ ไม่งั้นขั้นถัดไปเช็กแท็บผิด/หาปุ่มไม่เจอแล้วหยุดรอบ
    const store = visible('#sq [data-sq="store"]');
    if (activeStoreTab(kind)) return true;
    // ร้านเปิดแต่คลังยังไม่เปิด: เปิดร้านก่อนผ่าน openUncleCocoShop (openWindow B + เดินถึงร้าน)
    const shop = shopWindow();
    if (shop && !store) {
      await openUncleCocoShop(signal, true, onPoll);
      if (activeStoreTab(kind)) return true;
    }
    // คลังเปิดอยู่แต่ผิดแท็บ หรือยังไม่ active: กดแท็บเป้าหมายแล้วรอ on จริง
    const targetTab = storeTabForStorage(kind);
    if (targetTab) {
      press(signal, targetTab, 'เปิดแท็บ' + kind + 'ในคลังไม่ได้');
      try {
        await waitFor(signal, () => activeStoreTab(kind), 4000,
          'เปิดแท็บ' + kind + 'ในคลังไม่ได้ · แท็บยังไม่ active', 100, false, onPoll);
        return true;
      } catch (error) {
        if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
        return false;
      }
    }
    // หน้าต่างคลังเปิดมาพร้อมร้านลุงโกโก้ ไม่ต้องกดเพิ่ม
    // ปุ่มฝากของอีกแท็บกดได้อยู่ก็ไม่รับเป็นสำเร็จ ต้องแท็บเป้าหมาย active เท่านั้น
    // (log 12:32: คลังอยู่แท็บอุปกรณ์ ปุ่มฝากวัสดุเห็นได้จากแท็บนั้นแต่ห้ามฝากผิดแท็บ)
    if (depositPrimary() && activeStoreTab(kind)) return true;
    // เปิดแท็บฝากของในหน้าต่างร้าน ถ้าเกมแยกแท็บไว้
    const tab = [...document.querySelectorAll('#sq [data-tab]')].find(element =>
      element.getClientRects().length && (element.dataset.tab === 'store' ||
        /ฝาก|คลัง|Storage|Stash/i.test(element.innerText || '')));
    if (tab && !tab.classList.contains('on')) press(signal, tab, 'เปิดแท็บฝากของไม่ได้');
    if (depositPrimary() && activeStoreTab(kind)) return true;
    // หาปุ่มเปิดคลังในเกม (ปุ่มข้อความ ไม่อิงคำสั้น ๆ ที่ชนกับ HUD)
    const open = gameButton(/^(?:ฝากวัสดุทั้งหมด|เปิดคลัง|คลังของ|Storage|Stash|Warehouse)/i,
      visible('#sq') || document);
    if (open) press(signal, open, 'เปิดหน้าต่างคลังไม่ได้');
    if (depositEmptyOnTab(kind)) return true;
    try {
      await waitFor(signal, depositPrimary, 3500, 'ไม่พบปุ่มฝากวัสดุทั้งหมด', 150, false, onPoll);
      return true;
    } catch (error) {
      if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
      return false;
    }
  }

  // เกมทยอยย้ายของเข้าคลังทีละชิ้น น้ำหนักจะลดเป็นขั้น ๆ หลังกดยืนยัน
  // อ่านน้ำหนักซ้ำจนนิ่ง (เท่าเดิมติดต่อกัน 1.5 วินาทีและต่ำกว่าเดิม) ก่อนถือว่าฝากครบ
  // ถ้าเช็กแค่น้ำหนักลดครั้งแรกแล้วปิดหน้าต่าง ของที่เหลืออาจยังค้างในกระเป๋า
  function depositSettleRead(before) {
    let lastLoad = before;
    let stableSince;
    return () => {
      const load = weight();
      if (load === null) return false;
      if (load !== lastLoad) {
        lastLoad = load;
        stableSince = undefined;
        return false;
      }
      if (before !== null && load >= before) return false;
      if (stableSince == null) stableSince = performance.now();
      return performance.now() - stableSince >= 1500 ? load : false;
    };
  }

  async function depositOnTab(signal, runStep, onPoll, { findTab, kind, errorPrefix }) {
    if (!await runStep(() => openStorageWindow(signal, onPoll, kind))) {
      throw new Error('ไม่พบหน้าต่างคลัง · กรุณาเปิดคลังของเกมก่อน');
    }
    // หาแท็บหลังหน้าต่างเปิดแล้วเท่านั้น กันหาแท็บจากหน้าต่างที่ยังปิดอยู่ไม่ได้
    // ต้องรอจนแท็บเป้าหมายขึ้น on จริงเท่านั้นจึงฝากต่อ: หาแท็บไม่เจอหรือสลับแท็บไม่ทัน
    // ห้ามฝากบนแท็บเดิม (อาจเป็นอีกชนิดแล้วกดฝากผิดคลัง) ให้โยน error แทน
    const targetTab = findTab();
    if (!targetTab?.classList.contains('on')) {
      press(signal, targetTab, errorPrefix + 'ไม่ได้');
      await runStep(() => waitFor(signal, () => findTab()?.classList.contains('on') && findTab(), 4000,
        errorPrefix + 'ไม่ได้ · แท็บยังไม่ active', 100, false, onPoll));
    }
    // อ่านน้ำหนักก่อนเช็กแท็บว่าง: น้ำหนักเปลี่ยนระหว่างรอแท็บได้ ห้ามใช้ค่าก่อนหน้าเทียบหลังฝาก
    const before = weight();
    // ไม่มีของในแท็บนี้ให้ฝาก: เกมนิ่ง ไม่มีอะไรจะฝาก ข้ามเงียบ ๆ ไม่กดปุ่มฝาก
    // กันทริปทุกครั้งที่กลับค่ายไม่หยุดรอบแค่เพราะไม่มีอุปกรณ์ให้ฝาก
    // ปุ่มฝากปิดอยู่ก็แปลว่าไม่มีของเหมือนกัน (log 12:48: ปุ่ม disabled ไม่มีอะไรให้ฝาก)
    if (storageEmptyOnTab(kind) || depositEmptyOnTab(kind)) return 'empty';
    say('กำลังฝาก' + kind + 'ทั้งหมดเข้าคลัง');
    for (let attempt = 0; attempt < 3; attempt++) {
      if (depositEmptyOnTab(kind)) return 'empty';
      const primary = await runStep(() => waitFor(signal, depositPrimary, 4000,
        'ไม่พบปุ่มฝากทั้งหมดในคลัง', 120, false, onPoll));
      press(signal, primary, 'กดฝาก' + kind + 'ทั้งหมดไม่ได้');
      // เกมรอการยืนยันแค่ 1-2 วินาที ต้องกดให้ทัน ไม่งั้นปุ่มกลับเป็นปุ่มแรก
      let confirm;
      try {
        confirm = await waitFor(signal, depositConfirm, 1400, 'เกมไม่แสดงปุ่มยืนยันการฝาก', 50, false, onPoll);
      } catch (error) {
        if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
        say('ไม่ทันกดยืนยันการฝาก · ลองใหม่ ' + (attempt + 1) + '/3');
        continue;
      }
      press(signal, confirm, 'กดยืนยันการฝาก' + kind + 'ไม่ได้');
      // กดยืนยันแล้วน้ำหนักต้องลดภายใน 3 วินาที: ไม่ลด = เกมไม่รับรอบนี้ ให้ข้ามไปขั้นถัดไปทันที
      // ห้ามรอ 90 วินาทีแล้วลองซ้ำจนรอบหยุดค้าง · น้ำหนักลดแล้วค่อยรอยืนยันนิ่งสั้น ๆ ว่าไม่มีของค้าง
      const dropped = await waitFor(signal, () => {
        const load = weight();
        return before !== null && load !== null && load < before;
      }, 3000, 'น้ำหนักหลังฝากยังไม่ลด', 100, false, onPoll)
        .catch(error => {
          if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
          return false;
        });
      if (!dropped) {
        say('ฝาก' + kind + 'แล้วน้ำหนักไม่ลดภายใน 3 วินาที · ข้ามไปขั้นต่อไป');
        return 'skipped';
      }
      try {
        await verifyGameAction(signal, runStep, depositSettleRead(before),
          8000, 'น้ำหนักหลังฝากยังไม่นิ่ง', 250, { onPoll, protectFromDeath: false });
        say('ฝาก' + kind + 'เข้าคลังครบ ยืนยันน้ำหนักนิ่งแล้ว');
        return;
      } catch (error) {
        if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
        // ลดแล้วแต่ยังไม่นิ่งใน 8 วินาที: ถือว่าฝากสำเร็จไปแล้ว อย่ากดซ้ำให้เสียเวลา
        say('ฝาก' + kind + 'เข้าคลังแล้ว · น้ำหนักยังไม่นิ่งสนิท ไปขั้นต่อไป');
        return;
      }
    }
  }

  async function depositMaterials(signal, runStep = runOnce, onPoll) {
    return depositOnTab(signal, runStep, onPoll, {
      findTab: depositTab, kind: 'วัสดุ', errorPrefix: 'เปิดแท็บวัสดุในคลัง'
    });
  }

  // ฝากเฉพาะอุปกรณ์ในกระเป๋าที่ยังไม่ได้สวมใส่: ปุ่ม "ฝากทั้งหมด" ของเกมจัดการเอง
  // เกมแยกชิ้นที่สวมอยู่ออกจากของในกระเป๋า จึงไม่แตะชิ้นที่สวมใส่
  async function depositEquipment(signal, runStep = runOnce, onPoll) {
    return depositOnTab(signal, runStep, onPoll, {
      findTab: depositEquipTab, kind: 'อุปกรณ์', errorPrefix: 'เปิดแท็บอุปกรณ์ในคลัง'
    });
  }

  // ขายอุปกรณ์: ยืนใกล้ร้านลุงโกโก้ กด I เปิดกระเป๋า -> เลือกหลายชิ้น -> เลือกเกรด -> กดขาย -> กดอีกครั้งยืนยัน
  // เปิดใช้เฉพาะเกรดที่ติ๊กไว้ (ค่าเริ่มต้นเกรด 1) และเปิดปุ่มเก็บชิ้นดีสุดเสมอ ไม่แตะปุ่มรวมชิ้นตีบวก
  const equipSellPanel = () => {
    const root = visible('#sq [data-sq="shopbag"]') || document;
    return root.querySelector('button') && root !== document ? root : null;
  };
  // dump จริง 12:59: กระเป๋า shopbag เปิดอยู่ มีปุ่มแค่ 5 ปุ่ม ไม่มีปุ่มข้อความเลือกหลายชิ้นเลย
  // ปุ่มนี้อาจไม่ใช่ <button> (div/[role=button]/[data-*] กดได้) หรือข้อความไม่อยู่ใน innerText
  // จึงค้น element กดได้ทุกแบบ และเทียบข้อความจาก innerText/textContent/title/aria-label
  const equipBagOpen = () => Boolean(visible('#sq [data-sq="shopbag"]'));
  // ปุ่มกระเป๋าตัวจริงใน dump: [data-a="I"] ข้อความกระเป๋า ใช้ปุ่มนี้เปิดกระเป๋าแทนปุ่ม I บน canvas
  const equipBagButton = () => visible('#sq [data-a="I"]');
  // เห็นหน้าต่างแบบที่ผู้ใช้เห็นบนจอ: มีขนาดจริง ไม่ใช่แค่ element ว่าง/ซ่อนอยู่
  const equipWindowVisibleOnScreen = key => {
    const el = visible(`#sq [data-sq="${key}"]`);
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width >= 50 && rect.height >= 50 && style.display !== 'none' &&
      style.visibility === 'visible' && Number(style.opacity || 1) !== 0;
  };
  // เห็นกระเป๋าจริงบนจอ: bag (กระเป๋าเรา) หรือ shopbag (กระเป๋าในร้าน) มีขนาดจริงและมีข้อความกระเป๋า/อุปกรณ์
  const equipBagVisibleOnScreen = () => {
    const bag = visible('#sq [data-sq="bag"]') || visible('#sq [data-sq="shopbag"]');
    if (!bag || !equipWindowVisibleOnScreen(bag.dataset.sq)) return false;
    const text = (bag.innerText || bag.textContent || '');
    return /กระเป๋า/.test(text) && /อุปกรณ์/.test(text);
  };
  // เห็นหน้าสวมใส่ equip จริงบนจอ (ชื่อหน้าต่างจริงจาก dump 13:31)
  const equipWearVisibleOnScreen = () => equipWindowVisibleOnScreen('equip');
  // กด I แล้วต้องเห็นหน้าสวมใส่ equip คู่กับกระเป๋า bag/shopbag ก่อน จึงหาปุ่มเลือกหลายชิ้น
  const equipBagPairVisible = () => equipBagVisibleOnScreen() && equipWearVisibleOnScreen();
  const equipElText = el => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  const equipElLabel = el => equipElText(el) || el?.getAttribute?.('title') || el?.getAttribute?.('aria-label') || '';
  // รูปจริง 5 รูป: ปุ่มเลือกหลายชิ้นอยู่แถวล่างกระเป๋า จอขายชื่อขายหลายชิ้น อุปกรณ์
  // เกรดและเก็บชิ้นดีสุดเป็นช่องติ๊ก <input> ไม่ใช่ปุ่ม ปุ่มเหลืองคือขาย N ชิ้น/กดอีกครั้ง: N เหรียญ
  // dump จริง 13:31: กระเป๋าจริงชื่อ bag, หน้าสวมใส่ชื่อ equip, shopbag เป็นกระเป๋าเฉพาะร้านเท่านั้น
  // รูปจริง: ปุ่มเลือกหลายชิ้นอยู่ล่างหน้าต่าง bag/equip จึงค้นใน bag + equip + shopbag + shop
  // HTML จริง: หน้าต่างขายชื่อ bulk, ปุ่มเลือกหลายชิ้นอยู่ใน bag, ปุ่มขาย/เกรด/เก็บดีสุดอยู่ใน bulk
  const equipSellRoots = () => {
    const roots = [visible('#sq [data-sq="bulk"]'), visible('#sq [data-sq="bag"]'), visible('#sq [data-sq="equip"]'),
      visible('#sq [data-sq="shopbag"]'), visible('#sq [data-sq="shop"]')].filter(Boolean);
    return roots.length ? roots : [visible('#sq') || document];
  };
  const equipSellButtons = () => {
    const seen = new Set();
    return equipSellRoots().flatMap(root => [...root.querySelectorAll('button, [role="button"], a, [data-a], [data-sqb], [data-tab]')]
      .filter(el => {
        if (seen.has(el) || !el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') return false;
        seen.add(el);
        return true;
      }));
  };
  const equipButtonByText = (pattern, { includeDisabled = false } = {}) =>
    equipSellButtons().find(b => (includeDisabled || !b.disabled) &&
      b.getAttribute('aria-disabled') !== 'true' && pattern.test(equipElLabel(b))) || null;
  // HTML จริง: <button class="ghost bt" data-f="bulk">เลือกหลายชิ้น</button>
  const equipMultiSelectButton = () =>
    equipSellRoots().map(root => root.querySelector('[data-f="bulk"]'))
      .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') ||
    equipButtonByText(/^(?:เลือกหลายชิ้น|หลายชิ้น|Multi-?select|Select multiple)$/i);
  // HTML จริง: <button class="ghost tag" data-a="gb:bulk:keep">เก็บชิ้นดีสุดของแต่ละอย่าง</button>
  // ไม่แตะปุ่มรวมชิ้นตีบวกตามที่ผู้ใช้สั่ง
  const equipBestButton = () =>
    equipSellRoots().map(root => root.querySelector('[data-a="gb:bulk:keep"]'))
      .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') ||
    equipButtonByText(/เก็บชิ้นดีสุด|ดีสุดของแต่ละ|Best.*each|Keep best/i);
  // HTML จริงทั้ง 3 สถานะใช้ปุ่มเดียวกัน data-a="gb:bulk:sell"
  // ขาย N ชิ้น / กดอีกครั้ง: N เหรียญ / ไม่มีชิ้นที่ตรงเงื่อนไข (disabled + aria-label)
  const equipSellActionButton = () =>
    equipSellRoots().map(root => root.querySelector('[data-a="gb:bulk:sell"]'))
      .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') || null;
  const equipNoMatchButton = () => {
    const action = equipSellActionButton();
    if (action && (action.disabled || /ไม่มีชิ้นที่ตรงเงื่อนไข/.test(equipElLabel(action)))) return action;
    return equipButtonByText(/ไม่มีชิ้นที่ตรงเงื่อนไข|No items match/i, { includeDisabled: true });
  };
  const equipSellButton = () => {
    const action = equipSellActionButton();
    if (action && !action.disabled && /^ขาย\s*\d/.test(equipElLabel(action)))
      return action;
    return equipButtonByText(/^ขาย\s*\d[\d,]*\s*ชิ้น$/i) ||
      equipButtonByText(/^ขาย\s*[\d,]+(?:\s*เหรียญ)?$/i);
  };
  const equipSellConfirm = () => {
    const action = equipSellActionButton();
    if (action && !action.disabled && /^กดอีกครั้ง\s*:/i.test(equipElLabel(action)))
      return action;
    return equipButtonByText(/^กดอีกครั้ง\s*:/i);
  };
  // จอขายหลายชิ้นชื่อ bulk จริง หาโดยชื่อนี้ก่อน แล้วค่อยหัวข้อขายหลายชิ้น
  const equipSellPanelEl = () =>
    visible('#sq [data-sq="bulk"]') || (() => {
      const sq = visible('#sq') || document;
      return [...sq.querySelectorAll('[data-sq], div, section')].find(el =>
        el.getClientRects().length && getComputedStyle(el).visibility === 'visible' &&
        /ขายหลายชิ้น/.test(equipElText(el).slice(0, 120))) || null;
    })();
  const equipCheckboxes = () => {
    const panel = equipSellPanelEl();
    const roots = panel ? [panel, ...equipSellRoots()] : equipSellRoots();
    const seen = new Set();
    const boxes = [];
    for (const root of roots) {
      for (const input of root.querySelectorAll('input[type="checkbox"], [role="checkbox"]')) {
        if (seen.has(input)) continue;
        seen.add(input);
        boxes.push(input);
      }
    }
    return boxes;
  };
  const equipCheckboxLabel = input => {
    const label = input.closest('label');
    return equipElLabel(label || input);
  };
  const equipCheckboxFor = pattern => equipCheckboxes().find(input => pattern.test(equipCheckboxLabel(input))) || null;
  // HTML จริง: <button class="ghost tag" data-a="gb:bulk:g1">เกรด 1</button>
  // ปุ่มเกรดเป็น button ไม่ใช้ <input> จึงค้นด้วย data-a นี้ก่อน แล้วค่อยค้นข้อความ/checkbox
  const equipGradeTagButton = grade =>
    equipSellRoots().map(root => root.querySelector(`[data-a="gb:bulk:g${grade}"]`))
      .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') || null;
  const equipGradeCheckbox = grade =>
    equipCheckboxFor(new RegExp('เกรด\\s*' + grade + '\\b'));
  const equipBestCheckbox = () => equipCheckboxFor(/เก็บชิ้นดีสุด/);
  // HTML จริง: <button class="ghost tag" data-a="gb:bulk:ref">รวมชิ้นที่ตีบวกแล้ว</button>
  const equipEnhancedButton = () =>
    equipSellRoots().map(root => root.querySelector('[data-a="gb:bulk:ref"]'))
      .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') ||
    equipButtonByText(/รวมชิ้นที่ตีบวกแล้ว/);
  const equipGradeButton = grade => equipGradeTagButton(grade) || equipGradeCheckbox(grade) ||
    equipButtonByText(new RegExp('เกรด\\s*' + grade + '\\b'));
  // ปุ่มเกรดจริง: ตอนเลือกมี <img src=".../ui_check.png"> และพื้นหลัง rgb(29,61,140)
  // ตอนยังไม่เลือกไม่มีทั้งสองอย่าง จะเช็กไอคอนติ๊กก่อน แล้วค่อยพื้นหลัง/Class/aria
  const equipGradeOn = button => {
    if (!button) return false;
    if (button.querySelector('img[src*="ui_check"]')) return true;
    if (button.checked === true || button.getAttribute('aria-checked') === 'true' ||
        button.classList.contains('on') || button.getAttribute('aria-pressed') === 'true' ||
        button.dataset?.on === '1') return true;
    const bg = getComputedStyle(button).backgroundColor || '';
    return /rgb\(29,\s*61,\s*140\)/.test(bg);
  };

  // แผงตัวกรองการขาย (.ap-pane) คือระบบขายของเกม ถ้าไม่ตั้งแผงนี้จะขายไม่ได้
  // ตั้งทุกกลุ่มเท่ากัน: เกรด 1=ธรรมดา 2=ถึงหายาก 3=ถึงมหากาพย์ 4=ถึงตำนาน
  // เลือกค่าที่สูงที่สุดตามเกรดที่ติ๊ก เช่น ติ๊กเฉพาะเกรด 1 -> ธรรมดา
  const equipFilterLevelByGrade = { 1: 'common', 2: 'rare', 3: 'epic', 4: 'legend' };
  const equipFilterPane = () => {
    // log 20:32: ไม่พบแผง ทั้งที่หน้าขาย bulk เปิดอยู่จริง (ปุ่มเกรด gb:bulk:* อยู่ใน dump)
    // selector .ap-pane อย่างเดียวอาจไม่ตรง DOM จริงของเกมรอบนี้ จึงหาจาก document ทั้งก้อน
    // และยอมรับ host ที่มี data-ap อยู่ข้างในเป็นแผงตัวกรองด้วย
    const scopes = [visible('#sq'), document].filter(Boolean);
    for (const scope of scopes) {
      const pane = [...scope.querySelectorAll('.ap-pane')]
        .find(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
      if (pane) return pane;
    }
    for (const scope of scopes) {
      const host = [...scope.querySelectorAll('[data-ap]')]
        .map(el => el.closest('.ap-pane') || el.parentElement)
        .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
      if (host) return host;
    }
    return visible('#sq .ap-pane');
  };
  // ตัวเลือกในแผงเป็น <span data-ap=... data-ap-v=...> สถานะเปิดคือ class on
  const equipFilterOption = (kind, value) => {
    const pane = equipFilterPane();
    if (!pane) return null;
    return [...pane.querySelectorAll(`[data-ap="${kind}"]`)]
      .find(el => (el.dataset.apV || '') === value) || null;
  };
  const equipFilterIsOn = el => Boolean(el && el.classList.contains('on'));

  async function equipApplySellFilter(signal, grades) {
    const pane = equipFilterPane();
    if (!pane) {
      say('ไม่พบแผงตัวกรองการขาย · ข้ามการตั้งระดับขาย');
      equipDebugDump('sell-filter-not-found');
      return false;
    }
    // แท็บอุปกรณ์ในแผงนี้ต้องเปิดอยู่ก่อน
    const gearTab = equipFilterOption('ftab', 'gear');
    if (gearTab && !equipFilterIsOn(gearTab)) {
      press(signal, gearTab, 'เปิดแท็บอุปกรณ์ในตัวกรองการขายไม่ได้');
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    const level = equipFilterLevelByGrade[Math.max(...grades)] || '';
    const option = equipFilterOption('gearall', level);
    if (!option) {
      equipDebugDump('sell-filter-option-not-found');
      say('ไม่พบระดับขายในตัวกรองการขาย · ข้ามขั้นนี้');
      return false;
    }
    if (!equipFilterIsOn(option)) press(signal, option, 'ตั้งระดับขายในตัวกรองการขายไม่ได้');
    await new Promise(resolve => setTimeout(resolve, 300));
    const after = equipFilterOption('gearall', level);
    if (after && !equipFilterIsOn(after)) {
      say('อ่านระดับขายจากตัวกรองการขายไม่ได้ · ใช้ค่าที่กดล่าสุด: ' + level);
    }
    return equipFilterIsOn(after);
  }

  // Debug dump ตอนหาปุ่มเลือกหลายชิ้นไม่เจอ: ส่งรายชื่อปุ่ม ข้อความ และหน้าต่างที่เห็นจริง
  // selector ปัจจุบันเดามาจากคำอธิบาย อาจไม่ตรง DOM จริง ให้ข้อมูลจริงก่อนแก้ selector ต่อ
  function equipDebugDump(stage) {
    try {
      const sq = visible('#sq') || document.querySelector('#sq');
      const windows = sq ? [...sq.querySelectorAll('[data-sq]')]
        .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
        .map(el => el.dataset.sq) : [];
      const scopeRoots = [...new Set([
        visible('#sq [data-sq="bag"]'), visible('#sq [data-sq="equip"]'),
        visible('#sq [data-sq="shopbag"]'), visible('#sq [data-sq="shop"]'),
        ...windows.map(key => visible(`#sq [data-sq="${key}"]`)), sq
      ].filter(Boolean))];
      const normalize = el => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const buttons = scopeRoots.flatMap(root => [...root.querySelectorAll('button, [role="button"], a, [data-a], [data-sqb], [data-tab]')]
        .filter(b => b.getClientRects().length && getComputedStyle(b).visibility === 'visible'));
      const seen = new Set();
      const lines = [];
      for (const button of buttons) {
        const text = normalize(button);
        const winKey = button.closest('[data-sq]')?.dataset.sq || '(no-window)';
        const line = `[${winKey}] "${text}" disabled=${button.disabled} aria-disabled=${button.getAttribute('aria-disabled') || '-'} class=${(button.className || '').toString().slice(0, 60)} data-a=${button.dataset?.a || '-'} data-sqb=${button.dataset?.sqb || '-'} data-tab=${button.dataset?.tab || '-'}`;
        if (seen.has(line)) continue;
        seen.add(line);
        lines.push(line);
        if (lines.length >= 110) break;
      }
      // bag/shopbag โดยเฉพาะ: ปุ่มซ่อนอยู่, element ที่กดได้แต่ไม่ใช่ button, และข้อความทั้งหมดในกระเป๋า
      // dump 13:31: ปุ่มล่าง bag ถูกตัดที่ 60 บรรทัด และค้นเฉพาะ shopbag จึงไม่เห็นปุ่มเลือกหลายชิ้น
      const bag = visible('#sq [data-sq="bag"]') || visible('#sq [data-sq="shopbag"]');
      if (bag) {
        const bagKey = bag.dataset.sq || 'shopbag';
        const bagText = normalize(bag).slice(0, 300);
        lines.push(`[shopbag-text] "${bagText}"`);
        lines.push(`[bag-text] "${bagText}"`);
        const clickable = [...bag.querySelectorAll('[role="button"], a, [data-a], [data-sqb], [data-tab], [onclick]')];
        for (const el of clickable.slice(0, 30)) {
          lines.push(`[${bagKey}-clickable] <${el.tagName.toLowerCase()}> "${normalize(el).slice(0, 80)}" class=${(el.className || '').toString().slice(0, 60)}`);
        }
        const hidden = [...bag.querySelectorAll('button')].filter(b => !b.getClientRects().length ||
          getComputedStyle(b).visibility !== 'visible' || getComputedStyle(b).display === 'none');
        for (const el of hidden.slice(0, 20)) {
          lines.push(`[${bagKey}-hidden-button] "${normalize(el).slice(0, 80)}" class=${(el.className || '').toString().slice(0, 60)}`);
        }
      }
      const header = 'DEBUG equip ' + stage + ' windows=[' + [...new Set(windows)].join(',') + '] visibleButtons=' + buttons.length;
      const entries = [header, ...lines.map(line => 'DEBUG button ' + line)];
      equipDebugEntries.push(...entries.map(message => ({ at: Date.now(), message })));
      if (equipDebugEntries.length > 120) equipDebugEntries.splice(0, equipDebugEntries.length - 120);
      // อย่าสแปมแผง: ข้อความบรรทัดเดียวพอ รายละเอียดอยู่ใน Debug Info ตอนผู้ใช้คัดลอก
      say(header);
      requestSnapshot('equip-debug', stage);
      console.log('__NIGHTCAMP_EQUIP_DEBUG__' + JSON.stringify({
        at: Date.now(), stage, windows: [...new Set(windows)],
        buttons: lines, totalVisible: buttons.length
      }));
    } catch (error) {
      try { console.log('__NIGHTCAMP_EQUIP_DEBUG_ERROR__' + String(error && error.message || error)); } catch {}
    }
  }

  async function sellEquipment(signal, runStep = runOnce, onPoll) {
    const grades = sellEquipGradeInputs.filter(box => box.checked).map(box => Number(box.dataset.sellEquipGrade));
    if (!grades.length) { say('ไม่เลือกเกรดอุปกรณ์สำหรับขาย · ข้ามการขายอุปกรณ์'); return; }
    // กันหน้าค้างข้ามรอบ: ถ้ารอบก่อนปิดหน้าขายไม่สำเร็จ bulk/bag/equip จะค้างทับร้าน
    // รอบใหม่ห้ามเริ่มจากจอค้าง (panelOpen จะเข้าใจผิดว่าหน้าขายเปิดอยู่แล้ว) ให้ปิดก่อนเสมอ
    if (equipSaleWindowKeys.some(gameWindow)) await dismissEquipSaleWindows(signal);
    // 1) ลำดับจริง: เดินถึงลุงโกโก้จนหน้าร้านเปิดก่อน แล้วกด I อีกครั้งเพื่อเปิดกระเป๋าเรา
    // ปุ่มเลือกหลายชิ้นอยู่ในกระเป๋า กด I ก่อนหน้าร้านเปิดหรือหาปุ่มจากหน้าร้านจะไม่เจอ
    // โค้ดเก่าข้ามการกด I เมื่อเห็นปุ่มขายค้างในหน้าร้าน จึงค้างอยู่หน้ากระเป๋า/ร้าน
    const canvas = visible('canvas#view');
    if (!canvas) throw new Error('ไม่พบหน้าจอเกมสำหรับเปิดกระเป๋า (ปุ่ม I)');
    const panelOpen = () => equipBestButton() && (equipSellButton() || equipNoMatchButton());
    // ชั้นเดียวที่ retry ได้: ทุกรอบลองใหม่ต้องเริ่มจากหน้าร้าน -> กด I เปิดกระเป๋า -> กดเลือกหลายชิ้น
    // เดิมกด I ครั้งเดียวตอนเริ่ม การลองซ้ำของ helper จึงวนรอปุ่มเดิมโดยไม่เปิดกระเป๋าใหม่
    await runStep(async () => {
      // ขั้น 1: ต้องยืนถึงร้านลุงโกโก้ก่อนกด I (ปุ่มเดินไปหาลุงโกโก้หายเมื่อถึงร้าน)
      // dump จริง 23:11: ตอนเริ่มขั้นนี้ปุ่ม 'พาเดินไปหาลุงโกโก้' ยังอยู่ disabled=false
      //   แปลว่าตัวไม่ได้อยู่ร้าน แม้หน้าร้านจะเปิดค้างอยู่ (ไม่พิสูจน์ว่าขั้นก่อนหน้าทำค้าง)
      // ใช้ openUncleCocoShop ที่มีอยู่แล้ว: เปิดร้านถ้ายังปิด กดเดินถ้าปุ่มยังอยู่
      // รอจนถึงร้านสูงสุด 150 วิแทนโค้ดกดปุ่มเดินและรอซ้ำที่เคยเขียนไว้ตรงนี้
      try {
        await openUncleCocoShop(signal, true, onPoll);
      } catch (error) {
        equipDebugDump('shop-not-open');
        throw error;
      }
      say('หน้าต่างขายขึ้นแล้ว · กำลังกดปุ่มกระเป๋าเปิดกระเป๋า');
      // ขั้น 2: กดปุ่มกระเป๋า [data-a="I"] ต้องเห็นหน้าสวมใส่ equip คู่กระเป๋าจริงบนจอก่อน ห้ามข้ามไปหาปุ่ม
      if (panelOpen()) return;
      if (!equipBagPairVisible()) {
        const bagButton = await runStep(() => waitFor(signal, equipBagButton, 8000,
          'ไม่พบปุ่มกระเป๋า data-a=I', 250, false, onPoll));
        press(signal, bagButton, 'กดปุ่มกระเป๋าเปิดกระเป๋าไม่ได้');
        try {
          await waitFor(signal, equipBagPairVisible, 12000,
            'กดปุ่มกระเป๋าแล้วไม่เห็นสวมใส่ equip คู่กระเป๋าบนจอ · ลองเปิดกระเป๋าใหม่', 250, false, onPoll);
        } catch (error) {
          equipDebugDump('bag-pair-not-open');
          throw error;
        }
      }
      say('เห็นหน้าสวมใส่คู่กระเป๋าบนจอแล้ว · กำลังหาปุ่มเลือกหลายชิ้น');
      let lastBagPressAt;
      try {
        await waitFor(signal, () => {
          if (panelOpen()) return true;
          const button = equipMultiSelectButton();
          if (!button) {
            // กดปุ่มกระเป๋าใหม่เฉพาะตอนไม่เห็นคู่ equip+bag บนจอ และกดเป็นจังหวะ ไม่กดรัว
            // ถ้าเห็นคู่แล้วแต่ยังไม่มีปุ่ม ให้รอต่อ (dump จะบอกหลังหมดเวลา) ไม่กดปิดกระเป๋า
            if (!equipBagPairVisible() && equipBagButton() &&
                (lastBagPressAt == null || performance.now() - lastBagPressAt >= 1200)) {
              lastBagPressAt = performance.now();
              press(signal, equipBagButton(), 'กดปุ่มกระเป๋าเปิดกระเป๋าไม่ได้');
            }
            return false;
          }
          say('กดเลือกหลายชิ้นแล้ว');
          press(signal, button, 'กดเลือกหลายชิ้นไม่ได้');
          return true;
        }, 20000, 'ไม่พบปุ่มเลือกหลายชิ้นในกระเป๋า (ต้องยืนใกล้ร้านลุงโกโก้)', 300, false, onPoll);
      } catch (error) {
        // dump ในขั้นนี้เลย ไม่ใช่หลัง retry จบ: ผู้ใช้กดคัดลอก Debug Info ระหว่างลองใหม่ได้
        equipDebugDump('multi-select-not-found');
        throw error;
      }
      // หลังกดเลือกหลายชิ้น ไม่บังคับว่าปุ่มขายต้องโผล่ทันที เกมบางแบบซ่อนปุ่มชั่วคราว
      // ขั้นถัดไปจะรอปุ่มเก็บชิ้นดีสุดและผลขายเอง ถ้าไม่เห็นจะรายงานขั้นนั้นแทนการวนซ้ำตรงนี้
    });
    say('กำลังขายอุปกรณ์เกรด ' + grades.join(','));
    // 3) ตั้งเก็บชิ้นดีสุดและรวมชิ้นตีบวกตามช่องในหน้าตั้งค่า (ค่าเริ่มต้น: เก็บดีสุดเปิด ตีบวกปิด)
    // dump จริง 13:04: กดเลือกหลายชิ้นผ่านแล้ว แต่ปุ่มนี้หาไม่เจอและไม่มี dump ของขั้นนี้
    // ถ้าเกมไม่มีปุ่มจริง ให้เตือนแล้วไปต่อ ไม่หยุดขายทั้งรอบ
    const wantKeepBest = sellEquipKeepBestToggle.checked;
    let best = equipBestCheckbox() || equipBestButton();
    if (!best) {
      try {
        best = await runStep(() => waitFor(signal, () => equipBestCheckbox() || equipBestButton(), 15000,
          'ไม่พบช่องเก็บชิ้นดีสุดของแต่ละอย่าง', 300, false, onPoll));
      } catch (error) {
        equipDebugDump('keep-best-not-found');
        say('ไม่พบปุ่มเก็บชิ้นดีสุด · ข้ามขั้นนี้');
      }
    }
    if (best) {
      const bestOn = best.tagName === 'INPUT' ? best.checked : equipGradeOn(best);
      if (bestOn !== wantKeepBest) press(signal, best, wantKeepBest ? 'เปิดเก็บชิ้นดีสุดไม่ได้' : 'ปิดเก็บชิ้นดีสุดไม่ได้');
    }
    await new Promise(resolve => setTimeout(resolve, 250));
    const wantEnhanced = sellEquipEnhancedToggle.checked;
    const enhanced = equipEnhancedButton();
    if (enhanced) {
      const enhancedOn = equipGradeOn(enhanced);
      if (enhancedOn !== wantEnhanced) press(signal, enhanced, wantEnhanced ? 'เปิดรวมชิ้นตีบวกไม่ได้' : 'ปิดรวมชิ้นตีบวกไม่ได้');
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    // 4) ติ๊กเฉพาะเกรดที่เลือก ปิดเกรดที่ไม่ได้เลือกถ้าเกมเปิดค้างไว้ (ช่องติ๊ก <input> ตามรูป)
    for (const grade of [1, 2, 3, 4]) {
      const want = grades.includes(grade);
      let button = equipGradeButton(grade);
      if (!button) continue;
      const on = equipGradeOn(button);
      if (want === on) continue;
      press(signal, button, 'เปลี่ยนเกรด ' + grade + ' ไม่ได้');
      await new Promise(resolve => setTimeout(resolve, 300));
      button = equipGradeButton(grade);
      // สถานะเปิด/ปิดของปุ่มเกรดอ่านจาก class/attr ได้ไม่ครบทุกแบบของเกม
      // ถ้าอ่านแล้วยังตรงข้ามกับที่ต้องการ ให้ลองกดอีกครั้งสั้น ๆ แทนการหยุดทันที
      if (button && equipGradeOn(button) !== want) {
        press(signal, button, 'เปลี่ยนเกรด ' + grade + ' ไม่ได้');
        await new Promise(resolve => setTimeout(resolve, 300));
        button = equipGradeButton(grade);
        if (button && equipGradeOn(button) !== want) {
          say('อ่านสถานะเกรด ' + grade + ' ไม่ได้ · ใช้ค่าที่กดล่าสุด');
        }
      }
    }
    // 4.5) ตั้งตัวกรองการขายในเกม (.ap-pane) ตามเกรดที่เลือก ถ้าไม่ตั้งเกมจะไม่ขาย
    await equipApplySellFilter(signal, grades);
    // 5) ไม่มีของตรงเงื่อนไข -> ไม่กดขาย ปิดจอขายหลายชิ้น/กระเป๋า
    let none;
    try {
      none = await runStep(() => waitFor(signal,
        () => equipNoMatchButton() || equipSellButton(), 15000, 'จอขายอุปกรณ์ไม่แสดงผล', 300, false, onPoll));
    } catch (error) {
      equipDebugDump('sell-result-not-found');
      throw error;
    }
    if (equipNoMatchButton()) {
      say('ไม่มีอุปกรณ์เกรด ' + grades.join(',') + ' ที่ตรงเงื่อนไข');
      // ภาพจริง 21:06: จอขายหลายชิ้นขึ้นว่าไม่มีชิ้นที่ตรงเงื่อนไข ปุ่มขายเป็น disabled
      // ห้าม return ตรงนี้: เดิมกดกากบาท shopbag อย่างเดียว หน้าขายค้างแล้วรอบถัดไปพัง
      // ต้องตกไปปิดด้วย dismissEquipSaleWindows เหมือนตอนขายสำเร็จ (ปุ่ม bulk aria-label="ปิด")
    } else if (none) {
      const before = weight();
      const countMatch = (none.innerText || none.textContent || '').match(/ขาย\s*([\d,]+)\s*ชิ้น/);
      const count = countMatch ? readNumber(countMatch[1]) : null;
      say('กำลังขายอุปกรณ์ ' + (count ?? '?') + ' ชิ้น เกรด ' + grades.join(','));
      press(signal, none, 'กดขายอุปกรณ์ไม่ได้');
      const confirm = await runStep(() => waitFor(signal, equipSellConfirm, 3000, 'เกมไม่แสดงปุ่มกดอีกครั้งเพื่อยืนยันขายอุปกรณ์', 80, false, onPoll));
      press(signal, confirm, 'กดยืนยันขายอุปกรณ์ไม่ได้');
      await verifyGameAction(signal, runStep, () => {
        const load = weight();
        return before !== null && load !== null && load < before;
      }, 15000, 'น้ำหนักยังไม่ลดหลังขายอุปกรณ์', 300, { onPoll });
      say('ขายอุปกรณ์แล้ว · เกรด ' + grades.join(','));
    }
    // หลังขาย (หรือไม่มีของตรงเงื่อนไข): ปิดจอ bulk + กระเป๋า bag + หน้าใส่ equip ให้เหลือแต่หน้าร้าน
    await dismissEquipSaleWindows(signal);
  }

  // หยุด AUTO ก่อนเข้าหน้าต่างร้าน/ซ่อม: ถ้าเกมไม่รับการกดรอบแรก ให้กดซ้ำทุกรอบ retry
  async function stopAutoBefore(signal, runStep, error, onTravelPoll) {
    if (!autoOn()) return;
    startedAuto = true;
    await runStep(() => {
      if (autoOn()) press(signal, hudAuto(), error);
      return waitFor(signal, () => !autoOn(), 2500, error, 100, false, onTravelPoll);
    });
  }

  let nextTravelPotionAt = 0;
  const travelHealPoll = signal => () => {
    if (travelHealToggle.checked && performance.now() >= nextTravelPotionAt &&
        (walkingToDestination || !forestCampZone.test(currentZone() || '')) && useTravelPotion(signal)) {
      nextTravelPotionAt = performance.now() + 1000;
    }
  };

  async function sellMaterials(signal, runStep = runOnce, { forPurchase = false, warpBeforeSale = false, onTravelPoll, sellMaterialsToo = true } = {}) {
    clearCampRunPath();
    if (sellMaterialsToo) setCampRunStep('sellMaterials');
    say('กำลังไปหาลุงโกโก้');
    dismissFarmReport(signal);
    if (warpBeforeSale) {
      await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนขาย', onTravelPoll);
      if (!atForestCampNow()) say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อขาย');
      await warpToForestCamp(signal, { runStep, onPoll: onTravelPoll });
      say('กำลังเดินไปร้านลุงโกโก้เพื่อขาย');
    } else if (!forPurchase) {
      const heavyWalk = weightPrompt();
      if (heavyWalk) {
        press(signal, heavyWalk, 'เริ่มเดินไปขายไม่ได้');
        walkingToDestination = true;
        await runStep(() => waitFor(signal, () => shopWindow() || atForestCampNow(),
          180000, 'เดินกลับค่ายไม่สำเร็จ', 650));
      }
    }
    await runStep(() => openUncleCocoShop(signal, true, onTravelPoll));
    const sellAll = () => {
      const shop = shopWindow();
      return shop && visible('button[data-sellall]', shop);
    };
    const saleAmount = button => readNumber(button?.innerText.match(/([\d,]+)\s*$/)?.[1]);
    // ทริปอุปกรณ์ล้วน: ไม่รอและไม่กดปุ่มขายวัสดุเลย เปิดร้านแล้วไปขั้นอุปกรณ์ทันที
    const sale = sellMaterialsToo
      ? await runStep(() => waitFor(signal, () => {
          const button = sellAll();
          return button && (!button.disabled || forPurchase && saleAmount(button) === 0) && button;
        }, 150000, 'ยังขายวัสดุไม่ได้ที่ร้านลุงโกโก้', 400))
      : null;
    const amount = sale ? saleAmount(sale) : 0;
    // ขั้นที่เหลือเดินตามลำดับจิ๊กซอ (campOrder) หลังขั้นขายวัสดุที่ล็อกเป็นขั้นแรกของฟังก์ชันอยู่แล้ว
    // ขั้นเสริมพลาดได้เฉพาะตอนซื้อยา (!forPurchase ต้องโยนต่อ)
    const clearStep = async (label, action, id) => {
      setCampRunStep(id);
      try {
        const outcome = await action();
        // ฝากไม่มีของ ('empty') และฝากแล้วน้ำหนักไม่ลด ('skipped') = ข้าม ไม่ใช่เสร็จสมบูรณ์
        if (outcome === 'empty' || outcome === 'skipped') skippedCampRunStep(id);
        else doneCampRunStep(id);
      } catch (error) {
        if (campRunState[id] === 'running') delete campRunState[id];
        refreshCampPath();
        if (!forPurchase || signal.aborted) throw error;
        say(label + 'ไม่สำเร็จ · ข้ามไปขั้นต่อไป (' + (error?.message || error) + ')');
      }
    };
    const clearHeavyBag = async ({ forceDepositMaterials = false } = {}) => {
      if (forceDepositMaterials) clearCampRunPath();
      for (const id of campOrder) {
        if (id === 'sellEquip' && sellEquipToggle.checked) {
          await clearStep('ขายอุปกรณ์', () => sellEquipment(signal, runStep, onTravelPoll), 'sellEquip');
        } else if (id === 'depositEquip' && depositEquipToggle.checked) {
          await clearStep('ฝากอุปกรณ์', () => depositEquipment(signal, runStep, onTravelPoll), 'depositEquip');
        } else if (id === 'depositMaterials' && depositMaterialsToggle.checked &&
          (forceDepositMaterials || (weight() ?? 0) >= activeSellAt())) {
          await clearStep('ฝากวัสดุ', () => depositMaterials(signal, runStep, onTravelPoll), 'depositMaterials');
        } else if (id === 'repair' && autoRepairToggle.checked &&
          ((repairEveryToggle && repairEveryToggle.checked) || weaponRepairWarning())) {
          await clearStep('ซ่อม', () => repairAtCampFromShop(signal, runStep), 'repair');
        }
      }
    };
    // ขายก่อนซื้อยาแม้ยอดขายวัสดุเป็น 0: กระเป๋าอาจหนักด้วยอุปกรณ์ล้วน ต้องล้างต่อด้วยขายอุปกรณ์/ฝากอุปกรณ์ ไม่งั้นซื้อยาเสร็จแล้วหนักเกินจนบอทหยุดเอง
    if (!sellMaterialsToo) {
      await clearHeavyBag();
      clearCampRunPath();
      return clearHeavyBag;
    }
    if (amount === 0) {
      say('ไม่มีวัสดุขาย · ข้ามไปขั้นต่อไป');
      doneCampRunStep('sellMaterials');
      await clearHeavyBag();
      clearCampRunPath();
      return clearHeavyBag;
    }
    // เงินสดถึงเกณฑ์ที่ตั้งไว้: ฝากวัสดุแทนขาย (ตายเสียเงินสด 1% ของเงินทั้งหมด)
    // เกณฑ์ 0 = ปิด · อ่านเงินสดไม่ได้ = ขายตามเดิม ไม่เดาว่าถึงเกณฑ์
    const cashNow = shopCoins();
    if (sellCoinLimit > 0 && cashNow !== null && cashNow >= sellCoinLimit) {
      say('เงินสด ' + cashNow.toLocaleString() + ' เหรียญถึงเกณฑ์ ' + sellCoinLimit.toLocaleString() + ' · ฝากวัสดุแทนขาย กันตายเสีย 1%');
      doneCampRunStep('sellMaterials');
      await clearHeavyBag({ forceDepositMaterials: true });
      clearCampRunPath();
      if (!forPurchase && (weight() ?? 0) >= activeSellAt()) {
        throw new Error(`ฝากแล้วแต่น้ำหนักยังถึง ${Math.round(activeSellAt() * 100)}% กรุณาจัดการของ`);
      }
      return clearHeavyBag;
    }
    const before = weight();
    const coinsBefore = cashNow;
    if (forPurchase && coinsBefore === null) throw new Error('อ่านยอดเหรียญก่อนขายวัสดุไม่ได้');
    say('กำลังขายวัสดุทั้งหมด ' + amount + ' เหรียญ');
    press(signal, sale, 'เปิดยืนยันการขายไม่ได้');
    const confirm = await waitFor(signal, () => {
      const button = sellAll();
      return button && !button.disabled && /Press again|กดอีกครั้ง|กดซ้ำ|กดยืนยัน|ยืนยันอีกครั้ง/i.test(button.innerText) &&
        saleAmount(button) === amount &&
        button;
    }, 1600, 'เกมไม่แสดงยอดยืนยันเดิม จึงหยุดรอบขาย', 60);
    press(signal, confirm, 'ยืนยันการขายไม่ได้');
    await verifyGameAction(signal, runStep, () => {
      const load = weight();
      const saleButton = sellAll();
      // ยืนยันว่าน้ำหนักลด หรือปุ่มขายถูก disable (ขายเสร็จแล้ว)
      const weightDecreased = load !== null && load < before;
      const buttonDisabled = !saleButton || saleButton.disabled;
      const coinsIncreased = !forPurchase || (shopCoins() ?? 0) > coinsBefore;
      return weightDecreased || (buttonDisabled && coinsIncreased);
    }, 30000, 'ยังยืนยันไม่ได้ว่าน้ำหนักลดหลังขาย');
    doneCampRunStep('sellMaterials');
    await clearHeavyBag();
    clearCampRunPath();
    if (!forPurchase) await dismissSaleWindows(signal);
    if (!forPurchase && (weight() ?? 0) >= activeSellAt()) {
      throw new Error(`ขายแล้วแต่น้ำหนักยังถึง ${Math.round(activeSellAt() * 100)}% กรุณาฝากของในคลัง`);
    }
    return clearHeavyBag;
  }

  async function startFarming(signal, assistBeforeAuto, spot) {
    const waitForAuto = (read, timeout, error) => waitFor(signal, read, timeout, error, 100, false, assistBeforeAuto);
    // UI ใหม่: ปุ่ม AUTO บน HUD (data-a="autoT") กดแล้ว AUTO เปิดตรง ๆ ได้
    // สถานะเปิด = มีคลาส on + ป้าย [data-f="afon"] ไม่ hidden (ปิด = ไม่มี on + hidden)
    // ลองทางนี้ก่อนสำหรับฟาร์มทั้งแมพ ถ้าเกมเปิดแผง Auto Farm แทนหรือยังไม่ติด ให้ไหลลงทางแผงเดิมด้านล่าง
    // จุดปักหมุดไม่ใช้ทางนี้ เพราะต้องตั้งรัศมี near และล็อกจุดในแผงก่อน
    if (!spot) {
      applyAutoPotionLines();
      const hud = !autoOn() && hudAuto();
      if (hud) {
        press(signal, hud, 'กดปุ่ม AUTO บนหน้าจอไม่ได้');
        try {
          await waitForAuto(autoOn, 2500, 'เกมไม่ได้เริ่ม AUTO หลังจากกดปุ่ม AUTO');
          startedAuto = true;
          trackingFarm = true;
          farmDailyLastTickAt = Date.now();
          farmDailyCoinsStart = farmDailyCoins();
          farmDailyExpStart = farmDailyExpPercent();
          if (autoWindow()) closeWindow(signal, 'auto');
          return;
        } catch (error) {
          if (signal.aborted) throw error;
          // กด HUD แล้วไม่ติดหรือเกมเปิดแผงแทน: ไปทางแผงเดิมต่อด้านล่าง
        }
      }
    }
    const panel = await openWindow(signal, 'auto', autoWindow, assistBeforeAuto);
    applyAutoPotionLines();
    if (panel.querySelector('[data-f="cols"]') && !visible('[data-f="cols"]', panel)) {
      press(signal, visible('button[data-sqb="fold"]', panel), 'ขยายหน้าต่าง Auto Farm ไม่ได้');
    }
    const control = selector => {
      const window = autoWindow();
      return window && visible(selector, window);
    };

    const range = spot ? 'Radius Around You' : 'Whole Map';
    const rangeSelector = `[data-af][data-range="${spot ? 'near' : 'map'}"]`;
    const rangeButton = await waitForAuto(() => control(rangeSelector),
      3500, 'ไม่พบตัวเลือก ' + range + ' ในหน้าต่าง Auto Farm');
    if (!control(rangeSelector + '.on')) press(signal, rangeButton, 'เลือก ' + range + ' ไม่ได้');
    await waitForAuto(() => control(rangeSelector + '.on'), 2500, 'เกมยังไม่เลือก ' + range);

    const all = await waitForAuto(() => control('[data-mon]') &&
      control('button[data-af][data-all="on"]:enabled'), 3500, 'เกมยังไม่แสดงรายการมอนสเตอร์');
    press(signal, all, 'เลือกมอนสเตอร์ทั้งหมดไม่ได้');
    await waitForAuto(() => {
      const monsters = [...(autoWindow()?.querySelectorAll('[data-mon]') || [])];
      return monsters.length && monsters.every(monster => monster.querySelector('.ck.on'));
    }, 2500, 'เกมยังเลือกมอนสเตอร์ไม่ครบ');

    const start = await waitForAuto(() => control('button[data-p3="go"]:enabled'),
      3500, 'ปุ่ม Start Farming ยังใช้งานไม่ได้');
    if (spot && !atSavedFarmSpot(spot)) throw new Error('ตัวละครออกจากจุดที่บันทึกก่อนเริ่ม AUTO · กดเริ่มใหม่');
    press(signal, start, 'กด Start Farming ไม่ได้');
    startedAuto = true;
    await waitForAuto(autoOn, 3500, 'เกมไม่ได้เริ่ม AUTO หลังจากกด Start Farming');
    trackingFarm = true;
    farmDailyLastTickAt = Date.now();
    farmDailyCoinsStart = farmDailyCoins();
    farmDailyExpStart = farmDailyExpPercent();
    if (spot && !farmSpotGame('anchor', spot)) {
      press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
      closeWindow(signal, 'auto');
      throw new Error('เกมยังล็อกรัศมีที่จุดฟาร์มไม่ได้');
    }

    closeWindow(signal, 'auto');
    await waitFor(signal, () => !autoWindow(), 2500, 'ปิดหน้าต่าง Auto Farm ไม่สำเร็จ');
  }

  async function stopAutoOnLicenseLoss(mayBeStarting) {
    const deadline = performance.now() + 3500;
    do {
      if (autoOn()) {
        const button = hudAuto();
        if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') {
          button.click();
          return;
        }
      } else if (!mayBeStarting) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    } while (performance.now() < deadline);
  }

  async function keepMonsterAutoAfterStop(spot, signal) {
    if (!autoOn()) {
      if (returnToCamp()) return;
      try {
        await waitFor(signal, () => hudAuto() && currentZone() && weight() !== null,
          3500, 'เกมยังเปลี่ยนพื้นที่อยู่ เปิด AUTO ไม่ได้', 100);
        if (atForestCampNow() || weight() >= activeSellAt() || weightPrompt()) return;
        if (spot && !atSavedFarmSpot(spot)) return;
        await dismissFarmMap(signal);
        if (!autoOn()) await startFarming(signal, undefined, spot);
      } catch (error) {
        if (signal.aborted) return;
        if (!autoOn()) {
          say('หยุด MR.Camp แล้ว · ' + error.message);
          return;
        }
      }
    }
    say('หยุด MR.Camp แล้ว · AUTO ของเกมยังทำงาน');
  }

  async function escapeToCamp(signal, shortage, revive) {
    try {
      checkAlive();
      if (autoOn()) {
        startedAuto = true;
        press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
      }
      if (!atForestCampNow()) say(shortage + ' · กำลังวาร์ปกลับค่าย');
      const warped = await warpToForestCamp(signal);
      return shortage + (warped ? ' · วาร์ปถึงค่ายกลางป่าและหยุดแล้ว' : ' · หยุดที่ค่ายกลางป่า');
    } catch (error) {
      if (error instanceof CharacterDown) {
        await revive('ยาหมด · หยุดที่ค่าย');
        return shortage + ' · หยุดที่ค่ายกลางป่า';
      }
      throw new Error(shortage + ' · ' + error.message);
    }
  }

  async function findCampWarp(signal, onPoll) {
    if (atForestCampNow()) return false;
    onPoll?.();
    if (!mapWindow()) {
      const canvas = visible('canvas#view');
      if (canvas) await nightCampMining.holdKeys(canvas, ['m'], 55, signal);
    }
    const map = await openWindow(signal, 'M', mapWindow, onPoll);
    if (mapMatches(mapArea(map), 'Forest Camp')) {
      await dismissFarmMap(signal);
      return false;
    }
    await selectMap(signal, map, 'Forest Camp', { region: 'woods', path: ['camp'] }, onPoll);
    return waitFor(signal, () => {
      const panel = mapWindow();
      return panel && visible('button[data-warp="camp"]', panel);
    }, 1800, 'ไม่พบปุ่มวาร์ปค่ายกลางป่า', 100, false, onPoll);
  }

  // รอคูลดาวน์วาร์ปของเกมก่อนกดใหม่
  async function waitForWarpCooldown() {
    const wait = lastHelperWarpAt + helperWarpCooldownMs - performance.now();
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
  }

  async function warpToForestCamp(signal, { stillRequested = () => true, runStep = runOnce, onPoll } = {}) {
    const atCamp = () => atForestCampNow();
    let warp = await runStep(() => findCampWarp(signal, onPoll));
    if (!warp) {
      // Already at Forest Camp: that is a success, not a failed warp.
      if (atCamp()) {
        walkingToDestination = false;
        await dismissFarmMap(signal);
        if (gameWindow('news')) await dismissNewsWindow(signal);
        return true;
      }
      return false;
    }
    // เซิร์ฟปิงเยอะทำให้กดวาร์ปแล้วไม่ย้ายแมพ: ตรวจแล้วลองใหม่สูงสุด 3 รอบ
    for (let attempt = 0; warp && attempt < warpAttemptLimit; attempt++) {
      if (warp.disabled || warp.getAttribute('aria-disabled') === 'true') {
        throw new Error('ปุ่มวาร์ป 20 เหรียญใช้งานไม่ได้');
      }
      if (!stillRequested()) return false;
      pressWarp(signal, warp, 'กดวาร์ปค่ายกลางป่าไม่ได้');
      try {
        await verifyGameAction(signal, runStep, atCamp, 8000, 'ยังยืนยันว่ากลับถึงค่ายไม่ได้', 150, { onPoll });
        walkingToDestination = false;
        await dismissFarmMap(signal);
        if (gameWindow('news')) await dismissNewsWindow(signal);
        return true;
      } catch (error) {
        if (signal.aborted || error instanceof CharacterDown || attempt + 1 >= warpAttemptLimit) throw error;
      }
      if (atCamp()) {
        walkingToDestination = false;
        await dismissFarmMap(signal);
        if (gameWindow('news')) await dismissNewsWindow(signal);
        return true;
      }
      say('ยังไม่วาร์ปถึงค่าย · ลองวาร์ปใหม่ ' + (attempt + 1) + '/' + (warpAttemptLimit - 1));
      await waitForWarpCooldown();
      await dismissFarmMap(signal);
      warp = await runStep(() => findCampWarp(signal, onPoll));
      if (!warp) {
        if (atCamp()) {
          walkingToDestination = false;
          await dismissFarmMap(signal);
          if (gameWindow('news')) await dismissNewsWindow(signal);
          return true;
        }
        return false;
      }
    }
    walkingToDestination = false;
    await dismissFarmMap(signal);
    if (!atCamp()) throw new Error('ยังไม่วาร์ปถึงค่ายกลางป่า · ตรวจแผนที่ในเกม');
    if (gameWindow('news')) await dismissNewsWindow(signal);
    return true;
  }

  // ความทนต่ำสุดจากแถวในหน้า Repair (ปุ่ม "ซ่อม" ที่มีตัวเลข %)
  function domDurabilityPercent() {
    const percents = [...document.querySelectorAll('[data-durone]')].map(button => {
      if (!button.getClientRects().length || getComputedStyle(button).visibility !== 'visible') return null;
      const row = button.parentElement;
      const percent = [...(row?.querySelectorAll('b') || [])]
        .map(node => Number(node.textContent.trim().replace('%', '')))
        .find(value => Number.isFinite(value));
      return Number.isFinite(percent) ? percent : null;
    }).filter(value => value !== null);
    return percents.length ? Math.min(...percents) : null;
  }

  // ความทนต่ำสุดจากข้อความในหน้าต่างซ่อม (เช่น "อาวุธ ทน 15%")
  function textDurabilityPercent() {
    const durability = /(?:Weapon durability|อาวุธ[\s\t]*ทน(?:ทาน)?|ความทนทาน(?:ของ)?อาวุธ|ทนทาน(?:ของ)?อาวุธ)\s*[:：]?\s*(\d{1,3})\s*%/i;
    for (const button of document.querySelectorAll('button')) {
      // Thai build labels the button "ซ่อม" / "ซ่อมทั้งหมด".
      if (!ThaiPatterns.repairLabel.test(button.innerText.trim()) ||
          !button.getClientRects().length || getComputedStyle(button).visibility !== 'visible') continue;
      let context = button.parentElement;
      for (let depth = 0; context && depth < 4; depth++, context = context.parentElement) {
        const match = (context.innerText || '').match(durability);
        if (match) return Number(match[1]);
      }
    }
    return null;
  }

  function weaponRepairWarning() {
    // อ่านทุก 1.2 วินาที กันการกวาด DOM ถี่เกินไประหว่างฟาร์ม
    const now = performance.now();
    if (now - repairProbeAt < 1200) return repairProbeValue === true;
    repairProbeAt = now;
    // ใช้ค่าความทนจริงจากเกมก่อน (ไม่ต้องเปิดหน้า Repair)
    const current = campState();
    let percent = current && current.repair && Number.isFinite(current.repair.minDur)
      ? current.repair.minDur : null;
    if (percent === null) percent = domDurabilityPercent();
    if (percent === null) percent = textDurabilityPercent();
    repairProbeValue = percent !== null && percent <= activeRepairAt();
    return repairProbeValue;
  }

  // ความทนต่ำสุดที่อ่านได้ตอนนี้: จากเกมก่อน แล้วค่อยจากหน้า Repair
  function repairableDurability() {
    const state = campState();
    const fromGame = state && state.repair && Number.isFinite(state.repair.minDur)
      ? state.repair.minDur : null;
    if (fromGame !== null) return fromGame;
    const fromDom = domDurabilityPercent();
    return fromDom !== null ? fromDom : textDurabilityPercent();
  }

  const craftControl = selector => {
    const panel = craftWindow();
    return panel && visible(selector, panel);
  };
  const repairAll = () => craftControl('button[data-durfix="1"]');
  const walkToSmith = () => craftControl('button[data-durwalk="1"]');
  const nothingToRepair = button => {
    if (!button) return false;
    const text = String(button.innerText || '');
    const matched = text.match(/([\d,]+)\s*(?:ชิ้น|pcs?|items?)/i);
    const count = matched ? Number(matched[1].replaceAll(',', '')) : null;
    return button.disabled || button.getAttribute('aria-disabled') === 'true' ||
      /ไม่มีของที่ต้องซ่อม|nothing to repair/i.test(text) || count === 0 || !/\d/.test(text);
  };

  async function openCrafting(signal) {
    if (!craftWindow()) {
      const canvas = visible('canvas#view');
      if (canvas) await nightCampMining.holdKeys(canvas, ['y'], 55, signal);
    }
    return openWindow(signal, 'Y', craftWindow);
  }

  const dismissRepairWindow = signal => dismissCraftingWindow({
    signal, quietMs: 700, failure: 'ปิดหน้า Repair ไม่สำเร็จ · หยุดก่อนเดินกลับแมพฟาร์ม'
  });

  // ซ่อมผ่านคำสั่งของเกมโดยตรง: เดินไปหาป๋าหมูหริ่งเอง แล้วกดซ่อมทั้งหมด
  // เร็วกว่าเปิดหน้า Crafting และไม่ต้องพึ่ง data-durfix ที่อาจเปลี่ยน
  async function repairViaCampBridge(signal, runStep) {
    let current = campState();
    if (!current || current.mapId !== 'camp' || !current.repair || !current.repair.api) return false;
    let action = campBridge({ action: 'repair' });
    if (!action || action.unsupported) return false;
    if (action.ok && action.walking) {
      say('กำลังเดินไปหาป๋าหมูหริ่ง');
      await runStep(() => waitFor(signal, () => {
        const state = campState();
        return state && state.repair && state.repair.near && state;
      }, 45000, 'ยังเดินไปถึงโรงตีเหล็กไม่ได้', 300));
      action = campBridge({ action: 'repair' });
    }
    if (!action || action.unsupported || !action.ok) {
      if (action && action.unsupported) return false;
      throw new Error(action && action.message ? action.message : 'สั่งซ่อมไม่สำเร็จ');
    }
    if (action.done) {
      resetRepairProbe();
      return true;
    }
    if (!action.started) return false;
    say('กำลังซ่อม ' + action.n + ' ชิ้น · ' + action.coins + ' เหรียญ');
    // เกมอาจส่งผลซ่อมช้า หรือรับการกดครั้งแรกไม่ครบ
    // ตรวจหลายทาง: ยอดค้างเป็น 0, ความทนเพิ่มขึ้น, หรือปุ่มในหน้า Repair ขึ้นว่าซ่อมครบแล้ว
    const beforeDur = repairableDurability();
    const repaired = () => {
      const state = campState();
      if (!state || !state.repair) return false;
      if (state.repair.quote && state.repair.quote.n === 0) return true;
      const after = repairableDurability();
      if (beforeDur !== null && after !== null && after > beforeDur) return true;
      return nothingToRepair(repairAll()) === true;
    };
    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) {
        const again = campBridge({ action: 'repair' });
        if (again && again.ok && again.started) say('กดซ่อมซ้ำ · ยังเหลือ ' + again.n + ' ชิ้น');
      }
      try {
        await verifyGameAction(signal, runStep, repaired, 12000,
          'ยังยืนยันว่าซ่อมครบไม่ได้ · ตรวจหน้า Repair', 250, { protectFromDeath: true });
        lastError = null;
        break;
      } catch (error) {
        if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
        lastError = error;
      }
    }
    if (lastError) throw lastError;
    resetRepairProbe();
    say('ซ่อมอุปกรณ์แล้ว');
    return true;
  }

  // ซ่อมตอนอยู่ที่ร้านแล้ว (ใช้ในจิ๊กซอ): ไม่วาร์ป ไม่หยุด AUTO ซ้ำ · ใช้หัวใจซ่อมเดิม
  async function repairAtCampFromShop(signal, runStep) {
    checkAlive();
    await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนซ่อม');
    dismissFarmReport(signal);
    let bridgeRepaired = false;
    try {
      bridgeRepaired = await repairViaCampBridge(signal, runStep);
    } catch (error) {
      if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
      say(error.message + ' · ลองซ่อมผ่านหน้า Repair');
    }
    if (bridgeRepaired) {
      await runStep(() => dismissRepairWindow(signal));
      return;
    }
    // ซ่อมทุกครั้ง: คำสั่งตรงยังไม่ได้ยืนยันว่าซ่อมแล้ว อาจไม่มีอะไรต้องซ่อม ให้เปิดหน้า Repair เช็กต่อด้านล่าง
    let button = await runStep(async () => {
      const panel = await openCrafting(signal);
      if (!repairAll()) {
        const repairTab = () => craftControl('button[data-cgo="repair"]');
        const pages = visible('button[data-crail="1"]', panel);
        if (!repairTab() && pages) press(signal, pages, 'เปิดเมนู Crafting ไม่ได้');
        const tab = await waitFor(signal, repairTab, 2500, 'ไม่พบแท็บ Repair', 100);
        press(signal, tab, 'เปิดแท็บ Repair ไม่ได้');
      }
      return waitFor(signal, repairAll, 2500, 'เกมยังไม่แสดงรายการซ่อม', 100);
    });
    const walk = walkToSmith();
    if (walk && !nothingToRepair(button)) {
      say('กำลังเดินไปหาช่างตีเหล็ก (Papa Muri)');
      press(signal, walk, 'กดเดินไปหาช่างตีเหล็กไม่ได้');
      walkingToDestination = true;
      button = await runStep(() => waitFor(signal, () => !walkToSmith() && repairAll(), 25000,
        'ยังเดินไปไม่ถึงช่างตีเหล็ก', 150));
      walkingToDestination = false;
    }
    if (nothingToRepair(button)) say('ไม่มีอะไรต้องซ่อม · ข้ามไปขั้นต่อไป');
    if (!nothingToRepair(button)) {
      const numbers = button.innerText.match(/\d[\d,]*/g) || [];
      if (numbers.length < 2 || !Number(numbers[0])) throw new Error('อ่านจำนวนอุปกรณ์หรือราคาซ่อมไม่ได้');
      const price = Number(numbers.at(-1).replaceAll(',', ''));
      if (button.disabled || button.getAttribute('aria-disabled') === 'true') {
        throw new Error('กดซ่อมไม่ได้ · ราคาที่เกมแสดง ' + price + ' เหรียญ');
      }
      say('กำลังซ่อม ' + numbers[0] + ' ชิ้น · ' + price + ' เหรียญ');
      press(signal, button, 'กด Repair all ไม่ได้');
      await verifyGameAction(signal, runStep, () => nothingToRepair(repairAll()), 7000,
        'ยังยืนยันว่าซ่อมครบไม่ได้ · ตรวจหน้า Repair', 150);
    }
    await runStep(() => dismissRepairWindow(signal));
  }

  async function repairAtCamp(signal, runStep) {
    checkAlive();
    await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนซ่อม');
    dismissFarmReport(signal);
    say('กำลังกลับค่ายกลางป่าเพื่อซ่อมอุปกรณ์');
    await warpToForestCamp(signal, { runStep });
    if (walkingToDestination) {
      const canvas = visible('canvas#view');
      if (canvas) await nightCampMining.holdKeys(canvas, ['a'], 55, signal);
      walkingToDestination = false;
    }
    let bridgeRepaired = false;
    try {
      bridgeRepaired = await repairViaCampBridge(signal, runStep);
    } catch (error) {
      if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
      // คำสั่งซ่อมตรงยืนยันผลไม่ได้: ลองทางหน้า Repair ก่อน ไม่หยุดบอททั้งรอบ
      say(error.message + ' · ลองซ่อมผ่านหน้า Repair');
    }
    if (bridgeRepaired) {
      await runStep(() => dismissRepairWindow(signal));
      return;
    }

    let button = await runStep(async () => {
      const panel = await openCrafting(signal);
      if (!repairAll()) {
        const repairTab = () => craftControl('button[data-cgo="repair"]');
        const pages = visible('button[data-crail="1"]', panel);
        if (!repairTab() && pages) press(signal, pages, 'เปิดเมนู Crafting ไม่ได้');
        const tab = await waitFor(signal, repairTab, 2500, 'ไม่พบแท็บ Repair', 100);
        press(signal, tab, 'เปิดแท็บ Repair ไม่ได้');
      }
      return waitFor(signal, repairAll, 2500, 'เกมยังไม่แสดงรายการซ่อม', 100);
    });
    const walk = walkToSmith();
    if (walk && !nothingToRepair(button)) {
      say('กำลังเดินไปหาช่างตีเหล็ก (Papa Muri)');
      press(signal, walk, 'กดเดินไปหาช่างตีเหล็กไม่ได้');
      walkingToDestination = true;
      button = await runStep(() => waitFor(signal, () => !walkToSmith() && repairAll(), 25000,
        'ยังเดินไปไม่ถึงช่างตีเหล็ก', 150));
      walkingToDestination = false;
    }

    if (!nothingToRepair(button)) {
      const numbers = button.innerText.match(/\d[\d,]*/g) || [];
      if (numbers.length < 2 || !Number(numbers[0])) throw new Error('อ่านจำนวนอุปกรณ์หรือราคาซ่อมไม่ได้');
      const price = Number(numbers.at(-1).replaceAll(',', ''));
      if (button.disabled || button.getAttribute('aria-disabled') === 'true') {
        throw new Error('กดซ่อมไม่ได้ · ราคาที่เกมแสดง ' + price + ' เหรียญ');
      }
      say('กำลังซ่อม ' + numbers[0] + ' ชิ้น · ' + price + ' เหรียญ');
      press(signal, button, 'กด Repair all ไม่ได้');
      await verifyGameAction(signal, runStep, () => nothingToRepair(repairAll()), 7000,
        'ยังยืนยันว่าซ่อมครบไม่ได้ · ตรวจหน้า Repair', 150);
    }
    await runStep(() => dismissRepairWindow(signal));
  }

  const readNumber = text => /^\d+(?:,\d{3})*$/.test(text || '') ? Number(text.replaceAll(',', '')) : null;
  const potionShopKey = ({ index, size }) => potionColors[index].toLowerCase() +
    (size === 'S' ? '' : '_' + size.toLowerCase());
  const shopCoins = () => {
    const shop = shopWindow();
    const value = shop && visible('[data-f="coins"]', shop);
    return readNumber((value || visible('#sq [data-a="I"] [data-f="coins"]'))?.textContent.trim());
  };

  function potionStock(potion) {
    let stock;
    const receive = event => { stock = event.detail; };
    document.addEventListener('nightcamp-helper:potion-stock-result', receive, { once: true });
    try {
      document.dispatchEvent(new CustomEvent('nightcamp-helper:potion-stock', { detail: potionShopKey(potion) }));
    } finally {
      document.removeEventListener('nightcamp-helper:potion-stock-result', receive);
    }
    if (Number.isSafeInteger(stock) && stock >= 0) return stock;
    const { index, size } = potion;
    const slot = visible(`#sq button[data-a="pot${index + 1}"]`);
    const englishLabel = `${potionColors[index]} Potion ${size}`;
    const thaiLabel = `${farmPotions[index]}${potionSizeThai[size] || ''}`;
    const entry = slot?.getAttribute('title')?.split('·').find(text => {
      const label = text.trim();
      return label.startsWith(englishLabel + ' ') || label.startsWith(thaiLabel) ||
        (label.startsWith(farmPotions[index]) && label.includes(potionSizeThai[size] || ''));
    });
    return readNumber(entry?.trim().split(/\s+/).at(-1));
  }

  // the page's own words for a bottle: "ยาแดงเล็ก" (Thai) or "Red Potion S" (English)
  const potionSizeThai = { S: 'เล็ก', M: 'กลาง', L: 'ใหญ่' };
  function brewRow(panel, potion) {
    // A brewable batch carries data-brewn="<bottle id>:<batches>"; the row is the .it around it.
    const hooked = panel.querySelector(`[data-brewn^="${CSS.escape(potionShopKey(potion))}:"]`);
    if (hooked) return hooked.closest('.it');
    // A batch the hero cannot brew yet renders no hook: find the row by its bottle name instead.
    const thai = farmPotions[potion.index] + potionSizeThai[potion.size];
    const english = `${potionColors[potion.index]} Potion ${potion.size}`;
    const rows = [...panel.querySelectorAll('.it')];
    const labelOf = row => (row.querySelector('.n')?.textContent || row.innerText).trim();
    return rows.find(row => {
      const label = labelOf(row);
      return label.startsWith(thai) || label.startsWith(english);
    }) || rows.find(row => {
      const label = labelOf(row);
      return label.startsWith(farmPotions[potion.index]) && label.includes(potionSizeThai[potion.size]);
    }) || null;
  }

  async function withBrewWindow(signal, potion, action, runStep) {
    let brewError;
    try {
      await runStep(async () => {
        const panel = await openCrafting(signal);
        if (!visible('[data-f="sub"]', panel) || !brewRow(panel, potion)?.getClientRects().length) {
          // The fold button's aria-label is localised ("ย่อ" / "Unfold"): the data-sqb hook is the stable part.
          const fold = visible('button[data-sqb="fold"]', panel);
          if (fold) press(signal, fold, 'ขยายหน้า Crafting ไม่ได้');
          if (!craftControl('button[data-cgo="brew"]')) {
            const pages = craftControl('button[data-crail="1"]');
            if (pages) press(signal, pages, 'เปิดเมนู Crafting ไม่ได้');
          }
          const tab = await waitFor(signal, () => craftControl('button[data-cgo="brew"]'),
            2500, 'ไม่พบแท็บ Brew', 100);
          press(signal, tab, 'เปิดแท็บ Brew ไม่ได้');
        }
        await waitFor(signal, () => {
          const current = craftWindow();
          return current && brewRow(current, potion)?.getClientRects().length;
        }, 3000, 'เกมยังไม่แสดงสูตรยาในหน้า Brew', 100);
      });
      return await action();
    } catch (error) {
      brewError = error;
      throw error;
    } finally {
      try {
        if (brewError || signal.aborted) await dismissCraftingWindow();
        else await runStep(() => dismissCraftingWindow());
      } catch (closeError) {
        if (!brewError) throw closeError;
        brewError.message += ' · ' + closeError.message;
      }
    }
  }

  // Brew closes its panel on cancellation as well. Repair shares the same close mechanics during its active run.
  async function dismissCraftingWindow({ signal = new AbortController().signal, quietMs = 350,
    failure = 'ปิดหน้าต่าง Crafting ไม่สำเร็จ' } = {}) {
    if (!craftWindow()) return;
    const closeDeadline = performance.now() + 10000;
    const verifyDeadline = closeDeadline + quietMs + 250;
    let closedSince;
    let nextCloseAt = 0;
    let clickedClose = false;
    let triedShortcut = false;
    while (performance.now() < verifyDeadline) {
      if (signal.aborted) throw new Error('หยุดแล้ว');
      const panel = craftWindow();
      const now = performance.now();
      if (!panel) {
        if (closedSince == null) closedSince = now;
        if (now - closedSince >= quietMs) return;
      } else {
        closedSince = undefined;
        if (now >= nextCloseAt && now < closeDeadline) {
          const canvas = clickedClose && !triedShortcut && visible('canvas#view');
          if (canvas) {
            triedShortcut = true;
            await nightCampMining.holdKeys(canvas, ['y'], 55, signal);
            nextCloseAt = performance.now() + 700;
          } else {
            const close = visible('button[data-sqb="close"]', panel);
            if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
              pressWindowClose(signal, close, 'กดปิดหน้า Crafting ไม่ได้');
              clickedClose = true;
              nextCloseAt = now + 700;
            }
          }
        }
      }
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    throw new GameWaitTimeout(failure);
  }

  function brewBalance(panel = craftWindow()) {
    const available = panel && visible('[data-f="sub"]', panel)?.textContent.trim()
      .match(/(?:You have\s+([\d,]+)\s+monster materials?|มีวัสดุมอนอยู่\s*([\d,]+)\s*ชิ้น)/i);
    const materials = readNumber(available?.[1] || available?.[2]);
    const coins = readNumber(visible('#sq [data-a="I"] [data-f="coins"]')?.textContent.trim());
    return { materials, coins };
  }

  function checkBrewBudget(potions, panel, balance) {
    const { materials, coins } = balance;
    // When the page does not print the material total the game already greys a batch that cannot be brewed.
    if (materials === null) return;

    let materialsNeeded = 0;
    let coinsNeeded = 0;
    for (const potion of potions) {
      const recipe = brewRow(panel, potion)?.innerText.match(/([\d,]+)\s*(?:pcs?|ชิ้น)\s*\+\s*([\d,]+)\s*(?:Coins?|เหรียญ)/i);
      const perBatchMaterials = readNumber(recipe?.[1]);
      const perBatchCoins = readNumber(recipe?.[2]);
      if (perBatchMaterials === null || perBatchCoins === null) {
        throw new Error(`อ่านสูตร${farmPotions[potion.index]} ${potion.size} ไม่ได้`);
      }
      const batches = potion.quantity / 10 * potion.times;
      materialsNeeded += perBatchMaterials * batches;
      coinsNeeded += perBatchCoins * batches;
    }
    const missingMaterials = Math.max(0, materialsNeeded - materials);
    const missingCoins = coins === null ? 0 : Math.max(0, coinsNeeded - coins);
    if (missingMaterials || missingCoins) {
      const details = [`วัสดุ ${materials}/${materialsNeeded}`];
      if (coins !== null) details.push(`เหรียญ ${coins}/${coinsNeeded}`);
      if (missingMaterials) details.push(`ขาดวัสดุแลกยา ${missingMaterials} ชิ้น`);
      if (missingCoins) details.push(`ขาด ${missingCoins} เหรียญ`);
      throw new Error(`ของไม่พอเติมยา · ${details.join(' · ')} · หยุดที่ค่ายก่อนแลกยา`);
    }
    if (coins === null) throw new Error('อ่านยอดเหรียญสำหรับแลกยาไม่ได้');
  }

  function brewProgress(potion, before) {
    const stock = potionStock(potion);
    if (stock !== null && stock >= before.stock + potion.quantity) return 'confirmed';
    const { materials, coins } = brewBalance();
    if (stock === before.stock && materials === before.materials && coins === before.coins) return 'unchanged';
    return 'pending';
  }

  async function waitForBrewResult(signal, potion, before, allowRetry, label) {
    const startedAt = performance.now();
    const retryAt = startedAt + brewRetryAfterMs;
    const deadline = startedAt + brewConfirmTimeoutMs;
    let canRetry = allowRetry;
    let announcedWait = false;
    const potionName = `${farmPotions[potion.index]} ${potion.size}`;
    const message = `เกมยังไม่ยืนยันจำนวนยาที่แลก · ${potionName} ${potion.quantity} ขวด · หยุดที่ค่าย`;
    try {
      for (;;) {
        if (signal.aborted) throw new Error('หยุดแล้ว');
        checkAlive();
        const progress = brewProgress(potion, before);
        if (progress === 'confirmed') return progress;
        // A debit or an unreadable balance means the first exchange may still be settling.
        if (progress !== 'unchanged') canRetry = false;
        const now = performance.now();
        if (now >= deadline) throw new GameWaitTimeout(message);
        if (canRetry && now >= retryAt) return 'retry';
        if (!announcedWait && now - startedAt >= 8000) {
          say(`${label} · รอยืนยัน ${potion.quantity} ขวด`);
          announcedWait = true;
        }
        // Check the latest stock before timing out when a background timer wakes up late.
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    } catch (error) {
      if (autoRestartToggle.checked && error instanceof CharacterDown) throw new Error(message);
      throw error;
    }
  }

  async function exchangePotion(signal, potion, remaining, readyAt, label) {
    const key = potionShopKey(potion);
    const selector = `[data-brewn="${key}:${potion.quantity / 10}"]`;
    let before;
    for (let attempt = 0; attempt < 2; attempt++) {
      const ready = await waitFor(signal, () => {
        if (before && brewProgress(potion, before) !== 'unchanged') return { settling: true };
        const panel = craftWindow();
        if (!panel) throw new Error('หน้า Crafting ปิดระหว่างเติมยา');
        if (performance.now() < readyAt || /(?:^|\n)\s*(?:Combat|ต่อสู้)\s*·/i.test(panel.innerText)) return null;
        const button = visible(selector, panel);
        // The button's own label is "Brew 50" / "ต้ม 50": the data-brewn recipe hook carries the batch.
        return button && !button.disabled && button.getAttribute('aria-disabled') !== 'true' && { panel, button };
      }, 15000, 'เกมยังไม่เปิดให้แลกยา · ตรวจสถานะ Combat', 200);
      if (ready.settling) {
        await waitForBrewResult(signal, potion, before, false, label);
        return;
      }

      const balance = brewBalance(ready.panel);
      checkBrewBudget(remaining, ready.panel, balance);
      const stock = potionStock(potion);
      if (stock === null) throw new Error('อ่านจำนวนยาในช่องลัดก่อนแลกไม่ได้');
      if (before && (stock !== before.stock || balance.materials !== before.materials || balance.coins !== before.coins)) {
        await waitForBrewResult(signal, potion, before, false, label);
        return;
      }
      if (before == null) before = { ...balance, stock };

      say(attempt ? label + ' · ลองกดอีกครั้ง' : label);
      press(signal, ready.button, 'กด Brew ไม่ได้');
      if (await waitForBrewResult(signal, potion, before, attempt === 0, label) === 'confirmed') return;
    }
  }

  async function restockAtCamp(signal, request, potionShortage, runStep) {
    const potions = jitteredPotionOrder(request.potions);
    if (autoOn()) {
      startedAuto = true;
      press(signal, hudAuto(), 'หยุด AUTO เพื่อเติมยาไม่ได้');
      await runStep(() => waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด AUTO ก่อนเติมยา', 100));
    }

    dismissFarmReport(signal);
    say('กำลังวาร์ปกลับค่ายกลางป่าเพื่อไปจุดคราฟยา');
    await jitterPause(signal, 3000, 8000);
    await warpToForestCamp(signal, { runStep });
    await withBrewWindow(signal, potions[0], async () => {
      let nextBrewAt = performance.now() + brewPauseMs;
      for (const [index, potion] of potions.entries()) {
        for (let round = 0; round < potion.times; round++) {
          const remaining = [{ ...potion, times: potion.times - round }, ...potions.slice(index + 1)];
          const label = `กำลังเติม${farmPotions[potion.index]} ${potion.size} · ครั้งที่ ${round + 1}/${potion.times}`;
          await jitterPause(signal, 600, 1600);
          await exchangePotion(signal, potion, remaining, nextBrewAt, label);
          nextBrewAt = performance.now() + brewPauseMs;
        }
        if ((potionStock(potion) ?? 0) <= potion.threshold) {
          throw new Error(`เติมแล้วแต่${farmPotions[potion.index]} ${potion.size} ยังไม่เกินเกณฑ์ · หยุดที่ค่าย`);
        }
      }
    }, runStep);
    const stillEmpty = potionShortage();
    if (stillEmpty) return stillEmpty + 'ในช่องลัด · หยุดที่ค่าย';
    say('เติมยาแล้ว');
  }

  function shopPurchaseButton() {
    const shop = shopWindow();
    return (shop && visible('button[data-cgo="1"]', shop)) || null;
  }

  // เกมเวอร์ชันใหม่วางแถวตะกร้าไว้นอก footer ของปุ่มซื้อ
  // จึงต้องค้นทั้งหน้าต่างร้าน ไม่ใช่แค่ parent ของปุ่ม
  const shopCart = () => shopWindow();

  function openPotionCart(signal, runStep) {
    return runStep(async () => {
      const tab = await waitFor(signal, () => {
        const shop = shopWindow();
        return shop && visible('button[data-tab="buy"]', shop);
      }, 3000, 'ไม่พบแท็บ Buy ของลุงโกโก้', 150);
      if (!tab.classList.contains('on')) press(signal, tab, 'เปิดแท็บ Buy ไม่ได้');
      return waitFor(signal, () => shopCart() && shopPurchaseButton(), 3000,
        'ร้านยังไม่แสดงตะกร้าซื้อยา', 150);
    });
  }

  function shopCartMatches(order) {
    const cart = shopCart();
    if (!cart) return false;
    const rows = [...cart.querySelectorAll('[data-cid]')];
    return rows.length === order.length && order.every(potion => rows.some(row =>
      row.getAttribute('data-cid') === potion.key &&
      Number(row.querySelector('input')?.value) === potion.quantity &&
      readNumber(row.querySelector('.pr')?.textContent.trim()) === potion.quantity * potion.price));
  }

  const purchaseRejected = toast => /^Purchase failed\.\s*Please try again[.!]?$/i.test(toast?.textContent.trim() || '') ||
    /ซื้อไม่สำเร็จ/.test(toast?.textContent.trim() || '');

  function cartAlreadyPrepared(order) {
    if (shopCartMatches([])) return false;
    if (purchaseRejected(document.querySelector('#toast')) && shopCartMatches(order)) return true;
    throw new Error('ตะกร้าร้านไม่ว่างหรือยังอ่านไม่ได้ · ตรวจตะกร้าก่อนซื้อยา');
  }

  async function fillPotionCart(signal, order) {
    for (const { key, quantity, price } of order) {
      const shop = shopWindow();
      const add = shop && visible(`button[data-cart="${key}"]`, shop);
      if (!add || add.disabled || add.getAttribute('aria-disabled') === 'true') {
        throw new Error('ร้านยังไม่เปิดให้ใส่ยาในตะกร้า');
      }
      press(signal, add, 'ใส่ยาในตะกร้าไม่ได้');
      const numberField = () => {
        const cart = shopCart();
        return cart && visible(`input[data-inp="cart:${key}"]`, cart);
      };
      const input = await waitFor(signal, numberField, 3000, 'ไม่พบช่องจำนวนยาในตะกร้า', 100);
      if (Number(input.value) !== quantity) {
        input.focus({ preventScroll: true });
        input.value = String(quantity);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (input.isConnected) input.dispatchEvent(new Event('change', { bubbles: true }));
        if (input.isConnected) input.blur();
      }
      await waitFor(signal, () => {
        const current = numberField();
        const row = current?.closest(`[data-cid="${key}"]`);
        return Number(current?.value) === quantity &&
          readNumber(row?.querySelector('.pr')?.textContent.trim()) === price * quantity;
      }, 3000, 'จำนวนหรือราคายาในตะกร้าไม่ตรง · ตรวจตะกร้าก่อนซื้อ', 100);
    }
  }

  // เส้นทาง DOM: เกมอาจอัปเดตเหรียญก่อนหรือยาขึ้นตะกร้าก่อน ตรวจแบบค่อยผ่านเหมือน bridge
  // ยังคงต้องเห็นครบทั้งยา เหรียญ และตะกร้าว่าง ก่อนถือว่าเสร็จ — อาการเดียวห้ามจบ
  function domBuyProgress({ deliveredTotal, totalQuantity, spent, totalCost, cartEmpty }) {
    const haveDone = Number.isSafeInteger(deliveredTotal) && deliveredTotal >= totalQuantity;
    const coinDone = Number.isSafeInteger(spent) && spent >= totalCost;
    return { haveDone, coinDone, cartEmpty: cartEmpty === true, done: haveDone && coinDone && cartEmpty === true };
  }

  async function confirmPotionOrder(signal, order, totalCost, runStep) {
    const beforeCoins = shopCoins();
    const beforeStock = order.map(potionStock);
    if (beforeCoins === null || beforeStock.some(stock => stock === null)) {
      throw new Error('อ่านยอดยาและเหรียญก่อนยืนยันซื้อไม่ได้');
    }
    if (beforeCoins < totalCost) throw new Error(`เหรียญไม่พอซื้อยา · มี ${beforeCoins} ต้องใช้ ${totalCost}`);

    const totalQuantity = order.reduce((sum, potion) => sum + potion.quantity, 0);
    const message = 'เกมยังไม่ยืนยันยอดซื้อยา · ตรวจตะกร้าและกระเป๋า';
    const attemptLimit = autoRestartToggle.checked ? farmRetryLimit : 1;
    const toast = document.querySelector('#toast');
    let retryAt = null;
    let sent = 0;
    let received = 0;
    const observer = toast && new MutationObserver(() => {
      if (!purchaseRejected(toast)) {
        if (/(?:^Bought\s|ซื้อแล้ว|ซื้อสำเร็จ)/i.test(toast.textContent.trim())) retryAt = null;
        return;
      }
      retryAt = performance.now() + shopRetryDelayMs;
      say('เกมปฏิเสธการซื้อยา · กำลังตรวจยอดกับตะกร้า');
    });
    observer?.observe(toast, { childList: true, characterData: true, subtree: true });
    const send = pending => {
      const confirm = shopPurchaseButton();
      if (!confirm || confirm.disabled || confirm.getAttribute('aria-disabled') === 'true') {
        throw new Error('ร้านยังไม่ให้ยืนยันซื้อยา · ตรวจกระเป๋าและตะกร้า');
      }
      if (!shopCartMatches(pending)) throw new Error('สินค้าในตะกร้าเปลี่ยน · ตรวจตะกร้าก่อนซื้อยา');
      observer?.takeRecords();
      retryAt = null;
      sent++;
      press(signal, confirm, 'กดยืนยันซื้อยาไม่ได้');
    };

    try {
      say(`กำลังซื้อยา ${totalQuantity} ขวด · ${totalCost} เหรียญ`);
      send(order);
      while (true) {
        const result = await verifyGameAction(signal, runStep, () => {
          const balance = shopCoins();
          const stocks = order.map(potionStock);
          const delivered = stocks.map((stock, index) => stock === null ? null : stock - beforeStock[index]);
          const current = delivered.reduce((sum, value, index) =>
            sum + Math.min(order[index].quantity, Math.max(0, value ?? 0)), 0);
          // เกมอัปเดตยอดยากับเหรียญไม่พร้อมกัน: ใช้ domBuyProgress ตรวจแบบค่อยผ่าน
          // ต้องเห็นครบทั้งยา เหรียญลดครบ และตะกร้าว่าง ก่อนจบ อาการเดียวห้ามจบ
          const spentNow = balance !== null ? beforeCoins - balance : null;
          const progress = domBuyProgress({
            deliveredTotal: current, totalQuantity, spent: spentNow, totalCost,
            cartEmpty: shopCartMatches([]),
          });
          if (progress.done) return 'done';

          // Retry only after a fresh rejection and only for quantities still in the cart.
          if (retryAt !== null && performance.now() >= retryAt &&
              delivered.every((value, index) => value !== null && value >= 0 && value <= order[index].quantity)) {
            const pending = order.map((potion, index) => ({ ...potion, quantity: potion.quantity - delivered[index] }))
              .filter(potion => potion.quantity > 0);
            const spent = delivered.reduce((sum, count, index) => sum + count * order[index].price, 0);
            const confirm = shopPurchaseButton();
            if (balance === beforeCoins - spent && pending.length && shopCartMatches(pending) &&
                confirm && !confirm.disabled && confirm.getAttribute('aria-disabled') !== 'true') {
              return { pending, balance, stocks };
            }
          }
          if (current <= received) return false;
          received = current;
          say(`กำลังรับยา ${received}/${totalQuantity} ขวด`);
          return 'progress';
        }, 8000, message, 150, { protectFromDeath: true });
        if (result === 'done') return;
        if (result === 'progress') continue;
        if (shopCoins() !== result.balance || order.some((potion, index) => potionStock(potion) !== result.stocks[index])) continue;
        if (sent === attemptLimit) throw new Error('เกมปฏิเสธการซื้อยา · รายการที่ยังไม่สำเร็จอยู่ในตะกร้า');
        say(`เกมปฏิเสธรายการก่อนหน้า · ลองซื้อยอดค้าง ${sent + 1}/${attemptLimit}`);
        send(result.pending);
      }
    } catch (error) {
      if (retryAt !== null && error.message.startsWith(message)) {
        throw new Error('เกมปฏิเสธการซื้อยา · ยอดยา เหรียญ หรือตะกร้ายังยืนยันไม่ได้');
      }
      throw error;
    } finally {
      observer?.disconnect();
    }
  }

  async function ensureCocoForBuy(signal, runStep) {
    let state = campState();
    if (state && state.shop && state.shop.canStock) return true;
    const walked = campBridge({ action: 'walk-shop' });
    if (walked && walked.ok) {
      await runStep(() => waitFor(signal, () => {
        const current = campState();
        return current && current.shop && current.shop.canStock;
      }, 60000, 'ยังเดินไปถึงร้านลุงโกโก้ไม่ได้', 300));
      return true;
    }
    // ไม่มี Travel ในเวอร์ชันเกม: ใช้ปุ่มเดินไปหาลุงโกโก้เดิม
    await runStep(() => openUncleCocoShop(signal));
    state = campState();
    return !!(state && state.shop && state.shop.canStock);
  }

  // ยืนยันการซื้อผ่าน bridge: เกมอัปเดตยอดยากับยอดเหรียญไม่พร้อมกันเสมอ
  // บางรอบเห็นเหรียญลดก่อนยาขึ้น บางรอบยาขึ้นก่อนเหรียญลด
  // จึงถือว่าผ่านเมื่อเห็นอาการใดอาการหนึ่งชัด แล้วรอยืนยันอีกอาการต่อ
  // อาการชัดของยา: ยาเพิ่มครบจำนวนที่ซื้อ — เหรียญแค่น้อยลงเฉย ๆ ไม่พอถือว่าซื้อสำเร็จ
  // อาการชัดของเหรียญ: เหรียญลดครบราคาที่ซื้อ — ยาเพิ่มแค่นิดเดียวไม่พอ
  // เงื่อนไขสุดท้ายที่เก็บไว้: ต้องเห็นอีกอาการครบภายในเวลารอ ไม่ซื้อซ้ำถ้ายังไม่แน่ใจ
  const BUY_CONFIRM_WAIT_MS = 30000;
  const BUY_CONFIRM_POLL_MS = 250;
  function buyDelivered(have, beforeHave) {
    return Number.isSafeInteger(have) && Number.isSafeInteger(beforeHave) ? have - beforeHave : null;
  }
  function buyCoinSpent(coins, beforeCoins) {
    return Number.isSafeInteger(coins) && Number.isSafeInteger(beforeCoins) ? beforeCoins - coins : null;
  }
  function buyConfirmState({ have, beforeHave, chunk, coins, beforeCoins, cost }) {
    const delivered = buyDelivered(have, beforeHave);
    const spent = buyCoinSpent(coins, beforeCoins);
    const haveDone = delivered !== null && delivered >= chunk;
    const coinDone = spent !== null && spent >= cost;
    return { delivered, spent, haveDone, coinDone, done: haveDone && coinDone };
  }

  async function buyPotionsViaCampBridge(signal, order, runStep) {
    const state = campState();
    if (!state || !state.shop || !state.shop.api) return false;
    const totalCost = order.reduce((sum, potion) => {
      const item = state.shop.potions.find(q => q.id === potion.key);
      const room = Math.max(0, 9999 - (item ? item.have : 0));
      return sum + potion.price * Math.min(potion.quantity, room);
    }, 0);
    if (!Number.isSafeInteger(totalCost) || totalCost > state.coins) {
      throw new Error(`เหรียญไม่พอซื้อยา · มี ${state.coins} ต้องใช้ ${totalCost}`);
    }
    let current = state;
    for (const potion of order) {
      let remaining = potion.quantity;
      await jitterPause(signal, 800, 2000);
      while (remaining > 0) {
        const before = current.shop.potions.find(q => q.id === potion.key);
        const beforeHave = before ? before.have : 0;
        // เกมเก็บยาสูงสุด 9999 ขวดต่อชนิด · ไม่ซื้อเกินช่องเก็บจนเหรียญหาย
        const room = Math.max(0, 9999 - beforeHave);
        if (room === 0) break;
        const chunk = Math.min(remaining, current.shop.buyMax || 100, room);
        const beforeCoins = current.coins;
        let answer = null;
        for (let attempt = 0; attempt < 60; attempt++) {
          answer = campBridge({ action: 'buy', id: potion.key, n: chunk });
          if (answer && answer.ok) break;
          if (!answer || !answer.busy) break;
          await new Promise(resolve => setTimeout(resolve, 250));
          current = campState() || current;
        }
        if (!answer || !answer.ok) {
          throw new Error(answer && answer.message ? answer.message : 'เกมไม่รับคำสั่งซื้อยา');
        }
        // รอแบบค่อยผ่าน: เห็นอาการใดอาการหนึ่งชัดก่อนให้รออีกอาการต่อ ห้ามซื้อซ้ำระหว่างรอ
        // ถ้าเห็นอาการหนึ่งแล้วอีกอาการไม่ครบในเวลารอ ให้หยุดด้วยข้อความเดิม ไม่กดซื้อซ้ำ
        const cost = potion.price * chunk;
        let sawHave = false;
        let sawCoins = false;
        const confirmed = await waitFor(signal, () => {
          const now = campState();
          if (!now || !now.shop) return false;
          const q = now.shop.potions.find(x => x.id === potion.key);
          if (!q) return false;
          const s = buyConfirmState({
            have: q.have, beforeHave, chunk, coins: now.coins, beforeCoins, cost,
          });
          if (s.haveDone) sawHave = true;
          if (s.coinDone) sawCoins = true;
          if (!sawHave && !sawCoins) return false;
          if (s.done) return true;
          say('เกมยืนยันบางส่วน · ยา +' + (s.delivered ?? '?') + '/' + chunk +
            ' · เหรียญลด ' + (s.spent ?? '?') + '/' + cost + ' · กำลังรอให้ครบ');
          return false;
        }, BUY_CONFIRM_WAIT_MS, 'เกมยังไม่ยืนยันยอดซื้อยา · ตรวจตะกร้าและกระเป๋า', BUY_CONFIRM_POLL_MS);
        if (!confirmed) throw new Error('เกมยังไม่ยืนยันยอดซื้อยา · ตรวจตะกร้าและกระเป๋า');
        current = campState() || current;
        remaining -= chunk;
        if (remaining > 0) await jitterPause(signal, 800, 2000);
      }
    }
    const low = order.find(potion => {
      const q = current.shop.potions.find(x => x.id === potion.key);
      return !q || q.have <= potion.threshold;
    });
    if (low) return `ซื้อแล้วแต่${farmPotions[low.index]} ${low.size} ยังไม่เกินเกณฑ์ · หยุดที่ค่าย`;
    if ((weight() ?? 0) >= activeSellAt()) return `ซื้อยาแล้ว · กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% กรุณาจัดการของ`;
    say('ซื้อยาแล้ว');
    return undefined;
  }

  async function buyPotionsAtCamp(signal, { potions }, shouldSell, runStep) {
    checkAlive();
    if (potions.some(potion => potion.quantity > shopQuantityLimit)) {
      throw new Error('ร้านรับจำนวนซื้อได้ไม่เกิน ' + shopQuantityLimit + ' ขวดต่อชนิด · ตรวจการตั้งค่าเติมยา');
    }
    potions = jitteredPotionOrder(potions);
    dismissFarmReport(signal);
    say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อซื้อยา');
    await jitterPause(signal, 3000, 8000);
    // หยุด AUTO ก่อนเปิดแผนที่วาร์ป · เดิมวาร์ปก่อนแล้วหยุด AUTO
    // ระหว่างวาร์ป AUTO ยังเดินต่อและอาจกดปุ่มผิดจังหวะ (log 22:31)
    await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนซื้อยา');
    await warpToForestCamp(signal, { runStep });
    await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนซื้อยา');
    // หน้าขายอุปกรณ์ค้างอยู่จะบังหน้าร้าน/ตะกร้า จนยืนยันยอดซื้อไม่ได้ (log 20:32)
    if (equipSaleWindowKeys.some(gameWindow)) await dismissEquipSaleWindows(signal);
    const bridgeReady = campState();
    if (bridgeReady && bridgeReady.shop && bridgeReady.shop.api) {
      let clearHeavyBag = null;
      // ติ๊กขายอุปกรณ์/ฝากอุปกรณ์ไว้: ทุกทริปซื้อยาต้องขายของที่ร้านก่อน
      // ต่อให้ไม่ได้ติ๊กขายวัสดุไว้ ก็ต้องแวะร้านเพื่อให้ขาย/ฝากอุปกรณ์ได้ทุกครั้ง
      const shopTrip = sellToggle.checked || sellEquipToggle.checked || depositEquipToggle.checked || depositMaterialsToggle.checked;
      if (shopTrip) {
        say('กำลังเดินไปร้านลุงโกโก้เพื่อขายของก่อนซื้อยา');
        await runStep(() => openUncleCocoShop(signal));
        // ติ๊กแค่อุปกรณ์ (ไม่ติ๊กขายวัสดุ): เข้าร้านแล้วห้ามขายวัสดุและห้ามฝากวัสดุ
        clearHeavyBag = await sellMaterials(signal, runStep, { forPurchase: true, sellMaterialsToo: sellToggle.checked });
      } else {
        await ensureCocoForBuy(signal, runStep);
      }
      if (shopTrip && !(campState()?.shop?.canStock)) await ensureCocoForBuy(signal, runStep);
      const current = campState();
      if (!current || !current.shop || !current.shop.canStock) {
        throw new Error('ยังอยู่ไกลร้านลุงโกโก้ · ตรวจว่าตัวละครเดินถึงร้านแล้ว');
      }
      const order = potions.map(potion => {
        const key = potionShopKey(potion);
        const item = current.shop.potions.find(q => q.id === key);
        if (!item || !(item.price > 0)) {
          throw new Error(`อ่านราคาซื้อ${farmPotions[potion.index]} ${potion.size} จากเกมไม่ได้`);
        }
        return { ...potion, key, price: item.price };
      });
      let result = await buyPotionsViaCampBridge(signal, order, runStep);
      // ซื้อเพิ่มแล้วยังหนักเกินและติ๊กขาย/ฝากไว้: ล้างซ้ำก่อนยอมหยุด (bridge คืนข้อความหยุดเองเมื่อหนักเกิน)
      const heavyAfterBuy = (weight() ?? 0) >= activeSellAt();
      const stoppedHeavy = typeof result === 'string' && /กระเป๋าถึง/.test(result);
      if (clearHeavyBag && heavyAfterBuy && (stoppedHeavy || !result) &&
          (sellEquipToggle.checked || depositEquipToggle.checked)) {
        say('ซื้อยาแล้วยังหนักเกิน · กำลังลองล้างกระเป๋าอีกครั้ง');
        await clearHeavyBag().catch(() => {});
        if (stoppedHeavy && (weight() ?? 0) < activeSellAt()) result = undefined;
      }
      await dismissSaleWindows(signal);
      if (stoppedHeavy && (weight() ?? 0) >= activeSellAt()) return result;
      if (!result && (weight() ?? 0) >= activeSellAt()) {
        return `ซื้อยาแล้ว · กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% กรุณาจัดการของ`;
      }
      return result;
    }
    say('กำลังเดินไปร้านลุงโกโก้เพื่อซื้อยา');
    await runStep(() => openUncleCocoShop(signal));
    await openPotionCart(signal, runStep);
    const shop = shopWindow();
    const order = potions.map(potion => {
      const key = potionShopKey(potion);
      const price = readNumber(shop?.querySelector(`[data-row="${key}"] .pr`)?.textContent.trim());
      if (!price) throw new Error(`อ่านราคาซื้อ${farmPotions[potion.index]} ${potion.size} ไม่ได้`);
      return { ...potion, key, price };
    });
    let clearHeavyBag = null;
    const shopTrip = sellToggle.checked || sellEquipToggle.checked || depositEquipToggle.checked || depositMaterialsToggle.checked;
    if (shopTrip) {
      cartAlreadyPrepared(order);
      clearHeavyBag = await sellMaterials(signal, runStep, { forPurchase: true, sellMaterialsToo: sellToggle.checked });
      await openPotionCart(signal, runStep);
    }
    const prepared = cartAlreadyPrepared(order);
    const totalCost = order.reduce((sum, potion) => sum + potion.price * potion.quantity, 0);
    const coins = shopCoins();
    if (coins === null) throw new Error('อ่านยอดเหรียญหลังเข้าร้านไม่ได้');
    if (!Number.isSafeInteger(totalCost) || totalCost > coins) {
      throw new Error(`เหรียญไม่พอซื้อยา · มี ${coins} ต้องใช้ ${totalCost}`);
    }

    if (!prepared) {
      await jitterPause(signal, 800, 2000);
      await fillPotionCart(signal, order);
    }
    await jitterPause(signal, 800, 2000);
    await confirmPotionOrder(signal, order, totalCost, runStep);

    await dismissSaleWindows(signal);
    // ซื้อเพิ่มแล้วยังหนักเกินและติ๊กขาย/ฝากไว้: ล้างซ้ำก่อนยอมหยุด (เส้นทาง DOM)
    if (clearHeavyBag && (weight() ?? 0) >= activeSellAt() &&
        (sellEquipToggle.checked || depositEquipToggle.checked)) {
      say('ซื้อยาแล้วยังหนักเกิน · กำลังลองล้างกระเป๋าอีกครั้ง');
      await clearHeavyBag().catch(() => {});
    }
    if ((weight() ?? 0) >= activeSellAt()) return `ซื้อยาแล้ว · กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% กรุณาจัดการของ`;
    const low = potions.find(potion => (potionStock(potion) ?? -1) <= potion.threshold);
    if (low) return `ซื้อแล้วแต่${farmPotions[low.index]} ${low.size} ยังไม่เกินเกณฑ์ · หยุดที่ค่าย`;
    say('ซื้อยาแล้ว');
  }

  async function farm(signal, destination, shouldSell) {
    const spot = savedFarmSpot(destination);
    const runStep = farmStepRunner(signal);
    let revivedAt = null;
    const revive = async message => {
      await respawn(signal, message, runStep, { retryClick: true });
      revivedAt = performance.now();
    };
    const buyingPotions = restockMethod === 'buy';
    const counts = farmPotions.map(() => ({ badge: null, text: '' }));
    const potionShortage = () => {
      const empty = farmPotions.filter((_, index) => {
        const entry = counts[index];
        const badge = visible(`#sq button[data-a="pot${index + 1}"] [data-f="n"]`);
        if (badge) entry.badge = badge;
        const text = entry.badge?.textContent.trim();
        if (/^\d+(?:,\d{3})*$/.test(text || '')) entry.text = text;
        return entry.text === '0';
      });
      return empty.length ? empty.join('และ') + 'หมด' : '';
    };
    let handledWarning = false;
    let retryRepair = false;
    let salePending = false;
    let restockedForSale = false;
    let recheckShopOnReturn = false;
    let reopenAutoPanel = false;
    let nextLowWarpAt = 0;
    let bossEscapeState = null; // { spare, bossMap, bossId, since }
    let nextBossEscapeAt = 0; // เวลาเย็นตัวหลังหนีไม่สำเร็จ กันวนวาร์ปหนีซ้ำตอนบอสยังอยู่ในสแน็ปช็อต
    const bossEscapeEnabled = () => bossEscapeToggle.checked && Boolean(readBossEscapeMap());
    // ฟาร์มที่แมพสำรองต่อ: วาร์ปไปแมพที่เลือก (ต้องวาร์ปตรงได้ ไม่ใช่ดัน) แล้วเปิด AUTO
    const travelToBossEscape = async (spareName) => {
      const spare = maps.get(spareName);
      if (!spare) throw new Error('แมพสำรองหนีบอสไม่มีในรายการแมพ · โหลดแมพก่อน');
      if (autoOn()) press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
      say('เจอบอสเกิด · หนีไปแมพสำรอง ' + mapLabel(spareName) + ' · แชนแนลเดิม');
      maps.set(spareName, spare);
      const warpPlan = farmWarpToggle.checked ? { revivedAt: null, sent: false } : null;
      await runStep(() => travel(signal, spareName, null, warpPlan, null));
      const spareId = spare.path?.at(-1);
      const live = farmSpotGame('read');
      if (!spareId) throw new Error('แมพสำรองไม่มีรหัสแมพจริง · โหลดแมพก่อน');
      if (!live?.map) throw new Error('ยังยืนยันแมพปัจจุบันไม่ได้หลังวาร์ปหนีบอส');
      if (live.map !== spareId) throw new Error('ยังไม่ถึงแมพสำรอง · อยู่ ' + live.map);
      if (!autoOn()) await runStep(() => startFarming(signal, null, null));
      say('กำลังฟาร์มที่แมพสำรอง ' + mapLabel(spareName) + ' · รอกลับจุดเดิมเมื่อบอสหมดเวลา');
    };
    const checkFarmNeeds = () => {
      const health = healthRatio({ hudOnly: true });
      if (health === 0) throw new CharacterDown('ตัวละครล้ม');
      if (lowWarpEnabled && autoOn() && health !== null && health > 0 && health <= activeLowWarpAt() &&
          performance.now() >= nextLowWarpAt) {
        throw new LowHpWarp();
      }
      checkAlive();
      // หนีบอสตอนฟาร์ม: เห็นบอสมีชีวิตในแมพนี้ขณะ AUTO เปิดอยู่ -> หยุด AUTO แล้วโยนไปขั้นหนี
      // เงื่อนไขต้องครบ: ติ๊กไว้ เลือกแมพสำรองแล้ว อยู่แมพฟาร์มหลัก (ไม่ใช่แมพสำรองเอง) และ AUTO เปิดจริง
      if (bossEscapeEnabled() && autoOn() && !bossEscapeState &&
          performance.now() >= nextBossEscapeAt) {
        const spareName = readBossEscapeMap();
        const spareId = maps.get(spareName)?.path?.at(-1);
        const live = farmSpotGame('read');
        const hereId = live?.map || null;
        if (spareName && hereId && hereId !== spareId) {
          const boss = liveBossHere();
          // boss.map ต้องตรงแมพปัจจุบันเท่านั้น: ถ้าสแน็ปช็อตยังเป็นของแมพเดิมจะ map ไม่ตรงและไม่หนี
          if (boss && boss.map === hereId) throw new BossEscapeNeeded(boss);
        }
      }
      salePending ||= sellToggle.checked && ((weight() ?? 0) >= activeSellAt() || Boolean(weightPrompt()));
      const shortage = potionShortage();
      if (restockEnabled) {
        const checkBeforeSale = !buyingPotions && salePending && !restockedForSale;
        const settings = buyingPotions ? purchaseSettings : restockSettings;
        const potions = settings.map((potion, index) => ({ ...potion, index })).filter(potion => {
          if (potion.size === 'off') return false;
          const stock = potionStock(potion);
          return stock !== null && (stock <= potion.threshold ||
            (checkBeforeSale && stock < minimumPotionsBeforeSale));
        });
        if (potions.length) throw new RestockRequested(potions, shortage);
      }
      if (shortage) throw new PotionsEmpty(shortage);
      const warning = autoRepairToggle.checked && weaponRepairWarning();
      if (!warning) handledWarning = false;
      if (retryRepair || (warning && !handledWarning)) {
        handledWarning = true;
        throw new RepairRequested();
      }
    };
    const healBeforeAuto = travelHealPoll(signal);
    const assistBeforeAuto = () => {
      checkFarmNeeds();
      healBeforeAuto();
    };

    async function ensureFarmAuto(arrivalZone, onPoll = assistBeforeAuto) {
      checkFarmNeeds();
      // วาร์ป UI ใหม่เพิ่งเปลี่ยน: ชื่อโซนในหัว HUD ยังเป็นโซนเก่าชั่วคราว และ map id จริง
      // อาจยังมาไม่ทันจังหวะแรกที่เช็กหลัง travel จบ ถ้าตีว่า "ยังไม่ถึง" ทันทีจะคืน false
      // เงียบ ๆ แล้วลูปหลัก continue -> วนวาร์ป/เดินทางใหม่ ไม่เปิดหน้าต่าง AUTO เลย
      // ให้รอ map id ตรงปลายทางสูงสุด 8 วินาทีก่อนตัดสิน (ยกเว้นมีจุดปักหมุด ซึ่งตรวจแยกอยู่แล้ว)
      const targetMapId = maps.get(destination)?.path?.at(-1);
      const readArrivedByMapId = () => {
        const liveMapId = farmSpotGame('read')?.map;
        if (!targetMapId || typeof liveMapId !== 'string' || !liveMapId) return null;
        return liveMapId === targetMapId;
      };
      if (!spot && readArrivedByMapId() !== true && targetMapId) {
        try {
          await runStep(() => waitFor(signal, () => readArrivedByMapId() === true, 8000,
            'ยังยืนยันแมพปลายทางไม่ได้', 200, false, onPoll), { confirmationOnly: true });
        } catch {
          // ไม่ตรงหรืออ่านไม่ได้เลย ให้โซนเดิมตัดสินต่อตามโค้ดด้านล่าง ไม่เงียบข้าม AUTO
        }
      }
      const zone = currentZone();
      if (readArrivedByMapId() === false) return false;
      if (readArrivedByMapId() !== true && !spot && zone && zone !== arrivalZone && !atDestination(destination)) return false;

      if (autoOn() || reopenAutoPanel) {
        closeWindow(signal, 'auto');
        await waitFor(signal, () => !autoWindow(), 2500, 'ปิดหน้าต่าง Auto Farm ไม่สำเร็จ');
      }
      if (spot && autoOn()) {
        press(signal, hudAuto(), 'หยุด AUTO เพื่อกลับจุดฟาร์มไม่ได้');
        await waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด AUTO ก่อนเดินเข้าจุด', 150, false, onPoll);
      }
      if (!autoOn()) {
        reopenAutoPanel = autoRestartToggle.checked;
        if (spot) await walkToSavedFarmSpot(signal, spot, onPoll);
        say('ถึง ' + mapLabel(destination) + ' แล้ว · กำลังเปิด AUTO');
        await startFarming(signal, onPoll, spot);
        say('กำลังฟาร์มที่ ' + mapLabel(destination) + (spot ? ' · จุดที่บันทึก' : ''));
      }
      reopenAutoPanel = false;
      return true;
    }

    while (!signal.aborted) {
      try {
        checkFarmNeeds();
        await runStep(() => waitFor(signal, () => hudAuto() && weight() !== null, 3500,
          'กรุณาเข้าเล่นด้วยตัวละครและใช้หน้าจอเกมแบบเดิม'));
        checkFarmNeeds();
        if (salePending || weight() >= activeSellAt() || weightPrompt()) {
          if (!sellToggle.checked) throw new Error(`กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% ระบบรอให้คุณจัดการของ`);
          await sellMaterials(signal, runStep, { warpBeforeSale: true, onTravelPoll: healBeforeAuto });
          salePending = restockedForSale = false;
          recheckShopOnReturn = true;
        } else {
          closeShopWindows(signal);
        }
        if (repairAll()) await runStep(() => dismissRepairWindow(signal));
        const warpPlan = farmWarpToggle.checked ? { revivedAt, sent: false } : null;
        await runStep(() => travel(signal, destination, assistBeforeAuto, warpPlan, spot));
        revivedAt = null;
        checkFarmNeeds();
        if (repairAll()) await runStep(() => dismissRepairWindow(signal));
        const arrivalZone = currentZone();
        {
          const targetId = maps.get(destination)?.path?.at(-1);
          const liveId = farmSpotGame('read')?.map;
          if (targetId && liveId === targetId) {
            say('map id ตรงปลายทาง · ถึง ' + mapLabel(destination) + ' แล้ว · กำลังเปิด AUTO');
          }
        }
        // Loading a new area can reopen the game map even after AUTO is on.
        const closeArrivalMap = watchFarmMap(signal, 10000);
        closeArrivalMap();
        if (!await runStep(() => ensureFarmAuto(arrivalZone, () => {
          assistBeforeAuto();
          closeArrivalMap();
        }))) continue;
        closeArrivalMap();
        if (recheckShopOnReturn) {
          recheckShopOnReturn = false;
          if (shopWindowKeys.some(gameWindow)) await dismissSaleWindows(signal);
        }
        say('กำลังฟาร์มที่ ' + mapLabel(destination) + (spot ? ' · จุดที่บันทึก' : ''));
        const recordLoot = event => recordFarmLoot(event, signal, destination);
        document.addEventListener('nightcamp-helper:farm-loot', recordLoot);
        document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-loot-listen', { detail: true }));
        try {
          await farmUntilHeavy(signal, checkFarmNeeds, ensureFarmAuto, healBeforeAuto, closeArrivalMap);
        } finally {
          document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-loot-listen', { detail: false }));
          document.removeEventListener('nightcamp-helper:farm-loot', recordLoot);
        }
      } catch (error) {
        if (signal.aborted) throw error;
        if (error instanceof LowHpWarp) {
          try {
            if (autoOn()) press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
            const before = healthRatio({ hudOnly: true });
            say(`HP ${before === null ? 'ต่ำ' : Math.round(before * 100) + '%'} · วาร์ปกลับค่ายก่อนตาย`);
            await runStep(() => warpToForestCamp(signal, { runStep }));
            const healTarget = Math.min(0.9, activeLowWarpAt() + 0.2);
            for (let attempt = 0; attempt < 12 && !signal.aborted; attempt++) {
              const hp = healthRatio({ hudOnly: true });
              if (hp !== null && hp > healTarget) break;
              if (hp !== null && !useTravelPotion(signal, 1)) break;
              await new Promise(resolve => setTimeout(resolve, 900));
            }
            const healed = healthRatio({ hudOnly: true });
            if (healed === null || (healed > 0 && healed <= healTarget)) {
              throw new Error('วาร์ปหนีแล้วแต่ยังฟื้น HP ไม่พอ · หยุดที่ค่าย');
            }
            nextLowWarpAt = performance.now() + 30000;
            say('ฟื้น HP แล้ว · กลับไปฟาร์มต่อ');
          } catch (lowError) {
            if (!(lowError instanceof CharacterDown) || signal.aborted) throw lowError;
            await revive('HP ต่ำ · กลับไปฟาร์มต่อ');
            nextLowWarpAt = performance.now() + 30000;
          }
          continue;
        }
        if (error instanceof RestockRequested) {
          try {
            const stopped = buyingPotions
              ? await buyPotionsAtCamp(signal, error, sellToggle.checked, runStep)
              : await restockAtCamp(signal, error, potionShortage, runStep);
            if (stopped) return stopped;
            if (buyingPotions) {
              salePending = restockedForSale = false;
              recheckShopOnReturn = true;
              const stillEmpty = potionShortage();
              if (stillEmpty) return stillEmpty + 'ในช่องลัด · หยุดที่ค่าย';
            } else {
              restockedForSale = salePending;
            }
          } catch (restockError) {
            if (!(restockError instanceof CharacterDown) || signal.aborted) throw restockError;
            await revive('กำลังกลับค่ายเพื่อเติมยา');
          }
          continue;
        }
        if (error instanceof BossEscapeNeeded) {
          if (bossEscapeState) { bossEscapeState = null; continue; }
          const spareName = readBossEscapeMap();
          const bossId = error.boss?.id ?? null;
          bossEscapeState = { spare: spareName, bossMap: destination, bossId, since: performance.now() };
          try {
            await travelToBossEscape(spareName);
          } catch (escapeError) {
            bossEscapeState = null;
            if (signal.aborted) throw escapeError;
            // หนีไม่สำเร็จ: ห้ามลองหนีซ้ำทันทีตอนบอสยังอยู่ใกล้ตัว รอ 60 วินาทีแล้วระบบฟาร์มปกติจัดการต่อ
            nextBossEscapeAt = performance.now() + 60000;
            say('หนีบอสไปแมพสำรองไม่สำเร็จ · ' + (escapeError?.message || escapeError) + ' · กลับไปฟาร์มต่อที่จุดเดิม');
            continue;
          }
          // ฟาร์มที่แมพสำรองระหว่างรอ: อยู่แมพสำรองเช็กบอสแมพเดิมไม่ได้ (ข้อมูลมอนเป็นของแมพนี้)
          // จึงรอด้วยเวลาเป็นหลักครบรอบเกิดบอส 480 วินาที แล้วกลับจุดเดิม ไม่จอดค่าย
          // ระหว่างรอ ถ้าเลือดต่ำ/ตาย/ยาใกล้หมด ให้ข้อผิดพลาดหลุดกลับวงหลักจัดการเหมือนฟาร์มปกติ
          // (checkFarmNeeds กันโยนหนีซ้ำเองด้วย bossEscapeState ที่ตั้งอยู่)
          const bossTimeoutMs = 8 * 60 * 1000;
          try {
            while (!signal.aborted && performance.now() - bossEscapeState.since < bossTimeoutMs) {
              await new Promise(resolve => setTimeout(resolve, 5000));
              if (signal.aborted) break;
              checkFarmNeeds();
            }
          } catch (waitError) {
            bossEscapeState = null;
            if (waitError instanceof BossEscapeNeeded) continue;
            // ระหว่างรอที่แมพสำรองเลือดต่ำ/ตาย/ยาหมด: ส่งกลับวงหลักจัดการแบบเดิม
            nextBossEscapeAt = performance.now() + 60000;
            throw waitError;
          }
          bossEscapeState = null;
          nextBossEscapeAt = performance.now() + 60000;
          say('บอสหมดเวลาแล้ว · กลับไปฟาร์มที่จุดเดิม');
          continue;
        }
        if (error instanceof PotionsEmpty) return escapeToCamp(signal, error.message, revive);
        if (error instanceof RepairRequested) {
          retryRepair = false;
          try {
            // ขายของที่ค้างอยู่ก่อนในทริปเดียวกัน จะได้ไม่ต้องวาร์ปกลับค่ายสองรอบ
            if (sellToggle.checked && (salePending || (weight() ?? 0) >= activeSellAt())) {
              await sellMaterials(signal, runStep, { warpBeforeSale: true, onTravelPoll: healBeforeAuto });
              salePending = restockedForSale = false;
              recheckShopOnReturn = true;
            }
            await repairAtCamp(signal, runStep);
          } catch (repairError) {
            if (!(repairError instanceof CharacterDown) || signal.aborted) throw repairError;
            await revive('กำลังกลับไปซ่อมก่อนฟาร์มต่อ');
            retryRepair = true;
          }
          continue;
        }
        if (!(error instanceof CharacterDown)) throw error;
        await revive('กำลังกลับไปฟาร์มที่ ' + destination);
      }
    }
    return 'หยุดแล้ว';
  }

  async function farmUntilHeavy(signal, checkFarmNeeds, ensureFarmAuto, healBeforeAuto, closeArrivalMap) {
    let lastFarmZone = currentZone();
    let resumeAt;
    let lastRetryAt = -Infinity;
    while (!signal.aborted) {
      await new Promise(resolve => setTimeout(resolve, 200));
      if (signal.aborted) return;
      dismissFarmReport(signal);
      checkFarmNeeds();
      closeArrivalMap();
      if ((weight() ?? 0) >= activeSellAt() || weightPrompt()) {
        if (autoOn()) press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
        startedAuto = false;
        return;
      }
      // The HUD zone may change while AUTO stays within the selected map.
      if (autoOn()) {
        lastFarmZone = currentZone() || lastFarmZone;
        resumeAt = undefined;
        continue;
      }

      const now = performance.now();
      if (resumeAt === undefined) {
        resumeAt = Math.max(now + 1200, lastRetryAt + 10000);
        say('เกมหยุด AUTO · กำลังกู้การฟาร์ม');
      }
      healBeforeAuto();
      const zone = currentZone();
      // The defeat screen can appear after the HUD has already reached zero HP.
      if (now < resumeAt || !hudAuto() || !zone || weight() === null || healthRatio({ hudOnly: true }) === 0) continue;

      dismissFarmReport(signal);
      lastRetryAt = now;
      resumeAt = now + 10000;
      try {
        if (!await ensureFarmAuto(lastFarmZone)) return;
      } catch (error) {
        if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
        say('เกมหยุด AUTO · ' + error.message + ' · กำลังรอลองใหม่');
      }
    }
  }

  const questTracker = () => visible('#sq [data-f="wk"]');
  const storySceneWindow = () => visible('#sq [data-sq="story"]');
  const questRewardWindow = () => visible('#sq [data-sq="questdone"]');
  const questRewardButton = () => {
    const panel = questRewardWindow();
    return panel && (visible('button[data-a="ok"]', panel) ||
      gameButton(/^(?:Claim Reward|รับรางวัล)$/i, panel));
  };
  const questInterruption = () => storySceneWindow() || questRewardButton();
  const questEvent = () => questInterruption() || storyStep();
  const nativeStoryAuto = () => autoOn() &&
    /AUTO/i.test(visible('#sq [data-f="afs"]')?.innerText.trim() || '');
  const statusWindow = () => visible('#sq [data-sq="status"]');
  const statObjective = /\b(?:spend|allocate|assign)\s+(?:\d+\s+)?(?:stat|attribute)\s+points?\b|(?:แจก|ลง|เพิ่ม|ใช้|อัป|อัพ)\s*(?:\d+\s*)?(?:แต้มสเตตัส|แต้มค่าสถานะ|สเตตัส|ค่าสถานะ|แต้ม)/i;
  const campWarpObjective = /^(?:Step\s*\d+\s*:\s*)?Warp\s+(?:back\s+)?to\s+(?:Forest\s+)?Camp\b|วาร์ป(?:กลับ|ไป|มายัง)?(?:ที่)?ค่าย/i;

  function storyStep() {
    const tracker = questTracker();
    const row = tracker && visible('div[data-a="w-step"]', tracker);
    if (!row) return null;
    const badge = visible('span[data-a="w-step"]', row);
    const [heading, ...body] = row.innerText.trim().split('\n');
    const action = badge?.innerText.trim() || '';
    const name = heading.startsWith(action) ? heading.slice(action.length).trim() : heading.trim();
    const objective = body.join(' ').trim();
    return { button: badge || row, name, objective, key: `${name}\n${objective}` };
  }

  async function advanceStoryScene(signal) {
    const scenePage = panel => {
      const count = panel.querySelector('[data-f="count"]')?.textContent.trim();
      const title = panel.querySelector('[data-f="title"]')?.textContent.trim();
      return count ? `${title}\n${count}` : panel.innerText.trim();
    };
    const ready = await waitFor(signal, () => {
      const panel = storySceneWindow();
      if (!panel) return true;
      const next = visible('button[data-c="next"]:enabled', panel);
      return next && /^(Next|Continue|ต่อไป|ถัดไป|ดำเนินต่อ|ดำเนินการต่อ)$/i.test(next.innerText.trim()) && { panel, next };
    }, 4000, 'ฉากเนื้อเรื่องรอปุ่ม Next หรือ Continue', 100);
    if (ready === true) return;
    const page = scenePage(ready.panel);
    const title = ready.panel.querySelector('[data-f="title"]')?.textContent.trim();
    say('กำลังผ่านฉากเนื้อเรื่อง' + (title ? ' · ' + title : ''));
    press(signal, ready.next, 'กดไปหน้าถัดไปของฉากไม่ได้');
    await waitFor(signal, () => {
      const panel = storySceneWindow();
      return !panel || scenePage(panel) !== page;
    }, 4500, 'ฉากเนื้อเรื่องยังไม่เปลี่ยนหน้า' + (title ? ' · ' + title : ''), 100);
  }

  function readQuestStats() {
    const panel = statusWindow();
    if (!panel) return null;
    const fields = ['[data-f="left"]', '[data-k="str"] .v', '[data-k="agi"] .v'];
    const values = fields.map(selector => visible(selector, panel)?.textContent.trim());
    if (!values.every(value => /^\d+$/.test(value || ''))) return null;
    const [left, str, agi] = values.map(Number);
    return { left, str, agi };
  }

  async function assignQuestStats(signal, step) {
    if (autoOn()) {
      press(signal, hudAuto(), 'หยุด Quest AUTO ก่อนแจกแต้มไม่ได้');
      await waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด Quest AUTO');
    }
    say(step.name + ' · กำลังรีเซ็ตและแจกแต้ม STR ก่อน AGI');

    if (!statusWindow()) press(signal, visible('#sq [data-a="C"]'), 'ไม่พบปุ่ม Status (C)');
    const panel = await waitFor(signal, statusWindow, 2500, 'เปิด Status ไม่สำเร็จ');
    if (!visible('button[data-tab="stats"]', panel)) {
      press(signal, visible('button[data-sqb="fold"]', panel), 'ขยายหน้าต่าง Status ไม่ได้');
    }
    if (!readQuestStats()) {
      press(signal, visible('button[data-tab="stats"]', panel), 'เปิดแท็บ Stat ไม่ได้');
    }
    const beforeReset = await waitFor(signal, readQuestStats, 2500, 'อ่าน STR, AGI หรือ Points Left ไม่ได้');
    if (storyStep()?.key !== step.key) return;

    const resetPanel = statusWindow();
    // The status window offers "Reset Stats" / "คืนแต้มทั้งหมด"; the data-reset hook marks it in both builds.
    const reset = visible('button[data-reset="1"]', resetPanel) ||
      gameButton(/^(?:Reset Stats|คืนแต้มทั้งหมด)/i, resetPanel);
    press(signal, reset, 'ไม่พบปุ่ม Reset Stats ที่ใช้งานได้');
    let stats = await waitFor(signal, () => {
      const current = readQuestStats();
      return current && (current.left > beforeReset.left || current.str < beforeReset.str ||
        current.agi < beforeReset.agi) && current;
    }, 8000, 'ยังยืนยันการรีเซ็ตไม่ได้ · ตรวจหน้า Status', 100);
    let spent = false;
    for (const stat of ['str', 'agi']) {
      while (stats.left > 0) {
        const currentPanel = statusWindow();
        const plus = currentPanel && visible(`button[data-plus="${stat}"]`, currentPanel);
        if (!plus) throw new Error('ไม่พบปุ่มเพิ่ม ' + stat.toUpperCase());
        if (plus.disabled || plus.getAttribute('aria-disabled') === 'true') break;
        press(signal, plus, 'เพิ่ม ' + stat.toUpperCase() + ' ไม่ได้');
        stats = await waitFor(signal, () => {
          const next = readQuestStats();
          return next && next[stat] === stats[stat] + 1 && next.left < stats.left && next;
        }, 2500, 'เกมยังไม่ยืนยันการเพิ่ม ' + stat.toUpperCase(), 75);
        spent = true;
      }
    }
    if (!spent) throw new Error('แต้มยังไม่พอเพิ่ม STR หรือ AGI');
    closeWindow(signal, 'status');
    say('ลง STR ' + stats.str + ' · AGI ' + stats.agi + ' · เหลือ ' + stats.left + ' แต้ม');
  }

  async function followStoryQuests(signal) {
    while (!signal.aborted) {
      try {
        return await runStoryQuestSteps(signal);
      } catch (error) {
        if (!(error instanceof CharacterDown) || signal.aborted) throw error;
        await respawn(signal, 'กำลังกลับไปทำเควสเดิม');
      }
    }
    return 'หยุดแล้ว';
  }

  async function runStoryQuestSteps(signal) {
    if (nativeStoryAuto()) startedAuto = true;
    while (storySceneWindow()) await advanceStoryScene(signal);
    const tracker = await waitFor(signal, questTracker, 3500, 'ไม่พบเมนู Quests ในเกม');
    if (!visible('[data-f="work"]', tracker)) {
      press(signal, visible('[data-a="w-fold"]', tracker), 'เปิดตัวติดตาม Quests ไม่ได้');
    }
    const toggle = visible('span[data-a="w-back"]', tracker);
    if (/^(?:Go on|ไปต่อ|เล่นต่อ|ดำเนินต่อ|ดำเนินการต่อ)$/i.test(toggle?.innerText.trim() || '')) press(signal, toggle, 'เปิดเควสเนื้อเรื่องไม่ได้');

    let lastWalk;
    let step = await waitFor(signal, questEvent, 4000, 'เกมยังไม่แสดงขั้นตอนเควสเนื้อเรื่อง');
    while (!signal.aborted) {
      if (nativeStoryAuto()) startedAuto = true;
      if (storySceneWindow()) {
        await advanceStoryScene(signal);
        step = await waitFor(signal, questEvent, 4000, 'จบฉากแล้ว · เกมยังไม่แสดงเควสถัดไป');
        continue;
      }
      const reward = questRewardButton();
      if (reward) {
        const rewardText = questRewardWindow()?.innerText;
        press(signal, reward, 'กดรับรางวัลเควสไม่ได้');
        await waitFor(signal, () => !questRewardButton() || questRewardWindow()?.innerText !== rewardText,
          3000, 'เกมยังไม่ยืนยันการรับรางวัลเควส');
        step = await waitFor(signal, questEvent, 4000,
          'รับรางวัลแล้ว · เกมยังไม่แสดงเควสถัดไป');
        continue;
      }
      if (!step.key) {
        step = await waitFor(signal, questEvent, 4000, 'เกมยังไม่แสดงเควสถัดไป');
        continue;
      }

      const isStatStep = statObjective.test(step.objective);
      const isCampWarp = campWarpObjective.test(step.objective);
      if (isStatStep || isCampWarp) {
        if (isStatStep) await assignQuestStats(signal, step);
        else {
          say(step.name + ' · วาร์ปค่ายกลางป่า 20 เหรียญ');
          await warpToForestCamp(signal, { stillRequested: () => storyStep()?.key === step.key });
        }
        step = await waitFor(signal, () => {
          const next = storyStep();
          return questInterruption() || (next && next.key !== step.key && next);
        }, 6500, 'เกมยังแสดงขั้นตอนเดิม · ' + step.name + ' · ' + step.objective);
        continue;
      }

      if (!autoOn() || !startedAuto) {
        if (lastWalk === step.key) {
          return 'Quest AUTO รอที่ ' + step.name + (step.objective ? ' · ' + step.objective : '');
        }
        if (autoOn()) {
          press(signal, hudAuto(), 'หยุด AUTO รอบเดิมไม่ได้');
          await waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด AUTO รอบเดิม');
        }
        say('กำลังเริ่มเควส ' + step.name);
        const current = await waitFor(signal, questEvent, 4000, 'เกมยังไม่แสดงขั้นตอนเควสถัดไป');
        if (current.key !== step.key) {
          step = current;
          continue;
        }
        press(signal, current.button, 'กดเดินเควสไม่ได้');
        lastWalk = step.key;
        startedAuto = true;
        await waitFor(signal, () => autoOn() || questInterruption() || (storyStep()?.key || step.key) !== step.key,
          4500, 'เกมยังไม่เริ่ม Quest AUTO · ' + step.name);
      } else {
        startedAuto = true;
      }

      say(step.name + (step.objective ? ' · ' + step.objective : ''));
      let autoStoppedAt;
      const result = await waitFor(signal, () => {
        if (questInterruption()) return true;
        const next = storyStep();
        if (next && next.key !== step.key) return next;
        if (autoOn()) {
          autoStoppedAt = undefined;
          return false;
        }
        // AUTO can turn off before the death screen appears.
        if (autoStoppedAt == null) autoStoppedAt = performance.now();
        return performance.now() - autoStoppedAt >= 1200;
      }, 180000, 'เควสยังไม่เปลี่ยน · ' + step.name + (step.objective ? ' · ' + step.objective : ''), 400);
      if (result !== true) step = result;
    }
    return 'หยุดแล้ว';
  }

  function mapArea(map) {
    return map?.querySelector('[data-f="where"]')?.textContent
      .replace(/^(?:Currently at|อยู่ที่)\s*/i, '').trim();
  }

  function miningMapEntry(name) {
    const known = {
      'Firefly Farm': { region: 'woods', path: ['homefarm'] },
      'Fieldside Quarry F1': { region: 'woods', path: ['homefarm', 'quarry1'] },
      'Red Rock Cliffs': { region: 'south', path: ['canyon'] },
      'Sleeping Volcano': { region: 'south', path: ['volcano'] }
    };
    const id = nightCampMiningMapIds.get(name);
    return known[name] || maps.get(name) || [...maps.values()].find(entry =>
      (id && entry.path?.at(-1) === id) || mapMatches(entry.name, name));
  }

  function mapMatches(actual, requested) {
    if (!actual || !requested) return false;
    const wanted = new Set(mapAliases(requested));
    return mapAliases(actual).some(alias => wanted.has(alias));
  }

  async function miningStatus(signal) {
    const life = await openWindow(signal, 'H', lifeWindow);
    try {
      // Life-skill tabs carry data-s; the Thai build labels them "ขุดแร่ Lv 3+", the English one "Mining Lv 3".
      const tab = await waitFor(signal, () => visible('[data-s="mine"]', life) ||
        gameButton(/^(?:Mining|ขุดแร่)/i, life),
      2000, 'อ่าน Mining Lv ไม่ได้ · เปิด Life Skill → Mining');
      const label = tab.innerText;
      const level = Number(label.match(/(?:Lv\.?|เลเวล|ระดับ)\s*(\d+)/i)?.[1] ?? label.match(/\d+/)?.[0]);
      press(signal, tab, 'เปิดแท็บ Mining ไม่ได้');
      const toolNames = ['Iron', 'Steel', 'Moonsilver', 'Meteor'];
      const toolThai = ['อีเต้อเหล็ก', 'อีเต้อเหล็กกล้า', 'อีเต้อเงินจันทร์', 'อีเต้อดาวตก'];
      const pickaxe = await waitFor(signal, () => {
        const shown = life.innerText;
        const english = shown.match(/\b(Iron|Steel|Moonsilver|Meteor)\s+Pickaxe\b/i)?.[1];
        if (english) return english;
        // "อีเต้อเหล็ก" is a prefix of "อีเต้อเหล็กกล้า": take the longest match.
        return toolThai.filter(name => shown.includes(name)).sort((a, b) => b.length - a.length)[0] || null;
      }, 2200, 'อ่านพลั่วที่ใส่อยู่ไม่ได้ · ตรวจที่ Life Skill → Mining');
      const tier = Math.max(0, toolThai.includes(pickaxe) ? toolThai.indexOf(pickaxe)
        : toolNames.findIndex(name => name.toLowerCase() === pickaxe.toLowerCase()));
      return { level, tier };
    } finally {
      await dismissLifeSkill(signal);
    }
  }

  async function dismissLifeSkill(signal) {
    for (const attempt of [1, 2, 3]) {
      const life = lifeWindow();
      if (life) {
        const close = visible('[data-sqb="close"]', life);
        if (close) pressWindowClose(signal, close, 'กดปิดหน้า Life Skill ไม่ได้');
      }
      if (signal.aborted) return;
      // The game can redraw the window after the Mining tab refreshes.
      await new Promise(resolve => setTimeout(resolve, 160));
      if (!lifeWindow()) {
        await new Promise(resolve => setTimeout(resolve, 170));
        if (!lifeWindow() || signal.aborted) return;
      }
      if (attempt === 2 && !signal.aborted && lifeWindow()) {
        const canvas = visible('canvas#view');
        if (canvas) await nightCampMining.holdKeys(canvas, ['h'], 55, signal);
      }
    }
    if (lifeWindow()) throw new Error('หน้าต่าง Life Skill ยังเปิดอยู่ · หยุดก่อนเริ่มเดิน');
  }

  function healthRatio({ hudOnly = false } = {}) {
    const hp = visible('#sq [data-f="hpt"]');
    if (hudOnly && !hp) return null;
    const candidates = hp ? [hp] : document.querySelectorAll('#sq [data-f]');
    for (const element of candidates) {
      if (!hp && element.children.length) continue;
      const match = element.textContent.trim().match(/^(\d[\d,]*)\s*\/\s*(\d[\d,]*)$/);
      if (!match) continue;
      if (!hp) {
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0 || rect.top < 0 || rect.top > 95 || rect.left > 340) continue;
      }
      const max = Number(match[2].replaceAll(',', ''));
      if (max > 0) return Number(match[1].replaceAll(',', '')) / max;
    }
    return null;
  }

  function channelNumber(text) {
    const match = text?.match(/\bCH\s*(\d+)\b|ช่อง\s*(\d+)/i);
    return match ? Number(match[1] || match[2]) : null;
  }

  const currentChannel = () => channelNumber(visible('#sq [data-f="ch"]')?.textContent);

  async function nextMiningChannel(signal, visited) {
    const current = currentChannel();
    if (!current) throw new Error('อ่านแชนแนลปัจจุบันไม่ได้');
    visited.add(current);
    const openedHere = !channelWindow();
    try {
      if (openedHere) {
        press(signal, visible('#sq [data-a="ch"]'), 'ไม่พบปุ่มแชนแนลในเกม');
      }
      const channelPanel = await waitFor(signal, channelWindow, 3000, 'เปิดหน้าต่างแชนแนลไม่ได้');
      const choices = await waitFor(signal, () => {
        const rows = [...channelPanel.querySelectorAll('[data-f="grid"] [data-chn]')]
          .filter(tile => tile.getClientRects().length)
          .map(tile => {
            const count = tile.innerText.match(/(\d+)\s*\/\s*(\d+)/);
            return count && { tile, id: Number(tile.dataset.chn), players: Number(count[1]), capacity: Number(count[2]) };
          }).filter(Boolean);
        return rows.length ? rows : null;
      }, 4000, 'เกมยังไม่แสดงจำนวนผู้เล่นของแต่ละแชนแนล');
      const choice = choices.filter(row => row.id > 0 && !visited.has(row.id) && row.players < row.capacity)
        .sort((a, b) => a.players - b.players || a.id - b.id)[0];
      if (!choice) return false;
      press(signal, choice.tile, 'เลือกแชนแนลไม่ได้');
      const switchButton = await waitFor(signal, () => {
        const destination = visible('[data-f="to"]', channelPanel)?.textContent;
        if (channelNumber(destination) !== choice.id || currentChannel() !== current) return null;
        const button = visible('button[data-a="go"]', channelPanel);
        return button && !button.disabled && button;
      }, 2200, 'เกมไม่ยืนยันแชนแนลปลายทาง CH ' + choice.id, 100);
      say('ไม่เจอแร่ · กำลังย้าย CH ' + current + ' → CH ' + choice.id);
      press(signal, switchButton, 'กดสลับแชนแนลไม่ได้');
      await waitFor(signal, () => currentChannel() === choice.id && hudAuto() && weight() !== null,
        16000, 'ยังยืนยันการเข้า CH ' + choice.id + ' ไม่ได้', 200);
      say('เข้า CH ' + choice.id + ' แล้ว · ค้นหาสายแร่ต่อ');
      return true;
    } finally {
      const remaining = channelWindow();
      if (openedHere && remaining) {
        visible('[data-sqb="close"]', remaining)?.click();
      }
    }
  }

  async function miningTravel(signal, destination, useWarp) {
    if (destination === 'here' || mapMatches(currentZone(), destination)) return;
    const yard = destination === 'Little Stone Yard';
    const name = yard ? 'Firefly Farm' : destination;
    const entry = miningMapEntry(name);
    if (!entry) throw new Error('ไม่พบ ' + name + ' ในเกม · ลองเลือกแผนที่ที่อยู่ตอนนี้');
    let map = await openWindow(signal, 'M', mapWindow);
    const origin = mapArea(map);
    if (mapMatches(origin, name) && !yard) {
      closeWindow(signal, 'map');
      return;
    }
    if (!mapMatches(origin, name) && useWarp) {
      const id = await selectMap(signal, map, name, entry);
      const warp = visible('button[data-warp="' + CSS.escape(id) + '"]', map);
      if (warp && !warp.disabled) {
        const zone = currentZone();
        const requestedAt = performance.now();
        say('กำลังวาร์ปไป ' + name + ' · ' + warp.innerText.trim());
        press(signal, warp, 'กดวาร์ปไม่ได้');
        await waitFor(signal, () => currentZone() !== zone || mapMatches(mapArea(map), name) ||
          performance.now() - requestedAt >= 4500, 6000, 'เกมยังไม่ตอบสนองหลังสั่งวาร์ป', 150);
        map = await openWindow(signal, 'M', mapWindow);
        if (!mapMatches(mapArea(map), name) && !mapMatches(currentZone(), name)) {
          throw new Error('วาร์ปแล้วแต่ยังไม่ถึง ' + name);
        }
        if (!yard) {
          closeWindow(signal, 'map');
          return;
        }
      }
    }
    const walkName = yard ? 'Fieldside Quarry F1' : name;
    const route = await selectMap(signal, map, walkName, miningMapEntry(walkName));
    say('กำลังเดินไป ' + mapLabel(destination));
    await beginMapWalk(signal, map, route);
    walkingToDestination = true;
    await dismissFarmMap(signal);
    const beforeWalk = currentZone();
    if (yard) {
      // Little Stone Yard is a zone inside Firefly Farm, next to the quarry mouth.
      // Stop at the first new zone instead of waiting for an exact label for minutes.
      let reachedZone = mapMatches(beforeWalk, destination) ? beforeWalk : null;
      try {
        if (!reachedZone) {
          reachedZone = await waitFor(signal, () => {
            const zone = currentZone();
            if (mapMatches(zone, destination)) return zone;
            if (zone && zone !== beforeWalk && !forestCampZone.test(zone)) return zone;
            return false;
          }, 45000, 'ยังเดินไป ' + mapLabel(destination) + ' ไม่ได้', 100);
        }
      } catch (error) {
        if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
        throw new Error('เดินไป ' + mapLabel(destination) + ' ไม่ได้ · เกมหยุดที่ ' +
          (currentZone() || 'ไม่ทราบตำแหน่ง') + ' · ลองกดเดินเองหนึ่งครั้ง');
      }
      const canvas = visible('canvas#view');
      if (!canvas) throw new Error('ไม่พบภาพเกมสำหรับหยุดเดิน');
      // Any movement key cancels the game's automatic navigation.
      await nightCampMining.holdKeys(canvas, ['a'], 85, signal);
      walkingToDestination = false;
      if (!mapMatches(reachedZone, destination)) {
        say('ถึง ' + reachedZone + ' · เริ่มค้นหาแร่ใกล้เคียง');
      }
      return;
    }
    const deadline = performance.now() + 160000;
    let leftOrigin = false;
    while (performance.now() < deadline) {
      await waitFor(signal, () => {
        const zone = currentZone();
        if (zone && zone !== beforeWalk) leftOrigin = true;
        return mapMatches(zone, name) || (leftOrigin && /^(?:(?:Entrance|ทางเข้า)(?:\s*[·(].*)?)$/i.test(zone || ''));
      },
      Math.max(100, deadline - performance.now()), 'เดินไม่ถึง ' + name, 240);
      if (mapMatches(currentZone(), name)) {
        walkingToDestination = false;
        return;
      }
      map = await openWindow(signal, 'M', mapWindow);
      const area = mapArea(map);
      closeWindow(signal, 'map');
      if (mapMatches(area, name)) {
        walkingToDestination = false;
        return;
      }
      await waitFor(signal, () => !/^(?:(?:Entrance|ทางเข้า)(?:\s*[·(].*)?)$/i.test(currentZone() || ''), 22000,
        'เกมหยุดที่ทางเข้า ' + area, 390);
    }
    throw new Error('เดินไม่ถึง ' + name);
  }

  async function mine(signal, shouldSell) {
    checkAlive();
    const initialWeight = weight();
    if (initialWeight === null || !hudAuto()) throw new Error('กรุณาเข้าเล่นด้วยตัวละครก่อน');
    if (autoOn()) throw new Error('ปิด AUTO ของเกมก่อนเริ่มขุดแร่');
    if (initialWeight >= activeSellAt() || weightPrompt()) {
      if (!sellToggle.checked) return `กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% · เก็บวัสดุไว้แล้ว`;
      await sellMaterials(signal);
      if (mineMapSelect.value === 'here') {
        return 'ขายวัสดุแล้ว · เลือกจุดขุดจากเมนูเพื่อเดินทางกลับ';
      }
    }
    const destination = mineMapSelect.value;
    const { level, tier } = await miningStatus(signal);
    const floorLevel = nightCampMiningFloors.get(destination) || 0;
    if (floorLevel > level) return destination + ' ต้องมี Mining Lv ' + floorLevel + ' · ตอนนี้ Lv ' + level;
    const selected = oreSelect.value;
    const names = selected === 'all' ? [...ores.keys()] : [selected];
    const byLevel = names.filter(name => ores.get(name).level <= level &&
      (destination === 'here' || ores.get(name).maps.includes(destination)));
    if (!byLevel.length) {
      if (selected !== 'all') return selected + ' ต้องมี Mining Lv ' + ores.get(selected).level + ' · ตอนนี้ Lv ' + level;
      return 'Mining Lv ' + level + ' ยังขุดแร่ในจุดที่เลือกไม่ได้';
    }
    const eligible = byLevel.filter(name => nightCampPickaxes.indexOf(ores.get(name).pickaxe) <= tier);
    if (!eligible.length) {
      if (selected !== 'all') return selected + ' ต้องใช้พลั่ว ' + ores.get(selected).pickaxe + ' ขึ้นไป';
      return 'พลั่วปัจจุบันยังขุดแร่ในจุดที่เลือกไม่ได้';
    }
    const types = eligible.filter(name => builtinOres.has(name) || oreSamples[name]);
    if (!types.length) return 'เลือกชนิดแร่แล้วกด “จำรูปสายแร่” เพื่อสอนโปรแกรมครั้งแรก';
    const unrecorded = eligible.length - types.length;
    if (destination !== 'here' && destination !== 'Little Stone Yard' && !miningMapEntry(destination)) {
      await loadMaps(signal);
    }
    const visitedChannels = new Set();
    let travelNeeded = true;
    while (!signal.aborted) {
      if (destination !== 'Little Stone Yard' && destination !== 'here' && (healthRatio() ?? 1) < 0.55) {
        return 'HP ต่ำกว่า 55% · หยุดก่อนเข้าเหมือง';
      }
      if (travelNeeded) await miningTravel(signal, destination, warpToggle.checked);
      closeWindow(signal, 'map');
      const canvas = visible('canvas#view');
      if (!canvas) throw new Error('ไม่พบภาพเกม');
      const spotZone = () => {
        const zone = currentZone();
        return /^(?:(?:Entrance|ทางเข้า)(?:\s*[·(].*)?)$/i.test(zone || '') ? (destination === 'here' ? null : destination) : zone;
      };
      showKnownSpots(spotZone());
      const before = weight();
      const result = await nightCampMining.mineNearby({
        canvas, signal, say, weight, types, samples: oreSamples, oreCatalog: ores,
        zone: spotZone, onSpot: () => showKnownSpots(spotZone()),
        check() {
          checkAlive();
          if (!hudAuto()) throw new Error('หยุดขุดเพราะหน้าจอเกมเปลี่ยน');
          if (mapWindow() || shopWindow() || channelWindow() || lifeWindow() || autoOn()) {
            throw new Error('หยุดขุด กรุณาปิดหน้าต่างเกมและกลับไปที่สายแร่');
          }
          if (destination !== 'Little Stone Yard' && (healthRatio() ?? 1) < 0.55) {
            throw new Error('HP ต่ำกว่า 55% · หยุดขุดแล้ว');
          }
          const load = weight();
          if (load === null) throw new Error('เกมยังไม่แสดงน้ำหนักกระเป๋า');
          return load >= 0.7 || Boolean(weightPrompt());
        }
      });
      if (result !== 'heavy') {
        const collected = weight() > before;
        if (result === 'unconfirmed') return 'เจอสายแร่แต่ขุดไม่สำเร็จ · ตรวจตำแหน่งหรือแถบจังหวะ';
        if (hopToggle.checked) {
          if (collected) visitedChannels.clear();
          const zone = currentZone();
          if (await nextMiningChannel(signal, visitedChannels)) {
            travelNeeded = currentZone() !== zone;
            continue;
          }
          return 'สำรวจแล้ว ' + visitedChannels.size + ' แชนแนล · ไม่มีแชนแนลว่างที่ยังไม่ได้ลอง';
        }
        const message = collected ? 'เก็บแร่แล้ว · สำรวจรอบนี้เสร็จ'
          : 'สำรวจแล้วไม่พบสายแร่ที่ขุดได้';
        return unrecorded ? message + ' · ยังไม่ได้จำรูปอีก ' + unrecorded + ' ชนิด' : message;
      }
      if (!sellToggle.checked) return `กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% · เก็บวัสดุไว้แล้ว`;
      await sellMaterials(signal);
      if (destination === 'here') return 'ขายวัสดุแล้ว · เลือกจุดขุดจากเมนูเพื่อเดินทางกลับ';
      visitedChannels.clear();
      travelNeeded = true;
    }
    return 'หยุดแล้ว';
  }

  recordButton.addEventListener('click', async () => {
    if (!nightCampLicense.allowed()) return;
    if (recording) return recording.abort(new Error('ยกเลิกการจำรูป'));
    const canvas = visible('canvas#view');
    const ore = oreSelect.value;
    if (!canvas || run || ore === 'all') return;
    const controller = new AbortController();
    recording = controller;
    const timeout = setTimeout(() => controller.abort(new Error('หมดเวลารอคลิกสายแร่')), 18000);
    startButton.disabled = oreSelect.disabled = true;
    recordButton.textContent = 'ยกเลิก';
    try {
      say('คลิกตรงกลางก้อน ' + ore + ' เพื่อจำรูป');
      oreSamples[ore] = await nightCampMining.recordOre(canvas, controller.signal);
      saveSettings();
      say('จำรูป ' + ore + ' แล้ว');
    } catch (error) {
      say(error.message);
    } finally {
      clearTimeout(timeout);
      recording = null;
      startButton.disabled = oreSelect.disabled = false;
      fillMiningMaps(mineMapSelect.value);
    }
  });

  function startHelper(action, farmDestination) {
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    const controller = new AbortController();
    run = controller;
    summary.classList.add('is-running');
    summary.title = 'MR.Camp · ทำงานอยู่ — คลิกเพื่อเปิด · ลากเพื่อย้าย';
    licenseStop = null;
    trackingFarm = Boolean(farmDestination);
    runStartedAt = performance.now();
    farmRun = farmDestination ? { action, destination: farmDestination } : null;
    document.documentElement.classList.remove('nightcamp-helper-off');
    // สุ่มเกณฑ์ % ของรอบนี้ ±5 จุดเปอร์เซ็นต์จากค่าที่ตั้งไว้ (UI ไม่เปลี่ยน)
    rollRunThresholds();
    if (trackingFarm) say('เริ่มฟาร์ม · ' + farmDestination);
    applyAutoPotionLines();
    reportHelperState('running', farmDestination || modeSelect.value);
    runDone = runHelper(controller, action, farmDestination);
    return runDone;
  }

  async function runHelper(controller, action, farmDestination) {
    startButton.blur();
    startButton.textContent = 'หยุด';
    startButton.classList.add('is-stop');
    loadButton.disabled = true;
    modeSelect.disabled = miningMaterials.disabled = oreSelect.disabled = mineMapSelect.disabled =
      warpToggle.disabled = hopToggle.disabled = recordButton.disabled = true;
    // เปลี่ยนสดระหว่างทำงานได้: ติ๊กขาย/ฝาก + เกรด, % ทุกตัว, ยา HP/SP, พัก, วาร์ปเลือดน้อย,
    // ซ่อม, เติมเลือดตอนเดินทาง, วาร์ปหลังตาย, เริ่มใหม่เมื่อหยุด, เติมยาที่ค่าย
    // loop อ่านค่าใหม่ทุกครั้งหรือ handler อัปเดตตัวแปรทันที เลยไม่ต้องกดหยุดก่อน
    // ล็อกต่อ: แมพฟาร์ม/โหมด/จุดปักหมุด/สายแร่ (เปลี่ยนกลางรอบจะหลงปลายทาง)
    mapPicker.disabled = mapSelect.disabled = mapSearch.disabled = mapSort.disabled = true;
    lowWarpAtSelect.disabled = !lowWarpEnabled;
    if (toggleFarmSpotButton) toggleFarmSpotButton.disabled = true;
    setMapMenu(false);
    const { signal } = controller;
    let outcome;
    let failed = false;
    try {
      outcome = await action(signal);
    } catch (error) {
      failed = !signal.aborted;
      outcome = signal.aborted ? 'หยุดแล้ว' : error?.message || 'เกิดข้อผิดพลาดระหว่างทำงาน';
    } finally {
      runThresholds = null;
      trackingFarm = false;
      say(licenseStop?.message || outcome);
      const changingToShop = signal.reason === switchToShop;
      const userStopped = Boolean(controller.userStop) || changingToShop;
      const preserveMonsterAuto = signal.aborted && !changingToShop && !licenseStop && modeSelect.value === 'farm' &&
        signal.reason !== farmWatchRecoverSignal;
      const leavingAutoOn = preserveMonsterAuto && autoOn();
      if (!changingToShop && !preserveMonsterAuto && !licenseStop && startedAuto && autoOn()) hudAuto()?.click();
      if (!leavingAutoOn || walkingToDestination) {
        const map = mapWindow();
        const cancel = map && gameButton(/^Cancel navigation$|^ยกเลิกการนำทาง/i, map);
        if (controller.signal.aborted) cancel?.click();
        if (walkingToDestination) {
          const canvas = visible('canvas#view');
          if (canvas && !returnToCamp() && !(controller.signal.aborted && cancel)) {
            await nightCampMining.holdKeys(canvas, ['a'], 60, new AbortController().signal)
              .catch(() => {});
          }
        }
      }
      walkingToDestination = false;
      if (preserveMonsterAuto && !licenseStop && nightCampLicense.allowed()) {
        autoHandoff = new AbortController();
        try {
          await keepMonsterAutoAfterStop(savedFarmSpot(mapSelect.value), autoHandoff.signal);
        } finally {
          autoHandoff = null;
        }
      }
      if (licenseStop) {
        outcome = licenseStop.message;
        say(outcome);
        await licenseStop.autoStopped;
      }
      startedAuto = false;
      run = null;
      summary.classList.remove('is-running');
      summary.title = 'MR.Camp — คลิกเพื่อเปิด · ลากเพื่อย้าย';
      reportHelperState('stopped', outcome || 'จบงาน', {
        userStopped, noDiscordNotify: noDiscordNotify || signal.reason === farmWatchRecoverSignal });
      title.textContent = 'MR.Camp';
      startButton.textContent = 'เริ่ม';
      startButton.classList.remove('is-stop');
      modeSelect.disabled = miningMaterials.disabled = oreSelect.disabled = mineMapSelect.disabled =
        warpToggle.disabled = hopToggle.disabled = recordButton.disabled = false;
      loadButton.disabled = startButton.disabled = mapPicker.disabled = mapSelect.disabled = mapSearch.disabled = mapSort.disabled = false;
      farmWarpToggle.disabled = sellToggle.disabled = depositEquipToggle.disabled = depositMaterialsToggle.disabled = sellEquipToggle.disabled = autoRepairToggle.disabled = travelHealToggle.disabled = false;
      if (repairEveryToggle) repairEveryToggle.disabled = false;
      sellAtSelect.disabled = repairAtSelect.disabled = travelHealAtSelect.disabled = hpPotionSelect.disabled =
        bossEscapeToggle.disabled = bossEscapeMapSelect.disabled = false;
        spPotionSelect.disabled = autoRestToggle.disabled = lowWarpToggle.disabled = false;
      lowWarpAtSelect.disabled = !lowWarpEnabled;
      restockToggle.disabled = restockEdit.disabled = autoRestartToggle.disabled = false;
      if (toggleFarmSpotButton) toggleFarmSpotButton.disabled = false;
      if (farmDestination) {
        const stoppedByHelper = !signal.aborted || Boolean(licenseStop) ||
          signal.reason === farmWatchRecoverSignal;
        const stopMessage = stoppedByHelper ? 'บอทหยุดเอง · ' + outcome
          : changingToShop ? 'หยุดฟาร์มเพื่อไปร้าน' : 'กดหยุดฟาร์ม · ' + status.textContent;
        recordFarmEvent(stopMessage);
        if (stoppedByHelper && !userStopped && signal.reason !== farmWatchRecoverSignal &&
            stopVoiceToggle.checked) void playStopVoice();
        const byWatchdog = signal.reason === farmWatchRecoverSignal;
        scheduleFarmRestart({
          failed: failed || byWatchdog,
          aborted: signal.aborted && !byWatchdog,
          stoppedByHelper, userStopped: userStopped && !byWatchdog,
          allowRestart: byWatchdog });
      }
    }
  }

  // เริ่มใหม่เมื่อหยุด: เริ่มรอบฟาร์มอีกครั้งเมื่อบอทหยุดเองจากข้อผิดพลาด
  // ไม่เริ่มเมื่อผู้ใช้กดหยุด, สลับโหมด หรือไลเซนส์หลุด
  function scheduleFarmRestart({ failed, aborted, stoppedByHelper, userStopped,
    allowRestart = false, restartCap = farmRestartLimit }) {
    if (!failed || aborted || !stoppedByHelper || userStopped) return;
    // เคส watchdog ขอเริ่มใหม่เองแม้ผู้ใช้ไม่ได้ติ๊กเริ่มใหม่อัตโนมัติไว้ แต่ยังใช้เพดานเดียวกัน
    if ((!autoRestartToggle.checked && !allowRestart) || !farmRun || restartTimer) return;
    if (performance.now() - runStartedAt >= farmRestartResetMs) restartCount = 0;
    if (restartCount >= restartCap) {
      restartCount = 0;
      say('บอทหยุดเอง · เริ่มใหม่อัตโนมัติครบ ' + restartCap + ' ครั้งแล้ว · รอตรวจด้วยตัวเอง');
      return;
    }
    restartCount += 1;
    const attempt = restartCount;
    const plan = farmRun;
    say('บอทหยุดเอง · เริ่มใหม่ใน ' + (farmRestartDelayMs / 1000) + ' วินาที (' + attempt + '/' + restartCap + ')');
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (run || modeSelect.value !== 'farm' || !nightCampLicense.allowed()) return;
      say('เริ่มฟาร์มใหม่อัตโนมัติ · ลอง ' + attempt + '/' + restartCap);
      startHelper(plan.action, plan.destination);
    }, farmRestartDelayMs);
  }

  startButton.addEventListener('click', () => {
    if (!nightCampLicense.allowed()) return say('ยังใช้งานไม่ได้ · ตรวจไลเซนส์ก่อน');
    if (scanning) return say('กำลังอ่านแผนที่ · รอสักครู่แล้วกดอีกครั้ง');
    if (recording) return say('กำลังจำรูปสายแร่ · กดยกเลิกก่อน');
    if (run) {
      run.userStop = true;
      run.abort();
      startButton.disabled = true;
      return;
    }
    if (shopTripPending) return;
    if (modeSelect.value === 'quest') return startHelper(followStoryQuests);
    if (modeSelect.value === 'mine') return startHelper(signal => mine(signal, miningMaterials.value === 'sell'));
    if (!mapSelect.value) return say('เลือกแมพฟาร์มหรือบันทึกจุดตรงนี้ก่อนเริ่ม');
    const destination = mapSelect.value;
    return startHelper(signal => farm(signal, destination, sellToggle.checked), destination);
  });

  function testBlocked() {
    if (!nightCampLicense.allowed()) return say('ยังใช้งานไม่ได้ · ตรวจไลเซนส์ก่อน');
    if (run) return say('กำลังทำงานอยู่ · กด “หยุด” ก่อนเริ่มทดสอบ');
    if (scanning) return say('กำลังอ่านแผนที่ · รอสักครู่แล้วกดอีกครั้ง');
    if (recording) return say('กำลังจำรูปสายแร่ · กดยกเลิกก่อน');
  }

  testRepairButton.addEventListener('click', () => {
    if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

    console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'repair' }));
    void startHelper(async signal => {
      await repairAtCamp(signal, farmStepRunner(signal));
      console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'repair', result: 'ok' }));
      return 'ทดสอบซ่อมอาวุธเสร็จ';
    }).catch(err => {
      console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'repair', error: String(err && err.message || err) }));
      say('ทดสอบซ่อมอาวุธไม่สำเร็จ');
    });
  });

  testSellButton.addEventListener('click', () => {
    if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
    // บันทึกสิ่งที่ติ๊กไว้ก่อนเริ่มทุกครั้ง: ชื่อติ๊ก + ค่าจริงตอนกด
    const sellMaterialsToo = sellToggle.checked;
    const sellEquip = sellEquipToggle.checked;
    const depositEquip = depositEquipToggle.checked;
    const sellEquipGrades = sellEquipGradeInputs.filter(box => box.checked).map(box => Number(box.dataset.sellEquipGrade));
    const ticks = [
      sellMaterialsToo ? 'ขายวัสดุ' : null,
      sellEquip ? 'ขายอุปกรณ์' : null,
      depositEquip ? 'ฝากอุปกรณ์' : null,
    ].filter(Boolean);
    console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({
      at: Date.now(), action: 'sell',
      ticks: {
        sellMaterials: sellMaterialsToo,
        sellEquip, sellEquipGrades,
        depositEquip,
        sellAt: Math.round(activeSellAt() * 100) + '%',
      },
    }));
    void startHelper(async signal => {
      if (!ticks.length) {
        throw new Error('ยังไม่ได้ติ๊กขายวัสดุ ขายอุปกรณ์ หรือฝากอุปกรณ์ · ติ๊กก่อนกดปุ่มนี้');
      }
      say('ทดสอบกลับร้าน: ' + ticks.join(' · ') +
        (sellEquip && sellEquipGrades.length ? ' (เกรด ' + sellEquipGrades.join(',') + ')' : ''));
      await sellMaterials(signal, farmStepRunner(signal), { warpBeforeSale: true, sellMaterialsToo });
      console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({
        at: Date.now(), action: 'sell', result: 'ok', ticks: ticks.slice(),
      }));
      return 'ทดสอบกลับร้านตามที่ติ๊กเสร็จ: ' + ticks.join(' · ');
    }).catch(err => {
      console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({
        at: Date.now(), action: 'sell', ticks: ticks.slice(),
        error: String(err && err.message || err),
      }));
      say('ทดสอบกลับร้านไม่สำเร็จ');
    });
  });

  if (testCampFlowButton) {
    testCampFlowButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'campFlow' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        // ทางเดียวกับงานจริงทุกจุด: stop AUTO + วาร์ป + เปิดร้านอยู่ใน sellMaterials โดยส่ง onTravelPoll เดียวกัน
        await sellMaterials(signal, runStep, { warpBeforeSale: true, onTravelPoll: travelHealPoll(signal), sellMaterialsToo: sellToggle.checked });
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'campFlow', result: 'ok' }));
        return 'ทดสอบลำดับกลับค่ายเสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'campFlow', error: String(err && err.message || err) }));
        say('ทดสอบลำดับกลับค่ายไม่สำเร็จ');
      });
    });
  }

  if (testDepositEquipButton) {
    testDepositEquipButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'depositEquip' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนฝากอุปกรณ์');
        if (!atForestCampNow()) say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อฝากอุปกรณ์');
        await warpToForestCamp(signal, { runStep });
        say('กำลังเดินไปร้านลุงโกโก้เพื่อฝากอุปกรณ์');
        await runStep(() => openUncleCocoShop(signal, true));
        await depositEquipment(signal, runStep);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'depositEquip', result: 'ok' }));
        return 'ทดสอบฝากอุปกรณ์เสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'depositEquip', error: String(err && err.message || err) }));
        say('ทดสอบฝากอุปกรณ์ไม่สำเร็จ');
      });
    });
  }

  if (testSellEquipButton) {
    testSellEquipButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'sellEquip' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนขายอุปกรณ์');
        if (!atForestCampNow()) say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อขายอุปกรณ์');
        await warpToForestCamp(signal, { runStep });
        say('กำลังเดินไปร้านลุงโกโก้เพื่อขายอุปกรณ์');
        await runStep(() => openUncleCocoShop(signal, true));
        await sellEquipment(signal, runStep);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'sellEquip', result: 'ok' }));
        return 'ทดสอบขายอุปกรณ์เสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'sellEquip', error: String(err && err.message || err) }));
        say('ทดสอบขายอุปกรณ์ไม่สำเร็จ');
      });
    });
  }

  if (testWarpButton) {
    testWarpButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'warp' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        const ok = await warpToForestCamp(signal, { runStep });
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'warp', result: ok ? 'ok' : 'failed' }));
        return ok ? 'ทดสอบ Warp สำเร็จ' : 'ทดสอบ Warp ไม่สำเร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'warp', error: String(err && err.message || err) }));
        say('ทดสอบ Warp ไม่สำเร็จ');
      });
    });
  }

  if (testRestockButton) {
    testRestockButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'restock' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        if (restockMethod === 'buy') {
          const potions = purchaseSettings
            .map((s, index) => ({ index, size: s.size, threshold: s.threshold, quantity: s.quantity }))
            .filter(p => p.size !== 'off' && p.quantity > 0);
          if (!potions.length) throw new Error('ยังไม่ได้ตั้งค่ายาซื้อใน settings');
          await buyPotionsAtCamp(signal, { potions }, sellToggle.checked, runStep);
        } else {
          const potions = restockSettings
            .map((s, index) => ({ index, size: s.size, threshold: s.threshold, quantity: s.quantity, times: s.times }))
            .filter(p => p.size !== 'off');
          if (!potions.length) throw new Error('ยังไม่ได้ตั้งค่ายาใน settings');
          await restockAtCamp(signal, { potions }, () => false, runStep);
        }
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'restock', result: 'ok' }));
        return restockMethod === 'buy' ? 'ทดสอบซื้อยาสำเร็จ' : 'ทดสอบ Restock สำเร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'restock', error: String(err && err.message || err) }));
        say('ทดสอบ Restock ไม่สำเร็จ');
      });
    });
  }

  if (testMineButton) {
    testMineButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'mine' }));
      void startHelper(async signal => {
        const result = await mine(signal, false);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'mine', result: String(result) }));
        return result || 'ทดสอบขุดแร่เสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'mine', error: String(err && err.message || err) }));
        say('ทดสอบขุดแร่ไม่สำเร็จ');
      });
    });
  }

  if (testQuestButton) {
    testQuestButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'quest' }));
      void startHelper(async signal => {
        await followStoryQuests(signal);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'quest', result: 'ok' }));
        return 'ทดสอบ Auto Quest เสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'quest', error: String(err && err.message || err) }));
        say('ทดสอบ Auto Quest ไม่สำเร็จ');
      });
    });
  }

  testDiscordButton.addEventListener('click', () => {
    if (!nightCampLicense.allowed()) return;
    if (noDiscordNotify) {
      say('ปิดการส่ง Discord อยู่ · ติ๊ก “ไม่ส่งข้อความ Discord” ออกก่อนทดสอบ');
      return;
    }
    try {
      console.log('__NIGHTCAMP_HELPER_DISCORD_TEST__' + JSON.stringify({ at: Date.now() }));
      say('ส่งคำขอทดสอบ Discord แล้ว · ดู DM');
    } catch (err) {
      console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'discord', error: String(err && err.message || err) }));
      say('ส่งคำขอทดสอบ Discord ไม่ได้');
    }
  });

  if (testCopyButton) {
    testCopyButton.addEventListener('click', async () => {
      const lines = [
        `MR.Camp test log — ${new Date().toLocaleString('th-TH')}`,
        `สถานะล่าสุด: ${testStatus ? testStatus.textContent : ''}`,
        '',
        ...testLogEntries.map(e => `${new Date(e.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} · ${e.message}`)
      ];
      const text = lines.join('\n');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          say('คัดลอกบันทึกแล้ว');
        } else {
          say('ไม่รองรับการคัดลอกในเบราว์เซอร์นี้');
        }
      } catch (err) {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'copy', error: String(err && err.message || err) }));
        say('คัดลอกไม่สำเร็จ');
      }
    });
  }

  if (testDebugButton) {
    testDebugButton.addEventListener('click', async () => {
      const zone = currentZone() || '(ไม่ทราบ)';
      const w = weight();
      const weightText = w === null ? '(ไม่ทราบ)' : `${Math.round(w * 100)}%`;
      const auto = autoOn() ? 'เปิด' : 'ปิด';
      const level = farmCharacterLevel();
      const levelText = level === null ? '(ไม่ทราบ)' : `Lv.${level}`;
      const mode = modeSelect ? modeSelect.value : '(ไม่ทราบ)';
      const map = mapSelect ? (mapSelect.value || '(ยังไม่เลือก)') : '(ไม่ทราบ)';
      const equipDebugLines = equipDebugEntries.slice(-110)
        .map(e => `${new Date(e.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} · ${e.message}`);
      const lines = [
        `MR.Camp Debug Info — ${new Date().toLocaleString('th-TH')}`,
        `Mode: ${mode}`,
        `Map: ${map}`,
        `Zone: ${zone}`,
        `Weight: ${weightText}`,
        `Auto: ${auto}`,
        `Level: ${levelText}`,
        `Status: ${testStatus ? testStatus.textContent : ''}`,
        '',
        '--- Test Log (ล่าสุด) ---',
        ...testLogEntries.slice(-10).map(e =>
          `${new Date(e.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} · ${e.message}`
        ),
        '',
        '--- Equip Debug Dump (ล่าสุด) ---',
        ...(equipDebugLines.length ? equipDebugLines : ['(ไม่มี — ยังไม่เคยหาปุ่มเลือกหลายชิ้นไม่เจอ)']),
        '',
        '--- Farm History (ล่าสุด 5) ---',
        ...farmHistory.slice(0, 5).map(e => `${new Date(e.at).toLocaleString('th-TH')} · ${e.message}`)
      ];
      const text = lines.join('\n');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          say('คัดลอก Debug Info แล้ว');
        } else {
          say('ไม่รองรับการคัดลอกในเบราว์เซอร์นี้');
        }
      } catch (err) {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'debug-copy', error: String(err && err.message || err) }));
        say('คัดลอกไม่สำเร็จ');
      }
    });
  }



  // ปิดหน้าต่างที่ค้างของจอนี้: ใช้ฟังก์ชันปิดเดิมของแต่ละหน้า ไม่รวมหน้าร้าน/คลัง (มีปุ่มแยก)
  async function dismissStuckWindowsForTest(signal) {
    const closed = [];
    if (gameWindow('news')) { await dismissNewsWindow(signal); if (!gameWindow('news')) closed.push('news'); }
    if (equipSaleWindowKeys.some(gameWindow)) {
      await dismissEquipSaleWindows(signal);
      if (!equipSaleWindowKeys.some(gameWindow)) closed.push('bulk/bag/equip');
    }
    if (gameWindow('report')) {
      dismissFarmReport(signal);
      await new Promise(resolve => setTimeout(resolve, 300));
      dismissFarmReport(signal);
      if (!gameWindow('report')) closed.push('report');
    }
    if (mapWindow()) { await dismissFarmMap(signal); if (!mapWindow()) closed.push('map'); }
    if (craftWindow()) {
      try { await dismissCraftingWindow({ signal }); if (!craftWindow()) closed.push('craft'); } catch { /* ปิด Crafting ไม่สำเร็จ: ปล่อยให้สรุปสุดท้ายฟ้อง */ }
    }
    if (lifeWindow()) {
      try { await dismissLifeSkill(signal); if (!lifeWindow()) closed.push('life'); } catch { /* เช่นกัน */ }
    }
    if (autoWindow()) { closeWindow(signal, 'auto'); if (!autoWindow()) closed.push('auto'); }
    // หน้าต่างอื่นที่มีปุ่มกากบาทมาตรฐาน แต่ไม่ได้อยู่ในเส้นทางหลัก: ปิดแบบเดียวกับ closeWindow เดิม
    for (const key of ['chan', 'questdone', 'status', 'skill', 'journal']) {
      if (gameWindow(key)) {
        try { closeWindow(signal, key); } catch { /* ปุ่มปิดไม่ได้/ไม่มีปุ่ม: ข้าม */ }
        await new Promise(resolve => setTimeout(resolve, 200));
        if (!gameWindow(key)) closed.push(key);
      }
    }
    const stillOpen = [
      gameWindow('news') ? 'news' : null,
      ...equipSaleWindowKeys.filter(gameWindow),
      gameWindow('report') ? 'report' : null,
      mapWindow() ? 'map' : null,
      craftWindow() ? 'craft' : null,
      lifeWindow() ? 'life' : null,
      autoWindow() ? 'auto' : null,
      gameWindow('chan') ? 'chan' : null,
      gameWindow('questdone') ? 'questdone' : null,
      gameWindow('status') ? 'status' : null,
      gameWindow('skill') ? 'skill' : null,
      gameWindow('journal') ? 'journal' : null,
    ].filter(Boolean);
    return { closed, stillOpen };
  }

  if (testCloseNewsButton) {
    testCloseNewsButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'closeWindows' }));
      void startHelper(async signal => {
        const { closed, stillOpen } = await dismissStuckWindowsForTest(signal);
        const ok = !stillOpen.length;
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'closeWindows', result: ok ? 'ok' : 'failed', closed, stillOpen }));
        if (!gameWindow('news') && !equipSaleWindowKeys.some(gameWindow) && !gameWindow('report') && !mapWindow() &&
            !craftWindow() && !lifeWindow() && !autoWindow() && !closed.length) return 'ไม่มีจอที่ค้างในจอนี้';
        return ok ? 'ปิดจอที่ค้างแล้ว: ' + closed.join(', ') : 'ยังปิดไม่ได้: ' + stillOpen.join(', ');
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'closeWindows', error: String(err && err.message || err) }));
        say('ทดสอบปิดจอที่ค้างไม่สำเร็จ');
      });
    });
  }

  if (testCloseShopButton) {
    testCloseShopButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'closeShop' }));
      void startHelper(async signal => {
        if (!shopWindowKeys.some(gameWindow)) return 'ไม่มีหน้าร้าน/คลังในจอนี้';
        await dismissSaleWindows(signal);
        const closed = !shopWindowKeys.some(gameWindow);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'closeShop', result: closed ? 'ok' : 'failed' }));
        return closed ? 'ปิดร้านและคลังแล้ว' : 'ปิดร้านและคลังไม่สำเร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'closeShop', error: String(err && err.message || err) }));
        say('ทดสอบปิดร้านและคลังไม่สำเร็จ');
      });
    });
  }

  if (testSnapshotButton) {
    // ตัวปล่อยจริงไม่ต้องเห็นปุ่มนี้: โปรแกรมหลักตั้งธงปิดไว้แล้ว
    if (globalThis.__NIGHTCAMP_SNAPSHOT_DISABLED__) testSnapshotButton.hidden = true;
    testSnapshotButton.addEventListener('click', () => {
      requestSnapshot('manual');
      say('กำลังถ่ายจอไว้ศึกษา · ดูไฟล์ในโฟลเดอร์ logs');
    });
  }

  goShopButton.addEventListener('click', async () => {
    if (!nightCampLicense.allowed() || scanning || recording || shopTripPending || modeSelect.value !== 'farm') return;
    shopTripPending = goShopButton.disabled = true;
    try {
      if (run) {
        run.abort(switchToShop);
        startButton.disabled = true;
        await runDone;
      }
      if (nightCampLicense.allowed()) await startHelper(returnToShop);
    } finally {
      shopTripPending = goShopButton.disabled = false;
    }
  });

  return (active, code) => {
    if (active) return;
    if (restockDialog.open) restockDialog.close();
    if (run && !licenseStop) {
      const message = code === 'expired' ? 'หยุดแล้ว · ไลเซนส์หมดอายุ'
        : code === 'revoked' ? 'หยุดแล้ว · ไลเซนส์ถูกระงับ' : 'หยุดแล้ว · ระบบรอยืนยันไลเซนส์';
      licenseStop = { message };
      const stopAuto = modeSelect.value === 'farm' || startedAuto;
      run.abort(licenseLocked);
      autoHandoff?.abort(licenseLocked);
      if (stopAuto) licenseStop.autoStopped = stopAutoOnLicenseLoss(startedAuto);
    }
    catalogScan?.abort(licenseLocked);
    recording?.abort(licenseLocked);
  };
}





