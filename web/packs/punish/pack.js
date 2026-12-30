// 推演内容包：尼采《论道德的谱系》第二篇的几个概念（惩罚、罪责）在欧洲与地中海上扩散、改写、混合，跑 30 次。
// 每个概念是一个透镜，另有一个「力量」透镜看每格最强的群体；一次只看一个。规则见 rule.js，数值见 params.js。
import { makeGrid } from '../../engine/grid.js';
import { space } from '../../engine/sim.js';
import { stack } from '../../engine/stack.js';
import { $, esc, createDock } from '../../engine/view.js';
import { GROUPS, CONCEPTS, CROSSES, TURNS, EVERY, RUNS, Q, links, simulate, top, mixOf, kinds, power, summary, powerSummary } from './rule.js';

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
const sw = g => `<i class="sw" style="background:${GROUPS[g].color}"></i>`;
const tag = (g, rest) => `<span class="nw">${sw(g)}${rest}</span>`;   // 色块和文字不拆行
const LENSES = [...CONCEPTS.map(c => [c.id, c.name]), ['power', '力量']];
const nameOf = (c, g) => c < 0 ? GROUPS[g].who : CONCEPTS[c].meanings[g].name;
// 一格的比例写成「■偿还 40%　■逐出 30%」，大的在前
const parts = (c, a, i) => GROUPS.map((_, g) => [g, a[i * G + g]]).filter(([, v]) => v >= .005).sort((x, y) => y[1] - x[1])
  .map(([g, v]) => tag(g, `${nameOf(c, g)} ${pct(v)}`)).join('　');
