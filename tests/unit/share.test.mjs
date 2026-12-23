import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(new URL("../../js/share.js", import.meta.url), "utf8"));
const S = globalThis.FlowerShare;
const hashOf = (link) => new URL(link).hash.slice(1);

test("roundtrip_unicode", () => {
  const note = { to: "Ээж минь", m: "🤍 хайртай", from: "Z" };
  assert.deepEqual(S.readNote(hashOf(S.makeLink("white-lilies", note, "https://x.io/"))), { ...note, env: "cream" });
});
test("limit_message_150", () => {
  assert.equal(S.clampNote({ m: "a".repeat(200) }).m.length, 150);
});
test("limit_counts_code_points", () => {
  const m = S.clampNote({ m: "🤍".repeat(160) }).m;
  assert.equal(Array.from(m).length, 150);
  assert.doesNotMatch(m, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
});
test("env_fallback", () => {
  assert.equal(S.clampNote({ env: "purple" }).env, "cream");
  assert.equal(S.clampNote({ env: "sage" }).env, "sage");
  assert.equal(S.clampNote({ env: "blue" }).env, "blue");
});
test("empty_note_no_hash", () => {
  assert.equal(new URL(S.makeLink("tulips", {}, "https://x.io/")).hash, "");
});
test("garbage_hash", () => {
  assert.equal(S.readNote("%%%not-base64"), null);
  assert.equal(S.readNote(""), null);
});
test("old_link_no_env", () => {
  assert.equal(S.readNote(S.encode({ to: "A" })).env, "cream");
});
test("link_shape", () => {
  assert.ok(S.makeLink("red-roses", { m: "hi", env: "pink" }, "https://x.io/a/").startsWith("https://x.io/a/bloom.html?b=red-roses#"));
});
test("limits_constants", () => {
  assert.deepEqual(S.LIMITS, { to: 40, m: 150, from: 40 });
  assert.deepEqual(S.ENV_COLORS, ["cream", "pink", "sage", "blue"]);
});
