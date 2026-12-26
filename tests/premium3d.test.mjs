import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";const src=fs.readFileSync(new URL("../premium3d.js",import.meta.url),"utf8");const mod={exports:{}};new Function("module","exports",src)(mod,mod.exports);const T=mod.exports;
test("seal disc mirrors ticket seal state",()=>{
  assert.equal(T.sealState(false,false),"ready");
  assert.equal(T.sealState(true,false),"sealed");
  assert.equal(T.sealState(true,true),"broken");
});
test("first screen scene wired with reduced motion fallback",()=>{
  const h=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("../premium3d.css",import.meta.url),"utf8");
  const js=fs.readFileSync(new URL("../premium3d.js",import.meta.url),"utf8");
  for(const s of ["p3Stage","p3Seal","premium3d.css","premium3d.js"])assert.ok(h.includes(s),s);
  assert.ok(css.includes("prefers-reduced-motion")&&css.includes("preserve-3d"));
  assert.ok(js.includes("p3-static")&&js.includes("saveData"));
  assert.ok(!h.includes("\u2014")&&!css.includes("\u2014")&&!js.includes("\u2014"));
});
