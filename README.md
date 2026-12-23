# Bildungscampus Heilbronn 3D

海尔布隆 Bildungscampus 的可交互 3D 模型：核心校区 16 栋建筑，加上 OpenSpace / 42 Heilbronn、TUM 在 Etzelstraße 38 和 Edisonstraße 3 的场地、hip-Turm、i Live 学生公寓，以及草丘下的食堂、校园桥、轨道、道路和周边街区，按真实尺寸（1 单位 = 1 米）建模。

## 查看

```bash
python3 -m http.server 8000
```

然后打开 <http://localhost:8000>。需要联网，three.js 从 jsDelivr 加载。

`model/bildungscampus-heilbronn.glb` 可以直接导入 Blender、Unity、Godot 等软件。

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

## 哪些是实测，哪些是估算

- **平面轮廓、位置、道路、轨道**：来自 OpenStreetMap（2026-12-23 提取）。
- **层数**：来自 OpenStreetMap。两处例外按建筑事务所 Auer Weber 的说法：L 楼 10 层（OSM 记 9 层），O 楼 GRAVITY 8 层（OSM 记 7 层）。
- **高度**：V 楼 23 m 来自 OSM，hip-Turm 约 35 m 来自当地报道。其余按层数 × 2.9–5 m 估算。
- **i Live Campus Living**：整栋都是示意。三栋新楼还没有画进 OSM，这里用 OSM 中这几个地址留下的旧轮廓代替，层数按 180 套公寓估算为 4 层。
- **Etzelstraße 38**：OSM 没有层数，按 2 层处理（TUM 在二楼）。
- **Edisonstraße 3**：OSM 中该地址点落在标为 Fügerstraße 1 的建筑内，按同一栋处理。
- **建成年份、建筑面积、车位**：来自 DHBW 公布的校区平面图（2018 年 12 月），O 楼除外。
- **立面**：简化示意。颜色参照照片和资料的大致色调，窗户排布是程序生成的，不是真实开窗。
- **O 楼 GRAVITY**（Campus Founders，2025 年 12 月启用）：8 层、楼层错位、绿化露台、钢与玻璃有公开资料；每层具体错开多少是示意，不是实测。
- **N 楼**高出的三层放在南半部是推测；屋顶机房、草丘高度和灌木也是示意。
- 地形按平地处理，没有室内。
- F 楼（Hofkammer）没有建模。有报道称该处计划改建一栋最高 15 层的新楼，OSM 在东区东南角标的是施工用地，模型里也按空地处理。

## 数据来源

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，许可为 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。`data/` 中的文件是其衍生数据库，适用同一许可；使用模型时请保留署名。

- [DHBW 校区平面图](https://www.dhbw.de/fileadmin/user_upload/Lageplan_BC_20181215.pdf)
- [NavigaTUM：Campus Heilbronn 建筑列表](https://nav.tum.de/en/campus/heilbronn)
- [OpenSpace](https://openspace.hn/)
- [hip Turm（施工方 amos-bau）](https://www.amos-bau.de/hochbau/projekte/hip-turm/)
- [i Live Campus Living（建筑师 ai-p）](https://www.ai-p.de/projekte/investorenobjekte/campus-living-heilbronn)
- [Auer Weber：GRAVITY – Campus Founders](https://www.auer-weber.de/en/projects/details/bildungscampus-campus-founders.html)
- [Dieter Schwarz Stiftung：GRAVITY 启用](https://www.dieter-schwarz-stiftung.de/aktuelles/campus-founders-gravity-eroeffnet-in-heilbronn-eine-neue-adresse-fuer-entrepreneurship-und-co-innovation-in-europa.html)
- [wissensstadt.hn：Hofkammer 地块新高楼计划](https://www.wissensstadt.hn/backstage/heilbronn-plant-in-die-hoehe-neues-hochhaus-fuer-den-bildungscampus/)
- [Auer Weber：Bildungscampus 总体规划](https://www.auer-weber.de/en/projects/details/bildungscampus-masterplan-und-staedtebau.html)

这是非官方项目，与校区运营方无关。
