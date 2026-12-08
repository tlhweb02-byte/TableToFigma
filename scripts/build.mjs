// 构建（照着浣客·妙笔排图 / 图层搬家的 scripts/build.mjs 写，按表格转稿自己的目录调整）：
//   dist/app.js   ← src/code.js（Figma 主线程代码）；也是热更新下发的主线程代码
//   dist/code.js  ← src/loader.ts（启动器）+ dist/app.js（作为内置版本包在 __rakoBuiltinApp 里）；manifest 的 main 指向它
//   dist/ui.html  ← src/ui.html，写入版本号，并把 src/ui.js（含 SheetJS、登录、热更新）打包后内联
// Figma 以单个 HTML 字符串加载插件界面，不能引用相对路径脚本，所以界面脚本必须内联进 ui.html。
// 版本号的唯一来源是 package.json 的 version：写进界面（rako.im 按 dist/ui.html 里第一个 vX.Y.Z 认版本，
// 热更新也按它核对）和启动器（内置版本号）；src/core.js 的 VERSION 要与它一致（构建时核对）。
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const version = JSON.parse(readFileSync("package.json", "utf8")).version;
if (!/^\d+\.\d+\.\d+$/.test(version || "")) throw new Error("package.json 的 version 必须是 X.Y.Z");
if (!readFileSync("src/core.js", "utf8").includes(`VERSION = "${version}"`)) {
  throw new Error(`src/core.js 的 VERSION 与 package.json（${version}）不一致`);
}
mkdirSync("dist", { recursive: true });

const common = { bundle: true, write: false, charset: "utf8", legalComments: "none", logLevel: "warning" };

// 主线程代码（内置版本 = 热更新下发的同一份）
const app = (await build({ ...common, entryPoints: ["src/code.js"], format: "iife", target: "es2017", minify: true })).outputFiles[0].text;

// 启动器：装到用户电脑后就不会再变，不压缩，出错时好查
const manifestSha = createHash("sha256").update(readFileSync("manifest.json")).digest("hex");
const loader = (await build({
  ...common,
  entryPoints: ["src/loader.ts"],
  format: "iife",
  target: "es2017",
  define: { __BUILTIN_VERSION__: JSON.stringify(version), __MANIFEST_SHA__: JSON.stringify(manifestSha) },
})).outputFiles[0].text;
const code = `(function () {\nfunction __rakoBuiltinApp(__html__) {\n${app}\n}\n${loader}\n})();\n`;

// 界面
const ui = (await build({ ...common, entryPoints: ["src/ui.js"], format: "iife", target: "es2017", minify: true, platform: "browser" })).outputFiles[0].text;
// 内联进 <script> 时不能出现 </script>；用函数做替换，避免打包结果里的 "$" 被当成替换模式
const script = ui.replace(/<\/script/gi, "<\\/script");
const html = readFileSync("src/ui.html", "utf8").replaceAll("__VERSION__", version).replace("/*__UI_SCRIPT__*/", () => script);
const first = html.match(/v(\d+\.\d+\.\d+)/);
if (!first || first[1] !== version) throw new Error(`dist/ui.html 里第一个版本号是 ${first && first[0]}，应为 v${version}`);

writeFileSync("dist/app.js", app);
writeFileSync("dist/code.js", code);
writeFileSync("dist/ui.html", html);
const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(0);
console.log(`v${version}：dist/app.js ${kb(app)} KB，dist/code.js ${kb(code)} KB（启动器 + 内置），dist/ui.html ${kb(html)} KB`);
