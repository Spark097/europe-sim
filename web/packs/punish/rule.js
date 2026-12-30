// 谱系地图的规则：几个概念放在同一块地上一起推演。规则不碰画面，可以在 Node 里测试。
//
// 尼采《论道德的谱系》第二篇 §12–13：惩罚里比较持久的是「程序」，流动的是「意义」；意义一次次被更强的力量接管、改写，
//   到了晚近，"惩罚"不再只有一个意义，而是许多意义的综合，所以无法定义。
// 每一格、每个概念存四种意义各占几成（加起来为 1）。每回合：
//   带到——还没有意义的格子被邻格带到；扩散——比例像气体一样往邻格流；
//   改写——有两种规则：
//     groups（惩罚、罪责）：每个群体按自己的改写力把比例往自己的意义推，旧意义变少但不归零；
//     background（世俗）：没有群体，比例往「背景」靠近，背景由结构层和事件决定。
// 群体跨概念共用：同一回合、同一格出场，同时在每个概念里种下自己的意义。改写力 = 结构层（structure.js）× 事件（events.js）。
// 跨概念规则：一个概念里某种意义越浓，另一个概念里某种意义的推力越大（params.js 的 CROSS）。
// 原文主张和规则的对照见 docs/punish.md。所有数值在 params.js、structure.js、events.js，逐条注明出处或「推测」。

import { rng } from '../../engine/sim.js';
import { GROUPS, CONCEPTS, CROSS, PARAMS } from './params.js';
import { LAYERS, ERAS, eraOf, levelOf } from './structure.js';
import { EVENTS } from './events.js';

export { GROUPS, CONCEPTS, CROSS, PARAMS, EVENTS };
const V = (k, o) => o?.[k] ?? PARAMS[k].value, G = GROUPS.length, C = CONCEPTS.length;
export const TURNS = V('turns'), EVERY = V('every'), RUNS = V('runs'), SEA = V('sea');
// 第 t 回合是哪一年：回合长度分段（params.js 的 years），越近代越短
export function yearOf(t) {
  let y = V('start'), left = t;
  for (const [n, len] of V('years')) { const k = Math.min(left, n); y += k * len; left -= k; if (left <= 0) break; }
  return y;
}
// 某一年落在第几回合（第一个年份不早于它的回合）
export function turnOf(year) { let t = 0; while (t < TURNS && yearOf(t) < year) t++; return t; }
export const Q = 255;   // 存帧时比例乘上 Q 存成整数（0–255）
export const conceptIndex = id => CONCEPTS.findIndex(c => c.id === id);
export const groupIndex = id => GROUPS.findIndex(g => g.id === id);
export const isGroupConcept = c => !CONCEPTS[c].rule || CONCEPTS[c].rule === 'groups';
export const isSourceConcept = c => CONCEPTS[c].rule === 'sources';
export const GROUP_CONCEPTS = CONCEPTS.map((_, c) => c).filter(isGroupConcept);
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

// ---------- 力量场：每格、每个群体的改写力，以及事件对各概念意义的加成 ----------
export const km = (la1, ln1, la2, ln2) => 111.2 * Math.hypot(la2 - la1, (ln2 - ln1) * Math.cos((la1 + la2) / 2 * Math.PI / 180));
// 源头式概念的源头：落在哪一格、第几回合（第一个年份不早于它的回合）
const cellCache = new WeakMap();
export function sourcesOf(c, world) {
  if (!cellCache.has(world)) cellCache.set(world, new Map());
  const memo = cellCache.get(world);
  if (!memo.has(c)) memo.set(c, (CONCEPTS[c].sources || []).map(s => {
    let best = 0, d = Infinity;
    for (let i = 0; i < world.lat.length; i++) { const e = km(world.lat[i], world.lng[i], s.place[0], s.place[1]); if (e < d) { d = e; best = i; } }
    return { ...s, cell: best, turn: turnOf(s.year) };
  }));
  return memo.get(c);
}
// 这一年每回合扩散几步
export const hopsAt = (year, params) => V('hops', params).find(([until]) => year < until)[1];

