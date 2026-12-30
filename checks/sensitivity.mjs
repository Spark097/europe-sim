// 敏感度与反事实（阶段 E）：一次只改一样东西，各跑 30 次（种子 1–30），和基准比。
// 执行：node checks/sensitivity.mjs > docs/sensitivity.md（约 5 分钟）
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const root = new URL('..', import.meta.url).pathname;
globalThis.h3 = createRequire(root + 'x')(root + 'web/vendor/h3-js.umd.js');
const { makeGrid } = await import(root + 'web/engine/grid.js');
const S = await import(root + 'web/engine/sim.js'), R = await import(root + 'web/packs/punish/rule.js'), ST = await import(root + 'web/packs/punish/structure.js');
const eu = JSON.parse(readFileSync(root + 'web/packs/punish/data/cells.json'));
const space = S.space(eu.cells, R.links(makeGrid(eu.cells.map(h3 => ({ h3 }))), eu.sea)), world = ST.makeWorld(eu.cells);
const G = R.GROUPS.length, P = R.conceptIndex('punish'), GU = R.conceptIndex('guilt'), SE = R.conceptIndex('secular');

// 30 次里每格最常见的第一名
const modal = (runs, c) => {
  const N = space.N, out = new Int8Array(N).fill(-1);
  for (let i = 0; i < N; i++) { const k = new Array(G).fill(0); for (const r of runs) { const g = R.top(r.concepts[c].frames.at(-1), i); if (g >= 0) k[g]++; } const m = Math.max(...k); if (m) out[i] = k.indexOf(m); }
  return out;
};
const same = (a, b) => { let n = 0, s = 0; for (let i = 0; i < a.length; i++) if (a[i] >= 0 && b[i] >= 0) { n++; s += a[i] === b[i]; } return s / n; };
const pct = v => Math.round(v * 100) + '%';
function go(opt = {}, setup = () => () => {}) {
  const undo = setup();
  const runs = Array.from({ length: 30 }, (_, k) => R.simulate({ space, world, seed: 1 + k, frames: false, ...opt }));
  undo();
  return { runs, p: R.summary(runs, P), g: R.summary(runs, GU), s: R.summary(runs, SE), sp: R.settled(runs, P), sg: R.settled(runs, GU), mp: modal(runs, P), mg: modal(runs, GU), ms: modal(runs, SE), pw: R.powerSummary(runs, world, opt) };
}
const base = go();
const rows = [];
const add = (name, x) => rows.push([name, x]);
add('基准', base);
for (const k of ['reach', 'plant', 'spread', 'rewrite', 'keep']) {
  const v = R.PARAMS[k].value;
  for (const m of [.5, 1.5]) add(`${k} ${v} → ${+(v * m).toFixed(3)}`, go({ params: { [k]: v * m } }));
}
const comm = R.GROUPS[R.groupIndex('community')];
for (const v of [.2, .6]) add(`共同体改写力 ${comm.force} → ${v}`, go({}, () => { const o = comm.force; comm.force = v; return () => { comm.force = o; }; }));
add('跨概念规则关掉（k = 0）', go({ cross: 0 }));
add('跨概念规则 × 2', go({ cross: 2 }));
add('出场顺序：同时出场', go({ together: true }));
add('结构层关掉（四个群体一律用 force）', go({ structure: false }));
add('事件关掉', go({ events: false }));
for (let g = 0; g < G; g++) add(`反事实：没有${R.GROUPS[g].who}`, go({ without: g }));

const w = ws => ws.join('/');
console.log(`# 敏感度与反事实（自动产生）

由 \`node checks/sensitivity.mjs > docs/sensitivity.md\` 产生。每一行只改一样东西，种子 1–30，最后一回合（1900 年）。
「地图和基准一样」：30 次里每格最常见的第一名，和基准相同的格子占几成——越低，这个改动越改变地区格局。
「每次都一样」：30 次里至少八成次第一名相同的格子（结构决定的部分）。

| 改动 | 惩罚：叠了几种 / 混合 | 惩罚：每次都一样 | 惩罚：地图和基准一样 | 惩罚最高最多 | 罪责：每次都一样 | 罪责：地图和基准一样 | 世俗：混合 / 地图和基准一样 | 力量（债/共/统/祭） |
|---|---|---|---|---|---|---|---|---|`);
for (const [name, x] of rows) console.log(`| ${name} | ${x.p.kinds.toFixed(2)} / ${pct(x.p.mix)} | ${pct(x.sp)} | ${pct(same(x.mp, base.mp))} | ${w(x.p.wins)} | ${pct(x.sg)} | ${pct(same(x.mg, base.mg))} | ${pct(x.s.mix)} / ${pct(same(x.ms, base.ms))} | ${w(x.pw.map(pct))} |`);
