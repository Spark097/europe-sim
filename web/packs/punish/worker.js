// 在背景线程跑推演，画面不卡；跑完一次就送回一次。规则见 rule.js。
import { simulate } from './rule.js';

let space = null;
onmessage = ({ data }) => {
  if (data.space) { space = data.space; return; }
  const { job, k, together, seed, frames } = data;
  const r = simulate({ space, together, seed, frames });
  const buffers = r.concepts.flatMap(c => [...c.frames.map(f => f.buffer), ...c.counts.map(n => n.buffer)]);
  postMessage({ job, k, r }, buffers);
};
