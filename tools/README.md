# 离线地图与实机工具

所有命令在项目根目录执行。运行游戏、构建单文件或执行 `npm test` 仅需项目中已附带的数据和 Node.js。以下工具用于重新制作素材。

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
python tools/gradient.py
python tools/vegetation.py
node tools/live-sites.cjs
npm run build
npm test
```

- `SDC_CACHE/raw` 保存 Natural Earth、Blue Marble 和 Mapzen 原始输入。基础图层会核对 SHA-256，已缓存的高程切片可重复使用。初次构建请检查下载日志，避免缺块。高程切片属于外部维护的数据，未来的更新可能造成差异。
- `SDC_OUTPUT` 可重定向地理输出，默认为项目的 `data` 目录。要独立检验重建结果，可在执行 Python 脚本前设置 `export SDC_OUTPUT="$SDC_CACHE/check"`。游戏、测试与单文件构建始终从项目 `data` 目录读取。
- `places.tsv` 维护城关名、州郡与古称、经度、纬度、阵营、等级、地形分类和今址。`walls.json` 保存三座重点城邑的外垣。行序对应游戏地点编号，改变顺序或数量需同步调整规则、观景镜头、测试与存档版本。
- `streams.tsv`、`bends.tsv` 与 `channels.py` 补绘河网，`passes.tsv` 控制部分线路经过的地标，`vistas.tsv` 指定山川观景点。`gazetteer.py` 输出 `gazetteer.js` 和 `terrain.bin`，`regional.py` 输出 `detail.bin`。
- `gradient.py` 和 `vegetation.py` 生成 `slope.webp`、`biome.webp`。运行时着色器读取坡度、植被与亮度信息。请保留[作者与数据署名](../data/NOTICE.txt)。

## 实机图像、图录与视频

使用已安装的 Google Chrome 和可由 Node.js 加载的 Playwright。录制视频还需要支持 libx264 的 FFmpeg。启动 `npm start`，在另一终端设置浏览器依赖。

```sh
npm install --prefix "$PWD/.map-cache/browser" playwright
export NODE_PATH="$PWD/.map-cache/browser/node_modules"
node tools/capture-vistas.cjs
node tools/catalog.cjs
node tools/film.cjs stills
node tools/film.cjs
npm run build
```

这些命令分别更新 `assets/vistas.webp`、`docs/城邑图录.html`、`docs/screenshots` 中的预设镜头、`docs/山河志-三维实机.mp4` 和离线文件。`node tools/film.cjs draft` 只试拍部分帧。切换渲染服务请设置 `GAME_URL`，默认使用 `http://127.0.0.1:4173/`。

## 实时战役的地块与模拟

- `node tools/live-sites.cjs` 按城墙、城门、河岸、地形和实际街巷生成 `data/live-sites.js`，让开局院落避开官道。修改地形、城图或街道后重新运行，再检查 `npm test` 和 `node tests/realm-cities.cjs`。数组下标对应城内存档地号，已有存档依赖其顺序。成都保留原版 12 处空地。
- 路种的稳定编号、宽度、相对速度和每 48 米造价在 `live-catalog.js`。浏览器与 Worker 共用 `live-curves.js` 和 `live-roads.js` 计算曲线、路口、临街用地和工程报价。`live-road-ui.js` 负责指针预览，Worker 复核后才扣款。通行按路段长度除以速度选路，水井按实际路长算范围。
- `node tools/live-bench.cjs` 用正式模拟代码在全境简算下推进 720 日，每日生成一次快照与自动存档字符串。输出每个游戏日的均值与耗时分位数。该测试不含线程通信、浏览器存储和画面渲染。
- `live-sim.js` 和 `live-armies.js` 维护两套数据。本地账簿记录各城路网、营建、粮库、岗位和征募，全图战役记录归属、在途部队及异地驻防。原版自动存档保留在 `shanhe.chengdu.legacy`，实时自动进度沿用 `shanhe.chengdu.1`，手动位为 `shanhe.realm.archive.2`。

## 营造设施缩略图

