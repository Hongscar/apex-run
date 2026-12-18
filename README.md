# APEX RUN

[v0.0.1](https://github.com/Hongscar/apex-run/releases/tag/v0.0.1) · [MIT](LICENSE) · [测试报告与已知限制](TEST.md)

一台 Mac 显示赛道，手机通过同一个局域网加入。每局一圈。车辆、道路和场景均用 Three.js 实时生成，游戏音乐及音效由浏览器合成。

![VELA 9 在落日海岸加速](evidence/super.jpg)

| 四人分屏 · 彩虹果园 | 手机无线手柄 |
|---|---|
| ![四辆卡丁车同场竞速](evidence/split-4.jpg) | ![横屏手机手柄](evidence/controller.jpg) |

## Quick start

Race on one shared screen with up to ten phones as controllers. Play solo with the keyboard or scan the lobby QR code on each phone. No mobile app or account required.

1. Install Node.js 22 or later. Download and extract the [source archive](https://github.com/Hongscar/apex-run/archive/refs/tags/v0.0.1.zip).
2. On macOS, double-click `启动 APEX RUN.command`. Alternatively, run `npm ci` and `npm start` in the project directory, then open the local URL printed in the terminal on the host computer.
3. Connect all phones to the same trusted local network. Scan the live QR code, tap **准备** (Ready) on each phone, then **开始比赛** (Start). The first player is the host. The interface is in Simplified Chinese.

The browser tests use simulated touch devices. Physical phone latency and Safari compatibility still need testing. Keep the server on a trusted local network.

## 现在开一局

先[下载初版源码](https://github.com/Hongscar/apex-run/archive/refs/tags/v0.0.1.zip)并解压，或运行 `git clone https://github.com/Hongscar/apex-run.git`。

1. 在 Finder 双击「启动 APEX RUN.command」。保留打开的终端窗口。大屏自动打开本机大厅，建议用启用硬件加速的 Chrome。首次运行缺少依赖时会联网安装，安装完成后可断开互联网，保留 Wi-Fi。需有 Node.js，推荐 22 或更新版本。
2. 选「超级赛车」驾驶 VELA 9 跑落日海岸 5.2 公里，或选「卡丁车」驾驶 COMET 07 跑彩虹果园 2.4 公里。先在大屏点一次按钮，允许浏览器播放声音。按 F 全屏，可将浏览器移到电视或投影仪。
3. 单人键盘直接点「开始比赛」。默认有 3 辆电脑对手，大厅右上设置可改为 0 或 1 辆。手机玩法请扫大厅右下角二维码，哪怕只有一台手机也可以单独开赛。每部手机用自己的系统浏览器打开，横握，无需注册。
4. 手机加入后大屏自动选中「多人游戏」。等所有在线玩家点击「准备」，第一位加入的房主或大屏点击「开始比赛」。三个倒计时后发车。若手机未出现全屏，点右上角全屏图标。竖屏锁定时界面自动旋转。
5. 结算可再来一局、更换赛道或返回大厅。手柄保持连接。结束游玩时在启动窗口按 Control+C 关服。

## 驾驶

|操作|大屏键盘|手机|
|---|---|---|
|加速|W 或 ↑|长按绿色踏板，也可启用自动油门|
|刹车|S 或 ↓|红色踏板，同时按下油门时先刹车|
|左右转向|A、D 或 ←、→|在左区向两侧滑动，距离越大转向越强|
|氮气|按住 Shift|按住蓝色闪电或从油门滑上，滑回后停止|
|漂移|有速度后转向并按空格|大幅转向并刹车，卡丁车急转也会漂移|
|近远视角|C|比赛时点相机|
|暂停 / 继续|Esc 或右上角暂停|房主用顶部按钮|

弯道会产生向外侧的惯性。看小地图上的高亮路段提前转弯，出弯回正。撞护栏或路锥会损失速度。卡丁车漂移超过 0.28 秒后松开可加速。蓝色箭头是加速带，黄色条纹跳台能让赛车腾空。氮气用完会恢复。

手机右上设置可改昵称、左右手、震动、方向灵敏度和按键大小与偏移。偏好保存在该浏览器。账号无需登录，换浏览器、清除网站数据、切换地址或使用隐私模式会影响身份恢复。

## 聚会规则与掉线恢复

- 单人键盘与手机房间分开。手机场次不额外加入键盘车或电脑对手。每个编号有自己的颜色、车辆、进度、视角和仪表。3 人采用一主两副，5、7、8 人的剩余位置展示排名。
- 以冲线时间排已完赛车手。第一名冲线后默认再等 30 秒，可在发车前改为 15 / 60 / 90 秒。到时仍未完赛的按实际里程排序。个人最佳按大屏浏览器、赛道、编号和昵称保存。
- 比赛中加入的人等待下一局。已有旁观者时可返回大厅，等他们准备后一起发车。房主断线后在线玩家接管。需要离开可在手柄设置点「退出房间」。
- 原手机短暂掉线会自动重连。比赛内保留席位，比赛外离线超过约 60 秒后可释放。大屏刷新会恢复为暂停状态，点继续即可。关掉服务器、关闭大屏标签或更换网络后不保证恢复。
- 房间使用普通局域网 HTTP 和 WebSocket，无登录。仅在可信私人网络内使用，不要向互联网转发端口。仅本机回环地址能当大屏。

## 连不上时

优先检查手机和电脑是否同一局域网，关闭可能阻断本地访问的访客网络隔离。若 macOS 询问是否允许 Node 接收入站连接，请按自己的网络信任情况决定。二维码下方是可手输的完整地址，前面加 http:// 即可。电脑有多张网卡时点击地址切换，选与手机同网段的地址再扫码。端口 8277 被占用时自动顺延，以本次大厅为准。避免同时开启两份服务器或多个大屏标签。

若手机浏览器不提供震动、屏幕常亮或方向锁定，触屏按键仍然可用。局域网普通 HTTP 下常亮可能不可用，聚会前可临时延长手机自动锁屏时间。若画面卡顿，在大屏设置选「流畅」，关闭其他高负载应用。

## 源码与验证

在此目录可用 npm ci 安装完整依赖，npm start 启动服务。浏览器测试需要本机 Chrome。运行步骤和实测数据见 [测试报告](TEST.md)，截图及原始数据在 [evidence](evidence/)。

- server.js 管理本地文件、二维码、玩家、房主和消息转发。
- public/main.js 管理大厅、房间同步、结果、键盘和刷新恢复。public/race.js 在大屏以每秒 120 个固定时间步更新所有车辆。
- public/render.js 共享赛道并按视口渲染。track.js、vehicles.js、effects.js、hud.js 和 audio.js 分别负责赛道、车辆、漂移效果、比赛仪表和合成声音。
- public/pad.html、pad.css、pad.js 实现手机触控、自动重连和偏好。