const decayCache = new WeakMap();
// 每个事件对每格的距离衰减 e^(−d/R)，按效果存
function decays(world) {
  if (decayCache.has(world)) return decayCache.get(world);
  const N = world.region.length, out = EVENTS.map(e => e.effects.map(f => {
    const a = new Float32Array(N);
    for (let i = 0; i < N; i++) a[i] = Math.exp(-km(world.lat[i], world.lng[i], e.place[0], e.place[1]) / f.R);
    return a;
  }));
  decayCache.set(world, out);
  return out;
}
// 某一年的力量场。opt.structure = false：不用结构层；opt.events = false：不用事件。
// 回传 { force: Float32Array(N*G)（第 i 格群体 g），boost: 每个概念一个 Float32Array(N*G)（意义的推力倍数），
//        active: 已经发生的事件序号, era }
export function fieldAt(world, year, opt = {}) {
  const N = world.region.length, era = eraOf(year), force = new Float32Array(N * G), boost = CONCEPTS.map(() => new Float32Array(N * G).fill(1));
  for (let g = 0; g < G; g++) {
    const L = opt.structure === false ? null : GROUPS[g].layer;
    const byRegion = L && ERAS.map((_, e) => Object.keys(LAYERS[L].levels).map((_, r) => levelOf(L, r, e).value));
    for (let i = 0; i < N; i++) force[i * G + g] = L ? byRegion[era][world.region[i]] : GROUPS[g].force;
  }
  const active = [];
  if (opt.events !== false) {
    const dec = decays(world);
    EVENTS.forEach((e, k) => {
      if (e.year > year) return;
      active.push(k);
      e.effects.forEach((f, x) => {
        const d = dec[k][x];
        if (f.group) { const g = groupIndex(f.group); for (let i = 0; i < N; i++) force[i * G + g] *= Math.max(.05, 1 + f.a * d[i]); }
        else { const c = conceptIndex(f.concept), b = boost[c]; for (let i = 0; i < N; i++) b[i * G + f.meaning] *= Math.max(.05, 1 + f.a * d[i]); }
      });
    });
  }
  return { force, boost, active, era };
}
// 背景式概念的背景推力：第一种意义 = 结构层 base 的档次；其余 = 事件的加成减 1（没有事件就是 0）
function backdrop(world, c, field, opt) {
  const N = world.region.length, out = new Float32Array(N * G), base = CONCEPTS[c].base, b = field.boost[c];
  const byRegion = base && opt.structure !== false ? Object.keys(LAYERS[base].levels).map((_, r) => levelOf(base, r, field.era).value) : null;
  for (let i = 0; i < N; i++) {
    out[i * G] = byRegion ? byRegion[world.region[i]] : .6;
    for (let g = 1; g < G; g++) out[i * G + g] = b[i * G + g] - 1;
  }
  return out;
}

