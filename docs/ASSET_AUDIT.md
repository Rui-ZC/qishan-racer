# 校园场景数据与素材来源

## 两校区校园模型

- 戴劭勍的 [3dmodelFJNU](https://github.com/GISerDaiShaoqing/3dmodelFJNU) 使用 MIT 授权，原始资料在 `data/refs-fjnu`。`SmartSchool.3ws` 是 CityEngine 的历史校园模型。其投影是 UTM 50N，转换脚本将几何定位到游戏卫星图同一坐标系。
- `python tools/build_campus_mesh.py` 从 3WS 转换建筑网格、材质和贴图，替换游戏中 157 个匹配的 GIS 轮廓。又玄图书馆和协和行政楼的屋檐、入口、窗带和招牌根据官网照片补建。另两套科技楼 KMZ 是选址项目资料，和主场景早期备选方案重叠。
- `python tools/build_campus_surfaces.py` 直接使用 3WS 原始三角网，将 4 处公路、11 处主干道、329 处次级道路和广场、22 处水面和 52 处平面运动设施烘焙为 `surfaces.glb`。导出同时生成正向路宽数据，由反向赛道逆序使用。宽度同时用于赛道路面、边线、人行道、AI 车道限制和驶离赛道判定。
- 既有 OpenStreetMap（ODbL）中心线继续决定路线、起终点和比赛进度。718 个样本中有 269 个中心及两侧落在可靠的 3WS 主干路面范围内。无可靠横断面的位置沿用既有 15 米参考宽度，并在相邻区间平滑过渡。运行时宽度范围为 12.3–16.0 米。
- 校外山形使用 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 高程数据，围绕已对齐的校园底图过渡。植被位置由 `tools/build_campus_vegetation.py` 从既有 Esri 正射底图筛选，属于近似的树冠分布。湖岸石沿根据照片和水面轮廓补建，极致画质使用同一水面几何生成实时倒影。

## 照片与渲染资产

- [两校区实景参考](../data/references/README.md) 收录已筛选的官方照片、发布页与原图分辨率，包含旗山的星雨湖全景和教学楼全景、又玄图书馆正立面，也包含协和行政楼临湖立面、星波湖、校门和协和教学区高位夜景。新增实景资料存于本地建模目录，网站导览提供官方原文链接。
- 首页沿用本地旗山航拍和协和校区参考照片。旗山航拍来自[福建师范大学招生办](https://zsb.fjnu.edu.cn/)，协和旧照片来自[《申报考读》原图](https://www.sqaad.org.cn/upload/files/20200703101121%281%29.jpg)。
- 逐风 GT、溪源 RS 与近景阔叶树使用 [Tevy](https://tevy.dev/) 的 Electric GT、Rally Car 与 Plane Tree，CC0。玑衡 EV 使用 Eric Chadwick（Darmstadt Graphics Group）的 [Khronos Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept)，CC BY 4.0。对 EV 做了外观裁减、车漆替换与轮胎动画适配。
- [Poly Haven](https://polyhaven.com/) 的 Aerial Asphalt 01、Aerial Grass Rock 与 Kloofendal 48d Partly Cloudy Pure Sky 为 CC0。沥青与草地用于比赛近景，纯天空 HDR 图经色调映射后用于日景。
- KTX2 转码由项目已有 Three.js 依赖内的 Basis Universal 处理，使用 Apache 2.0 授权。模型、解码器、贴图和路面可由同一站点提供。

本轮未新增 npm 依赖或安装技能。外部 GLB 经过文件头、内嵌资源和大小检查。场景仍基于旧 3WS、卫星影像与官方照片，楼体改建时间、逐棵树和原始数据缺失路段存在近似。
