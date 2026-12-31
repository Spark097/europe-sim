// 推演内容包：几个概念（尼采的惩罚、罪责，泰勒的世俗）在欧洲与地中海上扩散、改写、混合，跑 30 次。
// 每个概念是一个透镜，另有一个「力量」透镜看每格最强的群体；一次只看一个。
// 规则见 rule.js；数值见 params.js（群体、概念）、structure.js（结构层）、events.js（事件）。
import { makeGrid } from '../../engine/grid.js';
import { space } from '../../engine/sim.js';
import { stack } from '../../engine/stack.js';
import { $, esc, createDock } from '../../engine/view.js';
import { glyphArt } from '../../engine/events.js';
import { GROUPS, CONCEPTS, CROSSES, EVENTS, TURNS, EVERY, RUNS, Q, GROUP_CONCEPTS, links, simulate, top, mixOf, kinds, power, summary, powerSummary, settled, fieldAt, yearOf, trace, isGroupConcept, groupIndex, conceptIndex } from './rule.js';
import { LAYERS, REGIONS, ERAS, STRENGTH, makeWorld, levelOf, eraOf } from './structure.js';
import { EVENT_TYPES, BECCARIA_V } from './events.js';

export const title = '谱系 · 推演';
export const map = {
  home: { desk: [[-11, 30], [42, 62]], phone: [[-10, 33], [40, 60]] },
  padding: { left: 300, right: 300, top: 140, bottom: 20 }, zoom: [2.5, 8], basemap: 'data/land.json'
};
export const data = ['cells'];

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const EMPTY = [58, 64, 74], G = GROUPS.length, FRAMES = TURNS / EVERY + 1;
const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
const pct = v => Math.round(v * 100) + '%';
// 颜色：群体式概念里跟着推动它的群体走；背景式概念（世俗）的意义自带颜色
const hex = (c, g) => (c >= 0 && CONCEPTS[c].meanings[g].color) || GROUPS[g].color;
const sw = (g, c = -1) => `<i class="sw" style="background:${hex(c, g)}"></i>`;
const tag = (g, rest, c = -1) => `<span class="nw">${sw(g, c)}${rest}</span>`;   // 色块和文字不拆行
const LENSES = [...CONCEPTS.map(c => [c.id, c.name]), ['power', '力量']];
const nameOf = (c, g) => c < 0 ? GROUPS[g].who : CONCEPTS[c].meanings[g].name;
const yearText = y => y < 0 ? `公元前 ${-y} 年` : `${y} 年`;
const turnText = t => `${yearText(yearOf(t))}`;
const MARK = { H: '高', M: '中', L: '低' };
// 一格的比例写成「■偿还 40%　■逐出 30%」，大的在前
const parts = (c, a, i) => GROUPS.map((_, g) => [g, a[i * G + g]]).filter(([, v]) => v >= .005).sort((x, y) => y[1] - x[1])
  .map(([g, v]) => tag(g, `${nameOf(c, g)} ${pct(v)}`, c)).join('　');
// 事件的符号：底色一律浅灰（颜色已经留给群体），图案分类型
const ICONS = Object.fromEntries(Object.entries(EVENT_TYPES).map(([t, x]) => [t, { url: glyphArt(t, { colors: { [t]: '#dfe4ea' }, glyphs: { [t]: x.glyph } }), width: 128, height: 128 }]));
// 地名只为认路
const PLACES = [
  ['伊比利亚', 40, -4], ['不列颠', 53, -1.8], ['法兰西', 46.8, 2.4], ['意大利', 42.6, 12.6], ['巴尔干', 42.6, 21.5],
  ['安纳托利亚', 39, 33], ['马格里布', 33.6, 2], ['埃及', 30.6, 30.6], ['黎凡特', 33.6, 36.4], ['中欧', 50.6, 12.5],
  ['斯堪的纳维亚', 61.5, 14], ['东欧平原', 54, 32]
].map(([text, lat, lng]) => ({ text, position: [lng, lat] }));
const SEAS = [['地中海', 35.2, 18], ['黑海', 43.3, 34.2], ['北海', 56, 3], ['波罗的海', 57.5, 19.4], ['大西洋', 44, -8.5]]
  .map(([text, lat, lng]) => ({ text, position: [lng, lat] }));

