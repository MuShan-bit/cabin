<p align="center">
  <img src="public/art/cabin.png" width="72" alt="木杉小屋" />
</p>

# 木杉的数字小屋

用 Three.js 实时渲染的等距三维卧室。房间跟着本地时间变化：白天有阳光落在窗台，傍晚亮起橙色日落，夜里只留下台灯和床沿的灯带。点击台灯、窗帘和房间里的物件，可以开关设备、翻开小屋的手记。

**在线体验：** https://mushan-bit.github.io/cabin/

<p align="center">
  <img src="docs/preview-day.webp" width="49%" alt="白天的小屋" />
  <img src="docs/preview-night.webp" width="49%" alt="夜晚的小屋" />
</p>

## 功能

- 正交等距镜头，拖拽旋转、滚轮缩放，按 `0` 复位
- 依据本地时间计算太阳高度角，在白天、黄昏、夜晚之间平滑过渡光照、天空与窗景
- 窗帘开合与台灯开关带有缓动，室内光、窗景和屏幕画面同步变化
- 工作台、书架、电台、闹钟可点选，镜头会聚焦到对应角落
- 桌面与窄屏自适应，尊重系统「减少动态效果」偏好
- WebGL 不可用时回退到静态预览

## 快速开始

需要 Bun 1.2 或更高版本。

```bash
bun install
bun run dev
```

| 命令 | 说明 |
| --- | --- |
| `bun run dev` | 启动本地开发服务器 |
| `bun run check` | TypeScript 类型检查与 Biome 检查 |
| `bun run build` | 执行检查并构建到 `dist` |
| `bun run preview` | 预览构建结果 |

## 部署到 GitHub Pages

仓库包含 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)，推送到 `main` 后会自动构建并发布到 GitHub Pages。

首次使用时，在仓库的 **Settings → Pages** 中把 **Source** 设为 **GitHub Actions**，或者通过命令行开启：

```bash
gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow
```

构建使用相对资源路径（`vite.config.ts` 中的 `base: './'`），因此项目页、自定义域名或任意子目录都能直接运行，无需修改路径。

## 项目结构

```
src/main.ts                 入口：加载场景、绑定交互与内容面板
src/scene/room.ts           场景装配：渲染器、光照、拾取、按需渲染
src/scene/camera.ts         镜头导演：聚焦、复位与键盘控制
src/scene/sun.ts            太阳位置与昼夜判断
src/scene/window-view.ts    窗景、云层与城市天际线
src/scene/blinds.ts         窗帘开合
src/scene/strip-lights.ts   床沿灯带
src/scene/materials.ts      光照相关的材质着色
src/ui/                     入场动画、图标、内容面板
public/models/room.glb      房间模型
public/art/                 贴图与图标
```

## 说明

房间模型约 3.7 MB，首次加载会播放入场动画。场景采用按需渲染：画面没有变化时不重复绘制；标签页隐藏或场景离开视口时暂停。

## 许可

[MIT](LICENSE) © 2026 MuShan
