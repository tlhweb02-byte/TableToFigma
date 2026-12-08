// 浣客·表格转稿 —— 插件界面：读表格、编辑规则、预览、发给主线程生成
import * as XLSX from "xlsx";
import {
  transform, builtinPresets, normalizePreset, defaultOutput, fileName, isImageUrl, DERIVE_TYPES, RAKO_PRESET_ID, BASIC_PRESET_ID, splitWords,
} from "./core.js";
import { rakoComponentRules } from "./rako.js";
import { initAccount } from "./account/ui";
import { initUpdater } from "./update/ui";

const $ = (id) => document.getElementById(id);
const send = (msg) => parent.postMessage({ pluginMessage: msg }, "*");

// ---------- 状态 ----------

const state = {
  userPresets: [],
  presetId: RAKO_PRESET_ID,
  preset: null, // 正在编辑的副本
  dirty: false,
  book: null, // { name, sheets: {工作表名: 二维数组}, order: [工作表名] }
  sheet: "",
  result: null,
  error: "",
  selection: { count: 0, bound: [], variants: [] },
  busy: false,
};

const clone = (o) => JSON.parse(JSON.stringify(o));
const allPresets = () => [...builtinPresets(), ...state.userPresets];
const findPreset = (id) => allPresets().find((p) => p.id === id);

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// 状态条（样式与妙笔排图一致）：kind 为 ""（提示）、"loading"、"ok"、"err"
const STATUS = { "": ["info", "i-info"], loading: ["loading", ""], ok: ["success", "i-check"], err: ["error", "i-alert"] };
let statusKind = "";
function setStatus(text, kind = "") {
  const [cls, icon] = STATUS[kind] || STATUS[""];
  statusKind = text ? kind : "";
  $("status").className = `status ${cls}`;
  $("status").hidden = !text;
  $("status-text").textContent = text || "";
  $("status-icon").innerHTML = icon ? `<svg class="icon" aria-hidden="true"><use href="#${icon}"/></svg>` : '<span class="spinner" aria-hidden="true"></span>';
}

