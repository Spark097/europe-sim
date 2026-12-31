// ② 模型和 ③ 叙述比赛：只放一种意义「不再用酷刑」，看各种说法能把每个邦废除的年份猜得多准。不碰画面，Node 里也能跑。
//
// 观测的年份（observedYear）：这个邦第一次到「实际停用」或「正式」的那一年；先看证据至少「中」的记录，没有才用证据弱的。
// 「部分」不算：模型说的是「不再用」。
//
// 几种说法（STORIES），各自只用很少的参数，只用 1780 年时已经知道的事调参，再看能不能猜中 1780 年以后的：
//   1780 年以前废除的邦，误差 = |猜的 − 观测的|；1780 年以后才废的邦，那时只知道「还没废」，猜在 1780 年以前才算错，
//   误差 = 猜的早了几年（截尾）。只调参用这条，检验时照常算 |猜的 − 观测的|。
//   扩散 + 结构（②）：思想从源头（data/sources.js）沿格子往外走，每年 v 公里；走进新教的邦快 e^bP 倍、
//                     有开明专制君主的邦快 e^bE 倍。思想第一次走进这个邦的那一年，再过 L 年废除。
//   启蒙扩散说：同上，但 bP = bE = 0（结构不影响速度）。
//   新教说、开明专制说、国家能力说：不看地理，只按结构层（data/structure.js）分组，每组猜同一个年份（误差最小的那一年）。
//   对照：每个邦都猜同一个年份。比不过它的说法等于没有解释力。
// 误差用平均绝对误差（年）。差值 = 猜的年份 − 观测的年份：负的是猜太早，正的是猜太晚。
import { STAGES } from './observed.js';
import { structureOf } from './data/structure.js';

export const SPLIT = 1780;
export const GRID = { v: [2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256], b: [-2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2, 2.5, 3], L: [0, 150], year: [1640, 1860] };

export const STORIES = [
  { id: 'model', name: '扩散 + 结构', short: '②', geo: true, says: '思想从源头沿格子往外走；新教、开明专制的邦走得快（速度的倍数是调出来的）' },
  { id: 'diffusion', name: '启蒙扩散说', short: '扩散', geo: true, says: '思想从源头沿格子往外走，到了就废；离源头越远越晚' },
  { id: 'protestant', name: '新教说', short: '新教', key: 'prot', says: '新教的邦早、其他的晚' },
  { id: 'enlightened', name: '开明专制说', short: '开明', key: 'enl', says: '有开明专制君主的邦早' },
  { id: 'capacity', name: '国家能力说（福柯、朗本）', short: '国家', key: 'cap', says: '有劳役监、苦役船这类新刑罚、不再需要口供的国家早' },
  { id: 'none', name: '对照：一律猜同一年', short: '对照', says: '每个邦都猜同一个年份' }
];

// 观测的年份：{ year, row } 或 null
export function observedYear(rows) {
  const ok = rows.filter(o => STAGES[o.stage].rank >= 2);
  const good = ok.filter(o => o.evidence >= 1);
  const pick = (good.length ? good : ok).sort((a, b) => a.year - b.year)[0];
  return pick ? { year: pick.year, row: pick } : null;
}

const km = (la1, ln1, la2, ln2) => 111.2 * Math.hypot(la2 - la1, (ln2 - ln1) * Math.cos((la1 + la2) / 2 * Math.PI / 180));

// 世界：space（engine/sim.js 的 space）、每格经纬度与邦国序号、邦国表、源头
//   ids：H3 格；state：每格的邦国序号（-1 没有）；states：[{ id, mode, at:[经, 纬] }]；sources：[{ year, place:[纬, 经] }]
export function makeWorld({ space, lat, lng, state, states, sources, h3 }) {
  const N = space.N, nearest = ([lo, la]) => { let b = 0, d = Infinity; for (let i = 0; i < N; i++) { const e = km(la, lo, lat[i], lng[i]); if (e < d) { d = e; b = i; } } return b; };
  const cellsOf = states.map(() => []);
  for (let i = 0; i < N; i++) if (state[i] >= 0) cellsOf[state[i]].push(i);
  states.forEach((s, k) => { if (!cellsOf[k].length) cellsOf[k] = [nearest(s.at)]; });
  return { space, lat, lng, state, states, sources, cellsOf, start: sources.map(s => nearest([s.place[1], s.place[0]])), struct: states.map(s => structureOf(s.id)) };
}

