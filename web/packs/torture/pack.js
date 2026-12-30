// 观测内容包：欧洲各邦废除司法酷刑的记录（约 1700–1850 年）。只放观测，不跑模型。
// 底图是约 1783 年的邦国（pipeline/torture.py 从 historical-basemaps 转成格子归属）；时间轴控制年份，各邦按到那一年为止最近的一条记录上色，
// 思想源头画成菱形。数据：data/observations.js（记录）、data/sources.js（思想源头）、data/states.json（邦国与边界）。
import { makeGrid } from '../../engine/grid.js';
import { stack } from '../../engine/stack.js';
import { $, esc, createDock } from '../../engine/view.js';
import { OBSERVATIONS } from './data/observations.js';
import { SOURCES } from './data/sources.js';
import { STAGES, stageAt, conflictAt, rowsOf, problems } from './observed.js';

export const title = '废除酷刑 · 观测';
export const map = {
  home: { desk: [[-10, 35], [32, 60]], phone: [[-9, 37], [30, 58]] },
  padding: { left: 300, right: 300, top: 120, bottom: 20 }, zoom: [2.5, 9], basemap: 'data/land.json'
};
export const data = ['cells', 'states'];

export const YEARS = [1640, 1860];   // 涵盖记录里最早（1640）和最晚（1859）的年份
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const NONE = [44, 49, 57], BLANK = [64, 71, 82];   // 图上没有归属的格子；有邦国但还没有记录
const STRENGTH = ['弱', '中', '强'];
const DIAMOND = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><path d="M32 5L59 32L32 59L5 32Z" fill="#fff" stroke="#111" stroke-width="5" stroke-linejoin="round"/></svg>');
const sw = c => `<i class="sw" style="background:${c}"></i>`;
const HATCH = [14, 17, 22, 235];   // 斜纹：记录冲突
const HATCH_DOT = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><clipPath id="c"><circle cx="12" cy="12" r="11"/></clipPath><g clip-path="url(#c)" stroke="#0e1116" stroke-width="2.2"><path d="M-4 16L16 -4M2 22L22 2M8 28L28 8"/></g></svg>');
// 一格里的斜纹：三条平行的短线（往右上 45°），落在格子的内切圆里（res 4 约 19 公里）
function hatchOf([lng, lat]) {
  const R = .16, k = 1 / Math.cos(lat * Math.PI / 180), u = Math.SQRT1_2;
  return [-.5, 0, .5].map(o => {
    const h = R * Math.sqrt(1 - o * o), cx = lng - o * R * u * k, cy = lat + o * R * u;
    return [[cx - h * u * k, cy - h * u], [cx + h * u * k, cy + h * u]];
  });
}

