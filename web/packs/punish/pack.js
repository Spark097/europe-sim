// 推演内容包：尼采《论道德的谱系》第二篇的「惩罚」在欧洲与地中海上扩散、一层层叠上去。
// 意义从真实的源头（某年、某地的事件）出来，沿结构层的网络往外传；源头画成菱形，放大后每格画成同心环（外圈最早、内圈最新）。
// 规则见 rule.js；数值见 params.js（源头、速率）、structure.js（结构层）。罪责、世俗的规则还在 rule.js 和检查里，画面上先拿掉。
import { makeGrid } from '../../engine/grid.js';
import { space } from '../../engine/sim.js';
import { stack } from '../../engine/stack.js';
import { $, esc, createDock } from '../../engine/view.js';
import { CONCEPTS, TURNS, EVERY, RUNS, Q, links, simulate, top, mixOf, summary, settled, yearOf, turnOf, trace, sourcesOf, conceptIndex } from './rule.js';
import { LAYERS, REGIONS, ERAS, STRENGTH, makeWorld, levelOf, eraOf } from './structure.js';

export const title = '惩罚的谱系 · 推演';
export const map = {
  home: { desk: [[-11, 30], [42, 62]], phone: [[-10, 33], [40, 60]] },
  padding: { left: 300, right: 300, top: 140, bottom: 20 }, zoom: [2.5, 9], basemap: 'data/land.json'
};
export const data = ['cells'];

