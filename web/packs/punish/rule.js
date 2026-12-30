// 谱系地图的规则：几个概念（「惩罚」「罪责」……）放在同一块地上一起推演，共用同一批群体。
// 尼采《论道德的谱系》第二篇 §12–13：惩罚里比较持久的是「程序」，流动的是「意义」；意义一次次被更强的力量接管、改写，
//   到了晚近，"惩罚"不再只有一个意义，而是许多意义的综合，所以无法定义。
// 这里每一格、每个概念存几种意义各占几成（加起来为 1）。意义不整格换主人，而是：
//   扩散——比例像气体一样往邻格流；改写——每个群体按自己的改写力把比例往自己的意义推，旧意义变少但不归零。
// 群体跨概念共用：一个群体在同一回合、同一格出场，同时把它在每个概念里的意义种下去；改写力也只有一份。
// 跨概念规则：一个概念里某种意义越浓，另一个概念里某种意义的推力越大（params.js 的 CROSS）。
// 原文主张和规则的对照见 docs/punish.md。所有数值在 params.js，逐条注明出处或「推测」。

import { rng } from '../../engine/sim.js';
import { GROUPS, CONCEPTS, CROSS, PARAMS, force as forceOf } from './params.js';

export { GROUPS, CONCEPTS, CROSS, PARAMS };
const V = k => PARAMS[k].value, G = GROUPS.length, C = CONCEPTS.length;
export const TURNS = V('turns'), EVERY = V('every'), RUNS = V('runs'), SEA = V('sea');
export const Q = 255;   // 存帧时比例乘上 Q 存成整数（0–255）
export const conceptIndex = id => CONCEPTS.findIndex(c => c.id === id);
// 跨概念规则换成序号：{ fc, fg, tc, tg, k }
export const CROSSES = CROSS.map(r => ({ fc: conceptIndex(r.from[0]), fg: r.from[1], tc: conceptIndex(r.to[0]), tg: r.to[1], k: r.k, why: r.why }));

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

