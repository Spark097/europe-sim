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
// 数据由使用者提供（2026-12-31 首批 20 条）；同日补缺的邦国 18 条（下面「补缺」以下，检索所得，多半只读到摘要，所以证据最多给 1；法条原文读到的给 2）。
// 仍缺：撒丁（查到「卡洛·阿尔贝托在位时废除」，没有年份）、威尼斯、西西里（卡拉乔洛废除，没有年份）、瑞士以外的小共和国、奥斯曼与北非。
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
  // ——补缺（2026-12-31）——
  { state: 'bavaria', year: 1806, stage: 'formal', source: 'Wikipedia「Paul Johann Anselm Ritter von Feuerbach」；LTO〈Ein Vorbild für ganz Europa: 200 Jahre Bayerisches Strafgesetzbuch〉', evidence: 1, note: '费尔巴哈推动；另说 1807 年' },
  { state: 'bavaria', year: 1813, stage: 'formal', source: 'LTO（同上）；Strafgesetzbuch für das Königreich Bayern 1813（germanhistorydocs.org）', evidence: 1, note: '1813 年刑法典写进法典' },
  { state: 'wurttemberg', year: 1806, stage: 'formal', source: '〈The Development of the German Criminal Law of Evidence between 1750 and 1870〉（ResearchGate，只读到摘要）', evidence: 1, note: '另一篇论文说 1809 年（另记一行）' },
  { state: 'wurttemberg', year: 1809, stage: 'formal', source: '一篇论文（检索摘要，没读到原文）', evidence: 0, note: '和 1806 年冲突，不裁决' },
  { state: 'saxony', year: 1770, stage: 'formal', source: 'FHI 法史期刊〈Zur Folter im deutschen Strafprozeß. Das Regelungsmodell von Benedict Carpzov〉（forhistiur.net, 2001）；萨克森编年（gurskis.de）', evidence: 1, note: '以法律废除，莱比锡、维滕贝格两所法学院反对' },
  { state: 'hanover', year: 1822, stage: 'formal', source: '〈The Development of the German Criminal Law of Evidence〉摘要；德文废除年份表（andreas-schnurbusch.de）', evidence: 1, note: '乔治四世的敕令；另说 1812 年（另记一行）' },
  { state: 'hanover', year: 1812, stage: 'formal', source: "Cassell's Illustrated History of England 第 3 卷（19 世纪）", evidence: 0, note: '和 1822 年冲突；1812 年汉诺威在法国或威斯特法伦治下，可能说的是那时的法国法' },
  { state: 'mecklenburg_schwerin', year: 1769, stage: 'formal', source: 'H. Völz〈Folter. Die Rechtsgeschichte der Folter in Deutschland〉；德文废除年份表（andreas-schnurbusch.de）', evidence: 1, note: '来源只说「梅克伦堡」，两个梅克伦堡共用一套邦法，两邦各记一行' },
  { state: 'mecklenburg_strelitz', year: 1769, stage: 'formal', source: '同梅克伦堡—什未林', evidence: 1, note: '来源只说「梅克伦堡」' },
  { state: 'hungary', year: 1776, stage: 'actual', source: 'A Hajdú-Bihar Megyei Levéltár évkönyve 24（1997），hungaricana.hu', evidence: 1, note: '玛丽亚·特蕾莎 1776 年的决定，匈牙利法院也采用，但棍打、鞭打的审讯到 1780 年 5 月才停；特蕾莎刑法典本身不适用于匈牙利' },
  { state: 'hungary', year: 1790, stage: 'formal', source: '1790 年第 42 号法（1790. évi XLII. törvénycikk），据同一检索结果', evidence: 1, note: '议会立法禁止刑讯审讯' },
  { state: 'milan', year: 1784, stage: 'formal', source: 'E. Pagano，publicatt.unicatt.it（天主教圣心大学）；P. Verri《Osservazioni sulla tortura》（Wikisource）', evidence: 1, note: '约瑟夫二世，1784–1786 年间；1776 年特蕾莎废除时米兰仍在用' },
  { state: 'switzerland', year: 1798, stage: 'formal', source: 'swissinfo〈The birth of modern democracy in the heart of Europe〉', evidence: 1, note: '海尔维第共和国（1798–1803）废除；1803 年各州恢复主权后各州情形没查到' },
  { state: 'spain', year: 1811, stage: 'formal', source: '加的斯议会 1811 年 4 月 22 日的法令（congreso.es 议事录 22041811）；1812 年宪法第 303 条', evidence: 1, note: '1814 年 5 月 4 日斐迪南七世废掉议会的法令' },
  { state: 'spain', year: 1814, stage: 'formal', source: '1814 年 7 月 25 日王室敕令（Real Cédula）：法官不得用任何刑讯取供（cervantesvirtual.com 有原件目录；学术文章引）', evidence: 1, note: '斐迪南七世复位后确认废除' },
  { state: 'portugal', year: 1822, stage: 'formal', source: '1822 年宪法（巴西 dgabc.com.br 的报道引条文）', evidence: 0, note: '二手转引，原文没读' },
  { state: 'portugal', year: 1826, stage: 'formal', source: '1826 年宪章（Carta Constitucional）第 145 条第 18 款：「Desde já ficam abolidos os açoites, a tortura, a marca de ferro quente, e todas as mais penas cruéis」（novalaw.unl.pt 原文）', evidence: 2 },
  { state: 'papal_states', year: 1816, stage: 'formal', source: 'Avvenire〈I duecento anni di Pio VII〉', evidence: 0, note: '只说庇护七世在复辟后废除刑讯；年份按 1816 年 7 月 6 日司法改革的谕令推定，来源没说是哪一道' },
];
