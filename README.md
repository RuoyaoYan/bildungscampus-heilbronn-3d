# Bildungscampus Heilbronn 3D

## ▶ 在线玩

| 链接 | 说明 |
|---|---|
| **<https://ruoyaoyan.github.io/bildungscampus-heilbronn-3d/>** | GitHub Pages 版，每次推送到 `main` 后自动更新，加载更快 |
| **<https://claude.ai/artifact/VRJuyFeT7HS7ucy9m4XzsQ>** | Claude 版，备用 |

[![点图打开](render/liv_hall.jpg)](https://ruoyaoyan.github.io/bildungscampus-heilbronn-3d/)

电脑和手机的浏览器都能打开，不用安装。点「走进校园」就可以操控学生到处走。

海尔布隆 Bildungscampus 的可交互 3D 模型：核心校区 16 栋建筑和 shop.box、care.box，加上 OpenSpace / 42 Heilbronn、TUM 在 Etzelstraße 38 和 Edisonstraße 3 的场地、hip-Turm、i Live 学生公寓，以及草丘下的食堂、校园桥、轨道、道路和周边街区，按真实尺寸（1 单位 = 1 米）建模。

## 本地查看

```bash
python3 -m http.server 8000
```

然后打开 <http://localhost:8000>。需要联网，three.js 从 jsDelivr 加载。

`model/bildungscampus-heilbronn.glb` 可以直接导入 Blender、Unity、Godot 等软件。图书馆室内是 `model/interior-library.glb`，Etzelstraße 38 的室内（REWE、dm、TUM 教室、magic X）是 `model/interior-etzelstrasse.glb`，其他楼的室内是 `model/interiors.glb`，原点相同，导入后位置对得上；同时导入图书馆室内时，删掉主文件里名字以 `R Glas` 开头的物体（远看时挡在玻璃后面的面）。

## 走进校园

点「走进校园」，操控一个背双肩包的学生在校园里走。

- 电脑：W A S D 或方向键走路，Shift 跑，拖动鼠标转视角，滚轮调远近，E 坐电梯或坐下。手机：左侧摇杆走路，拖动画面转视角。
- 骑电动滑板车：按 F 或点顶部的「骑滑板车」，再按一次下车走路。W 加速，S 刹车和后退，A D 转弯，Shift 从 15 km/h 提到 20 km/h（德国的法定上限）。进楼时自动下车，车停在门口；下车后走开再按 F，车会到身边。车的造型是通用款，模型在 `src/scooter.js`。
- 每栋楼都能从大门走进去，门会自动打开，楼梯和电梯能到每一层；在电梯前点楼层按钮，或按数字键。楼层按德国的叫法编号：地面层是 0 楼（EG），往上是 1 楼、2 楼，地下是 −1 楼。左上角的「进入其他楼」可以直接跳到某栋楼里。
- 没有找到室内资料的楼，屏幕左下角会标「示意」：层数、窗户和大门跟外立面一致，房间布局和家具是示意，不代表真实情况。
- 顶部的「时间」按钮在白天、傍晚、夜晚之间切换；不在步行模式时用底部的时间滑块。喷泉在 `src/fountain.js`，灯光在 `src/lights.js`，室内阴影在 `src/main.js`（顶灯投影）和 `src/occlusion.js`（墙角、家具脚下的遮蔽，手机上不开）。shop.box、care.box 和 ALDI 在 `src/shops.js`，REWE 和它所在的 Weipertzentrum 在 `src/weipert.js`，同一栋楼里的 TUM 教室、dm 和 magic X 在 `src/etzel.js`，Forum、D-Bau 和两楼之间的 Campus Green 在 `src/ost.js`。
- 可行走的地面、墙和电梯在 `src/nav.js`，操控和镜头在 `src/walk.js`，人物由 `tools/make_student.py` 生成（两套骨架、四种穿着，都是虚构人物；谁穿什么写在 `FIGURES` 和 `src/student.js` 的 `CAST`）。食堂和 OpenSpace 大厅在 `src/interior.js`，图书馆在 `src/library.js`，其他楼在 `src/rooms.js`，画墙、窗、楼梯、电梯和家具的工具在 `src/inner.js`。

| 图书馆 1 楼 | 图书馆中庭 |
|---|---|
| ![](render/liv_hill.jpg) | ![](render/liv_atrium.jpg) |

![图书馆 5 楼（顶楼）](render/liv_top.jpg)

| shop.box 和 care.box | ALDI SÜD |
|---|---|
| ![](render/boxes.jpg) | ![](render/aldi_in.jpg) |

| REWE，Etzelstraße 38 | REWE 店内 |
|---|---|
| ![](render/rewe.jpg) | ![](render/rewe_in.jpg) |

| dm 店内 | Etzelstraße 38：上 1 楼的楼梯和电梯 |
|---|---|
| ![](render/dm_in.jpg) | ![](render/etzel.jpg) |

![Forum、D-Bau 和 Campus Green，机位同用户实拍](render/forum.jpg)

![Forum 前的晚霞：地面灯带照亮字，机位同用户的傍晚照片](render/forum_evening.jpg)

| 食堂、Aula 和 aim 之间的广场，机位同用户视频 | DHBW 前的草坪和雪松 | 停车场和校园桥 |
|---|---|---|
| ![](render/square.jpg) | ![](render/green.jpg) | ![](render/carpark.jpg) |

![NXTSpace 办公区（Forum 1 楼）](render/nxt_office.jpg)

| 图书馆和喷泉 | 夜景 |
|---|---|
| ![](render/liv.jpg) | ![](render/liv_night.jpg) |

| DHBW（M 栋）中庭 | HHN（S 栋）中庭 | 礼堂 |
|---|---|---|
| ![](render/dhbw.jpg) | ![](render/hhn.jpg) | ![](render/aula.jpg) |

### 有资料的室内

| 室内 | 依据 | 估算的部分 |
|---|---|---|
| 食堂 | 建筑师的地下层平面图和剖面图：大厅轮廓、庭院、16 根柱子、楼梯、电梯、餐台、每张长桌和圆桌的位置与朝向，地下层深 4.7 m；椅子、灯、墙面和餐台外观依据 Roland Halbe 的照片 | 餐台里的菜品、厨房墙上的窗口、靠墙卡座的细节 |
| OpenSpace 大厅 | 官网的平面图：柱网、主入口、西侧两个门、阶梯舞台、自动贩卖机墙、斜桥、各房间；外观、行车、绿植、家具依据官网媒体照片和用户实拍 | 层高、桌椅的具体摆放 |
| OpenSpace 1 楼（回廊） | 官网平面图里的两个楼梯间和斜桥；2026 年 7 月的 [360° 全景](https://tour.ogulo.com/Guq8)：南半边的玻璃房间、录音棚、木盒子、北侧的开放工位 | 每间房的宽度、家具数量 |
| NXTSpace（Forum 1 楼） | 设计方 [Kami Blusch](https://www.kamiblusch.com/projekte/works/campusfounders) 公布的平面图（2019 年为 Campus Founders 改建）：墙、柱子、屋顶庭院、两个楼梯、阶梯座位、吧台、厨房、前台、玻璃间的位置都按图量取，外轮廓长宽比和模型一致（1.034）。现在的样子依据用户实拍、[NXTSpace 的 LinkedIn 页](https://de.linkedin.com/company/nxtspace-heilbronn)和 [cosmos-hn.de](https://www.cosmos-hn.de/nxtspace/)：THINK TANK 的锈红色幕布、天花上的 GREAT PRODUCT、北窗前的大屏、乒乓球桌、白沙发、楼梯间和东面窗里的灯箱 | 东侧（2019 年图上只有幕布轨道，用户照片里是一道带深色高架的白墙）隔成一间是由照片透视推出的，把它当作 FabLab 是推测；Digital Playground、Coaching 在哪间；办公桌的数量；东北角酒廊和前台按 2019 年的图，现在可能有变动 |
| 图书馆 LIV（R） | 建筑师、图书馆项目网站 liv-projekte.de 和 BauNetz 上的照片：双层玻璃立面、逐层错开的弧形中庭、木格栅顶、顶楼的整圈玻璃和玻璃屋顶。0 楼：红白环形咨询台在旋转楼梯下方，左侧玻璃培训室，右侧闸机、自助借还台和弧形白墙，浅色大石板地。红色旋转楼梯和咨询台在 0 楼正中（依据在校学生的说明），楼梯只连接 0 楼和 1 楼；1 楼是地毯小丘和红橙色座椅。各层内容依据图书馆官网和基金会的资料页 | 平面尺寸、房间划分、家具数量；电梯和封闭楼梯间的位置（现放在闸机后面的右侧）；0 楼右半部（茶座、自动售货机）、储物柜的位置 |
| shop.box（SB） | 2021 年和 2025 年的照片：水波纹镜面不锈钢外墙、黑色门框、两个圆形玻璃闸门；报道：一面货架墙，约一半是冷柜，35 m² | 高度、内部尺寸、商品 |
| care.box（CB，2025 年前是 collect.box） | 官网照片：同样的外墙、玻璃推拉门、深蓝色吸音顶、白色椅子、绿植、带大屏幕的问诊间 | 高度、房间划分 |
| ALDI SÜD（AL） | 2020–2024 年的照片和航拍：带山墙的坡屋顶、金属立缝板、玻璃入口、太阳能板、停车场；店内米色地砖、深色货架、线形灯、过道中间的促销筐 | 店内平面、收银台和入口位置、商品；招牌只写店名，没有画商标图形 |
| REWE（RW，Etzelstraße 38） | 2026 年 7 月的新闻照片和更早的正面照片：米黄色外墙和红色腰线、西端的玻璃门斗、东端靠圆厅的第二个门、钢架玻璃雨棚、1 楼的蓝框玻璃带和波纹金属板；同一栋楼的圆形玻璃厅、储蓄银行、STAPLES、TAKKO 和 dm。店里有面包房、鲜食柜台、寿司柜台、邮局和烟草柜台，依据各家网站 | 店的进深、店内平面、货架和商品（没有找到店内照片）；层高；停车场的车位；朝 Weipertstraße 的一面；招牌只写店名，没有画商标图形 |
| TUM Etzelstraße（E38） | [NavigaTUM](https://nav.tum.de/building/1915)：1 楼的房间编号和用途（大讲堂 101、102，研讨室 117–119，带三间讨论室的休息区 116，自动售货机房 113，准备室 104、109，厕所 106、108、111）；101、102、117 按它给的坐标放。1 楼通道按用户实拍（宽约 4.2 m，北端双扇门，西侧 TUM 自动门）；它上方的玻璃尖顶按 LGL-BW 官方航拍图量出位置和大小（约 38 × 3.9 m，整个屋顶只有这一条）。大讲堂 102 的样子依据用户实拍：露明管线的天花、十排长桌、网背椅、两块吊屏；座位数依据 [LRZ 的房间说明](https://doku.lrz.de/) | 从停车场上楼的入口、直跑楼梯和电梯（按玻璃顶南端和外墙转角推测，没有照片）；门厅、走廊和其他房间的位置；除 102 外所有房间的尺寸和家具；喷绘墙是另画的图案，不是原作 |
| dm（Etzelstraße 38） | 正面照片：玻璃店面和招牌的位置；[echo24 的报道](https://www.echo24.de/geschaeftskunden/geschaeftswelt/heilbronn-dm-markt-wiedereroeffnung-13962765.html)：营业面积约 530 m²、商品种类、照片打印；浅色吊顶、橙色波浪墙和黄色收银台参考其他 dm 分店的照片 | 店内平面、货架和商品；招牌只写店名，没有画商标图形 |
| magic X（Etzelstraße 38） | 用户实拍：在通道东侧，白色立柱、黑色门头、玻璃门、橱窗人台、北端墙上的大招牌、A 字牌；店铺名录里的地址和类型 | 面积、店内平面、货架；海报没有还原。地图上这家店现在也叫 Fun Store，招牌可能会换 |
| M（DHBW） | 照片：条砖端墙前的两跑楼梯、对面 0 到 2 楼的玻璃教室、深色磨石子地、橙褐色木墙、黑色沙发，转角咖啡厅的白色吧台、黑色格栅顶、绿色墙面和橙色吊灯；中庭的位置和大小量自总平面图 | 房间划分、核心筒位置；3 到 5 楼的办公室 |
| N（HHN） | 照片：木纹混凝土端墙、玻璃学习区、浅色磨石子地、木条墙板、方形灯板、两层高的入口厅；中庭量自总平面图 | 房间划分、3 到 5 楼的办公室 |
| S、T（HHN） | 照片：四层白色框架中庭、玻璃教室、木墙板、玻璃屋顶、中庭里的楼梯、约 200 座的讲堂；中庭的数量、位置和大小量自总平面图 | 照片没有注明是哪一栋，两栋用了同一种做法；讲堂放在 T 栋北端是推测；房间划分 |
| L（TUM） | 照片：相对的电梯和白色墙板、橡木拼花地、顶层会议室的环形灯、白色教室；LRZ 的房间说明：L.0.10 机房、L.0.13、L.1.10–L.1.12、L.1.20、L.2.41–L.4.41 等房间号 | 楼层平面、每个房间的位置、1 楼挑空的范围、会议室在哪一层 |
| XR Lab（L 栋 −1 楼） | LRZ 的房间说明和 5 张照片：房间号 L.U.13、约 80 m²、彩色方凳、沙发、白板、柜子、投影；另一处 TUM 网页写的是 L.U.12，两个号都做了门牌 | 在地下层的位置、采光井在楼的哪一侧、地下层其余部分、层高 |
| 礼堂 Aula（H） | 用户实拍视频（反算相机位置）：西北角玻璃门斗、AULA 立体字的朝向、大小和字宽（紧挨号码牌，整行在雨棚下的凹角前面）、门前广场的自行车架、松树木座、指路牌；主办方手册里带尺寸的平面图：门斗、门厅、大厅、舞台、可升降台阶、会议层的每个房间；照片：木墙木顶、灰色座椅、蓝色幕布、两侧屏幕 | 层高、门厅上方的夹层、座位数（手册为最多 514 座） |
| 论坛楼 Forum（A）和 Campus Garden | 从校园桥上的用户实拍：北立面的窗带、实墙、露台遮阳伞和花坛；用户实拍（反算出相机位置，量出楼高 10.1 m、砖盒底边 4.25 m、窗带、FORUM 字、灯杆的位置）；傍晚的用户实拍：1 号门牌、亮灯的店名和 FORUM 字、观赏草花坛、水池；官网带尺寸的平面图：大厅、舞台、门厅、朝东的入口；大厅、舞台和餐厅的照片（圆盘灯、深蓝幕布、绿色弧形卡座、胡桃木墙、拱形绿架吧台） | 餐厅在 0 楼里的确切范围和桌椅；餐厅名用普通字体，没有画标志；C 栋西侧停车场里的两层灰色集装箱房来自同一张照片，位置和大小是估算 |
| 阳光、天空和夜间灯光 | 天空和云的颜色从用户的实拍取样（正午桥上、草坪低斜阳、Forum 晚霞），蓝调夜空参考 Roland Halbe 的夜景；太阳位置按 6 月 21 日计算；Forum 字前的地面灯带（含较暗的几段）、Campus Garden 发光字、灯柱、桥栏杆灯和电梯边缘灯按用户的傍晚照片 | 灯的功率和色温；西侧电梯按东侧同样处理；发光字用开源字体 Damion（SIL OFL），没有复制原店标 |
| DHBW 立体字、草坪上的树（C 栋南侧） | 用户的傍晚实拍（用楼角和水池反算相机）：字与南立面平行、正面朝南，牌子在西端；两棵雪松，中间一棵阔叶树；入口靠立面东段 | 字体笔画；入口在照片里是约 4 m 深的门洞，模型里还是平的玻璃面；围挡布是临时的，没有做 |
| M 栋（9 号）和 N 栋（12 号）之间的庭院 | 用户从图书馆方向拍的傍晚照片（用两栋楼的墙角和窗户反算相机），OSM 的树、航拍树冠：两排交错的大树、石板地里的树坑、长椅（悬空混凝土边板、横铺薄木板、圆木靠背，按用户的近照）、圆柱路灯、12 号门、N 入口、放下的外百叶、M 北端窗户、植草砖和自行车 | 被前排树挡住的后三组长椅按同样节奏排、M 北端右半边的窗户 |
| 图书馆旁的 LIV 立体字和 15 号牌、M 栋北侧草地停车架、图书馆和 S 栋之间的平台 | 用户的两张照片（一张从背面，一张从东侧高处，两张互相核对位置）：窄体字、号码牌、错开的矮钢架、白桦、三块带树的平台、灯柱、栏杆；夜间地灯由用户确认 | 字体用 Barlow Semi Condensed 代替（原字体不确定）；号牌上的小字只画成线条；停车架总数和远处平台的尺寸 |
| AULA、DHBW 立体字的夜间地灯 | 用户确认晚上亮灯 | 灯的样式照 FORUM 的夜景照片做，这两处没有夜景照片 |

### 示意的室内

I（aim）、V、B、C、D（外观依据用户实拍：高 21.8 m、底层玻璃后退、西北角讲堂斜底；西、南两面是推测）、hip 高楼、Edisonstraße 3、学生公寓、OpenSpace 楼的 TUM / 42 部分、GRAVITY 楼上各层（中庭、楼梯和层数依据 Baumeister 的报道）、两座停车楼 G 和 K（车位和坡道按常见尺寸）。有这些楼的室内照片或平面图时，可以在 `src/rooms.js` 里换成真实布局。

| 食堂地下大厅 | OpenSpace |
|---|---|
| ![](render/hall.jpg) | ![](render/openspace.jpg) |

| 食堂取餐区 | OpenSpace 咖啡区 |
|---|---|
| ![](render/counters.jpg) | ![](render/cafe.jpg) |

| 食堂到图书馆路上的木桌椅 | OpenSpace 西侧院子 |
|---|---|
| ![](render/woodtables.jpg) | ![](render/osyard.jpg) |

## 材质与渲染

![](render/gravity.jpg)

**真实感（Cycles 渲染图）**：天空是 Poly Haven 的实拍 HDRI [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)（CC0，8K），玻璃反射的就是这片云；窗后是 `tools/rooms.osl` 算出的有进深的房间，桌子、屏幕、灯和门都是示意；墙面、铺地和草地叠加了大片色差、雨痕和墙角积灰。这三项只在渲染图里有，网页版没有。

**PBR 贴图**：18 种材质（条砖、旧砖、混凝土、铺装、沥青、碎石、草、木、织物、旗面、石材、两种树皮、钢，以及室内的抹灰、抛光地面、橡木拼花、水磨石），每种有基础色、粗糙度、法线、高度四张图。UV 以米为单位，纹理按真实尺寸重复，例如条砖贴图一张对应 3.02 m。

- 15 种来自 [Poly Haven](https://polyhaven.com) 的扫描材质（CC0），真实尺寸从官方 API 读取：

| 用途 | 材质 | 实际尺寸 | 分辨率 |
|---|---|---|---|
| 旧厂房砖墙 | [brick_wall_09](https://polyhaven.com/a/brick_wall_09) | 2.01 m | 4K |
| 木材 | [oak_wood_planks](https://polyhaven.com/a/oak_wood_planks) | 1.20 m | 4K |
| 混凝土 | [concrete_wall_008](https://polyhaven.com/a/concrete_wall_008) | 2.71 m | 2K |
| 沥青 | [asphalt_04](https://polyhaven.com/a/asphalt_04) | 4.04 m | 2K |
| 碎石 | [gravel_floor_02](https://polyhaven.com/a/gravel_floor_02) | 2.00 m | 2K |
| 草地 | [leafy_grass](https://polyhaven.com/a/leafy_grass) | 2.00 m | 2K |
| 织物 | [rough_linen](https://polyhaven.com/a/rough_linen) | 0.27 m | 2K |
| 台阶、路缘、伞座 | [granite_tile_03](https://polyhaven.com/a/granite_tile_03) | 1.80 m | 4K |
| 旗面 | [terlenka](https://polyhaven.com/a/terlenka) | 0.27 m | 4K |
| 阔叶树干 | [bark_platanus](https://polyhaven.com/a/bark_platanus) | 1.50 m | 2K |
| 松树干 | [pine_bark](https://polyhaven.com/a/pine_bark) | 2.00 m | 2K |
| 室内抹灰墙面和吊顶 | [plastered_wall](https://polyhaven.com/a/plastered_wall) | 2.00 m | 4K |
| 抛光地面 | [concrete_floor_worn_001](https://polyhaven.com/a/concrete_floor_worn_001) | 3.00 m | 4K |
| 橡木拼花地板 | [rectangular_parquet](https://polyhaven.com/a/rectangular_parquet) | 2.25 m | 4K |
| 水磨石地面 | [terrazzo_tiles](https://polyhaven.com/a/terrazzo_tiles) | 2.00 m | 4K |

- 校园的外墙是约 49 × 4 cm 的细长条砖，广场是宽约 40 cm、长短错缝的石板，Poly Haven 没有这两种。`tools/make_masonry.py` 按照片里的比例和真实尺寸画出砌法与砖缝，表面颗粒取自 Poly Haven 的 brick_wall_09 和 concrete_pavement。
- 钢材用 `tools/make_textures.py` 生成的贴图：Poly Haven 的金属多为锈蚀板、花纹板或波纹板，与校园的钢构件不符。
- 基础色去掉了平均色和大块明暗，建筑颜色由 `src/campus.js` 的色调决定，贴图只提供纹理变化。
- 高度图的起伏深度（`textures/materials.json` 里的 `height`）是估计值。
- 2K/4K 原图不进仓库，重新获取：

```bash
pip install numpy scipy opencv-python-headless
python3 tools/make_textures.py          # 钢材，以及离线时的备用贴图
python3 tools/fetch_polyhaven.py        # 可加 2k、4k 或 8k 统一分辨率
python3 tools/make_masonry.py && python3 tools/prepare_textures.py
npm install && npm run export
```

**Cycles 渲染**（Blender 5，`pip install bpy`）：

```bash
node tools/export_glb.mjs rooms M S H AL      # dhbw、hhn、aula、aldi_in 四张用的单栋室内
for s in liv_hall boxes aldi_in liv liv_night liv_hill liv_atrium liv_top dhbw hhn aula hall counters cafe osyard woodtables openspace mensa mensa_edge entrance lift court flags lobby steps flag_detail gravity plaza aerial tunnel terrace axis; do python tools/render_cycles.py $s --samples 20 --width 1600; done   # 每张单独一个进程，省内存
```

法线图与高度图（Bump）叠加；织物有绒毛和透光，钢材为各向异性金属，玻璃按菲涅尔反射。太阳高度角 33–38°，远处的空气透视由深度图合成。棱边用 Bevel 节点柔化 4–9 mm；各空间有低密度体积雾（`MIST`，每米 0.0016–0.004；航拍和旗面特写不加）。树冠和松针在渲染脚本里单独生成。

| 大厅的窗格投影 | 旗面褶皱 |
|---|---|
| ![](render/lobby.jpg) | ![](render/flag_detail.jpg) |

## 精细构件与共享网格

`src/parts.js` 里每种构件只建一次：带窗扇和密封条的窗框、外遮阳百叶、窗台板、压顶、圆管扶手、法兰立柱、栏杆、遮阳伞、桌椅、躺椅、旗帜与旗杆、灯杆、镂空树池箅子、轨枕与扣件、桥墩、踏步。NXTSpace、XR Lab 和 OpenSpace 1 楼在 `src/labs.js`，户外的字牌、连廊和环岛种植在 `src/details.js`。每个副本只保存位置、旋转和缩放。

```bash
npm run check     # 核对没有两份相同的网格数据
```

当前结果：2727 份网格，132,272 个副本；存储 334 万个三角面，显示 3083 万个；几何数据 214.0 MB，不共享则为 1634.9 MB；完全相同的网格数据为 0 份。网页版按距离切换精细和简化两种形状。

GRAVITY 底层是透明的：云杉木格、深色地面、阶梯看台、带网栏杆的夹层和绿色钢梁依据设计方照片，房间尺寸是从照片估读的，接待台后面的部分为示意。其他室内见上文。窗帘是随机分布的。遮阳百叶的开合、灯杆和旗杆的五金细节也是示意。

**网页性能**：窗框、窗台、枕木、家具、树叶只在镜头靠近时绘制；看不见的面已删除；贴图为 1K（砖和铺装 2K）WebP，在首帧之后加载，电脑上全部就绪后再在后台把 11 种地面、石材、木材换成 2K；镜头周围约 9 m 的草坪会长出真实草叶；帧率低时自动降低分辨率。各楼的室内走近时才生成，离开后不再绘制；木格栅顶和条形木墙板由着色器按米计算，不占三角面。网页版不用高度图，Cycles 才用。

## 校园外围

| 校园桥东端的电梯和楼梯 | GRAVITY 前的下沉台阶 |
|---|---|
| ![](render/lift.jpg) | ![](render/court.jpg) |

| 行人隧道 | 入口台阶 | 西入口旗阵 |
|---|---|---|
| ![](render/tunnel.jpg) | ![](render/steps.jpg) | ![](render/flags.jpg) |

| 部分 | 依据照片确定的特征 | 估算或简化的部分 |
|---|---|---|
| 行人隧道（Mannheimer Straße 铁路桥下，北侧步道） | 分缝的混凝土桥面、上宽下窄带凹槽的桥墩、比车道高的铺装步道、蓝底白字的 CAMPUS 指示墙 | 深度、净高、墩距；指示墙中段在照片里被桥墩挡住，文字排列是推测；灯是示意 |
| 入口台阶（I、H 之间） | 两段宽台阶、斜穿的坡道、扶手、草地上的立体字、松树 | 级数、总高差约 2.1 m |
| 西入口 | 两排交错的 10 面竖旗（位置量自卫星图）、浅蓝色立体字、暗红绿篱、信号灯 | 旗上只印机构名称，用自绘字体，不复制标志；顺序依据 2021、2022 年两张照片；第 3、8 面在照片里认不出，放的是用户现场见到的 ETH Zürich 和 Max-Planck-Institut，这两面的位置是推测 |
| 校园桥 | 斜拉桥：31 m 斜桅杆、5 根拉索、77 m 主跨无桥墩、钢箱梁、两端玻璃电梯塔、东端带休息平台的钢楼梯 | 桥端高 8 m、轨道上方 9 m；电梯轿厢和背索锚点的细节 |
| GRAVITY 前的下沉地面 | 建筑比 L 楼前的地面低，南侧和东侧有台阶 | 5 级、共 0.75 m，级数和范围为估算 |
| 树木 | 约 390 个树位和冠幅从正射航拍提取（`data/planting.json`） | 树种、树高；GRAVITY 南侧一排树按卫星图目测 |
| 周边 | 建筑轮廓、层高来自地图；东侧低山依据航拍 | 周边楼房的颜色和窗户、汽车、路灯、接触网杆的位置为示意 |
| 地形 | Mannheimer Straße 和 Europaplatz 低于校园，铁路桥下最低 | 街面低约 2 m、桥下低约 5.4 m，都是目测，没有测绘数据 |

街景拍摄于 2022 年 7 月，其余照片为 2021–2022 年。地形在 `src/terrain.js`，旗阵、台阶和隧道在 `src/surroundings.js`，桥、电梯和街道在 `src/street.js`。

## 修改

| 想改什么 | 在哪里 |
|---|---|
| 建筑名称、层数、层高、用途 | `tools/build_data.py` 里的 `CAMPUS` |
| 立面颜色、开间、窗间墙宽度 | `src/campus.js` 里的 `STYLES` |
| M、N、V、I、L 每个窗的位置 | `src/facades.js`（单位为米） |
| 食堂草丘的高度、起止点、庭院 | `src/mensa.js` 里的 `plan` |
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
| L | 白砖；四面的长窗位置量自照片；底部两层高柱廊 | 总高 43 m 由照片反算；北面和西面底层；柱廊的柱数 |
| M | 南面、东面的窗位和层高量自照片；东南角两层高玻璃厅；高起部分长 19.6 m | 西面、北面的窗位 |
| N | 西面的窗位和层高量自照片；西北角玻璃厅；高起部分长 19 m | 东面、北面的窗位，南面中段 |
| S、T | 浅色砖、落地大窗 | 窗的数量 |
| V | 灰褐色砖；南面方窗、底部实墙和两层高深色门框量自照片 | 东面、北面的窗位；西面被树挡住的部分 |
| I | 西面、南面、东面的窗位依据照片；灰色混凝土底座 | 北面的窗位 |
| H、D | 砖墙、横向长窗 | 窗位；A、B、C 没有找到照片，按 D 处理 |
| K | 横向金属百叶 | G 没有找到照片，按 K 处理 |
| R | 双层玻璃幕墙、铜灰色框、屋顶百叶和玻璃女儿墙、内凹的入口，依据照片 | 每面 10 格；内层窄窗的排列 |
| 食堂 | 两座相对切开的草丘；切口边缘从东北端贴地升起、到西南端最高；弧形玻璃立面、金属檐带、玻璃栏板、蛋形下沉庭院和椭圆采光井 | 最高点 4.84 m 和 4.05 m，由五张 Roland Halbe 的照片反算；庭院和采光井的位置取自建筑师平面图 |
| iL | 白墙、连续阳台、退台顶层（依据建筑师效果图，不是实景照片） | 平面、层数 |
| OS | 西面依据官网照片：红砖、弧拱窗、白色卷帘、石窗台、黑色拱形门斗、浅灰金属屋面；东面依据室内照片里的窗 | 窗距、高度、南北两端 |
| HIP、E3、E38 | 没有核对到外观照片 | 整个立面 |

**尺寸**

- 平面轮廓、位置、道路、轨道来自 OpenStreetMap（2026-12-23 提取）。
- 层数来自 OpenStreetMap；L 楼按 Auer Weber 的 10 层（OSM 记 9 层）。O 楼报道称 8 层，照片和 OSM 都是地上 7 层，这里用 7 层。
- `render/entrance.jpg` 用的是照片反算出的机位和焦距，可以和 Kiliansmännle 的原照片逐点比较；树叶按拍摄月份（4 月）处理。
- 高度：V 楼 23 m 来自 OSM，照片量得女儿墙顶约 24 m；HIP 约 35 m 来自当地报道，其余按层数估算。
- 建成年份、面积、车位来自 DHBW 平面图（2018 年 12 月）；O 楼面积来自 Baumeister。
- iL：三栋新楼还没有画进 OSM，用这几个地址留下的旧轮廓代替，4 层是估算。
- E38 按 2 层处理；E3 的地址点落在标为 Fügerstraße 1 的建筑内，按同一栋处理。
- M 楼南侧的木桌椅、GRAVITY 前的野餐桌和大花盆依据用户 2025 年秋的实拍，数量和间距从照片估读。
- 图书馆前的喷泉依据 Roland Halbe 的照片：船形混凝土池沿、接近满沿的深色水面、约 7 股矮水柱、同一圈池沿围着的草坡。每股水的位置和高度从照片估读。
- S、T 之间的玻璃连廊、庭院木平台、DHBW / AULA / aim 的立体字和门牌号、K 停车楼的蓝色招牌、环岛的蒲苇和紫菀、Campus Green 的三棵雪松依据用户实拍和两段视频；位置和大小从画面估读。
- 夜间灯光是估算：没有找到喷泉的夜景照片，水下灯的有无、灯光颜色、亮度和门口灯的位置都不是实测。
- 遮阳伞、灯杆、自行车架、屋顶设备、车道线都是示意；松树的位置依据照片目测。
- 除南侧和西侧街面外，地形按平地处理；F 楼（Hofkammer）没有建模，那里计划改建高楼。

## 数据来源

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，许可为 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。`data/` 中的文件是其衍生数据库，适用同一许可；使用模型时请保留署名。

核对用的航拍图：© LGL, www.lgl-bw.de，[dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0)。仓库里不含航拍图本身。

- [DHBW 校区平面图](https://www.dhbw.de/fileadmin/user_upload/Lageplan_BC_20181215.pdf)
- [NavigaTUM：Campus Heilbronn 建筑列表](https://nav.tum.de/en/campus/heilbronn)
- [OpenSpace](https://openspace.hn/)、[平面图](https://openspace.hn/api/media/file/room-1.png)、[媒体照片](https://openspace.hn/media)
- [haustec：食堂平面图与剖面图（Auer Weber）](https://www.haustec.de/gebaeudehuelle/glas-fassade/schollglas-spezialverglasung-fuer-unterirdischen-speisesaal)、[baunetz wissen](https://www.baunetzwissen.de/stadt--und-dachbegruenung/objekte/kultur-bildung/mensa-auf-dem-bildungscampus-in-heilbronn-9700118)
- [hip Turm（施工方 amos-bau）](https://www.amos-bau.de/hochbau/projekte/hip-turm/)
- [i Live Campus Living（建筑师 ai-p）](https://www.ai-p.de/projekte/investorenobjekte/campus-living-heilbronn)
- [Auer Weber：GRAVITY – Campus Founders](https://www.auer-weber.de/en/projects/details/bildungscampus-campus-founders.html)
- [Baumeister：Gravity](https://www.baumeister.de/neubau-bildungscampus-heilbronn/)
- [MicroShade：Heilbronn Gravity](https://microshade.com/location/germany/)
- [Wikimedia Commons：Bildungscampus Heilbronn 照片](https://commons.wikimedia.org/w/index.php?title=Special:MediaSearch&type=image&search=Bildungscampus+Heilbronn)
- [Roland Halbe：Mensa Bildungscampus Heilbronn](https://rolandhalbe.eu/invisible/mensa-bildungscampus-heilbronn-by-auer-weber/)（高度和室内对照，照片不收录）
- [Dieter Schwarz Stiftung：GRAVITY 启用](https://www.dieter-schwarz-stiftung.de/aktuelles/campus-founders-gravity-eroeffnet-in-heilbronn-eine-neue-adresse-fuer-entrepreneurship-und-co-innovation-in-europa.html)
- [wissensstadt.hn：Hofkammer 地块新高楼计划](https://www.wissensstadt.hn/backstage/heilbronn-plant-in-die-hoehe-neues-hochhaus-fuer-den-bildungscampus/)
- Auer Weber 各楼项目页：[13 号 M 楼](https://www.auer-weber.de/en/projects/details/bildungscampus-cooperative-state-university-bw.html)、[12 号 N 楼](https://www.auer-weber.de/en/projects/details/bildungscampus-hochschule-hn-gebaeude-n.html)、[9 号 L 楼](https://www.auer-weber.de/en/projects/details/bildungscampus-instituts-und-buerohochhaus.html)（立面尺寸量自这些照片，照片本身不收录）
- Campus Green、Forum、D-Bau：[Kronimus](https://www.kronimus.de/referenzen/bildungscampus/)、[Bildungscampus：FORUM](https://bildungscampus.hn/events/veranstalter/forum)、[Campus Garden](https://campusgarden.hn/)
- 图书馆：[Auer Weber](https://www.auer-weber.de/en/projects/details/bildungscampus-liv-library.html)、[HHN：各层设施](https://www.hs-heilbronn.de/en/bildungscampus-b9c3b3bdc893ea28)、[bibliotheksbau.blogspot.com](https://bibliotheksbau.blogspot.com/)
- M、N 楼室内：[Auer Weber 新闻稿（PDF，2017）](https://www.auer-weber.de/fileadmin/media/AW/Aktuelles/2016/170117_HCH_BA1/AuerWeber_PM_Bildungscampus_Heilbronn.pdf)；S、T 楼：[Auer Weber](https://www.auer-weber.de/en/projects/details/bildungscampus-heilbronn-university-buildings-s-and-t.html)
- 礼堂和论坛楼：[活动场地手册（PDF）](https://bildungscampus.hn/fileadmin/user_upload/SCS_O-INFO_Broschuere_Veranstaltungen_EN.pdf)
- [Auer Weber：Bildungscampus 总体规划](https://www.auer-weber.de/en/projects/details/bildungscampus-masterplan-und-staedtebau.html)

照片只用来核对外观，仓库里没有收录任何照片，模型是自己制作的，贴图来自 Poly Haven（CC0）和自制。

这是非官方项目，与校区运营方无关。
- 校园外围照片（Wikimedia Commons，CC BY-SA 4.0，仅作参考，未收入仓库）：[西入口](https://commons.wikimedia.org/wiki/File:Bildungscampus_Heilbronn_Western_Entrance.jpg)、[Europaplatz](https://commons.wikimedia.org/wiki/File:Blick_auf_Bildungscampus_Heilbronn.jpg)、[旗阵](https://commons.wikimedia.org/wiki/File:Heilbronn_Enforcement_Trailer_2021-04-11_4.jpg)、[台阶](https://commons.wikimedia.org/wiki/File:Heilbronn_Bildungscampus_2021-04-11_1.jpg)、[桥梯](https://commons.wikimedia.org/wiki/File:Bildungscampus_Heilbronn_(4).jpg)、[航拍](https://commons.wikimedia.org/wiki/File:Lageplan_Bildungscampus.jpg)
- 行人隧道：[Google 街景，2022 年 7 月](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=49.14727,9.21562&heading=85&pitch=0&fov=70)
- 校园桥：[Fischer 等，Campus Bridge Heilbronn，Footbridge 2022](https://structurae.net/en/literature/conference-paper/campus-bridge-heilbronn)
- 树位：由航拍 [Lageplan Bildungscampus](https://commons.wikimedia.org/wiki/File:Lageplan_Bildungscampus.jpg)（Bildungscampus Heilbronn，CC BY-SA 4.0）提取
- 桅杆、电梯、旗阵的平面位置：Google 卫星图目测
