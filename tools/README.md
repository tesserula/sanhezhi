# 离线地图与实机工具

所有命令在项目根目录执行。运行游戏、构建单文件或执行 `npm test` 仅需项目中已附带的数据和 Node.js。以下工具用于重新制作素材。

## 市井行人

运行 `node tools/import-townsfolk.cjs /path/to/exports`。转换依赖 `three@0.160.1`、`sharp@0.35.6`、`meshoptimizer@0.24.0` 和 `three-mesh-bvh@0.8.3`。脚本读取这批八个单网格、内嵌贴图的 Meshy 静态 GLB。可以保留导出原名，也可以按下表命名。

| 文件 | 角色 | 文件 | 角色 |
| --- | --- | --- | --- |
| 01-commoner.glb | 短褐布衣 | 05-vendor.glb | 包巾市贩 |
| 02-weaver.glb | 青襦织妇 | 06-elder.glb | 乡里老丈 |
| 03-porter.glb | 码头脚夫 | 07-matron.glb | 黛裙老妇 |
| 04-merchant.glb | 绛袍行商 | 08-silk.glb | 藕色绢衣 |

转换会重建 `assets/town_mesh.bin` 和八组颜色、表面贴图。原件保持不变。只调整 `tools/town-rig.cjs` 里的关节、衣摆或鞋底采样时，可在命令最后加 `--reuse` 复用本机 `raw/town/` 中的减面和环境遮蔽缓存。换用其他模型时要重新标定肩、肘、腕、衣摆、脚踝和 `src/world/people/material.js` 中的眼睛位置。

运行 `node --test tests/people.test.js` 检查网格、落脚、握点和避让。运行 `npm start` 后，可在装有 Playwright 和 Chrome 的环境运行 `node tests/people.cjs`，检查桌面和触屏下的晴雨切换、靠近行人、码头作业以及返回街市时的资源复用。模型更新后重新构建单文件和 Pages 版本。

## 步卒试模

在项目根目录运行 `node tools/import-infantry.mjs /path/to/fbx-folder`，目录需包含本次 Meshy Armored Sentinel 的 Mixamo 动画 FBX 和四张同名 PNG。转换脚本依赖 `three@0.160.1` 和 `sharp@0.35.6`，仅重建时需要。它会覆盖 `assets/battle_infantry*` 和图册的 `infantry-motions.bin`。换模型需重新校准手掌方向、甲裙权重、脸部贴图和骨架比例。

在上述 FBX 数据就绪后，运行 `node tools/detail-infantry.mjs /path/to/Meshy_AI_Armored_Sentinel_20261226_texture.glb`。该脚本另需 `meshoptimizer@0.24.0`、`three-mesh-bvh@0.8.3`。对齐参数专用于同一个步卒的静态高模。脚本按最近三角面的重心坐标迁移蒙皮权重，将 56 根骨骼和 7 段动画写入本机 `raw/infantry-hd.glb`，并输出战场用的 `assets/battle_sentinel*`。高模保留全部 1,558,920 个三角面和原贴图。战场的近、中、远景均从这份 GLB 生成，分别使用 131,991、19,499 和 1,550 面。远景将原贴图的颜色写入顶点。

本机导入后再运行 `node --test tests/infantry.test.js`，会额外核对动作文件的逐帧数据。用 `/?focus=sword#演武` 和 `/?focus=spear#演武` 查看战场近景，旧 FBX 仅用于离线绑定与本机图册对照。战场沿用现有武器与肢体接触解算。单文件和 Pages 构建均不携带完整高模、原始动作库或对照影片。

## 环首刀、矛头与漆盾

在项目根目录运行 `node tools/import-arms.mjs Shield.glb Saber.glb Spearhead.glb`，依次传入这批 Meshy 的 Ancient Shield、Ancient Saber 和 Ancient Spearhead 原件。转换依赖 `meshoptimizer@0.24.0` 和 `sharp@0.35.6`。脚本只重建 `assets/battle_arms*`。换用其他原件时请重新校准轴向、握点和套筒位置。

