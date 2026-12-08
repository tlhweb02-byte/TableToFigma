// 浣客·表格转稿 —— Figma 主线程：生成表格、填充模板、保存预设
// 界面（ui.html）把整理好的数据 { columns, rows, flags } 和输出设置发过来，这里只负责往画布上画。
// 构建成 dist/app.js：既是 dist/code.js 里的内置版本，也是热更新下发的主线程代码（见 src/loader.ts）。
// __html__ 由启动器传进来（内置版本是安装包的界面，热更新版本是下载的界面）。

import { parseVariant, clean } from "./core.js";
import { handleAccountMessage } from "./account/main";

const UI_W = 440;
const UI_H = 720;
const STORE_KEY = "presets-v1";
const LAST_KEY = "last-preset-v1";

figma.showUI(__html__, { width: UI_W, height: UI_H, themeColors: true });

// ---------- 工具 ----------

function hexToRgb(hex, fallback = { r: 0, g: 0, b: 0 }) {
  const m = String(hex || "").trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return fallback;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

const solid = (hex, fb) => [{ type: "SOLID", color: hexToRgb(hex, fb) }];

function post(type, data = {}) {
  figma.ui.postMessage({ type, ...data });
}

function progress(done, total, text) {
  post("progress", { done, total, text });
}

let cancelled = false;

/** 能用的字体：先试用户填的，不行退回 Inter */
async function pickFont(family, style) {
  const tries = [
    { family, style },
    { family, style: "Regular" },
    { family: "Inter", style: style === "Bold" ? "Bold" : "Regular" },
    { family: "Inter", style: "Regular" },
  ];
  for (const f of tries) {
    if (!f.family) continue;
    try {
      await figma.loadFontAsync(f);
      return f;
    } catch (e) {
      /* 换下一个 */
    }
  }
  throw new Error("加载字体失败，连 Inter 也加载不了");
}

/** 让出主线程，避免大表格时 Figma 卡住没反应 */
const tick = () => new Promise((r) => setTimeout(r, 0));

/** 图片：界面下载好字节后发过来，按地址缓存 */
const imageCache = new Map();
function imageFromBytes(url, bytes) {
  if (imageCache.has(url)) return imageCache.get(url);
  const img = figma.createImage(bytes);
  imageCache.set(url, img);
  return img;
}

// ---------- 生成表格 ----------

function estimateWidth(text, fontSize) {
  // 中日韩字符按一个字宽，其他按 0.6 个字宽估算
  let w = 0;
  for (const ch of String(text)) w += /[⺀-￿]/.test(ch) ? 1 : 0.6;
  return w * fontSize;
}

async function buildTable({ columns, rows, flags, images, opts, title }) {
  const fs = Math.max(6, Number(opts.fontSize) || 14);
  const pad = Math.max(0, Number(opts.padding) || 8);
  const maxW = Math.max(60, Number(opts.maxColWidth) || 280);
  const imgSize = Math.max(16, Number(opts.imageSize) || 64);
  const regular = await pickFont(opts.font, opts.fontStyle || "Regular");
  const bold = await pickFont(opts.font, opts.boldStyle || "Bold");
  const imageCols = new Set(String(opts.imageColumns || "").split(/[,，|、]/).map((s) => s.trim()).filter(Boolean));

  // 列宽：表头和内容里最长的那个，限制在 [60, 最大列宽]
  const widths = columns.map((c) => {
    if (imageCols.has(c)) return Math.max(imgSize + pad * 2, Math.min(maxW, estimateWidth(c, fs) + pad * 2));
    let w = estimateWidth(c, fs);
    for (const r of rows.slice(0, 500)) w = Math.max(w, estimateWidth(r[c] ?? "", fs));
    return Math.round(Math.min(maxW, Math.max(60, w + pad * 2 + 4)));
  });

  const table = figma.createFrame();
  table.name = title || "表格";
  table.layoutMode = "VERTICAL";
  table.primaryAxisSizingMode = "AUTO";
  table.counterAxisSizingMode = "AUTO";
  table.itemSpacing = 0;
  table.fills = solid("#FFFFFF");
  table.strokes = solid(opts.borderColor || "#E5E7EB");
  table.strokeWeight = 1;
  table.cornerRadius = 4;
  table.clipsContent = true;

  const border = hexToRgb(opts.borderColor || "#E5E7EB");
  const makeCell = (text, w, { header = false, fill = null, image = null } = {}) => {
    const cell = figma.createFrame();
    cell.layoutMode = "VERTICAL";
    cell.primaryAxisSizingMode = "AUTO";
    cell.counterAxisSizingMode = "FIXED";
    cell.resize(w, cell.height);
    cell.paddingLeft = cell.paddingRight = pad;
    cell.paddingTop = cell.paddingBottom = Math.round(pad * 0.75);
    cell.fills = fill ? solid(fill) : [];
    cell.strokes = [{ type: "SOLID", color: border }];
    cell.strokeWeight = 0;
    cell.strokeRightWeight = 1;
    cell.strokeBottomWeight = 1;
    cell.strokeAlign = "INSIDE";
    if (image) {
      const rect = figma.createRectangle();
      rect.name = "图片";
      rect.resize(imgSize, imgSize);
      rect.cornerRadius = 4;
      rect.fills = [{ type: "IMAGE", imageHash: image.hash, scaleMode: "FIT" }];
      cell.appendChild(rect);
      cell.name = "图片";
      return cell;
    }
    const t = figma.createText();
    t.fontName = header ? bold : regular;
    t.fontSize = fs;
    t.characters = String(text ?? "");
    t.fills = solid(header ? opts.headerText || "#FFFFFF" : "#111827");
    t.textAutoResize = "HEIGHT";
    cell.appendChild(t);
    t.layoutSizingHorizontal = "FILL";
    cell.name = String(text ?? "").slice(0, 40) || "空";
    return cell;
  };

  const makeRow = (name) => {
    const row = figma.createFrame();
    row.name = name;
    row.layoutMode = "HORIZONTAL";
    row.primaryAxisSizingMode = "AUTO";
    row.counterAxisSizingMode = "AUTO";
    row.itemSpacing = 0;
    row.fills = [];
    return row;
  };

  // 同一行的单元格等高：量出最高的那格，其余固定成同样高度（文字仍靠上）
  const evenRow = (row) => {
    const h = Math.max(...row.children.map((c) => c.height));
    row.children.forEach((c, i) => {
      c.layoutSizingVertical = "FIXED";
      c.resize(widths[i], h);
    });
  };

  const head = makeRow("表头");
  columns.forEach((c, i) => head.appendChild(makeCell(c, widths[i], { header: true, fill: opts.headerFill || "#1F2937" })));
  table.appendChild(head);
  evenRow(head);

  for (let r = 0; r < rows.length; r++) {
    if (cancelled) throw new Error("已取消");
    const row = makeRow(`第 ${r + 1} 行`);
    columns.forEach((c, i) => {
      const v = rows[r][c] ?? "";
      const flag = flags && flags[`${r}:${c}`];
      const zebra = opts.zebra && r % 2 === 1 ? "#F9FAFB" : null;
      const bytes = imageCols.has(c) && images && images[v];
      const image = bytes ? imageFromBytes(v, bytes) : null;
      row.appendChild(makeCell(v, widths[i], { fill: flag ? opts.flagFill || "#FFC7CE" : zebra, image }));
    });
    table.appendChild(row);
    evenRow(row);
    if (r % 20 === 19) {
      progress(r + 1, rows.length, "正在生成表格");
      await tick();
    }
  }
  return table;
}

// ---------- 填充模板 ----------

/** 名字里带「#列名」的图层，大小写和首尾空格不敏感 */
function bindKey(name, prefix) {
  const n = clean(name);
  if (!prefix) return n;
  const i = n.indexOf(prefix);
  return i >= 0 ? clean(n.slice(i + prefix.length)) : null;
}

function findBound(root, prefix) {
  const list = [];
  const walk = (node) => {
    const key = bindKey(node.name, prefix);
    if (key) list.push({ node, key });
    if ("children" in node && node.type !== "INSTANCE") node.children.forEach(walk);
    else if (node.type === "INSTANCE") node.children.forEach(walk); // 实例里的图层也能改（覆盖）
  };
  walk(root);
  return list;
}

async function setText(node, value) {
  const fonts = node.characters.length ? node.getRangeAllFontNames(0, node.characters.length) : [node.fontName];
  for (const f of fonts) {
    if (f === figma.mixed) continue;
    await figma.loadFontAsync(f);
  }
  node.characters = String(value ?? "");
}

function hasImageFill(node) {
  return "fills" in node && Array.isArray(node.fills) && node.fills.some((f) => f.type === "IMAGE");
}

/** 切换组件变体：值可以是「属性=值, 属性=值」，也可以只写变体的值（只有一个变体属性时）或完整变体名 */
function applyVariant(inst, value) {
  const v = clean(value);
  if (!v || inst.type !== "INSTANCE") return "";
  const props = inst.componentProperties || {};
  const variantKeys = Object.keys(props).filter((k) => props[k].type === "VARIANT");
  if (!variantKeys.length) return "这个模板不是组件集，「变体列」没有作用";
  let want = parseVariant(v);
  if (!want) {
    if (variantKeys.length === 1) want = { [variantKeys[0]]: v };
    else return `「${v}」不是「属性=值」的写法，模板有多个变体属性，无法判断`;
  }
  const set = {};
  for (const [k, val] of Object.entries(want)) {
    const key = variantKeys.find((x) => x === k || x.split("#")[0] === k);
    if (!key) return `模板没有变体属性「${k}」`;
    set[key] = val;
  }
  try {
    inst.setProperties(set);
    return "";
  } catch (e) {
    return `没有变体「${v}」`;
  }
}

/** 实例上和列同名的文字 / 布尔组件属性 */
function applyComponentProps(inst, row, columns) {
  if (inst.type !== "INSTANCE") return;
  const props = inst.componentProperties || {};
  const set = {};
  for (const [key, p] of Object.entries(props)) {
    const name = key.split("#")[0];
    if (!columns.includes(name)) continue;
    const v = row[name] ?? "";
    if (p.type === "TEXT") set[key] = String(v);
    else if (p.type === "BOOLEAN") set[key] = !/^(|0|否|false|no|n|隐藏)$/i.test(clean(v));
  }
  if (Object.keys(set).length) {
    try {
      inst.setProperties(set);
    } catch (e) {
      /* 个别属性失败不影响其他 */
    }
  }
}

async function fillOne(target, row, columns, images, opts, warn) {
  const prefix = opts.prefix ?? "#";
  if (opts.variantColumn && columns.includes(opts.variantColumn)) {
    const msg = applyVariant(target, row[opts.variantColumn]);
    if (msg) warn(msg);
  }
  applyComponentProps(target, row, columns);
  // 切换变体后图层会换一批，所以在切换之后再找
  for (const { node, key } of findBound(target, prefix)) {
    if (!columns.includes(key)) continue;
    const v = row[key] ?? "";
    if (opts.hideEmpty) node.visible = clean(v) !== "";
    if (node.type === "TEXT") {
      try {
        await setText(node, v);
      } catch (e) {
        warn(`「${node.name}」的字体加载不了，没有改字`);
      }
    } else if (images && images[v] && "fills" in node) {
      const img = imageFromBytes(v, images[v]);
      const old = Array.isArray(node.fills) ? node.fills : [];
      const keep = old.find((f) => f.type === "IMAGE");
      node.fills = [{ type: "IMAGE", imageHash: img.hash, scaleMode: keep ? keep.scaleMode : "FILL" }];
    } else if (clean(v) && "fills" in node && /^#?[0-9a-f]{6}$/i.test(clean(v)) && !hasImageFill(node)) {
      node.fills = solid(clean(v)); // 颜色值：填进形状的填充色
    }
  }
  if (opts.nameColumn && columns.includes(opts.nameColumn) && clean(row[opts.nameColumn])) {
    target.name = clean(row[opts.nameColumn]);
  }
}

/** 选中图层按画布位置排序：先上后下、同一行从左到右（自动布局里按子图层顺序） */
function readingOrder(nodes) {
  const parent = nodes[0] && nodes[0].parent;
  if (parent && "layoutMode" in parent && parent.layoutMode !== "NONE" && nodes.every((n) => n.parent === parent)) {
    return [...nodes].sort((a, b) => parent.children.indexOf(a) - parent.children.indexOf(b));
  }
  return [...nodes].sort((a, b) => {
    const ay = a.absoluteTransform[1][2];
    const by = b.absoluteTransform[1][2];
    if (Math.abs(ay - by) > Math.min(a.height, b.height) / 2) return ay - by;
    return a.absoluteTransform[0][2] - b.absoluteTransform[0][2];
  });
}

async function fillTemplate({ columns, rows, images, opts }) {
  const sel = figma.currentPage.selection;
  if (!sel.length) throw new Error("先在画布上选中模板（组件、组件集、实例或画框）");
  const warnings = new Map();
  const warn = (m) => warnings.set(m, (warnings.get(m) || 0) + 1);
  let targets = [];
  let container = null;

  if (opts.fillTarget === "selection") {
    // 依次填充选中的多个图层（或选中一个容器时填它的子图层）
    let nodes = sel.length === 1 && "children" in sel[0] && sel[0].type !== "INSTANCE" && sel[0].type !== "COMPONENT" && sel[0].type !== "COMPONENT_SET"
      ? sel[0].children.filter((n) => n.visible)
      : [...sel];
    targets = readingOrder(nodes);
    if (targets.length !== rows.length) warn(`选中了 ${targets.length} 个，表格有 ${rows.length} 行，按较少的 ${Math.min(targets.length, rows.length)} 个填充`);
  } else {
    if (sel.length > 1) throw new Error("「复制模板」模式只能选中一个模板");
    const tpl = sel[0];
    let make;
    if (tpl.type === "COMPONENT_SET") {
      const base = tpl.defaultVariant || tpl.children[0];
      make = () => base.createInstance();
    } else if (tpl.type === "COMPONENT") make = () => tpl.createInstance();
    else if ("clone" in tpl) make = () => tpl.clone();
    else throw new Error("选中的图层不能复制");

    container = figma.createFrame();
    container.name = `生成结果 · ${rows.length} 个`;
    container.layoutMode = "HORIZONTAL";
    container.layoutWrap = "WRAP";
    container.primaryAxisSizingMode = "FIXED";
    container.counterAxisSizingMode = "AUTO";
    const gap = Math.max(0, Number(opts.gap) || 0);
    container.itemSpacing = gap;
    container.counterAxisSpacing = gap;
    container.fills = [];
    const cols = Math.max(1, Math.min(rows.length, Number(opts.gridColumns) || 4));
    container.resize(cols * tpl.width + (cols - 1) * gap, Math.max(1, tpl.height));
    const bounds = tpl.absoluteBoundingBox || { x: tpl.x, y: tpl.y, width: tpl.width };
    container.x = bounds.x + bounds.width + 120;
    container.y = bounds.y;
    figma.currentPage.appendChild(container);
    for (let i = 0; i < rows.length; i++) {
      const n = make();
      container.appendChild(n);
      targets.push(n);
    }
  }

  const count = Math.min(targets.length, rows.length);
  for (let i = 0; i < count; i++) {
    if (cancelled) throw new Error("已取消");
    await fillOne(targets[i], rows[i], columns, images, opts, warn);
    if (i % 5 === 4 || i === count - 1) {
      progress(i + 1, count, "正在填充");
      await tick();
    }
  }
  const nodes = container ? [container] : targets.slice(0, count);
  return { nodes, count, warnings: [...warnings].map(([m, n]) => (n > 1 ? `${m}（${n} 处）` : m)) };
}

// ---------- 消息 ----------

async function selectionInfo() {
  const sel = figma.currentPage.selection;
  const first = sel[0];
  let bound = [];
  let variants = [];
  if (sel.length === 1) {
    const tpl = first.type === "COMPONENT_SET" ? first.defaultVariant || first.children[0] : first;
    bound = [...new Set(findBound(tpl, "#").map((b) => b.key))];
    // manifest 用了 dynamic-page，实例的主组件要异步取
    const main = first.type === "INSTANCE" ? await first.getMainComponentAsync().catch(() => null) : null;
    const defs = first.type === "COMPONENT_SET" ? first.componentPropertyDefinitions
      : main && main.parent && main.parent.type === "COMPONENT_SET" ? main.parent.componentPropertyDefinitions : null;
    if (defs) variants = Object.entries(defs).filter(([, d]) => d.type === "VARIANT").map(([k, d]) => `${k}：${(d.variantOptions || []).join(" / ")}`);
  }
  return {
    count: sel.length,
    name: first ? first.name : "",
    kind: first ? first.type : "",
    bound,
    variants,
  };
}

figma.on("selectionchange", async () => post("selection", { selection: await selectionInfo() }));

figma.ui.onmessage = async (msg) => {
  // rako.im 账号（acct:）由 account/main 处理；热更新（upd:）由启动器自己监听，这里不管
  if (handleAccountMessage(msg)) return;
  try {
    switch (msg.type) {
      case "init": {
        const presets = (await figma.clientStorage.getAsync(STORE_KEY)) || [];
        const last = (await figma.clientStorage.getAsync(LAST_KEY)) || "";
        post("init", { presets, last, selection: await selectionInfo() });
        break;
      }
      case "save-presets":
        await figma.clientStorage.setAsync(STORE_KEY, msg.presets || []);
        break;
      case "last-preset":
        await figma.clientStorage.setAsync(LAST_KEY, msg.id || "");
        break;
      case "resize":
        figma.ui.resize(Math.max(360, Math.min(900, msg.width | 0)), Math.max(480, Math.min(1200, msg.height | 0)));
        break;
      case "notify":
        figma.notify(String(msg.text || ""), { timeout: 2500 });
        break;
      case "cancel":
        cancelled = true;
        break;
      case "generate": {
        cancelled = false;
        const { mode } = msg;
        let result;
        if (mode === "table") {
          const t = await buildTable(msg);
          const c = figma.viewport.center;
          t.x = Math.round(c.x - t.width / 2);
          t.y = Math.round(c.y - Math.min(t.height, 400) / 2);
          figma.currentPage.appendChild(t);
          result = { nodes: [t], count: msg.rows.length, warnings: [] };
        } else {
          result = await fillTemplate(msg);
        }
        figma.currentPage.selection = result.nodes;
        figma.viewport.scrollAndZoomIntoView(result.nodes);
        const text = mode === "table" ? `已生成 ${result.count} 行表格` : `已填充 ${result.count} 个`;
        figma.notify(text);
        post("done", { text, warnings: result.warnings });
        break;
      }
      default:
        break;
    }
  } catch (e) {
    post("error", { text: e && e.message ? e.message : String(e) });
  }
};
