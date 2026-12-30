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
async function open(options, hash = '') {
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => errors.push('网页报错：' + e.message));
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall|WebGL/.test(m.text()) && errors.push('控制台：' + m.text()));
  page.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.goto(url + hash);
  await page.waitForSelector('#legend .seg', { state: 'attached' });
  await page.waitForTimeout(2000);
  return page;
}
const desk = { viewport: { width: 1280, height: 860 } };
const state = (p, k) => p.evaluate(k => window.__sim.state[k], k);
const point = (p, at) => p.evaluate(at => { const q = window.__sim.map.project(at); return [q.x, q.y]; }, at);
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
// 另跑 30 次：自己从每次最后一帧数叠了几层、混合程度、两层以上、每次都一样（不用 rule 的 summary()）
const P = R.conceptIndex('punish');
const runs = Array.from({ length: R.RUNS }, (_, k) => R.simulate({ space: sp, world, seed: 1 + k, frames: false, concepts: ['punish'] }));
const expect = () => {
  let K = 0, M = 0, X = 0, n = 0, same = 0, m = 0;
  for (let i = 0; i < sp.N; i++) {
    const k = [0, 0, 0, 0];
    let x = 0;
    for (const r of runs) { const a = r.concepts[P].frames.at(-1), v = [0, 1, 2, 3].map(g => a[i * 4 + g]); if (v.some(Boolean)) { k[v.indexOf(Math.max(...v))]++; x++; } }
    if (x) { m++; same += Math.max(...k) / x >= .8; }
  }
  for (const r of runs) {
    const a = r.concepts[P].frames.at(-1);
    for (let i = 0; i < sp.N; i++) {
      const v = [0, 1, 2, 3].map(g => a[i * 4 + g]), tot = v[0] + v[1] + v[2] + v[3];
      if (!tot) continue;
      const kinds = v.filter(x => x / tot >= .1).length;
      K += kinds; X += kinds >= 2; n++;
      M += (1 - v.reduce((s, x) => s + (x / tot) ** 2, 0)) / .75;
    }
  }
  return { kinds: (K / n).toFixed(2), mix: Math.round(M / n * 100) + '%', multi: Math.round(X / n * 100) + '%', settled: Math.round(same / m * 100) + '%' };
};
const shown = p => p.evaluate(() => Object.fromEntries(['kinds', 'mix', 'multi', 'settled'].map(a => [a, document.querySelector(`#legend .sum [data-${a}]`).textContent])));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const SNAPS = [-100, 1300, 1650, 1900], snapName = y => 'punish-' + (y < 0 ? 'bc' + -y : y);

