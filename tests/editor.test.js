const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const geo = require("../src/geometry");
const editor = require("../src/editor");
const sample = require("../examples/flat.json");
const shared = require("../examples/shared-wall.json");

function load(name, variable) {
  const source = fs.readFileSync(path.join(__dirname, "../src", name + ".js"), "utf8");
  return vm.runInNewContext(source + "\n" + variable, { PlanGeometry: geo });
}
const view = load("render", "PlanView");

test("bundled example matches the editable JSON file", () => {
  const embedded = JSON.parse(JSON.stringify(load("example", "examplePlan")));
  assert.deepEqual(embedded, sample);
  assert.deepEqual(geo.validate(embedded), sample);
});

test("metre fields keep whole millimetres without rounding off invalid values", () => {
  for (const [text, value] of [
    [".625", 625],
    ["1.003", 1003],
    ["20.0", 20000],
    ["4", 4000],
  ]) {
    assert.equal(editor.millimetres(text), value);
    assert.equal(editor.millimetres(view.metres(value)), value);
  }
  for (const text of ["2.0001", "-2", "1e3", "-", "3mm", ""])
    assert.throws(() => editor.millimetres(text));
  assert.equal(view.area(40000000), "40 m²");
  assert.equal(view.area(28400000), "28.4 m²");
});

test("resize from either side of a door keeps the same area and opening", () => {
  const west = editor.resize(shared, "r1", "x", 5000);
  const east = editor.resize(shared, "r2", "x", 3000);
  assert.deepEqual(west, east);
  assert.deepEqual(west.doors, shared.doors);
  assert.equal(geo.walls(west)[0].at, 5000);
  assert.equal(
    west.rooms.reduce((sum, r) => sum + r.w * r.h, 0),
    40000000,
  );
  assert.throws(() => editor.resize(shared, "r1", "x", 7000));
});

test("a room spanning the plan has no movable exterior walls", () => {
  const plan = editor.create("Studio", 5000, 3000);
  assert.equal(editor.movable(plan, plan.rooms[0], "x"), undefined);
  assert.throws(() => editor.resize(plan, "r1", "y", 4000));
  const shape = geo.splitRoom(plan, "r1", "y", 1400);
  assert.equal(editor.resize(shape, "r2", "y", 1500).rooms[0].h, 1500);
});

test("failed imports and no-op edits preserve redo, a real edit creates a new branch", () => {
  const h = editor.history(shared);
  h.commit(editor.resize(shared, "r1", "x", 5500));
  assert.equal(h.undo(), true);
  assert.throws(() => h.commit({ ...sample, rooms: [] }));
  assert.equal(h.commit(shared), false);
  assert.equal(h.redo(), true);
  h.undo();
  h.commit(editor.patch(h.plan, "r2", { name: "Reading room" }));
  assert.equal(h.redo(), false);
  assert.equal(h.plan.rooms[1].name, "Reading room");
  assert.equal(shared.rooms[1].name, "East");
});

test("only recent states stay in history and a split is one undo step", () => {
  const h = editor.history(shared, 2);
  h.commit(sample);
  h.commit(editor.create("Studio", 5000, 3000));
  h.commit(geo.splitRoom(h.plan, "r1", "x", 2000));
  assert.equal(h.plan.rooms.length, 2);
  h.undo();
  assert.equal(h.plan.rooms.length, 1);
  h.undo();
  assert.deepEqual(h.plan, sample);
  assert.equal(h.undo(), false);
});

test("a door that no longer fits leaves the original untouched", () => {
  const before = structuredClone(shared);
  assert.throws(() => editor.patch(shared, "d1", { center: 100 }));
  assert.throws(() => editor.patch(shared, "d1", { width: 300 }));
  assert.deepEqual(before, shared);
});

test("drawing export ignores pan and zoom and keeps user labels as plain text", () => {
  const p = editor.patch(shared, "r1", { name: "<rect/> & café" });
  p.name = "A & B <test>";
  const artwork = view.exportSVG(p, {
    dimensions: true,
    furniture: true,
    zoom: 3,
    dx: 12000,
    dy: -900,
  });
  assert.match(artwork, /A &amp; B &lt;test&gt;/);
  assert.match(artwork, /&lt;rect\/&gt; &amp; café/);
  assert.doesNotMatch(artwork, /data-(wall|room|door)|NaN|undefined|Infinity/);
  assert.equal(
    artwork,
    view.exportSVG(p, { dimensions: true, furniture: true, zoom: 1, dx: 0, dy: 0 }),
  );
});

test("fit keeps the whole drawing visible at both ends of the size range", () => {
  for (const [w, h] of [
    [1200, 60000],
    [60000, 1200],
    [60000, 60000],
    [1200, 1200],
  ]) {
    const p = editor.create("Plan", w, h);
    const state = { zoom: 1, dx: 0, dy: 0, dimensions: true };
    const t = view.transform(p, 320, 440, state);
    assert.ok(t.x >= 48.999 && t.y >= 48.999);
    assert.ok(t.x + w * t.scale <= 320 && t.y + h * t.scale <= 440);
    assert.doesNotMatch(view.exportSVG(p, state), /NaN|undefined|Infinity/);
  }
});
