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
3. 菜单 → Plugins → Development → 浣客·表格转稿。

## 开发

```bash
npm install
npm test        # 单元测试（含与网站对照）
npm run build   # 生成 dist/code.js、dist/ui.html
```

版本号只改 `package.json` 的 `version` 和 `src/core.js` 的 `VERSION`（构建会核对）。`dist/` 要随源码一起提交，rako.im 直接同步构建好的文件。

解析 Excel 用 [SheetJS](https://sheetjs.com/)（Apache-2.0），构建时打包进界面。

## 许可

MIT