// ---------- 一次推演 ----------
// space 来自 engine 的 space()；world 来自 structure.js 的 makeWorld()（每格的区、经纬度）。
// 选项：together = 四个群体同时出场（对照组）；without = 去掉第几个群体（反事实）；structure / events = false 关掉结构层 / 事件；
//   params：换掉 PARAMS 里的值；cross：跨概念规则的 k 乘上几倍；frames = false 只留最后一帧（只要总结时省记忆体）；
//   every：每几回合存一帧（画面播放正在看的那一次时用 1，其余用 EVERY）。
// 回传 concepts[c]：{ frames, counts, first, from }。
//   frames 每 EVERY 回合一帧，Uint8Array(N*G)，第 i 格第 g 种意义 = frames[f][i*G+g] / Q，全 0 = 还没有意义；counts：每回合各意义的比例加总；
//   first[i*G+g]：这种意义第几回合到达这格（比例到 seen）；from[i*G+g]：从哪一格来（-2 = 在这里出现，-1 = 没到过）。
// starts[g]：群体 g 的起点。concepts：只推演这几个概念（id 的数组；不给就全部），没推演的概念回传 null。
// 源头式概念（惩罚）：没有群体；源头到了它的年份，在所在格连同陆路相邻几格种下它的意义，之后每回合再往源头那一格推 emit。
//   扩散每回合走 hops 步；每一步「带到」和「扩散」的速率都乘上这种意义的 medium 那一层在接收格的档次（沿结构层的网络传）。
//   改写时推力 = 同一个档次 × 比例^keep：结构层同时决定这种意义在这格传得多快、站得多稳。
export function simulate({ space: { N, off, to, w }, world, together = false, without = -1, seed = 1, structure = true, events = true, params = null, cross = 1, frames: keepFrames = true, every = EVERY, concepts: only = null }) {
  const opt = { structure, events }, on = CONCEPTS.map(x => !only || only.includes(x.id));
  const rand = rng(seed), enter = GROUPS.map((g, k) => k === without ? Infinity : together ? 0 : g.enter);
  const plant = V('plant', params), reach = V('reach', params), spread = V('spread', params), rewrite = V('rewrite', params), keep = V('keep', params), seen = V('seen', params);
  const pow = keep === .5 ? Math.sqrt : v => Math.pow(v, keep);
  const p = CONCEPTS.map(() => new Float32Array(N * G)), next = CONCEPTS.map(() => new Float32Array(N * G)), has = CONCEPTS.map(() => new Uint8Array(N));
  const out = CONCEPTS.map(() => ({ frames: [], counts: [], first: new Int16Array(N * G).fill(-1), from: new Int32Array(N * G).fill(-1) }));
  const starts = [], push = new Float64Array(G);
  let field = null, key = '', back = [];
  const look = t => CONCEPTS.forEach((_, c) => {
    if (!on[c]) return;
    const n = new Float32Array(G), a = p[c], h = has[c], o = out[c];
    for (let i = 0; i < N; i++) if (h[i]) for (let g = 0; g < G; g++) {
      n[g] += a[i * G + g];
      // 记到达：比例第一次到 seen 的回合，和这时比例最高的有意义邻格
      if (o.first[i * G + g] < 0 && a[i * G + g] >= seen) {
        o.first[i * G + g] = t;
        let best = -2, bv = seen;
        for (let k = off[i]; k < off[i + 1]; k++) { const j = to[k]; if (h[j] && o.first[j * G + g] >= 0 && o.first[j * G + g] < t && a[j * G + g] >= bv) { bv = a[j * G + g]; best = j; } }
        o.from[i * G + g] = best;
      }
    }
    o.counts.push(n);
    if (t % every === 0 && (keepFrames || t === TURNS)) { const f = new Uint8Array(N * G); for (let k = 0; k < f.length; k++) f[k] = a[k] * Q + .5; o.frames.push(f); }
  });
  // 出场：按结构层加权挑一格（档次的平方；没有结构层就均匀），连同陆路相邻几格，每个群体式概念里都把比例往这个群体的意义推 plant
  const arrive = (g, t) => {
    const f = field.force;
    let i = Math.floor(rand() * N);
    if (GROUPS[g].layer && structure) {
      let s = 0;
      for (let x = 0; x < N; x++) s += f[x * G + g] ** 2;
      let r = rand() * s;
      for (i = 0; i < N - 1; i++) if ((r -= f[i * G + g] ** 2) <= 0) break;
    }
    const cells = [i];
    starts[g] = { cell: i, turn: t, over: CONCEPTS.map((_, c) => has[c][i] && isGroupConcept(c) ? top(p[c], i) : -1) };
    for (let k = off[i]; k < off[i + 1]; k++) if (w[k] === 1) cells.push(to[k]);
    for (const c of GROUP_CONCEPTS) {
      if (!on[c]) continue;
      const a = p[c], h = has[c];
      for (const x of cells) {
        for (let q = 0; q < G; q++) a[x * G + q] = h[x] ? a[x * G + q] * (1 - plant) + (q === g ? plant : 0) : +(q === g);
        h[x] = 1;
      }
    }
  };
  // ---------- 源头式概念 ----------
  const SOURCES = CONCEPTS.map((_, c) => c).filter(c => on[c] && isSourceConcept(c));
  const emit = V('emit', params), media = new Map();
  // 意义 g 在第 i 格、这个时代传得多快：medium 那一层的档次（关掉结构层时一律 .6）
  const mediumOf = (c, era) => {
    const key = c + '-' + era;
    if (!media.has(key)) {
      const m = new Float32Array(N * G), byMeaning = new Array(G).fill(null);
      for (const s of CONCEPTS[c].sources) byMeaning[s.meaning] = s.medium;
      for (let g = 0; g < G; g++) {
        const L = byMeaning[g];
        if (!L) continue;
        const v = Object.keys(LAYERS[L].levels).map((_, r) => structure ? levelOf(L, r, era).value : .6);
        for (let i = 0; i < N; i++) m[i * G + g] = v[world.region[i]];
      }
      media.set(key, m);
    }
    return media.get(key);
  };
  function stepSources(c, t, year, era) {
    const a = p[c], b = next[c], h = has[c], src = sourcesOf(c, world), m = mediumOf(c, era), rw = CONCEPTS[c].rewrite ?? rewrite, sd = CONCEPTS[c].spread ?? spread;
    for (const s of src) {
      if (s.turn === t) {   // 出现：所在格连同陆路相邻几格
        const cells = [s.cell];
        for (let k = off[s.cell]; k < off[s.cell + 1]; k++) if (w[k] === 1) cells.push(to[k]);
        for (const x of cells) { for (let q = 0; q < G; q++) a[x * G + q] = h[x] ? a[x * G + q] * (1 - plant) + (q === s.meaning ? plant : 0) : +(q === s.meaning); h[x] = 1; }
      } else if (t > s.turn) {   // 一直在喷
        for (let q = 0; q < G; q++) a[s.cell * G + q] = a[s.cell * G + q] * (1 - emit) + (q === s.meaning ? emit : 0);
      }
    }
    if (t === 0) return;
    for (let step = hopsAt(year, params); step > 0; step--) {
      // 带到：还没有意义的格子，被一个有意义的邻格带到（机率 × 邻格比例最高的意义在这格的传播档次），照抄它的比例
      const mine = [];
      for (let i = 0; i < N; i++) {
        if (h[i]) continue;
        for (let k = off[i]; k < off[i + 1]; k++) { const j = to[k]; if (h[j] && rand() < reach * w[k] * m[i * G + top(a, j)]) { mine.push(i, j); break; } }
      }
      // 扩散：每种意义往邻格的加权平均靠近 spread × 传播档次，再除回加起来为 1
      for (let i = 0; i < N; i++) {
        if (!h[i]) continue;
        let W = 0, sum = 0;
        for (let g = 0; g < G; g++) b[i * G + g] = 0;
        for (let k = off[i]; k < off[i + 1]; k++) { const j = to[k]; if (!h[j]) continue; W += w[k]; for (let g = 0; g < G; g++) b[i * G + g] += w[k] * a[j * G + g]; }
        for (let g = 0; g < G; g++) { b[i * G + g] = W ? a[i * G + g] + sd * m[i * G + g] * (b[i * G + g] / W - a[i * G + g]) : a[i * G + g]; if (b[i * G + g] < 0) b[i * G + g] = 0; sum += b[i * G + g]; }
        if (sum) for (let g = 0; g < G; g++) b[i * G + g] /= sum;
      }
      for (let i = 0; i < N; i++) if (h[i]) for (let g = 0; g < G; g++) a[i * G + g] = b[i * G + g];
      for (let x = 0; x < mine.length; x += 2) { const i = mine[x], j = mine[x + 1]; h[i] = 1; for (let g = 0; g < G; g++) a[i * G + g] = a[j * G + g]; }
    }
    // 改写：推力 = 传播档次 × 比例^keep：结构层在哪里强，这种意义在哪里就传得快、也站得稳；旧意义变少但不归零
    for (let i = 0; i < N; i++) {
      if (!h[i]) continue;
      let sum = 0;
      for (let g = 0; g < G; g++) { push[g] = a[i * G + g] > 0 ? m[i * G + g] * pow(a[i * G + g]) : 0; sum += push[g]; }
      if (!sum) continue;
      for (let g = 0; g < G; g++) a[i * G + g] = (1 - rw) * a[i * G + g] + rw * push[g] / sum;
    }
  }
  for (let t = 0; t <= TURNS; t++) {
    const year = yearOf(t), era = eraOf(year), k = `${era}-${events ? EVENTS.filter(e => e.year <= year).length : 0}`;
    if (k !== key) { key = k; field = fieldAt(world, year, opt); back = CONCEPTS.map((_, c) => isGroupConcept(c) ? null : backdrop(world, c, field, opt)); }
    if (t === 0) CONCEPTS.forEach((x, c) => { if (on[c] && x.rule === 'background') { has[c].fill(1); for (let i = 0; i < N; i++) p[c][i * G] = 1; } });   // 背景一开始就在
    if (GROUP_CONCEPTS.some(c => on[c])) GROUPS.forEach((_, g) => enter[g] === t && arrive(g, t));
    for (const c of SOURCES) stepSources(c, t, year, era);
    if (t > 0) {
      const got = [];
      for (let c = 0; c < C; c++) {
        if (!on[c] || isSourceConcept(c)) { got.push([]); continue; }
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
      // 改写
      const f = field.force;
      for (let c = 0; c < C; c++) {
        if (!on[c] || isSourceConcept(c)) continue;
        const a = p[c], b = next[c], h = has[c], bo = field.boost[c], bg = back[c], xs = CROSSES.filter(r => r.tc === c), rw = CONCEPTS[c].rewrite ?? rewrite;
        for (let i = 0; i < N; i++) {
          if (!h[i]) continue;
          let sum = 0;
          if (bg) {   // 背景式：推力 = 背景 × 比例^keep，但没有的意义也要能从背景长出来，所以比例先加一点底
            for (let g = 0; g < G; g++) push[g] = bg[i * G + g] > 0 ? bg[i * G + g] * pow(b[i * G + g] + .02) : 0;
          } else {    // 群体式：推力 = 改写力 × 比例^keep × 事件加成（× 跨概念的加成）
            for (let g = 0; g < G; g++) push[g] = t >= enter[g] && b[i * G + g] > 0 ? f[i * G + g] * bo[i * G + g] * pow(b[i * G + g]) : 0;
            for (const r of xs) if (has[r.fc][i]) push[r.tg] *= 1 + r.k * cross * next[r.fc][i * G + r.fg];
          }
          for (let g = 0; g < G; g++) sum += push[g];
          for (let g = 0; g < G; g++) a[i * G + g] = sum ? (1 - rw) * b[i * G + g] + rw * push[g] / sum : b[i * G + g];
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
  return { seed, concepts: out.map((o, c) => on[c] ? o : null), starts };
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
// 力量：群体 g 在这格的声音 = 这格它的改写力 × 它的意义在各群体式概念里的平均比例（只算这格已有意义的概念）。
// frames：各群体式概念的同一帧；force：这一年的力量场（fieldAt().force）。回传 [最强的群体, 各群体的值]
export function power(frames, i, force) {
  const v = new Array(G).fill(0);
  let n = 0;
  for (const a of frames) {
    let s = 0;
    for (let g = 0; g < G; g++) s += a[i * G + g];
    if (!s) continue;
    n++;
    for (let g = 0; g < G; g++) v[g] += force[i * G + g] * a[i * G + g] / s;
  }
  if (!n) return [-1, v];
  let best = 0;
  for (let g = 1; g < G; g++) if (v[g] > v[best]) best = g;
  return [best, v.map(x => x / n)];
}
// 回溯：概念 c 的意义 g 怎么到达第 i 格——沿 from 往回走到出现的地方。回传 [{ cell, turn }]，从源头到这格
export function trace(concept, i, g) {
  const out = [];
  for (let x = i, n = 0; x >= 0 && n < 500; n++) {
    const t = concept.first[x * G + g];
    if (t < 0) break;
    out.unshift({ cell: x, turn: t });
    x = concept.from[x * G + g];
  }
  return out;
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
export function powerSummary(runs, world, opt = {}) {
  const share = new Array(G).fill(0), force = fieldAt(world, yearOf(TURNS), opt).force;
  for (const r of runs) {
    const fs = GROUP_CONCEPTS.map(c => r.concepts[c].frames.at(-1)), N = fs[0].length / G;
    let n = 0;
    const s = new Array(G).fill(0);
    for (let i = 0; i < N; i++) { const [g] = power(fs, i, force); if (g >= 0) { s[g]++; n++; } }
    s.forEach((v, g) => share[g] += v / n / runs.length);
  }
  return share;
}
// 结局有几成是结构决定的：30 次里，比例最高的意义至少 80% 次都一样的格子占几成
export function settled(runs, c = 0, bar = .8) {
  const N = runs[0].concepts[c].frames.at(-1).length / G;
  let n = 0, s = 0;
  for (let i = 0; i < N; i++) {
    const k = new Array(G).fill(0);
    let m = 0;
    for (const r of runs) { const g = top(r.concepts[c].frames.at(-1), i); if (g >= 0) { k[g]++; m++; } }
    if (!m) continue;
    n++; s += Math.max(...k) / m >= bar;
  }
  return s / n;
}
