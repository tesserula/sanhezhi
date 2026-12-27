# 参与山河志

[中文首页](README.zh-CN.md)　·　[English](README.md)　·　[玩家手册](docs/guide.md)　·　[现有问题](https://github.com/yorkiemakoto/sanhezhi/issues)　·　[制作工具](tools/README.md)

地图考证、玩法反馈、文档修订和代码改进都很有帮助。即使只知道一处地名写错了，也可以直接[开一个 Issue](https://github.com/yorkiemakoto/sanhezhi/issues/new)。

## 怎样描述一个问题

- **战役和城建**　写下剧本、势力、城名、游戏内日期和最短复现步骤。涉及收支时，附上操作前后的账目。
- **画面和操作**　说明浏览器、设备和输入方式。附上观景链接、截图或短录屏。战场问题可以先在[天水演武](https://yorkiemakoto.github.io/sanhezhi/play.html#演武)试一次，方便其他人从同一阵型出发。
- **地理和史料**　说明地点、年代和依据，比如文献卷次、考古报告页码或遗址坐标。已有取舍见[历史地理与复原范围](docs/历史地理.md)。

## 在本机改一处试试

使用 Git 和 Node.js 20 或以上版本。游戏运行、构建和单元测试所需的依赖已随仓库提供。准备提交改动时，可以克隆自己的 fork 并新建分支。

```sh
git clone https://github.com/yorkiemakoto/sanhezhi.git
cd sanhezhi
npm start
```

打开[本地官网](http://127.0.0.1:4173/)或[直接进入游戏](http://127.0.0.1:4173/play.html)，改动后刷新。在另一个终端切到同一目录运行测试。

| 想验证什么 | 命令 |
| --- | --- |
| 全部单元测试和站点文件清单 | `npm test` |
| 开局势力、行军和城池易主 | `node --test tests/campaigns.test.js tests/realm.test.js` |
| 新修一条路对粮运的影响 | `node --test tests/live.test.js tests/roads.test.js` |
| 武将、战法和战场镜头 | `node --test tests/battle.test.js tests/battle-camera.test.js` |
| MoonBit 与 JavaScript 的战斗结果、士兵动作和故障回退 | `node --test tests/battle-engine.test.js` |
| 地形纹理、海岸接缝、城池易主与重绘回退 | `node --test tests/world-raster.test.js` |
| 城关位置、地形与河网 | `node --test tests/world.test.js` |
| 港口、泊位与船行水域 | `node --test tests/ports.test.js` |
| 区域天气、四季和城池预报 | `node --test tests/weather.test.js` |

`npm run build` 在根目录生成 `山河志.html`，可以断网后双击测试。直接通过文件管理器打开 `play.html` 也会跳转到这个文件。使用 `npm start` 则直接读取源码。

修改界面或加载流程时，还可以用 Chrome 和 Playwright 运行[浏览器测试](tools/README.md#浏览器测试)。例如，先用 `npm run build:pages` 生成 `dist/`，再让 `tests/battle-loading.cjs` 从 [Pages 游戏预览地址](http://127.0.0.1:4173/dist/play.html) 加载，能检查部署到子目录后贴图是否仍然可用。

```sh
GAME_URL=http://127.0.0.1:4173/dist/ node tests/battle-loading.cjs
```

## 地图与战场的 MoonBit 模块

运行和打包游戏直接使用仓库里的 [atlas.wasm](assets/atlas.wasm) 和 [field.wasm](assets/field.wasm)。启动 `npm start` 后，打开[天下](http://127.0.0.1:4173/play.html#天下)或[演武](http://127.0.0.1:4173/play.html#演武)。在井号前加上 `?engine=js` 可跳过两个模块，分别进入[天下对照版](http://127.0.0.1:4173/play.html?engine=js#天下)和[演武对照版](http://127.0.0.1:4173/play.html?engine=js#演武)。

| 从页面元素查看当前引擎 | 负责的计算 |
| --- | --- |
| `#world canvas[data-map]` | 地形和势力纹理 |
| `#battlefield[data-formations]` | 阵型与伤亡结算 |
| `.battle-canvas[data-motion]` | 单兵移动、碰撞和索敌 |
| `.battle-canvas[data-legs]` | 中远景步兵的腿部动作 |

[大地图模块](src/world/moonbit/) 每批生成 80 行地形纹理，上下各多读 5 行，海岸滤波和地形起伏都能跨越批次边界。划分势力范围时，先按 320 公里网格索引城池，再查找 290 公里内最近的城池。城池易主只需按归属快照重画颜色和边界。[raster.js](src/world/raster.js) 保留完整的 JavaScript 实现，出错时会重算受影响的纹理。

[战场模块](src/battle/moonbit/) 负责阵型接触、交战宽度、近战伤害、骑兵冲击和齐射伤害。JavaScript 处理军令、AI、战斗时钟和存档。战役 Worker 和画面线程各自实例化同一份模块，演武在主线程运行。伤亡按部队结算，镜头和帧率不影响战果。

每次更新单兵时，[actors.js](src/battle/actors.js) 先采样队形，[engine.js](src/battle/engine.js) 再批量传入目标位置和受击状态。MoonBit 按固定编号保留士兵的运动、碰撞、索敌和攻击状态，阵亡补位时只改变队列顺序。每场最多分配 2,048 个单兵编号，当前八队满编最多显示 1,896 人。若超过容量或单兵计算出错，JavaScript 会从上一帧的完整状态重算这一步并继续。

[步态求解](src/battle/moonbit/legs.mbt) 每批处理 64 名步兵，直接写入 Three.js 使用的骨骼矩阵。落脚点和膝盖位置在该批计算完成后一起生效，盾牌用同一帧的膝盖位置判断避让。近景脚下的坡面采样、骑手与战马动作由 [rig.js](src/battle/rig.js) 处理。某批计算失败时，JavaScript 会从原来的落脚点重算这一批。

### 构建与验证

修改 `.mbt` 文件时需要安装 MoonBit 工具链。当前预编译文件使用 `moon 0.1.20261207` 和 `moonc v1.0.0-rc2+ca74ebe6d`，目标为 `wasm`。构建脚本在 PATH 和 `~/.moon/bin` 中查找 `moon` 及随附的 `moon-wasm-opt`。也可以用 `MOON_BIN` 指定 `moon` 的路径。使用 `-O3` 优化时保留严格浮点运算，便于逐帧回放。

```sh
npm run build:world
npm run build:battle
node --test tests/world-raster.test.js tests/battle-engine.test.js
npm run bench:world
npm run bench:battle
npm run bench:rig
```

三个基准都包含 JavaScript 与 Wasm 之间的读写成本。它们只测 CPU 上的指定步骤，不能据此推算游戏帧率。

- `bench:world` 使用完整地形和城池，预热一次再取五轮中位数，分别记录纹理生成、区域划分和着色。
- `bench:battle` 用同一组天水军令逐步核对 1,500 步，再为每个引擎计时三轮，每轮 1,500 步。只计单兵模拟耗时。
- `bench:rig` 逐字节核对前 180 帧的骨骼矩阵，再运行 1,200 帧。只计全身骨骼更新耗时，包含近景采样和盾牌避让。

提交源码时请一并更新对应的 `.wasm` 文件。用相同工具链运行 `npm run build:world -- --check` 或 `npm run build:battle -- --check` 可逐字节核对，保留现有文件。离线版把两个模块嵌入 HTML，Pages 版将其复制到站点的 `assets/` 目录。

## 提交改动

欢迎向 `main` 提交 Pull Request。说明改了什么、玩家会看到什么，以及如何验证。画面改动可以附同一机位、同一时辰的前后对照。涉及存档时，请说明已有进度会怎样处理。

自研代码采用 [MPL-2.0](LICENSE)。新增源码文件时，请在文件头用相应语言的注释标明 `SPDX-License-Identifier: MPL-2.0`。第三方代码保留原有许可与版权声明。

`dist/` 和 `山河志.html` 都是本机构建产物，Git 会忽略它们。引入新模型、字体或纹理时，请注明来源、作者与许可范围，保留对应的署名文件，更新[资源说明](NOTICE.txt)。

## 目录结构

| 位置 | 职责 |
| --- | --- |
| [index.html](index.html)、[en.html](en.html) | 官网中英文首页、玩法指南、剧本和实机画廊 |
| [history.html](history.html)、[history-en.html](history-en.html) | 中英文史料考据，同一处遗迹沿用相同的页内链接 |
| [src/language.js](src/language.js) | 官网语言选择与旧版 `/#天下` 等游戏链接跳转 |
| [src/website.js](src/website.js)、[assets/site/](assets/site/) | 官网页面交互、主题画、实机图片与影片 |
| [play.html](play.html)、[src/main.js](src/main.js)、[src/game.js](src/game.js) | 页面与脚本加载顺序、游戏入口、初始城池与人物数据 |
| [src/campaign/](src/campaign/) | 战役控制器、Worker 模拟、城政与旬报、军队调度、顶栏和天下界面 |
| [src/city/](src/city/) | 城令、用地需求与工队审核、营造目录、道路和规划交互 |
| [src/world/](src/world/) | 地理投影与大地图镜头，`cities/` 负责城郭建筑，`render/` 负责地形、水面和光照 |
| [src/battle/](src/battle/) | 战斗结算、战场界面、相机、兵种、骨骼与动作 |
| [src/world/moonbit/](src/world/moonbit/) | 地形、海岸与势力纹理 |
| [src/battle/moonbit/](src/battle/moonbit/) | 单兵运动、步态、碰撞、阵型接触与伤害计算 |
| [src/styles/](src/styles/) | 基础样式、战役和战场样式 |
| [assets/](assets/)、[data/](data/)、[vendor/](vendor/) | 游戏美术资源、地形与剧本数据、第三方库及署名 |
| [tools/](tools/README.md)、[tests/](tests/)、[docs/](docs/) | 构建与素材制作、自动化测试、图录与设计记录 |

战役和战斗规则同时供浏览器 Worker 与 Node.js 测试使用。战场按部队结算伤亡，镜头与渲染帧率不参与伤害计算。新增游戏脚本和样式时在 `play.html` 中登记，动态加载的贴图和模型见 [tools/site.cjs](tools/site.cjs) 与 [tools/textures.json](tools/textures.json)。

## 官网与检索

首页和史料页的正文直接写在 HTML 中。修改剧本、城邑数或史料时，同步核对页面介绍、结构化数据和 [llms.txt](llms.txt) 中的事实与链接。新增独立页面时，在 [tools/pages.cjs](tools/pages.cjs) 登记资源，并更新 [sitemap.xml](sitemap.xml)。站点地图只列正式页面，游戏内的机位和剧本书签沿用片段标识。

当前官网地址是 `https://yorkiemakoto.github.io/sanhezhi/`。换域名或部署个人分支时请同步更新各页的规范网址、分享预览、结构化数据与上面两份索引。搜索爬虫的 robots.txt 由域名根目录管理。

## GitHub Pages

推送到 `main` 后，[Deploy GitHub Pages](.github/workflows/pages.yml) 自动运行 `npm test` 和 `npm run build:pages`。只有两步都成功才会把 `dist/` 发布到 GitHub Pages，更新[官网](https://yorkiemakoto.github.io/sanhezhi/)和[游戏](https://yorkiemakoto.github.io/sanhezhi/play.html)。测试或构建失败时，线上保留上次发布的版本。

- 本地预览可运行 `npm run build:pages` 和 `npm start`，分别打开[官网](http://127.0.0.1:4173/dist/)和[游戏](http://127.0.0.1:4173/dist/play.html)。
- 在 [Actions → Deploy GitHub Pages](https://github.com/yorkiemakoto/sanhezhi/actions/workflows/pages.yml) 查看进度和日志。要重新发布，点 **Run workflow** 并选择 `main`，或用已登录的 GitHub CLI 运行 `npm run deploy`。两种方式都会构建远端 `main`，本机未推送的改动不会上线。
- 在自己的仓库首次启用时，在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。若 `github-pages` 环境限制了部署分支，请允许 `main`。工作流使用 GitHub 提供的临时凭据。
- 若自己的仓库仍使用 **Deploy from a branch**，可选 `gh-pages` 的根目录并运行 `npm run deploy:branch`。此命令会测试本机工作区，将构建结果推送到 `origin/gh-pages`。本项目的自动发布流程不会更新该分支。
