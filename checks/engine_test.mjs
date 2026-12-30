// 引擎测试：用一块假格子（地中海上随便一处）跑格子、事件、示踪、推演，再用欧洲格子跑「惩罚」内容包的规则；
// 并检查引擎和地区、题材无关：源码里不能有任何内容包的专用字眼（台湾地图的县市、选举，或惩罚推演的尼采、偿还）。
// 同一份引擎也用在台湾 Civ 地图（spark097/taiwan），两边的这个测试应保持一致。执行：node checks/engine_test.mjs
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
globalThis.h3 = require('../web/vendor/h3-js.umd.js');
const engine = new URL('../web/engine/', import.meta.url);
const { makeGrid } = await import(new URL('grid.js', engine));
const { placeEvents, groupByCell, eventsWhere, artNames } = await import(new URL('events.js', engine));
const { track, legs, along } = await import(new URL('tracer.js', engine));
const { rng, space, simulate, runMany, share, wins, layers, spread } = await import(new URL('sim.js', engine));
const { stack } = await import(new URL('stack.js', engine));

let n = 0;
const ok = (name, f) => { f(); n++; console.log('ok  ' + name); };

// 一块 res 5 的格子，切成东西两区、各区再分南北
const origin = h3.latLngToCell(38, 15, 5);
const cells = h3.gridDisk(origin, 6).map(id => {
  const [lat, lng] = h3.cellToLatLng(id);
  return { h3: id, region: lng < 15 ? 'W' : 'E', part: lat < 38 ? 'S' : 'N' };
});
const grid = makeGrid(cells, { levels: ['region', 'part'] });

ok('格子：边界按层分开', () => {
  assert.equal(grid.res, 5);
  assert.ok(grid.boundaries[0].length > 0 && grid.boundaries[1].length > 0);
  assert.deepEqual([...grid.byParent[1].keys()].sort(), ['E', 'W']);
  for (const path of grid.boundaries[0]) assert.equal(path.length, 2);
});
ok('格子：外框与名称', () => {
  assert.ok(grid.outline('W', c => c.region === 'W').length > 0);
  const labels = grid.labels(c => c.region + c.part);
  assert.equal(labels.length, 4);
  for (const l of labels) assert.equal(l.cell.region + l.cell.part, l.key);   // 名称落在自己的组里
});
ok('格子：海上的点挪到最近的格子', () => {
  const [lat, lng] = h3.cellToLatLng(h3.gridDisk(origin, 8).find(c => !grid.byId.has(c)));
  assert.ok(grid.byId.has(grid.cellOf(lat, lng)));
});

const events = placeEvents([
  { id: 'a', at: '1100', type: 'x', places: [{ lat: 38, lng: 15 }] },
  { id: 'b', at: '1000', type: 'y', places: [{ lat: 38, lng: 15 }, { lat: 38.3, lng: 15.6 }] },
  { id: 'c', at: '1200', type: 'x', places: [{ lat: 37.6, lng: 14.5 }] }
], grid);
ok('事件：同格合并，按时间排', () => {
  const g = groupByCell(events, ['x', 'y']);
  const home = g.find(c => c.cell === grid.cellOf(38, 15));
  assert.deepEqual(home.events.map(e => e.id), ['b', 'a']);
  assert.equal(home.art, 'mix-x-y');
  assert.deepEqual(artNames(['x', 'y', 'z']).length, 7);
});
ok('事件：回溯某区，新的在前', () => {
  const west = eventsWhere(events, c => grid.byId.get(c).region === 'W');
  assert.equal(west[0].id, 'c');
});
ok('示踪：路线连起各站', () => {
  const route = legs(events.map(e => e.places[0].spot));
  assert.equal(route.length, 1);   // a、b 同一格，不画
  assert.deepEqual(along(track([0, 0], [1, 0]), 1), [1, 0]);
});

const sp = space(cells.map(c => c.h3), grid.neighbors);
const four = ['甲', '乙', '丙', '丁'].map((id, i) => ({ id, grab: 0.3 + i * 0.05, fight: 0.4, enter: i * 3 }));
const config = { space: sp, groups: four, rule: spread, turns: 20, every: 5,
  init: w => four.forEach((_, g) => { w.owner[g * 30] = g; }) };