const checks = {
  // 30 次跑完：数字和另算的一致；四个年份；源头菱形；白雾；放大看同心环；点一格看回溯
  async 惩罚() {
    const p = await open(desk);
    await p.waitForSelector('#legend .sum [data-settled]', { timeout: 90000 });
    const want = expect(), got = await shown(p);
    ok(same(got, want), `面板应是 ${JSON.stringify(want)}，画面上是 ${JSON.stringify(got)}`);
    ok(await p.waitForFunction(() => /第 150 回合/.test(document.getElementById('era').innerText) && !/⏸/.test(document.getElementById('era').innerText), null, { timeout: 30000 }).then(() => true, () => false), '播放完应停在第 150 回合');
    // 四个年份：按钮跳过去；源头到了年份才画出来
    for (const y of SNAPS) {
      await p.click(`#legend [data-jump="${y}"]`);
      await p.waitForTimeout(500);
      const era = await p.innerText('#era'), n = await p.evaluate(() => window.__sim.sources.filter(s => s.turn <= window.__sim.state.turn).length);
      ok(era.includes(y < 0 ? `公元前 ${-y} 年` : `${y} 年`), `跳到 ${y} 年，时间轴是 ${era.split('\n')[1]}`);
      ok(n === R.sourcesOf(P, world).filter(s => s.year <= y).length, `${y} 年应画出 ${y} 年以前的源头，画了 ${n} 个`);
      await clean(p, `${y} 年`);
      await shot(p, snapName(y));
    }
    // 悬停在米兰的菱形上
    await p.mouse.move(...await point(p, await p.evaluate(() => window.__sim.sources.find(s => s.id === 'beccaria').position)));
    await p.waitForTimeout(500);
    ok(/贝卡里亚/.test(await p.innerText('#tip')), '悬停在米兰的菱形上应看到贝卡里亚');
    // 白雾
    await p.click('#legend [data-fog]'); await p.waitForTimeout(300);
    ok(await state(p, 'fog') === true, '按白雾应打开');
    await clean(p, '白雾'); await shot(p, 'punish-fog');
    await p.click('#legend [data-fog]'); await p.waitForTimeout(300);
    // 放大：意大利、巴尔干，画成同心环
    ok(!await p.evaluate(() => window.__sim.rings()), '默认缩放不该画同心环');
    await fly(p, [12.5, 42.5], 6);
    ok(await p.evaluate(() => window.__sim.rings()), '放大到 6 应画同心环');
    await shot(p, 'punish-rings-italy');
    await fly(p, [22, 41.5], 6);
    await shot(p, 'punish-rings-balkans');
    // 点一格（法兰西中部，1900 年应有三层）：列出各层、画出回溯线
    await fly(p, [3, 46.5], 5.6);
    await clickAt(p, [2.5, 46.6]);
    const layers = await p.evaluate(() => window.__sim.layersAt(window.__sim.state.pin).length);
    ok(layers >= 2, `法兰西中部 1900 年应有两层以上，只有 ${layers} 层`);
    ok(await p.locator('#pin ul.why li').count() === layers, '点一格应逐层说明从哪个源头来');
    ok(await p.locator('#pin .ring circle').count() === layers, '点一格应画出这一格的同心环');
    ok(await p.locator('#pin .flow polygon').count() === 4, '点一格应画出各意义的比例随回合变化');
    await clean(p, '回溯');
    await shot(p, 'punish-trace');
    await p.evaluate(() => window.__sim.goHome?.());
    // 四个年份并排成一张图
    const imgs = SNAPS.map(y => 'data:image/png;base64,' + readFileSync(`${shots}${snapName(y)}.png`).toString('base64'));
    const q = await (await browser.newContext({ viewport: { width: 1600, height: 560 } })).newPage();
    await q.setContent(`<body style="margin:0;background:#111;display:grid;grid-template-columns:1fr 1fr;gap:4px">${imgs.map(s => `<img src="${s}" style="width:100%">`).join('')}</body>`);
    await q.setViewportSize({ width: 1600, height: await q.evaluate(() => document.body.scrollHeight) });
    await q.screenshot({ path: `${shots}punish-snapshots.png` });
  },
  // 手机：不横向溢出，地图不被面板盖住，点格子翻到「这一格」
  async 手机() {
    const p = await open({ ...devices['iPhone 13'] });
    await p.waitForSelector('#legend .sum [data-settled]', { timeout: 90000 });
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '手机画面横向溢出');
    const [top, map, dock] = await p.evaluate(() => ['top', 'map', 'dock'].map(id => document.getElementById(id).getBoundingClientRect().toJSON()));
    ok(map.top >= top.bottom - 1 && map.bottom <= dock.top + 1, '手机上地图被面板盖住');
    await shot(p, 'phone');
    const roll = to => p.evaluate(to => {
      const t = document.querySelector('#legend .sum');
      let box = t.parentElement; while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
      if (box) box.scrollTop = to < 0 ? 0 : t.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 60;
    }, to);
    await roll(1); await p.waitForTimeout(300);
    await shot(p, 'phone-legend');
    await roll(-1);
    await p.mouse.click(...await point(p, [2.5, 46.6]));
    await p.waitForTimeout(800);
    ok(await p.isVisible('#pin .flow'), '手机上点格子应翻到「这一格」');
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
