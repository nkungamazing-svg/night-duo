/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// ข้อมูลล้วน/ตัวช่วยไม่มีสถานะ (ขั้น 1) — โหลดก่อน farm.js ใน bundle เดียวกัน

function mountNightCampHelper() {
  'use strict';

const preferencesKey = 'nightcamp-farm-helper-settings-v1';
const farmAreasKey = 'nightcamp-farm-areas-v1';
const farmHistoryKey = 'nightcamp-farm-helper-history-v1';
const farmHistoryLimit = 20;

const farmLootKey = 'nightcamp-farm-helper-loot-v1';
const farmLootLimit = 100;
const wikiLootIcons = {
  rune: 'https://play.nightcamp.app/wiki/assets/s2/cg_rune.webp',
  card: 'https://play.nightcamp.app/wiki/assets/p/i_slime.webp'
};
const mapCatalogVersion = 5;
const thaiMapNames = {"Abandoned Apiary":"สวนรังผึ้งร้าง","Abandoned Beacon Tower":"หอสังเกตไฟร้าง","Abandoned Beaver Dam":"เขื่อนบีเวอร์ร้าง","Abandoned Camp Entrance":"ทางเข้าค่ายร้าง","Abandoned Camp, Fire Out":"ค่ายร้างไฟดับ","Abandoned Cliffside Windmill":"กังหันลมร้างริมผา","Abandoned Desert Bandit Fort":"ป้อมโจรทะเลทรายร้าง","Abandoned Floating Village":"หมู่บ้านลอยน้ำร้าง","Abandoned Gold Sluice":"รางร่อนทองร้าง","Abandoned Hillside Farm":"ไร่ร้างหลังเขา","Abandoned Hunter's Cabin":"กระท่อมพรานร้าง","Abandoned Logging Camp":"ค่ายตัดไม้ร้าง","Abandoned Migrant Camp":"ค่ายผู้อพยพร้าง","Abandoned Orange Crystal Mine":"เหมืองร้างผลึกส้ม","Abandoned Pens":"คอกสัตว์ร้าง","Abandoned Pulley Station":"สถานีรอกร้าง","Abandoned Pumpkin Cellar":"โรงบ่มฟักทองร้าง","Abandoned Salt Wharf":"ท่าเรือเกลือร้าง","Abandoned Shipyard":"อู่ต่อเรือร้าง","Abandoned Smithy":"โรงตีเหล็กร้าง","Abandoned Stilt Village":"หมู่บ้านเรือนเสาร้าง","Abandoned Stone Windmill":"กังหันลมหินร้าง","Abandoned Threshing Yard":"ลานนวดข้าวร้าง","Abandoned Travelers' Camp":"ค่ายนักเดินทางร้าง","Abandoned Village":"หมู่บ้านร้าง","Acorn Yard":"ลานลูกโอ๊ก","Amber Sap Forest":"ป่ายางอำพัน","Ammonite Fossil Beach":"หาดซากแอมโมไนต์","Ancient Stone Circle":"วงหินโบราณ","Ant Mine B1":"เหมืองมด ชั้น B1","Ant Mine B2":"เหมืองมด ชั้น B2","Ant Mine B3 · Queen's Nest":"เหมืองมด ชั้น B3 · รังนางพญา","Antlion Pit Field":"ทุ่งหลุมแมลงช้าง","Apple Hill Ascent":"ทางขึ้นเนินแอปเปิล","Apple Tree With Broken Swing":"ต้นแอปเปิลชิงช้าขาด","Ash Valley":"หุบเขาเถ้า","Ashen Gorge Edge":"ขอบหุบเถ้า","Ashfield":"ทุ่งเถ้าถ่าน","Avalanche Ridge":"สันเขาหิมะถล่ม","Backfence Slums":"ย่านคนจนหลังรั้ว","Basalt Cliff Foot":"เชิงผาหินบะซอลต์","Basalt Shore":"ฝั่งหินบะซอลต์","Bat King's Roost":"รังราชาค้างคาว","Battlefield Descent":"ทางลงสนามรบ","Bee Garden Fence":"รั้วสวนผึ้ง","Bell Tower City":"เมืองหอระฆัง","Bell Tower F1":"หอระฆัง ชั้น 1","Bell Tower F2":"หอระฆัง ชั้น 2","Bell Tower F3":"หอระฆัง ชั้น 3","Bell Tower F4":"หอระฆัง ชั้น 4","Bell Tower F5":"หอระฆัง ชั้น 5","Bell Tower F6":"หอระฆัง ชั้น 6","Bell Tower F7 · Summit":"หอระฆัง ชั้น 7 · ยอดหอ","Beneath the Poison Mother's Roots":"ใต้รากแม่พิษ","Black Iron Gate":"ประตูเหล็กดำ","Black Sand Beach":"หาดทรายดำ","Black Sheep Pen":"คอกแกะดำ","Black Stone Yard Edge":"ขอบลานหินดำ","Blackroot Forest":"ป่ารากดำ","Blacksmoke Vent":"ปากปล่องควันดำ","Blizzard Ridge":"สันเขาพายุหิมะ","Bog Witch's Hut":"กระท่อมแม่มดหนอง","Boiling Poison Mudpots":"บ่อโคลนพิษเดือด","Brewery Yard":"ลานหน้าโรงบ่ม","Broken Sword Memorial":"อนุสรณ์ดาบหัก","Broken Wagon Train":"ขบวนเกวียนหัก","Broken Windmill Pillar":"เสาหินกังหันหัก","Brook Source":"ต้นลำธาร","Caged Hanging Trees":"ดงต้นไม้แขวนกรง","Camp with the Fire Out":"แคมป์ที่ไฟดับ","Campfire Woods":"ป่ากองไฟ","Canal District":"ย่านริมคลอง","Candle Works":"โรงเทียน","Canyon Cart Road":"ทางเกวียนในหุบ","Cargo Dock":"ท่าขนของ","Carnivorous Plant Field Edge":"ขอบทุ่งพืชกินแมลง","Carved Pumpkin Pile":"กองฟักทองแกะสลัก","Catacombs F1":"สุสานใต้ดิน ชั้น 1","Catacombs F2 · King's Chamber":"สุสานใต้ดิน ชั้น 2 · ห้องราชา","Cave Behind the Falls":"ถ้ำหลังม่านน้ำ","Central Market Stall Yard":"ลานแผงตลาดกลาง","Chain Stud Yard":"ลานหมุดโซ่","Chained Floating Isle":"เกาะลอยล่ามโซ่","Charcoal Burning Yard":"ลานเผาถ่าน","Checkpoint Watchtower":"หอสังเกตการณ์ริมด่าน","Cherry and Maple Grove":"สวนเชอร์รี่กับเมเปิล","City Gate":"หน้าประตูเมือง","City Rooftops":"หลังคาเมือง","Clearbrook Frog Marsh":"บึงกบลำธารใส","Cliff Entrance":"ปากทางหน้าผา","Cliff Rope Bridge":"สะพานเชือกข้ามผา","Cliff Summit Path":"ทางขึ้นยอดผา","Cliff-Edge Rockpile":"กองหินบนขอบผา","Clock Tower Square":"ลานหอนาฬิกา","Coffin Mist Hollow":"หุบหมอกโลงศพ","Coffin Pile":"กองโลงศพ","Collapsed Barn":"โรงนาพัง","Cooled Lava Lake":"ทะเลสาบลาวาเย็น","Coral Reef Stone Path":"ทางเดินหินแนวปะการัง","Corn Maze":"เขาวงกตข้าวโพด","Cornfield":"ไร่ข้าวโพด","Courtyard Entrance":"ทางเข้าลาน","Cracked Glacier":"ธารน้ำแข็งแตก","Creekside Gravel Yard":"ลานกรวดริมธาร","Crossing Wait Yard":"ลานคนรอข้ามด่าน","Crystal Hall Entrance":"ทางเข้าโถงผลึก","Dark Forest Entrance":"ปากทางป่ามืด","Dark Lighthouse Isle":"เกาะประภาคารดับ","Dark Root Arbor":"ซุ้มรากดำ","Dark Tree Forest Edge":"ขอบป่าต้นไม้มืด","Dark Tree Gate":"ประตูต้นไม้ดำ","Deep Mine Entrance":"ปากเหมืองลึก","Deep Mushroom Ring":"วงเห็ดลึก","Deep Silver Shaft B4":"ปล่องเงินลึก ชั้น B4","Deep Silver Shaft B5":"ปล่องเงินลึก ชั้น B5","Diggers' Village":"หมู่บ้านคนขุดหลุม","Dormitory Yard":"ลานหน้าหอ","Dragon Egg Lake":"ทะเลสาบไข่มังกร","Dragon Nest Side":"ฝั่งรังมังกร","Dragon Tomb":"สุสานมังกร","Dried Wreath Field":"ทุ่งพวงหรีดแห้ง","Dried-Up Oasis":"โอเอซิสแห้งขอด","Driftash Gorge":"หุบเถ้าลอย","Dripping Sap Path":"ทางยางไม้หยด","Drowned Willow Forest":"ป่าต้นหลิวจมน้ำ","Dry Garden Fountain":"น้ำพุแห้งกลางสวน","Dry Well":"บ่อน้ำแห้ง","Duck-Hunting Blind":"ซุ้มซ่อนล่าเป็ด","Dust Gorge Mouth":"ปากหุบฝุ่น","Dye Pond Yard":"ลานบ่อย้อม","Dying Campfire at the Camp":"กองไฟมอดกลางค่าย","Eagle's Nest Peak":"ยอดรังอินทรี","Eel Fisher's Dock":"ท่าไม้คนจับปลาไหล","Eel Smokehouse":"กระท่อมรมควันปลาไหล","Egg Nest Valley":"หุบรังไข่","End of the Mine Rail":"ปลายรางเหมือง","Eternal Fire Tree":"ต้นไม้ไฟนิรันดร์","Explorers' Camp":"แคมป์นักสำรวจ","Fallen Giant Mushroom":"ต้นเห็ดยักษ์ล้ม","Far Floating Isle":"เกาะลอยไกล","Farm Fence":"รั้วไร่","Farm Front Meadow":"ทุ่งหญ้าหน้าไร่","Farmhouse Yard":"ลานบ้านไร่","Fern Gorge Mouth":"ปากหุบเฟิร์น","Fieldside Quarry F1":"เหมืองหินริมทุ่ง ชั้น 1","Fieldside Quarry F2":"เหมืองหินริมทุ่ง ชั้น 2","Fieldside Quarry F3":"เหมืองหินริมทุ่ง ชั้น 3","Firefly Falls":"น้ำตกหิ่งห้อย","Firefly Farm":"ฟาร์มหิ่งห้อย","Firefly Lotus Pond":"บ่อบัวหิ่งห้อย","Fishermen's Dock":"ท่าน้ำคนหาปลา","Flesh Tunnel Mouth":"ปากอุโมงค์เนื้อ","Flooded Mine Pump Room":"ห้องสูบน้ำเหมืองท่วม","Fluff Flower Field Edge":"ขอบทุ่งปุยดอกไม้","Forest Camp":"ค่ายกลางป่า","Forest Moon Spring":"บ่อน้ำจันทร์กลางป่า","Fountain Square":"จัตุรัสน้ำพุ","Frozen Lake":"ทะเลสาบน้ำแข็ง","Garden Gate":"ประตูสวน","Geode Hall":"โถงหินจีโอด","Giant Amber Tree":"ต้นอำพันยักษ์","Giant Carnivorous Plant Field":"ทุ่งพืชกินแมลงยักษ์","Giant Chain Pillar":"เสาโซ่ยักษ์","Giant Cocoon Tree":"ต้นรังไหมยักษ์","Giant Dandelion":"ดอกแดนดิไลออนยักษ์","Giant Dandelion Field":"ทุ่งดอกแดนดิไลออนยักษ์","Giant Eagle Nest":"รังอินทรียักษ์","Giant Fern Gorge":"หุบเฟิร์นยักษ์","Giant Fern in the Gorge":"เฟิร์นยักษ์กลางหุบ","Giant Fossil Sunk in the Earth":"ฟอสซิลยักษ์จมดิน","Giant Geode":"จีโอดยักษ์","Giant Honeycomb Tree":"ต้นไม้รวงผึ้งยักษ์","Giant Mangrove Tree":"ต้นโกงกางยักษ์","Giant Millstone Yard":"ลานหินโม่ยักษ์","Giant Mushroom Forest Edge":"ขอบป่าเห็ดยักษ์","Giant Nest Stone Pillar":"เสาหินรังยักษ์","Giant Oak Forest":"ป่าโอ๊กยักษ์","Giant Pitcher Plant":"หม้อพืชยักษ์","Giant Pumpkin Patch":"แปลงฟักทองยักษ์","Giant Ribs Gorge":"หุบซี่โครงยักษ์","Giant Root at the Forest Edge":"รากยักษ์ขอบป่า","Giant Rose Arbor":"ซุ้มกุหลาบยักษ์","Giant Salt Pile":"กองเกลือยักษ์","Giant Sand Pit":"หลุมทรายยักษ์","Giant Scarecrow Yard":"ลานหุ่นไล่กายักษ์","Giant Shell":"เปลือกหอยยักษ์","Giant Sluice Gear":"เฟืองยักษ์ประตูน้ำ","Giant Split Watermelon":"แตงโมยักษ์ผ่าซีก","Giant Water Pump":"เครื่องสูบน้ำยักษ์","Giant Weeping Willow":"หลิวยักษ์ร้องไห้","Giant White-Smoke Stump":"ตอไม้ยักษ์ควันขาว","Giant Wooden Flume":"รางน้ำไม้ยักษ์","Glacier Edge":"ขอบธารน้ำแข็ง","Glowshroom Forest":"ป่าเห็ดเรืองแสง","Glowshroom Root Pond":"สระรากเห็ดเรืองแสง","Glutton's Nest":"รังเจ้าตะกละ","Gnawed Stump":"ตอไม้ถูกแทะ","Gold Digger Path":"ทางขุดทอง","Gorge Mouth":"ปากหุบ","Gravekeeper's House":"บ้านผู้เฝ้าสุสาน","Gravewatch Tower":"หอเฝ้าหลุมศพ","Graveyard Entrance":"ทางเข้าสุสาน","Great Beached Ship":"เรือใหญ่เกยตื้น","Great Boiling Mud Pit":"บ่อโคลนเดือดใหญ่","Great Cage Tree":"ต้นไม้กรงใหญ่","Great Chimney":"ปล่องไฟใหญ่","Great Crystal Chamber":"ห้องผลึกใหญ่","Great Log Dam":"เขื่อนท่อนไม้ใหญ่","Great Lotus Marsh":"บึงบัวใหญ่","Great Raft House":"บ้านแพหลังใหญ่","Great Reef Rock":"หินโสโครกใหญ่","Great Smokestack":"ปล่องควันใหญ่","Great Warehouse":"โกดังใหญ่","Great Waterfall Curtain":"ม่านน้ำตกใหญ่","Great Wreath Stone Gate":"ประตูหินพวงหรีดใหญ่","Hanging Mine Rails":"ทางรางเหมืองแขวน","Harbor Yard":"ลานท่าเรือ","Harborside Crane":"ปั้นจั่นริมท่า","Hardpacked Sand Path":"ทางทรายแข็ง","Head-High Grassland":"ทุ่งหญ้าสูงท่วมหัว","Head-High Reed Thicket":"ดงกกท่วมหัว","Heart of the Ancient Forest":"ใจกลางป่าโบราณ","Heart of the Canyon":"ใจกลางหุบผา","Heart of the Poison Swamp":"ใจกลางหนองพิษ","Hilltop Flower Arbor":"ซุ้มดอกไม้กลางเนิน","Hot Steam Path":"ทางไอน้ำร้อน","Hunter's Hut Front":"หน้ากระท่อมพราน","Hunter's Trail":"ทางเดินพราน","Ice Waterfall":"น้ำตกน้ำแข็ง","In the Labyrinth":"ในเขาวงกต","Inn Front":"หน้าโรงเตี๊ยม","Inner Mushroom Forest":"ป่าเห็ดชั้นใน","Island Harbor":"ท่าเรือเกาะ","Keeper's House Front":"หน้าบ้านผู้เฝ้า","Lake Arena":"เวทีประลองกลางทะเลสาบ","Lake Island":"เกาะกลางทะเลสาบ","Lighthouse Foot":"ตีนประภาคาร","Lighthouse Island Stone Pier":"ท่าหินเกาะประภาคาร","Little Stone Yard":"ลานหินเล็ก","Log Pile in the Creek":"กองซุงติดลำธาร","Logjam Creek":"ลำธารซุงติด","Lost Travelers' Cairn":"กองหินคนหลงทาง","Mangrove Forest Edge":"ขอบป่าชายเลน","Market Entrance":"ทางเข้าตลาด","Market of No Morning":"ตลาดเช้าที่ไม่มีเช้า","Maze Entrance":"ทางเข้าเขาวงกต","Meadowside Bat Cave":"ถ้ำค้างคาวริมทุ่ง","Meteor Shaft F1":"ปล่องดาวตก ชั้น 1","Meteor Shaft F2":"ปล่องดาวตก ชั้น 2","Meteor Shaft F3":"ปล่องดาวตก ชั้น 3","Meteor Shaft F4":"ปล่องดาวตก ชั้น 4","Meteor Shaft F5":"ปล่องดาวตก ชั้น 5","Meteor Shaft F6":"ปล่องดาวตก ชั้น 6","Meteor Shaft F7":"ปล่องดาวตก ชั้น 7","Migrant Road":"ถนนผู้อพยพ","Mine Lift Shaft":"ปล่องลิฟต์เหมือง","Mist Gorge Mouth":"ปากหุบหมอก","Mistcap Falls Summit":"ยอดน้ำตกหมอกลอย","Moat Bank":"ริมคูเมือง","Moon Well Edge":"ขอบบ่อน้ำจันทร์","Moonlit Lotus Marsh":"บึงบัวใต้จันทร์","Moonlit Meadow":"ทุ่งหญ้าแสงจันทร์","Moonlit Melon Patch":"ไร่แตงโมใต้จันทร์","Moonshadow Marsh":"บึงเงาจันทร์","Mountain Pass Mouth":"ปากช่องเขา","Mud Pit Edge":"ขอบบ่อโคลน","Muddy Road":"ทางดินโคลน","Mushroom King Yard":"ลานราชาเห็ด","Mushroom Pond Bank":"ริมสระเห็ด","Mushroom Web Curtain":"ม่านใยเห็ด","Nameless Graveyard":"สุสานคนนิรนาม","Nightbloom Hill":"เนินดอกไม้กลางคืน","North of the Thick Mist":"ฝั่งเหนือหมอกหนา","Northmist Peak":"ยอดเขาหมอกเหนือ","Northward Trail":"เส้นทางขึ้นเหนือ","Oak Stump Squirrel Tower":"ตอโอ๊กหอคอยกระรอก","Oasis Edge":"ขอบโอเอซิส","Observatory Foundation":"ฐานหอสังเกตการณ์","Obsidian Flats":"ลานหินออบซิเดียน","Oil Marsh Edge":"ขอบหนองน้ำมัน","Old Battlefield":"สนามรบเก่ากลางทุ่ง","Old Grave Row":"แถวหลุมศพเก่า","Old Graveyard Behind the Hill":"สุสานเก่าหลังเนิน","Old Graveyard Gate":"ประตูสุสานเก่า","Old Harbor":"ท่าเรือเก่า","Old Royal Tomb":"สุสานหลวงเก่า","Old Sluice Gate":"ประตูน้ำเก่า","Old Stone Tower":"หอหินเก่า","Orange Crystal Deep Mine":"เหมืองลึกผลึกส้ม","Our Farmhouse Yard":"ลานบ้านไร่ของเรา","Our Vegetable Plot":"แปลงผักของเรา","Outer Cornfield":"ทุ่งข้าวโพดรอบนอก","Outer Wall District":"ย่านนอกกำแพง","Owl Observatory F1":"หอดูดาวนกฮูก ชั้น 1","Owl Observatory F2":"หอดูดาวนกฮูก ชั้น 2","Owl Observatory F3 · Star Dome":"หอดูดาวนกฮูก ชั้น 3 · โดมดาว","Path Back to the Ancient Forest":"ทางกลับป่าโบราณ","Path Back to the Meadow":"ทางกลับทุ่งหญ้า","Path Back to the Mushroom Forest":"ทางกลับป่าเห็ด","Path from the Pens":"ทางจากคอกสัตว์","Pear Orchard":"สวนสาลี่","Pillar-House Village Center":"กลางหมู่บ้านเรือนเสา","Pine Forest Edge":"ชายป่าสน","Pitch-Black Southern Forest":"ป่าใต้ที่มืดสนิท","Poison Bog Edge":"ขอบหนองพิษ","Poison Brewing Yard":"ลานต้มพิษ","Poison Cocoon Forest":"ป่ารังไหมพิษ","Poison Gatherers' Village":"หมู่บ้านคนเก็บพิษ","Poison Mangrove Swamp":"หนองพิษป่าชายเลน","Poison Village Entrance":"ทางเข้าหมู่บ้านพิษ","Primeval Forest":"ป่าดึกดำบรรพ์","Primeval Hot Springs":"บ่อน้ำร้อนดึกดำบรรพ์","Pterosaur Roost Cliff":"ผารังเทอโรซอร์","Pump Windmill Yard":"ลานกังหันสูบน้ำ","Pumpkin Patch":"ไร่ฟักทอง","Puppet Room":"ห้องหุ่นไม้","Purple Heather Moor":"ทุ่งเฮเทอร์ม่วง","Purple Spore Hollow":"หุบสปอร์ม่วง","Raft Dock Entrance":"ท่าแพทางเข้า","Rail Path to the Camp":"ทางรางเข้าค่าย","Rail Path to the Pump Room":"ทางรางลงห้องสูบน้ำ","Red Rock Cliffs":"ผาหินแดง","Reed Thicket Path":"ทางเดินในดงกก","Reef Rocks":"แนวหินโสโครก","Ridge Ascent":"ทางขึ้นสันเขา","Riverbank":"ริมฝั่งแม่น้ำ","Riverside Mill":"โรงสีริมน้ำ","Riverside Smokehouse":"โรงรมควันริมน้ำ","Road to the Threshing Yard":"ทางไปลานนวดข้าว","Roadside Inn":"โรงเตี๊ยมกลางทาง","Roadside Rest Pavilion":"ศาลาพักริมทาง","Roadside Slime Field":"ทุ่งสไลม์ริมทาง","Roof Edge":"ขอบหลังคา","Root Forest Entrance":"ทางเข้าป่าราก","Rootfire Yard":"ลานรากชิงไฟ","Rope Bridge End":"ปลายสะพานเชือก","Rose Thorn Path":"ทางหนามกุหลาบ","Rotten Plank Path":"ทางไม้กระดานผุ","Ruined Chapel Graveyard":"เนินสุสานโบสถ์ร้าง","Ruined Chapel Yard":"ลานโบสถ์ร้าง","Ruined Stable":"คอกม้าพัง","Salt Bridge Checkpoint":"ด่านสะพานเกลือ","Salt Paddy Bank":"คันนาเกลือ","Salt Warehouse":"โกดังเกลือ","Sand Dune Before the Fort":"เนินทรายหน้าป้อม","Sandstone Pillar Gorge":"หุบเสาหินทราย","Sandstone Pillar Grove":"ดงเสาหินทราย","Scorpion King Pit":"หลุมราชาแมงป่อง","Shadow Gate":"ปากทางเงา","Shadowmist Lake":"ทะเลสาบหมอกเงา","Shepherd's Hut":"กระท่อมคนเลี้ยงแกะ","Ship Graveyard Isle":"เกาะสุสานเรือ","Shipwreck Beach":"หาดซากเรือ","Shipwreck Pile Entrance":"ทางเข้ากองซากเรือ","Shipwreck in the Mist":"ซากเรือในหมอก","Silent Farm":"ไร่เงียบงัน","Silent Shadow Path":"ทางเดินเงาไร้เสียง","Silkweb Path":"ทางใยไหม","Sleeping Volcano":"ภูเขาไฟหลับ","Sluice Gate Walkway":"ทางเดินริมประตูน้ำ","Small Harbor":"ท่าเรือเล็ก","Smokestack Ascent":"ทางขึ้นปล่องควัน","Smoldering Burnt Forest":"ป่าไหม้ถ่านคุ","Snow-Crushed Hut":"กระท่อมโดนหิมะทับ","Snowbound Hut":"กระท่อมจมหิมะ","Snowy Pine Forest":"ป่าสนหิมะ","Spore Gorge Descent":"ทางลงหุบสปอร์","Spore Tower Mushrooms":"เห็ดหอคอยสปอร์","Spring Cave":"ถ้ำตาน้ำ","Spring Cave Mouth":"ปากถ้ำตาน้ำ","Sprite Mushroom Village":"หมู่บ้านเห็ดพราย","Stable Yard":"ลานคอกม้า","Stacked Boat Pile":"กองเรือซ้อนสูง","Star Pit F1 · Glass Floor":"หลุมดาว ชั้น 1 · พื้นแก้ว","Star Pit F2 · Heart of the Star":"หลุมดาว ชั้น 2 · ใจกลางดาว","Statue Garden Gate":"ประตูสวนรูปปั้น","Stepped Falls":"น้ำตกขั้นบันได","Stepped Limestone Yard":"ลานหินปูนขั้นบันได","Still Moat":"คูเมืองน้ำนิ่ง","Still-Burning Forest":"ป่าที่ยังไหม้","Stilled Windmill":"กังหันลมหยุดหมุน","Stone Circle in the Field":"วงหินกลางทุ่ง","Stone Frog Yard":"ลานกบหิน","Stone Hut With Grass Roof":"กระท่อมหินหลังคาหญ้า","Stone Path in the Field":"ทางหินกลางทุ่ง","Stone Pier in the Lava":"ท่าหินกลางลาวา","Storm Shelter":"ที่หลบพายุ","Stump Field Edge":"ขอบทุ่งตอไม้","Sunken Drawbridge":"สะพานชักจม","Sunken Stone Path":"ทางหินจมน้ำ","Tall Grass Field Edge":"ขอบทุ่งหญ้าสูง","Tannery Alley":"ตรอกโรงฟอก","Tannery District":"ย่านโรงฟอกหนัง","Tar Bog":"หนองน้ำมันดิน","Temple District":"ย่านวิหาร","Temple District Gate":"ประตูย่านวิหาร","Temple Ledger Hall F1":"หอบัญชีใต้วิหาร ชั้น 1","Temple Ledger Hall F2 · Ledger Room":"หอบัญชีใต้วิหาร ชั้น 2 · ห้องบัญชี","Temple Puppet Works F1 · Cells":"โรงหุ่นใต้วิหาร ชั้น 1 · ห้องขัง","Temple Puppet Works F2 · Workbench":"โรงหุ่นใต้วิหาร ชั้น 2 · โต๊ะช่าง","The Highlands":"ที่ราบสูง","The House With a Lantern Still Lit":"บ้านที่ยังมีตะเกียง","The North":"ทางเหนือ","The Red South":"แดนใต้สีแดง","Thorned Flesh Hollow":"โพรงเนื้อหนาม","Thornrose Hill":"เนินกุหลาบหนาม","Tidal Mangrove":"ป่าชายเลนน้ำขึ้น","Travelers' Graveyard":"สุสานคนเดินทาง","Twin Obsidian Pillars":"เสาออบซิเดียนคู่","Under the Clock Tower":"ใต้หอนาฬิกา","Under the Fallen Mushroom Cap":"ใต้หมวกเห็ดล้ม","Under the Giant Ribs":"ใต้ซี่โครงยักษ์","Under the Water-Pump Wheel":"ใต้กังหันสูบน้ำ","Underground Workers' Camp":"ค่ายคนงานใต้ดิน","Unfinished Ship Frame":"โครงเรือไม่เสร็จ","Venom Mother Roots":"รากต้นแม่พิษ","Venom Root Cave B1":"ถ้ำรากแม่พิษ B1","Venom Root Cave B2 · Heart":"ถ้ำรากแม่พิษ B2 · หัวใจ","Village Entrance":"ทางเข้าหมู่บ้าน","Volcano Crater F1":"ปล่องภูเขาไฟ ชั้น 1","Volcano Crater F2 · Dragon Den":"ปล่องภูเขาไฟ ชั้น 2 · ถ้ำมังกร","Wanderers' Tent":"เต็นท์คนเร่ร่อน","Warden's Castle":"ปราสาทเจ้าด่าน","Waterfall Pool":"แอ่งน้ำตก","Waterfall Rock Yard":"ลานหินริมน้ำตก","Waterfall Steps":"ขั้นบันไดน้ำตก","Waterfall Summit Path":"ทางขึ้นยอดน้ำตก","Waterfall's End":"ปลายน้ำตก","Waterfront Warehouses":"ย่านโกดังริมน้ำ","Watermelon Farm Entrance":"ทางเข้าไร่แตงโม","Way Down to the Pumpkin Farm":"ทางลงไร่ฟักทอง","Weeping Fountain":"น้ำพุร้องไห้","Weeping Statue Garden":"สวนรูปปั้นร้องไห้","Well Yard Entrance":"ทางเข้าลานบ่อน้ำ","Wet Cliffside Path":"ทางเปียกริมหน้าผา","Whistlewind Cliff Plains":"ทุ่งลมหวีดหน้าผา","Whistling Pillar Pass":"ช่องเขาเสาหินหวีด","Whistling Stone Pillar":"เสาหินรูหวีด","White Bell Yard":"ลานระฆังขาว","White Salt Flats":"นาเกลือขาว","White Statue Garden":"สวนรูปปั้นขาว","Whitesmoke Stump Field":"ทุ่งตอไม้ควันขาว","Wild Apple Hill":"เนินแอปเปิลป่า","Wildfire Edge":"ขอบไฟป่า","Windborne Rock Isle":"เกาะหินลอยลม","Windmill Village":"หมู่บ้านกังหันลม","Windswept Cliff Top":"ยอดผาลมแรง","Windy Path":"ทางลมแรง","Wooden Bridge Entrance":"สะพานไม้ทางเข้า","Wooden Bridgehead":"หัวสะพานไม้","Wooden Fort on the Rock":"ป้อมไม้บนหิน","Wooden River Bridge":"สะพานไม้ข้ามแม่น้ำ","Woodpile Yard":"ลานกองไม้","Wreath Field Entrance":"ทางเข้าทุ่งพวงหรีด","Wrecked Wagon Train":"ขบวนเกวียนล่ม"};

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

const mapSortModes = {
  'level-asc': { field: 'level', direction: 1 },
  'level-desc': { field: 'level', direction: -1 },
  'exp-asc': { field: 'exp', direction: 1 },
  'exp-desc': { field: 'exp', direction: -1 }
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
// จำนวนรอบกู้ต่อ (รอ 30 วิ) หลังลองปกติครบ farmRetryLimit ครั้ง: ครบแล้วตัวรันโยนข้อผิดพลาดจบ ไม่วนไม่จบ
const farmRecoveryLimit = 3;
const farmRestartDelayMs = 30000;
// เริ่มใหม่อัตโนมัติไม่จำกัดครั้ง แต่แจ้งเสียง/Discord เฉพาะครั้งแรก ๆ (1–3) หลังจากนั้นเงียบ
// รีเซ็ตโควต้าแจ้งเตือนเมื่อรอบก่อนหน้ายาว >= 10 นาที (ทำงานปกติต่อเนื่อง)
const farmRestartNotifyLimit = 3;
const farmRestartNotifyResetMs = 10 * 60 * 1000;

const warpAttemptLimit = 3; // ลองวาร์ปซ้ำได้สูงสุด 3 รอบ ถ้าเกมยังไม่ย้ายแมพ (เซิร์ฟปิงเยอะ) แล้วค่อยเดิน

const potionSizeOptions = '<option value="off">ข้ามยาชนิดนี้</option><option>S</option><option>M</option><option>L</option>';

const ratioOptions = max => Array.from({ length: Math.round(max / 0.05) + 1 }, (_, index) => {
  const value = Number((index * 0.05).toFixed(2));
  return `<option value="${value}">${value ? Math.round(value * 100) + '%' : 'ไม่ใช้'}</option>`;
}).join('');

const repairAtOptions = [10, 20, 30, 50]
  .map(value => `<option value="${value}">${value}%</option>`).join('');
const travelHealAtOptions = [0.3, 0.4, 0.5, 0.6, 0.7]
  .map(value => `<option value="${value}">${value * 100}%</option>`).join('');
const lowWarpAtOptions = [0.1, 0.15, 0.2, 0.25, 0.3, 0.4]
  .map(value => `<option value="${value}">${value * 100}%</option>`).join('');
function visible(selector, scope = document) {
  return [...scope.querySelectorAll(selector)].find(element =>
    element.getClientRects().length && getComputedStyle(element).visibility === 'visible');
}

const gameUsesThai = () => /^th\b/i.test(document.documentElement.lang || '') ||
  /[\u0E00-\u0E7F]/.test(visible('#sq [data-f="zone"]')?.textContent || '');
const mapLabel = name => gameUsesThai() ? (thaiMapNames[name] || name) : name;
const subzoneParent = value => farmSubzones.get(value) || farmSubzones.get(canonicalMapName(value));
const mapFitStates = {
  fit: { text: 'เหมาะกับเลเวล', pattern: ThaiPatterns.mapFit.fit },
  hard: { text: 'ยังยาก', pattern: ThaiPatterns.mapFit.hard },
  easy: { text: 'ง่ายไป EXP น้อย', pattern: ThaiPatterns.mapFit.easy }
};

const forestCampZone = ThaiPatterns.forestCampZone;

const farmDailyKey = 'nightcamp-farm-helper-daily-v1';
const farmDailyLimit = 30;

const postReviveWarpSettleMs = 1500;
const helperWarpCooldownMs = 1550; // The game ignores another warp within 1,500 ms.

const switchToShop = Symbol('switch to shop');
const licenseLocked = Symbol('license locked');

const ratioPref = (value, fallback, min = 0, max = 1) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number * 100) / 100));
};