export function start(view, [{ cells: ids }, { states, state, source, drop }]) {
  const { map, overlay, phone, lines, text, placeTip } = view;
  const grid = makeGrid(ids.map((h3, i) => ({ h3, state: state[i] })), { levels: ['state'] });
  const hexes = ids.map((h3, i) => ({ h3, i, s: state[i] }));
  const hatches = states.map((_, k) => hexes.filter(d => d.s === k).flatMap(d => hatchOf(grid.center(d.h3))));
  const byId = new Map(states.map((s, k) => [s.id, k]));
  const bad = problems(OBSERVATIONS, byId);
  const rows = rowsOf(OBSERVATIONS.filter((_, k) => !bad.some(b => b.row === k)), byId, states.length);
  const points = states.map((s, k) => ({ ...s, k, position: s.at })).filter(s => s.mode === 'point');
  const names = states.map((s, k) => ({ k, position: s.at, text: s.name.replace(/（.*）/, ''), size: s.cells }))
    .filter(d => states[d.k].mode === 'area' && d.size >= 20);
  const src = SOURCES.map(s => ({ ...s, position: [s.place[1], s.place[0]] }));
  const st = { year: YEARS[0], pin: null, hover: null, playing: false };
  let timer = 0;
  $('title').querySelector('p').textContent = `约 1783 年的邦国 · ${states.length} 个 · ${OBSERVATIONS.length} 条记录`;
  $('credit').querySelector('div').innerHTML = `底图：<a href="https://www.naturalearthdata.com/">Natural Earth</a>（公有领域）· 邦国边界：<a href="${source.url}">${esc(source.name)}</a>（${esc(source.author)}，${source.license}），按对照表修正 · 格子：H3 res 4`;

  const stages = () => states.map((_, k) => stageAt(rows[k], st.year));
  const conflicts = () => states.map((_, k) => conflictAt(rows[k], st.year));
  let now = stages(), clash = conflicts();
  const clashText = c => `记录冲突：${c.high.year} 年「${STAGES[c.high.stage].name}」，${c.low.year} 年却是「${STAGES[c.low.stage].name}」`;
  const colorOf = d => d.s < 0 ? NONE : now[d.s] ? rgb(STAGES[now[d.s]].color) : BLANK;

  function render() {
    const shown = src.filter(s => s.year <= st.year), pin = st.pin, hov = st.hover;
    const area = k => k != null && states[k].mode === 'area';
    overlay.setProps({
      getCursor: ({ isHovering }) => isHovering ? 'pointer' : 'grab',
      onHover: hover,
      onClick: ({ object }) => { if (object?.why) return; st.pin = object ? object.k ?? (object.s >= 0 ? object.s : null) : null; card(); render(); },
      layers: stack({
        base: new deck.H3HexagonLayer({
          id: 'hex', data: hexes, getHexagon: d => d.h3, extruded: false, highPrecision: false, coverage: 1.04, filled: true, stroked: false,
          getFillColor: colorOf, pickable: true, updateTriggers: { getFillColor: [st.year, OBSERVATIONS.length] }
        }),
        chrome: [
          lines('borders', grid.boundaries[0], [14, 17, 22], 1.2),
          area(hov) && lines('hovered', grid.outline('s' + hov, c => c.state === hov), [255, 255, 255], 2),
          area(pin) && lines('pin-back', grid.outline('s' + pin, c => c.state === pin), [0, 0, 0], 6),
          area(pin) && lines('pin', grid.outline('s' + pin, c => c.state === pin), [255, 214, 110], 3),
          // 斜纹：记录冲突（颜色照样按最近一条）
          new deck.PathLayer({ id: 'hatch', data: states.flatMap((s, k) => clash[k] && s.mode === 'area' ? hatches[k] : []), getPath: d => d, getColor: HATCH,
            widthUnits: 'pixels', getWidth: 1.4, widthMinPixels: 1, capRounded: true }),
          // 首都落点：图上分不开或太小、一格都分不到的邦国
          new deck.ScatterplotLayer({ id: 'points', data: points, getPosition: d => d.position, getRadius: d => d.k === pin ? 8 : 6, radiusUnits: 'pixels',
            getFillColor: d => now[d.k] ? rgb(STAGES[now[d.k]].color) : BLANK, stroked: true, getLineColor: d => d.k === pin ? [255, 214, 110] : [14, 17, 22],
            lineWidthUnits: 'pixels', getLineWidth: d => d.k === pin ? 3 : 1.5, pickable: true, updateTriggers: { getFillColor: st.year, getRadius: pin, getLineColor: pin, getLineWidth: pin } }),
          new deck.IconLayer({ id: 'point-hatch', data: points.filter(d => clash[d.k]), getPosition: d => d.position, getIcon: () => ({ url: HATCH_DOT, width: 24, height: 24, id: 'hatch' }),
            getSize: d => d.k === pin ? 16 : 12, sizeUnits: 'pixels', updateTriggers: { getSize: pin } })
        ],
        labels: [
          text('names', view.uncrowded(names.sort((a, b) => b.size - a.size), 70), 12, { getColor: [255, 255, 255, 210], outlineWidth: 4 }),
          new deck.IconLayer({ id: 'sources', data: shown, getPosition: d => d.position, getIcon: () => ({ url: DIAMOND, width: 64, height: 64, id: 'diamond' }),
            getSize: 24, sizeUnits: 'pixels', pickable: true }),
          text('source-label', shown.map(d => ({ position: d.position, text: `${d.name.replace(/《.*》/, '')} ${d.year}` })), 12, { getPixelOffset: [15, 0], getTextAnchor: 'start' })
        ]
      })
    });
  }
  map.on('moveend', render);

  function hover({ object, x, y }) {
    const tip = $('tip');
    if (object?.why) {   // 菱形
      if (st.hover != null) { st.hover = null; render(); }
      tip.innerHTML = `<b>${esc(object.name)}</b><br>${object.year} 年 · ${esc(object.place[2])}<br>${esc(object.why)}<br><span class="note">证据${STRENGTH[object.evidence]}</span>`;
      tip.style.display = 'block';
      return placeTip(tip, x, y);
    }
    const k = object ? object.k ?? (object.s >= 0 ? object.s : null) : null;
    if (k !== st.hover) { st.hover = k; render(); }
    if (phone.matches || !object) return tip.style.display = 'none';
    if (k == null) { tip.innerHTML = '图上没有归属（原始边界没有画到这里）'; tip.style.display = 'block'; return placeTip(tip, x, y); }
    const s = states[k], g = now[k];
    tip.innerHTML = `<b>${esc(s.name)}</b>${s.mode === 'point' ? '<span class="note">（首都落点）</span>' : ''}<br>${st.year} 年：${g ? `${sw(STAGES[g].color)}${STAGES[g].name}` : '还没有记录'}${clash[k] ? `<br><span class="note">${clashText(clash[k])}</span>` : ''}<br><span class="note">共 ${rows[k].length} 条记录，点一下看</span>`;
    tip.style.display = 'block';
    placeTip(tip, x, y);
  }

  // ---------- 图例 ----------
  function drawLegend() {
    const box = $('legend'), count = Object.fromEntries(Object.keys(STAGES).map(g => [g, now.filter(x => x === g).length]));
    const fixed = states.filter(s => s.note);
    box.innerHTML = `<h2>废除司法酷刑</h2>
      <p class="lead">只放观测，不跑模型：地图上画出来的全是记录，没有推测的参数。</p>
      <h2 class="sub">${st.year} 年，各邦到这一年为止最近的一条记录</h2>
      ${Object.entries(STAGES).map(([g, s]) => `<div class="grp">${sw(s.color)}<b>${s.name}</b><span data-count="${g}">${count[g]} 邦</span><small>${esc(s.says)}</small></div>`).join('')}
      <div class="grp"><i class="sw hatch"></i><b>记录冲突</b><span data-count="conflict">${clash.filter(Boolean).length} 邦</span><small>后一条的阶段低于前一条（例如先「正式」后「部分」）：颜色照样按最近一条，加斜纹，不画成倒退，也不裁决哪条对</small></div>
      <div class="grp">${sw(`rgb(${BLANK})`)}<b>还没有记录</b><span>${now.filter(x => !x).length} 邦</span></div>
      <div class="grp">${sw(`rgb(${NONE})`)}<b>图上没有归属</b><small>原始边界没有画到的地方（撒哈拉、叙利亚沙漠和几个小岛）</small></div>
      <p class="key">圆点：图上分不开、或小到一格都分不到的邦国，画在首都（或区块里）。菱形：思想源头，到它的年份才出现。</p>
      ${OBSERVATIONS.length ? '' : '<p class="empty">还没有观测数据。格式见 <code>data/observations.js</code>。</p>'}
      ${bad.length ? `<p class="empty">有 ${bad.length} 条记录格式不对，没有画上：${bad.slice(0, 3).map(b => `第 ${b.row + 1} 条${esc(b.why)}`).join('；')}</p>` : ''}
      <h2 class="sub">思想源头</h2>
      ${src.map(s => `<div class="grp src"><img src="${DIAMOND}" alt=""><b>${esc(s.name)}</b><span>${s.year} · ${esc(s.place[2])}</span></div>`).join('')}
      <details class="fixes"><summary>边界按对照表修正了 ${fixed.length + Object.keys(drop).length} 处</summary><ul>
        ${fixed.map(s => `<li><b>${esc(s.name)}</b>：${esc(s.note)}</li>`).join('')}
        ${Object.entries(drop).map(([k, v]) => `<li><b>${esc(k)}</b>：${esc(v)}</li>`).join('')}</ul></details>
      <p class="note">同一个邦有几条记录（不同阶段、不同出处、年份冲突）时，颜色取到这一年为止年份最近的那一条，同一年按「正式 › 实际停用 › 部分」；后一条比前一条低就加斜纹。这只是画法，不是裁决哪条对。点一个邦看全部记录。</p>`;
    dock.draw();
  }

  // ---------- 时间轴 ----------
  function drawEra() {
    const box = $('era'), [a, b] = YEARS, at = y => (y - a) / (b - a) * 100;
    const marks = [...new Set(OBSERVATIONS.map(o => o.year))].filter(y => y >= a && y <= b);
    box.innerHTML = `<div class="row"><button class="play" aria-label="${st.playing ? '暂停' : '播放'}">${st.playing ? '⏸' : '▶'}</button>
        <b>${st.year} 年</b><span class="when">${Object.entries(STAGES).map(([g, s]) => `${sw(s.color)}${now.filter(x => x === g).length}`).join(' ')}</span></div>
      <div class="track"><div class="ticks">${marks.map(y => `<i style="left:${at(y)}%"></i>`).join('')}</div>
        <div class="enters">${src.map(s => `<i style="left:${at(s.year)}%"><img src="${DIAMOND}" alt="">${esc(s.name.replace(/《.*》/, ''))}</i>`).join('')}</div>
        <input type="range" min="${a}" max="${b}" step="1" value="${st.year}" aria-label="年份">
        <div class="years"><i style="left:0">${a}</i><i style="left:50%">${(a + b) / 2}</i><i style="left:100%">${b}</i></div></div>`;
    box.querySelector('.play').onclick = () => st.playing ? stop() : play();
    box.querySelector('input').oninput = ev => { stop(); go(+ev.target.value); };
  }
  function go(year) { st.year = year; now = stages(); clash = conflicts(); $('tip').style.display = 'none'; drawEra(); drawLegend(); card(); render(); }
  function play() {
    stop();
    if (st.year >= YEARS[1]) st.year = YEARS[0];
    st.playing = true;
    const step = () => { go(st.year); if (st.year >= YEARS[1]) return stop(); st.year++; timer = setTimeout(step, 80); };
    step();
  }
  function stop() { clearTimeout(timer); if (st.playing) { st.playing = false; drawEra(); } }

  // ---------- 点一个邦：全部记录 ----------
  function card() {
    const box = $('pin'), k = st.pin;
    if (k == null) { box.style.display = 'none'; return dock.draw(); }
    const s = states[k], list = rows[k], g = now[k];
    box.innerHTML = `<button class="x" aria-label="关闭">✕</button>
      <h3>${esc(s.name)}</h3>
      <p class="note">${s.mode === 'point' ? `首都落点${s.city ? `（${esc(s.city)}）` : ''}` : `图上 ${s.cells} 格`}${s.parts?.length ? ` · 原始档：${s.parts.map(esc).join('、')}` : ''}</p>
      ${s.note ? `<p class="note">对照表：${esc(s.note)}</p>` : ''}
      <h4>${st.year} 年</h4><p>${g ? `${sw(STAGES[g].color)}${STAGES[g].name}` : '还没有记录'}</p>${clash[k] ? `<p class="clash"><i class="sw hatch"></i>${clashText(clash[k])}；颜色按最近一条，不裁决哪条对</p>` : ''}
      <h4>全部记录（${list.length} 条）</h4>
      ${list.length ? `<ol class="obs">${list.map(o => `<li class="${o.year <= st.year ? '' : 'later'}">${sw(STAGES[o.stage].color)}<b>${o.year}</b> ${STAGES[o.stage].name}
        <span class="ev ev${o.evidence}">证据${STRENGTH[o.evidence]}</span><br><small>${esc(o.source)}${o.note ? `；${esc(o.note)}` : ''}</small></li>`).join('')}</ol>` : '<p class="note">还没有记录</p>'}`;
    if (box.style.display !== 'block' && phone.matches) Object.assign(dock, { tab: 'pin', open: true });
    box.style.display = 'block';
    box.querySelector('.x').onclick = () => { st.pin = null; card(); render(); };
    dock.draw();
  }
  const pinned = () => $('pin').style.display === 'block';
  const dock = createDock(phone, {
    tabs: () => [['legend', '图例'], ...pinned() ? [['pin', '这一邦']] : []],
    settle: d => { if (d.tab === 'pin' && !pinned()) d.tab = 'legend'; }
  });

  $('events').style.display = 'none';
  go(YEARS[0]);
  window.__sim = { map, st, go, states, rows, grid };
}
