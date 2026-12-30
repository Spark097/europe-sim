// 尼采《论道德的谱系》第二篇 §12–13：惩罚里有两样东西——
//   比较持久的「程序」（行为、仪式、一套严格的步骤），和流动的「意义」（目的、期待）。
//   程序比它被用来惩罚还早；意义则一次次被更强的力量接管、改写。到了晚近，"惩罚"不再只有一个意义，
//   而是许多意义的综合，所以无法定义——"只有没有历史的东西才能被定义"。
// 这里每一格是同一个程序，格子里存四种意义各占几成（加起来为 1）。意义不再整格换主人，而是：
//   扩散——比例像气体一样往邻格流；改写——每种意义按自己的改写力把比例往自己推，旧意义变少但不归零。
// 原文主张和规则的对照见 docs/punish.md。所有数值在 params.js，逐条注明出处或「推测」。

import { rng } from '../../engine/sim.js';
import { GROUPS, PARAMS } from './params.js';

export { GROUPS, PARAMS };
const V = k => PARAMS[k].value, G = GROUPS.length;
export const TURNS = V('turns'), EVERY = V('every'), RUNS = V('runs'), SEA = V('sea');
export const Q = 255;   // 存帧时比例乘上 Q 存成整数（0–255）

// 推演空间：陆路相邻权重 1，海路权重 SEA
export function links(grid, sea) {
  const far = new Map();
  for (const [a, b] of sea) {
    if (!far.has(a)) far.set(a, []);
    if (!far.has(b)) far.set(b, []);
    far.get(a).push([b, SEA]); far.get(b).push([a, SEA]);
  }
  return id => [...grid.neighbors(id), ...far.get(id) || []];
}

// 一次推演。space 来自 engine 的 space()；together = 四种意义同时出场（对照组）。
// 回传 frames：每 EVERY 回合一帧，Uint8Array(N*G)，第 i 格第 g 种意义 = frames[f][i*G+g] / Q，全 0 = 还没有意义；
//       counts：每回合各意义的比例加总（相当于占了几格）；starts：各意义的起点。
export function simulate({ space: { N, off, to, w }, together = false, seed = 1 }) {
  const rand = rng(seed), enter = GROUPS.map(g => together ? 0 : g.enter), force = GROUPS.map(g => g.force);
  const p = new Float32Array(N * G), next = new Float32Array(N * G), has = new Uint8Array(N);
  const plant = V('plant'), reach = V('reach'), spread = V('spread'), rewrite = V('rewrite'), keep = V('keep');
  const frames = [], counts = [], starts = [], push = new Float64Array(G);
  const look = t => {
    const c = new Float32Array(G);
    for (let i = 0; i < N; i++) if (has[i]) for (let g = 0; g < G; g++) c[g] += p[i * G + g];
    counts.push(c);
    if (t % EVERY === 0) { const f = new Uint8Array(N * G); for (let k = 0; k < f.length; k++) f[k] = p[k] * Q + .5; frames.push(f); }
  };
  // 出场：随机一格连同陆路相邻几格，比例往这种意义推 plant；还没有意义的格子就整格是它
  const arrive = (g, t) => {
    const i = Math.floor(rand() * N), cells = [i];
    starts[g] = { cell: i, turn: t, over: has[i] ? top(p, i) : -1 };
    for (let k = off[i]; k < off[i + 1]; k++) if (w[k] === 1) cells.push(to[k]);
    for (const c of cells) {
      for (let h = 0; h < G; h++) p[c * G + h] = has[c] ? p[c * G + h] * (1 - plant) + (h === g ? plant : 0) : +(h === g);
      has[c] = 1;
    }
  };
  for (let t = 0; t <= TURNS; t++) {
    GROUPS.forEach((_, g) => enter[g] === t && arrive(g, t));
    if (t > 0) {
      // 带到：还没有意义的格子，被一个有意义的邻格带到，照抄它的比例（这一回合结束时才生效）
      const got = [];
      for (let i = 0; i < N; i++) {
        if (has[i]) continue;
        for (let k = off[i]; k < off[i + 1]; k++) if (has[to[k]] && rand() < reach * w[k]) { got.push(i, to[k]); break; }
      }
      // 扩散：往有意义的邻格的加权平均靠近 spread
      for (let i = 0; i < N; i++) {
        if (!has[i]) continue;
        let W = 0;
        for (let g = 0; g < G; g++) next[i * G + g] = 0;
        for (let k = off[i]; k < off[i + 1]; k++) {
          const j = to[k];
          if (!has[j]) continue;
          W += w[k];
          for (let g = 0; g < G; g++) next[i * G + g] += w[k] * p[j * G + g];
        }
        for (let g = 0; g < G; g++) next[i * G + g] = W ? p[i * G + g] + spread * (next[i * G + g] / W - p[i * G + g]) : p[i * G + g];
      }
      // 改写：每种意义的推力 = 改写力 × 比例^keep；比例往推力的分配靠近 rewrite。keep < 1，小的意义推力相对较大，不会被推到零
      for (let i = 0; i < N; i++) {
        if (!has[i]) continue;
        let sum = 0;
        for (let g = 0; g < G; g++) { push[g] = t >= enter[g] && next[i * G + g] > 0 ? force[g] * Math.pow(next[i * G + g], keep) : 0; sum += push[g]; }
        for (let g = 0; g < G; g++) p[i * G + g] = sum ? (1 - rewrite) * next[i * G + g] + rewrite * push[g] / sum : next[i * G + g];
      }
      for (let m = 0; m < got.length; m += 2) {
        const [i, j] = [got[m], got[m + 1]];
        has[i] = 1;
        for (let g = 0; g < G; g++) p[i * G + g] = p[j * G + g];
      }
    }
    look(t);
  }
  return { seed, frames, counts, starts };
}
export const runMany = (together = false, seed = 1) => Array.from({ length: RUNS }, (_, k) => simulate({ space: runMany.space, together, seed: seed + k }));

