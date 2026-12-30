// 在背景线程跑推演，画面不卡；跑完一次就送回一次。规则见 rule.js。
import { simulate } from './rule.js';

let space = null, world = null;
onmessage = ({ data }) => {
  if (data.space) { ({ space, world } = data); return; }
  const { job, k, opt } = data;
  const r = simulate({ space, world, ...opt });
  const buffers = r.concepts.filter(Boolean).flatMap(c => [...c.frames.map(f => f.buffer), ...c.counts.map(n => n.buffer), c.first.buffer, c.from.buffer]);
  postMessage({ job, k, r }, buffers);
};
