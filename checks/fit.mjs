// 废除酷刑的调参 + 回测（② 模型、③ 叙述比赛）：用 1780 年以前废除的邦国调参，看能不能猜中 1780 年以后的。
// 执行：node checks/fit.mjs > docs/torture-fit.md（几秒）。同时改写 web/packs/torture/data/fit.js（画面用的参数）。
// 改了观测、源头、结构层或模型，都要重跑。
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const root = new URL('..', import.meta.url).pathname;
globalThis.h3 = createRequire(root + 'x')(root + 'web/vendor/h3-js.umd.js');
const M = await import(root + 'web/packs/torture/model.js'), O = await import(root + 'web/packs/torture/observed.js');
const { OBSERVATIONS } = await import(root + 'web/packs/torture/data/observations.js');
const TS = JSON.parse(readFileSync(root + 'web/packs/torture/data/states.json'));
const { world } = await import('./torture_world.mjs');
const w = world(), byId = new Map(TS.states.map((s, k) => [s.id, k]));
const rows = O.rowsOf(OBSERVATIONS, byId, TS.states.length), obs = rows.map(r => M.observedYear(r)?.year ?? null);
const res = M.STORIES.map(s => { const p = M.fit(w, s.id, obs), pred = M.predict(w, s.id, p); return { s, p, pred, sc: M.score(pred, obs) }; });
// 对照：用全部资料调参（不分训练、检验），看参数稳不稳
const whole = M.STORIES.map(s => { const p = M.fit(w, s.id, obs, { train: () => true, cut: Infinity }); return { s, p, sc: M.score(M.predict(w, s.id, p), obs) }; });

// 留一法：每次拿掉一个邦，用其余全部调参（不截尾），猜拿掉的那一个
const loo = M.STORIES.map(st => { const e = []; obs.forEach((y, k) => { if (y == null) return; const o = obs.map((v, j) => j === k ? null : v), p = M.fit(w, st.id, o, { train: () => true, cut: Infinity }); e.push(Math.abs(M.predict(w, st.id, p)[k].year - y)); }); return e.reduce((a, b) => a + b, 0) / e.length; });
const FIT = Object.fromEntries(res.map(r => [r.s.id, { ...r.p, mae: { train: +r.sc.train.mae.toFixed(1), test: +r.sc.test.mae.toFixed(1), loo: +loo[res.indexOf(r)].toFixed(1) } }]));
writeFileSync(root + 'web/packs/torture/data/fit.js', `// 由 node checks/fit.mjs 产生，不要手改。用 ${M.SPLIT} 年以前废除的邦国调出来的参数（1780 年以后的只当截尾），和训练、检验、留一法的平均绝对误差（年）。
export const FIT = ${JSON.stringify(FIT, null, 1).replace(/\n\s*/g, ' ')};
// 用全部资料调参（不分训练、检验）：「惩罚」的贝卡里亚事件取这里扩散说的速度（④）
export const FIT_ALL = ${JSON.stringify(Object.fromEntries(whole.map(r => [r.s.id, r.p])), null, 1).replace(/\n\s*/g, ' ')};
`);

const f = x => Number.isFinite(x) ? x.toFixed(1) : '—', yr = y => y ?? '—';
const param = (id, p) => id === 'model' || id === 'diffusion' ? `v = ${p.v} 公里/年，L = ${p.L} 年${id === 'model' ? `，bP = ${p.bP}（新教快 ${Math.exp(p.bP).toFixed(2)} 倍），bE = ${p.bE}（开明专制快 ${Math.exp(p.bE).toFixed(2)} 倍）` : ''}`
  : p.by ? Object.entries(p.by).map(([g, y]) => `${g} → ${y}`).join('，') + `（没有资料的组 → ${p.all}）` : `一律 ${p.all}`;
const n = obs.filter(y => y != null), nt = n.filter(y => y < M.SPLIT).length;
console.log(`# 废除酷刑：调参与回测（自动产生）

由 \`node checks/fit.mjs > docs/torture-fit.md\` 产生。观测 ${OBSERVATIONS.length} 条记录，能定出年份的邦国 ${n.length} 个：${M.SPLIT} 年以前废除的 ${nt} 个拿来调参（训练）；之后才废的 ${n.length - nt} 个，调参时只知道「到 ${M.SPLIT} 年还没废」（截尾，猜在 ${M.SPLIT} 年以前才算错），检验时才拿它们的年份来比。
误差是平均绝对误差（年）；差值 = 猜的 − 观测的，负的是猜太早。样本很小，只能比大方向。模型和说法的定义见 \`web/packs/torture/model.js\`，结构层见 \`data/structure.js\`。

## 叙述比赛

| 说法 | 训练误差（${nt} 邦） | 检验误差（${n.length - nt} 邦） | 留一法误差（${n.length} 邦） | 用全部资料调参的误差 | 调出来的参数（训练） |
|---|---|---|---|---|---|`);
res.forEach((r, i) => console.log(`| ${r.s.name} | ${f(r.sc.train.mae)} | ${f(r.sc.test.mae)} | ${f(loo[i])} | ${f(whole[i].sc.all.mae)} | ${param(r.s.id, r.p)} |`));
console.log(`
留一法：每次拿掉一个邦，用其余全部调参，猜拿掉的那一个；和「训练 / 检验」是两种不同的切法，两边结论一致才算数。

用全部资料调参时：${whole.filter(r => r.s.geo).map(r => `${r.s.name} ${param(r.s.id, r.p)}`).join('；')}。

## 各邦的差值（训练调出来的参数）

| 邦 | 观测 | 依据 | ${res.map(r => r.s.short).join(' | ')} |
|---|---|---|${res.map(() => '---').join('|')}|`);
TS.states.map((s, k) => ({ s, k })).filter(({ k }) => obs[k] != null).sort((a, b) => obs[a.k] - obs[b.k]).forEach(({ s, k }) => {
  const o = M.observedYear(rows[k]).row;
  console.log(`| ${s.name}${obs[k] < M.SPLIT ? '' : ' *'} | ${obs[k]} | ${O.STAGES[o.stage].name}，证据 ${o.evidence} | ${res.map(r => { const d = r.pred[k].year - obs[k]; return (d > 0 ? '+' : '') + d; }).join(' | ')} |`);
});
console.log(`
\\* 检验用（${M.SPLIT} 年以后）。没有观测年份的邦不列出（还没有记录，或只有「部分」）。`);
