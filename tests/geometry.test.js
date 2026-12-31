"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const geometry = require("../src/geometry.js");
const { validate, walls, splitRoom, moveWall, mergeRooms, addDoor } = geometry;

function blank(width = 8000, height = 6000) {
  return {
    version: 1,
    name: "Ground floor",
    width,
    height,
    rooms: [{ id: "r1", name: "Main room", kind: "living", x: 0, y: 0, w: width, h: height }],
    doors: [],
  };
}

function pair() {
  return splitRoom(blank(), "r1", "x", 4000);
}

function tee() {
  return splitRoom(pair(), "r2", "y", 3000);
}

function cross() {
  return splitRoom(tee(), "r1", "y", 3000);
}

test("a classic browser script and CommonJS expose the same operations", () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve("../src/geometry.js"), "utf8"), context);
  const api = context.window.PlanGeometry;
  assert.deepEqual(Object.keys(api), Object.keys(geometry));
  assert.equal(api.splitRoom(blank(), "r1", "x", 4000).rooms[1].id, "r2");
});

test("validation detaches every record, trims names and retains internal spaces", () => {
  const input = addDoor(pair(), "r1", "r2", 1900, 900);
  input.name = "  First floor  ";
  input.rooms[0].name = "  Café  room ";
  const clean = validate(input);
  assert.equal(clean.name, "First floor");
  assert.equal(clean.rooms[0].name, "Café  room");
  clean.doors[0].center = 2900;
  clean.rooms[0].w = 1500;
  assert.equal(input.doors[0].center, 1900);
  assert.equal(input.rooms[0].w, 4000);
  assert.equal(input.rooms[0].name, "  Café  room ");
});

test("strict records, supported types and integer millimetres are required", () => {
  for (const edit of [
    (p) => {
      p.version = "1";
    },
    (p) => {
      p.foo = false;
    },
    (p) => {
      p.name = "";
    },
    (p) => {
      p.name = "a".repeat(81);
    },
    (p) => {
      p.name = "A\nB";
    },
    (p) => {
      delete p.doors;
    },
    (p) => {
      p.rooms = new Array(2);
    },
    (p) => {
      p.rooms[0].extra = "test";
    },
    (p) => {
      p.rooms[0].kind = "garden";
    },
    (p) => {
      p.rooms[0].id = "bad id";
    },
    (p) => {
      p.rooms[0].id = p.rooms[1].id;
    },
    (p) => {
      p.rooms[0].name = "   ";
    },
    (p) => {
      p.rooms[0].x = -1;
    },
    (p) => {
      p.rooms[1].y = 0.5;
    },
    (p) => {
      p.rooms[0].w = NaN;
    },
    (p) => {
      p.rooms[0].h = Infinity;
    },
    (p) => {
      p.doors[0].id = p.rooms[0].id;
    },
    (p) => {
      p.doors[0].a = "outside";
    },
    (p) => {
      p.doors[0].b = "r1";
    },
    (p) => {
      p.doors[0].width = "800";
    },
    (p) => {
      p.doors[0].center += 0.5;
    },
    (p) => {
      p.doors[0].offset = 300;
    },
  ]) {
    const input = addDoor(pair(), "r1", "r2", 2000, 800);
    edit(input);
    assert.throws(() => validate(input), Error, String(edit));
  }
  for (const invalid of [null, [], {}, blank(1199), blank(60001), blank(2000, 2000.1)]) {
    assert.throws(() => validate(invalid));
  }
  assert.deepEqual(validate(blank(1200, 60000)), blank(1200, 60000));
});

test("an equal area does not excuse an overlap covering up a gap", () => {
  const input = pair();
  input.rooms[1].x -= 1;
  assert.throws(() => validate(input), /overlap/);
  input.rooms[1].x += 1;
  input.rooms[1].w--;
  assert.throws(() => validate(input), /gaps/);
  input.rooms[1].w += 2;
  assert.throws(() => validate(input), /inside/);
});

