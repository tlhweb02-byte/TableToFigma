// rako.im「表格转化」页的内置规则（服装鞋类运营表）：中文短标题、组件示例。
// 逐条照搬网站 modules/mod_07_excel.py 的 simplify_title / get_component_example，
// test/rako.test.js 用网站同一批样例核对结果一致；改规则时两边要一起改。

// 二次识别按具体品类优先排列；只凭明确品类词判断，不以材质/功能猜品类。
const SECONDARY_CATEGORIES = [
  ["连裤裙", ["连裤裙", "裙裤"], "bottom"],
  ["连衣裙", ["连衣裙", "吊带裙"], "bottom"],
  ["半身裙", ["半身裙", "短裙", "长裙", "网球裙", "百褶裙", "运动裙"], "bottom"],
  ["连体裤", ["连体裤", "背带裤"], "bottom"],
  ["紧身裤", ["紧身裤", "打底裤", "瑜伽裤"], "bottom"],
  ["短裤", ["短裤", "五分裤", "七分裤"], "bottom"],
  ["长裤", ["长裤", "卫裤", "休闲裤", "梭织裤", "针织裤", "牛仔裤", "工装裤", "九分裤"], "bottom"],
  ["马甲", ["马甲", "背心式外套", "坎肩"], "top"],
  ["运动衫", ["运动衫", "汗衫"], "top"],
  ["卫衣", ["卫衣", "连帽衫", "帽衫"], "top"],
  ["针织衫", ["针织衫", "毛衣", "羊毛衫"], "top"],
  ["冲锋衣", ["冲锋衣"], "top"],
  ["防晒衣", ["防晒衣"], "top"],
  ["夹克", ["夹克", "棉衣", "棉袄"], "top"],
  ["外套", ["外套", "大衣", "风衣"], "top"],
  ["开衫", ["开衫"], "top"],
  ["衬衫", ["衬衫"], "top"],
  ["T恤", ["t恤", "t-shirt", "tshirt", "t shirt", "t恤衫", "体恤", "体恤衫"], "top"],
  ["背心", ["背心"], "top"],
  ["套装", ["套装"], "still"],
  ["运动靴", ["运动靴", "靴子", "短靴", "长靴", "雪地靴"], "shoe"],
];

/** 从原名称复核品类，兼容全角字符、大小写及品类词中的空白（对应 Python 的 NFKC + casefold） */
export function identifySecondaryCategory(name) {
  const normalized = name.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  for (const [category, aliases] of SECONDARY_CATEGORIES) {
    if (aliases.some((a) => normalized.includes(a.replace(/\s+/g, "").toLowerCase()))) return category;
  }
  return "服装";
}

const has = (s, w) => s.includes(w);
const ulen = (s) => Array.from(s).length;

function isNan(v) {
  return v === null || v === undefined || (typeof v === "number" && Number.isNaN(v));
}

