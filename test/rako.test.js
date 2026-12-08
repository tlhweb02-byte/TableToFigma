// 与 rako.im 表格转化（modules/mod_07_excel.py）对照：样例由网站原版 Python 函数生成（test/fixtures/）
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { shortTitle } from "../src/rako.js";
import { transform, builtinPresets, RAKO_PRESET_ID, parseRules, derive } from "../src/core.js";

const fixture = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8"));

test("中文短标题与网站逐条一致", () => {
  for (const c of fixture("rako_cases.json")) {
    assert.equal(shortTitle(c.name, c.feat), c.title, `名称=${c.name} 卖点=${c.feat}`);
  }
});

test("组件示例与网站逐条一致", () => {
  const cache = {};
  for (const c of fixture("rako_cases.json")) {
    const { value } = derive({ type: "rakoComponent", source: "中文名称" }, { 中文名称: c.title }, cache);
    assert.equal(value, c.component, `中文名称=${c.title}`);
  }
});

test("内置规则复制成可编辑的关键词映射后结果不变", async () => {
  const { rakoComponentRules } = await import("../src/rako.js");
  const cache = {};
  for (const c of fixture("rako_cases.json")) {
    const spec = { type: "map", source: "中文名称", rules: rakoComponentRules(), fallback: "类型=静物, 模式=跑图", caseSensitive: true };
    assert.equal(derive(spec, { 中文名称: c.title }, cache).value, c.component, c.title);
  }
});

test("整张运营表：范围、重命名、新增列、列顺序与网站一致", () => {
  const fx = fixture("rako_sheet.json");
  const wb = XLSX.read(Buffer.from(fx.xlsx, "base64"), { type: "buffer" });
  const grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" });
  const preset = builtinPresets().find((p) => p.id === RAKO_PRESET_ID);
  const out = transform(grid, preset);
  assert.deepEqual(out.columns, fx.columns);
  // 网站保留整行为空的行，插件默认跳过（生成到 Figma 时空行没有意义）
  const want = fx.rows.filter((r) => r["名称"] !== null);
  const norm = (v) => (v === null || v === undefined ? "" : String(v));
  assert.equal(out.rows.length, want.length);
  out.rows.forEach((row, i) => {
    for (const c of fx.columns) assert.equal(norm(row[c]), norm(want[i][c]), `第 ${i + 1} 行 ${c}`);
  });
  // 网站把落到「服装」的中文名称标红，插件同样标出
  const idx = out.rows.findIndex((r) => r["中文名称"].endsWith("服装"));
  assert.ok(idx >= 0 && out.flags[`${idx}:中文名称`]);
});
