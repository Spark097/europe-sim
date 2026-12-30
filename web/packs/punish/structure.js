// 结构层：格子 × 时代 × 种类 × 值。决定群体在哪里、什么时候比较有力（阶段 C）。
// 史料只能粗略量化，所以只分高 / 中 / 低三档，并逐格注明证据强弱；证据弱的格子在地图上蒙一层白雾。
//
// 地区：每个区给几个代表点，一格归离它最近的代表点所在的区（边界粗略，只求大致对得上）。
// 时代：古代（公元 500 年以前）、中世纪（500–1500）、近代（1500 以后）。
// 三层：罗马法（债法传统）→ 债权人；教会组织密度（主教座、修道院）→ 祭司；王权集中程度 → 统治者。共同体没有对应的结构层。
//
// 资料来源都是通论层级的常识，不是逐格考证：
//   罗马法：罗马帝国的版图（公元 212 年公民权扩及全帝国）；拜占庭沿用《民法大全》；1088 年起博洛尼亚复兴、
//           近代欧陆「共同法」继受；英格兰走普通法；伊斯兰地区用伊斯兰法。
//   教会：4 世纪以后地中海的主教座分布；中世纪拉丁教会的主教座与修道院网络；宗教改革后新教地区解散修道院；
//         伊斯兰征服后的北非、黎凡特教会式微。
//   王权：罗马帝国与拜占庭的中央集权；中世纪封建分权；近代法国、西班牙、俄国、鄂图曼的集权，神圣罗马帝国与波兰的分权。

export const LEVEL = { H: 1, M: .6, L: .3 };   // 推测：高 / 中 / 低三档换成力量的倍数
export const ERAS = [
  { id: 'ancient', name: '古代', until: 500 },
  { id: 'medieval', name: '中世纪', until: 1500 },
  { id: 'modern', name: '近代', until: Infinity }
];
export const eraOf = year => ERAS.findIndex(e => year < e.until);

// 地区与代表点 [纬度, 经度]
export const REGIONS = [
  { id: 'italy',    name: '意大利',     at: [[45.5, 9.5], [43, 12], [41, 15], [38, 15.5], [40, 9]] },
  { id: 'iberia',   name: '伊比利亚',   at: [[40.5, -4], [42.5, -7], [37.5, -5], [41.5, 1]] },
  { id: 'gaul',     name: '法兰西',     at: [[47, 2], [44, 0], [44, 5], [49, 4], [48, -2.5]] },
  { id: 'britain',  name: '不列颠南部', at: [[52.5, -1.5], [51, -3.5], [54, -1.5]] },
  { id: 'north_isles', name: '爱尔兰与苏格兰', at: [[53, -8], [57, -4.5], [54.8, -6.5]] },
  { id: 'germany',  name: '德意志',     at: [[51, 10], [48.5, 11.5], [53, 9], [50, 15], [47.5, 14.5], [52, 5.5]] },
  { id: 'scandinavia', name: '斯堪的纳维亚', at: [[60, 10], [62, 16], [56, 10], [64, 26], [67, 20]] },
  { id: 'poland',   name: '波兰与波罗的', at: [[52, 19.5], [55, 24], [57.5, 25], [50, 21]] },
  { id: 'rus',      name: '罗斯',       at: [[55, 37], [50, 31], [53, 28], [60, 32], [48, 37], [65, 38]] },
  { id: 'danube',   name: '匈牙利与多瑙', at: [[47, 19], [46, 24.5], [44.5, 26], [48.5, 21]] },
  { id: 'balkans',  name: '巴尔干与希腊', at: [[42, 22], [39, 22], [44, 18], [42, 25.5], [37.5, 23]] },
  { id: 'anatolia', name: '安纳托利亚', at: [[39, 33], [38, 28], [40, 38], [41, 41]] },
  { id: 'levant',   name: '黎凡特',     at: [[34, 36], [32, 35], [36, 38]] },
  { id: 'egypt',    name: '埃及',       at: [[30, 31], [31, 26]] },
  { id: 'maghreb',  name: '马格里布',   at: [[34, 2], [35, 9.5], [33, -6], [32, 14], [32, 20]] }
];

