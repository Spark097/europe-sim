// 观测数据的读法（不碰画面，checks/engine_test.mjs 也用）：阶段、检查格式、某一年各邦是哪个阶段。
export const STAGES = {
  partial: { name: '部分', rank: 1, color: '#8c6d3f', says: '只限某些罪名、某些法院，或加了限制' },
  actual: { name: '实际停用', rank: 2, color: '#d9953f', says: '法律还在，但不再用' },
  formal: { name: '正式', rank: 3, color: '#ffd27a', says: '法律明文废除' }
};

// 格式不对的记录：[{ row, why }]。byId：邦国代号 → 序号
export function problems(list, byId) {
  const out = [];
  list.forEach((o, row) => {
    const why = !byId.has(o.state) ? `：没有「${o.state}」这个邦国` : !Number.isInteger(o.year) ? '：年份不是整数'
      : !(o.stage in STAGES) ? `：没有「${o.stage}」这个阶段` : !o.source ? '：没写出处' : ![0, 1, 2].includes(o.evidence) ? '：证据强弱要是 0、1、2' : '';
    if (why) out.push({ row, why });
  });
  return out;
}
// 每个邦的记录，按年份、阶段排
export function rowsOf(list, byId, n) {
  const out = Array.from({ length: n }, () => []);
  for (const o of list) out[byId.get(o.state)].push(o);
  for (const r of out) r.sort((a, b) => a.year - b.year || STAGES[a.stage].rank - STAGES[b.stage].rank);
  return out;
}
// 到这一年为止年份最近的那一条的阶段；同一年取 rank 高的。没有记录：null。这是画法，不是裁决哪条对
export function stageAt(rows, year) {
  let best = null;
  for (const o of rows) if (o.year <= year && (!best || o.year > best.year || (o.year === best.year && STAGES[o.stage].rank > STAGES[best.stage].rank))) best = o;
  return best ? best.stage : null;
}
// 记录冲突：到这一年为止，有一条记录的阶段低于比它早的某一条（例如 1722 年「正式」、1734 年「部分」）。
// 颜色照样取最近的一条，冲突另外标出来，免得把冲突画成历史上的倒退。回传 { high: 早而高的那条, low: 晚而低的那条 }，没有冲突回传 null
export function conflictAt(rows, year) {
  let top = null, out = null;
  for (const o of rows) {
    if (o.year > year) break;
    if (top && STAGES[o.stage].rank < STAGES[top.stage].rank && o.year > top.year) out = { high: top, low: o };
    if (!top || STAGES[o.stage].rank >= STAGES[top.stage].rank) top = o;
  }
  return out;
}