// เพดาน 85%: สุ่ม ±5% แต่ค่าที่สุ่มได้ต้องไม่ถึง 90% เพราะเกมจะหยุดทุกอย่างทันที (85% → สูงสุด 89%)
const sellAtOptions = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]
  .map(value => `<option value="${value}">${Math.round(value * 100)}%</option>`).join('');

const coinPref = value => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

// ลำดับขั้นกลับค่ายที่ลากสลับได้ · ขายวัสดุล็อกเป็นขั้นแรกเสมอ (ต้องเปิดร้านและอ่านยอดเงินก่อน) ไม่อยู่ในรายการนี้
const campStepIds = ['sellEquip', 'depositEquip', 'depositMaterials', 'repair'];
const campStepOrder = (saved) => {
  const valid = (Array.isArray(saved) ? saved : []).filter(id => campStepIds.includes(id));
  return [...new Set([...valid, ...campStepIds])];
};

// โหมดสกิล: ช่องสกิลตาม data-k ในเกม q/e/r/f/3/4/5/6 · วินาทีต่อสกิล = ช่วงห่างขั้นต่ำ (0 = กดทันทีที่พร้อม)
const skillSlotIds = ['q', 'e', 'r', 'f', '3', '4', '5', '6'];
const skillModeOrder = (saved) => {
  const valid = (Array.isArray(saved) ? saved : []).filter(id => skillSlotIds.includes(id));
  return [...new Set([...valid, ...skillSlotIds])];
};
// ชุดสกิลที่เปิดใช้: ไม่มีค่าเก่า = เปิด Q/E/R ตามเดิม · มีค่าเก่า = ใช้ตามนั้น (ว่าง = ปิดทุกตัว) ตัดตัวแปลก/ซ้ำทิ้ง
const skillEnabledSet = (saved) => new Set(
  (Array.isArray(saved) ? saved : ['q', 'e', 'r']).filter(id => skillSlotIds.includes(id)));