| 部件 | 原始三角面 | 近景 | 中景 |
| --- | ---: | ---: | ---: |
| 漆盾 | 832,958 | 32,000 | 596 |
| 环首刀 | 107,518 | 11,500 | 430 |
| 矛头 | 164,070 | 6,400 | 272 |

近景共用颜色、法线与金属度粗糙度图集。中景的盾牌先合并接缝，再用原件正反面的正交投影重建纹样。远景沿用轻量兵群，盾牌复用同一组投影。盾背握把、枪杆和红缨沿用战场骨架。武将保留专用兵器。

使用 `/?focus=sword&view=arms#演武`、`/?focus=spear&view=arms#演武` 或 `/?focus=archer&view=arms#演武` 近观。井号前追加 `&arms=source` 保留红黑原色，追加 `&arms=original` 可对照旧装备。运行 `node --test tests/arms.test.js` 检查网格、贴图分区与刃尖位置。修改资源后用 `npm run build` 更新离线版。

## 战场加载与镜头检查

切换模型后运行 `npm run build` 和 `npm test`。启动本机服务后，用安装了 Playwright 和 Chrome 的环境运行 `node tests/battle-loading.cjs`，检查慢速资源、首帧、重试和切换兵种。运行 `node tests/battle-ui.cjs` 验证本机与离线版的战役读档、演武和操作。

`node --test tests/battle-camera.test.js` 检查地形拾取、缩放落点、转向、视野范围和键盘速度。运行 `node tests/battle-camera.cjs` 在 Chrome 演武场检查鼠标、触控板事件、触屏、键盘、小地图和布阵指令。测试会记录演武页面发出的命令，确认转镜或双指操作没有误发军令。

`node tests/duel.cjs` 会在独立存储中实测 `play.html?duel=1#演武` 和战役单挑，覆盖触屏、暂停画面、交锋音效、战中读档、自动结算和纪事。`node tests/duel-practice.cjs` 检查点将、换边、练招链接、亲试、动作定位、转镜复位、拆招试演、暂停绘制与小屏布局。两者都可加 `--flat` 检查无 WebGL 时的战术图，用 `GAME_URL` 指向本机服务、`dist/` 网址或离线文件。`node --test tests/duel*.test.js` 检查结算、存档、落蹄与交锋点，还会逐帧比较播放和直接定位的骨骼矩阵。

`src/battle/duel.js` 在模拟中结算每合。第一击写入战意损失和气力，若有第二击，将出招方、类型和待扣点数写入 `reply`。时钟越过 `timing.reply` 时只结算一次。`duel-replay.js` 从实战记录还原交锋前、两击之间和交锋后的状态。`duel-study.js` 调用 `study()` 在独立副本上推演到第二击的时刻，`rehearse()` 只播放这一合。

`duel-roster.js` 和 `duel-training.js` 只在演武中提供换将和练招。打开 `play.html?duel=1&hero=赵云&foe=张郃&train=skill#演武` 可直接检查回马枪。`train` 接受 `thrust`、`guard`、`feint`、`counter`、`yield`、`lure` 和 `skill`。练连招时会先用同一套规则执行铺垫的上一合。

`duel-motion.js` 定义起手、交锋、马步、收势和动作定位。`duel-scene.js` 负责机位、火星和临时军阵。`rig.js` 约束手腕、杆尾与马蹄，`nature.js` 更新落蹄处的草地。兵器、单蹄、发力、马嘶和军阵音效合在 `assets/audio/duel-fx.mp3`。替换时一并核对 `src/audio.js` 的音效分段和战场预加载测试。

改动武将数值、绝技或拆招算法后，可用 `node tests/duel-roster.cjs` 在三档难度下遍历全名册，每对武将交换双方各打一场，逐合比对实战与拆招结果。脚本采用固定策略和种子，便于重现差异。

## 战马与鞍具

