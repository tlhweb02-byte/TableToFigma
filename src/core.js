// 浣客·表格转稿 —— 表格整理核心逻辑（界面和测试共用，不依赖 Figma 和浏览器）
//
// 输入：二维数组（每个单元格是字符串），来自 Excel / CSV / 粘贴 / Google 表格
// 处理：按预设找到表头和数据范围 → 去掉不要的列 → 列重命名 → 生成新列（派生列）→ 标出需要人工确认的单元格
// 输出：{ columns: [列名...], rows: [{列名: 值}...], flags: {"行号:列名": "原因"} }

import { shortTitle, rakoComponentRules } from "./rako.js";

export const VERSION = "1.0.0";

// ---------- 小工具 ----------

/** 单元格转成干净的字符串：去掉换行和首尾空白（与网站表格转化对表头的处理相同） */
export function clean(v) {
  if (v === null || v === undefined) return "";
  return String(v).replace(/[\r\n]/g, "").trim();
}

/** 把「a|b|c」或「a，b，c」拆成去空的关键词数组 */
export function splitWords(text) {
  return String(text || "")
    .split(/[|｜,，、]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 按 Unicode 字符计长度（与 Python len 一致） */
export const ulen = (s) => Array.from(s).length;
export const uslice = (s, a, b) => Array.from(s).slice(a, b).join("");

// ---------- 规则文本的解析 ----------

/**
 * 关键词映射规则，一行一条：
 *   关键词A|关键词B => 输出值
 *   关键词A|关键词B & 关键词C => 输出值     （& 两边都要命中）
 *   * => 输出值                              （任何值都命中，一般放最后当兜底）
 * 以 # 开头的行是注释。从上往下，第一条命中的生效。
 */
export function parseRules(text) {
  const rules = [];
  for (const raw of String(text || "").split(/\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const m = line.match(/^(.*?)\s*(?:=>|→|->)\s*(.*)$/);
    if (!m) continue;
    const when = m[1].trim();
    const then = m[2].trim();
    const groups = when === "*" ? [] : when.split(/\s*[&＆]\s*/).map(splitWords).filter((g) => g.length);
    rules.push({ groups, then, any: when === "*" });
  }
  return rules;
}

/** 列重命名，一行一条：原列名1|原列名2 => 新列名 */
export function parseRename(text) {
  const map = [];
  for (const raw of String(text || "").split(/\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(.*?)\s*(?:=>|→|->)\s*(.*)$/);
    if (!m || !m[2].trim()) continue;
    map.push({ from: splitWords(m[1]), to: m[2].trim() });
  }
  return map;
}

export function matchRules(rules, value, caseInsensitive = true) {
  const hay = caseInsensitive ? value.toLowerCase() : value;
  for (const r of rules) {
    if (r.any) return r;
    if (r.groups.every((g) => g.some((w) => hay.includes(caseInsensitive ? w.toLowerCase() : w)))) return r;
  }
  return null;
}

// ---------- 识别范围 ----------

function rowHas(row, keyword) {
  return row.some((c) => clean(c).includes(keyword));
}

/**
 * 按预设的 range 设置从二维数组里取出表头和数据。
 * 返回 { header: [...], body: [[...]], headerRow, startCol, endCol }（行列号从 0 开始）
 */
export function locate(grid, range = {}) {
  const rows = grid.map((r) => (Array.isArray(r) ? r : []));
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  let headerRow = -1;
  let startCol = 0;

  const mode = range.headerMode || "first";
  if (mode === "keyword") {
    const kw = clean(range.headerKeyword);
    if (!kw) throw new Error("请填写「表头关键词」");
    outer: for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r].length; c++) {
        if (clean(rows[r][c]).includes(kw)) {
          headerRow = r;
          startCol = range.startAtKeyword === false ? 0 : c;
          break outer;
        }
      }
    }
    if (headerRow < 0) throw new Error(`未在表格中找到包含「${kw}」的单元格，请检查「表头关键词」`);
  } else if (mode === "row") {
    headerRow = Math.max(0, (parseInt(range.headerRow, 10) || 1) - 1);
    if (headerRow >= rows.length) throw new Error(`表格只有 ${rows.length} 行，没有第 ${headerRow + 1} 行`);
  } else {
    headerRow = rows.findIndex((r) => r.some((c) => clean(c) !== ""));
    if (headerRow < 0) throw new Error("表格是空的");
  }

  // 结束列：表头行里第一个包含关键词的列（含），没有就到最后一列
  let endCol = width - 1;
  const endKw = clean(range.endColKeyword);
  if (endKw) {
    for (let c = startCol; c < width; c++) {
      if (clean(rows[headerRow][c]).includes(endKw)) {
        endCol = c;
        break;
      }
    }
  }

  // 结束行：表头之后第一个任一单元格包含关键词的行（不含），没有就到最后一行
  let endRow = rows.length;
  const endRowKw = clean(range.endRowKeyword);
  if (endRowKw) {
    for (let r = headerRow + 1; r < rows.length; r++) {
      if (rowHas(rows[r], endRowKw)) {
        endRow = r;
        break;
      }
    }
  }

  const header = [];
  for (let c = startCol; c <= endCol; c++) header.push(clean(rows[headerRow][c]));
  const body = [];
  for (let r = headerRow + 1; r < endRow; r++) {
    const line = [];
    for (let c = startCol; c <= endCol; c++) {
      const v = rows[r][c];
      line.push(v === null || v === undefined ? "" : String(v).trim());
    }
    body.push(line);
  }
  return { header, body, headerRow, startCol, endCol, endRow };
}

