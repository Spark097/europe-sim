// 界面检查：开真的浏览器走一遍主要操作，并用另写的算法核对地图上的数字。约半分钟。
//   node checks/ui_test.mjs [网址] [截图目录] [--only=组名,组名]
// 不给网址就检查本地的 web/；截图默认放 checks/shots/（不进 git），跑完要自己看一遍。
// 需要 Playwright 和 Chromium：npm i -g playwright && npx playwright install chromium
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
let playwright;
try { playwright = createRequire(import.meta.url)('playwright'); }
catch { playwright = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); }
const { chromium, devices } = playwright;

const args = process.argv.slice(2).filter(a => !a.startsWith('--')), only = process.argv.find(a => a.startsWith('--only='))?.slice(7).split(',');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = args[0] ? null : createServer((q, s) => {
  const path = new URL(q.url, 'http://x').pathname;
  try {
    const body = readFileSync(root + 'web' + (path === '/' ? '/index.html' : path));
    s.writeHead(200, { 'content-type': TYPE[extname(path)] || (path === '/' ? 'text/html' : 'application/octet-stream') }).end(body);
  } catch { s.writeHead(path === '/favicon.ico' ? 204 : 404).end(); }
});
if (server) await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = args[0] || `http://127.0.0.1:${server.address().port}/`;
const shots = (args[1] || root + 'checks/shots').replace(/\/$/, '') + '/';
mkdirSync(shots, { recursive: true });

const errors = [];
let passed = 0;
const ok = (good, what) => good ? passed++ : errors.push(what);

// ---------- 浏览器 ----------
const browser = await chromium.launch();
async function open(options, hash = '', setup = async () => {}) {
  const page = await (await browser.newContext(options)).newPage();
  await setup(page);
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => errors.push('网页报错：' + e.message));
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall|WebGL/.test(m.text()) && errors.push('控制台：' + m.text()));
  page.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.goto(url + hash);
  await page.waitForSelector('#legend h2', { state: 'attached' });
  await page.waitForTimeout(2000);
  return page;
}
const desk = { viewport: { width: 1280, height: 860 } };
const state = (p, k) => p.evaluate(k => window.__sim.state[k], k);
// 经纬度 → 页面上的坐标（map.project 给的是相对地图容器的坐标；手机上地图上方还有一栏）
const point = (p, at) => p.evaluate(at => { const q = window.__sim.map.project(at), r = window.__sim.map.getContainer().getBoundingClientRect(); return [q.x + r.left, q.y + r.top]; }, at);
const fly = async (p, center, zoom) => { await p.evaluate(o => window.__sim.map.jumpTo(o), { center, zoom }); await p.waitForTimeout(1000); };
const clickAt = async (p, at) => { await p.mouse.click(...await point(p, at)); await p.waitForTimeout(1300); };
const shot = (p, name) => p.screenshot({ path: `${shots}${name}.png` });
const clean = async (p, where) => ok(!/NaN|undefined|\bnull\b/.test(await p.innerText('body')), where + '：画面上出现 NaN / undefined / null');
const pick = async (p, attr, value) => { await p.click(`#legend [data-${attr}="${value}"]`); await p.waitForTimeout(250); };

