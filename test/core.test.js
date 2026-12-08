import test from "node:test";
import assert from "node:assert/strict";
import { transform, locate, parseRules, matchRules, parseVariant, fileName, normalizePreset, uniqueHeader } from "../src/core.js";

const grid = [
  ["", "", ""],
  ["SKU", "名称", "价格", "颜色"],
  ["A1", "羊毛短靴", "599", "黑"],
  ["", "", "", ""],
  ["A2", "托特包", "359", "白"],
  ["合计", "", "958", ""],
];

test("第一行非空作表头、跳过空行", () => {
  const out = transform(grid, { range: { headerMode: "first" } });
  assert.deepEqual(out.columns, ["SKU", "名称", "价格", "颜色"]);
  assert.equal(out.rows.length, 3);
});

test("关键词定位、结束行、结束列、排除列", () => {
  const out = transform(grid, { range: { headerMode: "keyword", headerKeyword: "名称", endColKeyword: "价格", endRowKeyword: "合计" } });
  assert.deepEqual(out.columns, ["名称", "价格"]);
  assert.deepEqual(out.rows.map((r) => r["名称"]), ["羊毛短靴", "托特包"]);
  const ex = transform(grid, { range: { headerMode: "row", headerRow: 2, excludeColumns: "颜色,SKU", endRowKeyword: "合计" } });
  assert.deepEqual(ex.columns, ["名称", "价格"]);
});

test("找不到关键词时给出中文提示", () => {
  assert.throws(() => locate(grid, { headerMode: "keyword", headerKeyword: "模块" }), /模块/);
});

test("重命名、派生列与插入位置、只保留列", () => {
  const out = transform(grid, {
    range: { headerMode: "row", headerRow: 2, endRowKeyword: "合计" },
    rename: "价格|售价 => 到手价",
    derived: [
      { name: "标题", type: "template", template: "{名称}（{颜色}）", after: "名称" },
      { name: "类型", type: "map", source: "名称", rules: "靴|鞋 => 鞋类\n包 => 箱包", fallback: "其他", flagMiss: true },
      { name: "编号", type: "regex", source: "SKU", pattern: "A(\\d+)" },
      { name: "短名", type: "truncate", source: "名称", max: 2 },
    ],
  });
  assert.deepEqual(out.columns, ["SKU", "名称", "标题", "到手价", "颜色", "类型", "编号", "短名"]);
  assert.equal(out.rows[0]["标题"], "羊毛短靴（黑）");
  assert.deepEqual(out.rows.map((r) => r["类型"]), ["鞋类", "箱包"]);
  assert.equal(out.rows[1]["编号"], "2");
  assert.equal(out.rows[0]["短名"], "羊毛");
  const k = transform(grid, { range: { headerMode: "row", headerRow: 2 }, keep: "价格, 名称, 不存在" });
  assert.deepEqual(k.columns, ["价格", "名称"]);
});

test("未命中规则标出来", () => {
  const out = transform([["名称"], ["水杯"]], { derived: [{ name: "类型", type: "map", source: "名称", rules: "鞋 => 鞋类", fallback: "", flagMiss: true }] });
  assert.ok(out.flags["0:类型"]);
});

test("来源列不存在时报错", () => {
  assert.throws(() => transform([["名称"], ["x"]], { derived: [{ name: "y", type: "map", source: "品类", rules: "" }] }), /品类/);
});

test("规则文本：& 组合、* 兜底、注释", () => {
  const rules = parseRules("# 注释\n鞋 & 男 => 男鞋\n鞋 => 鞋\n* => 其他");
  assert.equal(matchRules(rules, "男子跑鞋").then, "男鞋");
  assert.equal(matchRules(rules, "女子跑鞋").then, "鞋");
  assert.equal(matchRules(rules, "帽子").then, "其他");
});

test("变体文本解析", () => {
  assert.deepEqual(parseVariant("类型=上装模特, 模式=跑图"), { 类型: "上装模特", 模式: "跑图" });
  assert.equal(parseVariant("单图款"), null);
});

test("文件名按北京时间", () => {
  // UTC 12 月 31 日 20:00 = 北京时间 1 月 1 日
  assert.equal(fileName("{M}月{D}日线框提取", "", new Date(Date.UTC(2026, 11, 31, 20))), "1月1日线框提取");
});

test("表头去重、预设补全", () => {
  assert.deepEqual(uniqueHeader(["a", "", "a"]), ["a", "列2", "a_2"]);
  const p = normalizePreset({ name: " 我的 ", output: { mode: "fill" } });
  assert.equal(p.name, "我的");
  assert.equal(p.output.mode, "fill");
  assert.equal(p.output.prefix, "#");
});
