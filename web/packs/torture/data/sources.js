// 思想源头：地图上画成菱形，从它的年份起出现。只放史实（某人某年在某地发表了什么），不带任何效果数值。
//   place：[纬度, 经度, 地名]；evidence：0 弱、1 中、2 强
export const SOURCES = [
  { id: 'thomasius', year: 1705, place: [51.48, 11.97, '哈雷'], name: '托马修斯《论刑讯应从基督徒的法庭中废除》', evidence: 2,
    why: '哈雷大学的法学教授，拉丁文论文 De tortura ex foris Christianorum proscribenda；早期德意志反对刑讯的代表作' },
  { id: 'beccaria', year: 1764, place: [45.46, 9.19, '米兰'], name: '贝卡里亚《论犯罪与刑罚》', evidence: 2,
    why: '书中有专章反对用刑讯取得口供；1766 年译成法文后在欧洲广为流传' },
  { id: 'sonnenfels', year: 1775, place: [48.21, 16.37, '维也纳'], name: '索嫩费尔斯《论废除刑讯》', evidence: 1,
    why: '维也纳大学教授，向玛丽亚·特蕾莎主张废除；书（Über die Abschaffung der Tortur）因审查在苏黎世印行，这里按他主张的地方算维也纳' }
];
