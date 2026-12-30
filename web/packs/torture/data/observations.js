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
// 数据由使用者提供，目前是空的。
export const OBSERVATIONS = [
];
