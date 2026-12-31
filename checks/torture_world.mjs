// 废除酷刑的模型用的世界（格子 + 海路 + 邦国 + 源头），checks/fit.mjs 和 checks/engine_test.mjs 共用。需要全局 h3。
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const { makeGrid } = await import(root + 'web/engine/grid.js');
const S = await import(root + 'web/engine/sim.js'), M = await import(root + 'web/packs/torture/model.js');
const { SOURCES } = await import(root + 'web/packs/torture/data/sources.js');
const cells = JSON.parse(readFileSync(root + 'web/packs/torture/data/cells.json')), TS = JSON.parse(readFileSync(root + 'web/packs/torture/data/states.json'));
export function world() {
  const grid = makeGrid(cells.cells.map(h3 => ({ h3 }))), far = new Map();
  for (const [a, b] of cells.sea) { (far.get(a) ?? far.set(a, []).get(a)).push(b); (far.get(b) ?? far.set(b, []).get(b)).push(a); }
  const space = S.space(cells.cells, id => [...grid.neighbors(id), ...far.get(id) || []]);
  const ll = cells.cells.map(c => grid.center(c));
  return M.makeWorld({ space, lat: ll.map(p => p[1]), lng: ll.map(p => p[0]), state: TS.state, states: TS.states, sources: SOURCES });
}
