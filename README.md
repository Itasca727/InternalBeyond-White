# InternalBeyond · White

个人非商业测试版，在 Internal Beyond 的对话列表中打开独立的 WHITE Inter 窗口。保留 IB 经典联系人和群聊，两个界面分别管理自己的设置、会话和备份。

## 试用

1. 打开 [GitHub Pages 网页](https://itasca727.github.io/InternalBeyond-White/)，按引导进入 IB。
2. 在 Chat 的「对话」列表选择带有 White Inter 标记的 DeepSeek。
3. 点击「对话列表」返回 IB，或点击「IB 桌面」。再次进入可以接着写当前草稿。

可先试用界面和切换功能。发送消息需要在 White 设置中填写自己的模型服务密钥，费用按服务商的用量规则计算。IB 中的密钥不会自动填入 White。

## 数据与隐私

- 这里是公开的代码仓库。请勿提交密钥、聊天备份、私人文件或个人设置。
- 页面使用本机浏览器存储。首次使用从空白会话开始，旧应用的历史需要先导出备份，再按应用分别导入副本。不要把测试站指向重要的同步目录。
- 两个窗口分别使用独立的存储名称。同一域名下的路径不能提供浏览器级安全隔离，请只在可信环境中使用。
- 返回列表时会保留 White 窗口。刷新、关闭标签页或系统回收页面都可能中断请求。

## 致谢

非官方个人融合版本。Internal Beyond © 2025–2026 Sui，程序遵循 PolyForm Noncommercial 1.0.0，相关视觉素材按 CC BY-NC-SA 4.0 使用。WHITE © 2026 DeepSeek，遵循 MIT 许可。项目保留上游作者署名和原许可。

## 源码、测试与构建

- `bridge/` 由对话入口、导航、样式和 IB 本机存储适配组成。White 以本项目内的独立页面运行，首次点击时加载。返回按钮隐藏窗口，重新进入继续使用同一页面。
- `build.py` 根据固定版本拼装出静态网站。保留 IB 原有的联系人、群聊以及独立的 White 消息管线。没有额外向 White 发送 IB 的角色、日历、历史或工具。
- `versions.json` 记录 IB 文件校验值以及与当前源码对应的 White Inter 编译包信息。`NOTICE.md` 列出了原始代码、许可和所做调整。
- `.github/workflows/pages.yml` 从指定 Git 提交构建 WHITE、Min 和 Inter，检查上下文、生成页面、运行融合测试。只有构建与测试都通过才会部署到 GitHub Pages。除发布任务外，工作流只有读取代码的权限。

复现步骤与工作流一致。将本仓库签出到 `fusion/`，对应的 IB 源文件放在 `upstream/ib/`，按固定版本构建的 Inter 静态文件放在 `upstream/white/`。从共同的父目录运行，使用 Python 3.10+ 和 Node 22.14+，输出目录 `fusion/dist/` 须为空。

```sh
python3 fusion/build.py upstream --from-source
node fusion/checks/site-smoke.cjs
node fusion/checks/white-smoke.cjs
python3 fusion/checks/release.py
```

也可把版本文件指定的历史构建包放在 `upstream/white.zip`，不加 `--from-source` 构建并校验原包。历史构建包可能过期，日常发布从固定的源代码重新构建。White 测试用内存里的模拟回复对比原版和融合版请求，不发送真实消息。
