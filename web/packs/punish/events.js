// 事件表（阶段 D）：年份、地点、效果、出处、证据强弱。事件发生后一直有效。
// 效果的大小随距离递减：倍数 = 1 + a × e^(−距离 / R)，R 以公里计。a 和 R 都是推测，只求次序和范围大致合理。
//   { group, a, R }                 群体的改写力（所有概念一起变）
//   { concept, meaning, a, R }      某个概念里某种意义的推力（群体推动的概念）或背景（背景式的概念，如「世俗」）
//   v（可省）：效果从事件地点往外传，每年 v 公里，传到了才有效；不写 = 当年就处处有效
// evidence：这件事本身的证据强弱（0 弱、1 中、2 强）；效果的数值一律是推测，只有贝卡里亚的 v 是拿观测调出来的（见下）。
import { FIT_ALL } from '../torture/data/fit.js';
// ④：贝卡里亚的思想往外传的速度，取「废除酷刑」用全部观测调出来的启蒙扩散说（docs/torture-fit.md）。
// 原本是 1764 年当年就在 R 公里内处处有效（等于速度无限大）。
export const BECCARIA_V = FIT_ALL.diffusion.v;
export const EVENT_TYPES = {
  law:     { name: '法律', glyph: '<path d="M64 30v58M40 46h48M40 46l-12 26h24zM88 46l-12 26h24zM48 96h32" stroke="#10151c" stroke-width="8" fill="none" stroke-linejoin="round"/>' },
  church:  { name: '教会', glyph: '<path d="M64 26v76M42 50h44" stroke="#10151c" stroke-width="11" stroke-linecap="round"/>' },
  crown:   { name: '王权', glyph: '<path d="M32 88V48l16 16 16-26 16 26 16-16v40z" fill="#10151c"/>' },
  prison:  { name: '监狱', glyph: '<path d="M36 36h56v56H36zM55 36v56M73 36v56" stroke="#10151c" stroke-width="8" fill="none"/>' },
  thought: { name: '思想', glyph: '<path d="M38 40h22q4 0 4 4v48q0-6-6-6H38zM90 40H68q-4 0-4 4v48q0-6 6-6h20z" fill="#10151c"/>' }
};
export const EVENTS = [
  { id: 'bologna', year: 1088, type: 'law', name: '罗马法在博洛尼亚复兴', place: [44.49, 11.34, '博洛尼亚'], evidence: 2,
    effects: [{ group: 'creditor', a: .8, R: 700 }],
    why: '博洛尼亚的法学家重新讲授《民法大全》，债法传统随法学教育向法、西、德扩散' },
  { id: 'lateran', year: 1215, type: 'church', name: '第四次拉特兰会议：每年告解成为义务', place: [41.89, 12.5, '罗马'], evidence: 2,
    effects: [{ group: 'priest', a: .5, R: 1500 }, { concept: 'guilt', meaning: 2, a: .4, R: 1500 }],
    why: '教会要求每个信徒每年向神父告解：罪由祭司管理，良心被要求时时自我检查（对「良心的自我折磨」的加成是推测）' },
  { id: 'reformation', year: 1517, type: 'church', name: '宗教改革', place: [51.87, 12.65, '维滕贝格'], evidence: 2,
    effects: [{ group: 'priest', a: -.4, R: 700 }, { group: 'ruler', a: .3, R: 700 }, { concept: 'secular', meaning: 1, a: 1.2, R: 700 }],
    why: '新教地区解散修道院、取消告解圣事，诸侯接管教会（「教随君定」）；泰勒视之为去魅与「改革的虔敬」的起点' },
  { id: 'geneva', year: 1541, type: 'church', name: '加尔文在日内瓦', place: [46.2, 6.15, '日内瓦'], evidence: 2,
    effects: [{ group: 'priest', a: -.2, R: 800 }, { concept: 'secular', meaning: 1, a: 1, R: 800 }],
    why: '改革宗从日内瓦传到法国、尼德兰、苏格兰：纪律化的个人虔敬（泰勒的「改革」）' },
  { id: 'absolutism', year: 1661, type: 'crown', name: '路易十四亲政：王权集中', place: [48.8, 2.12, '凡尔赛'], evidence: 2,
    effects: [{ group: 'ruler', a: .6, R: 900 }],
    why: '17 世纪欧陆的绝对王权以法国为典型；用一个事件代表一个世纪的趋势，年份只是代表' },
  { id: 'encyclopedie', year: 1751, type: 'thought', name: '《百科全书》开始出版', place: [48.86, 2.35, '巴黎'], evidence: 2,
    effects: [{ concept: 'secular', meaning: 2, a: 1, R: 1200 }],
    why: '启蒙运动让不需要神的道德与知识秩序成为公开的选项（泰勒的「排他的人文主义」）' },
  { id: 'beccaria', year: 1764, type: 'law', name: '贝卡里亚《论犯罪与刑罚》', place: [45.46, 9.19, '米兰'], evidence: 2,
    effects: [{ concept: 'punish', meaning: 2, a: .6, R: 1200, v: BECCARIA_V }],
    why: '主张惩罚的目的是预防、要与罪行相称，反对酷刑：惩罚的意义往「威慑」靠。效果从米兰往外传，速度是拿废除酷刑的年份调出来的' },
  { id: 'code1791', year: 1791, type: 'law', name: '法国刑法典', place: [48.86, 2.35, '巴黎'], evidence: 2,
    effects: [{ concept: 'punish', meaning: 2, a: .5, R: 800 }, { group: 'ruler', a: .2, R: 800 }],
    why: '大革命后的刑法典按贝卡里亚的原则定出固定刑度，由国家统一执行' },
  { id: 'prison', year: 1842, type: 'prison', name: '监狱改革：伦敦本顿维尔模范监狱', place: [51.55, -.12, '伦敦'], evidence: 1,
    effects: [{ concept: 'punish', meaning: 3, a: .4, R: 900 }],
    why: '「感化院」（penitentiary）让犯人独居反省、悔罪（penitence）。把它算成对「赎罪」的加成是推测；欧洲各国的监狱改革不止这一处' },
  { id: 'darwin', year: 1859, type: 'thought', name: '达尔文《物种起源》', place: [51.51, -.13, '伦敦'], evidence: 2,
    effects: [{ concept: 'secular', meaning: 3, a: 1, R: 1500 }],
    why: '19 世纪中叶起信与不信之间出现大量中间立场，泰勒称为「新星效应」；用一个事件代表，年份只是代表' }
];
