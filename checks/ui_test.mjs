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
  page.setDefaultTimeout(20000);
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

// ---------- 另写一遍：胜场要和直接跑规则的结果一致 ----------
globalThis.h3 = createRequire(import.meta.url)('../web/vendor/h3-js.umd.js');
const { makeGrid } = await import('../web/engine/grid.js');
const S = await import('../web/engine/sim.js'), R = await import('../web/packs/punish/rule.js');
const eu = JSON.parse(readFileSync(root + 'web/packs/punish/data/cells.json'));
const sp = S.space(eu.cells, R.links(makeGrid(eu.cells.map(h3 => ({ h3 }))), eu.sea));
// 不用 engine 的 wins()：自己数每次最后谁的格子最多
const expectWins = together => {
  const out = [0, 0, 0, 0];
  for (const r of S.runMany(R.RUNS, R.config(sp, { together }))) {
    const last = r.counts.at(-1), top = Math.max(...last);
    last.forEach((n, g) => n === top && out[g]++);
  }
  return out;
};
const wonOf = async p => (await p.innerText('#legend .won')).match(/\d+(?= 次)/g).map(Number);

const checks = {
  // 30 次跑完：胜场和另算的一致；三种叠加、合起来看、点一格、换顺序
  async 惩罚() {
    const p = await open(desk);
    await p.waitForSelector('#legend .won');
    const won = await wonOf(p), want = expectWins(false);
    ok(won.join() === want.join(), `胜场应是 ${want}，画面上是 ${won}`);
    // 等第一次推演放完，停在最后一回合
    ok(await p.waitForFunction(() => /第 150 回合/.test(document.getElementById('era').innerText) && !/⏸/.test(document.getElementById('era').innerText), null, { timeout: 30000 }).then(() => true, () => false), '播放完应停在第 150 回合');
    for (const v of ['starts', 'layers', '']) { await pick(p, 'show', v); await clean(p, '叠加 ' + (v || '无')); await shot(p, 'punish-' + (v || 'plain')); }
    await p.mouse.click(640, 480);
    await p.waitForTimeout(500);
    ok(await p.locator('#pin .hit').count() === 30, '点一格应列出 30 次的经过');
    await p.locator('#pin .hit').nth(3).click();
    await p.waitForTimeout(400);
    ok(/第 4 次推演/.test(await p.innerText('#era')), '点经过图的第 4 行应换到第 4 次推演');
    await shot(p, 'punish-card');
    await pick(p, 'all', '1');
    await clean(p, '合起来');
    await shot(p, 'punish-all');
    await pick(p, 'together', 'true');
    await p.waitForFunction(() => /占地最多/.test(document.querySelector('#legend').innerText), null, { timeout: 30000 });
    const won2 = await wonOf(p), want2 = expectWins(true);
    ok(won2.join() === want2.join(), `同时出场的胜场应是 ${want2}，画面上是 ${won2}`);
  },
  // 手机：不横向溢出，地图不被面板盖住，点格子翻到「这一格」
  async 手机() {
    const p = await open({ ...devices['iPhone 13'] });
    await p.waitForSelector('#legend .won');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '手机画面横向溢出');
    const [top, map, dock] = await p.evaluate(() => ['top', 'map', 'dock'].map(id => document.getElementById(id).getBoundingClientRect().toJSON()));
    ok(map.top >= top.bottom - 1 && map.bottom <= dock.top + 1, '手机上地图被面板盖住');
    await shot(p, 'phone');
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
