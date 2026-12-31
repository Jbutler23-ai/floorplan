# Floorplan

Open **index.html** in a recent desktop browser. Everything runs locally, including the example. You can also run `python3 -m http.server 8000 --bind 127.0.0.1` in this directory and open [localhost](http://127.0.0.1:8000).

Floorplan divides a rectangular footprint into rooms. A shared wall belongs to both sides. Moving it changes both room sizes while keeping the overall area fixed. Doors follow the wall. An edit that would leave a gap, overlap or cut through an opening is rejected in full.

## Try the shared wall

1. Choose **Open** and load [shared-wall.json](examples/shared-wall.json). West and East each have 20 m².
2. Select West and set its width to 5 m. West now has 25 m² and East has 15 m². The door stays on the divider and the total is still 40 m².
3. Try 7 m. That would leave East just 1 m wide. The editor keeps the previous plan.
4. Undo the resize. **New → Load example instead** returns to the six-room flat.

## Editing

- **New** starts with one room. Set the outer size here. Dragging an internal wall snaps the movement to 10 cm. Enter exact sizes in metres, down to 1 mm, in Room details. Width moves the right wall when possible and the left otherwise. Depth works the same way, starting at the bottom.
- **Split** draws a dividing wall where you click. Choose horizontal or vertical before placing it. The new room starts with the original room type.
- **Door** places a 90 cm opening. Return to Select to drag it along the wall or change its width and centre. The inspector measures from the left or top of the shared segment.
- **Join** combines the selected room and the next room you click if they form a rectangle. Doors between those rooms are removed.
- Use the hand tool to pan. Click the zoom percentage to fit the plan. Keyboard shortcuts are in the footer.

## Files

**Save** downloads editable JSON. **Open** reads a plan up to 1 MiB. **Export SVG** saves the whole drawing with the current furniture and dimensions settings. The browser keeps a single working draft if local storage is available. A browser profile or file path change can hide that draft. Save a copy before switching plans. The last 80 edits are undoable until reload.

## Development

Run `node --test` from this folder with Node 20 or newer. No package install is needed.

- [Geometry](src/geometry.js) validates a complete partition, derives the shared walls and applies edits. [Format and rules](docs/geometry.md) describes the invariants.
- [Editor](src/editor.js) handles units, precise resizing and history. [Rendering](src/render.js) draws the plan and exports SVG. [App](src/app.js) connects these parts to the browser.
- [Courtyard flat](examples/flat.json) is also embedded in [example.js](src/example.js) for offline use. A test checks that both copies agree.

## Limits

This is a single-floor sketch editor. Each room is rectangular. Walls are lines with no physical thickness. Area labels round to two decimal places. Furniture and swing arcs are illustrative and may overlap in tight layouts. There are no exterior entrances, windows, circulation checks, structural calculations or code compliance checks.

Nonrectangular footprints would need a different boundary model. Linked floors would need a way to carry constraints such as stair locations across edits. Those are separate problems from keeping the current partition intact.
