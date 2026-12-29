# 旗山逐风 · 完整需求与交接路径清单

> 说明：本文件是需求原文归档，整理时对应的旧工程目录为 `qishan-racer`。当前实际工程在 `RacerCN`，文件结构与本文第五节列出的旧结构不同，以根目录 `README.md` 与 `docs/HANDOVER.md` 为准。

项目：`F:\Program\StarProgram\qishan-racer`
整理口径：从对话第一句开始，按时间顺序原文收录用户需求（含附件路径、参考链接、部署域名），不包含实现思路。
整理时间：2026-11-13

---

## 一、第 1 条需求（2026-11-12 13:25，对话起点）

> 现在你是一名优秀的前端开发工程师，精通前端开发以及项目部署，你需要帮我创建一个前端赛车游戏，所有文件均需保存在本文件夹的子目录，以下是我的需求：
> 1.技术栈：可使用但不限于React.js/Vue等js框架，以及Go等其他前端语言，满足需求的语言均可；
> 2.游戏定义：一款支持单人，多人，在线的3D赛车游戏；
> 3.支持选择地图，自定义房间（局域网以及在线联机）；
> 4.支持多种地图，默认使用福建师范大学旗山+河西校区地图（若没有现成的就调用网络地图数据构建，本机网络可访问Google Earth，同时此前项目也用过腾讯和高德地图API了，你也可以调用，prompt:网页城市数字可交互沙盘，城市是福建师法大学旗山+河西校区，根据网络地图数据和图片识别地形、城市建筑道路交通等，建模写实精细、整体可以旋转缩放平移。可以拖动24小时的时间条呈现白天黑夜，点击地标能呈现信息，可以第一人称视角城市漫游）；
> 5.使用CloudFlare Worker作为云端服务支持，包括但不限于排行榜等。

---

## 二、后续需求（按时间顺序）

### 2026-11-12 14:39
> 部署云端吧

### 2026-11-12 14:40
> 部署云端吧，另外加一个在线真人和AI匹配

### 2026-11-12 15:04
> 速度太低了，建模和地图不对，而且赛道线路不对，可以再用腾讯的API调用做

### 2026-11-12 15:43
> 写个本地一键启动脚本，我先试试起

### 2026-11-12 16:02
> 几个问题和优化建议：
> 1.车辆模型做的好看一些，参考跑车和WRC车辆
> 2.线路不对，需要校内大环线，绕旗山和河西校区一圈
> 3.场景特征不明显，请搜索大量福师大旗山校区和协和学院（河西校区）照片场景还原
> 4.左右方向灵敏度太高
> 5.附上图片及文章作为部分参考，（三条微信公众号文章链接，见第三节）
> 6.可以多调用skill,agent,MCP完成
> 7.完成后1小时无响应执行关机

附件（用户提供 5 个文件，路径见第三节）。

### 2026-11-12 16:42
> 启动一下我看看

### 2026-11-12 17:04（该条为 17:03 消息被中断后重新发送的最终版）
> 先上线当前，写一份详细思路复现和交接文档放本地，然后构建下一个版本：
> 1.路线不是校内不对，同时一眼看出来线路不对，Google Earth确实可以用;
> 2.另外再去搜一下福建师范大学旗山校区和协和学院的建筑，再去优化完善一下建筑，然后建筑细节优化一下，场景再次细节构建；
> 3.增加场景切换，比如白天，中午；
> 4.必须高度还原场景，一直重复到地图还原度极高为止；
> 5.调用API确认校内线路，同时性能优化一下，最大呈现效果优先；
> 6.多去b站，抖音，小红书搜相关视频，根据视频进一步重构场景；
> 7.彻底重构地图；
> 8.去Github找一下相关项目怎么做的参考人家，地图场景太粗糙；
> 9.线路走向应该从协和出发由西向东，由北向南；
> 10.worker域名换成ranking.racer.828696.xyz，cf端部署过了；
> 11.完成后10分钟内关机。

### 2026-11-13 04:26
> 跑一下我看看

### 2026-11-13 04:51
> 1.音效不行，换一个好些的音效和车辆建模，去Github找；
> 2.赛道加载还是有问题，不显示赛道，背景过于空荡，画风过老；
> 3.学校建筑参考Github：GISerDaiShaoqing/3dmodelFJNU，赛车实现可参考mrdoob/starter-kit-racing，或者其他Github项目，一定要参考Github项目！

### 2026-11-13 05:46
> 先整理我的需求给我，然后解决建筑有问题，一直有空气墙

### 2026-11-13 06:02
> 完成后半小时没反应，自行关机。如果我没有做任何操作的话。

### 2026-11-13 08:03
> 运行看下

### 2026-11-13 08:13
> 列出我的完整需求和给你的文件路径，我要交给别的AI，不需要写你的思路，只需要写我的需求

### 2026-11-13 08:18
> 需求不对，从最开始的第一句开始

---

## 三、用户提供的文件路径与参考链接

