// 构建：src/code.js → dist/code.js；src/ui.js（含 SheetJS）内联进 src/ui.html → dist/ui.html
// 版本号只写在 package.json 的 version，构建时填进界面（rako.im 按 dist/ui.html 里第一个 vX.Y.Z 认版本）
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const version = pkg.version;
mkdirSync("dist", { recursive: true });

const common = { bundle: true, write: false, minify: true, target: "es2017", charset: "utf8", legalComments: "none" };
const code = await build({ ...common, entryPoints: ["src/code.js"], format: "iife" });
writeFileSync("dist/code.js", code.outputFiles[0].text);

const ui = await build({ ...common, entryPoints: ["src/ui.js"], format: "iife" });
// 内联进 <script> 时不能出现 </script>
const script = ui.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const html = readFileSync("src/ui.html", "utf8").replaceAll("__VERSION__", version).replace("/*__UI_SCRIPT__*/", () => script);
const first = html.match(/v(\d+\.\d+\.\d+)/);
if (!first || first[1] !== version) throw new Error(`dist/ui.html 里第一个版本号不是 v${version}`);
if (!readFileSync("src/core.js", "utf8").includes(`VERSION = "${version}"`)) throw new Error(`src/core.js 的 VERSION 与 package.json（${version}）不一致`);
writeFileSync("dist/ui.html", html);
console.log(`v${version}：dist/code.js ${(code.outputFiles[0].contents.length / 1024).toFixed(0)} KB，dist/ui.html ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
