# 《山河志》美术制作记录

第 3 版把山脊、河谷、城墙、聚落和道路放在以公里为单位的连续地形上，单座城内的门阙、宫苑和街区按米建模。远眺采用高俯角和适度夸张的起伏，镜头靠近后逐渐恢复自然透视与接近原高程的垂直比例。地形来源和历史推演范围见[地理说明](历史地理.md)。

## 场景与材质

- 山脊和谷底来自[实测与合成高程](https://registry.opendata.aws/terrain-tiles/)。近景在坡面叠加岩层细纹、林木、坡脚碎石与水线。区域植被配色参考 [NASA Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/)。
- 岩面、土地和木料采用 [Poly Haven](https://polyhaven.com/license) 的 CC0 材质。天空使用其两幅无地景的全景图。原作者与素材链接在[署名清单](../data/NOTICE.txt)中。水面表现附近山体和物体的倒影。城内街市、车船与人物在三维场景中绘制。
- 其他图像包括肖像、图标和枝叶、石材、瓦、草等表面纹理，由内置图像生成工具制作并转成 WebP。兼容舆图由 `src/world/atlas.js` 依据同一地图绘制。早期的 `atlas.webp` 已停用。
- [一分钟实机](山河志-三维实机.mp4) 由同一游戏引擎按镜头路径输出 1,800 帧，1920 × 1080，30 帧每秒，H.264，无声。[截图](screenshots/)和[城邑图录](https://yorkiemakoto.github.io/sanhezhi/docs/城邑图录.html)均来自运行中的三维场景。按 H 可进入观景，按 P 保存无界面画面。

## 观景与光照

观景地址可以指定地点、机位、光照和天气。用 `#成都/市井/月夜/大雨` 进入街市近景，改成 `#成都/市井/月夜/晴` 可以在同一位置看雨前雨后的差异。天气预览只在观景期间生效。

灯笼和窗纸的照明按城内位置烘进贴图，分开记录近地与高处的光。车辙比周围的夯土先积水。水塘和河道优先使用镜像相机，远离水体的街市下雨时才借用它绘制路面倒影。镜头不动时复用街道和建筑的颜色与深度，只补画经过的行人。镜头移动后重新计算整幅倒影。

观察 `#华山/晨曦/晴` 时，山谷中的薄雾按海拔分布。每个像素只累计视线到最近遮挡物之间的雾，前景山脊和树冠会遮住后方的雾带。雾层高度、灯火分布与耕地纹理属于场景美术推演。

## 市井行人

在 `#成都/街头/白昼/晴` 可以平视赶集的行人。将天气改成大雨，提篮人会腾出另一只手撑伞。到 `#港口/江陵港/栈桥/晨曦`，可观察挑夫上下栈桥时两端竹筐的摆动。角色是市井生活的美术推演，服色、相貌和日常动作没有对应某一位史载人物。

八位行人的脸、发髻、衣褶和鞋履来自 Meshy 静态模型。导入时逐人标定肩肘、手腕和脚踝，分开衣摆和裤管。近处两档沿用原件的纹理坐标和法线细节，远处三档把衣色采到顶点。染色范围避开皮肤、发饰和鞋底。详见[导入与检查方法](../tools/README.md#市井行人)。

角色共用一套实时步态。鞋底按每只鞋的轮廓从脚跟滚动到脚尖，长裙跟随两膝的活动范围。竹伞、提篮、背篓、布匹和扁担由游戏生成。地上的影子和水中倒影读取同一帧骨骼。车辕和犁柄的位置由农具决定，行人屈肘去握住它们。

## 山野与道路

地面细节以米为单位。拉近到官道旁时，路心、压实带和路肩的间距由地图上的道路中心线决定。近景遮罩的绿色通道记录到路心的距离，单侧覆盖 6.8 米。车辙随路转弯，路肩有裸土、草丛和碎石。积雪先留在车轮较少经过的地方。城内街道沿各自的走向计算磨损。道路的通行宽度、行军速度和建设费用仍由模拟规则决定。

草甸按 64 米见方分块。每簇草从所在位置的高程起生，草尖随风偏转，穗头和叶片一起移动。草丛与碎石分别合并绘制，镜头拉远后让地面纹理接替近景几何。平地的田埂、沟渠和垄线随各片田地转向。干湿度来自地貌资料，林下灌丛、路旁幼树、旱地疏林和水边高草据此改变密度与颜色。

近处的阔叶树由分叉的树干和错开高度的叶簇组成，针叶树保留轮生枝之间的空隙。山区以实测高程为基础，山脊的细小起伏与岩壁裂隙由程序补足。岩面材质按朝向从三个方向投射，岩层和裂隙随日照改变明暗。地形和山林共用山坡高度计算，陡坡、沟谷与裸岩上的林线也有区别。这些细节用于画面表现，不能当作历史地貌测绘数据。

实机检查可使用 [地表测试](../tests/landscape.cjs) 和 [运镜帧率测试](../tests/landscape-fps.cjs)，运行方式见[工具说明](../tools/README.md)。

## 江河湖海

按 `J` 在「山川巡游」里打开八处水景。打开[同机位对照](https://yorkiemakoto.github.io/sanhezhi/docs/江河湖海对照.html)可拖动分界线，查看相同光照、镜头和动画时刻的变化。

### 水色与水位

河道沿测绘折线取样，根据两端高程判断大致流向。水色随流域、季节、海拔和岸边浅滩而变。低地河流入海时，从河道与海岸的交点沿末段流向展开泥沙。海水深浅以离岸距离估计。泥沙浓度、潮浪和岸滩细节都是视觉推演，不能用来推断历史水深或流量。

近景湖面采用湖区高程中位数，小型火山湖优先参考湖心高程。湖缘与两岸坡地平滑衔接。低地湖泊沿水线生长芦苇，高山湖泊保留岩岸。细化只作用于显示，游戏仍沿用原来的水系、渡口、寻路与建筑边界。

### 波浪与倒影

`src/world/render/water.js` 用米计算波长和尾流范围。128 米与 16 米的两组周期波场共用一次 GPU 逆快速傅里叶变换，分别表现长波和短波。远景依据每个像素覆盖的地面范围滤去细浪。显卡不支持浮点颜色缓冲时，改用几组不同方向的周期波。普通游玩和观景共用近水倒影，拉远后自动降低开销。

近看太湖时，渔舟每帧只前进几厘米。直接把几千公里的地图坐标写进单精度实例矩阵，会让船停上几帧再突然前跳。现在船体、水面网格和尾流都以镜头中心为参照。船底的接触阴影跟随船身，停泊的小舟随浪起伏，不产生航行尾流。

平移、转向和缩放时，`src/world/render/reflections.js` 按当前水位镜像相机，同一帧绘制岸景和船只。镜头停稳后才复用岸景颜色和深度，逐帧补画近船，保留桥墩和码头对船影的遮挡。倒影相机比主镜头多看一圈，波纹按世界坐标中的水面法线改变反射方向。物体越靠近水线，倒影偏移越小。宫池、运河与护城河各按自身水位投影。

近景水面跟随浏览器的绘制节奏。被水完全遮盖的地表跳过农田、道路和山岩材质计算，岸边仍保留浅滩过渡。在倒影中，山岸使用同一高程场的较疏网格，建筑保留原有轮廓和窗灯，省去瓦片与木料的细纹。主画面保留原有渲染分辨率。

在[长安宫池](https://yorkiemakoto.github.io/sanhezhi/#长安宫池)和[长白天池](https://yorkiemakoto.github.io/sanhezhi/#长白天池)转动镜头观察岸线与倒影的对应关系。在[太湖归帆](https://yorkiemakoto.github.io/sanhezhi/#太湖归帆)观察近处渔船的桅杆、旗帜和船尾波纹。

制作机位缩略图时，启动本地服务后执行 `node tools/capture-vistas.cjs --water`。用 `node tests/water.cjs` 检查横竖屏、兼容模式、暂停和水景切换。测试会逐帧核对船位、尾流和镜像相机的投影，检查缩放锚点，并将运镜后的水面与同一时刻重新绘制的结果对照。这两条命令需要 Playwright 和 Chrome。

用 `node tests/water-fps.cjs` 测量七处近景水面的实际绘制帧率，附加 `--play` 可切到普通游玩模式。脚本使用 1440 × 810 浏览器窗口，设备像素比为 2。每处先预热，再停镜 2 秒，最后用 3.3 秒横移并往返缩放 3.1 倍。表格列出实际绘制分辨率、两段帧率和运镜时的帧间隔第 95 百分位。最后一列对比停镜时游戏实际绘制次数和浏览器刷新回调次数，方便排查限帧问题。

## 原始图像生成记录

以下保留各阶段尝试的原始提示词，包括已停用的早期素材。实际打包的文件以 `tools/build.cjs` 和 `src/styles/base.css` 为准。

## assets/atlas.webp

Use case: stylized-concept. Asset type: a full bleed premium historical strategy game's seamless terrain background. Generate ONE wide horizontal 16:10 richly detailed Chinese landscape battle atlas seen from HIGH up, an almost directly top-down orthographic bird's eye view (no horizon or sky). Hand-painted realism closer to a handcrafted miniature landscape on an ancient silk scroll, richly textured and beautifully legible at a distance. Approximate geography of ancient China: on the far right a distinctly irregular East China shoreline and deep jade blue sea occupying only the rightmost 12-16%, little islands, and one eastward peninsula upper right. A winding long turquoise Yangtze river with tributaries threads horizontally out of the rugged gorges on the middle-left through the lower middle to an estuary at the right, another thinner yellow river loops across the upper third. The broad center is gentle mossy olive plains of green and straw-colored fields, small clusters of dark jade trees and low hills, with finely painted details, meandering dirt trails. Epic rugged craggy layered jade mountains across the west with a fertile Sichuan basin in the southwest, smaller ranges on the top northern edges and southern edges. Sparse fine wisps of white fog curl around mountain tops on outer edges. Fresh spring golden hour, soft warm directional light highlights ridgelines, shadows in cool blue green, luminous sage and pale golden flatlands, high fidelity composition, intricate classical Chinese blue-green landscape painting brushwork mixed with beautiful realistic game environment key art, tangible natural scale. Image edge to edge. Absolutely NO letters, NO labels, no graphics, no borders, no writing, no icons, no map markers, no large buildings or towns, no people, no flags, no grid, no UI, no frame. This is ONLY the terrain to overlay later.

## assets/lords.webp

Use case: historical-scene. Asset type: original painted character portraits for a richly illustrated Chinese Three Kingdoms historical strategy game, one square sprite sheet, exact 2 by 2 grid of FOUR equal square portraits, NO gutters or dividers or frames. Art directed, masterful cinematic realistic traditional east Asian digital oil gouache painting, rich brush detail, striking individual expressive faces, realistic human proportions, strong chiaroscuro warm light on faces and gold details, layered atmospheric moody painterly backgrounds. All subjects are adult Han dynasty Chinese men from history with period hair tied up. Each portrait centers one head, chest, shoulders, substantial in frame and with top of head or headpiece inside frame, looking slightly to viewer's right. TOP LEFT: historical Liu Bei, handsome 44 year old dignified kind lord, black hair in small gold hair crown topknot, long earlobes, slim mustache and neat medium pointed black beard, dark emerald green embroidered brocade robes with gold motifs, muted green background. TOP RIGHT: Cao Cao, proud cunning mature 53-year-old lord with narrow sharp eyes and black and silver forked beard, grand tall black and golden official headdress, ink navy blue and gold brocade with armor, storm blue background. BOTTOM LEFT: young 28-year-old Sun Quan, strong jaw, lively piercing eyes, short reddish-brown trimmed beard, dark hair in golden crown topknot, vivid rich crimson military cloak and gilded dark armor, vermilion background. BOTTOM RIGHT: Zhuge Liang, refined 32 year old scholar with neat fine moustache and small pointed beard, white and dark blue folded cloth headdress, white silk and pale silver grey scholarly robes and edge of white feather fan, smoky warm light ochre background. All four cells fill the sheet to their edges. No text, no lettering, no watermark, no logos, no outlines, no modern elements, no fantasy, absolutely no border.

## assets/city.webp

Use case: stylized-concept. Asset type: one isolated small Chinese city miniature for a top down map, TRANSPARENT BACKGROUND. Masterful isometric highly detailed hand-painted miniature of one compact, ancient Chinese walled town of the Han dynasty, seen looking DOWN at about 35 degrees from above the front with slight view of the right face. Broad grey stone ancient square city wall with a prominent front gate and four corner watchtowers, and a central elegant massive Chinese imperial palace with layered traditional sweeping dark bluish slate tiled roofs, gold ridges reflecting sunlight, vermilion pillars. Several tiny clustered tiled roofs within. Delicate green trees and shrubs at base just outside wall, subtle contact shadow. All elements densely grouped in one squat broad low silhouette, broad width to height ratio 1.7:1. Strong graphic readability for tiny UI, realistic diorama, elegant, warm late afternoon highlights from upper left. No banners or flags, no text, no characters, no letters, NO terrain tile, no surrounding landscape, no outline, no frame, no people, no background. Crop close while keeping entire object visible. Wide horizontal image.

## assets/officers.webp

Use case: historical-scene. Asset type: sprite atlas of Chinese generals, each cell a portrait for an original strategy game. A square image precisely divided into FOUR ROWS and FOUR COLUMNS of 16 equal square portraits. NO spacing, frames, text or dividers. The whole image is a regular 4 by 4 tiled montage. Every square shows a single different historical adult Chinese man of the late Eastern Han era, head and shoulders, handsome commanding face in three-quarter profile turned slightly to the viewer's left. IMPORTANT all faces are within the cell, not cut off, with their eyes about 42% from the top of each cell. Masterfully detailed cinematic realistic Chinese historical digital oil portraits with richly painted brushwork, soft backlight, nuanced expressions, silk brocade, dramatic atmospheric plain colored backgrounds. Each has a distinct age between 25 and 65, strong face shape, beard, hair and clothing.
ROW 1 FOUR separate men with green backgrounds: stern Guan Yu with very long flowing black beard red complexion and green fabric headscarf; fierce Zhang Fei with bushy dark full beard, dark armor with emerald green cloak; young clean shaven handsome Zhao Yun with ornate silver helmet; mature Ma Chao wearing silver helmet with roaring lion ornament.
ROW 2 FOUR separate men with blue backgrounds: one-eyed veteran Xiahou Dun with black eye patch over one eye; brooding mature court minister Sima Yi with black court hat and grey beard, dark navy gown; vigorous Zhang Liao in dark bronze helmet with red crest and moustache; scholarly Xun Yu in ancient dark blue silk scholar headdress thin moustache.
ROW 3 FOUR separate men: blue background veteran battle hardened Xu Huang in white turban and black and gold armor, blue background silver-haired older general Xiahou Yuan with grey beard and dark iron helmet, red background rugged Gan Ning with red kerchief tied on head, red background youthful and intelligent Lu Xun with courtly silk cap and scarlet gown.
ROW 4 FOUR separate men with red backgrounds: middle aged Lu Meng with scarlet cloak and golden helmet, old white bearded scholarly Zhang Zhao black official hat, brave Sun clan warrior with short moustache bareheaded with hair up in topknot, noble mature adviser Lu Su wearing tall silk crown with mustache and chin beard.
All 16 cells equal sized, head and shoulders uniformly framed. No letters, no logos, no watermark, no borders, no text, no graphical elements, no modern elements.

## assets/icons.webp

Use case: stylized-concept. A precisely aligned 4x4 SQUARE sprite sheet of 16 small isolated ancient Chinese strategy game inventory icons, equally spaced, with transparent background throughout and absolutely no frames, no tiles, no text. All icons painted by a master illustrator in the exact same exquisite jewel-like richly colored historical realism, strong crisp silhouettes, polished highlights, warm golden light. Luxurious aged gilded bronze, buff parchment, muted terrestrial greens. Every object is isolated and perfectly centered within its own equal-width equal-height square, touching nothing else, filling about 75% of the square leaving ample padding. Must read at tiny sizes. NO solid background, no disc, no panels, no borders, no letters or typography, no numerals. 
FIRST ROW four objects precisely centered: 1 small stack of ancient Chinese round gold coins with square holes, 2 tied bundle of golden rice stalks with two green leaves, 3 an ancient golden bronze military helmet with flowing red plume, 4 a rectangular gilded commander tablet with bright red tassel, blank with NO inscription.
SECOND ROW four objects: 1 a plump wicker basket of ripe rice stalks, 2 a small open treasure chest with gold ingots spilling forth, 3 a trio of tiny wooden upright shields with golden bosses in formation, 4 an ornate red Chinese war drum upright on stand with drumsticks.
THIRD ROW four objects: 1 a tiny walled stone gate watchtower with blue-grey tiled roof, 2 a pair of fluttering vermilion red fabric triangular army banners on gilded poles, 3 a trotting chestnut brown horse in profile wearing a golden saddle, 4 a neatly rolled stack of bamboo book scrolls bound with red silk.
FOURTH ROW four objects: 1 a chinese court official's formal winged black silk hat with gold trim, 2 an ivory quill feather fan on wood handle, 3 a miniature golden bronze dragon curling on the top of a jade square seal, 4 a beautiful fold-out parchment map of green hills.
4 columns 4 rows. A precise orthographic game asset grid. Exactly 16 objects, no overlap or touching. Transparent background. No letters.

## assets/campaign.webp

Use case: historical-scene. Background panorama illustration for an original Chinese historical strategy game, hyper wide 2.6:1 panoramic format. An epic ancient Chinese late Eastern Han dynasty tiered walled city in a river valley with dramatic distant mountains under a fiery vermilion and warm gold sunset. Seen from over the shoulders of a mass of ranks of tiny army silhouettes and fluttering tattered dark red banners on both sides, many red banners framing a broad open gap in the center with light glinting off the river. Atmospheric mist over the ancient stone gate in the middle distance, beautiful rich layered ink-brush atmospheric perspective, loose painterly textured edges and motes of copper light, cinematic realism painted by a master Chinese historical concept illustrator, strong directional light, dark moody, inspiring. No closeup characters, no injury, no fighting, no writing whatsoever, no flags with symbols, no UI, no lettering or text, no logos.

# 三维场景材质（内置 image_gen）

## assets/cliff.webp

Use case: stylized-concept. One square, seamless repeatable game environment texture, a flat perpendicular close up of stone on a rugged granite mountainside, richly detailed painterly realism for a classical historical strategy game. Create an edge-to-edge tileable surface of natural fractured angular craggy bedrock. The alluring taupe and slate-grey folded stone has warm pale ochre edges, cool blue-slate shaded crevices, a slight dusting of olive lichen in some cracks, many fine dark fissures running down layered rock. Intricate weathering, jagged seams, slightly diagonal near-vertical striations, hints of Chinese ink landscape brushwork. Area represents about 30 meters square of ancient rock. The stone outcrop takes up the entire image, identical density and contrast across the image. Early HD hand-painted environment art, grounded and natural, predominantly neutral grey. Evenly lit albedo, NO horizon, no foreground, no perspective, no sky, no trees, no relief backdrop, no large objects, no text, no frame or vignette, no landscape composition. Seamless on all edges horizontally and vertically.

## assets/meadow.webp

Use case: stylized-concept. Create ONE perfectly seamless, tileable, square 1024 x 1024 albedo game texture of a spring meadow of wild short grasses and the occasional tiny exposed flecks of warm soil, top-down from directly above exactly perpendicular to the ground. The whole frame represents around 15 meters by 15 meters of central China wild grassland. Intricately detailed painterly natural realism reminiscent of the gorgeous richly painted texture art of early historical PC strategy games. Uneven olive-sage and sunlit yellow-green, tender varied tones of green, light and mossy mid greens with veins of dry grass, very fine grainy brushwork in tiny small clusters that reads as detailed tiny grass tufts. Low contrast uniform coverage. Bright overcast diffuse light, no cast shadows. A flat edge-to-edge repeatable natural surface texture with consistent scale and colors across the whole image, NO composition, no scene, no objects, no path, no stones, no flowers, no trees, no bushes, no large patches, no vignette, no border, no perspective, no text, no grid. No isolated points of interest or visible pattern that would show when tiled. This is an albedo for 3D rendering.

## assets/stone.webp

Use case: stylized-concept. Create ONE square, perfectly tileable (on all sides) masonry albedo texture. Orthographic front view, no perspective. A solid field of ancient Chinese fortress wall, constructed from small weathered, warm grey-brown rectangular stone bricks, stacked very evenly with precisely straight horizontal courses. 26 horizontal brick rows high across the entire image and around 11-13 bricks wide. Each brick is twice or three times as wide as tall, varied individual weathering, staggered joints. Crisp narrow dark recessed mortar, subtle warm cream edge highlights, chipped corners, stone and mud textures, scattered hints of lichen. Beautiful detailed historical game environment texture painting. Realistic and finely rendered. Overall light neutral warm grey with warm sun-worn sandstone hints, even lighting and values, no light gradients. A surface texture only for repeating on a 3D wall. Consistent detail right to all four edges. Avoid any features or patterns that would stand out when tiled. No architecture details other than simple brickwork. No cast shadows, no battlements, no towers, no trim, no horizon, no windows, no doors, no bottom or top edge of the wall, no vines, no grass, no text or graphics or frame.

## assets/bronze.webp

Use case: stylized-concept. Asset type: isolated game HUD ornament, transparent background, SQUARE format. A single exquisitely crafted intricate ancient Chinese gilt bronze round frame in perfect frontal view, like an Eastern Han bronze mirror with raised gold dragon scrollwork and archaic cloud and thunder motifs. The circular center is a perfectly empty TRANSPARENT hole, taking up 72% of the outer diameter of the object. TRANSPARENT inside and outside. A very elegant dignified round ring for framing a small circular landscape in a historical strategy game. Perfectly centered, close crop with tiny consistent margin, radially balanced. Round silhouette with a few small four-direction decorative raised lobes. Detailed carved bronze filigree sunlit raised relief edges, inlaid embossed dark blue-black patina shadows, fine hammered pits of age, rich antique gold bevels. Medium contrast, luminous bronze-gold ornament and jade green small cabochons at cardinal points, realistic hand-painted 3D render with highlights from the upper left. No text, no lettering, no numbers, no glyphs, no large jewels, no image inside the ring, no background, no additional icons, no lettering, no labels.

# 时令与铜饰（内置 image_gen）

## assets/seasons.webp

Use case: stylized-concept. A single square sprite atlas of four equal square miniature landscape paintings in an exact 2 by 2 grid, no borders, no gutters, edge to edge with each other. Historical Chinese watercolor miniature landscapes painted in rich gouache with tactile brushstrokes on silk. Each small view is an exquisite, atmospheric, vividly colored square composition, visible at tiny scale within a circular medallion. The very center of each cell should have the main subject. Each shows the same solitary tall, elegant, dark blue-roofed Han Chinese watch pavilion at the shore of a wide river in a jade mountain valley, seen through branches of a tree. Top LEFT: tender springtime pink peach blossoms in the foreground, luminous light rose and apricot sky at sunrise, pale pink and mint tones, atmospheric pink haze, lush light green. Top RIGHT: summer, vivid green willow leaves, bright blue sky with sunny billowing white clouds, saturated green mountains and shimmering turquoise river. Bottom LEFT: autumn, deep orange and red maple branches against golden sky, a setting sun, misty ochre mountains. Bottom RIGHT: winter, cool silver blue tones, white snowy branches and snowy roofs, frosty river and mountains. Four distinct palettes and times of year. Highly readable. Square grid with each quadrant exactly the same size. Absolutely no writing, no glyphs, no calligraphy, no numbers, no red stamps, no people, no frames, no borders, no lines, no text.

## assets/finial.webp

Use case: stylized-concept. A single isolated and exquisitely rendered copper gilt bronze CORNER ORNAMENT, on a transparent background, for embellishing the TOP LEFT corner of a historical Chinese strategy game frame. Shape is a right angle like the letter L rotated clockwise by 90 degrees, extends along the TOP edge to the right, and down the LEFT edge, wraps an empty transparent square. The decorative bracket looks like a Han dynasty carved bronze stylized curling cloud with a single miniature Eastern dragon head in profile pointing down and inward. Graceful tapered arms with rich gold scrolled cloud tracery and meanders. Antique gilt bronze with very dark nearly black patina lowlights, tiny engraved scale details, slightly distressed aged gold bevels, masterfully modeled intricate raised relief, warm light from above. Camera completely straight on. Full bleed object fits canvas. Small readability in mind. Transparent center, free filigree edges, no background, no decorative plaque, no border on bottom or right, no letters, no text. One single isolated decorative piece in the upper left with the bottom right completely empty. Square image.

## assets/lacquer.webp

Use case: stylized-concept. Production game interface material. One single perfectly seamless tileable square texture of very dark, blackened patinated bronze hammered metal. Subtle elegant embossed ancient Chinese Han dynasty intertwined dragon and curling cloud patterns, shallow in low relief on a full-bleed surface of textured antique charcoal black and bronze. No dominant subject, same density across entire image. The pattern is dark-on-dark lustrous graphite black with very delicate muted bronze silk highlights on a dark textured slightly uneven surface. Almost black. Detailed aged engraved metal, small subtle patterns, tactile material, flat front facing even ambient lighting, no central medallion, no borders, no frame, no text, no letters, no modern features, no bright colors or white, no perspective.

# 林木与瓦片材质（内置 image_gen）

## assets/twig.webp

Use case: photorealistic-natural. Asset type: high end 3D game material, an isolated single dense spray of deciduous oak branches with hundreds of individual leaves, TRANSPARENT BACKGROUND. Seen orthographically from above a single small airy cluster of realistic oak canopy leaves and fine twigs, a nearly round but irregular lacy silhouette. A large branching spray three meters wide. Many individual small clusters of natural, irregular, fine textured leaves, mostly medium and lighter olive greens, yellow-green highlights. Strong natural variation between leaves, warm tawny thin branches below, softly shaded botanical realism. Directionless diffused skylight, as a cutout canopy texture to be put on many branches in a 3D tree crown. The low center should be dark green, with sunlit tips. Rough ragged outer edges loose leaves with lots of delicate little clumps of leaves and light showing between, interior mostly opaque. NO whole tree, no ground, no trunk, no main branch sticking out anywhere, no text, no outline, no shadow on background, no pot. Centered, fills the entire square format with only a 2% empty margin, genuinely isolated with transparent background. Photorealistic.

## assets/pine.webp

Use case: photorealistic-natural. Asset type: botanical PBR rendering material, TRANSPARENT BACKGROUND, isolated single spray of a very lush East Asian pine tree branch. A close overhead view of ONE round flattened fan of several related evergreen pine boughs from above, living dark jade pine needles and intricate golden-brown woody twigs. The bough forms an irregular roughly ROUND and dense fluffy cluster, filling the whole square image to its edges. Photo-realistic, botanical detail, showing well defined bright moss green needle groupings with yellow-green tips and many intricate tufts in irregular patterns, darker deep forest green inner shadows. Lacy but dense silhouette, like a small part of a forest canopy seen directly from above. This is a source texture to be placed on branches for many levels on a rendered tree. Even diffused light. Fill the image as much as possible with no clipping. No background, no ground, no trunk, no entire tree, no pot, no text or logo, no cast shadow or outline. One natural single cluster of branches. Transparent background.

## assets/roof.webp

Use case: photorealistic-natural. Asset type: square seamless texture of dark weathered charcoal blue-black Chinese clay roof tiles for a Han dynasty 3D reconstruction. A perfectly perpendicular view of an old roof surface, from precisely above the slope with no perspective. Only small slate-grey Chinese ceramic pan tiles interleaved with slightly curved half-cylinder ridge tiles, running perfectly vertically from top to bottom. 22 to 25 vertical columns of narrow black cylindrical cover tiles, many closely spaced, neat repeated, visible overlap every 60 pixels. Subtle variations of slate, charcoal and pale dove grey, occasional worn clay and flecks of moss. Neutral soft indirect light with no large shadows. A photoreal material scan with beautiful small-scale detail. Even coverage on all edges, seamless repeat, high frequency, even lighting. No large roof ridge, no sky, no eaves, no walls, no background, no leaves, no decorative details, no text, no borders.

## assets/battle_faces.webp

野战士兵共用的九宫格面部材质，由内置 image_gen 生成，转换为 WebP。每格各自校准眼线、鼻底和唇线。提示词如下。

Use case: photorealistic-natural
Asset type: a single square 3 by 3 facial albedo reference atlas for original real-time 3D historical Chinese infantry.
Generate ONE perfectly regular 3x3 grid of NINE different fictional adult Han Chinese men, common soldiers, exact front orthographic neutral face photos, perfectly straight at center camera, ears equally visible, no tilt, serious and battle hardened, mouths closed, eyes open, same face scale and pose. Each square cell contains only a full face in extreme closeup from the hairline at top to the bottom of the chin at 94% cell height. Include earlobes and the chin. No margins, gaps, frames, labels, neck or shoulders. All eyes on the same horizontal line at 43% cell height. Face centered exactly horizontally within each cell. Black hair pulled tightly back, unobstructed foreheads, no hats or accessories. Uniform earthy tan background.
Character variation from left to right: top row young lean clean shaven man, stern broad jaw 30 year old with day stubble, 40 year old high cheekbones and swept mustache. Second row rugged veteran with short black beard, lean weathered man with faint healed eyebrow scar and short goatee, wiry soldier with slight mustache. Last row distinct strong round face without beard, older lined veteran with short graying beard, angular tanned man with sparse mustache and chin whiskers.
Real scanned skin, natural uneven tanned complexions, restrained dust, fine pores, individual brow hairs, authentic eyelid folds and realistic iris scale. Perfectly even diffuse light from front and sides, flat cross-polarized photogrammetry capture, minimal shadows, zero specular highlights. Sharp high resolution detail. No stylization, no illustration, no glamor or retouching, no dramatic cinematic side lighting, no cast shadows. Each cell is distinct and perfectly aligned. No text or watermarks.

## assets/battle_gear.webp

野战装备材质，内置 image_gen 生成后转换为 WebP。游戏按军团颜色染布和盾牌，保留铜饰和兽面。提示词如下。

Use case: photorealistic-natural
Asset type: square 2 by 2 PBR albedo material atlas for an original late Eastern Han historical infantry game. Four exactly equal square texture cells, flat diffuse shadowless photogrammetry, orthographic straight-on. Every texture fills its entire quadrant edge to edge. No gaps, frames, background, layout lines, text, or watermark.
Top left quadrant: repeatable surface of Chinese iron lamellar armour. A regular precise grid of 16 columns and 7 horizontal rows of narrow overlapping vertically elongated rectangular plates. Aged dark blued grey iron with brighter worn, rounded bottom edges, many small bronze rivets, tidy repeated pairs of oxblood rawhide cross-lacing holding the plates together. Crisp tiny metal scratches and pitting. No border.
Top right quadrant: the flat graphic face of a square late Han lacquered wooden shield, the square occupies this exact quadrant from edge to edge. Moderately light neutral desaturated grey lacquer field, symmetrical fierce, stylized black and antique gold traditional Chinese taotie beast mask with bold interlocking angular cloud scroll horns and thin cinnabar accents painted across the entire face, dark bronze studded square rim immediately along the four edges of this exact quadrant. Weathered paint, sword nicks, chips, worn corners and mud at the bottom. No center boss. No other objects. No text.
Bottom left quadrant: repeating seamless texture of weathered brushed gunmetal grey forged iron for a helmet, softly mottled patina, many faint fine scrapes, scattered tiny speckles and dull brownish oxidation, uniform illumination, no objects or details larger than a scratch. No rivets, no seams.
Bottom right quadrant: seamless off-white undyed natural heavy woven hemp cloth, softly wrinkled draped vertically with subtle irregular creases, fine visible thread weave and slight dirt. No stitching, trim or embroidery.
Each quadrant must be full-bleed and equally sized, no perspective, directionless lighting, no cast shadows or specular glare, no figures, no people, no whole garments, no letters, no numbers. This image itself is a precise, usable 2x2 square material texture map.

## assets/battle_units.webp

实时野战的兵牌插画。使用内置 imagegen 生成四格原画，缩放为 768 像素的正方形 WebP。左上、右上、左下、右下依次对应枪盾兵、刀盾兵、弓兵和轻骑兵。

Use case: historical-scene
Asset type: one square 2 by 2 character portrait atlas for four unit cards in an original Three Kingdoms historical strategy game.
A perfectly square image divided into four exact equal square panels, with no gutters, no outlines, no borders, no UI, no lettering, no numbers, no symbols. Each quadrant is a separate edge-to-edge cinematic head-and-shoulders painting of a different fictional male soldier of the late Eastern Han period of China. Each portrait must read clearly at tiny 90px square size, strong distinct silhouettes and iconic equipment. Dramatic luminous warm daylight rim lighting, warm light on the detailed weathered faces, painterly realist Chinese historical illustration with charcoal brush and rich natural colors, sharp confident detail, blackened iron lamellar armor, dull antique gilt bronze studs, deep jade-green cloth. Each background is a quiet jade-charcoal dark ink wash with muted ochre dust and scattered glints of warm gold, no scenery. Keep faces large, close, around the middle of each square, the top of the helmet just below the upper edge. Each expression determined, all faces looking slightly to the right.
TOP LEFT quarter: stern young Chinese spear and shield foot soldier with small moustache, domed dark iron helmet with bronze browband and modest red plume, clearly visible bright steel SPEARHEAD with red horsehair tassel on his left and upper edge of a dark green curved lacquered shield in foreground.
TOP RIGHT quarter: powerfully built older Chinese veteran swordsman with short thick beard and dark wrapped black cloth bandana with a topknot. A wide, straight, gleaming Chinese single-edged DAO sword blade pointing diagonally up by his shoulder and studded bronze rimmed wooden shield in front.
BOTTOM LEFT quarter: clean-shaven young Chinese archer with long dark hair tied in high bun, forest-green headband, quiver full of distinct fletched arrows over his left shoulder, warm brown recurved BOW curving into the frame at right.
BOTTOM RIGHT quarter: helmeted Chinese light cavalryman charging right with a flowing red crest on his metal helmet, a clearly visible dark bay horse's large powerful head in three-quarter profile beside him at right, bridle and bronze fittings, windblown mane. Show both rider and horse heads clearly.
Four separate paintings, four equal square cells with clean cuts at the exact center both axes. No frame. Grounded, mature and human-scaled. No fantasy, no oversized ornate helmets, no modern objects, no logos, no text.