// ---------- 另写一遍：面板上的数字要和直接跑规则的结果一致 ----------
globalThis.h3 = createRequire(import.meta.url)('../web/vendor/h3-js.umd.js');
const { makeGrid } = await import('../web/engine/grid.js');
const S = await import('../web/engine/sim.js'), R = await import('../web/packs/punish/rule.js'), ST = await import('../web/packs/punish/structure.js');
const eu = JSON.parse(readFileSync(root + 'web/packs/punish/data/cells.json'));
const sp = S.space(eu.cells, R.links(makeGrid(eu.cells.map(h3 => ({ h3 }))), eu.sea)), world = ST.makeWorld(eu.cells);
const lasts = {};
const lastOf = together => lasts[together] ??= Array.from({ length: R.RUNS }, (_, k) => R.simulate({ space: sp, world, together, seed: 1 + k, frames: false }));
// 不用 rule 的 summary()：自己从每次最后一帧数叠了几种、混合程度、两种以上、每次都一样、最高最多
const expect = (together, c = 0) => {
  const won = [0, 0, 0, 0], runs = lastOf(together);
  let K = 0, M = 0, X = 0, n = 0, same = 0, m = 0;
  for (let i = 0; i < sp.N; i++) {
    const k = [0, 0, 0, 0];
    let x = 0;
    for (const r of runs) { const a = r.concepts[c].frames.at(-1), v = [0, 1, 2, 3].map(g => a[i * 4 + g]); if (v.some(Boolean)) { k[v.indexOf(Math.max(...v))]++; x++; } }
    if (x) { m++; same += Math.max(...k) / x >= .8; }
  }
  for (let k = 0; k < R.RUNS; k++) {
    const a = runs[k].concepts[c].frames.at(-1), tops = [0, 0, 0, 0];
    for (let i = 0; i < sp.N; i++) {
      const v = [0, 1, 2, 3].map(g => a[i * 4 + g]), tot = v[0] + v[1] + v[2] + v[3];
      if (!tot) continue;
      const kinds = v.filter(x => x / tot >= .1).length;
      K += kinds; X += kinds >= 2; n++;
      M += (1 - v.reduce((s, x) => s + (x / tot) ** 2, 0)) / .75;
      tops[v.indexOf(Math.max(...v))]++;
    }
    const best = Math.max(...tops);
    tops.forEach((c, g) => c === best && won[g]++);
  }
  return { won: won.join(), kinds: (K / n).toFixed(2), mix: Math.round(M / n * 100) + '%', multi: Math.round(X / n * 100) + '%', settled: Math.round(same / m * 100) + '%' };
};
const shown = p => p.evaluate(() => [...document.querySelectorAll('#legend .sum [data-won]')].map((e, k) => {
  const q = a => document.querySelectorAll(`#legend .sum [data-${a}]`)[k].textContent;
  return { won: e.dataset.won, kinds: q('kinds'), mix: q('mix'), multi: q('multi'), settled: q('settled') };
}));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const checks = {
  // 30 次跑完：胜场和另算的一致；三种叠加、合起来看、点一格、换顺序
  async 惩罚() {
    const p = await open(desk);
    // 两种出场设定并排：先后 | 同时，数字和另算的一致
    await p.waitForFunction(() => document.querySelectorAll('#legend .sum [data-won]').length === 2, null, { timeout: 90000 });
    const got = await shown(p), want = [expect(false), expect(true)];
    ok(same(got, want), `面板应是 ${JSON.stringify(want)}，画面上是 ${JSON.stringify(got)}`);
    const first = await p.evaluate(() => document.querySelector('#legend .sum tr.big').getBoundingClientRect().top < document.querySelector('#legend .sum tr.minor').getBoundingClientRect().top);
    ok(first, '「叠了几种」应排在「最高最多」前面');
    // 等第一次推演放完，停在最后一回合
    ok(await p.waitForFunction(() => /第 150 回合/.test(document.getElementById('era').innerText) && !/⏸/.test(document.getElementById('era').innerText), null, { timeout: 30000 }).then(() => true, () => false), '播放完应停在第 150 回合');
    for (const v of ['starts', 'events', 'fog', '', 'mix']) { await pick(p, 'show', v); await clean(p, '叠加 ' + (v || '无')); await shot(p, 'punish-' + (v || 'plain')); }
    // 事件：悬停看名称
    await pick(p, 'show', 'events');
    await p.mouse.move(...await point(p, [11.34, 44.49]));
    await p.waitForTimeout(500);
    ok(/博洛尼亚/.test(await p.innerText('#tip')), '悬停在博洛尼亚的事件上应看到名称');
    await pick(p, 'show', 'mix');
    // 混合程度在中途（第 60 回合）：有的格子还是纯色，有的已经混了
    await p.evaluate(() => { const i = document.querySelector('#era input'); i.value = 60; i.dispatchEvent(new Event('input')); });
    await p.waitForTimeout(800);
    ok(/第 60 回合/.test(await p.innerText('#era')) && /280 年/.test(await p.innerText('#era')), '拉时间轴应到第 60 回合（280 年）');
    await shot(p, 'punish-mix-60');
    await clickAt(p, [12.5, 42.2]);   // 罗马附近：第 60 回合债权人已经到了
    ok(await p.locator('#pin .hit').count() === 30, '点一格应列出 30 次的经过');
    ok(await p.locator('#pin .flow polygon').count() === 4, '点一格应画出四种意义的比例随回合变化');
    ok(await p.locator('#pin ul.why li').count() >= 2, '点一格应说明为什么是这个意思（推力从哪里来、怎么传来）');
    await p.click('#pin [data-trace]');
    await p.waitForTimeout(500);
    ok(await state(p, 'show') === 'trace', '点「在地图上画出」应换成回溯叠加');
    await clean(p, '回溯');
    await shot(p, 'punish-trace');
    await p.locator('#pin .hit').nth(3).click();
    await p.waitForTimeout(400);
    ok(/第 4 次推演/.test(await p.innerText('#era')), '点经过图的第 4 行应换到第 4 次推演');
    await shot(p, 'punish-card');
    await pick(p, 'all', '1');
    await clean(p, '合起来');
    await shot(p, 'punish-all');
    // 点格子：惩罚透镜里看得到跨概念规则
    ok(await p.locator('#pin .cross').count() === 1, '惩罚透镜里点格子应看到跨概念规则');
    // 换到「罪责」透镜：数字和另算的一致；换到「力量」透镜
    await pick(p, 'lens', 'guilt');
    const want1 = [expect(false, 1), expect(true, 1)];
    ok(same(await shown(p), want1), `罪责应是 ${JSON.stringify(want1)}，画面上是 ${JSON.stringify(await shown(p))}`);
    await clean(p, '罪责');
    await shot(p, 'guilt');
    await pick(p, 'lens', 'secular');
    const want2 = [expect(false, 2), expect(true, 2)];
    ok(same(await shown(p), want2), `世俗应是 ${JSON.stringify(want2)}，画面上是 ${JSON.stringify(await shown(p))}`);
    await clean(p, '世俗');
    await shot(p, 'secular');
    await pick(p, 'lens', 'power');
    ok(await p.locator('#legend .sum [data-power]').count() === 8, '力量透镜应列出四个群体 × 两种设定');
    await clean(p, '力量');
    await shot(p, 'power');
    await pick(p, 'lens', 'punish');
    await pick(p, 'together', 'true');
    await p.waitForFunction(() => /同时出场：每一条/.test(document.querySelector('#legend').innerText), null, { timeout: 60000 });
    ok(same(await shown(p), want), '换到同时出场后，并排的数字不该变');
    await clean(p, '同时出场');
    await shot(p, 'punish-together');
  },
  // 废除酷刑（观测）：换上测试用的记录（假的，只为检查画法），拖时间轴看上色、点邦看记录、菱形
  async 酷刑() {
    const fake = `export const OBSERVATIONS = [
      { state: 'france', year: 1780, stage: 'partial', source: '测试用', evidence: 1 },
      { state: 'france', year: 1788, stage: 'formal', source: '测试用', evidence: 2 },
      { state: 'prussia', year: 1754, stage: 'formal', source: '测试用', evidence: 2 },
      { state: 'prussia', year: 1754, stage: 'actual', source: '测试用（同年冲突）', evidence: 0 },
      { state: 'hungary', year: 1776, stage: 'actual', source: '测试用', evidence: 1 },
      { state: 'nowhere', year: 1800, stage: 'formal', source: '测试用', evidence: 1 }
    ];`;
    const p = await open(desk, '?pack=torture', page => page.route('**/packs/torture/data/observations.js', r => r.fulfill({ contentType: 'text/javascript', body: fake })));
    const go = y => p.evaluate(y => window.__sim.go(y), y).then(() => p.waitForTimeout(400));
    ok(/1640 年/.test(await p.innerText('#era')), '一开始应在 1640 年');
    ok(/1 条记录格式不对/.test(await p.innerText('#legend')), '没有这个邦国的那一条应列为格式不对');
    await go(1785);
    const count = g => p.evaluate(g => document.querySelector(`#legend [data-count="${g}"]`).textContent, g);
    ok(await count('partial') === '1 邦' && await count('formal') === '1 邦' && await count('actual') === '1 邦', `1785 年应是部分 1、正式 1（普鲁士同年取正式）、实际停用 1，画面上是 ${await count('partial')} / ${await count('formal')} / ${await count('actual')}`);
    ok(await p.evaluate(() => [...document.querySelectorAll('#era .enters i')].map(i => i.textContent).join('|')) === '托马修斯|贝卡里亚|索嫩费尔斯', '时间轴上应标出三个思想源头');
    await clean(p, '酷刑 1785');
    await shot(p, 'torture-1785');
    // 悬停在米兰的菱形上
    await p.mouse.move(...await point(p, [9.19, 45.46]));
    await p.waitForTimeout(500);
    ok(/贝卡里亚/.test(await p.innerText('#tip')), '悬停在米兰的菱形上应看到贝卡里亚');
    // 点法兰西：两条记录，1788 年那条还没到
    await clickAt(p, [2.4, 46.8]);
    ok(/法兰西/.test(await p.innerText('#pin')) && await p.locator('#pin ol.obs li').count() === 2 && await p.locator('#pin ol.obs li.later').count() === 1, '点法兰西应列出两条记录，1788 年那条变淡');
    await shot(p, 'torture-card');
    // 点匈牙利的首都落点
    await clickAt(p, [17.11, 48.14]);
    ok(/匈牙利/.test(await p.innerText('#pin')) && /首都落点/.test(await p.innerText('#pin')), '点普雷斯堡的圆点应看到匈牙利（首都落点）');
    await go(1850);
    ok(await count('formal') === '2 邦', '1850 年法兰西、普鲁士都是正式');
    await clean(p, '酷刑 1850');
    await shot(p, 'torture-1850');
    // 播放：从 1850 走到 1860 停下
    await go(1850);
    await p.click('#era .play');
    ok(await p.waitForFunction(() => /1860 年/.test(document.getElementById('era').innerText) && !/⏸/.test(document.getElementById('era').innerText), null, { timeout: 30000 }).then(() => true, () => false), '播放应走到 1860 年停下');
    // 真的 observations.js：每条都画得上，几个年份看一遍
    const { OBSERVATIONS } = await import('../web/packs/torture/data/observations.js');
    const q = await open(desk, '?pack=torture');
    ok(new RegExp(`${OBSERVATIONS.length} 条记录`).test(await q.innerText('#title')) && !/格式不对|还没有观测数据/.test(await q.innerText('#legend')), '真的记录应全部画上');
    for (const y of [1700, 1776, 1790, 1860]) {
      await q.evaluate(y => window.__sim.go(y), y); await q.waitForTimeout(400);
      await clean(q, `酷刑 ${y}`);
      await shot(q, `torture-real-${y}`);
    }
    // 记录冲突：瑞典 1722 正式、1734 部分，1734 年起加斜纹
    const clash = y => q.evaluate(y => { window.__sim.go(y); return document.querySelector('#legend [data-count="conflict"]').textContent; }, y);
    ok(await clash(1730) === '0 邦' && await clash(1765) === '1 邦', `瑞典 1734 年起应标成记录冲突，1730 年 ${await clash(1730)}、1765 年 ${await clash(1765)}`);
    await q.waitForTimeout(400);
    await shot(q, 'torture-real-1765');
    await clickAt(q, [16, 60]);
    ok(/瑞典/.test(await q.innerText('#pin')) && /记录冲突：1722 年「正式」，1734 年却是「部分」/.test(await q.innerText('#pin')), '点瑞典应说明记录冲突');
    await fly(q, [15, 60], 5.5);
    await shot(q, 'torture-real-hatch-zoom');
    await q.evaluate(() => window.__sim.map.jumpTo({ center: [11, 47.5], zoom: 3.6 })); await q.waitForTimeout(800);
    await q.evaluate(() => window.__sim.go(1860)); await q.waitForTimeout(400);
    await clickAt(q, [13, 52.5]);
    ok(/普鲁士/.test(await q.innerText('#pin')) && await q.locator('#pin ol.obs li').count() === 3, '点普鲁士应列出三条记录');
    await shot(q, 'torture-real-card');
    // 差值：选说法、各档加起来等于有观测年份的邦、点普鲁士看猜的年份
    await q.click('#legend [data-view=diff]'); await q.waitForTimeout(600);
    const bins = await q.evaluate(() => [...document.querySelectorAll('#legend [data-count^=bin]')].reduce((s, e) => s + parseInt(e.textContent), 0));
    const nObs = await q.evaluate(() => window.__sim.obs.filter(y => y != null).length);
    ok(bins === nObs && nObs > 20, `差值各档应加起来等于有观测年份的邦（${bins} / ${nObs}）`);
    ok(/猜 \d{4} 年/.test(await q.innerText('#pin')) && /观测 1740 年/.test(await q.innerText('#pin')), '差值：普鲁士的卡片应写出猜的和观测的年份');
    await q.click('#legend tr[data-story=protestant]'); await q.waitForTimeout(600);
    ok(/新教说/.test(await q.innerText('#legend h2.sub:last-of-type')) && /新教/.test(await q.innerText('#pin')), '差值：换成新教说');
    await shot(q, 'torture-diff');
    await q.click('#legend [data-view=obs]'); await q.waitForTimeout(400);
    ok(/1860 年/.test(await q.innerText('#pin')), '回到记录，卡片应照常写这一年');
    const ph = await open({ ...devices['iPhone 13'] }, '?pack=torture', page => page.route('**/packs/torture/data/observations.js', r => r.fulfill({ contentType: 'text/javascript', body: fake })));
    ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '酷刑：手机画面横向溢出');
    await ph.evaluate(() => window.__sim.go(1790)); await ph.waitForTimeout(400);
    await shot(ph, 'torture-phone');
    const real = await open({ ...devices['iPhone 13'] }, '?pack=torture');
    await real.evaluate(() => window.__sim.go(1790)); await real.waitForTimeout(400);
    await shot(real, 'torture-real-phone');
    await real.mouse.click(...await point(real, [13, 52.5])); await real.waitForTimeout(800);
    ok(await real.isVisible('#pin ol.obs'), '酷刑：手机上点普鲁士应翻到「这一邦」');
    await shot(real, 'torture-real-phone-card');
    await real.evaluate(() => { window.__sim.st.view = 'diff'; window.__sim.go(1790); }); await real.waitForTimeout(600);
    ok(await real.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '酷刑：手机上差值画面横向溢出');
    await shot(real, 'torture-diff-phone');
  },
  // 手机：不横向溢出，地图不被面板盖住，点格子翻到「这一格」
  async 手机() {
    const p = await open({ ...devices['iPhone 13'] });
    await p.waitForSelector('#legend .sum [data-won]');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '手机画面横向溢出');
    const [top, map, dock] = await p.evaluate(() => ['top', 'map', 'dock'].map(id => document.getElementById(id).getBoundingClientRect().toJSON()));
    ok(map.top >= top.bottom - 1 && map.bottom <= dock.top + 1, '手机上地图被面板盖住');
    await shot(p, 'phone');
    // 面板里往下捲到结果表（只捲面板自己，不动整页）
    const roll = to => p.evaluate(to => {
      const t = document.querySelector('#legend .sum');
      let box = t.parentElement; while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
      if (box) box.scrollTop = to < 0 ? 0 : t.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 60;
    }, to);
    await roll(1); await p.waitForTimeout(300);
    await shot(p, 'phone-legend');
    await roll(-1);
    await p.mouse.click(195, (map.top + map.bottom) / 2);
    await p.waitForTimeout(600);
    ok(await p.isVisible('#pin .strata'), '手机上点格子应翻到「这一格」');
    await clean(p, '手机');
    await shot(p, 'phone-card');
  }
};

try {
  // 两个两个跑：同时开太多页面，机器忙不过来会误报超时
  const queue = Object.entries(checks).filter(([name]) => !only || only.includes(name));
  if (!queue.length) throw new Error('没有这一组：' + only);
  const work = async () => { for (let c; (c = queue.shift());) { const t = Date.now(); await c[1]().catch(e => errors.push(`${c[0]}：${e.message.slice(0, 300)}`)); console.log(`${c[0]} ${((Date.now() - t) / 1000).toFixed(0)} 秒`); } };
  await Promise.all([work(), work()]);
} finally {
  await browser.close();
  server?.close();
}
for (const e of new Set(errors)) console.log('✗ ' + e);
console.log(errors.length ? `没通过：${new Set(errors).size} 项` : `全部 ${passed} 项通过`, '截图在 ' + shots);
process.exitCode = errors.length ? 1 : 0;
