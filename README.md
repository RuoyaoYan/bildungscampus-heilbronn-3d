# Bildungscampus Heilbronn 3D

海尔布隆 Bildungscampus 的可交互 3D 模型：核心校区 16 栋建筑，加上 OpenSpace / 42 Heilbronn、TUM 在 Etzelstraße 38 和 Edisonstraße 3 的场地、hip-Turm、i Live 学生公寓，以及草丘下的食堂、校园桥、轨道、道路和周边街区，按真实尺寸（1 单位 = 1 米）建模。

## 查看

```bash
python3 -m http.server 8000
```

然后打开 <http://localhost:8000>。需要联网，three.js 从 jsDelivr 加载。

`model/bildungscampus-heilbronn.glb` 可以直接导入 Blender、Unity、Godot 等软件。

## 材质与渲染

![](render/gravity.jpg)

**PBR 贴图**：9 种材质（砖、混凝土、铺装、沥青、碎石、草、木、织物、钢），每种有基础色、粗糙度、法线、高度四张图。UV 以米为单位，纹理按真实尺寸重复，例如砖为 240 × 71 mm、灰缝 10 mm。

- 目前用的是 `tools/make_textures.py` 生成的 2K 程序化贴图，**还不是 Poly Haven 扫描贴图**：制作时的环境访问不了 Poly Haven。
- 换成 Poly Haven（CC0），在能访问 `api.polyhaven.com` 和 `dl.polyhaven.org` 的电脑上运行：

```bash
pip install numpy scipy opencv-python-headless
python3 tools/make_textures.py          # 先生成全套；钢材没有对应的 Poly Haven 材质，一直用这一套
python3 tools/fetch_polyhaven.py 2k     # 或 4k；选用的材质列在 textures/materials.json
python3 tools/prepare_textures.py
npm install && npm run export
```

这条下载脚本还没有在真实网络上跑通过。

**Cycles 渲染**（Blender 5，`pip install bpy`）：

```bash
python tools/render_cycles.py gravity plaza gravity_w aerial axis terrace --samples 56 --width 1920
```

法线图与高度图（Bump）叠加；织物有绒毛和透光，钢材为各向异性金属，玻璃按菲涅尔反射。太阳高度角 26°，空气透视由深度图合成。

**网页性能**：窗框、窗台、枕木、家具、树叶只在镜头靠近时绘制；看不见的面已删除；贴图为 1K WebP，在首帧之后加载；帧率低时自动降低分辨率。网页版不用高度图，Cycles 才用。

## 修改

| 想改什么 | 在哪里 |
|---|---|
| 建筑名称、层数、层高、用途 | `tools/build_data.py` 里的 `CAMPUS` |
| 立面颜色、开间、窗间墙宽度 | `src/campus.js` 里的 `STYLES` |
| 视角、光照、界面 | `src/main.js`、`index.html` |

改完数据后重新生成：

```bash
npm install
npm run data      # osm-extract.json → campus.json
npm run export    # campus.json → .glb
```

## 哪些有依据，哪些是估算

**外观**（对照 2026-12-23 查到的公开照片）

| 建筑 | 依据照片确定的特征 | 仍是示意的部分 |
|---|---|---|
| O GRAVITY | 两层木框玻璃基座；三个绿灰色钢框架盒子与两个缩进露台层交替；西侧悬挑 | 每层错开的距离由照片目测；北面没有照片 |
| L | 白砖；长窗成组左右错开；底部高开口 | 西、南两面的窗位 |
| M、N | 灰米色砖、长条窗；3 层基座加 3 层高起部分，M 在南端，N 在北端 | 每条窗的确切起止点 |
| S、T | 浅色砖、落地大窗 | 窗的数量 |
| V | 红褐色砖、规则方窗 | 窗的数量 |
| H、I、D | 砖墙、横向长窗 | 窗位；A、B、C 没有找到照片，按 D 处理 |
| K | 横向金属百叶 | G 没有找到照片，按 K 处理 |
| R | 双层玻璃幕墙 | 分格 |
| 食堂 | 两座相对切开的草丘、玻璃立面、眼形天窗、椭圆采光井 | 坡度和高度 |
| iL | 白墙、连续阳台、退台顶层（依据建筑师效果图，不是实景照片） | 平面、层数 |
| OS、HIP、E3、E38 | 没有核对到外观照片 | 整个立面 |

**尺寸**

- 平面轮廓、位置、道路、轨道来自 OpenStreetMap（2026-12-23 提取）。
- 层数来自 OpenStreetMap；L 楼按 Auer Weber 的 10 层（OSM 记 9 层）。O 楼报道称 8 层，照片和 OSM 都是地上 7 层，这里用 7 层。
- 高度：V 楼 23 m 来自 OSM，HIP 约 35 m 来自当地报道，其余按层数估算。
- 建成年份、面积、车位来自 DHBW 平面图（2018 年 12 月）；O 楼面积来自 Baumeister。
- iL：三栋新楼还没有画进 OSM，用这几个地址留下的旧轮廓代替，4 层是估算。
- E38 按 2 层处理；E3 的地址点落在标为 Fügerstraße 1 的建筑内，按同一栋处理。
- 遮阳伞、桌椅、灯杆、自行车架、屋顶设备、车道线都是示意；松树的位置依据照片目测。
- 地形按平地处理，没有室内。F 楼（Hofkammer）没有建模，那里计划改建高楼。

## 数据来源

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，许可为 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。`data/` 中的文件是其衍生数据库，适用同一许可；使用模型时请保留署名。

- [DHBW 校区平面图](https://www.dhbw.de/fileadmin/user_upload/Lageplan_BC_20181215.pdf)
- [NavigaTUM：Campus Heilbronn 建筑列表](https://nav.tum.de/en/campus/heilbronn)
- [OpenSpace](https://openspace.hn/)
- [hip Turm（施工方 amos-bau）](https://www.amos-bau.de/hochbau/projekte/hip-turm/)
- [i Live Campus Living（建筑师 ai-p）](https://www.ai-p.de/projekte/investorenobjekte/campus-living-heilbronn)
- [Auer Weber：GRAVITY – Campus Founders](https://www.auer-weber.de/en/projects/details/bildungscampus-campus-founders.html)
- [Baumeister：Gravity](https://www.baumeister.de/neubau-bildungscampus-heilbronn/)
- [MicroShade：Heilbronn Gravity](https://microshade.com/location/germany/)
- [Wikimedia Commons：Bildungscampus Heilbronn 照片](https://commons.wikimedia.org/w/index.php?title=Special:MediaSearch&type=image&search=Bildungscampus+Heilbronn)
- [Dieter Schwarz Stiftung：GRAVITY 启用](https://www.dieter-schwarz-stiftung.de/aktuelles/campus-founders-gravity-eroeffnet-in-heilbronn-eine-neue-adresse-fuer-entrepreneurship-und-co-innovation-in-europa.html)
- [wissensstadt.hn：Hofkammer 地块新高楼计划](https://www.wissensstadt.hn/backstage/heilbronn-plant-in-die-hoehe-neues-hochhaus-fuer-den-bildungscampus/)
- [Auer Weber：Bildungscampus 总体规划](https://www.auer-weber.de/en/projects/details/bildungscampus-masterplan-und-staedtebau.html)

照片只用来核对外观，仓库里没有收录任何照片，模型和贴图都是自己制作的。

这是非官方项目，与校区运营方无关。