### 用户提供的图片附件（2026-11-12 16:02）
1. `C:\Users\Administrator\.qoder\tmp\F--Program-StarProgram\images\99593e28-52e3-4748-b766-a30d163a3925\d93d4a2a-3c1d-45e4-8424-bc7aee9bcd49.png`
2. `C:\Users\Administrator\.qoder\tmp\F--Program-StarProgram\images\99593e28-52e3-4748-b766-a30d163a3925\9d336f58-15d7-4444-94c0-d2ec4f217aae.png`
3. `C:\Users\Administrator\.qoder\tmp\F--Program-StarProgram\images\99593e28-52e3-4748-b766-a30d163a3925\161502f1-f7d1-4d27-bcdb-5d0fc66806a4.png`
4. `C:\Users\Administrator\.qoder\tmp\F--Program-StarProgram\images\99593e28-52e3-4748-b766-a30d163a3925\5c023ee7-b8a0-4dde-bbfd-43f5202275d0.png`
5. `C:\Users\Administrator\.qoder\tmp\F--Program-StarProgram\images\99593e28-52e3-4748-b766-a30d163a3925\635be73b-fef5-4769-98cb-fb1f48bc4f48.jpg`

### 用户提供的参考文章（2026-11-12 16:02）
1. `https://mp.weixin.qq.com/s/fQOQf0a21icfh-cfHieRtg?from=groupmessage&scene=1&subscene=10000&sessionid=1794495370&clicktime=1794499239&enterid=1794499239&ascene=1&fasttmpl_type=0&fasttmpl_fullversion=8518121-zh_CN-zip&fasttmpl_flag=0&realreporttime=1794499239217`
2. `https://mp.weixin.qq.com/s/iZ89aHGXbGKsSs9ttjqi6Q?from=groupmessage&scene=1&subscene=10000&sessionid=1794495370&clicktime=1794499245&enterid=1794499245&ascene=1&fasttmpl_type=0&fasttmpl_fullversion=8518121-zh_CN-zip&fasttmpl_flag=0&realreporttime=1794499245679`
3. `https://mp.weixin.qq.com/s/emi_RaFeQrWvqpDr71HPbw?from=groupmessage&scene=1&subscene=10000&sessionid=1794495370&clicktime=1794499257&enterid=1794499257&ascene=1&fasttmpl_type=0&fasttmpl_fullversion=8518121-zh_CN-zip&fasttmpl_flag=0&realreporttime=1794499257263`

### 用户提供的 GitHub 参考
- `GISerDaiShaoqing/3dmodelFJNU` — 学校建筑数据（SHP 实测轮廓）
- `mrdoob/starter-kit-racing` — 赛车实现参考（首选）
- 其他 GitHub 赛车项目 — 允许自行选择
- 车辆模型、音效 — 授权去 GitHub 找

### 用户提供的部署信息
- Cloudflare Worker 域名：`ranking.racer.828696.xyz`（用户表示 CF 端已部署过）
- 云端服务要求：Cloudflare Worker，包括排行榜等

---

## 四、需求条目汇总（验收口径）

### A. 游戏本体
- A1. 3D 赛车游戏，支持单人、多人、在线。
- A2. 支持选择地图。
- A3. 支持自定义房间，含局域网联机和在线联机。
- A4. 支持多种地图，默认福建师范大学旗山 + 河西（协和学院）校区地图。
- A5. 在线真人 + AI 混合匹配。
- A6. Cloudflare Worker 提供云端服务，至少包含排行榜。
- A7. 部署到云端。

### B. 地图与路线
- B1. 使用网络地图数据构建（Google Earth 可用；腾讯、高德地图 API 均可调用）。
- B2. 路线必须是校内大环线，绕旗山和河西校区一圈。
- B3. 调用 API 确认校内线路。
- B4. 路线走向：从协和出发，由西向东，由北向南。
- B5. 路线不能一眼看出错误；必须高度还原真实校园。
- B6. 场景切换：至少白天、中午（后续扩展时段）。
- B7. 建筑需按福建师范大学旗山校区和协和学院真实建筑优化完善。
- B8. 场景特征必须明显，参考大量实景照片、B 站/抖音/小红书视频重构。
- B9. 地图和场景持续迭代，直到还原度极高；地图要彻底重构。
- B10. 性能优化，最大呈现效果优先。

### C. 车辆与操控
- C1. 车辆模型要好看，参考跑车和 WRC 车辆；可去 GitHub 找现成模型。
- C2. 速度不能太低。
- C3. 左右转向灵敏度不能太高。
- C4. 更换质量更好的音效（引擎/刹车/氮气等），来源限定 GitHub。

### D. 画面
- D1. 修复赛道不显示问题。
- D2. 背景不能空荡。
- D3. 画风不能过老。
- D4. 学校建筑参考 `GISerDaiShaoqing/3dmodelFJNU`。
- D5. 赛车实现参考 GitHub 项目，**必须参考，不允许自写**。

### E. 逻辑与碰撞
- E1. 赛道逻辑彻底重写，参考 GitHub 项目，不准自己写。
- E2. 修复建筑「空气墙」：不能有无形碰撞体阻挡车辆，也不能穿过实体建筑。

