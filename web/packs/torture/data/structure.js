// 结构层（邦国一级）：给 ② 模型和 ③ 叙述比赛用。全是通论层级的归类，不是逐邦考证，证据都算弱；
// 改了这里要重跑 `node checks/fit.mjs > docs/torture-fit.md`。
//
//   prot  新教：约 1750 年多数人口或统治者信新教（1 是，0 否）。混合的写在 MIXED。
//   enl   开明专制：1740–1790 年间有通常被归为「开明专制」的君主或首相在位（1 是，0 否），名字写在 ENLIGHTENED。
//   cap   国家能力：约 1750 年中央官僚、常备军、劳役监与苦役船这类不靠口供也能惩罚的机构（2 高、1 中、0 低）。
//         朗本（Langbein）认为酷刑之所以能废，是因为有了这些新刑罚、不再需要完整的口供；福柯讲的是同一段时间
//         从公开的身体刑转向监禁与规训。这里只是粗略的三档。

export const PROTESTANT = ['great_britain', 'dutch_republic', 'switzerland', 'geneva', 'prussia', 'saxony', 'hanover',
  'mecklenburg_strelitz', 'mecklenburg_schwerin', 'brunswick', 'wurttemberg', 'baden', 'thuringia', 'anhalt', 'oldenburg',
  'holstein', 'waldeck', 'lippe', 'schaumburg_lippe', 'hamburg', 'bremen', 'lubeck', 'denmark_norway', 'sweden'];
export const MIXED = {
  switzerland: '新教州（苏黎世、伯尔尼、巴塞尔）人口较多，天主教州也不少',
  baden: '巴登—杜拉赫信新教，1771 年并入的巴登—巴登信天主教',
  saxony: '人口信路德宗，选帝侯 1697 年起改信天主教',
  wurttemberg: '人口信路德宗，公爵 1733–1797 年信天主教'
};

export const ENLIGHTENED = {
  prussia: '腓特烈二世（1740–1786）',
  habsburg: '玛丽亚·特蕾莎（1740–1780）、约瑟夫二世（1780–1790）',
  milan: '同哈布斯堡', austrian_netherlands: '同哈布斯堡', hungary: '同哈布斯堡',
  tuscany: '利奥波德（1765–1790）',
  russia: '叶卡捷琳娜二世（1762–1796）',
  sweden: '古斯塔夫三世（1771–1792）',
  denmark_norway: '施特林泽（1770–1772）',
  portugal: '庞巴尔（1750–1777）',
  spain: '卡洛斯三世（1759–1788）',
  naples_sicily: '塔努奇（1734–1776）',
  poland: '斯坦尼斯瓦夫·奥古斯特（1764–1795）',
  baden: '卡尔·弗里德里希（1738–1811）',
  parma: '杜·蒂约（1759–1771）'
};

export const CAPACITY = {
  2: ['france', 'great_britain', 'dutch_republic', 'prussia', 'habsburg', 'sweden', 'spain'],
  1: ['russia', 'denmark_norway', 'portugal', 'naples_sicily', 'sardinia', 'saxony', 'hanover', 'bavaria', 'tuscany',
      'papal_states', 'venice', 'milan', 'austrian_netherlands', 'ottoman']
};

// 某一邦的三个值
export function structureOf(id) {
  return { prot: +PROTESTANT.includes(id), enl: +(id in ENLIGHTENED), cap: CAPACITY[2].includes(id) ? 2 : CAPACITY[1].includes(id) ? 1 : 0 };
}