const svg = (id) => `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;

// ---------- 读表格 ----------

function gridsFromWorkbook(wb) {
  const sheets = {};
  for (const name of wb.SheetNames) {
    sheets[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: "", blankrows: true });
  }
  return { sheets, order: wb.SheetNames.slice() };
}

function loadBook(name, wb) {
  const { sheets, order } = gridsFromWorkbook(wb);
  if (!order.length) throw new Error("文件里没有工作表");
  state.book = { name, sheets, order };
  // 还在用内置预设、没改过规则时，自动挑合适的内置预设：有「模块」表头的是运营排期表
  const cur = findPreset(state.presetId);
  if (cur && cur.builtin && !state.dirty) {
    const isRako = order.some((n) => sheets[n].some((r) => r.some((c) => String(c).includes("模块"))));
    const want = isRako ? RAKO_PRESET_ID : BASIC_PRESET_ID;
    if (want !== state.presetId) {
      loadPreset(want, false);
      setTimeout(() => setStatus(`已自动选用内置预设「${findPreset(want).name}」，可在顶部切换`, "ok"), 0);
    }
  }
  // 优先用预设里记住的工作表名，其次是第一个有内容的工作表
  const want = state.preset.sheet;
  state.sheet = order.includes(want) ? want : order.find((n) => sheets[n].some((r) => r.some((c) => String(c).trim()))) || order[0];
  renderSheetSelect();
  recompute();
}

async function readFile(file) {
  try {
    setStatus(`正在读取 ${file.name}…`, "loading");
    const buf = await file.arrayBuffer();
    const isText = /\.(csv|tsv|txt)$/i.test(file.name);
    let wb;
    if (isText) {
      let text = new TextDecoder("utf-8").decode(buf);
      if (text.includes("�")) text = new TextDecoder("gbk").decode(buf); // Windows 上 Excel 另存的 CSV 多是 GBK
      wb = XLSX.read(text.replace(/^﻿/, ""), { type: "string", raw: true });
    } else {
      wb = XLSX.read(new Uint8Array(buf), { type: "array" });
    }
    loadBook(file.name.replace(/\.[^.]+$/, ""), wb);
    setStatus("");
  } catch (e) {
    setStatus(`读取失败：${e.message || e}`, "err");
  }
}

function readPaste(text) {
  if (!text.trim()) return;
  try {
    const wb = XLSX.read(text, { type: "string", raw: true, FS: text.includes("\t") ? "\t" : "," });
    loadBook("粘贴的表格", wb);
  } catch (e) {
    setStatus(`解析失败：${e.message || e}`, "err");
  }
}

function sheetCsvUrl(link) {
  const s = String(link).trim();
  const id = (s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/) || s.match(/^([a-zA-Z0-9-_]{25,})$/) || [])[1];
  if (!id) return null;
  const gid = (s.match(/[#&?]gid=(\d+)/) || [])[1] || "0";
  return { id, gid, url: `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=0&gid=${gid}` };
}

async function readGoogle() {
  const info = sheetCsvUrl($("gs").value);
  if (!info) return setStatus("看不懂这个链接：请粘贴浏览器地址栏里 docs.google.com/spreadsheets/d/… 的完整链接", "err");
  setStatus("正在读取 Google 表格…", "loading");
  try {
    const res = await fetch(info.url);
    const text = await res.text();
    if (!res.ok || /^\s*</.test(text)) throw new Error("读不到：表格要设为「知道链接的任何人可查看」，国内网络还需要代理");
    const wb = XLSX.read(text, { type: "string", raw: true });
    loadBook("Google 表格", wb);
    setStatus("已读取 Google 表格（同一列数字和文字混填时，少数的那种可能读成空，把这些列设成「纯文本」格式即可）", "ok");
  } catch (e) {
    setStatus(e.message && e.message.startsWith("读不到") ? e.message : `读取失败：${e.message || e}（可能是网络不通，国内需要代理）`, "err");
  }
}

// ---------- 整理和预览 ----------

let timer = 0;
function recompute(delay = 0) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    state.result = null;
    state.error = "";
    if (state.book) {
      try {
        state.result = transform(state.book.sheets[state.sheet] || [], state.preset);
      } catch (e) {
        state.error = e.message || String(e);
      }
    }
    renderResult();
    renderColumnLists();
    renderGo();
  }, delay);
}

function renderSheetSelect() {
  const b = state.book;
  $("sheet-row").hidden = !b || b.order.length < 2;
  if (b) $("sheet").innerHTML = b.order.map((n) => `<option${n === state.sheet ? " selected" : ""}>${esc(n)}</option>`).join("");
  const info = $("src-info");
  $("result-card").hidden = !b;
  info.hidden = !b;
  if (b) {
    const g = b.sheets[state.sheet] || [];
    const width = g.reduce((w, r) => Math.max(w, r.length), 0);
    $("src-meta").textContent = b.name;
    info.innerHTML = `${b.order.length > 1 ? `工作表「${esc(state.sheet)}」 · ` : ""}原表 ${g.length} 行 × ${width} 列`;
  }
}

function renderResult() {
  const box = $("result-info");
  const prev = $("preview");
  $("n-rows").textContent = state.result ? state.result.rows.length : 0;
  if (state.error) {
    box.innerHTML = `<div class="info err">${esc(state.error)}<div class="hint">到「② 规则」里调整表头和范围的设置。</div></div>`;
    prev.hidden = true;
    return;
  }
  if (!state.result) {
    box.innerHTML = "";
    prev.hidden = true;
    return;
  }
  const { columns, rows, flags } = state.result;
  const nFlag = Object.keys(flags).length;
  box.innerHTML = `<div class="stats"><span>整理后 <b>${rows.length}</b> 行 × <b>${columns.length}</b> 列</span>${
    nFlag ? `<span class="flagged"><b>${nFlag}</b> 处需要确认（标红）</span>` : ""}</div>`;
  const limit = 200;
  const head = `<tr><th class="idx">#</th>${columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>`;
  const body = rows.slice(0, limit).map((r, i) =>
    `<tr><td class="idx">${i + 1}</td>${columns.map((c) => {
      const f = flags[`${i}:${c}`];
      return `<td${f ? ` class="flag" title="${esc(f)}"` : ""}>${esc(r[c])}</td>`;
    }).join("")}</tr>`).join("");
  prev.innerHTML = `<table>${head}${body}</table>${rows.length > limit ? `<p class="hint" style="padding:4px 8px 6px">只预览前 ${limit} 行，生成时全部处理</p>` : ""}`;
  prev.hidden = false;
}