/** 中文短标题：前缀（性别/年龄）+ 修饰词（避开卖点里已有的词）+ 品类，6～7 个字 */
export function shortTitle(nameRaw, featRaw) {
  const nameStr = isNan(nameRaw) ? "" : String(nameRaw).trim();
  const featTmp = isNan(featRaw) ? "" : String(featRaw).trim();
  const featStr = featTmp.toLowerCase() !== "nan" ? featTmp : "";

  if (!nameStr || nameStr.toLowerCase() === "nan") return "";
  if (has(nameStr, "耐高系列男女童大童速干双面穿篮球球衣")) return "大童速干篮球衣";

  // 1. 性别/年龄前缀
  let prefix;
  if (has(nameStr, "大童")) prefix = "大童";
  else if (has(nameStr, "幼童")) prefix = "幼童";
  else if (has(nameStr, "婴童") || has(nameStr, "宝宝")) prefix = "婴童";
  else if (has(nameStr, "男女童") || has(nameStr, "男童") || has(nameStr, "女童") || has(nameStr, "儿童")) prefix = "大童";
  else if (has(nameStr, "男女") || has(nameStr, "情侣")) prefix = "男女";
  else if (has(nameStr, "女子") || has(nameStr, "女")) prefix = "女子";
  else if (has(nameStr, "男子") || has(nameStr, "男")) prefix = "男子";
  else prefix = "男子";

  // 2. 品类后缀
  const n = nameStr;
  let suffix;
  if (has(n, "篮球球衣") || has(n, "篮球衣")) suffix = "篮球衣";
  else if (has(n, "球衣")) suffix = "球衣";
  else if (has(n, "连体衣")) suffix = "连体衣";
  else if (has(n, "连裤裙")) suffix = "连裤裙";
  else if (has(n, "半身裙")) suffix = "半身裙";
  else if (has(n, "凉鞋")) suffix = "凉鞋";
  else if (has(n, "紧身裤")) suffix = "紧身裤";
  else if (has(n, "短裤")) suffix = "短裤";
  else if (has(n, "长裤") || has(n, "运动裤")) suffix = "长裤";
  else if (has(n, "卫衣") || has(n, "连帽衫")) suffix = "卫衣";
  else if (has(n, "运动衫")) suffix = "运动衫";
  else if (has(n, "马甲")) suffix = "马甲";
  else if (has(n, "夹克") || has(n, "羽绒") || has(n, "棉服")) suffix = "夹克";
  else if (has(n, "衬衫")) suffix = "衬衫";
  else if (has(n.toUpperCase(), "POLO") || has(n, "翻领")) suffix = "T恤";
  else if (has(n, "T恤") || has(n, "短袖") || has(n, "半袖")) suffix = "T恤";
  else if (has(n, "上衣")) suffix = "上衣";
  else if (has(n, "内衣")) suffix = "内衣";
  else if (has(n, "训练鞋")) suffix = "训练鞋";
  else if (has(n, "运动靴")) suffix = "运动靴";
  else if (has(n, "跑步鞋") || has(n.replaceAll("跑鞋风", ""), "跑鞋") || has(n, "竞速")) suffix = "跑步鞋";
  else if (has(n, "篮球鞋")) suffix = "篮球鞋";
  else if (has(n, "足球鞋")) suffix = "足球鞋";
  else if (has(n, "网球鞋")) suffix = "网球鞋";
  else if (has(n, "羽毛球鞋")) suffix = "羽毛球鞋";
  else if (has(n, "帆布鞋")) suffix = "帆布鞋";
  else if (has(n, "休闲鞋")) suffix = "休闲鞋";
  else if (has(n, "童鞋")) suffix = "童鞋";
  else if (has(n, "老爹鞋")) suffix = "老爹鞋";
  else if (has(n, "气垫鞋")) suffix = "气垫鞋";
  else if (has(n, "板鞋")) suffix = "板鞋";
  else if (has(n, "运动鞋") || has(n, "鞋")) suffix = "运动鞋";
  else suffix = "服装";

  // 只复核首轮未识别的名称
  if (suffix === "服装") suffix = identifySecondaryCategory(n);

  const keywords = [
    "摇粒绒", "灯芯绒", "工装", "长袖", "短袖", "羽绒", "加绒", "拒水", "防风",
    "复古", "修身", "宽松", "速干", "纯棉", "休闲", "柔软", "舒适", "轻便",
    "百搭", "干爽", "轻盈", "弹性", "耐穿", "随性", "短款", "梭织", "轻松",
    "导湿", "中腰", "高腰", "顺滑", "贴合", "双面", "印花", "空军", "透气",
    "机能", "赛博", "缓震", "防水", "稳程", "实战", "包头", "防晒", "时尚",
    "经典", "日常", "运动", "简约", "保暖",
  ];

  const overlap = (kw, feat) => {
    if (!feat || feat.toLowerCase() === "nan") return false;
    return has(feat, kw) || has(kw, feat);
  };

  // 功能性卖点 > 跑步场景 > 材质/款式等修饰词 > 通用备用词；每一层都排除与卖点列重合的词
  const functional = [
    "透气", "气柱", "缓震", "气垫", "保暖", "速干", "防水", "拒水", "防泼水",
    "防风", "防晒", "抗扭", "支撑", "抓地", "回弹", "导湿", "干爽", "轻便",
    "轻盈", "耐穿", "弹性",
  ];
  let mid =
    functional.filter((kw) => has(n, kw) && !has(prefix, kw) && !has(suffix, kw)).find((kw) => !overlap(kw, featStr)) || "";
  if (!mid && suffix === "跑步鞋") {
    mid = ["公路", "越野"].find((t) => has(n, t) && !overlap(t, featStr)) || "";
  }
  if (!mid) {
    const detail = [
      "摇粒绒", "灯芯绒", "羊羔绒", "毛圈", "薄绒", "加绒", "羽绒", "针织",
      "纯棉", "梭织", "翻毛皮", "皮面", "刺绣", "直筒", "撞色", "低帮",
      "高帮", "中帮", "厚底", "薄底", "法式",
    ];
    mid =
      detail.filter((kw) => has(n, kw) && !has(suffix, kw) && ulen(prefix + kw + suffix) <= 7).find((kw) => !overlap(kw, featStr)) ||
      "";
  }

  // 3. 从原名称里找修饰词，跳过与卖点重合的词
  if (!mid) {
    for (const kw of keywords) {
      if (has(n, kw) && !has(prefix, kw) && !has(suffix, kw) && !overlap(kw, featStr)) {
        mid = kw;
        break;
      }
    }
  }

  // 4. 保底：mid 为空或与卖点重合时换用不重合的备用词
  if (!mid || overlap(mid, featStr)) {
    mid = "";
    for (const c of ["经典", "日常", "时尚", "运动", "休闲", "简约", "百搭", "舒适"]) {
      if (!overlap(c, featStr) && !has(prefix, c) && !has(suffix, c)) {
        mid = c;
        break;
      }
    }
  }

  let res = prefix + mid + suffix;

  // 5. 补齐到 6～7 个字，补的词同样不与卖点重合
  if (ulen(res) < 6) {
    for (const kw of keywords) {
      if (!has(res, kw) && !overlap(kw, featStr)) {
        const cand = prefix + mid + kw + suffix;
        if (ulen(cand) >= 6) {
          res = cand;
          break;
        }
      }
    }
  }
  if (ulen(res) < 6) {
    for (const fill of ["时尚", "运动", "经典", "休闲", "百搭", "日常", "简约"]) {
      if (!has(res, fill) && !overlap(fill, featStr)) {
        const cand = prefix + fill + mid + suffix;
        if (ulen(cand) >= 6) {
          res = cand;
          break;
        }
      }
    }
  }
  if (ulen(res) > 7) res = Array.from(res).slice(0, 7).join("");
  return res;
}

