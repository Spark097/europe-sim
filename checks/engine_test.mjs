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

// 谱系内容包：「惩罚」「罪责」「世俗」三个概念在欧洲格子上一起推演，共用群体、结构层、事件；每格存各意义的比例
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
  assert.ok(new Set(runs30.map(r => R.top(r.concepts[P].frames.at(-1), 1000))).size >= 2, '30 次里同一格比例最高的意义都一样');
});
ok('谱系：旧意义变少但不归零', () => {
  const r = runs30[2], i = r.starts[0].cell;   // 第一个群体的起点：最后一回合它的意义还在
  for (const c of [P, Gu]) assert.ok(r.concepts[c].frames.at(-1)[i * 4] > 0, `概念 ${c}：最早的意义在自己的起点被改写到零`);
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
ok('谱系：共用群体，改一个群体的力量两个概念都变', () => {
  const pr = R.GROUPS[R.groupIndex('priest')], weak = Array.from({ length: 10 }, (_, k) => sim({ seed: 1 + k, frames: false, structure: false }));
  const o = pr.force; pr.force = .2;
  const weaker = Array.from({ length: 10 }, (_, k) => sim({ seed: 1 + k, frames: false, structure: false }));
  pr.force = o;
  assert.ok(total(weaker, P, 3) < total(weak, P, 3) * .8, '祭司变弱，惩罚里的赎罪应变少');
  assert.ok(total(weaker, Gu, 3) < total(weak, Gu, 3) * .8, '祭司变弱，罪责里的欠神的债应变少');
});
ok('谱系：跨概念规则（欠神的债 → 赎罪）', () => {
  assert.equal(R.CROSSES.length, 1);
  const r = R.CROSSES[0];
  assert.deepEqual([r.fc, r.fg, r.tc, r.tg], [Gu, 3, P, 3]);
  const off = Array.from({ length: 10 }, (_, x) => sim({ seed: 1 + x, frames: false, cross: 0 }));
  assert.ok(total(off, P, 3) < total(runs30.slice(0, 10), P, 3), '没有跨概念规则时，赎罪应较少');
});
ok('反事实：去掉祭司，两个概念里都没有他的意义', () => {
  const r = sim({ seed: 1, frames: false, without: R.groupIndex('priest') });
  assert.equal(r.concepts[P].counts.at(-1)[3], 0); assert.equal(r.concepts[Gu].counts.at(-1)[3], 0);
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
// 废除酷刑（观测）内容包：邦国归属、对照表、观测数据的格式和读法
const TS = JSON.parse(readFileSync(new URL('../web/packs/torture/data/states.json', import.meta.url)));
const TC = JSON.parse(readFileSync(new URL('../web/packs/torture/data/cells.json', import.meta.url)));
const TO = await import('../web/packs/torture/observed.js');
const { OBSERVATIONS } = await import('../web/packs/torture/data/observations.js');
const { SOURCES } = await import('../web/packs/torture/data/sources.js');
ok('酷刑：每格归一个邦国或没有归属，邦国代号不重复', () => {
  assert.equal(TS.state.length, TC.cells.length);
  assert.ok(TS.state.every(k => k >= -1 && k < TS.states.length));
  assert.equal(new Set(TS.states.map(s => s.id)).size, TS.states.length);
  for (const [k, s] of TS.states.entries()) {
    assert.equal(TS.state.filter(x => x === k).length, s.cells, s.id);
    assert.ok(s.mode === 'point' || s.cells > 0, `${s.id} 是区块却一格都没有`);
    assert.ok(Array.isArray(s.at) && s.at.length === 2, s.id);
  }
  assert.ok(TS.source.license === 'GPL-3.0' && TS.source.url.includes('historical-basemaps'));
  // 挪威海上不该有格子（修掉跨 180° 经线的假陆地）
  assert.ok(!TC.cells.some(c => { const [lat, lng] = globalThis.h3.cellToLatLng(c); return lat > 65 && lng > -11 && lng < 5; }), '挪威海上有格子');
});
ok('酷刑：对照表修掉的几处', () => {
  const at = (lat, lng) => TS.states[TS.state[TC.cells.indexOf(globalThis.h3.latLngToCell(lat, lng, TC.res))]]?.id;
  assert.equal(at(42.2, 9.1), 'france', '科西嘉应归法兰西');
  assert.equal(at(40, 9), 'sardinia', '撒丁岛应归撒丁王国');
  assert.equal(at(52.8, 9.5), 'hanover', '汉诺威不该叫梅克伦堡—施特雷利茨');
  for (const id of ['genoa', 'hungary', 'mecklenburg_strelitz']) assert.equal(TS.states.find(s => s.id === id).mode, 'point', id);
});
ok('酷刑：观测数据格式对，读法按年份取最近的一条', () => {
  const byId = new Map(TS.states.map((s, k) => [s.id, k]));
  assert.deepEqual(TO.problems(OBSERVATIONS, byId), [], '观测数据有格式不对的');
  for (const s of SOURCES) assert.ok(s.year && s.place?.length === 3 && s.why && [0, 1, 2].includes(s.evidence), s.id);
  const rows = [{ state: 'france', year: 1780, stage: 'partial', source: 'x', evidence: 1 }, { state: 'france', year: 1788, stage: 'formal', source: 'x', evidence: 1 },
    { state: 'france', year: 1788, stage: 'actual', source: 'y', evidence: 1 }, { state: 'nowhere', year: 1, stage: 'formal', source: 'x', evidence: 1 }, { state: 'france', year: 1790, stage: 'gone', source: 'x', evidence: 1 }];
  assert.deepEqual(TO.problems(rows, byId).map(b => b.row), [3, 4]);
  const r = TO.rowsOf(rows.slice(0, 3), byId, TS.states.length)[byId.get('france')];
  assert.deepEqual([1779, 1780, 1787, 1788, 1850].map(y => TO.stageAt(r, y)), [null, 'partial', 'partial', 'formal', 'formal']);
  // 记录冲突：后一条的阶段低于前一条（瑞典 1722 正式、1734 部分、1772 正式）；同一年几条不算，往上走也不算
  const se = TO.rowsOf([{ state: 'sweden', year: 1722, stage: 'formal' }, { state: 'sweden', year: 1734, stage: 'partial' }, { state: 'sweden', year: 1772, stage: 'formal' }], byId, TS.states.length)[byId.get('sweden')];
  assert.deepEqual([1730, 1734, 1800].map(y => TO.conflictAt(se, y)?.low.year ?? null), [null, 1734, 1734]);
  assert.equal(TO.conflictAt(r, 1850), null, '同一年的两条、先部分后正式都不算冲突');
});
// 废除酷刑的模型（② ③）：观测年份的取法、各种说法、data/fit.js 是不是照现在的资料调出来的
const TM = await import('../web/packs/torture/model.js'), { FIT } = await import('../web/packs/torture/data/fit.js');
const { world: tortureWorld } = await import('./torture_world.mjs');
ok('酷刑：模型的观测年份、预测，fit.js 不过期', () => {
  assert.equal(TM.observedYear([{ year: 1700, stage: 'partial', evidence: 2 }, { year: 1710, stage: 'formal', evidence: 0 }, { year: 1720, stage: 'actual', evidence: 1 }]).year, 1720, '先看证据至少「中」的、「部分」不算');
  assert.equal(TM.observedYear([{ year: 1710, stage: 'formal', evidence: 0 }]).year, 1710);
  assert.equal(TM.observedYear([{ year: 1700, stage: 'partial', evidence: 2 }]), null);
  const w = tortureWorld(), byId = new Map(TS.states.map((s, k) => [s.id, k]));
  const obs = TO.rowsOf(OBSERVATIONS, byId, TS.states.length).map(r => TM.observedYear(r)?.year ?? null);
  for (const s of TM.STORIES) {
    const { mae, ...p } = FIT[s.id];
    assert.deepEqual(TM.fit(w, s.id, obs), p, `data/fit.js 的「${s.name}」过期了：重跑 node checks/fit.mjs > docs/torture-fit.md`);
  }
  // 扩散：离源头越远越晚；思想从源头所在的邦出发
  const d = TM.predict(w, 'diffusion', { v: 10, L: 0 }), mi = byId.get('milan');
  assert.ok(d[mi].year <= 1765 && d[byId.get('portugal')].year > d[byId.get('france')].year);
  assert.ok(TM.predict(w, 'none', { all: 1777 }).every(p => p.year === 1777));
});
ok('图层栈：只能叠一种符号', () => {
  assert.deepEqual(stack({ base: 'b', overlay: { under: ['u'], over: ['o'] }, chrome: ['c'], labels: ['l'] }), ['b', 'u', 'c', 'l', 'o']);
  assert.throws(() => stack({ base: 'b', overlay: [{}, {}] }));
  assert.deepEqual(stack({ base: 'b', standing: { under: ['su'], mid: ['sm'] }, overlay: { under: ['u'], mid: ['m'] }, chrome: ['c'] }), ['b', 'su', 'u', 'c', 'sm', 'm']);
});
ok('引擎不认得任何内容包', () => {
  const banned = /台湾|臺灣|taiwan|\b(county|counties|towns?|elections?|party|parties|kmt|dpp)\b|县|乡|选举|政党|惩罚|尼采|偿还|赎罪|punish|nietzsche/i;
  for (const f of readdirSync(engine)) {
    readFileSync(new URL(f, engine), 'utf8').split('\n').forEach((line, i) => assert.ok(!banned.test(line), `${f}:${i + 1} ${line.trim()}`));
  }
});
console.log(`${n} 项通过`);