在项目根目录运行 `node tools/import-horse.cjs /path/to/Meshy_AI_Horse_Model_20261226_image-to-3d-texture.glb`，转换依赖 `meshoptimizer@0.24.0` 和 `sharp@0.35.6`。脚本读取这匹无骨骼的静态马，校准四蹄、膝关节、飞节、头颈和马尾，输出 `assets/battle_horse*`，保留原件。替换原件需要重新校准绑定和 `src/battle/equipment.js` 里的鞍具尺寸。

近景与主将使用 107,980 面，中景使用 17,999 面，二者共用毛色、法线和金属度粗糙度贴图。远景使用 2,370 面和从原图采样的顶点色。马身与马具共用骑兵的骨骼姿势，缰绳由口衔和骑手左手共同定位。单文件版对嵌入的战场网格使用 DEFLATE 无损压缩，网页版本直接读取二进制文件。

打开 `/?view=horse#演武`，点「开战」观看起跑和冲锋。用 `/?view=horse&horse=original#演武` 在同一机位查看原坐骑。运行 `node --test tests/horse.test.js tests/battle-motion.test.js` 检查网格、绑定、落蹄与缰绳。修改资源后运行 `npm run build` 更新离线版。

## 弓兵与战场画风

用上面的转换依赖运行 `node tools/detail-infantry.mjs /path/to/Meshy_AI_Ancient_Warrior_Model_20261226_image-to-3d-texture.glb --archer`。弓兵的 17 个骨骼节点及蒙皮权重由 `tools/archer-rig.mjs` 根据这份原件的 A 姿势生成。文件 `raw/archer-hd.glb` 保留 717,104 个三角面和原始贴图，包含绑定，未烘焙动画。战场以实时骨架驱动取箭、开弓、撒放和换刀。近景和中景分别为 131,992 和 19,499 面，共用 4K 颜色、2K 法线与 2K 金属度粗糙度贴图。远景使用带顶点色的 1,550 面网格。

打开 `/?focus=archer#演武` 查看写实弓兵。开战后按空格暂停，右键拖动镜头，检查箭尾与拉弦手的位置。修改资产后运行 `npm run build` 更新单文件。

## 重建地图

使用 Python 3.9、`tools/requirements.txt` 中的版本和可执行的 `cwebp`。第一次获取基础数据需要联网。地形拼接和重投影会占用数 GB 临时空间和内存。

```sh
export SDC_CACHE="$PWD/.map-cache"
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tools/requirements.txt
python tools/fetch_basemaps.py
python tools/fetch_relief.py
python tools/relief.py dem shores
python tools/gazetteer.py
python tools/regional.py fetch build
python tools/eastern.py
python tools/gradient.py
python tools/vegetation.py
python tools/eurasia.py
python tools/western.py
node tools/live-sites.cjs
npm run build
npm test
```

- `SDC_CACHE/raw` 保存 Natural Earth、Blue Marble 和 Mapzen 原始输入。基础图层会核对 SHA-256，已缓存的高程切片可重复使用。初次构建请检查下载日志，避免缺块。高程切片属于外部维护的数据，未来的更新可能造成差异。
- 仅重建外围地形时，设置 `SDC_CACHE` 后运行 `python tools/eurasia.py`。脚本会下载缺少的资料，生成 `data/eurasia.bin`。文件包含 4 公里网格的高程、干湿度、水域、植被和简化河道。测试页面加载、远景缩放和离线书签时，先运行 `npm run build`，再启动本机服务并执行 `node tests/world-camera.cjs`。
- `SDC_OUTPUT` 可重定向地理输出，默认为项目的 `data` 目录。要独立检验重建结果，可在执行 Python 脚本前设置 `export SDC_OUTPUT="$SDC_CACHE/check"`。游戏、测试与单文件构建始终从项目 `data` 目录读取。
- `places.tsv` 维护城关名、州郡与古称、经度、纬度、阵营、等级、地形分类和今址。`walls.json` 保存三座重点城邑的外垣。行序对应游戏地点编号，改变顺序或数量需同步调整规则、观景镜头、测试与存档版本。
- `western.tsv` 维护西域、中亚、印度及周边和中东的 31 处城址。`western.py` 读取东部测绘结果与 `eurasia.bin`，以地形和水域为约束连接陆路，追加区间高程图。局部重建时请从未追加西部城邑的东部测绘结果开始。
- `eastern.tsv` 维护海东、三韩和倭地聚落。基础舆图和局部图生成后，`eastern.py` 在原有编号末尾追加城址、地形和路线，按海陆格交界点划分行军与渡海区段。重复生成时先重建基础舆图与局部图，最后运行 `node tools/live-sites.cjs`。
- `streams.tsv`、`bends.tsv` 与 `channels.py` 补绘河网，`passes.tsv` 控制部分线路经过的地标，`vistas.tsv` 指定山川观景点。`gazetteer.py` 输出 `gazetteer.js` 和 `terrain.bin`，`regional.py` 输出 `detail.bin`。
- `gradient.py` 和 `vegetation.py` 生成 `slope.webp`、`biome.webp`。运行时着色器读取坡度、植被与亮度信息。请保留[作者与数据署名](../data/NOTICE.txt)。