const SHOE = "鞋|运动靴";
const SHOE_TYPE = (who) => `类型=鞋子静物A（${who}）, 模式=跑图`;

/** 组件示例规则（关键词映射写法），作用在「中文名称」列上；与网站 get_component_example 相同 */
export function rakoComponentRules() {
  const top = [
    "卫衣", "运动衫", "马甲", "夹克", "羽绒", "棉服", "T恤", "短袖", "衬衫", "上衣", "内衣", "连帽衫", "球衣", "篮球衣", "连体衣",
    ...SECONDARY_CATEGORIES.filter((c) => c[2] === "top").map((c) => c[0]),
  ];
  const bottom = [
    "长裤", "短裤", "紧身裤", "运动裤", "半身裙", "连裤裙", "裙子",
    ...SECONDARY_CATEGORIES.filter((c) => c[2] === "bottom").map((c) => c[0]),
  ];
  const uniq = (a) => [...new Set(a)].join("|");
  return [
    "# 鞋类按性别 / 年龄细分（从上往下，第一条命中的生效）",
    `${SHOE} & 男 => ${SHOE_TYPE("男子")}`,
    `${SHOE} & 女 => ${SHOE_TYPE("女子")}`,
    `${SHOE} & 大童|男女童|男童|女童 => ${SHOE_TYPE("大童")}`,
    `${SHOE} & 幼童 => ${SHOE_TYPE("幼童")}`,
    `${SHOE} & 婴童|宝宝 => ${SHOE_TYPE("婴童")}`,
    `${SHOE} => ${SHOE_TYPE("男子")}`,
    "# 上装、下装",
    `${uniq(top)} => 类型=上装模特, 模式=跑图`,
    `${uniq(bottom)} => 类型=下装模特, 模式=跑图`,
    "# 其他都按静物",
    "* => 类型=静物, 模式=跑图",
  ].join("\n");
}
