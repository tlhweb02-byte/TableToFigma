// 主线程冒烟测试：用简化的假 figma 对象跑「生成表格」「填充模板」，只检查流程能走通、结果结构正确
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";

let id = 0;
function node(type, extra = {}) {
  const n = { id: `${++id}`, type, name: type, children: [], visible: true, x: 0, y: 0, width: 100, height: 20, fills: [], parent: null,
    absoluteTransform: [[1, 0, 0], [0, 1, 0]], ...extra };
  n.appendChild = (c) => { if (c.parent) c.parent.children.splice(c.parent.children.indexOf(c), 1); c.parent = n; n.children.push(c); };
  n.resize = (w, h) => { n.width = w; n.height = h; };
  n.clone = () => { const c = node(type, { ...n, id: undefined, children: [], parent: null }); n.children.forEach((ch) => c.appendChild(ch.clone())); return c; };
  return n;
}
function text() {
  const t = node("TEXT", { characters: "", fontName: { family: "Inter", style: "Regular" } });
  t.getRangeAllFontNames = () => [t.fontName];
  return t;
}

async function load() {
  const out = await build({ entryPoints: ["src/code.js"], bundle: true, write: false, format: "iife" });
  const sent = [];
  const page = node("PAGE");
  page.selection = [];
  let handler;
  const figma = {
    showUI() {}, mixed: Symbol("mixed"), currentPage: page,
    ui: { postMessage: (m) => sent.push(m), set onmessage(f) { handler = f; }, resize() {} },
    on() {}, notify() {}, loadFontAsync: async () => {}, createFrame: () => node("FRAME"), createText: text,
    createRectangle: () => node("RECTANGLE"), createImage: () => ({ hash: "h" }),
    viewport: { center: { x: 0, y: 0 }, scrollAndZoomIntoView() {} },
    clientStorage: { getAsync: async () => null, setAsync: async () => {} },
  };
  new Function("figma", "__html__", out.outputFiles[0].text)(figma, "");
  return { figma, page, sent, call: (m) => handler(m) };
}

const data = {
  columns: ["名称", "到手价", "商品图"],
  rows: [{ 名称: "羊毛短靴", 到手价: "599", 商品图: "https://x/a.png" }, { 名称: "托特包", 到手价: "359", 商品图: "" }],
  flags: { "1:名称": "品类未识别" },
  images: { "https://x/a.png": new Uint8Array([1]) },
};

test("生成表格", async () => {
  const { page, sent, call } = await load();
  await call({ type: "generate", mode: "table", ...data, opts: { imageColumns: "商品图", zebra: true }, title: "表格" });
  assert.deepEqual(sent.find((m) => m.type === "error"), undefined);
  const t = page.children[0];
  assert.equal(t.children.length, 3); // 表头 + 2 行
  assert.equal(t.children[1].children[2].children[0].type, "RECTANGLE"); // 图片列
  assert.equal(t.children[2].children[0].children[0].characters, "托特包");
  assert.ok(sent.find((m) => m.type === "done"));
});

test("填充模板：复制模板、按 # 图层名填字和换图", async () => {
  const { figma, page, sent, call } = await load();
  const tpl = node("FRAME", { name: "卡片", width: 200, height: 300 });
  const t1 = text(); t1.name = "#名称"; tpl.appendChild(t1);
  const img = node("RECTANGLE", { name: "#商品图" }); tpl.appendChild(img);
  page.appendChild(tpl);
  figma.currentPage.selection = [tpl];
  await call({ type: "generate", mode: "fill", ...data, opts: { prefix: "#", gridColumns: 2, gap: 10, fillTarget: "clone", nameColumn: "名称" } });
  assert.deepEqual(sent.find((m) => m.type === "error"), undefined);
  const box = page.children[1];
  assert.equal(box.children.length, 2);
  assert.equal(box.children[0].children[0].characters, "羊毛短靴");
  assert.equal(box.children[0].children[1].fills[0].type, "IMAGE");
  assert.equal(box.children[1].name, "托特包");
});
