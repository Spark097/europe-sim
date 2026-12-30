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

// 谱系内容包：「惩罚」「罪责」两个概念在欧洲格子上一起推演，共用群体；每格存各意义的比例
const R = await import('../web/packs/punish/rule.js');
const eu = JSON.parse(readFileSync(new URL('../web/packs/punish/data/cells.json', import.meta.url)));
const eus = space(eu.cells, R.links(makeGrid(eu.cells.map(h3 => ({ h3 }))), eu.sea));
const P = R.conceptIndex('punish'), Gu = R.conceptIndex('guilt');
const runs30 = Array.from({ length: R.RUNS }, (_, k) => R.simulate({ space: eus, seed: 1 + k }));
ok('谱系：欧洲格子上跑 30 次', () => {
  assert.deepEqual(R.simulate({ space: eus, seed: 11 }).concepts[P].frames.at(-1), R.simulate({ space: eus, seed: 11 }).concepts[P].frames.at(-1));
  assert.equal(runs30[0].concepts[P].frames.length, R.TURNS / R.EVERY + 1);
  // 每格的比例加起来是 1（存成 0–255，容许四舍五入）或 0（还没有意义）
  for (const c of [P, Gu]) for (const a of [runs30[0].concepts[c].frames[10], runs30[0].concepts[c].frames.at(-1)]) for (let i = 0; i < eus.N; i++) {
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
ok('谱系：两个概念共用群体，改一个群体的力量两个都变', () => {
  const weak = Array.from({ length: 10 }, (_, k) => R.simulate({ space: eus, seed: 1 + k, frames: false, forces: R.GROUPS.map((g, x) => x === 3 ? .3 : g.force) }));
  const base = runs30.slice(0, 10), share = (rs, c) => rs.reduce((s, r) => s + r.concepts[c].counts.at(-1)[3], 0);
  assert.ok(share(weak, P) < share(base, P) * .8, '祭司变弱，惩罚里的赎罪应变少');
  assert.ok(share(weak, Gu) < share(base, Gu) * .8, '祭司变弱，罪责里的欠神的债应变少');
});
ok('谱系：跨概念规则（欠神的债 → 赎罪）', () => {
  assert.equal(R.CROSSES.length, 1);
  const r = R.CROSSES[0];
  assert.deepEqual([r.fc, r.fg, r.tc, r.tg], [Gu, 3, P, 3]);
  // 关掉跨概念规则（k = 0），惩罚里的赎罪应变少
  const k = r.k; r.k = 0;
  const off = Array.from({ length: 10 }, (_, x) => R.simulate({ space: eus, seed: 1 + x, frames: false }));
  r.k = k;
  const share = rs => rs.reduce((s, x) => s + x.concepts[P].counts.at(-1)[3], 0);
  assert.ok(share(off) < share(runs30.slice(0, 10)), '没有跨概念规则时，赎罪应较少');
});
ok('谱系：叠了几种、混合程度、力量', () => {
  const a = Uint8Array.from([128, 127, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 64, 64, 64, 63]);
  assert.equal(R.kinds(a, 0), 2); assert.equal(R.kinds(a, 1), 1); assert.equal(R.kinds(a, 2), 0); assert.equal(R.kinds(a, 3), 4);
  assert.ok(Math.abs(R.mixOf(a, 0) - (1 - .5) / .75) < .01);   // 两种各半
  assert.equal(R.mixOf(a, 1), 0); assert.equal(R.mixOf(a, 2), -1);
  assert.ok(Math.abs(R.mixOf(a, 3) - 1) < .001);               // 四种平分
  // 力量 = 改写力 × 平均比例：第 1 格两个概念都只有第 0 种意义
  const b = Uint8Array.from([0, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255]);
  assert.equal(R.power([a, b], 1, [.3, .5, .7, .9])[0], 0);
  assert.equal(R.power([a, b], 3, [.3, .5, .7, .9])[0], 3);    // 平分 + 全是第 3 种
  assert.equal(R.power([b, b], 2, [.3, .5, .7, .9])[0], -1);   // 没有意义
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
