// 推演内容包：尼采「惩罚」的四种意义在欧洲与地中海上扩散、改写、混合，跑 30 次。规则见 rule.js，数值见 params.js。
import { makeGrid } from '../../engine/grid.js';
import { space } from '../../engine/sim.js';
import { stack } from '../../engine/stack.js';
import { $, esc, createDock } from '../../engine/view.js';
import { GROUPS, TURNS, EVERY, RUNS, Q, links, simulate, top, mixOf, kinds, summary } from './rule.js';

export const title = '惩罚的谱系 · 推演';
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
// 一格的比例写成「■偿还 40%　■逐出 30%」，大的在前
const parts = (a, i) => GROUPS.map((_, g) => [g, a[i * G + g]]).filter(([, v]) => v >= .005).sort((x, y) => y[1] - x[1])
  .map(([g, v]) => tag(g, `${GROUPS[g].name} ${pct(v)}`)).join('　');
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
  const state = { together: false, seed: 1, runs: [], sets: {}, sums: {}, run: 0, frame: FRAMES - 1, all: false, show: 'mix', pin: null, hover: null, playing: false };
  let busy = false, timer = 0;
  $('title').querySelector('p').textContent = `欧洲与地中海 · ${ids.length.toLocaleString()} 格 · 跑 ${RUNS} 次`;
  $('credit').querySelector('div').innerHTML = '底图：<a href="https://www.naturalearthdata.com/">Natural Earth</a>（公有领域）· 格子：H3 res 4 · 文本：尼采《论道德的谱系》第二篇';

  // ---------- 推演：两种出场设定都跑。地图上看的那一组先跑，跑完再在背后跑对照组，好在面板上并排比较 ----------
  const ORDERS = [[false, '按谱系先后'], [true, '同时出场']], pending = {};
  async function runSet(together, msg) {
    const out = [];
    for (let k = 0; k < RUNS; k++) {
      out.push(simulate({ space: sp, together, seed: state.seed + k }));
      msg?.(k);
      await new Promise(r => setTimeout(r));
    }
    return out;
  }
  async function runAll() {
    stop();
    const seed = state.seed, mine = state.together;
    if (!state.sets[mine]) {
      busy = true; state.runs = [];
      const runs = await (pending[mine] || runSet(mine, k => drawEra(`推演中 ${k + 1} / ${RUNS}`)));
      if (seed !== state.seed) return;
      state.sets[mine] = runs; state.sums[mine] = summary(runs);
    }
    state.runs = state.sets[state.together];
    cache.clear();
    busy = false;
    drawLegend(); card();
    const other = !mine;
    if (!state.sets[other] && !pending[other]) (pending[other] = runSet(other)).then(runs => {
      delete pending[other];
      if (seed !== state.seed) return;
      state.sets[other] = runs; state.sums[other] = summary(runs); drawLegend();
    });
  }
  const cache = new Map();
  const memo = (key, f) => cache.has(key) ? cache.get(key) : cache.set(key, f()).get(key);
  const run = () => state.runs[state.run];
  // 这一帧的比例（0–1）：这一次，或 30 次平均
  const propsAt = f => state.all
    ? memo('mean' + f, () => {   // 只平均这格已有意义的那几次，再除回加起来为 1
        const out = new Float32Array(sp.N * G);
        for (const r of state.runs) { const a = r.frames[f]; for (let k = 0; k < out.length; k++) out[k] += a[k]; }
        for (let i = 0; i < sp.N; i++) { let s = 0; for (let g = 0; g < G; g++) s += out[i * G + g]; if (s) for (let g = 0; g < G; g++) out[i * G + g] /= s; }
        return out;
      })
    : memo(`p${state.run}-${f}`, () => Float32Array.from(run().frames[f], v => v / Q));
  // 混合程度：这一次；合起来看时是各次混合程度的平均（不是平均比例的混合程度，后者会把「每次不一样」也算成混合）
  const mixAt = f => state.all
    ? memo('mix' + f, () => { const out = new Float32Array(sp.N).fill(-1); for (let i = 0; i < sp.N; i++) { let s = 0, n = 0; for (const r of state.runs) { const m = mixOf(r.frames[f], i); if (m >= 0) { s += m; n++; } } if (n) out[i] = s / n; } return out; })
    : memo(`m${state.run}-${f}`, () => { const a = run().frames[f], out = new Float32Array(sp.N); for (let i = 0; i < sp.N; i++) out[i] = mixOf(a, i); return out; });
  // 合起来看：30 次里有几成，这格比例最高的意义和平均的一样
  const agreeAt = f => memo('agree' + f, () => {
    const m = propsAt(f), out = new Float32Array(sp.N);
    for (let i = 0; i < sp.N; i++) { const g = top(m, i); if (g >= 0) for (const r of state.runs) out[i] += (top(r.frames[f], i) === g) / RUNS; }
    return out;
  });

  // ---------- 底色：比例最高的意义。合起来看时，越深 = 越多次都是它最高 ----------
  function colorOf(d) {
    if (!state.runs.length || busy) return EMPTY;
    const a = propsAt(state.frame), g = top(a, d.i);
    if (g < 0) return EMPTY;
    return state.all ? mix(EMPTY, rgb(GROUPS[g].color), Math.min(1, 0.15 + (agreeAt(state.frame)[d.i] - 0.25) / 0.75 * 0.85)) : rgb(GROUPS[g].color);
  }

  // ---------- 叠加（至多一种）：混合 | 起点 ----------
  function overlayOf() {
    if (!state.runs.length || busy) return null;
    if (state.show === 'mix') {
      const m = mixAt(state.frame);
      return { id: 'mix', under: [new deck.ScatterplotLayer({
        id: 'mix', data: hexes.filter(d => m[d.i] >= .15), getPosition: d => grid.center(d.h3), radiusUnits: 'meters',
        getRadius: d => 9000 * m[d.i], getFillColor: [14, 18, 24], stroked: false,
        updateTriggers: { getRadius: [state.all, state.run, state.frame, state.seed, state.together] }
      })] };
    }
    if (state.show === 'starts' && !state.all) {
      const turn = state.frame * EVERY, list = run().starts.map((s, g) => s && s.turn <= turn && { ...s, g, position: grid.center(ids[s.cell]) }).filter(Boolean);
      return { id: 'starts', over: [
        new deck.ScatterplotLayer({ id: 'starts', data: list, getPosition: d => d.position, getRadius: 9, radiusUnits: 'pixels', getFillColor: d => rgb(GROUPS[d.g].color),
          stroked: true, getLineColor: [255, 255, 255], lineWidthUnits: 'pixels', getLineWidth: 3 }),
        text('start-label', list.map(d => ({ position: d.position, text: `${GROUPS[d.g].name}从这里开始${d.over >= 0 ? `（改写${GROUPS[d.over].name}）` : ''}` })), 13,
          { getPixelOffset: [0, -20], getColor: [255, 255, 255] })
      ] };
    }
    return null;
  }

  function render() {
    const key = [busy, state.all, state.run, state.frame, state.runs.length, state.seed, state.together].join();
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

  // ---------- 悬停 ----------
  function hover({ object, x, y }) {
    const tip = $('tip'), i = object ? object.i : null;
    if (i !== state.hover) { state.hover = i; render(); }
    if (i == null || !state.runs.length || busy || phone.matches) return tip.style.display = 'none';
    const a = propsAt(state.frame), m = mixAt(state.frame)[i];
    tip.innerHTML = `<b>第 ${state.frame * EVERY} 回合${state.all ? ` · ${RUNS} 次平均` : ''}</b><br>`
      + (m < 0 ? '还没有人给这里的惩罚定义' : `${parts(a, i)}<br>混合程度 ${pct(m)}`)
      + '<br><span class="note">点一下看这格的比例怎么变</span>';
    tip.style.display = 'block';
    placeTip(tip, x, y);
  }

  // ---------- 图例：结果（两种设定并排）、四种意义、30 次、叠加 ----------
  function drawLegend() {
    const box = $('legend'), done = state.runs.length === RUNS && !busy;
    const col = (v, f) => { const s = state.sums[v]; return `<td class="${state.together === v ? 'on' : ''}">${s ? f(s) : '<span class="note">推演中…</span>'}</td>`; };
    box.innerHTML = `<h2>惩罚的四种意义</h2>
      <p class="lead">程序不变，意义一次次被改写、混在一起（《论道德的谱系》第二篇 §12–13）</p>
      <h2 class="sub">跑 ${RUNS} 次，最后一回合</h2>
      <table class="sum">
        <tr><th></th>${ORDERS.map(([v, t]) => `<th class="${state.together === v ? 'on' : ''}">${t}</th>`).join('')}</tr>
        <tr class="big"><td>平均叠了</td>${ORDERS.map(([v]) => col(v, s => `<b data-kinds>${s.kinds.toFixed(2)}</b> 种`)).join('')}</tr>
        <tr><td>混合程度</td>${ORDERS.map(([v]) => col(v, s => `<b data-mix>${pct(s.mix)}</b>`)).join('')}</tr>
        <tr><td>两种以上</td>${ORDERS.map(([v]) => col(v, s => `<b data-multi>${pct(s.multi)}</b> 的格子`)).join('')}</tr>
        <tr class="minor"><td>最高最多</td>${ORDERS.map(([v]) => col(v, s => `<span data-won="${s.wins.join()}">${s.wins.map((n, g) => tag(g, n)).join(' ')}</span>`)).join('')}</tr>
      </table>
      <p class="key">每格存四种意义各占几成。叠了几种：占一成以上的有几种（1–4）。混合程度：0 = 只有一种，100% = 四种平分。§13 说晚近的惩罚是许多意义的综合，所以主要看这几项；「最高最多」是几次推演里哪种意义在最多格子里比例最高，只作参考。</p>
      ${GROUPS.map((g, k) => `<div class="grp">${sw(k)}<b>${g.name}</b><span>${g.who} · ${state.together ? '一开始' : g.enter ? `第 ${g.enter} 回合` : '一开始'}出场 · 改写力 ${g.force}</span>
        <small>${esc(g.says)}（${g.ref}）</small></div>`).join('')}
      <p class="key">地图上看：</p>
      <div class="seg" role="group" aria-label="出场顺序">${ORDERS.map(([v, t]) =>
        `<button data-together="${v}" aria-pressed="${state.together === v}">${t}${v ? '（对照）' : '出场'}</button>`).join('')}</div>
      <div class="runs">${done ? state.runs.map((r, k) => { const c = r.counts.at(-1), sum = c.reduce((a, b) => a + b, 0) || 1;
        return `<button data-run="${k}" aria-pressed="${!state.all && state.run === k}" aria-label="第 ${k + 1} 次">${[...c].map((n, g) => `<i style="height:${n / sum * 100}%;background:${GROUPS[g].color}"></i>`).join('')}</button>`; }).join('') : '<span class="note">推演中…</span>'}</div>
      <div class="runs-foot"><span>${state.together ? '同时出场' : '按谱系先后'}：每一条是一次推演最后各意义的总比例，点开看经过</span></div>
      <div class="seg"><button data-all="1" aria-pressed="${state.all}">${RUNS} 次合起来看</button><button data-reseed>换一批随机种子再跑</button></div>
      <p class="key">${state.all ? `颜色：${RUNS} 次平均后比例最高的意义；越深 = 越多次都是它最高，越淡 = 每次不一样` : `颜色：这一回合这格比例最高的意义；灰 = 还没有意义`}</p>
      <h2>地图上叠什么</h2>
      <div class="seg">${[['mix', '混合程度'], ['starts', '起点'], ['', '不叠加']].map(([v, t]) =>
        `<button data-show="${v}" aria-pressed="${state.show === v}" ${v === 'starts' && state.all ? 'disabled' : ''}>${t}</button>`).join('')}</div>
      <p class="key">${state.show === 'mix' ? '深色颗粒：这格混得越匀，颗粒越大；只有一种意义的格子是纯色' : state.show === 'starts' ? (state.all ? '起点每次不同，合起来看时不画' : '每种意义出场的地方；落在已有意义的格子上就是改写') : ''}</p>
      <p class="note">数值是设定，尼采没有给数字（逐条理由见 params.js）；起点随机，地名只为认路，和历史无关。</p>`;
    box.querySelectorAll('[data-together]').forEach(b => b.onclick = () => { if (busy) return; state.together = b.dataset.together === 'true'; restart(); });
    box.querySelectorAll('[data-run]').forEach(b => b.onclick = () => pickRun(+b.dataset.run));
    box.querySelector('[data-all]').onclick = () => { state.all = !state.all; if (state.all && state.show === 'starts') state.show = 'mix'; update(); };
    box.querySelector('[data-reseed]').onclick = () => { if (busy) return; state.seed += RUNS; state.sets = {}; state.sums = {}; for (const k in pending) delete pending[k]; restart(); };
    box.querySelectorAll('[data-show]').forEach(b => b.onclick = () => { state.show = b.dataset.show; update(); });
    dock.draw();
  }
  function pickRun(k) { Object.assign(state, { run: k, all: false, frame: 0 }); update(); play(); }
  function restart() { state.pin = null; card(); runAll().then(() => pickRun(0)); render(); drawLegend(); }
  function update() { drawLegend(); drawEra(); card(); render(); }

  // ---------- 堆叠面积图：values[t][g]，横轴 t，每一列加总后画成 0–1 ----------
  function areas(values, h) {
    const T = values.length - 1;
    let base = new Array(T + 1).fill(0);
    return GROUPS.map((g, k) => {
      const lo = base, hi = base.map((v, t) => { const s = values[t].reduce((a, b) => a + b, 0); return v + (s ? values[t][k] / s : 0); });
      base = hi;
      const pts = [...hi.map((v, t) => `${t},${(1 - v) * h}`), ...lo.map((v, t) => `${t},${(1 - v) * h}`).reverse()].join(' ');
      return `<polygon points="${pts}" fill="${g.color}"/>`;
    }).join('');
  }

  // ---------- 时间轴：回合、播放、各意义的总比例随时间 ----------
  function drawEra(msg) {
    const box = $('era');
    if (msg) { box.innerHTML = `<div class="row"><b>${msg}</b></div>`; return; }
    const counts = state.all ? Array.from({ length: TURNS + 1 }, (_, t) => GROUPS.map((_, g) => state.runs.reduce((s, r) => s + r.counts[t][g], 0) / RUNS)) : run().counts;
    // 还没有意义的格子画成空白：每一列先按「有意义的格子 / 全部」缩短
    const scaled = counts.map(c => { const s = [...c].reduce((a, b) => a + b, 0); return [...c, sp.N - s]; });
    let base = new Array(TURNS + 1).fill(0);
    const poly = GROUPS.map((g, k) => {
      const lo = base, hi = base.map((v, t) => v + scaled[t][k] / sp.N);
      base = hi;
      const pts = [...hi.map((v, t) => `${t},${(1 - v) * 40}`), ...lo.map((v, t) => `${t},${(1 - v) * 40}`).reverse()].join(' ');
      return `<polygon points="${pts}" fill="${g.color}"/>`;
    }).join('');
    const turn = state.frame * EVERY;
    box.innerHTML = `<div class="row"><button class="play" aria-label="${state.playing ? '暂停' : '播放'}">${state.playing ? '⏸' : '▶'}</button>
        <b>第 ${turn} 回合</b><span class="when">${state.all ? `${RUNS} 次合起来` : `第 ${state.run + 1} 次推演 · 种子 ${run().seed}`}</span></div>
      <div class="track"><svg viewBox="0 0 ${TURNS} 40" preserveAspectRatio="none" aria-hidden="true">${poly}${state.together ? '' : GROUPS.slice(1).map(g => `<line x1="${g.enter}" x2="${g.enter}" y1="0" y2="40" stroke="${g.color}" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>`).join('')}
        <line x1="${turn}" x2="${turn}" y1="0" y2="40" stroke="#fff" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>
        <div class="enters">${state.together ? '' : GROUPS.slice(1).map(g => `<i style="left:${g.enter / TURNS * 100}%;color:${g.color}">${g.name}</i>`).join('')}</div>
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

  // ---------- 点格子：这一格的比例怎么随回合变化，以及 30 次各自的经过 ----------
  function card() {
    const box = $('pin'), i = state.pin;
    if (i == null || !state.runs.length || busy) { box.style.display = 'none'; return dock.draw(); }
    const W = 300, H = 6, AH = 70;
    // 这一次（或 30 次平均）这格每一帧的比例
    const series = Array.from({ length: FRAMES }, (_, f) => GROUPS.map((_, g) => state.all
      ? state.runs.reduce((s, r) => s + r.frames[f][i * G + g], 0) / RUNS / Q : run().frames[f][i * G + g] / Q));
    const first = series.findIndex(v => v.some(x => x > 0));
    // 30 次：每一行是一次，每一帧画比例最高的意义
    const rows = state.runs.map((r, k) => {
      let out = '', from = 0;
      for (let f = 1; f <= FRAMES; f++) {
        const g = top(r.frames[from], i);
        if (f < FRAMES && top(r.frames[f], i) === g) continue;
        out += `<rect x="${from / FRAMES * W}" y="${k * H}" width="${(f - from) / FRAMES * W + .3}" height="${H - 1}" fill="${g < 0 ? '#2c333d' : GROUPS[g].color}"/>`;
        from = f;
      }
      return out + `<rect class="hit" data-run="${k}" x="0" y="${k * H}" width="${W}" height="${H}" fill="transparent"/>`;
    }).join('');
    const last = state.runs.map(r => r.frames.at(-1)), ks = last.map(a => kinds(a, i)).filter(Boolean), ms = last.map(a => mixOf(a, i)).filter(m => m >= 0);
    const avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
    const [lng, lat] = grid.center(ids[i]), near = PLACES.reduce((a, b) => (b.position[0] - lng) ** 2 + (b.position[1] - lat) ** 2 < (a.position[0] - lng) ** 2 + (a.position[1] - lat) ** 2 ? b : a);
    const now = propsAt(state.frame), m = mixAt(state.frame)[i];
    box.innerHTML = `<button class="x" aria-label="关闭">✕</button>
      <h3>${near.text}一带的一格</h3><p class="note">北纬 ${lat.toFixed(1)}°、东经 ${lng.toFixed(1)}°</p>
      ${ms.length ? `<p class="head">最后一回合平均叠了 <b>${avg(ks).toFixed(1)}</b> 种意义，混合程度 <b>${pct(avg(ms))}</b></p>` : '<p class="head">这一格从来没有意义（孤岛）</p>'}
      <h4>第 ${state.frame * EVERY} 回合${state.all ? `（${RUNS} 次平均）` : ''}</h4>
      <p>${m < 0 ? '还没有人给这里的惩罚定义' : `${parts(now, i)}`}</p>
      <h4>比例怎么变（${state.all ? `${RUNS} 次平均` : `第 ${state.run + 1} 次推演`}）</h4>
      <svg class="flow" viewBox="0 0 ${FRAMES - 1} ${AH}" preserveAspectRatio="none" width="${W}" height="${AH}" aria-label="这一格各意义的比例随回合变化">
        ${first < 0 ? '' : `<g transform="translate(0 0)">${areas(series.map(v => v.some(x => x > 0) ? v : [0, 0, 0, 0]), AH)}</g>`}
        <line x1="${state.frame}" x2="${state.frame}" y1="0" y2="${AH}" stroke="#fff" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>
      <div class="axis"><span>第 0 回合</span><span>${first > 0 ? `第 ${first * EVERY} 回合才有意义；` : ''}旧意义变少但不归零</span><span>${TURNS}</span></div>
      <h4>${RUNS} 次各自的经过：每一帧比例最高的意义</h4>
      <svg class="strata" viewBox="0 0 ${W} ${RUNS * H}" width="${W}" height="${RUNS * H}">${rows}
        ${state.all ? '' : `<rect x="-1" y="${state.run * H - 1}" width="${W + 2}" height="${H + 1}" fill="none" stroke="#fff" stroke-width="1.5"/>`}
        <line x1="${(state.frame + .5) / FRAMES * W}" x2="${(state.frame + .5) / FRAMES * W}" y1="0" y2="${RUNS * H}" stroke="#fff" stroke-width="1" opacity=".7"/></svg>
      <div class="axis"><span>第 0 回合</span><span>每一行是一次推演，点一行换过去</span><span>${TURNS}</span></div>`;
    if (box.style.display !== 'block' && phone.matches) Object.assign(dock, { tab: 'pin', open: true });   // 窄屏：点了格子就翻到这一页
    box.style.display = 'block';
    box.querySelector('.x').onclick = () => { state.pin = null; card(); render(); };
    box.querySelectorAll('.hit').forEach(r => r.onclick = () => pickRun(+r.dataset.run));
    dock.draw();
  }
  const pinned = () => $('pin').style.display === 'block';
  const dock = createDock(phone, {
    tabs: () => [['legend', '四种意义'], ...pinned() ? [['pin', '这一格']] : []],
    settle: d => { if (d.tab === 'pin' && !pinned()) d.tab = 'legend'; }
  });

  $('events').style.display = 'none';
  drawLegend(); render();
  runAll().then(() => pickRun(0));
  window.__sim = { map, state, grid, roomy };
}