test("shared walls exclude corners and exterior sides and have geometric orientation", () => {
  const plan = tee();
  plan.rooms.reverse();
  assert.deepEqual(walls(blank()), []);
  assert.deepEqual(walls(plan), [
    { a: "r2", b: "r3", axis: "y", at: 3000, start: 4000, end: 8000 },
    { a: "r1", b: "r3", axis: "x", at: 4000, start: 3000, end: 6000 },
    { a: "r1", b: "r2", axis: "x", at: 4000, start: 0, end: 3000 },
  ]);
  assert.equal(walls(cross()).length, 4);
  assert.throws(() => addDoor(cross(), "r1", "r3", 3000, 750), /share/);
});

test("a wall move follows linked T-junctions, even several rooms away", () => {
  const original = splitRoom(tee(), "r1", "y", 2000);
  const through = splitRoom(original, "r4", "y", 4500);
  const after = moveWall(through, "r2", "r1", 5500);
  assert.deepEqual(
    after.rooms.map((r) => [r.x, r.w]),
    [
      [0, 5500],
      [5500, 2500],
      [5500, 2500],
      [0, 5500],
      [0, 5500],
    ],
  );
  assert.deepEqual(moveWall(after, "r1", "r2", 4000), through);
  assert.throws(() => moveWall(through, "r2", "r1", 6801), /1200/);
  assert.throws(() => moveWall(through, "r2", "r1", 6000.5), /whole/);
});

test("independent halves of a four-way crossing move separately on both axes", () => {
  const original = cross();
  const vertical = moveWall(original, "r1", "r2", 4500);
  assert.deepEqual(
    vertical.rooms.map((r) => r.w),
    [4500, 3500, 4000, 4000],
  );
  const horizontal = moveWall(original, "r4", "r1", 2400);
  assert.deepEqual(
    horizontal.rooms.map((r) => r.h),
    [2400, 3000, 3000, 3600],
  );
  assert.deepEqual(moveWall(horizontal, "r1", "r4", 3000), original);
});

test("a move preserves absolute door centres and fails if a return wall gets too short", () => {
  let original = addDoor(tee(), "r3", "r2", 5000, 800);
  original = addDoor(original, "r1", "r2", 1100, 900);
  const snapshot = JSON.stringify(original);
  assert.deepEqual(moveWall(original, "r2", "r1", 4500).doors, original.doors);
  assert.throws(() => moveWall(original, "r1", "r2", 4501), /100 mm/);
  assert.equal(JSON.stringify(original), snapshot);
});

test("splitting redirects parallel and perpendicular doors and merging restores the plan", () => {
  let original = addDoor(tee(), "r1", "r2", 1700, 900);
  original = addDoor(original, "r3", "r1", 4000, 800);
  original = addDoor(original, "r2", "r3", 6300, 800);
  const divided = splitRoom(original, "r2", "x", 5500);
  assert.deepEqual(
    divided.doors.map((d) => [d.a, d.b]),
    [
      ["r1", "r2"],
      ["r3", "r1"],
      ["r4", "r3"],
    ],
  );
  const left = splitRoom(original, "r1", "x", 2000);
  assert.deepEqual(
    left.doors.map((d) => [d.a, d.b]),
    [
      ["r4", "r2"],
      ["r3", "r4"],
      ["r2", "r3"],
    ],
  );
  const linked = addDoor(left, "r4", "r1", 2000, 900);
  assert.deepEqual(mergeRooms(linked, "r1", "r4"), original);
  assert.throws(() => splitRoom(original, "r2", "x", 5801), /100 mm/);
  assert.throws(() => splitRoom(original, "r2", "x", 6300), /100 mm/);
  assert.throws(() => mergeRooms(original, "r1", "r2"), /rectangle/);
});