const C = conceptIndex('punish'), K = CONCEPTS[C], G = K.meanings.length;
const ONLY = ['punish'];
const COLORS = ['#e8b04b', '#4ea6e8', '#e5534b', '#a97ce0'];   // 偿还、逐出、威慑、赎罪：沿用前几个阶段的颜色
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const EMPTY = [58, 64, 74], DARK = [24, 29, 37];
export const RINGS_AT = 5.2;   // 放大到这个缩放以上才画同心环（再小一格只有几个像素，几圈挤成一团）
const RING_R = 19000;          // 同心环最外圈的半径（公尺）：res 4 的格子内切圆约 19.6 公里
export const SNAPS = [-100, 1300, 1650, 1900];   // 四个关键年份：十二表法传开、拉特兰之后、贝卡里亚之前、尼采之后
const pct = v => Math.round(v * 100) + '%';
const sw = g => `<i class="sw" style="background:${COLORS[g]}"></i>`;
const tag = (g, rest) => `<span class="nw">${sw(g)}${rest}</span>`;
const nameOf = g => K.meanings[g].name;
const yearText = y => y < 0 ? `公元前 ${-y} 年` : `${y} 年`;
const turnText = t => yearText(yearOf(t));
const short = s => s.name.split('：')[0].replace(/《.*》/, '');
const MARK = { H: '高', M: '中', L: '低' };
const DIAMOND = g => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><path d="M32 5L59 32L32 59L5 32Z" fill="${COLORS[g]}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></svg>`);
// 地名只为认路
const PLACES = [
  ['伊比利亚', 40, -4], ['不列颠', 53, -1.8], ['法兰西', 46.8, 2.4], ['意大利', 42.6, 13.6], ['巴尔干', 42.6, 21.5],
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
  const SRC = sourcesOf(C, world).map(s => ({ ...s, position: grid.center(ids[s.cell]) }));
  const srcOf = g => SRC.find(s => s.meaning === g);
  // 两个源头落在同一格（罗马）时，菱形左右错开
  SRC.forEach((s, k) => { const same = SRC.filter(o => o.cell === s.cell); s.offset = same.length < 2 ? [0, 0] : [same.indexOf(s) ? 15 : -15, 0]; });
  const state = { seed: 1, runs: [], sums: null, turn: TURNS, fog: false, pin: null, hover: null, playing: false };
  let busy = true, timer = 0;
  $('title').querySelector('p').textContent = `欧洲与地中海 · ${ids.length.toLocaleString()} 格 · ${SRC.length} 个源头 · 跑 ${RUNS} 次`;
  $('credit').querySelector('div').innerHTML = '底图：<a href="https://www.naturalearthdata.com/">Natural Earth</a>（公有领域）· 格子：H3 res 4 · 文本：尼采《论道德的谱系》第二篇';

  // ---------- 推演：地图上看的那一次每回合存一帧（播放才能一回合一回合走）；另外在背景线程跑 30 次，只留最后一帧 ----------
  const pool = [], waiting = new Map();
  let jobs = 0, turn = 0;
  try {
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    for (let k = 0; k < n; k++) {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.postMessage({ space: { N: sp.N, off: sp.off, to: sp.to, w: sp.w }, world });
      w.onmessage = ({ data: { job, r } }) => waiting.get(job)?.(r);
      pool.push(w);
    }
  } catch { pool.length = 0; }
  const one = opt => pool.length
    ? new Promise(done => { const job = ++jobs; waiting.set(job, r => { waiting.delete(job); done(r); }); pool[turn++ % pool.length].postMessage({ job, opt }); })
    : Promise.resolve(simulate({ space: sp, world, ...opt }));
  async function runAll() {
    stop();
    busy = true; state.runs = []; state.sums = null; cache.clear();
    drawEra('推演中…'); drawLegend(); render();
    const seed = state.seed, first = await one({ seed, every: 1, concepts: ONLY });
    if (seed !== state.seed) return;
    state.runs = [first]; busy = false; state.turn = 0;
    update(); play();
    const runs = await Promise.all(Array.from({ length: RUNS }, (_, k) => one({ seed: seed + k, frames: false, concepts: ONLY })));
    if (seed !== state.seed) return;
    state.sums = { ...summary(runs, C), settled: settled(runs, C) };
    drawLegend();
  }
  const cache = new Map();
  const memo = (key, f) => cache.has(key) ? cache.get(key) : cache.set(key, f()).get(key);
  const concept = () => state.runs[0].concepts[C];
  const propsAt = t => memo('p' + t, () => Float32Array.from(concept().frames[t], v => v / Q));   // 第 t 回合的比例（0–1）
  // 一格在第 t 回合的各层：比例至少 2% 的意义，按到达的先后排（最早的在前）；还没到一成的算最晚到
  const layersAt = (i, t) => {
    const a = propsAt(t), f = concept().first;
    return Array.from({ length: G }, (_, g) => g).filter(g => a[i * G + g] >= .02)
      .map(g => ({ g, v: a[i * G + g], at: f[i * G + g] >= 0 && f[i * G + g] <= t ? f[i * G + g] : t + 1 }))
      .sort((x, y) => x.at - y.at || y.v - x.v);
  };
  // 最新的一层：到达最晚、比例至少一成的意义（远看时的颜色）
  const newestAt = t => memo('n' + t, () => {
    const out = new Int8Array(sp.N).fill(-1), a = propsAt(t), f = concept().first;
    for (let i = 0; i < sp.N; i++) {
      let best = -1, bt = -1;
      for (let g = 0; g < G; g++) { const x = f[i * G + g]; if (x >= 0 && x <= t && a[i * G + g] >= .1 && x >= bt) { bt = x; best = g; } }
      out[i] = best >= 0 ? best : top(a, i);
    }
    return out;
  });
  const rings = () => map.getZoom() >= RINGS_AT;

  // ---------- 底色：远看是最新的一层；放大后格子压暗，改画同心环 ----------
  function colorOf(d) {
    if (busy) return EMPTY;
    const g = newestAt(state.turn)[d.i];
    return g < 0 ? EMPTY : rings() ? DARK : rgb(COLORS[g]);
  }
  // 同心环：每一层一个圆，最早的最大、画在最下面；半径 = R × √(这一层和更新的各层比例加总)，所以每一圈的面积 = 它的比例
  function ringLayer() {
    const t = state.turn, data = [], [[w, s], [e, n]] = map.getBounds().toArray();
    for (const d of hexes) {
      const [x, y] = d.at;
      if (x < w - .5 || x > e + .5 || y < s - .5 || y > n + .5) continue;
      const ls = layersAt(d.i, t);
      let left = ls.reduce((a, l) => a + l.v, 0);
      for (const l of ls) { data.push({ position: d.at, r: RING_R * Math.sqrt(left), g: l.g }); left -= l.v; }
    }
    return new deck.ScatterplotLayer({ id: 'rings', data, getPosition: d => d.position, getRadius: d => d.r, radiusUnits: 'meters',
      getFillColor: d => rgb(COLORS[d.g]), stroked: true, getLineColor: DARK, lineWidthUnits: 'pixels', getLineWidth: .8 });
  }
  // 证据（白雾）：最新的一层沿着传的那一层结构，在这个区、这个时代证据弱
  const fogAt = t => memo('f' + t, () => {
    const nw = newestAt(t), era = eraOf(yearOf(t));
    return hexes.filter(d => { const s = nw[d.i] >= 0 && srcOf(nw[d.i]); return s && levelOf(s.medium, world.region[d.i], era).evidence === 0; });
  });

  // ---------- 叠加（至多一种）：点了格子是回溯线；不然可以选证据（白雾）----------
  function overlayOf() {
    if (busy) return null;
    if (state.pin != null) {
      const t = state.turn, paths = layersAt(state.pin, t).map(({ g, v }) => {
        const s = srcOf(g), path = trace(concept(), state.pin, g).filter(p => p.turn <= t).map(p => grid.center(ids[p.cell]));
        return s && path.length ? { g, v, path: [s.position, ...path] } : null;
      }).filter(Boolean);
      return { id: 'trace', over: [
        new deck.PathLayer({ id: 'trace-back', data: paths, getPath: d => d.path, getColor: [10, 12, 16], getWidth: 7, widthUnits: 'pixels', jointRounded: true, capRounded: true }),
        new deck.PathLayer({ id: 'trace', data: paths, getPath: d => d.path, getColor: d => rgb(COLORS[d.g]), getWidth: 3.5, widthUnits: 'pixels', jointRounded: true, capRounded: true }),
        text('trace-label', paths.map(d => ({ position: d.path[Math.floor(d.path.length / 2)], text: `${nameOf(d.g)} ${pct(d.v)}` })), 13, { getColor: [255, 255, 255] })
      ] };
    }
    if (state.fog) return { id: 'fog', under: [new deck.H3HexagonLayer({
      id: 'fog', data: fogAt(state.turn), getHexagon: d => d.h3, extruded: false, highPrecision: false, coverage: 1.04, filled: true, stroked: false,
      getFillColor: [235, 240, 245, 120]
    })] };
    return null;
  }

  function render() {
    const key = [busy, state.turn, state.seed, rings()].join();
    const shown = busy ? [] : SRC.filter(s => s.turn <= state.turn);
    overlay.setProps({
      getCursor: ({ isHovering }) => isHovering ? 'pointer' : 'grab',
      onHover: hover,
      onClick: ({ object }) => { if (object?.meaning != null) return; state.pin = object ? object.i : null; card(); render(); },
      layers: stack({
        base: new deck.H3HexagonLayer({
          id: 'hex', data: hexes, getHexagon: d => d.h3, extruded: false, highPrecision: false, coverage: 1.04, filled: true, stroked: false,   // 不描边、低精度：播放时每帧只重算填色
          getFillColor: colorOf, pickable: true, updateTriggers: { getFillColor: key }
        }),
        overlay: overlayOf(),
        chrome: [
          !busy && rings() && ringLayer(),
          state.hover != null && lines('hovered', grid.outline(ids[state.hover], [ids[state.hover]]), [255, 255, 255], 2),
          state.pin != null && lines('pin-back', grid.outline(ids[state.pin], [ids[state.pin]]), [0, 0, 0], 7),
          state.pin != null && lines('pin', grid.outline(ids[state.pin], [ids[state.pin]]), [255, 214, 110], 3.5)
        ],
        labels: [
          text('places', PLACES, 13, { getColor: [255, 255, 255, 200], outlineWidth: 4 }),
          text('seas', SEAS, 14, { getColor: [120, 170, 220], fontWeight: 400, outlineWidth: 0 }),
          // 源头：菱形 + 名称和年份；从它的年份起一直画着
          new deck.IconLayer({ id: 'sources', data: shown, getPosition: d => d.position, getIcon: d => ({ url: DIAMOND(d.meaning), width: 64, height: 64, id: 'd' + d.meaning }),
            getSize: 28, sizeUnits: 'pixels', getPixelOffset: d => d.offset, pickable: true }),
          text('source-label', shown.map(d => ({ position: d.position, text: `${short(d)} ${yearText(d.year)}`, off: d.offset })), 12,
            { getPixelOffset: d => [0, d.off[0] > 0 ? 40 : 24], getColor: [255, 255, 255] })
        ]
      })
    });
  }
  let ringsOn = false;
  map.on('zoom', () => { if (rings() !== ringsOn) { ringsOn = rings(); render(); } });
  map.on('moveend', () => { if (rings()) render(); });

  // ---------- 悬停 ----------
  function hover({ object, x, y }) {
    const tip = $('tip');
    if (object?.meaning != null) {   // 源头菱形
      if (state.hover != null) { state.hover = null; render(); }
      tip.innerHTML = `<b>${esc(object.name)}</b><br>${yearText(object.year)} · ${esc(object.place[2])} → ${tag(object.meaning, nameOf(object.meaning))}<br>沿「${LAYERS[object.medium].name}」往外传<br><span class="note">证据${STRENGTH[object.evidence]}</span>`;
      tip.style.display = 'block';
      return placeTip(tip, x, y);
    }
    const i = object ? object.i : null;
    if (i !== state.hover) { state.hover = i; render(); }
    if (i == null || busy || phone.matches) return tip.style.display = 'none';
    const ls = layersAt(i, state.turn);
    tip.innerHTML = `<b>${turnText(state.turn)}</b><br>` + (ls.length ? `从外到内：${ls.map(l => tag(l.g, `${nameOf(l.g)} ${pct(l.v)}`)).join(' → ')}` : '这里的惩罚还没有意义') + '<br><span class="note">点一下看它们从哪里来</span>';
    tip.style.display = 'block';
    placeTip(tip, x, y);
  }

  // ---------- 图例 ----------
  function drawLegend() {
    const box = $('legend'), s = state.sums, has = new Set(SRC.map(x => x.meaning));
    box.innerHTML = `<h2>惩罚的谱系</h2>
      <p class="lead">${esc(K.lead)}（${K.ref}）</p>
      <h2 class="sub">源头（菱形）</h2>
      ${SRC.map(x => `<div class="grp src"><img src="${DIAMOND(x.meaning)}" alt=""><b>${esc(short(x))}</b><span>${yearText(x.year)} · ${esc(x.place[2])} → ${nameOf(x.meaning)}</span>
        <small>沿「${LAYERS[x.medium].name}」传 · 证据${STRENGTH[x.evidence]}</small></div>`).join('')}
      <h2 class="sub">意义</h2>
      ${K.meanings.map((m, g) => `<div class="grp">${sw(g)}<b>${m.name}</b>${has.has(g) ? '' : '<span>还没有够硬的源头，地图上暂时没有</span>'}<small>${esc(m.says)}（${m.ref}）</small></div>`).join('')}
      <h2 class="sub">怎么看</h2>
      <p class="key">远看：每格的颜色是<b>最新到达</b>的那一层。放大：每格画成同心环，<b>外圈最早、内圈最新</b>，每一圈的面积 = 它现在还占几成。旧的意义变少，但不会消失（§12–13）。</p>
      <div class="seg jumps" role="group" aria-label="跳到年份">${SNAPS.map(y => `<button data-jump="${y}" aria-pressed="${!busy && yearOf(state.turn) === yearOf(turnOf(y))}">${y < 0 ? `前 ${-y}` : y}</button>`).join('')}</div>
      <div class="seg"><button data-fog aria-pressed="${state.fog}">证据弱的地方蒙白雾</button></div>
      ${state.fog ? '<p class="key">白雾：最新那一层沿着传的那一层结构，在这里证据弱</p>' : ''}
      <h2 class="sub">跑 ${RUNS} 次，${turnText(TURNS)}</h2>
      ${s ? `<table class="sum"><tr class="big"><td>平均叠了</td><td><b data-kinds>${s.kinds.toFixed(2)}</b> 层</td></tr>
        <tr><td>混合程度</td><td><b data-mix>${pct(s.mix)}</b></td></tr>
        <tr><td>两层以上</td><td><b data-multi>${pct(s.multi)}</b> 的格子</td></tr>
        <tr><td>每次都一样</td><td><b data-settled>${pct(s.settled)}</b> 的格子</td></tr></table>
        <p class="key">源头的年份、地点固定，随机只剩「这一回合传不传到邻格」，所以 ${RUNS} 次几乎一样：图上的差异来自源头和结构层，不是偶然。</p>` : '<p class="note">推演中…</p>'}
      <p class="note">有史料的部分：源头的年份、地点；结构层的档次（通论层级，见 structure.js）。推测的部分：扩散和改写的速率、每回合几年（越近代越短）、高 / 中 / 低换成的数值（params.js 逐条写明）。地区边界粗略，地名只为认路。</p>`;
    box.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { if (busy) return; stop(); state.turn = turnOf(+b.dataset.jump); update(); });
    box.querySelector('[data-fog]').onclick = () => { state.fog = !state.fog; update(); };
    dock.draw();
  }
  function update() { drawLegend(); drawEra(); card(); render(); }

  // ---------- 时间轴：年份、播放、各意义的总比例随时间；菱形标出源头 ----------
  function drawEra(msg) {
    const box = $('era');
    if (msg) { box.innerHTML = `<div class="row"><b>${msg}</b></div>`; return; }
    const counts = concept().counts, t = state.turn;
    let base = new Array(TURNS + 1).fill(0);
    const poly = Array.from({ length: G }, (_, g) => {
      const lo = base, hi = base.map((v, x) => v + counts[x][g] / sp.N);
      base = hi;
      return `<polygon points="${[...hi.map((v, x) => `${x},${(1 - v) * 40}`), ...lo.map((v, x) => `${x},${(1 - v) * 40}`).reverse()].join(' ')}" fill="${COLORS[g]}"/>`;
    }).join('');
    box.innerHTML = `<div class="row"><button class="play" aria-label="${state.playing ? '暂停' : '播放'}">${state.playing ? '⏸' : '▶'}</button>
        <b>${turnText(t)}</b><span class="when">第 ${t} 回合</span></div>
      <div class="track"><svg viewBox="0 0 ${TURNS} 40" preserveAspectRatio="none" aria-hidden="true">${poly}
        <line x1="${t}" x2="${t}" y1="0" y2="40" stroke="#fff" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>
        <div class="enters">${SRC.map(s => `<i style="left:${s.turn / TURNS * 100}%"><img src="${DIAMOND(s.meaning)}" alt="">${esc(short(s))}</i>`).join('')}</div>
        <div class="years">${[0, 50, 100, 150].map(x => `<i style="left:${x / TURNS * 100}%">${yearText(yearOf(x))}</i>`).join('')}</div>
        <input type="range" min="0" max="${TURNS}" step="1" value="${t}" aria-label="回合"></div>`;
    box.querySelector('.play').onclick = () => state.playing ? stop() : play();
    box.querySelector('input').oninput = ev => { stop(); state.turn = +ev.target.value; drawEra(); card(); render(); };
  }
  function play() {
    stop();
    if (state.turn >= TURNS) state.turn = 0;
    state.playing = true;
    const step = () => {
      drawEra(); card(); render();
      if (state.turn >= TURNS) return stop();
      state.turn++;
      timer = setTimeout(step, 40);
    };
    step();
  }
  function stop() { clearTimeout(timer); if (state.playing) { state.playing = false; if (!busy) { drawEra(); drawLegend(); } } }

  // ---------- 点格子：这格有哪几层、各从哪个源头来、沿哪一层结构传 ----------
  const nearOf = i => { const [lng, lat] = grid.center(ids[i]); return PLACES.reduce((a, b) => (b.position[0] - lng) ** 2 + (b.position[1] - lat) ** 2 < (a.position[0] - lng) ** 2 + (a.position[1] - lat) ** 2 ? b : a).text; };
  const evidenceText = e => `<span class="ev ev${e}">证据${STRENGTH[e]}</span>`;
  function card() {
    const box = $('pin'), i = state.pin;
    if (i == null || busy) { box.style.display = 'none'; return dock.draw(); }
    const t = state.turn, W = 300, AH = 70, ls = layersAt(i, t), era = eraOf(yearOf(t)), region = world.region[i];
    const series = Array.from({ length: TURNS + 1 }, (_, x) => Array.from({ length: G }, (_, g) => concept().frames[x][i * G + g] / Q));
    const first = series.findIndex(v => v.some(x => x > 0));
    let base = new Array(TURNS + 1).fill(0);
    const poly = Array.from({ length: G }, (_, g) => {
      const lo = base, hi = base.map((v, x) => v + series[x][g]);
      base = hi;
      return `<polygon points="${[...hi.map((v, x) => `${x},${(1 - v) * AH}`), ...lo.map((v, x) => `${x},${(1 - v) * AH}`).reverse()].join(' ')}" fill="${COLORS[g]}"/>`;
    }).join('');
    const rows = ls.map((l, k) => {
      const s = srcOf(l.g), path = trace(concept(), i, l.g).filter(p => p.turn <= t), x = s && levelOf(s.medium, region, era);
      const how = !s ? '' : path.length ? `${turnText(s.turn)}从${esc(s.place[2])}（${esc(short(s))}）出来，经过 ${path.length} 格，${turnText(path.at(-1).turn)}到这里` : '刚传到这里，还不到一成';
      const via = x ? `沿「${LAYERS[s.medium].name}」传，${REGIONS[region].name}${ERAS[era].name}是「${MARK[x.mark]}」（${evidenceText(x.evidence)}）` : '';
      return `<li><b>${ls.length === 1 ? '只有一层' : k === 0 ? '外圈' : k === ls.length - 1 ? '内圈' : '中圈'}</b> ${tag(l.g, `${nameOf(l.g)} ${pct(l.v)}`)}：${how}${via ? `；${via}` : ''}</li>`;
    }).join('');
    let left = ls.reduce((a, l) => a + l.v, 0);
    const ring = `<svg class="ring" viewBox="-1 -1 2 2" width="60" height="60" aria-hidden="true">${ls.map(l => { const r = Math.sqrt(left) * .96; left -= l.v; return `<circle r="${r}" fill="${COLORS[l.g]}" stroke="#181d25" stroke-width=".03"/>`; }).join('')}</svg>`;
    const [lng, lat] = grid.center(ids[i]);
    box.innerHTML = `<button class="x" aria-label="关闭">✕</button>
      <h3>${nearOf(i)}一带的一格</h3><p class="note">北纬 ${lat.toFixed(1)}°、东经 ${lng.toFixed(1)}° · 结构层算${REGIONS[region].name}</p>
      <h4>${turnText(t)}</h4>
      ${ls.length ? `<div class="layers">${ring}<ul class="why">${rows}</ul></div><p class="note">地图上的线：各层从菱形一格一格传到这里的路。</p>` : '<p>这里的惩罚还没有意义</p>'}
      <h4>比例怎么变</h4>
      <svg class="flow" viewBox="0 0 ${TURNS} ${AH}" preserveAspectRatio="none" width="${W}" height="${AH}" aria-label="这一格各意义的比例随时间变化">
        ${first < 0 ? '' : poly}
        <line x1="${t}" x2="${t}" y1="0" y2="${AH}" stroke="#fff" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>
      <div class="axis"><span>${yearText(yearOf(0))}</span><span>${first > 0 ? `${turnText(first)}才有；` : ''}旧意义变少但不归零</span><span>${yearOf(TURNS)}</span></div>`;
    if (box.style.display !== 'block' && phone.matches) Object.assign(dock, { tab: 'pin', open: true });   // 窄屏：点了格子就翻到这一页
    box.style.display = 'block';
    box.querySelector('.x').onclick = () => { state.pin = null; card(); render(); };
    dock.draw();
  }
  const pinned = () => $('pin').style.display === 'block';
  const dock = createDock(phone, {
    tabs: () => [['legend', '惩罚'], ...pinned() ? [['pin', '这一格']] : []],
    settle: d => { if (d.tab === 'pin' && !pinned()) d.tab = 'legend'; }
  });

  $('events').style.display = 'none';
  ringsOn = rings();
  drawLegend(); render();
  runAll();
  window.__sim = { map, state, grid, roomy, rings, layersAt: (i, t = state.turn) => layersAt(i, t), sources: SRC, turnOf };
}