export function start(view, [{ cells: ids, sea }]) {
  const { map, overlay, phone, lines, text, placeTip, roomy } = view;
  const grid = makeGrid(ids.map(h3 => ({ h3 })));
  const sp = space(ids, links(grid, sea));
  const hexes = ids.map((h3, i) => ({ h3, i, at: grid.center(h3) }));   // 格心先算好，播放时不再换算
  const world = makeWorld(ids);
  const evs = EVENTS.map((e, k) => ({ ...e, k, turn: Math.ceil((e.year - yearOf(0)) / (yearOf(1) - yearOf(0))), cell: byH3(grid.cellOf(e.place[0], e.place[1])) }));
  function byH3(h) { return ids.indexOf(h); }
  evs.forEach(e => e.position = grid.center(ids[e.cell]));
  const state = { lens: CONCEPTS[0].id, together: false, seed: 1, runs: [], sets: {}, sums: {}, run: 0, turn: TURNS, all: false, show: 'mix', pin: null, hover: null, playing: false };
  let busy = false, timer = 0;
  const ci = () => CONCEPTS.findIndex(c => c.id === state.lens);   // 概念透镜的序号；力量透镜 = -1
  $('title').querySelector('p').textContent = `欧洲与地中海 · ${ids.length.toLocaleString()} 格 · ${CONCEPTS.length} 个概念 · 跑 ${RUNS} 次`;
  $('credit').querySelector('div').innerHTML = '底图：<a href="https://www.naturalearthdata.com/">Natural Earth</a>（公有领域）· 格子：H3 res 4 · 文本：尼采《论道德的谱系》第二篇、泰勒《世俗时代》';

  // ---------- 推演：两种出场设定都跑。地图上看的那一组先跑（存下每一帧）；对照组在背后跑，只留最后一帧算总结 ----------
  const ORDERS = [[false, '按谱系先后'], [true, '同时出场']], pending = {};
  const sumOf = runs => ({ concepts: CONCEPTS.map((_, c) => ({ ...summary(runs, c), settled: settled(runs, c) })), power: powerSummary(runs, world) });
  // 在背景线程（worker.js）里跑，几个线程一起；不支援时就在这里跑。each(r, k) 照次序每跑完一次叫一次
  const pool = [], waiting = new Map();
  let jobs = 0, turn = 0, fineWorker = null;
  try {
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    for (let k = 0; k < n; k++) {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.postMessage({ space: { N: sp.N, off: sp.off, to: sp.to, w: sp.w }, world });
      w.onmessage = ({ data: { job, k, r } }) => waiting.get(job)?.(r, k);
      w.onerror = () => { pool.length = 0; };
      pool.push(w);
    }
    // 另开一个线程专门重跑正在看的那一次，不必排在 30 次后面
    if (pool.length) {
      fineWorker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      fineWorker.postMessage({ space: { N: sp.N, off: sp.off, to: sp.to, w: sp.w }, world });
      fineWorker.onmessage = ({ data: { job, k, r } }) => waiting.get(job)?.(r, k);
    }
  } catch { pool.length = 0; }
  function runSet(together, frames, each) {
    const out = [], seed = state.seed;
    let next = 0;
    return new Promise(done => {
      const job = ++jobs;
      const got = (r, k) => {
        out[k] = r;
        while (out[next]) { const x = next++; each?.(out[x], x); }   // 注意：each?.(…, next++) 在 each 是空时不会算参数
        if (next === RUNS) { waiting.delete(job); done(out); }
      };
      if (pool.length) { waiting.set(job, got); for (let k = 0; k < RUNS; k++) pool[turn++ % pool.length].postMessage({ job, k, opt: { together, seed: seed + k, frames } }); return; }
      let k = 0;
      const step = () => { got(simulate({ space: sp, world, together, seed: seed + k, frames }), k); if (++k < RUNS) setTimeout(step); };
      setTimeout(step);
    });
  }
  const ready = () => !busy && state.sets[state.together] === state.runs;
  async function runAll() {
    stop();
    const seed = state.seed, mine = state.together;
    if (!state.sets[mine]) {
      // 一次一次收：第一次跑完就先播，其余边看边算
      busy = true; state.runs = []; cache.clear();
      drawEra(`推演中…`);
      const runs = await runSet(mine, true, (r, k) => {
        if (seed !== state.seed || mine !== state.together) return;
        state.runs.push(r);
        if (k === 0) { busy = false; pickRun(0); } else drawLegend();
      });
      if (seed !== state.seed || mine !== state.together) return;
      state.sets[mine] = runs; state.sums[mine] = sumOf(runs);
      state.runs = runs;
    } else {
      state.runs = state.sets[mine];
      cache.clear();
      busy = false;
      pickRun(0);
    }
    cache.clear();
    drawLegend(); card();
    const other = !mine;
    if (!state.sums[other] && !pending[other]) (pending[other] = runSet(other, false)).then(runs => {
      delete pending[other];
      if (seed !== state.seed) return;
      state.sums[other] = sumOf(runs); drawLegend();
    });
  }
  const cache = new Map();
  const memo = (key, f) => cache.has(key) ? cache.get(key) : cache.set(key, f()).get(key);
  const run = () => state.runs[state.run];
  // 时间一律用回合 t（0–TURNS）。每次推演每 EVERY 回合存一帧；正在看的那一次另外按每回合重跑一遍（fine），播放时才能一回合一回合走
  const snap = t => Math.floor(t / EVERY) * EVERY;
  const eff = (r, t) => r.fine ? t : snap(t);   // 这一次推演实际看得到的回合（重跑的帧在 EVERY 的倍数上和原来的帧一模一样，所以合起来看时直接用 snap(t)）
  const raw = (r, c, t) => r.fine ? r.fine[c][t] : r.concepts[c].frames[t / EVERY | 0];
  // 概念 c 第 t 回合的比例（0–1）：这一次，或 30 次平均（只平均这格已有意义的那几次，再除回加起来为 1）
  const propsAt = (c, t) => state.all
    ? memo(`mean${c}-${snap(t)}`, () => {
        const out = new Float32Array(sp.N * G);
        for (const r of state.runs) { const a = r.concepts[c].frames[t / EVERY | 0]; for (let k = 0; k < out.length; k++) out[k] += a[k]; }
        for (let i = 0; i < sp.N; i++) { let s = 0; for (let g = 0; g < G; g++) s += out[i * G + g]; if (s) for (let g = 0; g < G; g++) out[i * G + g] /= s; }
        return out;
      })
    : memo(`p${c}-${state.run}-${eff(run(), t)}`, () => Float32Array.from(raw(run(), c, t), v => v / Q));
  // 混合程度：这一次；合起来看时是各次混合程度的平均（不是平均比例的混合程度，后者会把「每次不一样」也算成混合）
  const mixAt = (c, t) => state.all
    ? memo(`mix${c}-${snap(t)}`, () => { const out = new Float32Array(sp.N).fill(-1); for (let i = 0; i < sp.N; i++) { let s = 0, n = 0; for (const r of state.runs) { const m = mixOf(r.concepts[c].frames[t / EVERY | 0], i); if (m >= 0) { s += m; n++; } } if (n) out[i] = s / n; } return out; })
    : memo(`m${c}-${state.run}-${eff(run(), t)}`, () => { const a = raw(run(), c, t), out = new Float32Array(sp.N); for (let i = 0; i < sp.N; i++) out[i] = mixOf(a, i); return out; });
  // 这一年的力量场（结构层 × 事件）：每格每个群体的改写力，以及事件对各意义的加成。只在换时代或有新事件时才变
  const fieldOf = t => { const y = yearOf(t); return memo(`field${eraOf(y)}-${evs.filter(e => e.year <= y).length}`, () => fieldAt(world, y)); };
  // 力量：每格各群体的值（G 个一组）；一次推演，或 30 次平均
  const powerOf = (r, t) => memo(`pw${state.runs.indexOf(r)}-${eff(r, t)}`, () => {
    const fs = GROUP_CONCEPTS.map(c => raw(r, c, t)), out = new Float32Array(sp.N * G).fill(-1), force = fieldOf(eff(r, t)).force;
    for (let i = 0; i < sp.N; i++) { const [g, v] = power(fs, i, force); if (g >= 0) for (let k = 0; k < G; k++) out[i * G + k] = v[k]; }
    return out;
  });
  const powerAt = t => state.all
    ? memo('pwmean' + snap(t), () => {
        const out = new Float32Array(sp.N * G), n = new Uint8Array(sp.N);
        for (const r of state.runs) { const v = powerOf(r, snap(t)); for (let i = 0; i < sp.N; i++) if (v[i * G] >= 0) { n[i]++; for (let g = 0; g < G; g++) out[i * G + g] += v[i * G + g]; } }
        for (let i = 0; i < sp.N; i++) for (let g = 0; g < G; g++) out[i * G + g] = n[i] ? out[i * G + g] / n[i] : -1;
        return out;
      })
    : powerOf(run(), t);
  const strongest = (v, i) => { if (v[i * G] < 0) return -1; let b = 0; for (let g = 1; g < G; g++) if (v[i * G + g] > v[i * G + b]) b = g; return b; };
  // 第 t 回合，透镜下每格的第一名（比例最高的意义，或最强的群体）
  const firstOf = (r, t, c = ci()) => c < 0 ? (i => strongest(powerOf(r, t), i)) : (i => top(raw(r, c, t), i));
  const firstAt = (t, c = ci()) => c < 0 ? (i => strongest(powerAt(t), i)) : (i => top(propsAt(c, t), i));
  // 合起来看：30 次里有几成，这格的第一名和平均的第一名一样
  const agreeAt = t => memo(`agree${state.lens}-${snap(t)}`, () => {
    const out = new Float32Array(sp.N), mean = firstAt(snap(t)), each = state.runs.map(r => firstOf(r, snap(t)));
    for (let i = 0; i < sp.N; i++) { const g = mean(i); if (g >= 0) for (const e of each) out[i] += (e(i) === g) / RUNS; }
    return out;
  });

  // ---------- 底色：第一名的颜色（概念 = 比例最高的意义，力量 = 最强的群体）。合起来看时，越深 = 越多次都是它 ----------
  function colorOf(d) {
    if (!state.runs.length || busy) return EMPTY;
    const g = firstAt(state.turn)(d.i);
    if (g < 0) return EMPTY;
    const col = rgb(hex(ci(), g));
    return state.all ? mix(EMPTY, col, Math.min(1, 0.15 + (agreeAt(state.turn)[d.i] - 0.25) / 0.75 * 0.85)) : col;
  }

  // ---------- 证据：这格的结果靠的结构数据可不可信（0 弱、1 中、2 强）----------
  // 概念透镜看比例最高的意义由哪一层结构撑着（世俗看教会密度），力量透镜看最强的群体；共同体没有结构数据，算弱
  const evidenceOf = (g, i, f, c = ci()) => {
    const era = eraOf(yearOf(f)), layer = c >= 0 && !isGroupConcept(c) ? CONCEPTS[c].base : GROUPS[g].layer;
    return layer ? levelOf(layer, world.region[i], era).evidence : 0;
  };
  const fogAt = f => memo(`fog${state.lens}-${state.all}-${state.run}-${f}`, () => { const first = firstAt(f); return hexes.filter(d => { const g = first(d.i); return g >= 0 && evidenceOf(g, d.i, f) === 0; }); });
  const happened = t => evs.filter(e => e.turn <= t);

  // ---------- 叠加（至多一种）：混合（只在概念透镜）| 起点 | 事件 | 证据（白雾）| 回溯（点了格子才有）----------
  const SHOWS = [['mix', '混合'], ['events', '事件'], ['fog', '证据'], ['trace', '回溯'], ['starts', '起点'], ['', '不叠加']];
  const canShow = v => {
    const c = ci();
    if (v === 'mix') return c >= 0;
    if (v === 'starts') return !state.all && (c < 0 || isGroupConcept(c));
    if (v === 'trace') return !state.all && c >= 0 && state.pin != null;
    return true;
  };
  function overlayOf() {
    if (!state.runs.length || busy || !canShow(state.show)) return null;
    const c = ci(), keys = [state.all, state.run, state.turn, state.seed, state.together, state.lens, state.pin];
    if (state.show === 'mix') {
      const m = mixAt(c, state.turn);
      return { id: 'mix', under: [new deck.ScatterplotLayer({
        id: 'mix', data: hexes.filter(d => m[d.i] >= .15), getPosition: d => d.at, radiusUnits: 'meters',
        getRadius: d => 9000 * m[d.i], getFillColor: [14, 18, 24], stroked: false, updateTriggers: { getRadius: keys }
      })] };
    }
    if (state.show === 'fog') return { id: 'fog', under: [new deck.H3HexagonLayer({
      id: 'fog', data: fogAt(state.turn), getHexagon: d => d.h3, extruded: false, highPrecision: true, filled: true, stroked: false,
      getFillColor: [235, 240, 245, 120], updateTriggers: { getFillColor: keys }
    })] };
    if (state.show === 'events') return { id: 'events', over: [new deck.IconLayer({
      id: 'events', data: happened(state.turn), getPosition: d => d.position, getIcon: d => ICONS[d.type], getSize: 28, sizeUnits: 'pixels', pickable: true
    })] };
    if (state.show === 'trace') {
      const r = run(), paths = GROUPS.map((_, g) => ({ g, path: trace(r.concepts[c], state.pin, g).filter(p => p.turn <= state.turn).map(p => grid.center(ids[p.cell])) })).filter(d => d.path.length);
      return { id: 'trace', over: [
        new deck.PathLayer({ id: 'trace-back', data: paths, getPath: d => d.path, getColor: [10, 12, 16], getWidth: 7, widthUnits: 'pixels', jointRounded: true, capRounded: true }),
        new deck.PathLayer({ id: 'trace', data: paths, getPath: d => d.path, getColor: d => rgb(hex(c, d.g)), getWidth: 3.5, widthUnits: 'pixels', jointRounded: true, capRounded: true }),
        new deck.ScatterplotLayer({ id: 'trace-src', data: paths, getPosition: d => d.path[0], getRadius: 7, radiusUnits: 'pixels', getFillColor: d => rgb(hex(c, d.g)), stroked: true, getLineColor: [255, 255, 255], lineWidthUnits: 'pixels', getLineWidth: 2 })
      ] };
    }
    if (state.show === 'starts') {
      const turn = state.turn, list = run().starts.map((s, g) => s && s.turn <= turn && { ...s, g, position: grid.center(ids[s.cell]) }).filter(Boolean);
      const label = d => c < 0 ? `${GROUPS[d.g].who}从这里出场` : `${nameOf(c, d.g)}从这里开始${d.over[c] >= 0 ? `（改写${nameOf(c, d.over[c])}）` : ''}`;
      return { id: 'starts', over: [
        new deck.ScatterplotLayer({ id: 'starts', data: list, getPosition: d => d.position, getRadius: 9, radiusUnits: 'pixels', getFillColor: d => rgb(GROUPS[d.g].color),
          stroked: true, getLineColor: [255, 255, 255], lineWidthUnits: 'pixels', getLineWidth: 3 }),
        text('start-label', list.map(d => ({ position: d.position, text: label(d) })), 13, { getPixelOffset: [0, -20], getColor: [255, 255, 255] })
      ] };
    }
    return null;
  }

  function render() {
    const key = [busy, state.all, state.run, state.turn, state.runs.length, state.seed, state.together, state.lens].join();
    overlay.setProps({
      getCursor: ({ isHovering }) => isHovering ? 'pointer' : 'grab',
      onHover: hover, onClick: ({ object }) => { if (object?.year) return; state.pin = object ? object.i : null; if (!canShow(state.show)) state.show = 'mix'; card(); render(); drawLegend(); },
      layers: stack({
        base: new deck.H3HexagonLayer({
          id: 'hex', data: hexes, getHexagon: d => d.h3, extruded: false, highPrecision: false, coverage: 1.04, filled: true, stroked: false,   // 不描边、低精度：播放时每帧只重算填色（描边会让每帧多花约 100 毫秒）；放大 4% 盖住格子间的细缝
          getFillColor: colorOf, pickable: true,
          updateTriggers: { getFillColor: key }
        }),
        overlay: overlayOf(),
        chrome: [
          state.hover != null && lines('hovered', grid.outline(ids[state.hover], [ids[state.hover]]), [255, 255, 255], 2),
          state.pin != null && lines('pin-back', grid.outline(ids[state.pin], [ids[state.pin]]), [0, 0, 0], 7),
          state.pin != null && lines('pin', grid.outline(ids[state.pin], [ids[state.pin]]), [255, 214, 110], 3.5)
        ],
        labels: [
          text('places', PLACES, 13, { getColor: [255, 255, 255, 200], outlineWidth: 4 }),
          text('seas', SEAS, 14, { getColor: [120, 170, 220], fontWeight: 400, outlineWidth: 0 })
        ]
      })
    });
  }

  // 力量写成「■祭司 .41　■统治者 .30」，大的在前
  const powers = (v, i) => GROUPS.map((_, g) => [g, v[i * G + g]]).sort((x, y) => y[1] - x[1]).filter(([, x]) => x >= .005)
    .map(([g, x]) => tag(g, `${GROUPS[g].who} ${x.toFixed(2)}`)).join('　');

  // ---------- 悬停 ----------
  function hover({ object, x, y }) {
    const tip = $('tip');
    if (object?.year) {   // 事件符号
      if (state.hover != null) { state.hover = null; render(); }
      tip.innerHTML = `<b>${esc(object.name)}</b><br>${object.year} 年 · ${esc(object.place[2])} · ${EVENT_TYPES[object.type].name}<br>${effectText(object)}<br><span class="note">证据${STRENGTH[object.evidence]}；效果大小是推测</span>`;
      tip.style.display = 'block';
      return placeTip(tip, x, y);
    }
    const i = object ? object.i : null;
    if (i !== state.hover) { state.hover = i; render(); }
    if (i == null || !state.runs.length || busy || phone.matches) return tip.style.display = 'none';
    const c = ci(), head = `<b>${turnText(state.turn)}${state.all ? ` · ${RUNS} 次平均` : ''}</b><br>`;
    if (c < 0) { const v = powerAt(state.turn); tip.innerHTML = head + (v[i * G] < 0 ? '还没有群体到这里' : `力量：${powers(v, i)}`); }
    else { const a = propsAt(c, state.turn), m = mixAt(c, state.turn)[i]; tip.innerHTML = head + (m < 0 ? `还没有人给这里的${CONCEPTS[c].name}定义` : `${parts(c, a, i)}<br>混合程度 ${pct(m)}`); }
    tip.innerHTML += '<br><span class="note">点一下看这格怎么变</span>';
    tip.style.display = 'block';
    placeTip(tip, x, y);
  }

  // 事件的效果写成「祭司 ↑、良心的自我折磨 ↑」
  const effectText = e => e.effects.map(f => f.group ? `${GROUPS[groupIndex(f.group)].who}的改写力 ${f.a > 0 ? '↑' : '↓'}` : `「${CONCEPTS[conceptIndex(f.concept)].name}」里${CONCEPTS[conceptIndex(f.concept)].meanings[f.meaning].name} ↑`).join('、') + `（${Math.round(e.effects[0].R)} 公里内最明显${e.effects[0].v ? `；每年往外传 ${e.effects[0].v} 公里，拿废除酷刑的年份调出来的` : ''}）`;
  // 跨概念规则的说明（概念 c 是来源或目标时）
  const crossNote = c => CROSSES.filter(r => r.tc === c || r.fc === c).map(r =>
    `<p class="cross"><b>跨概念</b>：「${CONCEPTS[r.fc].name}」里${tag(r.fg, CONCEPTS[r.fc].meanings[r.fg].name, r.fc)}越浓，「${CONCEPTS[r.tc].name}」里${tag(r.tg, CONCEPTS[r.tc].meanings[r.tg].name, r.tc)}越容易被推动（推力 × (1 + ${r.k} × 浓度)）。${esc(r.why.split('。')[0])}。</p>`).join('');

  // ---------- 图例：透镜、结果（两种设定并排）、意义或群体、30 次、叠加 ----------
  const enterText = g => state.together ? '一开始' : GROUPS[g].enter ? `第 ${GROUPS[g].enter} 回合（${turnText(GROUPS[g].enter)}）` : `一开始（${turnText(0)}）`;
  const forceText = g => GROUPS[g].layer ? `改写力看「${LAYERS[GROUPS[g].layer].name}」` : `改写力一律 ${GROUPS[g].force}（没有结构数据）`;
  const SHOW_KEY = {
    mix: '深色颗粒：这格混得越匀，颗粒越大；只有一种意义的格子是纯色',
    events: '到这一年为止发生过的事件；悬停看名称和效果。效果随距离递减；时间轴底下的短白线是事件的年份',
    fog: '白雾：这格的结果靠的是证据弱的结构数据（或没有结构数据的共同体），看的时候打折扣',
    trace: '这一格的各种意义从哪里传来：圆点是它出现的地方，线是一格一格传过来的路',
    starts: '每个群体出场的地方（按结构层加权随机）；各概念共用同一个起点',
    '': ''
  };
  function drawLegend() {
    const box = $('legend'), done = ready(), c = ci(), bg = c >= 0 && !isGroupConcept(c);
    const col = (v, f) => { const s = state.sums[v]; return `<td class="${state.together === v ? 'on' : ''}">${s ? f(s) : '<span class="note">推演中…</span>'}</td>`; };
    const head = `<tr><th></th>${ORDERS.map(([v, t]) => `<th class="${state.together === v ? 'on' : ''}">${t}</th>`).join('')}</tr>`;
    const result = c >= 0 ? `
      <h2 class="sub">跑 ${RUNS} 次，最后一回合（${turnText(TURNS)}）</h2>
      <table class="sum">${head}
        <tr class="big"><td>平均叠了</td>${ORDERS.map(([v]) => col(v, s => `<b data-kinds>${s.concepts[c].kinds.toFixed(2)}</b> 种`)).join('')}</tr>
        <tr><td>混合程度</td>${ORDERS.map(([v]) => col(v, s => `<b data-mix>${pct(s.concepts[c].mix)}</b>`)).join('')}</tr>
        <tr><td>两种以上</td>${ORDERS.map(([v]) => col(v, s => `<b data-multi>${pct(s.concepts[c].multi)}</b> 的格子`)).join('')}</tr>
        <tr><td>每次都一样</td>${ORDERS.map(([v]) => col(v, s => `<b data-settled>${pct(s.concepts[c].settled)}</b> 的格子`)).join('')}</tr>
        <tr class="minor"><td>最高最多</td>${ORDERS.map(([v]) => col(v, s => `<span data-won="${s.concepts[c].wins.join()}">${s.concepts[c].wins.map((n, g) => tag(g, n, c)).join(' ')}</span>`)).join('')}</tr>
      </table>
      <p class="key">每格存四种意义各占几成。叠了几种：占一成以上的有几种（1–4）。混合程度：0 = 只有一种，100% = 四种平分。每次都一样：${RUNS} 次里至少八成次比例最高的意义相同的格子，这部分是结构决定的，其余是偶然。「最高最多」是几次推演里哪种意义在最多格子里比例最高，只作参考。</p>` : `
      <h2 class="sub">跑 ${RUNS} 次，最后一回合：在几成的格子里最强</h2>
      <table class="sum">${head}
        ${GROUPS.map((g, k) => `<tr><td>${tag(k, g.who)}</td>${ORDERS.map(([v]) => col(v, s => `<b data-power>${pct(s.power[k])}</b>`)).join('')}</tr>`).join('')}
      </table>
      <p class="key">力量 = 这格这一年的改写力（结构层 × 事件）× 这个群体的意义在惩罚、罪责里的平均比例：它在这格说话有多大声。</p>`;
    const items = bg
      ? CONCEPTS[c].meanings.map((m, k) => `<div class="grp">${sw(k, c)}<b>${m.name}</b><span>${k ? '由事件推动' : `一开始就在 · 推力看「${LAYERS[CONCEPTS[c].base].name}」`}</span>
        <small>${esc(m.says)}（${m.ref}）</small></div>`).join('')
      : c >= 0
      ? CONCEPTS[c].meanings.map((m, k) => `<div class="grp">${sw(k)}<b>${m.name}</b><span>${GROUPS[k].who} · ${enterText(k)}出场 · ${forceText(k)}</span>
        <small>${esc(m.says)}（${m.ref}）</small></div>`).join('')
      : GROUPS.map((g, k) => `<div class="grp">${sw(k)}<b>${g.who}</b><span>${enterText(k)}出场 · ${forceText(k)}</span>
        <small>${GROUP_CONCEPTS.map(x => `${CONCEPTS[x].name}：${CONCEPTS[x].meanings[k].name}`).join('；')}（${esc(g.ref)}）</small></div>`).join('');
    const finalOf = r => {   // 一次推演最后的总比例：概念 = 各意义比例加总；力量 = 各群体最强的格子数
      if (c >= 0) return [...r.concepts[c].counts.at(-1)];
      const v = powerOf(r, TURNS), n = new Array(G).fill(0);
      for (let i = 0; i < sp.N; i++) { const g = strongest(v, i); if (g >= 0) n[g]++; }
      return n;
    };
    box.innerHTML = `<h2>看哪一个</h2>
      <div class="seg lens" role="group" aria-label="透镜">${LENSES.map(([v, t]) => `<button data-lens="${v}" aria-pressed="${state.lens === v}">${t}</button>`).join('')}</div>
      <p class="lead">${c >= 0 ? `${esc(CONCEPTS[c].lead)}（${CONCEPTS[c].ref}）` : '每格最强的群体：惩罚、罪责共用'}</p>
      ${bg ? `<p class="key">这个概念换了一种规则：没有群体推动，每格的比例往「背景」靠近。背景由结构层（教会密度）和事件（宗教改革、启蒙……）决定，所以出场顺序对它没有影响。</p>` : ''}
      ${result}
      ${items}
      ${c >= 0 ? crossNote(c) : ''}
      <p class="key">地图上看：</p>
      <div class="seg" role="group" aria-label="出场顺序">${ORDERS.map(([v, t]) =>
        `<button data-together="${v}" aria-pressed="${state.together === v}">${t}${v ? '（对照）' : '出场'}</button>`).join('')}</div>
      <div class="runs">${done ? state.runs.map((r, k) => { const n = finalOf(r), sum = n.reduce((a, b) => a + b, 0) || 1;
        return `<button data-run="${k}" aria-pressed="${!state.all && state.run === k}" aria-label="第 ${k + 1} 次">${n.map((x, g) => `<i style="height:${x / sum * 100}%;background:${hex(c, g)}"></i>`).join('')}</button>`; }).join('') : `<span class="note">推演中 ${state.runs.length} / ${RUNS}…</span>`}</div>
      <div class="runs-foot"><span>${state.together ? '同时出场' : '按谱系先后'}：每一条是一次推演最后${c >= 0 ? '各意义的总比例' : '各群体最强的格子数'}，点开看经过</span></div>
      <div class="seg"><button data-all="1" aria-pressed="${state.all}" ${done ? '' : 'disabled'}>${RUNS} 次合起来看</button><button data-reseed>换一批随机种子再跑</button></div>
      <p class="key">${state.all ? `颜色：${RUNS} 次平均后${c >= 0 ? '比例最高的意义' : '最强的群体'}；越深 = 越多次都是它，越淡 = 每次不一样` : c >= 0 ? '颜色：这一年这格比例最高的意义；灰 = 还没有意义' : '颜色：这一年这格最强的群体；灰 = 还没有群体到这里'}</p>
      <h2>地图上叠什么</h2>
      <div class="seg shows">${SHOWS.map(([v, t]) => `<button data-show="${v}" aria-pressed="${state.show === v}" ${canShow(v) ? '' : 'disabled'}>${t}</button>`).join('')}</div>
      <p class="key">${canShow(state.show) ? SHOW_KEY[state.show] : state.show === 'trace' ? '回溯：先点一格（合起来看时不画）' : state.show === 'starts' ? '起点每次不同，合起来看时不画；世俗没有起点' : '混合程度只在概念透镜里有'}</p>
      <p class="note">有史料的部分：结构层（罗马法、教会密度、王权，按地区、时代分高 / 中 / 低三档，逐格注明证据强弱，见 structure.js）和事件的年份、地点（events.js）。推测的部分：所有力量和速率的数值、事件效果的大小、群体出场的回合（逐条理由见 params.js）。唯一拿观测调过的是贝卡里亚往外传的速度（每年 ${BECCARIA_V} 公里，取自「废除酷刑」）。地区边界粗略。</p>`;
    box.querySelectorAll('[data-lens]').forEach(b => b.onclick = () => { state.lens = b.dataset.lens; if (!canShow(state.show)) state.show = ci() >= 0 ? 'mix' : 'events'; update(); });
    box.querySelectorAll('[data-together]').forEach(b => b.onclick = () => { if (!ready()) return; state.together = b.dataset.together === 'true'; restart(); });
    box.querySelectorAll('[data-run]').forEach(b => b.onclick = () => pickRun(+b.dataset.run));
    box.querySelector('[data-all]').onclick = () => { if (!ready()) return; state.all = !state.all; if (!canShow(state.show)) state.show = ci() >= 0 ? 'mix' : 'events'; update(); };
    box.querySelector('[data-reseed]').onclick = () => { if (!ready()) return; state.seed += RUNS; state.sets = {}; state.sums = {}; for (const k in pending) delete pending[k]; restart(); };
    box.querySelectorAll('[data-show]').forEach(b => b.onclick = () => { state.show = b.dataset.show; update(); });
    dock.draw();
  }
  function pickRun(k) { Object.assign(state, { run: k, all: false, turn: 0 }); loadFine(k); update(); play(); }
  // 把第 k 次推演按每回合存一帧重跑一遍（同一个种子，结果一样，只是帧更密）；只留正在看的这一次，省记忆体
  function loadFine(k) {
    const r = state.runs[k];
    if (!r || r.fine) return;
    const got = x => {
      if (state.runs[k] !== r) return;
      for (const o of state.runs) if (o && o !== r && o.fine) o.fine = null;
      r.fine = x.concepts.map(c => c.frames);
      for (const key of [...cache.keys()]) if (/^(p|m|pw)\d/.test(key)) cache.delete(key);   // 这一次的帧换了，丢掉旧的
      if (!state.playing) drawEra();
    };
    const opt = { together: state.together, seed: r.seed, every: 1 };
    if (fineWorker) { const job = ++jobs; waiting.set(job, x => { waiting.delete(job); got(x); }); fineWorker.postMessage({ job, k, opt }); }
    else setTimeout(() => got(simulate({ space: sp, world, ...opt })));
  }
  function restart() { state.pin = null; state.all = false; card(); runAll(); render(); drawLegend(); }
  function update() { drawLegend(); drawEra(); card(); render(); }

  // ---------- 堆叠面积图：values[t] 是 G 个数（加上「空白」），横轴 t；每一列按 total 缩放 ----------
  function areas(values, h, total = null, c = ci()) {
    const T = values.length - 1;
    let base = new Array(T + 1).fill(0);
    return GROUPS.map((g, k) => {
      const lo = base, hi = base.map((v, t) => { const s = total ?? values[t].reduce((a, b) => a + b, 0); return v + (s ? values[t][k] / s : 0); });
      base = hi;
      const pts = [...hi.map((v, t) => `${t},${(1 - v) * h}`), ...lo.map((v, t) => `${t},${(1 - v) * h}`).reverse()].join(' ');
      return `<polygon points="${pts}" fill="${hex(c, k)}"/>`;
    }).join('');
  }

  // ---------- 时间轴：回合、播放、各意义的总比例（或各群体最强的格子数）随时间 ----------
  function drawEra(msg) {
    const box = $('era');
    if (msg) { box.innerHTML = `<div class="row"><b>${msg}</b></div>`; return; }
    const c = ci(), runs = state.all ? state.runs : [run()];
    let values, X;
    if (c >= 0) {   // 每回合
      values = Array.from({ length: TURNS + 1 }, (_, t) => GROUPS.map((_, g) => runs.reduce((s, r) => s + r.concepts[c].counts[t][g], 0) / runs.length));
      X = TURNS;
    } else {        // 每一帧
      values = Array.from({ length: FRAMES }, (_, f) => { const n = new Array(G).fill(0); for (const r of runs) { const v = powerOf(r, f * EVERY); for (let i = 0; i < sp.N; i++) { const g = strongest(v, i); if (g >= 0) n[g] += 1 / runs.length; } } return n; });
      X = FRAMES - 1;
    }
    const turn = state.turn, at = c >= 0 ? turn : turn / EVERY, sx = X / TURNS, fine = !state.all && run().fine;
    box.innerHTML = `<div class="row"><button class="play" aria-label="${state.playing ? '暂停' : '播放'}">${state.playing ? '⏸' : '▶'}</button>
        <b>${turnText(turn)}</b><span class="when">第 ${turn} 回合 · ${state.all ? `${RUNS} 次合起来` : `第 ${state.run + 1} 次推演 · 种子 ${run().seed}`}</span></div>
      <div class="track"><svg viewBox="0 0 ${X} 40" preserveAspectRatio="none" aria-hidden="true">${areas(values, 40, sp.N)}${state.together ? '' : GROUPS.slice(1).map(g => `<line x1="${g.enter * sx}" x2="${g.enter * sx}" y1="0" y2="40" stroke="${g.color}" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>`).join('')}
        ${evs.map(e => `<line x1="${e.turn * sx}" x2="${e.turn * sx}" y1="32" y2="40" stroke="#fff" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join('')}
        <line x1="${at}" x2="${at}" y1="0" y2="40" stroke="#fff" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>
        <div class="enters">${state.together || (c >= 0 && !isGroupConcept(c)) ? '' : GROUPS.slice(1).map(g => `<i style="left:${g.enter / TURNS * 100}%;color:${g.color}">${g.who}</i>`).join('')}</div>
        <div class="years">${[0, 50, 100, 150].map(t => `<i style="left:${t / TURNS * 100}%">${yearText(yearOf(t))}</i>`).join('')}</div>
        <input type="range" min="0" max="${TURNS}" step="${fine ? 1 : EVERY}" value="${turn}" aria-label="回合"></div>`;
    box.querySelector('.play').onclick = () => state.playing ? stop() : play();
    box.querySelector('input').oninput = ev => { stop(); state.turn = +ev.target.value; drawEra(); card(); render(); };
  }
  // 播放：正在看的那一次已按每回合重跑好，就一回合一回合走（40 毫秒一步）；还没好或合起来看时，每步 EVERY 回合（160 毫秒）
  function play() {
    stop();
    if (state.turn >= TURNS) state.turn = 0;
    state.playing = true;
    const step = () => {
      drawEra(); card(); render();
      if (state.turn >= TURNS) return stop();
      const fine = !state.all && run().fine;
      state.turn = fine ? state.turn + 1 : Math.min(TURNS, snap(state.turn) + EVERY);
      timer = setTimeout(step, fine ? 40 : 160);
    };
    step();
  }
  function stop() { clearTimeout(timer); if (state.playing) { state.playing = false; if (state.runs.length && !busy) drawEra(); } }

  // ---------- 点格子：这格为什么是这个意思（结构、事件、回溯），怎么随时间变化，30 次各自的经过 ----------
  const nearOf = i => { const [lng, lat] = grid.center(ids[i]); return PLACES.reduce((a, b) => (b.position[0] - lng) ** 2 + (b.position[1] - lat) ** 2 < (a.position[0] - lng) ** 2 + (a.position[1] - lat) ** 2 ? b : a).text; };
  const evidenceText = e => `<span class="ev ev${e}">证据${STRENGTH[e]}</span>`;
  // 第 i 格、这一帧，事件给群体 g（或概念 c 的意义 g）的加成，列出 ×1.1 以上或 ×0.9 以下的
  const km = (i, e) => { const [lng, lat] = grid.center(ids[i]); return 111.2 * Math.hypot(e.place[0] - lat, (e.place[1] - lng) * Math.cos((lat + e.place[0]) / 2 * Math.PI / 180)); };
  const pushes = (i, f, pick) => happened(f).flatMap(e => e.effects.filter(pick).map(x => ({ e, m: x.v && km(i, e) > x.v * (yearOf(f) - e.year) ? 1 : Math.max(.05, 1 + x.a * Math.exp(-km(i, e) / x.R)) }))).filter(({ m }) => Math.abs(m - 1) >= .1)
    .map(({ e, m }) => `${esc(e.name)}（${e.year}）× ${m.toFixed(2)}`);
  // 群体 g 在第 i 格这一年的改写力从哪里来
  function forceWhy(g, i, f) {
    const L = GROUPS[g].layer, era = eraOf(yearOf(f)), v = fieldOf(f).force[i * G + g];
    const base = L ? (x => `「${LAYERS[L].name}」在${REGIONS[world.region[i]].name}${ERAS[era].name}是「${MARK[x.mark]}」（${x.value}，${evidenceText(x.evidence)}）`)(levelOf(L, world.region[i], era)) : `没有结构数据，一律 ${GROUPS[g].force}（推测）`;
    const ev = pushes(i, f, x => x.group === GROUPS[g].id);
    return `${tag(g, GROUPS[g].who)}的改写力 <b>${v.toFixed(2)}</b>：${base}${ev.length ? '；' + ev.join('、') : ''}`;
  }
  // 概念 c 的意义 g 怎么到这格（这一次推演）
  function arrival(c, i, g, f) {
    const path = trace(run().concepts[c], i, g).filter(p => p.turn <= f);
    if (!path.length) return '';
    const src = path[0], end = path.at(-1);
    if (path.length === 1) return `${turnText(src.turn)}在这格出现${src.turn === 0 && !isGroupConcept(c) ? '（一开始就在）' : ''}`;
    return `${turnText(src.turn)}从${nearOf(src.cell)}一带出现，经过 ${path.length - 1} 格，${turnText(end.turn)}传到这里`;
  }
  function card() {
    const box = $('pin'), i = state.pin;
    if (i == null || !state.runs.length || busy) { box.style.display = 'none'; return dock.draw(); }
    const c = ci(), W = 300, H = 6, AH = 70, f = state.turn, bg = c >= 0 && !isGroupConcept(c);
    const series = Array.from({ length: FRAMES }, (_, k) => c >= 0 ? GROUPS.map((_, g) => propsAt(c, k * EVERY)[i * G + g]) : GROUPS.map((_, g) => Math.max(0, powerAt(k * EVERY)[i * G + g])));
    const first = series.findIndex(v => v.some(x => x > 0));
    const rows = state.runs.map((r, k) => {
      let out = '', from = 0;
      const at = x => firstOf(r, x * EVERY)(i);
      for (let x = 1; x <= FRAMES; x++) {
        const g = at(from);
        if (x < FRAMES && at(x) === g) continue;
        out += `<rect x="${from / FRAMES * W}" y="${k * H}" width="${(x - from) / FRAMES * W + .3}" height="${H - 1}" fill="${g < 0 ? '#2c333d' : hex(c, g)}"/>`;
        from = x;
      }
      return out + `<rect class="hit" data-run="${k}" x="0" y="${k * H}" width="${W}" height="${H}" fill="transparent"/>`;
    }).join('');
    const avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
    const [lng, lat] = grid.center(ids[i]), era = eraOf(yearOf(f));
    const when = `${turnText(f)}${state.all ? `（${RUNS} 次平均）` : ''}`;
    let head, now, why = '', cross = '';
    if (c >= 0) {
      const last = state.runs.map(r => r.concepts[c].frames.at(-1)), ks = last.map(a => kinds(a, i)).filter(Boolean), ms = last.map(a => mixOf(a, i)).filter(m => m >= 0);
      head = ms.length ? `<p class="head">最后（${turnText(TURNS)}）平均叠了 <b>${avg(ks).toFixed(1)}</b> 种意义，混合程度 <b>${pct(avg(ms))}</b></p>` : '<p class="head">这一格从来没有意义（孤岛）</p>';
      const a = propsAt(c, f), m = mixAt(c, f)[i], g = top(a, i);
      now = m < 0 ? `还没有人给这里的${CONCEPTS[c].name}定义` : parts(c, a, i);
      // 为什么：比例最高的意义由谁推、推力从哪里来、怎么传来
      if (g >= 0) {
        const lines = [];
        if (bg) {
          const L = CONCEPTS[c].base, x = levelOf(L, world.region[i], era);
          lines.push(g === 0 ? `${tag(0, CONCEPTS[c].meanings[0].name, c)}的推力看「${LAYERS[L].name}」：${REGIONS[world.region[i]].name}${ERAS[era].name}是「${MARK[x.mark]}」（${evidenceText(x.evidence)}）`
            : `${tag(g, CONCEPTS[c].meanings[g].name, c)}由事件推动：${pushes(i, f, y => y.concept === CONCEPTS[c].id && y.meaning === g).join('、') || '这格离事件远，只靠邻格扩散过来'}`);
        } else {
          lines.push(`${tag(g, CONCEPTS[c].meanings[g].name)}由${forceWhy(g, i, f)}`);
          const ev = pushes(i, f, y => y.concept === CONCEPTS[c].id && y.meaning === g);
          if (ev.length) lines.push(`事件直接推动${CONCEPTS[c].meanings[g].name}：${ev.join('、')}`);
        }
        if (!state.all) { const arr = arrival(c, i, g, f); if (arr) lines.push(`${CONCEPTS[c].meanings[g].name}${arr}（第 ${state.run + 1} 次推演）`); }
        why = `<h4>为什么是${tag(g, CONCEPTS[c].meanings[g].name, c)}</h4><ul class="why">${lines.map(x => `<li>${x}</li>`).join('')}</ul>${state.all ? '' : `<button class="link" data-trace>在地图上画出各意义传来的路</button>`}`;
      }
      cross = CROSSES.filter(r => r.tc === c || r.fc === c).map(r => {
        const v = propsAt(r.fc, f)[i * G + r.fg], src = `「${CONCEPTS[r.fc].name}」里${tag(r.fg, CONCEPTS[r.fc].meanings[r.fg].name, r.fc)}占 <b>${pct(v)}</b>`;
        const eff = `${GROUPS[r.tg].who}推动「${CONCEPTS[r.tc].name}」里${tag(r.tg, CONCEPTS[r.tc].meanings[r.tg].name, r.tc)}的推力 × <b>${(1 + r.k * v).toFixed(2)}</b>`;
        return `<p class="cross"><b>跨概念</b> · ${when}：这格${src} → ${eff}</p>`;
      }).join('');
    } else {
      const fin = state.runs.map(r => firstOf(r, TURNS)(i)).filter(g => g >= 0), n = GROUPS.map((_, g) => fin.filter(x => x === g).length);
      head = fin.length ? `<p class="head">最后最强：${GROUPS.map((_, g) => [g, n[g]]).filter(([, x]) => x).sort((a, b) => b[1] - a[1]).map(([g, x]) => tag(g, `${GROUPS[g].who} ${x} 次`)).join('　')}</p>` : '<p class="head">这一格从来没有群体到过（孤岛）</p>';
      const v = powerAt(f);
      now = v[i * G] < 0 ? '还没有群体到这里' : `力量：${powers(v, i)}`;
      why = `<h4>各群体的改写力（${ERAS[era].name}）</h4><ul class="why">${GROUPS.map((_, g) => `<li>${forceWhy(g, i, f)}</li>`).join('')}</ul>`;
      cross = `<p class="note">各概念里：${CONCEPTS.map((x, k) => { const a = propsAt(k, f), g = top(a, i); return `${x.name} ${g < 0 ? '—' : tag(g, `${x.meanings[g].name} ${pct(a[i * G + g])}`, k)}`; }).join('　')}</p>`;
    }
    box.innerHTML = `<button class="x" aria-label="关闭">✕</button>
      <h3>${nearOf(i)}一带的一格</h3><p class="note">北纬 ${lat.toFixed(1)}°、东经 ${lng.toFixed(1)}° · 结构层算${REGIONS[world.region[i]].name} · ${c >= 0 ? `「${CONCEPTS[c].name}」` : '力量'}</p>
      ${head}
      <h4>${when}</h4>
      <p>${now}</p>
      ${why}
      ${cross}
      <h4>${c >= 0 ? '比例' : '力量'}怎么变（${state.all ? `${RUNS} 次平均` : `第 ${state.run + 1} 次推演`}）</h4>
      <svg class="flow" viewBox="0 0 ${FRAMES - 1} ${AH}" preserveAspectRatio="none" width="${W}" height="${AH}" aria-label="这一格各${c >= 0 ? '意义的比例' : '群体的力量'}随时间变化">
        ${first < 0 ? '' : areas(series, AH)}
        <line x1="${f / EVERY}" x2="${f / EVERY}" y1="0" y2="${AH}" stroke="#fff" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>
      <div class="axis"><span>${yearText(yearOf(0))}</span><span>${first > 0 ? `${turnText(first * EVERY)}才有；` : ''}${c >= 0 ? '旧意义变少但不归零' : '各群体占总力量的几成'}</span><span>${yearOf(TURNS)}</span></div>
      <h4>${state.runs.length} 次各自的经过：每一帧${c >= 0 ? '比例最高的意义' : '最强的群体'}</h4>
      <svg class="strata" viewBox="0 0 ${W} ${state.runs.length * H}" width="${W}" height="${state.runs.length * H}">${rows}
        ${state.all ? '' : `<rect x="-1" y="${state.run * H - 1}" width="${W + 2}" height="${H + 1}" fill="none" stroke="#fff" stroke-width="1.5"/>`}
        <line x1="${(f / EVERY + .5) / FRAMES * W}" x2="${(f / EVERY + .5) / FRAMES * W}" y1="0" y2="${state.runs.length * H}" stroke="#fff" stroke-width="1" opacity=".7"/></svg>
      <div class="axis"><span>${yearText(yearOf(0))}</span><span>${ready() ? '' : `已跑 ${state.runs.length} 次；`}每一行是一次推演，点一行换过去</span><span>${yearOf(TURNS)}</span></div>`;
    if (box.style.display !== 'block' && phone.matches) Object.assign(dock, { tab: 'pin', open: true });   // 窄屏：点了格子就翻到这一页
    box.style.display = 'block';
    box.querySelector('.x').onclick = () => { state.pin = null; if (!canShow(state.show)) state.show = 'mix'; card(); render(); drawLegend(); };
    box.querySelector('[data-trace]')?.addEventListener('click', () => { state.show = 'trace'; update(); });
    box.querySelectorAll('.hit').forEach(r => r.onclick = () => pickRun(+r.dataset.run));
    dock.draw();
  }
  const pinned = () => $('pin').style.display === 'block';
  const dock = createDock(phone, {
    tabs: () => [['legend', LENSES.find(([v]) => v === state.lens)[1]], ...pinned() ? [['pin', '这一格']] : []],
    settle: d => { if (d.tab === 'pin' && !pinned()) d.tab = 'legend'; }
  });

  $('events').style.display = 'none';
  drawLegend(); render();
  runAll();
  window.__sim = { map, state, grid, roomy };
}