本机服务运行时，执行 `node tools/facility-icons.cjs`，用成都的三维院落模型生成 `assets/facilities.webp`。建造栏和经营簿共用这张图。调整布局或模型后可重新生成，再运行 `npm run build` 更新离线版。只改数值时无需重画。

## 浏览器测试

在上述终端保留 `NODE_PATH`，确保默认端口服务运行，且生成的游戏和图录均为最新版本。

```sh
node tests/play.cjs
node tests/realm.cjs
node tests/realm-map.cjs
node tests/campaigns.cjs
node tests/columns.cjs
node tests/realm-cities.cjs
node tests/live.cjs
node tests/live-build.cjs
node tests/roads.cjs
node tests/live-hud.cjs
node tests/live-sidebar.cjs
CYCLES=2 node tests/cities.cjs
node tests/catalog.cjs
```

- `play.cjs` 测试离线和本机服务的地图操作、观景、无界面截图、旧链接、存档保护和 WebGL 恢复。
- `realm.cjs` 测试跨城营造、汉中出征、攻取并接管天水、太守与外交、换势力和在途读档。可用 `MODE=desktop`、`touch`、`flat` 或 `packed` 分别运行键鼠、模拟触屏、二维兼容或离线单文件测试。
- `realm-map.cjs` 验证地图点选、观景时暂停、键盘切城、11 种宽高、战役菜单和旧书签恢复实时进度。
- `campaigns.cjs` 在本机和离线版测试选局、将领调任、自然昼夜和跨剧本读档。`columns.cjs` 用真实时钟验证出征、近景随军、中途暂停、读档和抵达。可设置 `CAMPAIGN_SHOTS` 为现有截图目录。
- 跨日工程和长期战役的浏览器测试用 `fast-clock.cjs` 将测试 Worker 的时钟加快 24 倍。选局与随军测试沿用正常速度。
- `realm-cities.cjs` 按默认剧本各方开局领地逐城轮换，检查每座城的城郊、城郭与补建定位画面、WebGL 状态和场景缓存。
- `live-build.cjs` 检查营造栏的鼠标和键盘预览、数字键选取、在建数量、限建与工曹折价，并验证不同屏宽下的触屏操作和北郊最下排地块能否点到。
- `live-hud.cjs` 分别检查本机与离线顶栏的时令、倍速、明细跳转、关闭时的误拆保护、触屏布局和大额库存。测试用的跨季存档只写入独立浏览器上下文。
- `live-sidebar.cjs` 检查侧栏收放、详情展开、预选建造、快进立村和窄屏操作。
- `roads.cjs` 在成都官道旁修四条等长支路，检查报价、扣款与路段详情。另测弧线、连续曲线、连接线、连修、吸附、划区、供水、拆除与读档，覆盖本机、离线、触屏和二维模式。设置 `ROAD_SHOTS` 为已有目录可保存实机图。`npm test` 中的 `roads.test.js` 逐条验证 550 条官道能否接出支路，并在 229 座城关各修路、建坊一次，还核对车马速度、通行选路、改铺复通和旧存档。
- `live.cjs` 验证成都经营的默认模式、七组营造、切组取消草案和实际施工。验证工曹折扣、县署调赋、招贤馆任命以及经营簿。还检查切换视角、户籍、读档、城内街坊与城图一致、12 处空地临街、补建确认及禁拆，覆盖本机服务、离线文件、触屏模拟和无 WebGL 的兼容视图。
- `cities.cjs` 连续渲染各城与山川，检查 WebGL、缓存和近景切换。`CYCLES` 控制遍历城关的轮数。
- `catalog.cjs` 测试图录筛选、缩略图、城市与山川跳转、窄屏和战役进度，兼顾在线与离线入口。

验证 Pages 项目子路径时，先在本地将 `dist/` 挂载到 `/sanhezhi/`。可在项目根目录执行以下命令，再在测试终端设置 `export GAME_URL=http://127.0.0.1:4188/sanhezhi/`。网址末尾保留斜线。

```sh
npm run build:pages
mkdir -p .map-cache/preview
ln -sfn "$PWD/dist" .map-cache/preview/sanhezhi
python3 -m http.server 4188 --bind 127.0.0.1 --directory .map-cache/preview
```

