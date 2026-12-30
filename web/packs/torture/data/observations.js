// 观测：欧洲各邦废除司法酷刑的记录。只放史实，不跑模型；画面上画出来的全是这里的记录。
//
// 一行一条记录：
//   state     邦国代号，见 states.json 的 states[].id（例如 'prussia'、'habsburg'、'hungary'）
//   year      年份（整数）
//   stage     阶段：'partial'（部分：只限某些罪名、某些法院）、'actual'（实际停用：法律还在，但不再用）、'formal'（正式：法律明文废除）
//   source    出处：书名、条文、页码，写到别人查得到为止
//   evidence  证据强弱：0 弱、1 中、2 强
//   note      （可省）补充说明
//
// 冲突的年份不要裁决，分成几行记，各写各的出处；画面上会全部列出。
// 例：{ state: 'prussia', year: 1740, stage: 'partial', source: '……', evidence: 2 },
//
// 数据由使用者提供（2026-12-31 首批 20 条）。缺：巴伐利亚、匈牙利、瑞士、西班牙、葡萄牙、萨克森、撒丁、教皇国等。
// 证据强弱的给法：百科条目 1；论坛、个人网站 0；尚无一条按原书（Langbein《Torture and the Law of Proof》）核对过，所以没有 2。
export const OBSERVATIONS = [
  { state: 'sweden', year: 1722, stage: 'formal', source: 'historum.com 论坛帖（无原始出处）', evidence: 0 },
  { state: 'sweden', year: 1734, stage: 'partial', source: '1734 年瑞典法典（Wikipedia「1734 in Sweden」）', evidence: 1, note: '法典禁止，但解释上仍允许使用' },
  { state: 'sweden', year: 1772, stage: 'formal', source: 'J.M. Bernstein, "Torture", Political Concepts', evidence: 1 },
  { state: 'great_britain', year: 1640, stage: 'actual', source: 'historum.com 论坛帖', evidence: 0, note: '英格兰；普通法本不用刑讯，此条可能不该算「废除」' },
  { state: 'great_britain', year: 1708, stage: 'formal', source: 'historum.com 论坛帖', evidence: 0, note: '苏格兰' },
  { state: 'great_britain', year: 1772, stage: 'formal', source: 'historum.com 论坛帖', evidence: 0, note: '英格兰废 peine forte et dure' },
  { state: 'prussia', year: 1740, stage: 'actual', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1, note: '腓特烈二世实际废止' },
  { state: 'prussia', year: 1754, stage: 'formal', source: 'encyclopedia.com「Torture」', evidence: 1 },
  { state: 'prussia', year: 1805, stage: 'formal', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1, note: '正式废除' },
  { state: 'denmark_norway', year: 1770, stage: 'formal', source: 'encyclopedia.com「Torture」', evidence: 1 },
  { state: 'russia', year: 1774, stage: 'formal', source: 'thecitizenswhocare.org（个人网站）', evidence: 0 },
  { state: 'habsburg', year: 1776, stage: 'formal', source: 'encyclopedia.com「Torture」；Bernstein, Political Concepts', evidence: 1, note: '世袭领地与波希米亚；不含匈牙利' },
  { state: 'poland', year: 1776, stage: 'formal', source: 'historum.com 论坛帖', evidence: 0 },
  { state: 'france', year: 1780, stage: 'partial', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1, note: '废审前刑讯（question préparatoire）' },
  { state: 'france', year: 1789, stage: 'formal', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1, note: '1788 年废审后刑讯的敕令被高等法院拒绝登记' },
  { state: 'tuscany', year: 1786, stage: 'formal', source: 'thenationalcv.org.uk（个人网站）', evidence: 0 },
  { state: 'austrian_netherlands', year: 1787, stage: 'formal', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1 },
  { state: 'dutch_republic', year: 1798, stage: 'formal', source: 'encyclopedia.com「Torture」；Encyclopaedia Britannica 1911', evidence: 1 },
  { state: 'baden', year: 1831, stage: 'formal', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1 },
  { state: 'naples_sicily', year: 1859, stage: 'formal', source: 'thenationalcv.org.uk（个人网站）', evidence: 0 },
];
