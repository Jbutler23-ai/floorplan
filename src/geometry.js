(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PlanGeometry = factory();
})(typeof window === "object" ? window : globalThis, function () {
  "use strict";

  const MIN_SIDE = 1200;
  const MAX_SIDE = 60000;
  const MAX_ROOMS = 64;
  const MIN_DOOR = 600;
  const MAX_DOOR = 2000;
  const JAMB = 100;
  const kinds = new Set(["living", "kitchen", "bed", "bath", "work", "hall", "other"]);
  const planFields = ["version", "name", "width", "height", "rooms", "doors"];
  const roomFields = ["id", "name", "kind", "x", "y", "w", "h"];
  const doorFields = ["id", "a", "b", "center", "width"];

  function check(condition, message) {
    if (!condition) throw new Error(message);
  }

  function fields(record, keys, label) {
    const valid =
      record &&
      typeof record === "object" &&
      !Array.isArray(record) &&
      Object.keys(record).length === keys.length &&
      keys.every((key) => Object.prototype.hasOwnProperty.call(record, key));
    check(valid, label + " has missing or unexpected fields.");
  }

  function cleanName(value, label) {
    check(
      typeof value === "string" && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value),
      label + " must be a single line of text.",
    );
    const name = value.trim();
    check(name.length >= 1 && name.length <= 80, label + " must be 1 to 80 characters long.");
    return name;
  }

  function checkId(id, used) {
    check(
      typeof id === "string" && /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(id),
      "Use an ID of up to 48 letters, digits, hyphens or underscores starting with a letter.",
    );
    check(!used.has(id), "Each room and door needs a unique ID.");
    used.add(id);
  }

  function size(value) {
    return Number.isInteger(value) && value >= MIN_SIDE && value <= MAX_SIDE;
  }

  function distance(value) {
    return Number.isInteger(value) && value >= 0 && value <= MAX_SIDE;
  }

  function span(axis) {
    check(axis === "x" || axis === "y", "Choose a vertical or horizontal wall.");
    return axis === "x" ? "w" : "h";
  }

  // Return the positive-length intersection of two boundaries, ordered
  // left-to-right or top-to-bottom regardless of the order in the file.
  function sharedEdge(p, q) {
    const left = Math.max(p.x, q.x);
    const right = Math.min(p.x + p.w, q.x + q.w);
    const top = Math.max(p.y, q.y);
    const bottom = Math.min(p.y + p.h, q.y + q.h);
    check(left >= right || top >= bottom, "Rooms cannot overlap.");
    if (left === right && top < bottom) {
      const [a, b] = p.x < q.x ? [p.id, q.id] : [q.id, p.id];
      return { a, b, axis: "x", at: left, start: top, end: bottom };
    }
    if (top === bottom && left < right) {
      const [a, b] = p.y < q.y ? [p.id, q.id] : [q.id, p.id];
      return { a, b, axis: "y", at: top, start: left, end: right };
    }
    return null;
  }

  function connects(edge, a, b) {
    return (edge.a === a && edge.b === b) || (edge.a === b && edge.b === a);
  }

  function findEdge(edges, a, b) {
    const edge = edges.find((item) => connects(item, a, b));
    check(edge, "Choose two rooms that share a wall.");
    return edge;
  }

  function inspect(input) {
    fields(input, planFields, "The plan");
    check(input.version === 1, "Only version 1 plans are supported.");
    const name = cleanName(input.name, "The plan name");
    const { width, height } = input;
    check(size(width) && size(height), "Plan sides must be 1200 to 60000 mm in whole millimetres.");
    check(
      Array.isArray(input.rooms) && input.rooms.length > 0 && input.rooms.length <= MAX_ROOMS,
      "A plan needs 1 to 64 rooms.",
    );
    check(Array.isArray(input.doors), "The plan needs a list of doors.");

    const ids = new Set();
    const rooms = [];
    const edges = [];
    let area = 0;
    for (const record of input.rooms) {
      fields(record, roomFields, "A room");
      const { id, kind, x, y, w, h } = record;
      checkId(id, ids);
      check(kinds.has(kind), "Choose a supported room type.");
      check(size(w) && size(h), "Room sides must be 1200 to 60000 mm in whole millimetres.");
      check(distance(x) && distance(y), "Room positions must be whole millimetres inside the plan.");
      check(x + w <= width && y + h <= height, "Keep every room inside the plan.");
      const room = { id, name: cleanName(record.name, "The room name"), kind, x, y, w, h };
      for (const other of rooms) {
        const edge = sharedEdge(room, other);
        if (edge) edges.push(edge);
      }
      area += w * h;
      rooms.push(room);
    }
    // All rectangles are inside the plan and disjoint, so equality excludes gaps.
    check(area === width * height, "Rooms must cover the entire plan without gaps.");

    const doors = [];
    const groups = new Map();
    for (const record of input.doors) {
      fields(record, doorFields, "A door");
      const { id, a, b, center, width } = record;
      checkId(id, ids);
      const edge = findEdge(edges, a, b);
      check(
        Number.isInteger(width) && width >= MIN_DOOR && width <= MAX_DOOR,
        "Door widths must be 600 to 2000 mm in whole millimetres.",
      );
      check(distance(center), "Place the door centre inside the plan in whole millimetres.");
      check(
        center - width / 2 >= edge.start + JAMB && center + width / 2 <= edge.end - JAMB,
        "Leave at least 100 mm between a door opening and each end of its shared wall.",
      );
      const door = { id, a, b, center, width };
      if (!groups.has(edge)) groups.set(edge, []);
      groups.get(edge).push(door);
      doors.push(door);
    }
    for (const group of groups.values()) {
      group.sort((a, b) => a.center - b.center);
      for (let i = 1; i < group.length; i++) {
        const left = group[i - 1];
        const right = group[i];
        check(
          right.center - left.center >= (left.width + right.width) / 2 + JAMB,
          "Leave at least 100 mm between door openings.",
        );
      }
    }
    return { plan: { version: 1, name, width, height, rooms, doors }, edges };
  }

  function validate(input) {
    return inspect(input).plan;
  }

  function walls(input) {
    return inspect(input).edges;
  }

  function nextNumber(plan, prefix) {
    const ids = new Set([...plan.rooms, ...plan.doors].map((item) => item.id));
    let number = 1;
    while (ids.has(prefix + number)) number++;
    return number;
  }

  function moveWall(input, a, b, at) {
    const { plan, edges } = inspect(input);
    const wall = findEdge(edges, a, b);
    const axis = wall.axis;
    const dim = span(axis);
    check(distance(at), "Enter a wall position in whole millimetres inside the plan.");

    // A room side must stay straight. Follow all contacts on that same side.
    // At a four-way junction neither room continues, so traversal stops.
    const line = edges.filter((edge) => edge.axis === axis && edge.at === wall.at);
    const moving = new Set([wall.a, wall.b]);
    // The Set iterator also visits rooms added during traversal.
    for (const id of moving) {
      for (const edge of line) {
        if (edge.a === id) moving.add(edge.b);
        if (edge.b === id) moving.add(edge.a);
      }
    }
    const delta = at - wall.at;
    for (const room of plan.rooms) {
      if (!moving.has(room.id)) continue;
      if (room[axis] === wall.at) {
        room[axis] = at;
        room[dim] -= delta;
      } else {
        room[dim] += delta;
      }
      check(room[dim] >= MIN_SIDE, "Moving this wall would leave a room side under 1200 mm.");
    }
    return validate(plan);
  }

  function splitRoom(input, id, axis, at) {
    const { plan, edges } = inspect(input);
    const room = plan.rooms.find((item) => item.id === id);
    check(room, "Select a room to split.");
    check(plan.rooms.length < MAX_ROOMS, "A plan can have up to 64 rooms.");
    const dim = span(axis);
    const end = room[axis] + room[dim];
    check(distance(at), "Enter a split position in whole millimetres inside the plan.");
    check(
      at - room[axis] >= MIN_SIDE && end - at >= MIN_SIDE,
      "Leave at least 1200 mm on each side of the split.",
    );
    const number = nextNumber(plan, "r");
    const added = { ...room, id: "r" + number, name: "Room " + number, [axis]: at, [dim]: end - at };
    room[dim] = at - room[axis];
    plan.rooms.push(added);

    for (const door of plan.doors) {
      if (door.a !== id && door.b !== id) continue;
      const edge = findEdge(edges, door.a, door.b);
      // A parallel edge is on one outer side of the original room. A
      // perpendicular edge can be divided, but its door cannot straddle the cut.
      if (edge.axis !== axis) {
        check(
          Math.abs(door.center - at) >= door.width / 2 + JAMB,
          "Keep the split at least 100 mm from the door opening.",
        );
      }
      const onAdded = edge.axis === axis ? edge.a === id : door.center > at;
      if (onAdded) door[door.a === id ? "a" : "b"] = added.id;
    }
    return validate(plan);
  }

  function mergeRooms(input, keepId, removeId) {
    const { plan, edges } = inspect(input);
    const { axis } = findEdge(edges, keepId, removeId);
    const keep = plan.rooms.find((room) => room.id === keepId);
    const remove = plan.rooms.find((room) => room.id === removeId);
    const cross = axis === "x" ? "y" : "x";
    check(
      keep[cross] === remove[cross] && keep[span(cross)] === remove[span(cross)],
      "Only rooms that form a single rectangle can merge.",
    );
    keep[axis] = Math.min(keep[axis], remove[axis]);
    keep[span(axis)] += remove[span(axis)];
    plan.rooms = plan.rooms.filter((room) => room.id !== removeId);
    plan.doors = plan.doors.filter((door) => !connects(door, keepId, removeId));
    for (const door of plan.doors) {
      if (door.a === removeId) door.a = keepId;
      if (door.b === removeId) door.b = keepId;
    }
    return validate(plan);
  }

  function addDoor(input, a, b, center, width) {
    const plan = validate(input);
    const id = "d" + nextNumber(plan, "d");
    plan.doors.push({ id, a, b, center, width });
    return validate(plan);
  }

  return { validate, walls, moveWall, splitRoom, mergeRooms, addDoor };
});