function currentColumns() {
  if (state.result) return state.result.columns;
  return [];
}

function renderColumnLists() {
  const cols = currentColumns();
  $("cols").innerHTML = cols.map((c) => `<option value="${esc(c)}">`).join("");
  const o = state.preset.output;
  for (const [id, key, empty] of [["o-variant", "variantColumn", "不切换变体"], ["o-name", "nameColumn", "不改名"]]) {
    const v = o[key] || "";
    const list = cols.includes(v) || !v ? cols : [v, ...cols];
    $(id).innerHTML = `<option value="">${empty}</option>` + list.map((c) => `<option${c === v ? " selected" : ""}>${esc(c)}</option>`).join("");
  }
  renderSelection();
}

// ---------- 预设编辑 ----------

function bindRange() {
  const r = state.preset.range;
  $("r-mode").value = r.headerMode || "first";
  $("r-kw").value = r.headerKeyword || "";
  $("r-row").value = r.headerRow || 1;
  $("r-start").checked = r.startAtKeyword !== false;
  $("r-endcol").value = r.endColKeyword || "";
  $("r-endrow").value = r.endRowKeyword || "";
  $("r-exclude").value = r.excludeColumns || "";
  $("r-skip").checked = r.skipEmptyRows !== false;
  $("rename").value = state.preset.rename || "";
  $("keep").value = state.preset.keep || "";
  syncRangeVisibility();
}

function syncRangeVisibility() {
  const m = $("r-mode").value;
  $("r-kw-wrap").hidden = m !== "keyword";
  $("r-start-wrap").hidden = m !== "keyword";
  $("r-row-wrap").hidden = m !== "row";
}

const TYPE_FIELDS = {
  map: ["source", "rules", "fallback", "flagMiss"],
  template: ["template"],
  regex: ["source", "pattern", "fallback", "flagMiss"],
  truncate: ["source", "max"],
  fixed: ["value"],
  shortTitle: ["source", "feature", "flagMiss"],
  rakoComponent: ["source"],
};

function derivedCard(d, i, n) {
  const f = new Set(TYPE_FIELDS[d.type] || []);
  const opt = Object.entries(DERIVE_TYPES).map(([k, v]) => `<option value="${k}"${k === d.type ? " selected" : ""}>${v}</option>`).join("");
  const input = (key, label, ph = "", list = "cols") =>
    `<label class="field"><span>${label}</span><input type="text" data-k="${key}" value="${esc(d[key] ?? "")}" placeholder="${esc(ph)}"${list ? ` list="${list}"` : ""}></label>`;
  let body = `<div class="row"><label class="field"><span>类型</span><select data-k="type">${opt}</select></label>${
    f.has("source") ? input("source", "来源列", "列名") : ""}${input("after", "放在哪列后面", "留空 = 最后")}</div>`;
  if (f.has("feature")) body += `<div class="row">${input("feature", "卖点列（避开卖点里已有的词）", "卖点")}</div>`;
  if (f.has("rules")) {
    body += `<div class="row"><label class="field"><span>规则</span>
      <textarea data-k="rules" rows="4" placeholder="鞋|靴 & 男 => 男鞋&#10;鞋|靴 => 鞋类&#10;* => 其他">${esc(d.rules || "")}</textarea></label></div>
      <p class="hint">一行一条：<code>关键词A|关键词B & 关键词C => 输出值</code>，第一条命中的生效，<code>*</code> 表示其他所有。</p>
      <label class="check"><input type="checkbox" data-k="caseSensitive"${d.caseSensitive ? " checked" : ""}><span>区分大小写</span></label>`;
  }
  if (f.has("template")) body += `<div class="row">${input("template", "模板（花括号里写列名）", "{名称} · {颜色}", "")}</div>`;
  if (f.has("pattern")) body += `<div class="row">${input("pattern", "正则（取第一个括号里的内容）", "(\\d+)ml", "")}</div>`;
  if (f.has("max")) body += `<div class="row"><label class="field"><span>最多几个字</span><input type="number" data-k="max" min="1" value="${esc(d.max ?? 10)}"></label></div>`;
  if (f.has("value")) body += `<div class="row">${input("value", "固定值（也可以用 {列名}）", "", "")}</div>`;
  if (f.has("fallback")) body += `<div class="row">${input("fallback", "都没命中时输出", "留空 = 空白", "")}</div>`;
  if (f.has("flagMiss")) {
    const t = d.type === "shortTitle" ? "品类没认出来时标红，提醒人工确认" : "没命中时标红，提醒人工确认";
    body += `<label class="check"><input type="checkbox" data-k="flagMiss"${d.flagMiss !== false && (d.type === "shortTitle" || d.flagMiss) ? " checked" : ""}><span>${t}</span></label>`;
  }
  if (d.type === "shortTitle") body += `<p class="hint">与 rako.im「表格转化」的中文名称规则相同：性别年龄 + 修饰词 + 品类，6～7 个字。</p>`;
  if (d.type === "rakoComponent") {
    body += `<p class="hint">与 rako.im「表格转化」的组件示例规则相同（鞋按性别年龄、上装、下装、其余静物）。想改规则：<button type="button" class="btn btn-sm" data-act="unpack" style="margin-top:4px">转成可编辑的关键词映射</button></p>`;
  }
  return `<div class="dcard" data-i="${i}">
    <div class="dcard-h"><input type="text" data-k="name" value="${esc(d.name || "")}" placeholder="新列名" aria-label="新列名">
      <button type="button" class="icon-btn" data-act="up" title="上移" aria-label="上移"${i === 0 ? " disabled" : ""}>${svg("i-up")}</button>
      <button type="button" class="icon-btn" data-act="down" title="下移" aria-label="下移"${i === n - 1 ? " disabled" : ""}>${svg("i-down")}</button>
      <button type="button" class="icon-btn" data-act="del" title="删除" aria-label="删除这一列">${svg("i-trash")}</button></div>${body}</div>`;
}