ok('推演：同一个种子，结果一样', () => {
  const a = simulate({ ...config, seed: 7 }), b = simulate({ ...config, seed: 7 }), c = simulate({ ...config, seed: 8 });
  assert.deepEqual(a.owner, b.owner);
  assert.notDeepEqual(a.owner, c.owner);
  assert.equal(a.frames.length, 5);
  assert.equal(rng(1)(), rng(1)());
});
ok('推演：四个群体跑 30 次', () => {
  const runs = runMany(30, config);
  assert.equal(runs.length, 30);
  assert.ok(wins(runs, 4).reduce((s, v) => s + v, 0) >= 30);
  const s = share(runs, 4);
  for (let i = 0; i < sp.N; i++) assert.ok(s[i * 4] + s[i * 4 + 1] + s[i * 4 + 2] + s[i * 4 + 3] <= 1 + 1e-6);
  assert.equal(layers(0b1011), 3);
});
ok('推演：晚出场的群体在 enter 之前不动', () => {
  const r = simulate({ ...config, seed: 3 });
  assert.equal(r.counts[5][3], 1);   // 丁第 9 回合才出场，第 5 回合还只有起点一格
});

// 谱系内容包：「惩罚」是源头式（意义从真实事件出来，沿结构层传）；「罪责」「世俗」仍是群体式、背景式（画面上先拿掉，规则和检查保留）；每格存各意义的比例
const R = await import('../web/packs/punish/rule.js');
const ST = await import('../web/packs/punish/structure.js');
const eu = JSON.parse(readFileSync(new URL('../web/packs/punish/data/cells.json', import.meta.url)));
const eus = space(eu.cells, R.links(makeGrid(eu.cells.map(h3 => ({ h3 }))), eu.sea)), world = ST.makeWorld(eu.cells);
const P = R.conceptIndex('punish'), Gu = R.conceptIndex('guilt'), Se = R.conceptIndex('secular');
const sim = o => R.simulate({ space: eus, world, ...o });
const runs30 = Array.from({ length: R.RUNS }, (_, k) => sim({ seed: 1 + k, frames: k < 3 }));
const total = (rs, c, g) => rs.reduce((s, r) => s + r.concepts[c].counts.at(-1)[g], 0);
ok('谱系：欧洲格子上跑 30 次', () => {
  assert.deepEqual(sim({ seed: 11 }).concepts[P].frames.at(-1), sim({ seed: 11 }).concepts[P].frames.at(-1));
  assert.equal(runs30[0].concepts[P].frames.length, R.TURNS / R.EVERY + 1);
  // 每格的比例加起来是 1（存成 0–255，容许四舍五入）或 0（还没有意义）
  for (const c of [P, Gu, Se]) for (const a of [runs30[0].concepts[c].frames[10], runs30[0].concepts[c].frames.at(-1)]) for (let i = 0; i < eus.N; i++) {
    const n = a[i * 4] + a[i * 4 + 1] + a[i * 4 + 2] + a[i * 4 + 3];
    assert.ok(n === 0 || Math.abs(n - R.Q) <= 2, `第 ${i} 格比例加起来是 ${n}`);
  }
  for (const c of [P, Gu]) {
    const sum = R.summary(runs30, c);
    assert.ok(sum.multi > .5, '最后一回合大多数格子应是两种以上意义的混合：' + sum.multi);
    assert.ok(sum.kinds > 1 && sum.kinds <= 4 && sum.mix > 0 && sum.mix < 1, JSON.stringify(sum));
  }
  assert.ok(new Set(runs30.map(r => R.top(r.concepts[Gu].frames.at(-1), 1000))).size >= 2, '罪责：30 次里同一格比例最高的意义都一样');
});
ok('谱系：旧意义变少但不归零', () => {
  const r = runs30[2], i = r.starts[0].cell, rome = R.sourcesOf(P, world)[0].cell;   // 最早的意义：罪责在第一个群体的起点，惩罚在十二表法的罗马
  assert.ok(r.concepts[Gu].frames.at(-1)[i * 4] > 0, '罪责：最早的意义在自己的起点被改写到零');
  assert.ok(r.concepts[P].frames.at(-1)[rome * 4] > 0, '惩罚：偿还在罗马被改写到零');
});
ok('结构层：每格有区，三层都有出处，档次和证据都齐', () => {
  assert.ok(world.region.every(r => r >= 0 && r < ST.REGIONS.length));
  for (const id of ST.LAYER_IDS) {
    const L = ST.LAYERS[id];
    assert.ok(L.why && L.group && R.groupIndex(L.group) >= 0, id);
    for (const r of ST.REGIONS) assert.ok(L.levels[r.id]?.length === ST.ERAS.length && L.levels[r.id].every(m => m in ST.LEVEL), `${id} 缺 ${r.id}`);
  }
  // 罗马（意大利）古代的罗马法是「高」，证据强；不列颠是「低」
  const it = ST.regionOf(41.9, 12.5), br = ST.regionOf(52, -1);
  assert.equal(ST.REGIONS[it].id, 'italy'); assert.equal(ST.REGIONS[br].id, 'britain');
  assert.deepEqual([ST.levelOf('law', it, 0).mark, ST.levelOf('law', it, 0).evidence, ST.levelOf('law', br, 0).mark], ['H', 2, 'L']);
});
ok('结构层：力量随地区、时代变；关掉就回到常数', () => {
  const it = world.region.indexOf(ST.regionOf(41.9, 12.5)), br = world.region.indexOf(ST.regionOf(52, -1)), cr = R.groupIndex('creditor'), G = R.GROUPS.length;
  const anc = R.fieldAt(world, 100, { events: false }).force;
  assert.ok(anc[it * G + cr] > anc[br * G + cr], '古代意大利的债权人应比不列颠强');
  const off = R.fieldAt(world, 100, { structure: false, events: false }).force;
  assert.ok(off.every((v, k) => Math.abs(v - R.GROUPS[k % G].force) < 1e-6));
});
ok('事件：发生后才有效，效果随距离递减', () => {
  const G = R.GROUPS.length, pr = R.groupIndex('priest'), rome = eus.N && world.region.findIndex((r, i) => Math.abs(world.lat[i] - 41.9) < .3 && Math.abs(world.lng[i] - 12.5) < .3);
  const far = world.lat.findIndex(v => v > 65);
  const before = R.fieldAt(world, 1200).force, after = R.fieldAt(world, 1216).force;
  assert.ok(after[rome * G + pr] > before[rome * G + pr] * 1.3, '第四次拉特兰会议后罗马的祭司应变强');
  assert.ok(after[far * G + pr] / before[far * G + pr] < after[rome * G + pr] / before[rome * G + pr], '离得远效果应较小');
  for (const e of R.EVENTS) assert.ok(e.year && e.place?.length === 3 && e.why && [0, 1, 2].includes(e.evidence) && e.effects.length, e.id);
});
ok('罪责：群体变弱，它推动的意义变少；惩罚不受群体影响', () => {
  const pr = R.GROUPS[R.groupIndex('priest')], weak = Array.from({ length: 10 }, (_, k) => sim({ seed: 1 + k, frames: false, structure: false }));
  const o = pr.force; pr.force = .2;
  const weaker = Array.from({ length: 10 }, (_, k) => sim({ seed: 1 + k, frames: false, structure: false }));
  pr.force = o;
  assert.ok(total(weaker, Gu, 3) < total(weak, Gu, 3) * .8, '祭司变弱，罪责里的欠神的债应变少');
  assert.equal(total(weaker, P, 3), total(weak, P, 3), '惩罚是源头式，不该受群体力量影响');
});
ok('反事实：去掉祭司，罪责里没有他的意义', () => {
  const r = sim({ seed: 1, frames: false, without: R.groupIndex('priest') });
  assert.equal(r.concepts[Gu].counts.at(-1)[3], 0);
});
ok('源头：年份、地点有出处；意义在源头的年份以前不出现', () => {
  const S = R.sourcesOf(P, world), r = runs30[0].concepts[P], G = 4;
  assert.ok(S.length >= 3);
  for (const s of S) {
    assert.ok(s.why && s.name && [0, 1, 2].includes(s.evidence) && ST.LAYERS[s.medium], s.id);
    assert.ok(Math.abs(world.lat[s.cell] - s.place[0]) < .5 && Math.abs(world.lng[s.cell] - s.place[1]) < .5, `${s.id} 落错格`);
    assert.ok(R.yearOf(s.turn) >= s.year && R.yearOf(s.turn - 1) < s.year, `${s.id} 落错回合`);
    const before = Math.floor((s.turn - 1) / R.EVERY);
    assert.equal(r.counts[s.turn - 1][s.meaning], 0, `${s.id}：${s.year} 年以前就有${R.CONCEPTS[P].meanings[s.meaning].name}`);
    assert.ok(r.frames[before].every((v, k) => k % G !== s.meaning || v === 0));
    assert.ok(r.counts.at(-1)[s.meaning] > 0);
  }
  assert.equal(r.counts.at(-1)[1], 0, '逐出还没有源头，不该出现');
});
ok('源头：沿结构层传；关掉结构层，地区差异变小', () => {
  // 1400 年：赎罪沿教会组织传，教会密度高的法兰西应比低的马格里布多
  const t = Math.round(R.turnOf(1400) / R.EVERY), a = runs30[0].concepts[P].frames[t];
  const avg = (reg, g, x = a) => { let s = 0, n = 0; for (let i = 0; i < eus.N; i++) if (world.region[i] === reg) { s += x[i * 4 + g]; n++; } return s / n; };
  const fr = ST.regionOf(47, 2.5), mg = ST.regionOf(34, 2);
  assert.ok(avg(fr, 3) > avg(mg, 3) * 2, `法兰西 ${avg(fr, 3)}，马格里布 ${avg(mg, 3)}`);
  const flat = sim({ seed: 1, structure: false, concepts: ['punish'] }).concepts[P].frames[t];
  assert.ok(avg(fr, 3, flat) / Math.max(1, avg(mg, 3, flat)) < avg(fr, 3) / Math.max(1, avg(mg, 3)), '关掉结构层，法兰西和马格里布的差距应变小');
  assert.equal(R.settled(runs30, P) > .9, true, '源头固定，30 次应几乎一样');
});
ok('回合：越近代越短，150 回合走到 1900 年', () => {
  assert.equal(R.yearOf(0), -800); assert.equal(R.yearOf(R.TURNS), 1900);
  for (let t = 1; t <= R.TURNS; t++) assert.ok(R.yearOf(t) > R.yearOf(t - 1));
  assert.ok(R.yearOf(150) - R.yearOf(149) < R.yearOf(1) - R.yearOf(0));
  assert.equal(R.turnOf(1215), R.turnOf(1215.5 - .5));
  assert.ok(R.yearOf(R.turnOf(1764)) >= 1764 && R.yearOf(R.turnOf(1764) - 1) < 1764);
});
ok('世俗：背景式规则，没有群体也会变；宗教改革以后德意志的改革的虔敬比伊比利亚多', () => {
  const r = runs30[0].concepts[Se], a = r.frames.at(-1), de = ST.regionOf(51, 10), es = ST.regionOf(40.5, -4);
  const avg = (reg, g) => { let s = 0, n = 0; for (let i = 0; i < eus.N; i++) if (world.region[i] === reg) { s += a[i * 4 + g]; n++; } return s / n; };
  assert.ok(avg(de, 1) > avg(es, 1) * 2, `德意志 ${avg(de, 1)}，伊比利亚 ${avg(es, 1)}`);
  assert.equal(r.frames[0].filter((v, k) => k % 4 === 0 && v === R.Q).length, eus.N, '一开始每格都是魔魅的世界');
  assert.equal(R.settled(runs30, Se), 1, '世俗没有随机成分，30 次应完全一样');
});
ok('回溯：意义从源头一格一格传到这一格', () => {
  const c = runs30[0].concepts[P], g = 0, i = c.first.findIndex((t, k) => k % 4 === g && t > 50) / 4 | 0;
  const path = R.trace(c, i, g);
  assert.ok(path.length >= 2 && path.at(-1).cell === i);
  assert.equal(c.from[path[0].cell * 4 + g], -2, '源头是在那里出现的');
  for (let k = 1; k < path.length; k++) assert.ok(path[k].turn > path[k - 1].turn && eus.to.slice(eus.off[path[k].cell], eus.off[path[k].cell + 1]).includes(path[k - 1].cell), '每一步都是邻格、时间往后');
});
ok('谱系：叠了几种、混合程度、力量', () => {
  const a = Uint8Array.from([128, 127, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 64, 64, 64, 63]);
  assert.equal(R.kinds(a, 0), 2); assert.equal(R.kinds(a, 1), 1); assert.equal(R.kinds(a, 2), 0); assert.equal(R.kinds(a, 3), 4);
  assert.ok(Math.abs(R.mixOf(a, 0) - (1 - .5) / .75) < .01);   // 两种各半
  assert.equal(R.mixOf(a, 1), 0); assert.equal(R.mixOf(a, 2), -1);
  assert.ok(Math.abs(R.mixOf(a, 3) - 1) < .001);               // 四种平分
  // 力量 = 改写力 × 平均比例：第 1 格两个概念都只有第 0 种意义
  const b = Uint8Array.from([0, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255]), f = Float32Array.from({ length: 16 }, (_, k) => [.3, .5, .7, .9][k % 4]);
  assert.equal(R.power([a, b], 1, f)[0], 0);
  assert.equal(R.power([a, b], 3, f)[0], 3);    // 平分 + 全是第 3 种
  assert.equal(R.power([b, b], 2, f)[0], -1);   // 没有意义
});
ok('图层栈：只能叠一种符号', () => {
  assert.deepEqual(stack({ base: 'b', overlay: { under: ['u'], over: ['o'] }, chrome: ['c'], labels: ['l'] }), ['b', 'u', 'c', 'l', 'o']);
  assert.throws(() => stack({ base: 'b', overlay: [{}, {}] }));
});
ok('引擎不认得任何内容包', () => {
  const banned = /台湾|臺灣|taiwan|\b(county|counties|towns?|elections?|party|parties|kmt|dpp)\b|县|乡|选举|政党|惩罚|尼采|偿还|赎罪|punish|nietzsche/i;
  for (const f of readdirSync(engine)) {
    readFileSync(new URL(f, engine), 'utf8').split('\n').forEach((line, i) => assert.ok(!banned.test(line), `${f}:${i + 1} ${line.trim()}`));
  }
});
console.log(`${n} 项通过`);