/** 表头去重、补名：空表头叫「列N」，重名的加「_2」「_3」 */
export function uniqueHeader(header) {
  const seen = new Map();
  return header.map((h, i) => {
    let name = h || `列${i + 1}`;
    const n = (seen.get(name) || 0) + 1;
    seen.set(name, n);
    if (n > 1) name = `${name}_${n}`;
    return name;
  });
}

// ---------- 派生列 ----------

/**
 * 派生列类型：
 *  map       关键词映射：按 rules 文本匹配来源列，命中输出对应值，未命中输出 fallback
 *  template  模板拼接：「{名称} · {颜色}」，花括号里写列名
 *  regex     正则提取：从来源列里取第一个括号分组（没有分组取整个匹配）
 *  truncate  截取：最多保留 N 个字
 *  fixed     固定值：每行都一样
 *  shortTitle 电商短标题（服装鞋类）：与 rako.im 表格转化的「中文名称」规则相同
 *  rakoComponent 组件示例（服装鞋类）：与 rako.im 表格转化的「组件示例」规则相同（等同一组内置关键词映射）
 */
export const DERIVE_TYPES = {
  map: "关键词映射",
  template: "模板拼接",
  regex: "正则提取",
  truncate: "截取前 N 个字",
  fixed: "固定值",
  shortTitle: "电商短标题（服装鞋类）",
  rakoComponent: "组件示例（服装鞋类）",
};

function fillTemplate(tpl, row) {
  return String(tpl || "").replace(/\{([^{}]+)\}/g, (_, k) => (row[k.trim()] !== undefined ? row[k.trim()] : ""));
}

/** 计算一个派生列，返回 { value, flag }，flag 是需要人工确认的原因（没有为空） */
export function derive(spec, row, cache) {
  const src = spec.source ? String(row[spec.source] ?? "") : "";
  switch (spec.type) {
    case "map": {
      const key = `rules:${spec.rules}`;
      const rules = cache[key] || (cache[key] = parseRules(spec.rules));
      const hit = src.trim() ? matchRules(rules, src, spec.caseSensitive !== true) : null;
      if (hit) return { value: fillTemplate(hit.then, row), flag: "" };
      return { value: fillTemplate(spec.fallback || "", row), flag: spec.flagMiss ? "未命中任何规则" : "" };
    }
    case "rakoComponent": {
      const key = "rules:rako";
      const rules = cache[key] || (cache[key] = parseRules(rakoComponentRules()));
      const hit = src.trim() && src.trim().toLowerCase() !== "nan" ? matchRules(rules, src, false) : null;
      return { value: hit ? hit.then : "类型=静物, 模式=跑图", flag: "" };
    }
    case "template":
      return { value: fillTemplate(spec.template, row), flag: "" };
    case "regex": {
      let re = cache[`re:${spec.pattern}`];
      if (re === undefined) {
        try {
          re = new RegExp(spec.pattern || "(?:)");
        } catch (e) {
          throw new Error(`「${spec.name}」的正则写法有误：${e.message}`);
        }
        cache[`re:${spec.pattern}`] = re;
      }
      const m = src.match(re);
      if (!m) return { value: spec.fallback || "", flag: spec.flagMiss ? "没有匹配到" : "" };
      return { value: m[1] !== undefined ? m[1] : m[0], flag: "" };
    }
    case "truncate": {
      const n = Math.max(1, parseInt(spec.max, 10) || 10);
      return { value: uslice(src.trim(), 0, n), flag: "" };
    }
    case "fixed":
      return { value: fillTemplate(spec.value || "", row), flag: "" };
    case "shortTitle": {
      const value = shortTitle(row[spec.source || "名称"], row[spec.feature || "卖点"]);
      // 与网站一致：品类没认出来（落到「服装」）时标出，提醒人工确认
      return { value, flag: spec.flagMiss !== false && value.endsWith("服装") ? "品类未识别" : "" };
    }
    default:
      throw new Error(`未知的新增列类型：${spec.type}`);
  }
}

