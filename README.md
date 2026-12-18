# Dynamic Live Wallpaper — Refactored

**让热爱，不再静止。**

这是一款会跟着桌面图标改变地形的 Windows 动态壁纸。把几个文件夹排在一起，草地上就会聚起一团云。换到沙滩，把一个图标拖到海面，脚下会浮出一座小岛。到了枫林，相邻的空地会连成小径。

[在 Windows 上运行](#在-windows-上运行) · [先在浏览器里试试](#浏览器预览) · [查看更新记录](LOCAL_CHANGES.md) · [English](#english)

![依次拖动草地、沙滩和枫林小径中的示例图标，云团、岸线和林间小路跟着改变](docs/images/adaptive-demo.webp)

## 三种风景，九幅全景

每行是一个主题，从左到右依次是**晨光、黄昏、月夜**。在预览上方选择光线时段，就能用同一套图标布局看看一天里的变化。

![草地、沙滩与枫林小径在晨光、黄昏和月夜下的九幅全景](docs/images/three-themes.webp)

| 主题 | 移动图标时 | 可以调整的景物和环境 |
| --- | --- | --- |
| 草地 | 云团在图标下聚拢。移走图标，草地从云下露出来 | 鲜花、蘑菇、蝴蝶、萤火虫、小兔、风车，以及云团大小和流动速度 |
| 沙滩 | 图标靠近岸边，沙滩向外延伸。拖到远处，沙洲与岸边分开 | 遮阳伞、贝壳、海星、螃蟹、帆船、海龟，以及岸线曲折程度和浅海宽度 |
| 枫林小径 | 树林给图标让出空地，附近的小路随布局改道 | 林木、蕨丛、蘑菇、落叶、松果、路标、狐狸、萤火虫，以及空地宽度和风速 |

## 走近一点

![小黑猫在草地上伸懒腰，海边的孩子把贝壳贴到耳边，小狐狸跃起追逐枫叶](docs/images/characters.webp)

小黑猫在草地上打盹，放风筝的孩子跑过云影。海边的孩子捡起贝壳，贴到耳边听一会儿，再把它放回沙地。到了枫林的月夜，偶尔会有一只萤火虫飞到熟睡的狐狸身边。

在「元素」里点角色或景物的小图就能跟随它。也可以点预览上方的「近景」，用「下一个」切换目标。按 `Esc` 回到全景，刚才试摆的图标还在。近景只影响设置页，实际桌面和导出画面保持全景。

## 先试摆，再整理桌面

![草地主题的设置界面，左侧是带示例图标的预览，右侧可以增减景物，下方可以更换主题](docs/images/settings.webp)

1. **试摆图标**　打开「自适应」，在预览里拖动一个图标，或从空白处框选多个图标一起拖动。按住 `Ctrl` 点击可加选或取消选择，方向键可微调位置。
2. **撤销或还原**　按 `Ctrl+Z` 撤销一步。在全景下按 `Esc` 或点「还原图标」回到实际布局。试摆只影响预览，切换主题或收到新的桌面布局后会自动还原。
3. **布置风景**　在「元素」里调整景物大小和数量，数量设为 0 即可隐藏。在「环境」里切换光线和帧率。各主题单独保存设置。
4. **分享画面**　结束试摆后，可导出图片或视频。视频优先使用 H.264 MP4，编码不可用时回退到 WebM。分享时用示例图标和色块代替真实图标与文件名。

想保留试出来的布局，请在 Windows 桌面上移动实际图标。壁纸会跟着更新。

## 在 Windows 上运行

当前版本 **0.3.10**，支持 Windows 10 / 11 x64，需安装 Microsoft Edge WebView2 Runtime。下载并解压[源码 ZIP](https://github.com/zhangzhi2004/dynamic-live-wallpaper-refactored/archive/refs/heads/main.zip)，在项目根目录打开 PowerShell，依次运行以下命令。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\host\build.ps1
.\host\bin\Deskland.exe
```

构建使用 Windows 自带的 .NET Framework 编译器。首次构建会从 NuGet 下载 WebView2 SDK。之后可直接启动 `host\bin\Deskland.exe`，保留它和 `prototype` 的相对位置。

- 打开 **Deskland Preview**，选择主题。顶部出现「桌面已应用」后，回到桌面移动图标即可看到变化。若提示应用失败，点击状态文字重试。
- 壁纸目前覆盖主显示器。前台窗口最大化或全屏时自动暂停，也可以从系统托盘手动暂停、恢复或退出。
- 「自动」优先以 60 帧为目标，持续掉帧时降低到 30 帧。也可以手动选择「节能 30」或「流畅 60」。

## 浏览器预览

装有 Node.js 时，在项目根目录运行下面的命令，再打开 [本地预览](http://localhost:5178/settings.html)。浏览器使用示例图标，可以体验试摆、切换主题和近景。读取实际桌面图标位置需要 Windows 宿主。

```sh
node prototype/serve.mjs
```

## 开发与测试

Windows 宿主用 C# 和 WebView2 把壁纸放在桌面图标下方。主题页面用 JavaScript、WebGL 和 Canvas 绘制地形与角色。拖动一组图标时，三个主题都会复用静止图标的地形数据。

在 Windows 上另开一个终端运行检查。

```powershell
npm ci
npm test
npm run test:catalog
```

浏览器测试默认使用本机 Edge。也可以运行 `npx playwright install chromium --only-shell`，在当前 PowerShell 窗口设置 `$env:DESKLAND_TEST_CHROMIUM='1'`，再运行 `npm test`。

[Windows 宿主说明](host/README.md) · [角色与景物原画](docs/illustration-039.md) · [枫林素材记录](docs/maple-art.md) · [更新记录与绘制原理](LOCAL_CHANGES.md)

## English

**Dynamic Live Wallpaper — Refactored** is an independent Windows adaptation of [BLEZZ0102/Deskland](https://github.com/BLEZZ0102/Deskland). Move a desktop icon and watch a cloud gather over the meadow, a sandbar rise from the water, or a path connect two forest clearings. Each theme offers morning, dusk and moonlight presets.

Drag one icon or box-select a group in the preview. The preview leaves your Windows desktop untouched. Press `Ctrl+Z` to undo a move or `Esc` to restore the layout. Click a character in the Elements panel to follow it, then press `Esc` to return to the full scene.

[Build the Windows host](#在-windows-上运行) on Windows 10 or 11 x64 with the WebView2 Runtime to use your desktop layout. For a quick demo with sample icons, run `node prototype/serve.mjs` and open [the local preview](http://localhost:5178/settings.html). Shared images and videos use anonymous icons. Video export prefers H.264 MP4 and falls back to WebM.

## 项目来源与许可

本项目基于 [BLEZZ0102/Deskland](https://github.com/BLEZZ0102/Deskland) 独立修改，沿用 GPL-3.0 许可。详见 [LICENSE](LICENSE)、[原作者声明](NOTICE)、[第三方组件说明](THIRD_PARTY_NOTICES.md)和[名称与图标说明](TRADEMARKS.md)。
