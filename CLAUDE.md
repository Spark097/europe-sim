# 欧洲推演地图

在欧洲与地中海的格子上跑推演：几个群体按规则占格，换随机种子跑很多次，看结局的分布。第一个推演是尼采的「惩罚的谱系」。推演的结论来自设定，不是史实；数值是设定的地方要在页面和说明里写明。

## 开工前

先同步 `main`（可能有别的会话已经推了新提交）：`git fetch origin && git merge --ff-only origin/main`。不能快进时用一般合并，不要强推。

任务清单在 `docs/tasks.md`，按阶段做；每个阶段结束都停下汇报、等确认，做完一项就勾掉。

技术和数据来源这类选择，你直接定首选，在汇报里写明理由和最可能错在哪，不用停下来等我；只有花钱、删除、对外发消息、改授权才先问我。阶段结束照常汇报。

## 目录

- `web/index.html`：外壳，默认载入 `punish`；`web/packs/punish/`：规则 `rule.js`（不碰画面）、画面 `pack.js`、样式、数据
- `web/packs/torture/`（`?pack=torture`）：废除酷刑。「记录」看法只放史实；「差值」看法拿几种说法去猜它（`model.js`，参数由 `checks/fit.mjs` 调好存在 `data/fit.js`）。数据在 `data/`（`observations.js` 记录、`sources.js` 思想源头、`structure.js` 结构层、`states.json` 邦国归属）
- `web/engine/`：和内容无关的引擎，同一份也用在台湾 Civ 地图（spark097/taiwan）。不能出现任何内容包专用的字眼；改了它，要同步到那边并在两边都跑检查
- `pipeline/europe.py`：底图与格子；`pipeline/torture.py`：1783 年邦国边界转成格子归属（对照表在里面）；`checks/`：检查脚本

前端是没有构建步骤的 JavaScript 模块，管线是 Python；不为换语言重写。

仓库是 GPL-3.0：废除酷刑的邦国边界来自 GPL-3.0 的 historical-basemaps。新加外部数据前先确认授权和它相容。

## 画零件

地图上的任何符号，动手前先读 `PARTS.md`：四条规则、哪些视觉变量已占用。没登记的零件不能上地图；改了零件要同步更新那张表。

## 重建和检查

```bash
python -I pipeline/europe.py     # 重建底图和格子，改了 pipeline/ 才需要
python -I pipeline/torture.py    # 重建废除酷刑的底图、格子和邦国归属
node checks/fit.mjs > docs/torture-fit.md   # 改了废除酷刑的观测、源头、结构层或模型；engine_test 会查 data/fit.js 有没有过期
node checks/engine_test.mjs      # 改了 web/engine/ 或规则，部署前也会自动跑
node checks/ui_test.mjs          # 改了 web/ 的任何东西
```

改了规则或数值，要重跑 30 次看胜场分布，并更新 README 里的数字。改完界面，除了脚本通过，还要打开 `checks/shots/` 里的截图亲眼看，电脑和手机都要看。

`web/` 的改动推到 `main` 就会自动上线。