function renderDerived() {
  const list = state.preset.derived;
  $("derived").innerHTML = list.length ? list.map((d, i) => derivedCard(d, i, list.length)).join("") : '<div class="empty">还没有新增列</div>';
}

function bindOutput() {
  const o = state.preset.output;
  const set = (id, v) => { $(id).value = v ?? ""; };
  set("o-font", o.font); set("o-style", o.fontStyle); set("o-bold", o.boldStyle); set("o-size", o.fontSize);
  set("o-pad", o.padding); set("o-maxw", o.maxColWidth); set("o-imgcols", o.imageColumns); set("o-imgsize", o.imageSize);
  $("o-zebra").checked = !!o.zebra;
  set("o-hfill", o.headerFill); set("o-htext", o.headerText); set("o-border", o.borderColor); set("o-flag", o.flagFill);
  set("o-target", o.fillTarget); set("o-cols", o.gridColumns); set("o-gap", o.gap); set("o-prefix", o.prefix);
  $("o-hide").checked = !!o.hideEmpty;
  set("o-sheet", o.excelSheet); set("o-extra", o.excelExtraSheets); set("o-fname", o.excelName);
  renderMode();
}

const OUT_FIELDS = {
  "o-font": "font", "o-style": "fontStyle", "o-bold": "boldStyle", "o-size": "fontSize", "o-pad": "padding", "o-maxw": "maxColWidth",
  "o-imgcols": "imageColumns", "o-imgsize": "imageSize", "o-zebra": "zebra", "o-hfill": "headerFill", "o-htext": "headerText",
  "o-border": "borderColor", "o-flag": "flagFill", "o-target": "fillTarget", "o-cols": "gridColumns", "o-gap": "gap",
  "o-prefix": "prefix", "o-hide": "hideEmpty", "o-sheet": "excelSheet", "o-extra": "excelExtraSheets", "o-fname": "excelName",
  "o-variant": "variantColumn", "o-name": "nameColumn",
};

