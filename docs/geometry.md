# Plan geometry

[Two rooms](../examples/shared-wall.json) is a minimal example with a door. The origin is the top left of the plan. Coordinates increase to the right and down. All stored lengths and positions are whole millimetres. Walls have zero thickness. The area of a room in square metres is `w * h / 1000000`.

## Version 1 files

Each record requires exactly the fields listed here.

| Record | Fields |
| --- | --- |
| Plan | `version` (number 1), `name`, `width`, `height`, `rooms` array, `doors` array |
| Room | `id`, `name`, `kind`, top-left corner `x` and `y`, width `w`, height `h` |
| Door | `id`, room IDs `a` and `b` in either order, `center`, `width` |

- Each plan side measures 1200 to 60000 mm. One to 64 rectangular rooms tile the whole plan. Both room sides must measure at least 1200 mm.
- Names use one line and have a maximum length of 80 UTF-16 code units after trimming. Internal spaces are preserved. The room kinds are `living`, `kitchen`, `bed`, `bath`, `work`, `hall` and `other`.
- Room and door IDs share a namespace. Each ID starts with an ASCII letter and can contain up to 48 ASCII letters, digits, hyphens or underscores in total. New records get the first free positive number after `r` or `d`. A deleted ID can be reused.
- An opening is 600 to 2000 mm wide. Leave at least 100 mm at each end of its shared wall and between openings on the same wall. An odd width puts each edge of the opening halfway between whole millimetres. Validation uses those exact edges.

## Reading walls

The module exposes `window.PlanGeometry` in the browser and `module.exports` in Node. Start by calling `validate(plan)` on the parsed JSON. This returns a clean copy. A failed check throws an `Error` with a message for the editor. No operation changes the input.

`walls(plan)` returns one record per internal shared edge. Exterior boundaries and corners where two rooms meet at a single point are excluded. The axis gives the direction the wall can move.

| Wall | Fixed coordinate | Interval and door centre | Room order |
| --- | --- | --- | --- |
| Vertical | `axis: "x"`, x = `at` | y from `start` to `end` | `a` left, `b` right |
| Horizontal | `axis: "y"`, y = `at` | x from `start` to `end` | `a` above, `b` below |

All positions are absolute. For example, the bedroom and hall in [Courtyard flat](../examples/flat.json) share a vertical segment from y = 3600 to 5000. The door at `center: 4300` lies 700 mm below the start of that segment.

## Editing

Each edit returns a new validated plan. Save the previous plan for undo. For a wall drag, calculate every preview from the plan at the start of the drag.

- `moveWall(plan, a, b, at)` keeps room sides straight. It follows shared segments along the line when one room spans several neighbours. At a four-way crossing, the two halves can move independently. Doors travel with the wall and keep their coordinate along it. If a door would lose its clearance or neighbour, the move fails.
- `splitRoom(plan, id, axis, at)` keeps the old room on the left or top and appends the other part with the same kind. Existing doors follow the part they touch. A cut through an opening or its clearance fails.
- `mergeRooms(plan, keepId, removeId)` requires the union to form a rectangle. The first room keeps its name and kind. Doors on the removed wall disappear. Other doors stay in place and refer to the surviving room.
- `addDoor(plan, a, b, center, width)` appends an internal door. To change a door or delete it, edit a copy of the plan and call `validate` on the result.

Validation checks bounds and every room pair for overlap before comparing the sum of room areas with the plan area. With those checks in place, equal areas rule out gaps. No drawing grid or rounding tolerance is needed. The model allows rooms without entrances and makes no checks for circulation, accessibility or building code compliance.
