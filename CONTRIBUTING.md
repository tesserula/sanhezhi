# 参与山河志

[中文首页](README.zh-CN.md)　·　[English](README.md)　·　[玩家手册](docs/guide.md)　·　[现有问题](https://github.com/yorkiemakoto/sanhezhi/issues)　·　[制作工具](tools/README.md)

地图考证、玩法反馈、文档修订和代码改进都很有帮助。即使只知道一处地名写错了，也可以直接[开一个 Issue](https://github.com/yorkiemakoto/sanhezhi/issues/new)。

## 怎样描述一个问题

- **战役和城建**　写下剧本、势力、城名、游戏内日期和最短复现步骤。涉及收支时，附上操作前后的账目。
- **画面和操作**　说明浏览器、设备和输入方式。附上观景链接、截图或短录屏。战场问题可以先在[天水演武](https://yorkiemakoto.github.io/sanhezhi/#演武)试一次，方便其他人从同一阵型出发。
- **地理和史料**　说明地点、年代和依据，比如文献卷次、考古报告页码或遗址坐标。已有取舍见[历史地理与复原范围](docs/历史地理.md)。

## 在本机改一处试试

使用 Git 和 Node.js 20 或以上版本。游戏运行、构建和单元测试所需的依赖已随仓库提供。准备提交改动时，可以克隆自己的 fork 并新建分支。

```sh
git clone https://github.com/yorkiemakoto/sanhezhi.git
cd sanhezhi
npm start
```

打开 [本机开发版](http://127.0.0.1:4173/)，改动后刷新。在另一个终端切到同一目录运行测试。

| 想验证什么 | 命令 |
| --- | --- |
| 全部单元测试和站点文件清单 | `npm test` |
| 开局势力、行军和城池易主 | `node --test tests/campaigns.test.js tests/realm.test.js` |
| 新修一条路对粮运的影响 | `node --test tests/live.test.js tests/roads.test.js` |
| 武将、战法和战场镜头 | `node --test tests/battle.test.js tests/battle-camera.test.js` |
| 城关位置、地形与河网 | `node --test tests/world.test.js` |

`npm run build` 在根目录生成 `山河志.html`，可以断网后双击测试。直接通过文件管理器打开 `index.html` 也会跳转到这个文件。使用 `npm start` 则直接读取源码。

修改界面或加载流程时，还可以用 Chrome 和 Playwright 运行[浏览器测试](tools/README.md#浏览器测试)。例如，先用 `npm run build:pages` 生成 `dist/`，再让 `tests/battle-loading.cjs` 从 [Pages 预览地址](http://127.0.0.1:4173/dist/) 加载，能检查部署到子目录后贴图是否仍然可用。

```sh
GAME_URL=http://127.0.0.1:4173/dist/ node tests/battle-loading.cjs
```

## 提交改动

欢迎向 `main` 提交 Pull Request。说明改了什么、玩家会看到什么，以及如何验证。画面改动可以附同一机位、同一时辰的前后对照。涉及存档时，请说明已有进度会怎样处理。

自研代码采用 [MPL-2.0](LICENSE)。新增源码文件时，请在文件头用相应语言的注释标明 `SPDX-License-Identifier: MPL-2.0`。第三方代码保留原有许可与版权声明。

`dist/` 和 `山河志.html` 都是本机构建产物，Git 会忽略它们。引入新模型、字体或纹理时，请注明来源、作者与许可范围，保留对应的署名文件，更新[资源说明](NOTICE.txt)。

## 目录结构

| 位置 | 职责 |
| --- | --- |
| [index.html](index.html)、[src/main.js](src/main.js)、[src/game.js](src/game.js) | 页面与脚本加载顺序、游戏入口、初始城池与人物数据 |
| [src/campaign/](src/campaign/) | 战役控制器、Worker 模拟、军队调度、顶栏和天下界面 |
| [src/city/](src/city/) | 城内规划、营造目录、道路和建造交互 |
| [src/world/](src/world/) | 地理投影与大地图镜头，`cities/` 负责城郭建筑，`render/` 负责地形、水面和光照 |
| [src/battle/](src/battle/) | 战斗结算、战场界面、相机、兵种、骨骼与动作 |
| [src/styles/](src/styles/) | 基础样式、战役和战场样式 |
| [assets/](assets/)、[data/](data/)、[vendor/](vendor/) | 游戏美术资源、地形与剧本数据、第三方库及署名 |
| [tools/](tools/README.md)、[tests/](tests/)、[docs/](docs/) | 构建与素材制作、自动化测试、图录与设计记录 |

战役和战斗规则同时供浏览器 Worker 与 Node.js 测试使用。战场按部队结算伤亡，镜头与渲染帧率不参与伤害计算。新增脚本和样式时在 `index.html` 中登记，动态加载的贴图和模型见 [tools/site.cjs](tools/site.cjs) 与 [tools/textures.json](tools/textures.json)。

## GitHub Pages

[在线版](https://yorkiemakoto.github.io/sanhezhi/) 由 `gh-pages` 分支根目录发布。推送 `main` 不会自动更新站点。

1. 在本机运行 `npm run build:pages`，预览 `dist/` 中的游戏与图录。
2. 确认 `origin` 和当前工作区内容后运行 `npm run deploy`。命令先运行测试，再把站点文件推送到 `origin/gh-pages`。内容未变化时跳过推送，整个过程不会切换源码分支。
3. 首次部署自己的仓库时，在 **Settings → Pages** 选择 **Deploy from a branch**，指定 **gh-pages** 和 **/ (root)**。静态资源使用相对路径，可从项目子目录加载。