test("merge retains the chosen record even when it starts below the removed room", () => {
  const plan = mergeRooms(tee(), "r3", "r2");
  assert.deepEqual(plan.rooms[1], { ...pair().rooms[1], id: "r3", name: "Room 3" });
  const divided = splitRoom(plan, "r3", "y", 1200);
  assert.equal(divided.rooms.at(-1).id, "r2");
  assert.throws(() => splitRoom(plan, "r3", "y", 1199), /1200/);
  assert.throws(() => splitRoom(plan, "r3", "z", 2400), /vertical/);
});

test("door limits apply to both ends and adjacent openings even in reverse order", () => {
  let plan = addDoor(pair(), "r1", "r2", 4900, 2000);
  plan = addDoor(plan, "r2", "r1", 400, 600);
  const withMiddle = addDoor(plan, "r1", "r2", 1200, 800);
  assert.deepEqual(
    withMiddle.doors.map((d) => d.center),
    [4900, 400, 1200],
  );
  assert.throws(() => addDoor(plan, "r1", "r2", 1199, 800), /between door/);
  assert.throws(() => addDoor(plan, "r1", "r2", 400, 600), /between door/);
  for (const [center, width] of [
    [4901, 2000],
    [400, 601],
    [2000, 599],
    [2000, 2001],
  ]) {
    assert.throws(() => addDoor(pair(), "r1", "r2", center, width));
  }
});

test("64 rooms are allowed, but a 65th is rejected", () => {
  let plan = blank(24000, 24000);
  for (let i = 1; i < 8; i++) plan = splitRoom(plan, "r" + i, "x", i * 3000);
  for (const room of plan.rooms) {
    let id = room.id;
    for (let i = 1; i < 8; i++) {
      plan = splitRoom(plan, id, "y", i * 3000);
      id = plan.rooms.at(-1).id;
    }
  }
  assert.equal(walls(plan).length, 112);
  assert.throws(() => splitRoom(plan, "r1", "x", 1500), /64 rooms/);
});

// Independently check each strip between adjacent x coordinates. The y
// intervals must touch in order from the top to the bottom of the plan.
function assertPartition(plan) {
  const xs = new Set([0, plan.width]);
  for (const room of plan.rooms) {
    xs.add(room.x);
    xs.add(room.x + room.w);
  }
  for (const x of xs) {
    if (x === plan.width) continue;
    const strip = plan.rooms.filter((r) => r.x <= x && r.x + r.w > x).sort((a, b) => a.y - b.y);
    let bottom = 0;
    for (const room of strip) {
      assert.equal(room.y, bottom);
      bottom += room.h;
    }
    assert.equal(bottom, plan.height);
  }
}

test("seeded edits preserve coverage and support restoring an untouched history snapshot", () => {
  let seed = 374757;
  function random(limit) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * limit);
  }
  const pick = (items) => items[random(items.length)];
  for (let trial = 0; trial < 12; trial++) {
    let plan = blank(18000, 14000);
    const history = [];
    for (let i = 0; i < 18; i++) {
      const room = pick(plan.rooms.filter((r) => Math.max(r.w, r.h) >= 2400));
      const axis = pick(["x", "y"].filter((a) => (a === "x" ? room.w : room.h) >= 2400));
      const size = axis === "x" ? room.w : room.h;
      const at = room[axis] + 1200 + random(size - 2399);
      history.push([plan, JSON.stringify(plan)]);
      const split = splitRoom(plan, room.id, axis, at);
      assertPartition(split);
      assert.deepEqual(mergeRooms(split, room.id, split.rooms.at(-1).id), plan);
      const wall = pick(walls(split));
      const shift = random(401) - 200;
      let moved;
      try {
        moved = moveWall(split, wall.a, wall.b, wall.at + shift);
      } catch (error) {
        assert.match(error.message, /1200 mm/);
        plan = split;
        continue;
      }
      assertPartition(moved);
      assert.deepEqual(moveWall(moved, wall.b, wall.a, wall.at), split);
      plan = moved;
    }
    while (history.length) {
      const [prior, saved] = history.pop();
      assert.equal(JSON.stringify(prior), saved);
      plan = prior;
    }
    assert.deepEqual(plan, blank(18000, 14000));
  }
});
