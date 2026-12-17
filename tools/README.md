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

这些命令分别更新 `assets/vistas.webp`、`docs/城邑图录.html`、`docs/实机` 中的预设镜头、`docs/山河志-三维实机.mp4` 和离线文件。`node tools/film.cjs draft` 只试拍部分帧。切换渲染服务请设置 `GAME_URL`，默认使用 `http://127.0.0.1:4173/`。

## 浏览器测试

在上述终端保留 `NODE_PATH`，确保默认端口服务运行，且生成的游戏和图录均为最新版本。

```sh
node tests/play.cjs
CYCLES=2 node tests/cities.cjs
node tests/catalog.cjs
```

- `play.cjs` 测试离线和本机服务两个入口的地图操作、观景、无界面截图、行军、回放、存档等。
- `cities.cjs` 连续渲染各城与山川，检查 WebGL、缓存和近景切换。`CYCLES` 控制遍历城关的轮数。
- `catalog.cjs` 测试图录筛选、缩略图、城市与山川跳转、窄屏和战役进度，兼顾在线与离线入口。

验证 Pages 项目子路径时，先在本地将 `dist/` 挂载到 `/sanhezhi/`。可在项目根目录执行以下命令，再在测试终端设置 `export GAME_URL=http://127.0.0.1:4188/sanhezhi/`。网址末尾保留斜线。

```sh
npm run build:pages
mkdir -p .map-cache/preview
ln -sfn "$PWD/dist" .map-cache/preview/sanhezhi
python3 -m http.server 4188 --bind 127.0.0.1 --directory .map-cache/preview
```