function renderMode() {
  const mode = state.preset.output.mode || "table";
  document.querySelectorAll(".seg button[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  document.querySelectorAll("[data-for]").forEach((d) => (d.hidden = d.dataset.for !== mode));
  $("grid-row").hidden = state.preset.output.fillTarget === "selection";
  renderGo();
}

function renderSelection() {
  const s = state.selection;
  const el = $("sel-info");
  if (!s.count) {
    el.className = "info warn";
    el.innerHTML = "先在画布上选中模板（组件、组件集、实例或画框）。「依次填充」时选中多个图层，或选中装着它们的那个画框。";
    return;
  }
  const cols = currentColumns();
  const prefix = state.preset.output.prefix ?? "#";
  const tags = s.bound.length
    ? s.bound.map((k) => `<span class="tag${cols.length && !cols.includes(k) ? " miss" : ""}" title="${cols.length && !cols.includes(k) ? "表格里没有这一列" : ""}">${esc(prefix + k)}</span>`).join("")
    : '<span class="hint">模板里没有找到以 # 开头的图层</span>';
  el.className = "info";
  el.innerHTML = `已选中 ${s.count > 1 ? `${s.count} 个图层` : `「${esc(s.name)}」`}<div class="tags">${tags}</div>${
    s.variants.length ? `<div class="hint" style="margin-top:6px">变体属性：${s.variants.map(esc).join("；")}</div>` : ""}`;
}

function renderPresets() {
  const opts = allPresets().map((p) => `<option value="${esc(p.id)}"${p.id === state.presetId ? " selected" : ""}>${p.builtin ? "内置 · " : ""}${esc(p.name)}</option>`);
  $("preset").innerHTML = opts.join("");
  const cur = findPreset(state.presetId);
  $("p-save").disabled = !cur || cur.builtin;
  $("p-delete").disabled = $("p-rename").disabled = !cur || cur.builtin;
  $("dirty").hidden = !state.dirty;
}

function loadPreset(id, rerun = true) {
  const p = findPreset(id) || builtinPresets()[0];
  state.presetId = p.id;
  state.preset = clone(p);
  state.preset.output = { ...defaultOutput(), ...(state.preset.output || {}) };
  state.dirty = false;
  bindRange();
  renderDerived();
  bindOutput();
  renderPresets();
  send({ type: "last-preset", id: p.id });
  if (!rerun) return;
  if (state.book) {
    if (state.preset.sheet && state.book.order.includes(state.preset.sheet)) state.sheet = state.preset.sheet;
    renderSheetSelect();
  }
  recompute();
}

function touch(delay = 250) {
  state.dirty = true;
  renderPresets();
  recompute(delay);
}

function persist() {
  send({ type: "save-presets", presets: state.userPresets });
}

let askDone = null;
function ask(label, value, done) {
  $("ask-label").textContent = label;
  $("ask-input").value = value || "";
  $("ask").hidden = false;
  $("ask-input").focus();
  $("ask-input").select();
  askDone = done;
}
function closeAsk(ok) {
  const v = $("ask-input").value.trim();
  $("ask").hidden = true;
  const fn = askDone;
  askDone = null;
  if (ok && v && fn) fn(v);
}

// ---------- 生成 ----------

function renderGo() {
  const mode = state.preset.output.mode;
  const btn = $("go");
  $("go-label").textContent = mode === "excel" ? "导出 Excel" : mode === "fill" ? "填充到 Figma" : "生成表格到 Figma";
  const n = state.result ? state.result.rows.length : 0;
  btn.disabled = state.busy || !n || (mode === "fill" && !state.selection.count);
  if (!state.busy && statusKind !== "err" && statusKind !== "ok" && statusKind !== "loading") {
    setStatus(!state.book ? "先在「① 数据」里读入表格" : !n ? "" : mode === "fill" && !state.selection.count ? "在画布上选中模板后再填充" : "");
  }
}

function toNumberIfPlain(v) {
  const s = String(v);
  return /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(s) ? Number(s) : s;
}

function exportExcel() {
  const { columns, rows } = state.result;
  const o = state.preset.output;
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([columns, ...rows.map((r) => columns.map((c) => toNumberIfPlain(r[c] ?? "")))]);
  ws["!cols"] = columns.map((c) => ({ wch: Math.min(40, Math.max(8, ...[c, ...rows.slice(0, 200).map((r) => r[c] ?? "")].map((v) => String(v).length * 1.6))) }));
  const main = (o.excelSheet || "Sheet1").slice(0, 31);
  XLSX.utils.book_append_sheet(wb, ws, main);
  for (const extra of splitWords(o.excelExtraSheets)) {
    if (extra !== main && !wb.SheetNames.includes(extra)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([]), extra.slice(0, 31));
  }
  const data = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  const blob = new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${fileName(o.excelName, state.book && state.book.name)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  setStatus(`已导出 ${a.download}（${rows.length} 行）`, "ok");
}

const PNG = [0x89, 0x50, 0x4e, 0x47];
const JPG = [0xff, 0xd8, 0xff];
const GIF = [0x47, 0x49, 0x46];
const starts = (b, sig) => sig.every((x, i) => b[i] === x);

/** 下载图片；Figma 只认 PNG / JPG / GIF，其他格式（WebP 等）或超过 4096 的图在这里转成 PNG */
async function fetchImage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if ((starts(bytes, PNG) || starts(bytes, JPG) || starts(bytes, GIF)) && bytes.length < 20e6) return bytes;
  const bmp = await createImageBitmap(new Blob([bytes]));
  const k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

async function collectImages(columns, rows, mode) {
  const o = state.preset.output;
  let cols;
  if (mode === "table") cols = splitWords(o.imageColumns).filter((c) => columns.includes(c));
  else {
    // 填充模板：值看起来是图片地址的列（大部分非空值是网址）
    cols = columns.filter((c) => {
      const vals = rows.map((r) => r[c]).filter((v) => String(v ?? "").trim());
      return vals.length && vals.filter(isImageUrl).length >= vals.length / 2;
    });
  }
  const urls = [...new Set(rows.flatMap((r) => cols.map((c) => String(r[c] ?? "").trim())).filter(isImageUrl))]
    .map((u) => (u.startsWith("//") ? `https:${u}` : u));
  const images = {};
  let failed = 0;
  let done = 0;
  const queue = urls.slice();
  const worker = async () => {
    while (queue.length && !cancelled) {
      const u = queue.shift();
      try {
        images[u] = await fetchImage(u);
      } catch (e) {
        failed++;
      }
      done++;
      progress(done, urls.length, "正在下载图片");
    }
  };
  if (urls.length) await Promise.all(Array.from({ length: Math.min(6, urls.length) }, worker));
  // 原值是 // 开头的地址时，用原值也能查到
  for (const r of rows) for (const c of cols) {
    const v = String(r[c] ?? "").trim();
    if (v.startsWith("//") && images[`https:${v}`]) images[v] = images[`https:${v}`];
  }
  return { images, failed, total: urls.length };
}

let cancelled = false;
function progress(done, total, text) {
  setStatus(`${text}… ${done} / ${total}`, "loading");
  $("bar").hidden = false;
  $("bar").firstElementChild.style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
}

function setBusy(b) {
  state.busy = b;
  $("cancel").hidden = !b;
  $("go").classList.toggle("is-loading", b);
  if (!b) $("bar").hidden = true;
  renderGo();
}

async function generate() {
  if (!state.result || state.busy) return;
  const mode = state.preset.output.mode;
  if (mode === "excel") return exportExcel();
  const { columns, rows, flags } = state.result;
  if (mode === "table" && rows.length > 3000) return setStatus("一次最多生成 3000 行表格，请在规则里缩小范围", "err");
  cancelled = false;
  setBusy(true);
  setStatus(mode === "table" ? "正在生成表格…" : "正在填充模板…", "loading");
  try {
    const { images, failed, total } = await collectImages(columns, rows, mode);
    if (cancelled) throw new Error("已取消");
    pendingImageNote = failed ? `${failed} / ${total} 张图片下载失败（地址打不开或不允许跨域读取），对应图层没有换图` : "";
    send({
      type: "generate", mode, columns, rows, flags, images, opts: state.preset.output,
      title: `表格 · ${state.book ? state.book.name : ""}`.replace(/ · $/, ""),
    });
  } catch (e) {
    setBusy(false);
    setStatus(e.message || String(e), "err");
  }
}
let pendingImageNote = "";

// ---------- 事件 ----------

function wire() {
  // 页签
  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    ["data", "rules", "output"].forEach((t) => ($(`tab-${t}`).hidden = t !== b.dataset.tab));
    document.querySelector("main").scrollTop = 0;
  }));

  // 读文件
  const drop = $("drop");
  drop.addEventListener("click", () => $("file").click());
  drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("file").click(); } });
  $("file").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) readFile(f); e.target.value = ""; });
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) readFile(f); });
  $("paste").addEventListener("input", (e) => { clearTimeout(e.target._t); e.target._t = setTimeout(() => readPaste(e.target.value), 300); });
  $("gs-load").addEventListener("click", readGoogle);
  $("gs").addEventListener("keydown", (e) => { if (e.key === "Enter") readGoogle(); });
  $("sheet").addEventListener("change", (e) => { state.sheet = e.target.value; state.preset.sheet = state.sheet; renderSheetSelect(); touch(0); });

  // 范围
  const range = { "r-mode": "headerMode", "r-kw": "headerKeyword", "r-row": "headerRow", "r-start": "startAtKeyword",
    "r-endcol": "endColKeyword", "r-endrow": "endRowKeyword", "r-exclude": "excludeColumns", "r-skip": "skipEmptyRows" };
  for (const [id, key] of Object.entries(range)) {
    $(id).addEventListener("input", (e) => {
      state.preset.range[key] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
      syncRangeVisibility();
      touch();
    });
  }
  $("rename").addEventListener("input", (e) => { state.preset.rename = e.target.value; touch(400); });
  $("keep").addEventListener("input", (e) => { state.preset.keep = e.target.value; touch(400); });

  // 新增列
  $("add-derived").addEventListener("click", () => {
    state.preset.derived.push({ name: `新列${state.preset.derived.length + 1}`, type: "map", source: currentColumns()[0] || "", rules: "", fallback: "", flagMiss: false });
    renderDerived();
    touch(0);
  });
  $("derived").addEventListener("input", (e) => {
    const card = e.target.closest(".dcard");
    const k = e.target.dataset.k;
    if (!card || !k) return;
    const d = state.preset.derived[+card.dataset.i];
    d[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    if (k === "type") {
      if (d.type === "shortTitle") { d.source = d.source || "名称"; d.feature = d.feature || "卖点"; d.flagMiss = true; }
      renderDerived();
    }
    touch(k === "rules" || k === "template" || k === "pattern" ? 400 : 250);
  });
  $("derived").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const i = +btn.closest(".dcard").dataset.i;
    const list = state.preset.derived;
    const act = btn.dataset.act;
    if (act === "del") list.splice(i, 1);
    else if (act === "up" && i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
    else if (act === "down" && i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]];
    else if (act === "unpack") Object.assign(list[i], { type: "map", rules: rakoComponentRules(), fallback: "类型=静物, 模式=跑图", caseSensitive: true, flagMiss: false });
    renderDerived();
    touch(0);
  });

  // 输出
  document.querySelectorAll(".seg button[data-mode]").forEach((b) => b.addEventListener("click", () => {
    state.preset.output.mode = b.dataset.mode;
    renderMode();
    state.dirty = true;
    renderPresets();
  }));
  for (const [id, key] of Object.entries(OUT_FIELDS)) {
    $(id).addEventListener("input", (e) => {
      const t = e.target;
      state.preset.output[key] = t.type === "checkbox" ? t.checked : t.type === "number" ? Number(t.value) : t.value;
      state.dirty = true;
      renderPresets();
      if (key === "fillTarget") renderMode();
      if (key === "prefix") renderSelection();
    });
  }

  // 预设
  $("preset").addEventListener("change", (e) => loadPreset(e.target.value));
  $("p-save").addEventListener("click", () => {
    const i = state.userPresets.findIndex((p) => p.id === state.presetId);
    if (i < 0) return;
    state.userPresets[i] = clone({ ...state.preset, builtin: false });
    state.dirty = false;
    persist();
    renderPresets();
    send({ type: "notify", text: "预设已保存" });
  });
  $("p-saveas").addEventListener("click", () => ask("新预设名称", `${state.preset.name.replace(/^内置 · /, "")} 副本`, (name) => {
    const p = normalizePreset({ ...clone(state.preset), id: "", name });
    state.userPresets.push(p);
    persist();
    state.presetId = p.id;
    state.preset = clone(p);
    state.dirty = false;
    renderPresets();
    send({ type: "last-preset", id: p.id });
    send({ type: "notify", text: `已另存为「${name}」` });
  }));
  $("p-more").addEventListener("click", () => {
    $("p-menu").hidden = !$("p-menu").hidden;
    $("p-more").setAttribute("aria-expanded", String(!$("p-menu").hidden));
  });
  $("p-rename").addEventListener("click", () => ask("重命名预设", state.preset.name, (name) => {
    const p = state.userPresets.find((x) => x.id === state.presetId);
    if (!p) return;
    p.name = state.preset.name = name;
    persist();
    renderPresets();
  }));
  $("p-delete").addEventListener("click", () => {
    const cur = findPreset(state.presetId);
    if (!cur || cur.builtin) return;
    if ($("p-delete").dataset.confirm !== "1") {
      $("p-delete").dataset.confirm = "1";
      $("p-delete").textContent = "再点一次删除";
      setTimeout(() => { $("p-delete").dataset.confirm = ""; $("p-delete").textContent = "删除"; }, 3000);
      return;
    }
    $("p-delete").dataset.confirm = "";
    $("p-delete").textContent = "删除";
    state.userPresets = state.userPresets.filter((p) => p.id !== cur.id);
    persist();
    loadPreset(BASIC_PRESET_ID);
    send({ type: "notify", text: `已删除「${cur.name}」` });
  });
  $("p-export").addEventListener("click", () => {
    const p = { ...clone(state.preset), builtin: undefined, app: "浣客·表格转稿", format: 1 };
    const blob = new Blob([JSON.stringify(p, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `表格转稿预设-${state.preset.name}.json`.replace(/[\\/:*?"<>|]/g, "_");
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });
  $("p-import").addEventListener("click", () => $("p-file").click());
  $("p-file").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const raw = JSON.parse(await f.text());
      const list = Array.isArray(raw) ? raw : [raw];
      const added = list.map((x) => normalizePreset({ ...x, id: "" }));
      state.userPresets.push(...added);
      persist();
      loadPreset(added[added.length - 1].id);
      send({ type: "notify", text: `已导入 ${added.length} 个预设` });
    } catch (err) {
      setStatus(`导入失败：不是有效的预设文件（${err.message}）`, "err");
    }
  });
  $("ask-ok").addEventListener("click", () => closeAsk(true));
  $("ask-cancel").addEventListener("click", () => closeAsk(false));
  $("ask-input").addEventListener("keydown", (e) => { if (e.key === "Enter") closeAsk(true); if (e.key === "Escape") closeAsk(false); });

  // 生成
  $("go").addEventListener("click", generate);
  $("cancel").addEventListener("click", () => { cancelled = true; send({ type: "cancel" }); });
  document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") generate(); });
}

window.onmessage = (event) => {
  const msg = event.data && event.data.pluginMessage;
  if (!msg) return;
  switch (msg.type) {
    case "init":
      state.userPresets = (msg.presets || []).map((p) => normalizePreset(p));
      // normalizePreset 会给缺 id 的预设补 id；原来有 id 的保持
      state.userPresets.forEach((p, i) => { if (msg.presets[i] && msg.presets[i].id) p.id = msg.presets[i].id; });
      state.selection = msg.selection || state.selection;
      loadPreset(findPreset(msg.last) ? msg.last : BASIC_PRESET_ID);
      break;
    case "selection":
      state.selection = msg.selection;
      renderSelection();
      renderGo();
      break;
    case "progress":
      progress(msg.done, msg.total, msg.text);
      break;
    case "done": {
      setBusy(false);
      const notes = [...(msg.warnings || []), pendingImageNote].filter(Boolean);
      setStatus(notes.length ? `${msg.text}\n注意：${notes.join("\n")}` : msg.text, notes.length ? "" : "ok");
      break;
    }
    case "error":
      setBusy(false);
      setStatus(msg.text, "err");
      break;
    default:
      break;
  }
};

state.preset = clone(builtinPresets()[0]);
// 登录（rako.im 账号，登录后才显示插件功能）、热更新：与浣客·妙笔排图、图层搬家同一套
initAccount();
initUpdater();
document.querySelector("#go .kbd").textContent = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘↵" : "Ctrl+↵";
wire();
bindRange();
renderDerived();
bindOutput();
renderPresets();
send({ type: "init" });