// ---------- 主流程 ----------

/**
 * 按预设整理表格。
 * preset = {
 *   range: { headerMode, headerKeyword, startAtKeyword, headerRow, endColKeyword, endRowKeyword, excludeColumns, skipEmptyRows },
 *   rename: "原名1|原名2 => 新名\n...",
 *   derived: [{ name, type, source, after, ... }],
 *   keep: "列1, 列2"（只保留并按此顺序；空 = 全部）
 * }
 */
export function transform(grid, preset) {
  const range = preset.range || {};
  const loc = locate(grid, range);
  let columns = uniqueHeader(loc.header);
  let body = loc.body;

  // 去掉表头里包含排除关键词的列
  const exclude = splitWords(range.excludeColumns);
  if (exclude.length) {
    const keepIdx = columns.map((c, i) => (exclude.some((w) => c.includes(w)) ? -1 : i)).filter((i) => i >= 0);
    columns = keepIdx.map((i) => columns[i]);
    body = body.map((r) => keepIdx.map((i) => r[i]));
  }

  // 跳过整行为空的行
  if (range.skipEmptyRows !== false) body = body.filter((r) => r.some((v) => clean(v) !== ""));

  // 列重命名（完全相同才改名，与网站一致）
  for (const { from, to } of parseRename(preset.rename)) {
    columns = columns.map((c) => (from.includes(c) ? to : c));
  }
  columns = uniqueHeader(columns);

  let rows = body.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? ""])));
  const flags = {};

  // 派生列：按顺序计算，后面的可以引用前面生成的列
  const cache = {};
  for (const spec of preset.derived || []) {
    if (!spec || !clean(spec.name)) continue;
    const name = clean(spec.name);
    if (spec.source && !columns.includes(spec.source) && spec.type !== "fixed" && spec.type !== "template") {
      if (spec.type === "shortTitle") {
        if (!columns.includes(spec.source || "名称")) continue; // 与网站一致：没有「名称」列就不生成
      } else {
        throw new Error(`新增列「${name}」的来源列「${spec.source}」不存在。现有列：${columns.join("、")}`);
      }
    }
    rows.forEach((row, i) => {
      const { value, flag } = derive(spec, row, cache);
      row[name] = value;
      if (flag) flags[`${i}:${name}`] = flag;
    });
    columns = columns.filter((c) => c !== name);
    const at = spec.after ? columns.indexOf(spec.after) : -1;
    if (at >= 0) columns.splice(at + 1, 0, name);
    else columns.push(name);
  }

  // 只保留部分列（并按填写顺序排列）
  const keep = splitWords(preset.keep).filter((c) => columns.includes(c));
  if (keep.length) columns = keep;

  rows = rows.map((r) => Object.fromEntries(columns.map((c) => [c, r[c] ?? ""])));
  return { columns, rows, flags };
}

// ---------- 预设 ----------

export const RAKO_PRESET_ID = "builtin-rako";
export const BASIC_PRESET_ID = "builtin-basic";

