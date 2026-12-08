// 启动器（热更新）和账号存储的测试：直接运行构建好的 dist/code.js（npm test 会先构建）
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const code = readFileSync(new URL("../dist/code.js", import.meta.url), "utf8");
const builtin = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

function run(stored = {}) {
  const store = new Map(Object.entries(stored));
  const sent = [];
  const listeners = [];
  let onmessage = null;
  const shown = [];
  const figma = {
    showUI: (html) => shown.push(html),
    on() {}, notify() {}, closePlugin() {}, currentPage: { selection: [] },
    ui: { postMessage: (m) => sent.push(m), on: (_t, f) => listeners.push(f), set onmessage(f) { onmessage = f; }, resize() {} },
    clientStorage: {
      getAsync: async (k) => store.get(k),
      setAsync: async (k, v) => { store.set(k, v); },
      deleteAsync: async (k) => { store.delete(k); },
    },
  };
  globalThis.figma = figma; // 热更新的代码由 new Function 创建，在全局作用域里找 figma（与 Figma 里一样）
  new Function("figma", "__html__", code)(figma, "<builtin-ui>");
  const deliver = async (msg) => {
    listeners.forEach((f) => f(msg));
    if (onmessage) await onmessage(msg);
    await new Promise((r) => setTimeout(r, 10));
  };
  return { store, sent, shown, deliver, settle: () => new Promise((r) => setTimeout(r, 10)) };
}

test("没有下载的新版本：运行内置版本", async () => {
  const t = run();
  await t.settle();
  assert.deepEqual(t.shown, ["<builtin-ui>"]);
  await t.deliver({ type: "upd:hello" });
  const env = t.sent.find((m) => m.type === "upd:env").env;
  assert.equal(env.source, "builtin");
  assert.equal(env.running, builtin);
  assert.equal(env.loader, 1);
});

test("有更新的版本：运行它，并在界面报平安后记为可用", async () => {
  const app = "figma.showUI(__html__);";
  const t = run({ "rako-update": { version: "99.0.0", app, ui: "<new-ui v99.0.0>" } });
  await t.settle();
  assert.deepEqual(t.shown, ["<new-ui v99.0.0>"]);
  assert.deepEqual(t.store.get("rako-update-boot"), { version: "99.0.0", ok: false });
  await t.deliver({ type: "upd:hello" });
  assert.deepEqual(t.store.get("rako-update-boot"), { version: "99.0.0", ok: true });
  assert.equal(t.sent.find((m) => m.type === "upd:env").env.source, "update");
});

test("新版本上次没能启动：删掉它，退回内置版本并提示", async () => {
  const t = run({
    "rako-update": { version: "99.0.0", app: "figma.showUI(__html__);", ui: "<new-ui>" },
    "rako-update-boot": { version: "99.0.0", ok: false },
  });
  await t.settle();
  assert.deepEqual(t.shown, ["<builtin-ui>"]);
  assert.equal(t.store.has("rako-update"), false);
  await t.deliver({ type: "upd:hello" });
  assert.equal(t.sent.find((m) => m.type === "upd:env").env.fallback, "99.0.0");
});

test("下载的版本不比内置新：忽略并清掉", async () => {
  const t = run({ "rako-update": { version: "0.0.1", app: "throw 1", ui: "<old>" } });
  await t.settle();
  assert.deepEqual(t.shown, ["<builtin-ui>"]);
  assert.equal(t.store.has("rako-update"), false);
});

test("账号：令牌存进 clientStorage，读出、清除", async () => {
  const t = run();
  await t.settle();
  const account = { token: "t", user: { id: 1, username: "小王" } };
  await t.deliver({ type: "acct:save", account });
  assert.deepEqual(t.store.get("rako-account"), account);
  await t.deliver({ type: "acct:load" });
  assert.deepEqual(t.sent.find((m) => m.type === "acct:state").account, account);
  await t.deliver({ type: "acct:clear" });
  assert.equal(t.store.has("rako-account"), false);
});
