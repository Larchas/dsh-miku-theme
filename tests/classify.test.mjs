/**
 * 分类函数的单元测试。
 *
 * 喂几种不属于「超时」「文件」的 error，确认落到 other（也就是图 3）。
 * 注意：这里测的是 classify 的**语义**——真实实现跑在浏览器里（client.js 内），
 * 宿主侧没有导出它。所以这份测试是把规则抄过来跑一遍，用来固定行为，不是直接测产物。
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const PERM_WORDS = [
  "eacces", "eperm", "enoent", "eisdir", "enotdir",
  "permission", "denied", "forbidden", "sandbox", "fs_", "fserror",
];

/** 和 client.js 里保持一致 */
function classify(name, code, kind) {
  if (kind === "timeout") return "timeout";
  if (String(name || "").toLowerCase().includes("timeout")) return "timeout";
  const s = `${name || ""} ${code || ""}`.toLowerCase();
  if (PERM_WORDS.some((w) => s.includes(w))) return "perm";
  return "other";
}

const KIND_GIF = {
  timeout: "ERROR_01.gif",
  perm: "ERROR_02.gif",
  other: "ERROR_03.gif",
};

test("文件类：EACCES → perm", () => {
  assert.equal(classify("", "EACCES"), "perm");
});

test("文件类：FsError 本身也算", () => {
  // PERM_WORDS 里有 fserror，所以只喂 name=FsError 也会落到 perm（图 2）。
  assert.equal(classify("FsError", ""), "perm");
});

test("超时类：kind=timeout → timeout", () => {
  assert.equal(classify("Timeout", "124", "timeout"), "timeout");
});

test("超时类：name 含 timeout 也走 timeout", () => {
  assert.equal(classify("TimeoutError", ""), "timeout");
});

test("其他：普通 Error → other（图 3）", () => {
  assert.equal(classify("TypeError", ""), "other");
  assert.equal(KIND_GIF[classify("TypeError", "")], "ERROR_03.gif");
});

test("其他：完全不认识的错误名 → other", () => {
  assert.equal(classify("SomethingWeird", "X42"), "other");
});

test("其他：空 name 空 code → other（兜底不崩）", () => {
  assert.equal(classify("", "", undefined), "other");
  assert.equal(KIND_GIF[classify("", "", undefined)], "ERROR_03.gif");
});

test("大小写不敏感", () => {
  assert.equal(classify("EACCES", ""), "perm");
  assert.equal(classify("eacces", ""), "perm");
  assert.equal(classify("Eacces", ""), "perm");
});
