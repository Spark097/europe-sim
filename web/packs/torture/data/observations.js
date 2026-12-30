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
// 2026-12-31 核对证据 0 的 8 条：Langbein 原书在网上读不到，改用找得到的法条和二手文献。法条原文 2；学术文章、百科、只读到检索摘要的书 1。
// 原记录一条都不删：找不到支持的保留原样，在 note 写「核对：」；查到不同的说法另记一行（不裁决）。
export const OBSERVATIONS = [
  { state: 'sweden', year: 1722, stage: 'formal', source: 'historum.com 论坛帖（无原始出处）', evidence: 0, note: '核对：没找到支持 1722 年的出处；Britannica 1911、ICRC 1971 都说 1734 年法典才明文禁止' },
  { state: 'sweden', year: 1734, stage: 'partial', source: '1734 年瑞典法典（Wikipedia「1734 in Sweden」）；International Review of the Red Cross, 1971 年 9 月号', evidence: 1, note: '法典禁止，但解释上仍允许使用；ICRC：重案仍用' },
  { state: 'sweden', year: 1772, stage: 'formal', source: 'J.M. Bernstein, "Torture", Political Concepts', evidence: 1 },
  { state: 'great_britain', year: 1640, stage: 'actual', source: 'historum.com 论坛帖', evidence: 0, note: '英格兰；普通法本不用刑讯，此条可能不该算「废除」。核对：枢密院的刑讯令状到 1640 年为止（Langbein 书中有一章「The Torture Warrants 1540–1640」，据目录），但没找到 1640 年最后一张令状的直接出处，证据仍记 0' },
  { state: 'great_britain', year: 1708, stage: 'formal', source: 'Treason Act 1708（7 Ann. c. 21）第 8 条，边注「Torture abolished」（legislation.gov.uk、irishstatutebook.ie 有原文）；原记录出自 historum.com 论坛帖', evidence: 2, note: '苏格兰；1709 年 7 月 1 日起，苏格兰的死罪和其他罪都不得用刑讯。核对后由 0 改 2' },
  { state: 'great_britain', year: 1772, stage: 'formal', source: 'Felony and Piracy Act 1772（12 Geo. III c. 20）（Wikipedia「Peine forte et dure」；Harvard Law Review 第 5 卷引）；原记录出自 historum.com 论坛帖', evidence: 1, note: '英格兰废 peine forte et dure（拒不答辩时的压刑，不是取供的刑讯）；拒不答辩改按认罪处理。法条原文没读，核对后由 0 改 1' },
  { state: 'prussia', year: 1740, stage: 'actual', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1, note: '腓特烈二世实际废止' },
  { state: 'prussia', year: 1754, stage: 'formal', source: 'encyclopedia.com「Torture」', evidence: 1 },
  { state: 'prussia', year: 1805, stage: 'formal', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1, note: '正式废除' },
  { state: 'denmark_norway', year: 1770, stage: 'formal', source: 'encyclopedia.com「Torture」', evidence: 1 },
  { state: 'russia', year: 1774, stage: 'formal', source: 'thecitizenswhocare.org（个人网站）', evidence: 0, note: '核对：查到的说法是 1774 年 11 月 8 日叶卡捷琳娜二世的秘密谕令、限制取供的刑讯，正式废除在 1801 年（另记两行）' },
  { state: 'russia', year: 1774, stage: 'partial', source: '俄文地方新闻稿（1774 年 11 月 8 日秘密谕令，「第一次尝试禁止取供的刑讯」）', evidence: 0, note: '核对时另记；只有一个来源，没有学术出处' },
  { state: 'russia', year: 1801, stage: 'formal', source: 'International Review of the Red Cross, 1971 年 9 月号（亚历山大一世的谕令）；calend.ru（1801 年 4 月 14 日在枢密院宣布撤销秘密调查局、禁止审讯时用刑）', evidence: 1, note: '核对时另记' },
  { state: 'habsburg', year: 1776, stage: 'formal', source: 'encyclopedia.com「Torture」；Bernstein, Political Concepts', evidence: 1, note: '世袭领地与波希米亚；不含匈牙利' },
  { state: 'poland', year: 1776, stage: 'formal', source: 'J. Michalski，〈Jeszcze o konstytucji Sejmu 1776 roku〉，Kwartalnik Historyczny 103 卷 3 期（1996），引 Volumina Legum 第 8 卷；原记录出自 historum.com 论坛帖', evidence: 1, note: '1776 年 10 月 23 日议会一致通过「Konwikcje w sprawach kryminalnych」，废除审讯时的刑讯，也废了巫术案的死刑。只读到检索摘要，核对后由 0 改 1' },
  { state: 'france', year: 1780, stage: 'partial', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1, note: '废审前刑讯（question préparatoire）' },
  { state: 'france', year: 1789, stage: 'formal', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1, note: '1788 年废审后刑讯的敕令被高等法院拒绝登记' },
  { state: 'tuscany', year: 1786, stage: 'formal', source: '利奥波德刑法典（Leopoldina），1786 年 11 月 30 日（Wikipedia「Leopoldine Code」；佛罗伦萨大学图书馆系统）；原记录出自 thenationalcv.org.uk', evidence: 1, note: '同一部法典也废了死刑（1790 年恢复）。核对后由 0 改 1' },
  { state: 'austrian_netherlands', year: 1787, stage: 'formal', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1 },
  { state: 'dutch_republic', year: 1798, stage: 'formal', source: 'encyclopedia.com「Torture」；Encyclopaedia Britannica 1911', evidence: 1 },
  { state: 'baden', year: 1831, stage: 'formal', source: 'Encyclopaedia Britannica 1911「Torture」', evidence: 1 },
  { state: 'naples_sicily', year: 1859, stage: 'formal', source: 'thenationalcv.org.uk（个人网站）', evidence: 0, note: '核对：没找到 1859 年废除的出处，反而有 1859 年墨西拿警方用刑的报道（Lyttelton Times，1859 年 11 月 26 日；英国下院 1860 年 6 月 1 日的质询）；可能和托斯卡纳 1859 年再废死刑搞混了' },
  { state: 'naples_sicily', year: 1789, stage: 'formal', source: 'J. A. Davis, Naples and Napoleon: Southern Italy and the European Revolutions, 1780–1860', evidence: 1, note: '核对时另记；那不勒斯本土。只读到检索摘要。西西里由总督卡拉乔洛（1781 年上任）废除刑讯，年份没查到' },
];
