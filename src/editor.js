(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./geometry"));
  else root.PlanEditor = factory(root.PlanGeometry);
})(globalThis, function (geo) {
  "use strict";
  const kinds = {
    living: "Living",
    kitchen: "Kitchen",
    bed: "Bedroom",
    bath: "Bathroom",
    work: "Office",
    hall: "Hall",
    other: "Other",
  };

  function millimetres(text) {
    const value = String(text).trim();
    if (!/^(?:\d+|\d*\.\d{1,3})$/.test(value)) {
      throw new Error("Enter metres with up to three decimal places.");
    }
    return Math.round(Number(value) * 1000);
  }

  function create(name, width, height) {
    return geo.validate({
      name,
      width,
      height,
      version: 1,
      doors: [],
      rooms: [{ id: "r1", name: "Room 1", kind: "other", x: 0, y: 0, w: width, h: height }],
    });
  }

  function patch(plan, id, changes) {
    const edit = geo.validate(plan);
    const node = [...edit.rooms, ...edit.doors].find((n) => n.id === id);
    if (!node) throw new Error("Select an item first.");
    Object.assign(node, changes);
    return geo.validate(edit);
  }

  // Prefer moving the right or bottom edge, unless it's on the perimeter.
  function movable(plan, room, axis) {
    const adjacent = geo.walls(plan).filter((w) => w.axis === axis);
    return adjacent.find((w) => w.a === room.id) || adjacent.find((w) => w.b === room.id);
  }

  function resize(plan, id, axis, size) {
    const room = plan.rooms.find((r) => r.id === id);
    const wall = movable(plan, room, axis);
    if (!wall) throw new Error("The footprint is fixed. Split this room to add a wall.");
    const delta = size - room[axis === "x" ? "w" : "h"];
    return geo.moveWall(plan, wall.a, wall.b, wall.at + (wall.a === id ? delta : -delta));
  }

  function history(initial, limit = 80) {
    let current = geo.validate(initial);
    const previous = [],
      next = [];
    return {
      get plan() {
        return current;
      },
      get canUndo() {
        return previous.length > 0;
      },
      get canRedo() {
        return next.length > 0;
      },
      commit(input) {
        const value = geo.validate(input);
        if (JSON.stringify(current) === JSON.stringify(value)) return false;
        previous.push(current);
        if (previous.length > limit) previous.shift();
        current = value;
        next.length = 0;
        return true;
      },
      undo() {
        if (!previous.length) return false;
        next.push(current);
        current = previous.pop();
        return true;
      },
      redo() {
        if (!next.length) return false;
        previous.push(current);
        current = next.pop();
        return true;
      },
    };
  }
  return { kinds, millimetres, create, patch, movable, resize, history };
});