// 从一格出发，每格的「距离」：公里 ÷ 走进那一格的速度倍数（Dijkstra）
function travel(w, from, mult) {
  const { space: { N, off, to }, lat, lng } = w, d = new Float64Array(N).fill(Infinity), heap = [[0, from]];
  d[from] = 0;
  while (heap.length) {
    const [t, x] = pop(heap);
    if (t > d[x]) continue;
    for (let e = off[x]; e < off[x + 1]; e++) {
      const y = to[e], nt = t + km(lat[x], lng[x], lat[y], lng[y]) / mult[y];
      if (nt < d[y]) { d[y] = nt; push(heap, [nt, y]); }
    }
  }
  return d;
}
function push(h, v) { h.push(v); let i = h.length - 1; while (i) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
function pop(h) { const top = h[0], last = h.pop(); if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } } return top; }

// 每个源头到每个邦的「距离」（v = 1 时要走几年），按 bP、bE 存
const distCache = new WeakMap();
export function distances(w, bP = 0, bE = 0) {
  const key = bP + ',' + bE;
  if (!distCache.has(w)) distCache.set(w, new Map());
  const memo = distCache.get(w);
  if (memo.has(key)) return memo.get(key);
  const mult = new Float64Array(w.space.N).fill(1);
  for (let i = 0; i < w.space.N; i++) { const k = w.state[i]; if (k >= 0) mult[i] = Math.exp(bP * w.struct[k].prot + bE * w.struct[k].enl); }
  const out = w.start.map(c => { const d = travel(w, c, mult); return w.cellsOf.map(cs => Math.min(...cs.map(i => d[i]))); });
  memo.set(key, out);
  return out;
}

// 一种说法、一组参数，对每个邦猜的年份；also 回传思想先从哪个源头到（只有地理的说法）
export function predict(w, story, p) {
  const S = STORIES.find(s => s.id === story);
  if (S.geo) {
    const D = distances(w, story === 'model' ? p.bP : 0, story === 'model' ? p.bE : 0);
    return w.states.map((_, k) => {
      let best = Infinity, from = -1;
      w.sources.forEach((s, j) => { const a = s.year + D[j][k] / p.v; if (a < best) { best = a; from = j; } });
      return { year: Math.round(best + p.L), arrive: Math.round(best), from };
    });
  }
  if (S.key) return w.states.map((_, k) => ({ year: p.by[w.struct[k][S.key]] ?? p.all }));
  return w.states.map(() => ({ year: p.all }));
}

// 调参。train(y) 为真的邦算完整误差；其余有观测的邦当成截尾：到 cut 年还没废，猜得比 cut 早才算错（cut = Infinity 时不用截尾）
export function fit(w, story, obs, { train = y => y < SPLIT, cut = SPLIT } = {}) {
  const S = STORIES.find(s => s.id === story), ks = [], cs = [];
  obs.forEach((y, k) => { if (y == null) return; if (train(y)) ks.push(k); else if (Number.isFinite(cut)) cs.push(k); });
  const loss = pred => ks.reduce((e, k) => e + Math.abs(pred(k) - obs[k]), 0) + cs.reduce((e, k) => e + Math.max(0, cut - pred(k)), 0);
  const years = []; for (let y = GRID.year[0]; y <= GRID.year[1]; y++) years.push(y);
  const lossOf = (group, y) => group.reduce((e, k) => e + (ks.includes(k) ? Math.abs(y - obs[k]) : Math.max(0, cut - y)), 0);
  const bestYear = group => years.reduce((b, y) => { const e = lossOf(group, y); return e < b.e - 1e-9 ? { y, e } : b; }, { y: NaN, e: Infinity }).y;
  if (S.geo) {
    let best = null;
    for (const bP of story === 'model' ? GRID.b : [0]) for (const bE of story === 'model' ? GRID.b : [0]) {
      const D = distances(w, bP, bE);
      for (const v of GRID.v) {
        const base = w.states.map((_, k) => Math.min(...w.sources.map((s, j) => s.year + D[j][k] / v)));
        for (let L = GRID.L[0]; L <= GRID.L[1]; L++) {
          const err = loss(k => base[k] + L);
          if (!best || err < best.err - 1e-9) best = { v, bP, bE, L, err };
        }
      }
    }
    const { err, ...p } = best;
    return story === 'model' ? p : { v: p.v, L: p.L };
  }
  const members = [...ks, ...cs];
  if (S.key) {
    const by = {}, groups = {};
    for (const k of members) (groups[w.struct[k][S.key]] ??= []).push(k);
    for (const g in groups) by[g] = bestYear(groups[g]);
    return { by, all: bestYear(members) };
  }
  return { all: bestYear(members) };
}

// 误差：训练、检验、全部的平均绝对误差和个数
export function score(pred, obs) {
  const pick = f => { const e = obs.map((y, k) => y != null && f(y) ? Math.abs(pred[k].year - y) : null).filter(e => e != null); return { mae: e.length ? e.reduce((a, b) => a + b, 0) / e.length : NaN, n: e.length }; };
  return { train: pick(y => y < SPLIT), test: pick(y => y >= SPLIT), all: pick(() => true) };
}