// 一次推演。space 来自 engine 的 space()；together = 四个群体同时出场（对照组）；
// forces：换掉群体的改写力（检查、敏感度分析用）；frames = false 时只留最后一帧（只要总结时省记忆体）。
// 回传 concepts[c]：{ frames, counts }。frames 每 EVERY 回合一帧，Uint8Array(N*G)，第 i 格第 g 种意义 = frames[f][i*G+g] / Q，
//   全 0 = 还没有意义；counts：每回合各意义的比例加总（相当于占了几格）。starts[g]：群体 g 的起点。
export function simulate({ space: { N, off, to, w }, together = false, seed = 1, forces = null, frames: keepFrames = true }) {
  const rand = rng(seed), enter = GROUPS.map(g => together ? 0 : g.enter);
  const force = GROUPS.map((_, g) => forces ? forces[g] : forceOf(g));
  const plant = V('plant'), reach = V('reach'), spread = V('spread'), rewrite = V('rewrite'), keep = V('keep');
  const pow = keep === .5 ? Math.sqrt : v => Math.pow(v, keep);
  const p = CONCEPTS.map(() => new Float32Array(N * G)), next = CONCEPTS.map(() => new Float32Array(N * G)), has = CONCEPTS.map(() => new Uint8Array(N));
  const out = CONCEPTS.map(() => ({ frames: [], counts: [] })), starts = [], push = new Float64Array(G);
  const look = t => CONCEPTS.forEach((_, c) => {
    const n = new Float32Array(G), a = p[c], h = has[c];
    for (let i = 0; i < N; i++) if (h[i]) for (let g = 0; g < G; g++) n[g] += a[i * G + g];
    out[c].counts.push(n);
    if (t % EVERY === 0 && (keepFrames || t === TURNS)) { const f = new Uint8Array(N * G); for (let k = 0; k < f.length; k++) f[k] = a[k] * Q + .5; out[c].frames.push(f); }
  });
  // 出场：随机一格连同陆路相邻几格，每个概念里都把比例往这个群体的意义推 plant；还没有意义的格子就整格是它
  const arrive = (g, t) => {
    const i = Math.floor(rand() * N), cells = [i];
    starts[g] = { cell: i, turn: t, over: CONCEPTS.map((_, c) => has[c][i] ? top(p[c], i) : -1) };
    for (let k = off[i]; k < off[i + 1]; k++) if (w[k] === 1) cells.push(to[k]);
    CONCEPTS.forEach((_, c) => {
      const a = p[c], h = has[c];
      for (const x of cells) {
        for (let q = 0; q < G; q++) a[x * G + q] = h[x] ? a[x * G + q] * (1 - plant) + (q === g ? plant : 0) : +(q === g);
        h[x] = 1;
      }
    });
  };
  for (let t = 0; t <= TURNS; t++) {
    GROUPS.forEach((_, g) => enter[g] === t && arrive(g, t));
    if (t > 0) {
      const got = [];
      for (let c = 0; c < C; c++) {
        const a = p[c], b = next[c], h = has[c], mine = [];
        // 带到：还没有意义的格子，被一个有意义的邻格带到，照抄它的比例（这一回合结束时才生效）
        for (let i = 0; i < N; i++) {
          if (h[i]) continue;
          for (let k = off[i]; k < off[i + 1]; k++) if (h[to[k]] && rand() < reach * w[k]) { mine.push(i, to[k]); break; }
        }
        got.push(mine);
        // 扩散：往有意义的邻格的加权平均靠近 spread
        for (let i = 0; i < N; i++) {
          if (!h[i]) continue;
          let W = 0;
          for (let g = 0; g < G; g++) b[i * G + g] = 0;
          for (let k = off[i]; k < off[i + 1]; k++) {
            const j = to[k];
            if (!h[j]) continue;
            W += w[k];
            for (let g = 0; g < G; g++) b[i * G + g] += w[k] * a[j * G + g];
          }
          for (let g = 0; g < G; g++) b[i * G + g] = W ? a[i * G + g] + spread * (b[i * G + g] / W - a[i * G + g]) : a[i * G + g];
        }
      }
      // 改写：推力 = 改写力 × 比例^keep（× 跨概念的加成）；比例往推力的分配靠近 rewrite。keep < 1，小的意义推力相对较大，不会被推到零
      for (let c = 0; c < C; c++) {
        const a = p[c], b = next[c], h = has[c], cross = CROSSES.filter(r => r.tc === c);
        for (let i = 0; i < N; i++) {
          if (!h[i]) continue;
          let sum = 0;
          for (let g = 0; g < G; g++) { push[g] = t >= enter[g] && b[i * G + g] > 0 ? force[g] * pow(b[i * G + g]) : 0; }
          for (const r of cross) if (has[r.fc][i]) push[r.tg] *= 1 + r.k * next[r.fc][i * G + r.fg];
          for (let g = 0; g < G; g++) sum += push[g];
          for (let g = 0; g < G; g++) a[i * G + g] = sum ? (1 - rewrite) * b[i * G + g] + rewrite * push[g] / sum : b[i * G + g];
        }
      }
      for (let c = 0; c < C; c++) {
        const a = p[c], h = has[c], mine = got[c];
        for (let m = 0; m < mine.length; m += 2) {
          const i = mine[m], j = mine[m + 1];
          h[i] = 1;
          for (let g = 0; g < G; g++) a[i * G + g] = a[j * G + g];
        }
      }
    }
    look(t);
  }
  return { seed, concepts: out, starts, force };
}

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
// 力量：群体 g 在这格的声音 = 改写力 × 它的意义在各概念里的平均比例（只算这格已有意义的概念）。回传 [最强的群体, 各群体的值]
export function power(frames, i, force = GROUPS.map((_, g) => forceOf(g))) {
  const v = new Array(G).fill(0);
  let n = 0;
  for (const a of frames) {
    let s = 0;
    for (let g = 0; g < G; g++) s += a[i * G + g];
    if (!s) continue;
    n++;
    for (let g = 0; g < G; g++) v[g] += force[g] * a[i * G + g] / s;
  }
  if (!n) return [-1, v];
  let best = 0;
  for (let g = 1; g < G; g++) if (v[g] > v[best]) best = g;
  return [best, v.map(x => x / n)];
}

// 一组推演里概念 c 的总结（最后一回合）：每格平均叠了几种、平均混合程度（只算有意义的格子）、
// 有几成格子是两种以上的混合、次要的「比例最高的格子最多」次数
export function summary(runs, c = 0) {
  let K = 0, M = 0, multi = 0, n = 0;
  const wins = new Array(G).fill(0);
  for (const r of runs) {
    const a = r.concepts[c].frames.at(-1), tops = new Array(G).fill(0);
    for (let i = 0; i < a.length / G; i++) {
      const m = mixOf(a, i);
      if (m < 0) continue;
      const k = kinds(a, i);
      K += k; M += m; multi += k >= 2; n++;
      tops[top(a, i)]++;
    }
    const best = Math.max(...tops);
    tops.forEach((x, g) => x === best && wins[g]++);
  }
  return { kinds: K / n, mix: M / n, multi: multi / n, wins };
}

// 一组推演的「力量」总结（最后一回合）：每个群体在几成的格子里最强（30 次平均）
export function powerSummary(runs) {
  const share = new Array(G).fill(0);
  for (const r of runs) {
    const fs = r.concepts.map(c => c.frames.at(-1)), N = fs[0].length / G;
    let n = 0;
    const s = new Array(G).fill(0);
    for (let i = 0; i < N; i++) { const [g] = power(fs, i, r.force); if (g >= 0) { s[g]++; n++; } }
    s.forEach((v, g) => share[g] += v / n / runs.length);
  }
  return share;
}