// 地名只为认路；推演的起点是随机的，和这些地方的历史无关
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
  const hexes = ids.map((h3, i) => ({ h3, i }));
  const state = { lens: CONCEPTS[0].id, together: false, seed: 1, runs: [], sets: {}, sums: {}, run: 0, frame: FRAMES - 1, all: false, show: 'mix', pin: null, hover: null, playing: false };
  let busy = false, timer = 0;
  const ci = () => CONCEPTS.findIndex(c => c.id === state.lens);   // 概念透镜的序号；力量透镜 = -1
  $('title').querySelector('p').textContent = `欧洲与地中海 · ${ids.length.toLocaleString()} 格 · ${CONCEPTS.length} 个概念 · 跑 ${RUNS} 次`;
  $('credit').querySelector('div').innerHTML = '底图：<a href="https://www.naturalearthdata.com/">Natural Earth</a>（公有领域）· 格子：H3 res 4 · 文本：尼采《论道德的谱系》第二篇';

  // ---------- 推演：两种出场设定都跑。地图上看的那一组先跑（存下每一帧）；对照组在背后跑，只留最后一帧算总结 ----------
  const ORDERS = [[false, '按谱系先后'], [true, '同时出场']], pending = {};
  const sumOf = runs => ({ concepts: CONCEPTS.map((_, c) => summary(runs, c)), power: powerSummary(runs) });
  // 在背景线程（worker.js）里跑；不支援时就在这里跑。each(r, k) 每跑完一次叫一次
  let worker = null, jobs = 0;
  const waiting = new Map();
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.postMessage({ space: { N: sp.N, off: sp.off, to: sp.to, w: sp.w } });
    worker.onmessage = ({ data: { job, k, r } }) => waiting.get(job)?.(r, k);
    worker.onerror = () => { worker = null; };
  } catch { worker = null; }
  function runSet(together, frames, each) {
    const out = [], seed = state.seed;
    return new Promise(done => {
      const got = (r, k) => { out[k] = r; each?.(r, k); if (out.filter(Boolean).length === RUNS) { waiting.delete(job); done(out); } };
      const job = ++jobs;
      if (worker) { waiting.set(job, got); for (let k = 0; k < RUNS; k++) worker.postMessage({ job, k, together, seed: seed + k, frames }); return; }
      let k = 0;
      const step = () => { got(simulate({ space: sp, together, seed: seed + k, frames }), k); if (++k < RUNS) setTimeout(step); };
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
        if (k !== state.runs.length) return;   // 照次序收（背景线程本来就照次序回）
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
  const raw = (r, c, f) => r.concepts[c].frames[f];
  // 概念 c 这一帧的比例（0–1）：这一次，或 30 次平均（只平均这格已有意义的那几次，再除回加起来为 1）
  const propsAt = (c, f) => state.all
    ? memo(`mean${c}-${f}`, () => {
        const out = new Float32Array(sp.N * G);
        for (const r of state.runs) { const a = raw(r, c, f); for (let k = 0; k < out.length; k++) out[k] += a[k]; }
        for (let i = 0; i < sp.N; i++) { let s = 0; for (let g = 0; g < G; g++) s += out[i * G + g]; if (s) for (let g = 0; g < G; g++) out[i * G + g] /= s; }
        return out;
      })
    : memo(`p${c}-${state.run}-${f}`, () => Float32Array.from(raw(run(), c, f), v => v / Q));
  // 混合程度：这一次；合起来看时是各次混合程度的平均（不是平均比例的混合程度，后者会把「每次不一样」也算成混合）
  const mixAt = (c, f) => state.all
    ? memo(`mix${c}-${f}`, () => { const out = new Float32Array(sp.N).fill(-1); for (let i = 0; i < sp.N; i++) { let s = 0, n = 0; for (const r of state.runs) { const m = mixOf(raw(r, c, f), i); if (m >= 0) { s += m; n++; } } if (n) out[i] = s / n; } return out; })
    : memo(`m${c}-${state.run}-${f}`, () => { const a = raw(run(), c, f), out = new Float32Array(sp.N); for (let i = 0; i < sp.N; i++) out[i] = mixOf(a, i); return out; });
  // 力量：每格各群体的值（G 个一组）；一次推演，或 30 次平均
  const powerOf = (r, f) => memo(`pw${state.runs.indexOf(r)}-${f}`, () => {
    const fs = r.concepts.map(c => c.frames[f]), out = new Float32Array(sp.N * G).fill(-1);
    for (let i = 0; i < sp.N; i++) { const [g, v] = power(fs, i, r.force); if (g >= 0) for (let k = 0; k < G; k++) out[i * G + k] = v[k]; }
    return out;
  });
  const powerAt = f => state.all
    ? memo('pwmean' + f, () => {
        const out = new Float32Array(sp.N * G), n = new Uint8Array(sp.N);
        for (const r of state.runs) { const v = powerOf(r, f); for (let i = 0; i < sp.N; i++) if (v[i * G] >= 0) { n[i]++; for (let g = 0; g < G; g++) out[i * G + g] += v[i * G + g]; } }
        for (let i = 0; i < sp.N; i++) for (let g = 0; g < G; g++) out[i * G + g] = n[i] ? out[i * G + g] / n[i] : -1;
        return out;
      })
    : powerOf(run(), f);
  const strongest = (v, i) => { if (v[i * G] < 0) return -1; let b = 0; for (let g = 1; g < G; g++) if (v[i * G + g] > v[i * G + b]) b = g; return b; };
  // 这一帧，透镜下每格的第一名（比例最高的意义，或最强的群体）
  const firstOf = (r, f, c = ci()) => c < 0 ? (i => strongest(powerOf(r, f), i)) : (i => top(raw(r, c, f), i));
  const firstAt = (f, c = ci()) => c < 0 ? (i => strongest(powerAt(f), i)) : (i => top(propsAt(c, f), i));
  // 合起来看：30 次里有几成，这格的第一名和平均的第一名一样
  const agreeAt = f => memo(`agree${state.lens}-${f}`, () => {
    const out = new Float32Array(sp.N), mean = firstAt(f), each = state.runs.map(r => firstOf(r, f));
    for (let i = 0; i < sp.N; i++) { const g = mean(i); if (g >= 0) for (const e of each) out[i] += (e(i) === g) / RUNS; }
    return out;
  });

  // ---------- 底色：第一名的颜色（概念 = 比例最高的意义，力量 = 最强的群体）。合起来看时，越深 = 越多次都是它 ----------
  function colorOf(d) {
    if (!state.runs.length || busy) return EMPTY;
    const g = firstAt(state.frame)(d.i);
    if (g < 0) return EMPTY;
    return state.all ? mix(EMPTY, rgb(GROUPS[g].color), Math.min(1, 0.15 + (agreeAt(state.frame)[d.i] - 0.25) / 0.75 * 0.85)) : rgb(GROUPS[g].color);
  }

  // ---------- 叠加（至多一种）：混合（只在概念透镜）| 起点 ----------
  function overlayOf() {
    if (!state.runs.length || busy) return null;
    const c = ci();
    if (state.show === 'mix' && c >= 0) {
      const m = mixAt(c, state.frame);
      return { id: 'mix', under: [new deck.ScatterplotLayer({
        id: 'mix', data: hexes.filter(d => m[d.i] >= .15), getPosition: d => grid.center(d.h3), radiusUnits: 'meters',
        getRadius: d => 9000 * m[d.i], getFillColor: [14, 18, 24], stroked: false,
        updateTriggers: { getRadius: [state.all, state.run, state.frame, state.seed, state.together, state.lens] }
      })] };
    }
    if (state.show === 'starts' && !state.all) {
      const turn = state.frame * EVERY, list = run().starts.map((s, g) => s && s.turn <= turn && { ...s, g, position: grid.center(ids[s.cell]) }).filter(Boolean);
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
    const key = [busy, state.all, state.run, state.frame, state.runs.length, state.seed, state.together, state.lens].join();
    overlay.setProps({
      getCursor: ({ isHovering }) => isHovering ? 'pointer' : 'grab',
      onHover: hover, onClick: ({ object }) => { state.pin = object ? object.i : null; card(); render(); },
      layers: stack({
        base: new deck.H3HexagonLayer({
          id: 'hex', data: hexes, getHexagon: d => d.h3, extruded: false, highPrecision: true, filled: true, stroked: true,
          getFillColor: colorOf, getLineColor: colorOf, lineWidthUnits: 'pixels', getLineWidth: 0.6, pickable: true,
          updateTriggers: { getFillColor: key, getLineColor: key }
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
    const tip = $('tip'), i = object ? object.i : null;
    if (i !== state.hover) { state.hover = i; render(); }
    if (i == null || !state.runs.length || busy || phone.matches) return tip.style.display = 'none';
    const c = ci(), head = `<b>第 ${state.frame * EVERY} 回合${state.all ? ` · ${RUNS} 次平均` : ''}</b><br>`;
    if (c < 0) { const v = powerAt(state.frame); tip.innerHTML = head + (v[i * G] < 0 ? '还没有群体到这里' : `力量：${powers(v, i)}`); }
    else { const a = propsAt(c, state.frame), m = mixAt(c, state.frame)[i]; tip.innerHTML = head + (m < 0 ? `还没有人给这里的${CONCEPTS[c].name}定义` : `${parts(c, a, i)}<br>混合程度 ${pct(m)}`); }
    tip.innerHTML += '<br><span class="note">点一下看这格怎么变</span>';
    tip.style.display = 'block';
    placeTip(tip, x, y);
  }

  // 跨概念规则的说明（概念 c 是来源或目标时）
  const crossNote = c => CROSSES.filter(r => r.tc === c || r.fc === c).map(r =>
    `<p class="cross"><b>跨概念</b>：「${CONCEPTS[r.fc].name}」里${tag(r.fg, CONCEPTS[r.fc].meanings[r.fg].name)}越浓，「${CONCEPTS[r.tc].name}」里${tag(r.tg, CONCEPTS[r.tc].meanings[r.tg].name)}越容易被推动（推力 × (1 + ${r.k} × 浓度)）。${esc(r.why.split('。')[0])}。</p>`).join('');

  // ---------- 图例：透镜、结果（两种设定并排）、意义或群体、30 次、叠加 ----------
  function drawLegend() {
    const box = $('legend'), done = ready(), c = ci();
    const col = (v, f) => { const s = state.sums[v]; return `<td class="${state.together === v ? 'on' : ''}">${s ? f(s) : '<span class="note">推演中…</span>'}</td>`; };
    const head = `<tr><th></th>${ORDERS.map(([v, t]) => `<th class="${state.together === v ? 'on' : ''}">${t}</th>`).join('')}</tr>`;
    const result = c >= 0 ? `
      <h2 class="sub">跑 ${RUNS} 次，最后一回合</h2>
      <table class="sum">${head}
        <tr class="big"><td>平均叠了</td>${ORDERS.map(([v]) => col(v, s => `<b data-kinds>${s.concepts[c].kinds.toFixed(2)}</b> 种`)).join('')}</tr>
        <tr><td>混合程度</td>${ORDERS.map(([v]) => col(v, s => `<b data-mix>${pct(s.concepts[c].mix)}</b>`)).join('')}</tr>
        <tr><td>两种以上</td>${ORDERS.map(([v]) => col(v, s => `<b data-multi>${pct(s.concepts[c].multi)}</b> 的格子`)).join('')}</tr>
        <tr class="minor"><td>最高最多</td>${ORDERS.map(([v]) => col(v, s => `<span data-won="${s.concepts[c].wins.join()}">${s.concepts[c].wins.map((n, g) => tag(g, n)).join(' ')}</span>`)).join('')}</tr>
      </table>
      <p class="key">每格存四种意义各占几成。叠了几种：占一成以上的有几种（1–4）。混合程度：0 = 只有一种，100% = 四种平分。§13 说晚近的惩罚是许多意义的综合，所以主要看这几项；「最高最多」是几次推演里哪种意义在最多格子里比例最高，只作参考。</p>` : `
      <h2 class="sub">跑 ${RUNS} 次，最后一回合：在几成的格子里最强</h2>
      <table class="sum">${head}
        ${GROUPS.map((g, k) => `<tr><td>${tag(k, g.who)}</td>${ORDERS.map(([v]) => col(v, s => `<b data-power>${pct(s.power[k])}</b>`)).join('')}</tr>`).join('')}
      </table>
      <p class="key">力量 = 改写力 × 这个群体的意义在各概念里的平均比例：它在这格说话有多大声。所有概念共用同一批群体和同一份改写力，改一个群体的力量，两个概念一起变。</p>`;
    const items = c >= 0
      ? CONCEPTS[c].meanings.map((m, k) => `<div class="grp">${sw(k)}<b>${m.name}</b><span>${GROUPS[k].who} · ${state.together ? '一开始' : GROUPS[k].enter ? `第 ${GROUPS[k].enter} 回合` : '一开始'}出场 · 改写力 ${GROUPS[k].force}</span>
        <small>${esc(m.says)}（${m.ref}）</small></div>`).join('')
      : GROUPS.map((g, k) => `<div class="grp">${sw(k)}<b>${g.who}</b><span>${state.together ? '一开始' : g.enter ? `第 ${g.enter} 回合` : '一开始'}出场 · 改写力 ${g.force}</span>
        <small>${CONCEPTS.map(x => `${x.name}：${x.meanings[k].name}`).join('；')}（${esc(g.ref)}）</small></div>`).join('');
    const finalOf = r => {   // 一次推演最后的总比例：概念 = 各意义比例加总；力量 = 各群体最强的格子数
      if (c >= 0) return [...r.concepts[c].counts.at(-1)];
      const v = powerOf(r, FRAMES - 1), n = new Array(G).fill(0);
      for (let i = 0; i < sp.N; i++) { const g = strongest(v, i); if (g >= 0) n[g]++; }
      return n;
    };
    box.innerHTML = `<h2>看哪一个</h2>
      <div class="seg lens" role="group" aria-label="透镜">${LENSES.map(([v, t]) => `<button data-lens="${v}" aria-pressed="${state.lens === v}">${t}</button>`).join('')}</div>
      <p class="lead">${c >= 0 ? `${esc(CONCEPTS[c].lead)}（${CONCEPTS[c].ref}）` : '每格最强的群体：所有概念共用'}</p>
      ${result}
      ${items}
      ${c >= 0 ? crossNote(c) : ''}
      <p class="key">地图上看：</p>
      <div class="seg" role="group" aria-label="出场顺序">${ORDERS.map(([v, t]) =>
        `<button data-together="${v}" aria-pressed="${state.together === v}">${t}${v ? '（对照）' : '出场'}</button>`).join('')}</div>
      <div class="runs">${done ? state.runs.map((r, k) => { const n = finalOf(r), sum = n.reduce((a, b) => a + b, 0) || 1;
        return `<button data-run="${k}" aria-pressed="${!state.all && state.run === k}" aria-label="第 ${k + 1} 次">${n.map((x, g) => `<i style="height:${x / sum * 100}%;background:${GROUPS[g].color}"></i>`).join('')}</button>`; }).join('') : `<span class="note">推演中 ${state.runs.length} / ${RUNS}…</span>`}</div>
      <div class="runs-foot"><span>${state.together ? '同时出场' : '按谱系先后'}：每一条是一次推演最后${c >= 0 ? '各意义的总比例' : '各群体最强的格子数'}，点开看经过</span></div>
      <div class="seg"><button data-all="1" aria-pressed="${state.all}" ${done ? '' : 'disabled'}>${RUNS} 次合起来看</button><button data-reseed>换一批随机种子再跑</button></div>
      <p class="key">${state.all ? `颜色：${RUNS} 次平均后${c >= 0 ? '比例最高的意义' : '最强的群体'}；越深 = 越多次都是它，越淡 = 每次不一样` : c >= 0 ? '颜色：这一回合这格比例最高的意义；灰 = 还没有意义' : '颜色：这一回合这格最强的群体；灰 = 还没有群体到这里'}</p>
      <h2>地图上叠什么</h2>
      <div class="seg">${[['mix', '混合程度'], ['starts', '起点'], ['', '不叠加']].map(([v, t]) =>
        `<button data-show="${v}" aria-pressed="${state.show === v}" ${(v === 'starts' && state.all) || (v === 'mix' && c < 0) ? 'disabled' : ''}>${t}</button>`).join('')}</div>
      <p class="key">${state.show === 'mix' && c >= 0 ? '深色颗粒：这格混得越匀，颗粒越大；只有一种意义的格子是纯色' : state.show === 'starts' ? (state.all ? '起点每次不同，合起来看时不画' : '每个群体出场的地方；各概念共用同一个起点') : c < 0 && state.show === 'mix' ? '混合程度只在概念透镜里有' : ''}</p>
      <p class="note">数值是设定，尼采没有给数字（逐条理由见 params.js）；起点随机，地名只为认路，和历史无关。</p>`;
    box.querySelectorAll('[data-lens]').forEach(b => b.onclick = () => { state.lens = b.dataset.lens; update(); });
    box.querySelectorAll('[data-together]').forEach(b => b.onclick = () => { if (!ready()) return; state.together = b.dataset.together === 'true'; restart(); });
    box.querySelectorAll('[data-run]').forEach(b => b.onclick = () => pickRun(+b.dataset.run));
    box.querySelector('[data-all]').onclick = () => { if (!ready()) return; state.all = !state.all; if (state.all && state.show === 'starts') state.show = 'mix'; update(); };
    box.querySelector('[data-reseed]').onclick = () => { if (!ready()) return; state.seed += RUNS; state.sets = {}; state.sums = {}; for (const k in pending) delete pending[k]; restart(); };
    box.querySelectorAll('[data-show]').forEach(b => b.onclick = () => { state.show = b.dataset.show; update(); });
    dock.draw();
  }
  function pickRun(k) { Object.assign(state, { run: k, all: false, frame: 0 }); update(); play(); }
  function restart() { state.pin = null; state.all = false; card(); runAll(); render(); drawLegend(); }
  function update() { drawLegend(); drawEra(); card(); render(); }

  // ---------- 堆叠面积图：values[t] 是 G 个数（加上「空白」），横轴 t；每一列按 total 缩放 ----------
  function areas(values, h, total = null) {
    const T = values.length - 1;
    let base = new Array(T + 1).fill(0);
    return GROUPS.map((g, k) => {
      const lo = base, hi = base.map((v, t) => { const s = total ?? values[t].reduce((a, b) => a + b, 0); return v + (s ? values[t][k] / s : 0); });
      base = hi;
      const pts = [...hi.map((v, t) => `${t},${(1 - v) * h}`), ...lo.map((v, t) => `${t},${(1 - v) * h}`).reverse()].join(' ');
      return `<polygon points="${pts}" fill="${g.color}"/>`;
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
      values = Array.from({ length: FRAMES }, (_, f) => { const n = new Array(G).fill(0); for (const r of runs) { const v = powerOf(r, f); for (let i = 0; i < sp.N; i++) { const g = strongest(v, i); if (g >= 0) n[g] += 1 / runs.length; } } return n; });
      X = FRAMES - 1;
    }
    const turn = state.frame * EVERY, at = c >= 0 ? turn : state.frame, sx = X / TURNS;
    box.innerHTML = `<div class="row"><button class="play" aria-label="${state.playing ? '暂停' : '播放'}">${state.playing ? '⏸' : '▶'}</button>
        <b>第 ${turn} 回合</b><span class="when">${state.all ? `${RUNS} 次合起来` : `第 ${state.run + 1} 次推演 · 种子 ${run().seed}`}</span></div>
      <div class="track"><svg viewBox="0 0 ${X} 40" preserveAspectRatio="none" aria-hidden="true">${areas(values, 40, sp.N)}${state.together ? '' : GROUPS.slice(1).map(g => `<line x1="${g.enter * sx}" x2="${g.enter * sx}" y1="0" y2="40" stroke="${g.color}" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>`).join('')}
        <line x1="${at}" x2="${at}" y1="0" y2="40" stroke="#fff" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>
        <div class="enters">${state.together ? '' : GROUPS.slice(1).map(g => `<i style="left:${g.enter / TURNS * 100}%;color:${g.color}">${g.who}</i>`).join('')}</div>
        <input type="range" min="0" max="${FRAMES - 1}" value="${state.frame}" aria-label="回合"></div>`;
    box.querySelector('.play').onclick = () => state.playing ? stop() : play();
    box.querySelector('input').oninput = ev => { stop(); state.frame = +ev.target.value; drawEra(); card(); render(); };
  }
  function play() {
    stop();
    if (state.frame === FRAMES - 1) state.frame = 0;
    state.playing = true;
    const step = () => {
      drawEra(); card(); render();
      if (state.frame === FRAMES - 1) return stop();
      state.frame++;
      timer = setTimeout(step, 160);
    };
    step();
  }
  function stop() { clearTimeout(timer); if (state.playing) { state.playing = false; if (state.runs.length && !busy) drawEra(); } }

  // ---------- 点格子：这一格怎么随回合变化，以及 30 次各自的经过 ----------
  function card() {
    const box = $('pin'), i = state.pin;
    if (i == null || !state.runs.length || busy) { box.style.display = 'none'; return dock.draw(); }
    const c = ci(), W = 300, H = 6, AH = 70;
    // 这一次（或 30 次平均）这格每一帧的值：概念 = 比例；力量 = 各群体的力量
    const series = Array.from({ length: FRAMES }, (_, f) => c >= 0 ? GROUPS.map((_, g) => propsAt(c, f)[i * G + g]) : GROUPS.map((_, g) => Math.max(0, powerAt(f)[i * G + g])));
    const first = series.findIndex(v => v.some(x => x > 0));
    // 30 次：每一行是一次，每一帧画第一名
    const rows = state.runs.map((r, k) => {
      let out = '', from = 0;
      const at = f => firstOf(r, f)(i);
      for (let f = 1; f <= FRAMES; f++) {
        const g = at(from);
        if (f < FRAMES && at(f) === g) continue;
        out += `<rect x="${from / FRAMES * W}" y="${k * H}" width="${(f - from) / FRAMES * W + .3}" height="${H - 1}" fill="${g < 0 ? '#2c333d' : GROUPS[g].color}"/>`;
        from = f;
      }
      return out + `<rect class="hit" data-run="${k}" x="0" y="${k * H}" width="${W}" height="${H}" fill="transparent"/>`;
    }).join('');
    const avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
    const [lng, lat] = grid.center(ids[i]), near = PLACES.reduce((a, b) => (b.position[0] - lng) ** 2 + (b.position[1] - lat) ** 2 < (a.position[0] - lng) ** 2 + (a.position[1] - lat) ** 2 ? b : a);
    const when = `第 ${state.frame * EVERY} 回合${state.all ? `（${RUNS} 次平均）` : ''}`;
    let head, now, cross = '';
    if (c >= 0) {
      const last = state.runs.map(r => r.concepts[c].frames.at(-1)), ks = last.map(a => kinds(a, i)).filter(Boolean), ms = last.map(a => mixOf(a, i)).filter(m => m >= 0);
      head = ms.length ? `<p class="head">最后一回合平均叠了 <b>${avg(ks).toFixed(1)}</b> 种意义，混合程度 <b>${pct(avg(ms))}</b></p>` : '<p class="head">这一格从来没有意义（孤岛）</p>';
      const a = propsAt(c, state.frame), m = mixAt(c, state.frame)[i];
      now = m < 0 ? `还没有人给这里的${CONCEPTS[c].name}定义` : parts(c, a, i);
      // 跨概念：这格来源概念的浓度，和它给目标意义的加成
      cross = CROSSES.filter(r => r.tc === c || r.fc === c).map(r => {
        const v = propsAt(r.fc, state.frame)[i * G + r.fg], src = `「${CONCEPTS[r.fc].name}」里${tag(r.fg, CONCEPTS[r.fc].meanings[r.fg].name)}占 <b>${pct(v)}</b>`;
        const eff = `${GROUPS[r.tg].who}推动「${CONCEPTS[r.tc].name}」里${tag(r.tg, CONCEPTS[r.tc].meanings[r.tg].name)}的推力 × <b>${(1 + r.k * v).toFixed(2)}</b>`;
        return `<p class="cross"><b>跨概念</b> · ${when}：这格${src} → ${eff}</p>`;
      }).join('');
    } else {
      const fin = state.runs.map(r => firstOf(r, FRAMES - 1)(i)).filter(g => g >= 0), n = GROUPS.map((_, g) => fin.filter(x => x === g).length);
      head = fin.length ? `<p class="head">最后一回合最强：${GROUPS.map((_, g) => [g, n[g]]).filter(([, x]) => x).sort((a, b) => b[1] - a[1]).map(([g, x]) => tag(g, `${GROUPS[g].who} ${x} 次`)).join('　')}</p>` : '<p class="head">这一格从来没有群体到过（孤岛）</p>';
      const v = powerAt(state.frame);
      now = v[i * G] < 0 ? '还没有群体到这里' : `力量：${powers(v, i)}`;
      cross = `<p class="note">各概念里：${CONCEPTS.map((x, k) => { const a = propsAt(k, state.frame), g = top(a, i); return `${x.name} ${g < 0 ? '—' : tag(g, `${x.meanings[g].name} ${pct(a[i * G + g])}`)}`; }).join('　')}</p>`;
    }
    box.innerHTML = `<button class="x" aria-label="关闭">✕</button>
      <h3>${near.text}一带的一格</h3><p class="note">北纬 ${lat.toFixed(1)}°、东经 ${lng.toFixed(1)}° · ${c >= 0 ? `「${CONCEPTS[c].name}」` : '力量'}</p>
      ${head}
      <h4>${when}</h4>
      <p>${now}</p>
      ${cross}
      <h4>${c >= 0 ? '比例' : '力量'}怎么变（${state.all ? `${RUNS} 次平均` : `第 ${state.run + 1} 次推演`}）</h4>
      <svg class="flow" viewBox="0 0 ${FRAMES - 1} ${AH}" preserveAspectRatio="none" width="${W}" height="${AH}" aria-label="这一格各${c >= 0 ? '意义的比例' : '群体的力量'}随回合变化">
        ${first < 0 ? '' : areas(series, AH)}
        <line x1="${state.frame}" x2="${state.frame}" y1="0" y2="${AH}" stroke="#fff" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>
      <div class="axis"><span>第 0 回合</span><span>${first > 0 ? `第 ${first * EVERY} 回合才有；` : ''}${c >= 0 ? '旧意义变少但不归零' : '各群体占总力量的几成'}</span><span>${TURNS}</span></div>
      <h4>${state.runs.length} 次各自的经过：每一帧${c >= 0 ? '比例最高的意义' : '最强的群体'}</h4>
      <svg class="strata" viewBox="0 0 ${W} ${state.runs.length * H}" width="${W}" height="${state.runs.length * H}">${rows}
        ${state.all ? '' : `<rect x="-1" y="${state.run * H - 1}" width="${W + 2}" height="${H + 1}" fill="none" stroke="#fff" stroke-width="1.5"/>`}
        <line x1="${(state.frame + .5) / FRAMES * W}" x2="${(state.frame + .5) / FRAMES * W}" y1="0" y2="${state.runs.length * H}" stroke="#fff" stroke-width="1" opacity=".7"/></svg>
      <div class="axis"><span>第 0 回合</span><span>${ready() ? '' : `已跑 ${state.runs.length} 次；`}每一行是一次推演，点一行换过去</span><span>${TURNS}</span></div>`;
    if (box.style.display !== 'block' && phone.matches) Object.assign(dock, { tab: 'pin', open: true });   // 窄屏：点了格子就翻到这一页
    box.style.display = 'block';
    box.querySelector('.x').onclick = () => { state.pin = null; card(); render(); };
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