// ค่าจำนวนเต็มในช่วงที่กำหนด: ว่าง/อ่านไม่ได้ = ค่าเริ่มต้น · ตัวเลขเกินช่วงให้หนีบเข้าช่วง ไม่ใช่กลับเป็นค่าอื่น
const clampedIntPref = (value, fallback, min, max) => {
  if (typeof value !== 'number' && typeof value !== 'string') return fallback;
  const n = Number(value);
  return Number.isFinite(n) && value !== '' ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
// วินาทีต่อสกิลเป็นทศนิยมขั้น 0.5 (0 = อัตโนมัติ) · ค่าเก่าทั้งหมดปัดลงขั้น 0.5 ที่ไม่เกินค่าที่ตั้งไว้
// ข้อความในช่องแบบตัวอย่าง "4.5 วิ" อ่านได้เหมือนพิมพ์เลขตรง ๆ · อ่านเลขไม่ได้คืน null ให้ผู้เรียกตัดสินใจว่าจะทิ้งค่าที่พิมพ์หรือคืนค่าเดิม
const clampedHalfSecondPref = (value) => {
  let text = value;
  if (typeof value === 'string') {
    text = value.trim().replace(/วิ$/, '').trim();
    if (text === '' || text === 'อัตโนมัติ') return 0;
  } else if (typeof value !== 'number') return null;
  const n = Number(text);
  return Number.isFinite(n) ? Math.min(300, Math.max(0, Math.floor(n * 2) / 2)) : null;
};
const skillSecondsMap = (saved) => Object.fromEntries(
  skillSlotIds.map(id => [id, clampedHalfSecondPref(saved?.[id])]));
// นาทีสำหรับช่อง 9/0 (pot3/pot4): ช่วง 1–240 นาที ค่าเริ่ม 30 นาที
// ช่อง 9/0 ใส่อะไรก็ได้ตามที่ผู้ใช้ต้องการ (อาหาร/ยา/บัฟ): ชนิดที่ตั้งไว้เลือกว่าจะกันกดซ้ำจากแถบบัฟไหม
// ชนิดบัฟ EXP/Job เดิม = กันกดซ้ำเมื่อบัฟชื่อนั้นยังอยู่ · ชนิดอื่น (อาหาร/ยา/บัฟอื่น) = ใช้รอบนาทีอย่างเดียว ไม่เดาชื่อบัฟ
const timedSlotKinds = ['exp', 'job', 'buff', 'food', 'potion'];
const timedSlotKindPref = (value, fallback) => timedSlotKinds.includes(value) ? value : fallback;
const buffExpPattern = /EXP|ประสบการณ์/i;
const buffJobPattern = /Job|อาชีพ|จ๊อบ/i;
const timedSlotPattern = (kind) => kind === 'exp' ? buffExpPattern : kind === 'job' ? buffJobPattern : null;
// บัฟนั้นยังอยู่จริงไหม: อ่านแถบบัฟสดจาก DOM รอบนี้เลย ไม่ใช้ค่าแคช
// ไม่พบแถบ/อ่านไม่ได้ = ไม่ยืนยันว่ามีบัฟ (คืน false) ตัวกดจะตัดสินต่อจากรอบนาทีและจำนวนของในช่อง
const buffActive = (pattern) => {
  if (!pattern) return false;
  try {
    const strip = document.querySelector('#sq [data-p="buffs"]');
    if (!strip) return false;
    return [...strip.querySelectorAll('[data-a="buff"]')]
      .some(el => el.getClientRects().length &&
        getComputedStyle(el).visibility === 'visible' &&
        pattern.test(el.title || el.getAttribute?.('title') || ''));
  } catch { return false; }
};