// 每层：levels[区][时代] = 'H' | 'M' | 'L'；weak[区] 列出证据弱的时代（没列的算「中」，strong 列的算「强」）
const T = (anc, med, mod) => [anc, med, mod];
export const LAYERS = {
  law: { name: '罗马法', group: 'creditor', why: '债法最发达的传统是罗马法；有罗马法的地方，债权人的说法比较有力（推测）',
    levels: {
      italy: T('H', 'M', 'H'), iberia: T('M', 'L', 'H'), gaul: T('M', 'L', 'H'), britain: T('L', 'L', 'L'), north_isles: T('L', 'L', 'L'),
      germany: T('L', 'L', 'H'), scandinavia: T('L', 'L', 'M'), poland: T('L', 'L', 'M'), rus: T('L', 'L', 'L'), danube: T('L', 'L', 'M'),
      balkans: T('M', 'M', 'L'), anatolia: T('M', 'M', 'L'), levant: T('M', 'L', 'L'), egypt: T('M', 'L', 'L'), maghreb: T('M', 'L', 'L') },
    strong: { italy: [0, 2], britain: [2], gaul: [2], germany: [2] },
    weak: { north_isles: [0, 1], scandinavia: [0, 1], poland: [0], rus: [0, 1], danube: [0], maghreb: [1, 2] } },
  church: { name: '教会组织密度', group: 'priest', why: '主教座、修道院越密，祭司把债改写成罪的说法越有力（推测）',
    levels: {
      italy: T('M', 'H', 'H'), iberia: T('L', 'M', 'H'), gaul: T('L', 'H', 'H'), britain: T('L', 'H', 'M'), north_isles: T('L', 'M', 'M'),
      germany: T('L', 'H', 'M'), scandinavia: T('L', 'M', 'L'), poland: T('L', 'M', 'H'), rus: T('L', 'M', 'M'), danube: T('L', 'M', 'M'),
      balkans: T('M', 'M', 'L'), anatolia: T('H', 'M', 'L'), levant: T('H', 'L', 'L'), egypt: T('H', 'L', 'L'), maghreb: T('M', 'L', 'L') },
    strong: { italy: [1, 2], gaul: [1], anatolia: [0], egypt: [0] },
    weak: { north_isles: [0], scandinavia: [0], poland: [0], rus: [0], danube: [0], germany: [0] } },
  crown: { name: '王权集中', group: 'ruler', why: '王权越集中，统治者借惩罚让人害怕的说法越有力（推测）',
    levels: {
      italy: T('H', 'L', 'L'), iberia: T('M', 'M', 'H'), gaul: T('M', 'L', 'H'), britain: T('L', 'M', 'M'), north_isles: T('L', 'L', 'M'),
      germany: T('L', 'L', 'L'), scandinavia: T('L', 'L', 'H'), poland: T('L', 'M', 'L'), rus: T('L', 'L', 'H'), danube: T('L', 'M', 'M'),
      balkans: T('H', 'M', 'H'), anatolia: T('H', 'H', 'H'), levant: T('H', 'M', 'H'), egypt: T('H', 'H', 'H'), maghreb: T('M', 'M', 'M') },
    strong: { gaul: [2], germany: [2], italy: [0], anatolia: [2] },
    weak: { north_isles: [0, 1], scandinavia: [0, 1], poland: [0], rus: [0, 1], danube: [0], maghreb: [0, 1, 2] } }
};
export const LAYER_IDS = Object.keys(LAYERS);
export const STRENGTH = ['弱', '中', '强'];

// 一格归哪个区：离它最近的代表点（经度按纬度缩短）
export function regionOf(lat, lng) {
  let best = 0, d = Infinity;
  REGIONS.forEach((r, k) => {
    for (const [a, b] of r.at) {
      const x = (b - lng) * Math.cos((a + lat) / 2 * Math.PI / 180), y = a - lat, e = x * x + y * y;
      if (e < d) { d = e; best = k; }
    }
  });
  return best;
}
// 某区某时代某层的档次和证据强弱（0 弱、1 中、2 强）
export function levelOf(layer, region, era) {
  const L = LAYERS[layer], id = REGIONS[region].id;
  return { mark: L.levels[id][era], value: LEVEL[L.levels[id][era]], evidence: L.weak[id]?.includes(era) ? 0 : L.strong[id]?.includes(era) ? 2 : 1 };
}

// 给推演用的世界：每格的区、经纬度（ids 是 H3 格，需要全局 h3）
export function makeWorld(ids) {
  const N = ids.length, region = new Int8Array(N), lat = new Float32Array(N), lng = new Float32Array(N);
  ids.forEach((id, i) => { const [a, b] = globalThis.h3.cellToLatLng(id); lat[i] = a; lng[i] = b; region[i] = regionOf(a, b); });
  return { region, lat, lng };
}
