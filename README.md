# Codex 精简版主题包

这是适用于 Windows 版 Codex 的精简主题包，无托盘常驻程序、无隐藏 PowerShell 快捷方式，内置 6 套静态与动态视频主题。

> 当前仅支持 Windows。如需 macOS 版本，欢迎在 [Issues](https://github.com/yj-cup/Codex-Neon-Rain-Theme/issues) 留言反馈。

## 正式版下载

**[下载 Windows 主题包 v1.0.1（ZIP）](https://github.com/yj-cup/Codex-Neon-Rain-Theme/releases/download/v1.0.1/Codex-Neon-Rain-Theme-v1.0.1.zip)**

查看更新说明与最新正式版可前往 [GitHub Releases](https://github.com/yj-cup/Codex-Neon-Rain-Theme/releases/latest)。

下载后完整解压，打开包含 `启动主题.cmd` 的文件夹，按下方说明选择主题。

## 运行要求

- **操作系统**：Windows 10 / 11
- **Codex 客户端**：通过 **Microsoft Store** 安装且已注册到当前用户的官方 `OpenAI.Codex` 应用（非 Store 签名版本不支持）
- **Node.js**：**22 或更高版本**，且 `node.exe` 已加入 `PATH`（内置 WebSocket 客户端依赖）
- **PowerShell**：Windows PowerShell 5.1 或更高版本

## 启动与切换

1. 首次使用前保存输入并完全退出 Codex，保持主题目录和 `.runtime` 文件夹完整。
2. 双击下表中的启动文件。切换主题时，双击另一个入口，如提示重启，先保存工作。
3. 双击 `更换背景图片.cmd` 可以为紫雨霓虹单独保存 PNG、JPEG 或 WebP 背景。其余主题固定使用各自的原图。
4. 双击 `恢复官方外观.cmd` 可恢复 Codex 官方外观。

## 内置主题

| 主题 | 启动文件 | 壁纸与配色 |
| --- | --- | --- |
| 紫雨霓虹 | `启动主题.cmd` | 雨夜霓虹，洋红与冰蓝 |
| 暖夜猫语 | `启动暖猫主题.cmd` | 室内人像与猫，暖灰与玫瑰色 |
| 石墨黑 | `启动低光侧颜主题.cmd` | 低光侧颜，石墨黑面板与低饱和银灰色 |
| 银星夜幕 | `启动二次元女生主题.cmd` | 黑发与星形耳坠，墨紫面板与灰玫瑰色 |
| 炭灰车影 | `启动冷调停车场主题.cmd` | 停车场与跑车，炭灰面板与深灰色 |
| 夜幕流影 | `启动夜幕流影动态主题.cmd` | 黑白动态人像，炭黑面板与银紫色 |

三款静态人像主题均使用原始 JPEG，按窗口比例等比铺满，边缘会随窗口裁切。对话页比首页多一层暗色遮罩，便于阅读。

夜幕流影使用本地 1080p、30 fps 无声视频循环播放。窗口隐藏时暂停，恢复时继续播放。系统偏好减少动态效果或视频无法解码时显示静态封面。切换回其他主题即可关闭动态背景。

## 运行方式

启动时检查主题文件、压缩包和已安装运行时的 SHA-256。检测到新版本时，如果本机已有运行时、配置备份和有效的安装标记，启动器会直接更新运行时，无需先关闭 Codex，也不会改写 `config.toml`。

如果当前 Codex 会话尚未启用主题所需的调试端口，应用主题时仍会询问是否重启。运行时只保留本机 Node 注入器，不创建桌面或开始菜单快捷方式。

## 安全边界

底层仅使用 `127.0.0.1` 本机回环 CDP 注入，不修改 `WindowsApps`、`app.asar` 或官方签名。主题运行期间不要启动来路不明的本机程序。

## 开源协议与致谢

- 本项目代码基于 [MIT License](./LICENSE) 开源，底层注入运行时源自 [Fei-Away/Codex-Dream-Skin](https://github.com/Fei-Away/Codex-Dream-Skin)（MIT）。
- 内置壁纸图片与动态视频素材仅作个人桌面预览使用，版权归原作者所有；如有侵权请联系删除。