## 实机图像、图录与视频

使用已安装的 Google Chrome 和可由 Node.js 加载的 Playwright。录制视频还需要支持 libx264 的 FFmpeg。启动 `npm start`，在另一终端设置浏览器依赖。

```sh
npm install --prefix "$PWD/.map-cache/browser" playwright
export NODE_PATH="$PWD/.map-cache/browser/node_modules"
node tools/capture-vistas.cjs
node tools/capture-vistas.cjs --antiquities
node tools/catalog.cjs
node tools/film.cjs stills
node tools/film.cjs
npm run build
```

这些命令分别更新 `assets/vistas.webp`、`assets/antiquities.webp`、`docs/城邑图录.html`、`docs/screenshots` 中的预设镜头、`docs/山河志-三维实机.mp4` 和离线文件。`node tools/film.cjs draft` 只试拍部分帧。

实机取景工具和浏览器测试默认打开 `http://127.0.0.1:4173/play.html`。通过 `GAME_URL` 指定项目目录时，工具会自动补上 `play.html`。也可以直接指定游戏页面或离线 HTML 文件的网址。

### 舟船与港口

`src/world/ports.js` 保存河段里程、岸别、海岸朝向、泊位与通航范围。`src/world/render/ships.js` 用米建模，局部 +Z 指向船头，Y 为零处是水线。`src/world/render/harbors.js` 管理港区、随船镜头和按视距加载的模型。同一船型的远近模型、行驶与停泊状态分别缓存。

更改船型或港址后，先运行 `node --test tests/ports.test.js`，启动本地服务后再运行 `node tests/ports.cjs` 核对实景水线和操作。运行 `node tools/capture-vistas.cjs --ports` 重新拍摄名录缩略图，写入 `assets/port-views.webp`。缩略图和卡片按相同的港口编号排列。

## 实时战役的地块与模拟

- `node tests/western.cjs` 实测三维、二维地区筛选、安息调兵、天竺换城和跨剧本存档恢复，并验证五处近景。
- `node tests/eastern.cjs` 在 Chrome 实测倭地选局、城邑检索、海峡增援、随船镜头与城内观景。

- `node tools/live-sites.cjs` 按城墙、城门、河岸、地形和实际街巷生成 `data/live-sites.js`，让开局院落避开官道。修改地形、城图或街道后重新运行，再检查 `npm test` 和 `node tests/realm-cities.cjs`。数组下标对应城内存档地号，已有存档依赖其顺序。成都保留原版 12 处空地。
- 路种的稳定编号、宽度、相对速度和每 48 米造价在 `src/city/catalog.js`。浏览器与 Worker 共用 `src/city/curves.js` 和 `src/city/roads.js` 计算曲线、路口、临街用地和工程报价。`src/city/road-ui.js` 负责指针预览，Worker 复核后才扣款。通行按路段长度除以速度选路，水井按实际路长算范围。
- `node tools/live-bench.cjs` 用正式模拟代码在全境简算下推进 720 日，每日生成一次快照与自动存档字符串。输出每个游戏日的均值与耗时分位数。该测试不含线程通信、浏览器存储和画面渲染。
- `src/campaign/simulation.js` 和 `src/campaign/armies.js` 维护两套数据。本地账簿记录各城路网、营建、粮库、岗位和征募，全图战役记录归属、在途部队及异地驻防。原版自动存档保留在 `shanhe.chengdu.legacy`，实时自动进度沿用 `shanhe.chengdu.1`，手动位为 `shanhe.realm.archive.2`。

