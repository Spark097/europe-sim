// 尼采《论道德的谱系》第二篇 §12–13：惩罚里有两样东西——
//   比较持久的「程序」（行为、仪式、一套严格的步骤），和流动的「意义」（目的、期待）。
//   程序比它被用来惩罚还早；意义则一次次被更强的力量接管、改写。到了晚近，"惩罚"不再只有一个意义，
//   而是许多意义的综合，所以无法定义——"只有没有历史的东西才能被定义"。
// 这里把四种意义当成四个群体，在同一块地上争夺"这里的惩罚是什么意思"。
// 出场先后按他的谱系：债务最早（§4–8），共同体把违约者逐出（§9），征服者建国（§17），祭司把债改写成罪（§21–22）。
// 数值是这里的设定，尼采没有给数字。后出场的改写力（fight）较强，用来抵消晚到；否则最早的「偿还」几乎总是赢。

import { spread, layers, wins } from '../../engine/sim.js';

export const GROUPS = [
  { id: 'debt',  name: '偿还', who: '债权人', color: '#e8b04b', enter: 0,  grab: .34, fight: .30, far: .5,
    says: '惩罚是还债：欠了的，用痛苦来抵', ref: '§4–6、§13' },
  { id: 'exile', name: '逐出', who: '共同体', color: '#4ea6e8', enter: 15, grab: .30, fight: .50, far: .2,
    says: '惩罚是对和平之敌宣战：把违约的人赶出保护之外', ref: '§9、§13' },
  { id: 'fear',  name: '威慑', who: '统治者', color: '#e5534b', enter: 35, grab: .26, fight: .70, far: .3,
    says: '惩罚是让人害怕决定和执行惩罚的那一方', ref: '§13、§17' },
  { id: 'guilt', name: '赎罪', who: '祭司', color: '#a97ce0', enter: 55, grab: .22, fight: .90, far: .3,
    says: '惩罚是赎罪：债变成了罪，欠的是神', ref: '§21–22' }
];
export const TURNS = 150, EVERY = 5, RUNS = 30, SEA = 0.35;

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

// 出场：随机挑一格，连同陆路相邻的几格一起占下（落在别人的地上就是"接管"）
function enter(world, g) {
  const { space: { N, off, to, w }, owner, rand, state } = world, i = Math.floor(rand() * N);
  (state.starts ||= [])[g] = { cell: i, took: owner[i], turn: world.turn };
  owner[i] = g;
  for (let k = off[i]; k < off[i + 1]; k++) if (w[k] === 1) owner[to[k]] = g;
}

// together：四个群体同时出场（对照组）
export function config(space, { together = false } = {}) {
  const groups = GROUPS.map(g => ({ ...g, enter: together ? 0 : g.enter }));
  return {
    space, groups, turns: TURNS, every: EVERY,
    init: world => groups.forEach((g, k) => g.enter === 0 && enter(world, k)),
    rule: world => {
      groups.forEach((g, k) => g.enter === world.turn && enter(world, k));
      spread(world);
    }
  };
}

// ---------- 衡量结局：叠了几种、混合程度（§13：晚近的惩罚是许多意义的综合，没有哪一个赢） ----------
// 混合程度：这一格从有人定义起，各意义占了几成的时间（按存下的帧数），算 1 − Σp²，再除以四种平分时的 1 − 1/4。
//   0 = 一直只有一种；1 = 四种各占四分之一。upto 指定算到第几帧（默认最后）。从没人定义的格子回传 -1。
export function mixOf(frames, i, upto = frames.length - 1) {
  const G = GROUPS.length, n = new Array(G).fill(0);
  let tot = 0;
  for (let f = 0; f <= upto; f++) { const g = frames[f][i]; if (g >= 0) { n[g]++; tot++; } }
  if (!tot) return -1;
  return (1 - n.reduce((s, v) => s + (v / tot) ** 2, 0)) / (1 - 1 / G);
}
// 一组推演的总结：每格平均叠了几种意义、平均混合程度（都只算有人定义过的格子），以及次要的「占地最多」次数
export function summary(runs) {
  let L = 0, M = 0, n = 0;
  for (const r of runs) for (let i = 0; i < r.held.length; i++) {
    const m = mixOf(r.frames, i);
    if (m < 0) continue;
    L += layers(r.held[i]); M += m; n++;
  }
  return { layers: L / n, mix: M / n, wins: wins(runs, GROUPS.length) };
}