### F. 工程与交付
- F1. 所有文件保存于项目子目录。
- F2. 提供本地一键启动脚本。
- F3. 写详细的思路复现与交接文档，放本地。
- F4. 多调用 skill、agent、MCP 完成任务。
- F5. 每次修改后实际启动/运行验证。
- F6. 交付真实产物（截图/文件），不以口头说明代替。

### G. 无人操作关机
- G1. 2026-11-12 要求：完成后 1 小时内无响应则关机。
- G2. 2026-11-12 要求：完成后 10 分钟内关机。
- G3. 2026-11-13 最新要求：完成后半小时内用户无任何操作，则自行关机。
- G4. 关机仅在没有用户操作时执行；用户有交互则不得关机。

### H. 长期约束
- H1. 高德 AMap key 只用于离线数据烘焙，不得出现在 `src/`、`dist/`、`worker/` 或任何客户端产物。
- H2. 临时文件放项目 `.tmp`，尽量不使用 C 盘。
- H3. Windows 关机命令使用 `MSYS_NO_PATHCONV=1 shutdown.exe /s /t <秒> /c "..."`。
- H4. 禁止用 `shutdown /a` 试探关机排程（会取消关机），只有确实需要取消时才执行。

---

## 五、项目文件路径

### 根目录
- `F:\Program\StarProgram\qishan-racer\`
- `package.json`、`vite.config.ts`、`start.bat`
- `README.md`
- `docs\HANDOVER.md`（复现/架构/部署交接文档）
- `docs\REQUIREMENTS.md`（本文件）
- `docs\screenshots\`
- `dist\`（生产构建产物）

### 游戏核心
- `src\game\world.ts`（场景、建筑、树木、碰撞体）
- `src\game\car.ts`（车辆物理、OBB/多边形碰撞响应）
- `src\game\track.ts`（闭环赛道几何、采样、投影）
- `src\game\track.legacy.ts`（旧版赛道，已废弃）
- `src\game\lapTracker.ts`（分区圈速校验）
- `src\game\engine.ts`（比赛循环、相机、暂停）
- `src\game\input.ts`（键盘/触摸输入）
- `src\game\audio.ts`（音效播放）
- `src\game\carModel.ts`（GLB 车辆加载）
- `src\game\ai.ts`、`src\game\effects.ts`、`src\game\visuals.ts`

### 地图与数据
- `src\data\fjnuBuildings.ts`（212 栋 SHP 实测建筑轮廓与高度）
- `src\data\fjnuRoute.ts`（5.0 km 双校环线，AMap 步行路线）
- `src\data\fjnuTrees.ts`、`src\data\fjnuLayout.ts`、`src\data\osmBuildings.ts`
- `src\data\maps.ts`、`src\data\cars.ts`

### 运行时资源
- `public\models\chassis-draco.glb`、`public\models\wheel-draco.glb`
- `public\audio\engine.mp3`、`accelerate.mp3`、`boost.mp3`、`crash.mp3`、`honk.mp3`、`tire-brake.mp3`
- `public\art\fjnu.jpg`、`lake.jpg`、`mountain.jpg`
- `public\draco\`（Draco 解码器）

### UI 与网络
- `src\screens\`（Home / Garage / MapSelect / Room / GameScreen / RaceHud / Results / Leaderboard / SettingsPanel / TopBar）
- `src\net\client.ts`、`src\net\protocol.ts`
- `src\lib\storage.ts`、`src\styles.css`

### 服务器与部署
- `server\lan-server.mjs`、`server\realtime.mjs`、`server\vite-plugin.ts`
- `worker\src\index.ts`、`worker\wrangler.toml`
- `worker\migrations\0001_init.sql`、`worker\migrations\0002_room_kind.sql`

### 离线烘焙工具（AMap key 仅在此类脚本运行时使用）
- `tools\bake_fjnu.py`、`tools\build_route.py`、`tools\build_layout.py`、`tools\build_trees.py`、`tools\bake_detail.py`

### 验证与截图
- `.tmp\shots\run-start.jpg`、`.tmp\shots\run-driving.jpg`
- `.tmp\shots\look-library.jpg`、`look-xiehe.jpg`、`look-south-track.jpg`、`look-west-track.jpg`、`look-sport-college.jpg`、`look-youxuan.jpg`
- `.tmp\run-look.mjs`（无头浏览器运行/截图脚本）
- `.tmp\airwall-verify.ts`（空气墙静态校验）
- `.tmp\airwall-sweep.mjs`（赛道全程碰撞扫描）
- `.tmp\airwall-run.mjs`（穿行实测）
- `.tmp\user-requirements-full.md`（从对话记录提取的原始需求全文）

---

## 六、运行方式

```bash
cd F:\Program\StarProgram\qishan-racer
npm install
npm run dev          # 开发服务器，默认 http://localhost:5173/
npm run build        # 生产构建到 dist/
```

Windows 本地双击：`start.bat`
