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

### 从源码复现

将本仓库检出为 `fusion/`，在它的父目录执行所有命令。确保 `fusion/dist/` 为空或不存在，且 `upstream/white/` 尚不存在。在新的工作目录用 Bash 执行，需 Git、Python 3.10+、Node.js 22.14+ 和 pnpm 10。覆盖脚本会修改 `base/`，重复构建请从干净的固定提交重新开始。以下命令与 [GitHub Actions](.github/workflows/pages.yml) 的源码构建顺序一致。

```bash
set -euo pipefail
python3 -m venv .venv
source .venv/bin/activate
python -m pip install cairosvg
checkout_pin() {
  git clone --no-checkout "https://github.com/$1.git" "$2"
  git -C "$2" checkout --detach "$3"
}
checkout_pin christinemal721-spec/DS-WHITE base 953d2ff0b7e1d3e0c0bee0a6ab1a1937da081ac0
checkout_pin Itasca727/DS-White-Min min-source 2300d2bdc8709511bac98b0e8853db78780b2617
checkout_pin christinemal721-spec/DS-WHITE feature 158a9b0593844641337d8dc9f0628cb0e6a3fe1a
ib=$(node -p "require('./fusion/versions.json').ib_revision")
white=$(node -p "require('./fusion/versions.json').white_revision")
checkout_pin Itasca727/InternalBeyond-Me upstream/ib "$ib"
checkout_pin Itasca727/DS-White-Inter inter "$white"

python inter/patch/apply_min.py min-source/.github/workflows/deploy.yml base
python inter/patch/apply.py base
python inter/patch/upstream.py base feature
git -C base apply ../fusion/dependencies.patch
test ! -e base/tests/browser-archive.test.mjs
cp fusion/checks/browser-archive.test.mjs base/tests/browser-archive.test.mjs

revision=$(node -p "require('./fusion/versions.json').ib_tests_revision")
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
git clone --no-checkout https://github.com/Itasca727/InternalBeyond-Me.git ib-tests
git -C ib-tests sparse-checkout set --no-cone /tests/gemini4-cache.cjs
git -C ib-tests checkout --detach "$revision"

python -m pip install playwright==1.66.1
python -m playwright install --with-deps chromium
python inter/tests/favorites.py --source base/src/services/favorites.ts
node --experimental-strip-types --test inter/tests/inter-core.test.mjs
(
  cd base
  pnpm install --frozen-lockfile
  node --experimental-strip-types --test tests/*.test.mjs
  pnpm type
  pnpm build
)
cp -R base/dist upstream/white
python fusion/build.py upstream --from-source
node ib-tests/tests/gemini4-cache.cjs upstream/ib/index.html
node ib-tests/tests/gemini4-cache.cjs fusion/dist/index.html
node fusion/checks/site-smoke.cjs
node fusion/checks/white-smoke.cjs
python fusion/checks/release.py
python fusion/checks/browser-offline.py
```

`dependencies.patch` 同时更新生成项目的依赖声明与锁文件，只应用一次。收藏测试使用 Python Playwright，打开真实 Chromium 标签页和框架，检查 Web Locks 写入排队、跨页同步、并发导入和失败回滚。已有兼容 Chromium 时可跳过浏览器安装，在运行测试前设置 `export CHROMIUM=/实际路径/chromium`。

[versions.json](versions.json) 分开固定 IB 运行页面（`ib_revision`，当前 `50bbc68f23acbec083b757e4c11b09e789e68f2b`）、Inter 源码（`white_revision`，当前 `32f4523f950731c2494d3406e522253e9e800891`）和 Gemini 测试（`ib_tests_revision`，当前 `a744b94faa742b671fa720d9b3ea1ad90fce9665`）。用同一份测试分别检查原始 IB 和生成的融合页。不要用测试提交替换运行页面，也不要将测试目录复制到发布产物。

也可把版本文件指定的历史构建包放在 `upstream/white.zip`，不加 `--from-source` 构建并校验原包。历史构建包可能过期，日常发布从固定的源代码重新构建。White 测试用内存里的模拟回复对比原版和融合版请求，不发送真实消息。

`checks/browser-offline.py` 复用收藏测试安装的 Chromium 和 Python Playwright。它在 localhost 子路径提供已生成的 `fusion/dist/`，用独立浏览器上下文测试首次加载与升级。旧版场景只在 HTTP 响应中替换缓存版本，随后逐个换回原始 Worker，检查接管范围、旧缓存清理、断网重载和其他缓存保留。不会改写 dist，也不替代 `site-smoke.cjs` 的 VM 测试。

ZIP 回归用例取自 [DS-WHITE dd54d65](https://github.com/Itasca727/DS-WHITE/commit/dd54d65b37bae7f6661f6682d81a83319f5a34d0) 的测试思路。固定的功能提交没有这份测试，构建在覆盖脚本完成后将用例复制到 `base/tests/`，随已有测试一起运行。它使用生成源码中的 ZIP 读写器和图片识别模块，核对中文会话、附件路径和 PNG 原始字节。可在 `base/` 下单独执行 `node --experimental-strip-types --test tests/browser-archive.test.mjs`。