export function builtinPresets() {
  return [
    {
      id: BASIC_PRESET_ID,
      name: "通用：第一行是表头",
      builtin: true,
      range: { headerMode: "first", skipEmptyRows: true },
      rename: "",
      derived: [],
      keep: "",
      output: defaultOutput(),
    },
    {
      id: RAKO_PRESET_ID,
      name: "运营线框提取（同 rako.im 表格转化）",
      builtin: true,
      range: {
        headerMode: "keyword",
        headerKeyword: "模块",
        startAtKeyword: true,
        endColKeyword: "卖点",
        endRowKeyword: "热门分类导航",
        excludeColumns: "热门分类导航",
        skipEmptyRows: true,
      },
      rename: "图片链接|产品图 => 商品图\n商品卖点 => 卖点",
      derived: [
        { name: "中文名称", type: "shortTitle", source: "名称", feature: "卖点", after: "名称", flagMiss: true },
        { name: "组件示例", type: "rakoComponent", source: "中文名称", after: "中文名称" },
      ],
      keep: "",
      output: {
        ...defaultOutput(),
        variantColumn: "组件示例",
        excelSheet: "首页线框",
        excelExtraSheets: "最终视觉稿",
        excelName: "{M}月{D}日线框提取",
      },
    },
  ];
}

export function defaultOutput() {
  return {
    mode: "table", // table 生成表格 | fill 填充模板 | excel 导出 Excel
    // 表格样式
    font: "Inter",
    fontStyle: "Regular",
    boldStyle: "Bold",
    fontSize: 14,
    padding: 8,
    maxColWidth: 280,
    zebra: true,
    imageColumns: "商品图",
    imageSize: 64,
    headerFill: "#1F2937",
    headerText: "#FFFFFF",
    borderColor: "#E5E7EB",
    flagFill: "#FFC7CE",
    // 填充模板
    prefix: "#",
    variantColumn: "",
    nameColumn: "",
    gridColumns: 4,
    gap: 40,
    hideEmpty: false,
    fillTarget: "clone", // clone 复制模板 | selection 依次填充选中的图层
    // 导出 Excel
    excelSheet: "Sheet1",
    excelExtraSheets: "",
    excelName: "{name}-{M}月{D}日",
  };
}

/** 导出文件名里的占位符：{M} 月、{D} 日、{YYYY} 年、{name} 原文件名 */
export function fileName(tpl, name, now = new Date()) {
  // 按北京时间（与网站一致，避免 UTC 差一天）
  const bj = new Date(now.getTime() + (now.getTimezoneOffset() + 480) * 60000);
  return String(tpl || "{name}")
    .replace(/\{YYYY\}/g, String(bj.getFullYear()))
    .replace(/\{M\}/g, String(bj.getMonth() + 1))
    .replace(/\{D\}/g, String(bj.getDate()))
    .replace(/\{name\}/g, name || "表格")
    .replace(/[\\/:*?"<>|]/g, "_");
}

/** 「类型=上装模特, 模式=跑图」→ { 类型: "上装模特", 模式: "跑图" }；没有等号返回 null */
export function parseVariant(text) {
  const s = clean(text);
  if (!s || !s.includes("=")) return null;
  const out = {};
  for (const part of s.split(/[,，]\s*/)) {
    const i = part.indexOf("=");
    if (i <= 0) continue;
    out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return Object.keys(out).length ? out : null;
}

/** 看起来像图片地址 */
export function isImageUrl(v) {
  return /^(https?:)?\/\/\S+$/i.test(clean(v)) || /^data:image\//i.test(clean(v));
}

/** 预设结构补全（导入旧版本或手写的 JSON 时） */
export function normalizePreset(p) {
  const base = builtinPresets()[0];
  return {
    id: p.id || `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: clean(p.name) || "未命名预设",
    builtin: false,
    range: { ...base.range, ...(p.range || {}) },
    rename: typeof p.rename === "string" ? p.rename : "",
    derived: Array.isArray(p.derived) ? p.derived.filter((d) => d && typeof d === "object") : [],
    keep: typeof p.keep === "string" ? p.keep : "",
    sheet: typeof p.sheet === "string" ? p.sheet : "",
    output: { ...defaultOutput(), ...(p.output || {}) },
  };
}