## 营造设施缩略图

本机服务运行时，执行 `node tools/facility-icons.cjs`，用成都的三维院落模型生成 `assets/facilities.webp`。建造栏和经营簿共用这张图。调整布局或模型后可重新生成，再运行 `npm run build` 更新离线版。只改数值时无需重画。

## 浏览器测试

在上述终端保留 `NODE_PATH`，确保默认端口服务运行，且生成的游戏和图录均为最新版本。

```sh
node tests/website.cjs
node tests/play.cjs
node tests/audio.cjs
node tests/realm.cjs
node tests/command.cjs
node tests/realm-map.cjs
node tests/weather.cjs
node tests/ports.cjs
node tests/antiquities.cjs
node tests/campaigns.cjs
node tests/columns.cjs
node tests/realm-cities.cjs
node tests/live.cjs
node tests/governance.cjs
node tests/rivals.cjs
node tests/live-build.cjs
node tests/roads.cjs
node tests/landscape.cjs
node tests/lighting.cjs
node tests/battle-ford.cjs
node tests/live-hud.cjs
node tests/live-sidebar.cjs
CYCLES=2 node tests/cities.cjs
node tests/catalog.cjs
```

- `website.cjs` 核对官网首屏加载、窄屏导航、影音播放、史料链接、进入和返回游戏、旧书签。
- `play.cjs` 测试离线和本机服务的地图操作、观景、无界面截图、旧链接、存档保护和 WebGL 恢复。
- `realm.cjs` 测试跨城营造、汉中出征、攻取并接管天水、太守与外交、换势力和在途读档。可用 `MODE=desktop`、`touch`、`flat` 或 `packed` 分别运行键鼠、模拟触屏、二维兼容或离线单文件测试。
- `command.cjs` 从汉中向天水发兵，检查主将和留守人选、在途读档、临阵胜算、部署与战中结算、撤回后的任职。覆盖桌面与模拟触屏，可设置 `COMMAND_SHOTS` 保存截图。
- `lighting.cjs` 从成都夜雨书签冷启动，检查灯火像素、近看街市、雨地倒影、切换晴昼及离开观景后的天气恢复。也会经过吴郡、长安和太湖。
- `battle-ford.cjs` 用演武骑兵走过河滩，逐次检查落蹄水花是否在实际水面范围内，确认暂停后水花数量保持不变。
- `weather.cjs` 对比云层开关、雨雪和风沙实际渲染的像素，核对城市预报、跨日存读档、观景预览、窄屏布局及二维舆图。`npm test` 中的 `weather.test.js` 覆盖战役历、天气场连续性、海拔、风向和不同区域的季节差异。
- `realm-map.cjs` 验证地图点选、观景时暂停、键盘切城、11 种宽高、战役菜单和旧书签恢复实时进度。
- `antiquities.cjs` 检查桌面与手机上的遗迹导航、特写机位、汉塞名录、跨年代田庄和存档保护。调整观景点后运行 `node tools/capture-vistas.cjs --antiquities`，重新拍摄八处遗迹和两个早期剧本机位，写入 `assets/antiquities.webp`。
- `campaigns.cjs` 在本机和离线版测试选局、将领调任、自然昼夜和跨剧本读档。`columns.cjs` 用真实时钟验证出征、近景随军、中途暂停、读档和抵达。可设置 `CAMPAIGN_SHOTS` 为现有截图目录。
- 跨日工程和长期战役的浏览器测试用 `fast-clock.cjs` 将测试 Worker 的时钟加快 24 倍。选局与随军测试沿用正常速度。
- `realm-cities.cjs` 按默认剧本各方开局领地逐城轮换，检查每座城的城郊、城郭与补建定位画面、WebGL 状态和场景缓存。
- `node tests/landscape-fps.cjs` 单独运行战役模式下的十组平移、旋转和缩放测试，记录实际绘制尺寸、平均帧率、P95 和最长帧间隔。比较版本时使用相同浏览器和设备，关闭其他渲染测试。
- `landscape.cjs` 在横屏和竖屏读取官道遮罩，核对路心至路肩的距离、草根与地形的高度差、草石批次上限、气候差异和跨区返回后的植被位置。切换四季时也检查远景是否关闭近处的草丛和碎石。
- `governance.cjs` 用键鼠、触屏从成都开局，核对草案推算、用地规划、工费不足后复工、两旬织锦、施令范围、辖城总账、读档及小屏布局。设置 `GOV_SHOTS` 为本地输出目录可保存实机截图。
- `rivals.cjs` 通过浏览器检查诸侯动向、增援预览、议和撤令和真实敌军抵达后的守城部署。设置 `RIVAL_SHOTS` 可导出实机截图。测试只加速 Worker 的时钟。
- `rivals.test.js` 检查九个剧本的开工、调粮、预警、改令、集结、驰援、接管与跨季读档。`src/campaign/rivals.js` 负责决策，城建、招募和出兵仍由 `simulation.js` 与 `armies.js` 记账，`intelligence.js` 读取战役快照来展示军情。
- `governance.test.js` 使用战役默认的规划与城令流程。`live.test.js`、`roads.test.js` 和 `realm.test.js` 以 `legacyEdits` 重放旧版工程，用于保留对旧档、几何、路网和生产规则的测试。浏览器的战役 Worker 始终依照规划审办。
- `live-build.cjs` 检查营造栏的鼠标和键盘预览、数字键选取、留地、在建、限建与工曹折价，并验证不同屏宽下的触屏操作和北郊最下排地块能否点到。
- `live-hud.cjs` 分别检查本机与离线顶栏的时令、倍速、明细跳转、关闭时的误拆保护、触屏布局和大额库存。测试用的跨季存档只写入独立浏览器上下文。
- `live-sidebar.cjs` 检查侧栏收放、详情展开、预选建造、快进立村和窄屏操作。
- `roads.cjs` 在成都官道旁修四条等长支路，检查报价、扣款与路段详情。另测弧线、连续曲线、连接线、连修、吸附、划区、供水、拆除与读档，覆盖本机、离线、触屏和二维模式。设置 `ROAD_SHOTS` 为已有目录可保存实机图。`npm test` 中的 `roads.test.js` 逐条验证 610 条路线陆段能否接出支路，并在 272 座城邑与关隘各修路、建坊一次，还核对车马速度、通行选路、改铺复通和旧存档。
- `live.cjs` 验证成都经营的默认模式、七组营造、切组取消草案和实际施工。验证工曹折扣、县署调赋、招贤馆任命以及经营簿。还检查切换视角、户籍、读档、城内街坊与城图一致、12 处空地临街、补建确认及禁拆，覆盖本机服务、离线文件、触屏模拟和无 WebGL 的兼容视图。
- `cities.cjs` 连续渲染各城与山川，检查 WebGL、缓存和近景切换。`CYCLES` 控制遍历城关的轮数。
- `catalog.cjs` 测试图录筛选、缩略图、城市与山川跳转、窄屏和战役进度，兼顾在线与离线入口。

验证 Pages 项目子路径时，先在本地将 `dist/` 挂载到 `/sanhezhi/`。可在项目根目录执行以下命令，再在测试终端设置 `export GAME_URL=http://127.0.0.1:4188/sanhezhi/`。此时官网位于 `/sanhezhi/`，游戏位于 `/sanhezhi/play.html`。

```sh
npm run build:pages
mkdir -p .map-cache/preview
ln -sfn "$PWD/dist" .map-cache/preview/sanhezhi
python3 -m http.server 4188 --bind 127.0.0.1 --directory .map-cache/preview
```