// ---------- 读一帧 ----------
// 比例最高的意义（没有意义 = -1）
export function top(a, i) { let g = -1, v = 0; for (let k = 0; k < G; k++) if (a[i * G + k] > v) { v = a[i * G + k]; g = k; } return g; }
// 混合程度：1 − Σp²，再除以四种平分时的 1 − 1/4。0 = 只有一种，1 = 四种各占四分之一；没有意义 = -1
export function mixOf(a, i) {
  let s = 0, n = 0;
  for (let g = 0; g < G; g++) n += a[i * G + g];
  if (!n) return -1;
  for (let g = 0; g < G; g++) s += (a[i * G + g] / n) ** 2;
  return (1 - s) / (1 - 1 / G);
}
// 叠了几种：比例至少 seen 的意义有几种（没有意义 = 0）
export function kinds(a, i) {
  let n = 0, c = 0;
  for (let g = 0; g < G; g++) n += a[i * G + g];
  if (!n) return 0;
  for (let g = 0; g < G; g++) if (a[i * G + g] / n >= V('seen')) c++;
  return c;
}

// 一组推演的总结（最后一回合）：每格平均叠了几种、平均混合程度（只算有意义的格子）、
// 多数格子里有几成是「混合」的（至少两种）、次要的「比例最高的格子最多」次数
export function summary(runs) {
  let K = 0, M = 0, multi = 0, n = 0;
  const wins = new Array(G).fill(0);
  for (const r of runs) {
    const a = r.frames.at(-1), tops = new Array(G).fill(0);
    for (let i = 0; i < a.length / G; i++) {
      const m = mixOf(a, i);
      if (m < 0) continue;
      const k = kinds(a, i);
      K += k; M += m; multi += k >= 2; n++;
      tops[top(a, i)]++;
    }
    const best = Math.max(...tops);
    tops.forEach((c, g) => c === best && wins[g]++);
  }
  return { kinds: K / n, mix: M / n, multi: multi / n, wins };
}
