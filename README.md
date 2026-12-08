# 浣客·表格转稿

一款 Figma 插件：把 Excel / CSV / Google 表格按**自己定的规则**整理好，一键生成 Figma 表格，或批量填进设计模板（商品卡、名片、价签……）。

由 [rako.im「表格转化」](https://rako.im/excel) 改造而来，原网页的运营线框提取规则作为内置预设保留，结果与网站逐格一致（见 `test/rako.test.js`）。

介绍和下载：<https://rako.im/figma-table>

## 功能

| 步骤 | 说明 |
| --- | --- |
| ① 数据 | 选择或拖入 .xlsx / .xls / .csv，粘贴表格区域，或填 Google 表格链接（需设为「知道链接的任何人可查看」）。文件只在本机读取。 |
| ② 规则 | **表头和范围**：第一个非空行 / 含关键词的行 / 指定行号；到哪一列为止、遇到哪一行停止、排除哪些列、跳过空行。<br>**列重命名**：`原列名1\|原列名2 => 新列名`。<br>**新增列**：关键词映射（`关键词A\|B & C => 值`，第一条命中的生效，`*` 兜底）、模板拼接（`{名称} · {颜色}`）、正则提取、截取前 N 个字、固定值，以及服装鞋类专用的电商短标题、组件示例。没命中的可以标红。<br>**只保留这些列**（并按顺序排列）。 |
| ③ 输出 | **生成表格**：自动布局表格，字体、字号、列宽、颜色、隔行底色可调，图片列显示成图片，标红单元格保留。<br>**填充模板**：模板里的图层命名为 `#列名`：文字图层换字、形状换图（图片地址）、`#RRGGBB` 换填充色；可按某列切换组件变体（`属性=值, 属性=值`），实例上同名的文字 / 布尔属性也会设置；可复制模板按网格排列，或依次填充已选中的图层。<br>**导出 Excel**：整理后的表格存成 .xlsx。 |

规则存成**预设**：可另存、重命名、导出成 JSON 分享给同事、再导入。

## 安装

1. 到 [Releases](../../releases) 或 <https://rako.im/figma-table> 下载压缩包，解压到固定位置。
2. Figma 桌面版：菜单 → Plugins → Development → Import plugin from manifest…，选中 `manifest.json`。
3. 菜单 → Plugins → Development → 浣客·表格转稿，用 rako.im 账号登录（与网站同一个账号，没有的凭邀请码注册）。

## 目录

```text
manifest.json        # Figma 插件清单（main → dist/code.js，ui → dist/ui.html）
package.json         # 版本号（与 src/core.js 的 VERSION 一致，构建会核对）
scripts/build.mjs    # 构建：dist/app.js、dist/code.js（启动器 + 内置 app.js）、dist/ui.html
src/
├── code.js          # Figma 主线程：生成表格、填充模板、保存预设
├── core.js、rako.js # 整理规则（界面、测试共用）
├── ui.html、ui.js   # 插件界面（ui.js 打包后内联进 ui.html，含 SheetJS）
├── loader.ts        # 启动器（热更新）：运行内置版本或已下载的新版本
├── account/         # rako.im 账号登录（protocol.ts 消息、main.ts 令牌存储、ui.ts 登录界面）
└── update/          # 热更新（protocol.ts 与启动器的消息、ui.ts 检查下载与提示条）
assets/              # Logo 原文件
dist/                # 构建产物，要一起提交（网站从这里同步）
```

`src/loader.ts`、`src/update/`、`src/account/` 照搬自浣客·妙笔排图（GitHub `tlhweb02-byte/ProductImageGenerator-order-fixed`）
和浣客·图层搬家（`tlhweb02-byte/FigmaPSD`），`upd:` / `acct:` 消息协议、`LOADER_VERSION` 三款插件保持一致；
界面的设计令牌、页头、登录页、提示条样式也与妙笔排图一致。

## 开发与发布

```bash
npm install
npm test            # 先构建，再跑单元测试（含与网站对照、启动器 / 账号存储）
npm run build       # 生成 dist/app.js、dist/code.js、dist/ui.html
npm run typecheck   # 检查 src/ 里的 TypeScript（启动器、登录、热更新）
```

1. 改 `src/` 里的代码。
2. 版本号改 `package.json` 的 `version` 和 `src/core.js` 的 `VERSION`，在 `CHANGELOG.md` 记一笔。
3. `npm run build`，检查 `dist/` 的改动后一起提交、推送。
4. 在 rako.im 服务器上同步：`tools/sync_figma_plugins.py table-to-figma`。同步完，已安装 v1.1.0 及以上的插件下次打开就会自动更新。

解析 Excel 用 [SheetJS](https://sheetjs.com/)（Apache-2.0），构建时打包进界面。

## Rako 账号登录（v1.1.0）

- 插件打开后先登录 [rako.im](https://rako.im) 的账号，登录后才显示原来的功能；也能凭邀请码注册。
- 接口：`https://rako.im/api/plugin/`（login / register / me / logout），由 PIM 仓库的 `plugin_api.py` 提供，与网站同一套账号。
- 插件界面在 Figma 的 iframe 里（Origin 为 null），不能用 Cookie，所以登录后拿 Bearer 令牌，
  由主线程存进 `figma.clientStorage`（只在本机），30 天有效；在网站上改密码后失效。
- 打开插件时用 `/me` 核对：令牌失效回到登录页；连不上 rako.im 时先用本机记住的登录。
- 右上角显示用户名，旁边是退出按钮（服务端同时作废令牌）；未登录时插件自己的快捷键（Ctrl / ⌘ + Enter）不起作用。
- 登录只核对账号，表格仍在插件里本地整理，不经过 rako.im。

## 热更新（v1.1.0）

- `dist/code.js` = 启动器（`src/loader.ts`）+ 内置版本（`dist/app.js`，包在 `__rakoBuiltinApp` 里）。
  启动器每次打开插件时，在内置版本和 `figma.clientStorage` 里已下载的新版本中挑版本号更高的运行
  （`new Function('__html__', 代码)`），界面 HTML 换成新版本的。
- 界面（`src/update/ui.ts`）查询 `https://rako.im/api/plugin/update/table-to-figma`，下载 `app.js` 和 `ui.html`，
  按大小、SHA-256 和界面里的版本号校验后交给启动器保存。不需要登录，离线时不提示。
- 网站端要在 PIM 仓库登记这个插件才会下发：`plugin_api.py` 的 `UPDATE_FILES` 加 `"table-to-figma": ("app.js", "ui.html")`，
  `modules/mod_figma.py` 的 `PLUGINS["table-to-figma"]` 加 `"update_files": [("app.js", "dist/app.js")]`。
- 不能热更新的情况：`manifest.json` 有改动（启动器按 SHA-256 比对），或者网站 `SOURCE.json` 写了更高的 `min_loader`，
  插件只提示重新下载安装，链接到 https://rako.im/figma-table 。
- 出错保护：新版本一运行就报错，或者启动后界面一直没发回 `upd:hello`（下次打开时发现），启动器自动删掉它、
  退回内置版本，并提示「新版本 vX 启动失败」；同一个版本不再重复下载。
- 启动器装到用户电脑后就不会再变：改 `src/loader.ts` 或 `src/update/protocol.ts` 要保持 `upd:` 消息兼容；
  有不兼容的改动时把 `LOADER_VERSION` 加 1，并在网站的 `SOURCE.json` 里写 `min_loader`。
- `manifest.json` 的 `networkAccess` 是 `*`（Google 表格、表格里的图片地址无法预先列出），rako.im 也在其中。
- v1.0.0 没有启动器，要手动下载安装一次 v1.1.0，之后才能自动更新。

## 许可

MIT
