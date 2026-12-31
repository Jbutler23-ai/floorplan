"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const geo = PlanGeometry;
  const { millimetres: mm, patch, resize, movable, kinds } = PlanEditor;
  const { palette, esc, area, metres: m, links, transform } = PlanView;
  const storageKey = "floorplan.current.v1";
  const icons = {
    pencil: "M4 16L16 4l4 4L8 20l-5 1z M13 7l4 4",
    undo: "M9 5L3 11l6 6M4 11h10q7 0 7 8",
    redo: "M15 5l6 6-6 6M20 11H10q-7 0-7 8",
    plus: "M12 5v14M5 12h14",
    minus: "M5 12h14",
    close: "M6 6l12 12M18 6L6 18",
    folder: "M3 19V5h7l2 3h9v11zM4 11h16",
    save: "M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6",
    download: "M12 3v12M7 10l5 5 5-5M4 16v4h16v-4",
    cursor: "M4 3l16 8-7 2-3 8z",
    split: "M3 4h18v16H3zM12 4v16",
    door: "M4 3v18h16M4 3a17 17 0 0 1 16 17",
    join: "M3 4h18v16H3zM6 12h12M9 9l-3 3 3 3M15 9l3 3-3 3",
    hand: "M7 13V6a1.6 1.6 0 0 1 3.2 0v5-7a1.6 1.6 0 0 1 3.2 0v7-6a1.6 1.6 0 0 1 3.2 0v6-3a1.6 1.6 0 0 1 3.2 0v7c0 8-10 9-13 4L3 13q-1-3 2-2z",
    info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5M12 7.8v.2",
    keys: "M2 5h20v14H2zM6 9h1M11 9h1M16 9h1M6 12h1M11 12h1M16 12h1M8 15h8",
  };
  const icon = (key) =>
    `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
  document.querySelectorAll("[data-icon]").forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
  let store = PlanEditor.history(examplePlan);
  let storageStatus = "Example plan";
  try {
    const draft = localStorage.getItem(storageKey);
    if (draft) {
      store = PlanEditor.history(JSON.parse(draft));
      storageStatus = "Saved in this browser";
    }
  } catch {
    storageStatus = "Draft unavailable · use Save";
  }
  const canvas = $("drawing");
  const view = { zoom: 1, dx: 0, dy: 0, dimensions: true, furniture: true };
  let selected = store.plan.rooms.find((r) => r.kind === "living")?.id || store.plan.rooms[0].id;
  let mode = "select",
    axis = "x",
    drag = null,
    noticeTimer,
    space = false,
    action;
  const findRoom = (id) => store.plan.rooms.find((r) => r.id === id);
  const findDoor = (id) => store.plan.doors.find((d) => d.id === id);
  const snap = (v) => Math.round(v / 100) * 100;
  const status = {
    select: "Drag an interior wall to resize both rooms. Select a door to move it.",
    door: "Click a shared wall to place a door. Keep 10 cm clear on each side.",
    split: "Choose a direction, then click inside a room to split it. Press R to rotate.",
    join: "Click the adjoining room to join it with the selected one. Only rectangles can be joined.",
    pan: "Drag to pan. Click the zoom percentage to fit the drawing.",
  };
  function notify(text) {
    clearTimeout(noticeTimer);
    $("notice").textContent = text;
    $("notice").hidden = false;
    noticeTimer = setTimeout(() => {
      $("notice").hidden = true;
    }, 4200);
  }
  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(store.plan));
      storageStatus = "Saved in this browser";
    } catch {
      storageStatus = "Draft unavailable · use Save";
    }
  }
  function commit(plan, id = selected) {
    if (store.commit(plan)) persist();
    selected = id;
    mode = "select";
    $("notice").hidden = true;
    render();
  }
  function attempt(fn) {
    try {
      fn();
    } catch (error) {
      render();
      notify(error.message);
    }
  }
  function step(method) {
    const { width, height } = store.plan;
    if (store[method]()) {
      persist();
      mode = "select";
      if (width !== store.plan.width || height !== store.plan.height) fit();
      render();
    }
  }
  function fit() {
    Object.assign(view, { zoom: 1, dx: 0, dy: 0 });
  }
  function zoom(factor) {
    const before = view.zoom;
    view.zoom = Math.max(0.6, Math.min(4, view.zoom * factor));
    view.dx *= view.zoom / before;
    view.dy *= view.zoom / before;
    paint();
  }
  function paint(plan = store.plan) {
    const { width, height } = canvas.getBoundingClientRect();
    const frame = transform(plan, width, height, view);
    const length = [0.5, 1, 2, 5, 10, 20, 50].find((v) => v * 1000 * frame.scale >= 47) || 50;
    $("scale").style.width = length * 1000 * frame.scale + "px";
    $("scale").innerHTML = `<span>${length} m</span>`;
    $("fit").textContent = Math.round(view.zoom * 100) + "%";
    $("minus").disabled = view.zoom <= 0.6;
    $("plus").disabled = view.zoom >= 4;
    canvas.dataset.mode = space ? "pan" : mode;
    canvas.innerHTML = PlanView.draw(plan, width, height, view, selected);
  }

  const swatch = (r) => `<span class="swatch" style="background:${palette[r.kind][1]}"></span>`;
  const input = (label, id, value, locked = false) =>
    `<label class="field">${label}<input type="number" step="any" value="${m(value)}" id="${id}" ${locked ? "disabled" : ""}><span class="unit">m</span></label>`;
  const nameInput = (label, value) =>
    `<label class="field">${label}<input id="title" maxlength="80" value="${esc(value)}" required></label>`;
  function inspector() {
    const p = store.plan,
      r = findRoom(selected),
      d = findDoor(selected);
    const panel = $("inspector");
    if (mode === "split") {
      panel.innerHTML = `<div class="sub">Split a room</div><div class="pair">
      <button id="vertical" aria-pressed="${axis === "x"}">Vertical</button>
      <button id="horizontal" aria-pressed="${axis === "y"}">Horizontal</button></div>
      <p>Place a wall inside any room. Leave at least 1.2 m on each side.</p><button id="stop-mode">Cancel</button>`;
      $("vertical").onclick = () => {
        axis = "x";
        inspector();
      };
      $("horizontal").onclick = () => {
        axis = "y";
        inspector();
      };
    } else if (mode === "door" || mode === "join") {
      panel.innerHTML =
        mode === "door"
          ? '<div class="sub">Add a door</div><p>Pick a shared wall. New doors are 0.9 m wide. You can adjust the opening after placing it.</p>'
          : `<div class="sub">Join rooms</div><p>Choose a neighbor for <b>${esc(r.name)}</b>. Joining removes the wall and any doors between the two rooms.</p>`;
      panel.innerHTML += '<button id="stop-mode">Cancel</button>';
    } else if (d) {
      const edge = geo.walls(p).find((w) => links(w, d));
      const from = edge.axis === "x" ? "top" : "left";
      panel.innerHTML = `<div class="sub">Interior door</div><h2>${esc(findRoom(d.a).name)} / ${esc(findRoom(d.b).name)}</h2>
        <p>Measure to the centre of the door from the ${from} end of this shared wall.</p>
        <div class="pair">${input("Width", "door-width", d.width)}${input("Centre", "door-center", d.center - edge.start)}</div>
        <button id="remove">Remove door</button>`;
      $("door-width").onchange = (e) =>
        attempt(() => commit(patch(p, d.id, { width: mm(e.target.value) })));
      $("door-center").onchange = (e) =>
        attempt(() => commit(patch(p, d.id, { center: edge.start + mm(e.target.value) })));
      $("remove").onclick = () =>
        commit({ ...p, doors: p.doors.filter((item) => item.id !== d.id) }, d.a);
    } else {
      panel.innerHTML = `<div class="sub">Room details</div>
        <label class="ins-name">${swatch(r)}<input id="room-name" aria-label="Room name" value="${esc(r.name)}" maxlength="80">${icon("pencil")}</label>
        <label class="field">Room type<select id="kind">${Object.entries(kinds)
          .map(
            ([key, name]) =>
              `<option value="${key}" ${key === r.kind ? "selected" : ""}>${name}</option>`,
          )
          .join("")}</select></label>
        <div class="pair">${input("Width", "width", r.w, !movable(p, r, "x"))}${input("Depth", "depth", r.h, !movable(p, r, "y"))}</div>
        <div class="area-row">Room area<b id="room-area">${area(r.w * r.h)}</b></div>`;
      $("room-name").onchange = (e) => attempt(() => commit(patch(p, r.id, { name: e.target.value })));
      $("kind").onchange = (e) => attempt(() => commit(patch(p, r.id, { kind: e.target.value })));
      for (const [id, key] of [
        ["width", "x"],
        ["depth", "y"],
      ]) {
        $(id).onchange = (e) => attempt(() => commit(resize(p, r.id, key, mm(e.target.value))));
      }
    }
    if ($("stop-mode")) $("stop-mode").onclick = () => switchMode("select");
    panel.querySelectorAll("input").forEach(
      (field) =>
        (field.onkeydown = (e) => {
          if (e.key === "Enter") field.blur();
          if (e.key === "Escape") {
            field.value = field.defaultValue;
            field.blur();
          }
        }),
    );
  }

  function render() {
    const p = store.plan;
    if (!findRoom(selected) && !findDoor(selected)) selected = p.rooms[0].id;
    $("plan").textContent = p.name;
    document.title = p.name + " · Floorplan";
    $("save-state").textContent = storageStatus;
    $("undo").disabled = !store.canUndo;
    $("redo").disabled = !store.canRedo;
    $("tip").textContent = status[mode];
    document
      .querySelectorAll("[data-mode]:is(button)")
      .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    $("pan").setAttribute("aria-pressed", String(mode === "pan"));
    $("count").textContent = p.rooms.length;
    $("rooms").innerHTML = p.rooms
      .map(
        (r) => `<button data-id="${r.id}" aria-current="${selected === r.id}">
      ${swatch(r)}<span class="room-label">${esc(r.name)}</span><span class="right">${area(r.w * r.h)}</span></button>`,
      )
      .join("");
    $("total").textContent = area(p.width * p.height);
    inspector();
    paint();
  }
  function switchMode(next) {
    if (drag) return;
    if (next === "join" && !findRoom(selected)) selected = findDoor(selected).a;
    mode = next;
    $("notice").hidden = true;
    render();
  }
  function choose(id, pos) {
    const p = store.plan;
    if (mode === "join" && selected !== id) {
      attempt(() => commit(geo.mergeRooms(p, selected, id)));
    } else if (mode === "split" && pos) {
      attempt(() => {
        const plan = geo.splitRoom(p, id, axis, snap(pos[axis]));
        commit(plan, plan.rooms.at(-1).id);
      });
    } else if (mode !== "door") {
      selected = id;
      switchMode("select");
    }
  }
  function point(e) {
    const box = canvas.getBoundingClientRect(),
      frame = transform(store.plan, box.width, box.height, view);
    return {
      x: (e.clientX - box.left - frame.x) / frame.scale,
      y: (e.clientY - box.top - frame.y) / frame.scale,
    };
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (drag || (e.button !== 0 && e.button !== 1)) return;
    const pos = point(e),
      data = e.target.dataset,
      p = store.plan;
    if (mode === "pan" || space || e.button === 1) {
      drag = { pan: true, x: e.clientX - view.dx, y: e.clientY - view.dy };
    } else if (data.wall !== undefined) {
      const edge = geo.walls(p)[Number(data.wall)];
      if (mode === "door") {
        const center = snap(pos[edge.axis === "x" ? "y" : "x"]);
        attempt(() => {
          const plan = geo.addDoor(p, edge.a, edge.b, center, 900);
          commit(plan, plan.doors.at(-1).id);
        });
        return;
      }
      if (mode !== "select") return;
      drag = { edge, pos };
    } else if (data.door && mode === "select") {
      selected = data.door;
      const door = findDoor(selected);
      drag = { door, edge: geo.walls(p).find((w) => links(w, door)), pos };
      render();
    } else if (data.room) {
      choose(data.room, pos);
      return;
    } else return;
    drag.pointer = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) {
      if (mode !== "split") return;
      $("guide")?.remove();
      const r = findRoom(e.target.dataset.room);
      if (!r) return;
      const at = snap(point(e)[axis]);
      const dim = axis === "x" ? "w" : "h";
      const ok = at - r[axis] >= 1200 && r[axis] + r[dim] - at >= 1200;
      const { scale: s, x, y } = transform(store.plan, canvas.clientWidth, canvas.clientHeight, view);
      const a = x + (axis === "x" ? at : r.x) * s,
        b = y + (axis === "y" ? at : r.y) * s;
      canvas.insertAdjacentHTML(
        "beforeend",
        `<line id="guide" pointer-events="none" x1="${a}" y1="${b}" x2="${a + (axis === "y" ? r.w * s : 0)}" y2="${b + (axis === "x" ? r.h * s : 0)}" stroke="${ok ? "#205dd8" : "#d64747"}" stroke-width="2" stroke-dasharray="6 4"/>`,
      );
      return;
    }
    if (e.pointerId !== drag.pointer) return;
    if (drag.pan) {
      view.dx = e.clientX - drag.x;
      view.dy = e.clientY - drag.y;
      paint();
      return;
    }
    const { edge, door, pos } = drag;
    const key = door ? (edge.axis === "x" ? "y" : "x") : edge.axis;
    const delta = snap(point(e)[key] - pos[key]);
    if (delta === drag.delta) return;
    drag.delta = delta;
    try {
      drag.plan = door
        ? patch(store.plan, door.id, { center: door.center + delta })
        : geo.moveWall(store.plan, edge.a, edge.b, edge.at + delta);
      paint(drag.plan);
      const sides = drag.plan.rooms.filter((r) => r.id === edge.a || r.id === edge.b);
      $("tip").textContent = door
        ? "Door centre " + m(door.center + delta - edge.start) + " m from the wall end"
        : sides.map((r) => r.name + "  " + m(r.w) + " × " + m(r.h) + " m").join("     /     ");
      $("notice").hidden = true;
    } catch (error) {
      drag.plan = null;
      $("tip").textContent = status[mode];
      paint();
      notify(error.message);
    }
  });
  function release(apply) {
    if (!drag) return;
    const move = drag;
    drag = null;
    $("tip").textContent = status[mode];
    canvas.classList.remove("dragging");
    if (canvas.hasPointerCapture(move.pointer)) canvas.releasePointerCapture(move.pointer);
    if (apply && move.plan) commit(move.plan);
    else paint();
  }
  canvas.onpointerup = (e) => {
    if (e.pointerId === drag?.pointer) release(true);
  };
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    if (e.pointerId === drag?.pointer) release(false);
  };
  canvas.onpointerleave = () => $("guide")?.remove();
  $("rooms").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) choose(b.dataset.id);
  };
  $("modes").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) switchMode(b.dataset.mode);
  };
  $("pan").onclick = () => switchMode(mode === "pan" ? "select" : "pan");
  $("undo").onclick = () => step("undo");
  $("redo").onclick = () => step("redo");
  $("plus").onclick = () => zoom(1.25);
  $("minus").onclick = () => zoom(0.8);
  $("fit").onclick = () => {
    fit();
    paint();
  };
  $("dimensions").onchange = (e) => {
    view.dimensions = e.target.checked;
    paint();
  };
  $("show-furniture").onchange = (e) => {
    view.furniture = e.target.checked;
    paint();
  };

  function dialog(title, content, button, callback) {
    $("fields").innerHTML = content;
    $("problem").textContent = "";
    $("dialog-title").textContent = title;
    $("submit").textContent = button;
    $("cancel").hidden = !callback;
    action = callback;
    $("modal").showModal();
    $("title")?.select();
  }
  $("close").onclick = $("cancel").onclick = () => $("modal").close();
  $("dialog-form").onsubmit = (e) => {
    e.preventDefault();
    try {
      action?.();
      $("modal").close();
    } catch (error) {
      $("problem").textContent = error.message;
    }
  };
  $("rename").onclick = () =>
    dialog("Rename plan", nameInput("Plan name", store.plan.name), "Rename", () =>
      commit({ ...store.plan, name: $("title").value }),
    );
  $("new").onclick = () => {
    dialog(
      "New floor plan",
      nameInput("Plan name", "Untitled plan") +
        `<div class="pair">${input("Width", "fw", 10000)}${input("Depth", "fh", 8000)}</div>
      <p>Start with one room and use Split to add more. Save a copy of your current plan if you want to keep it.</p>
      <button type="button" id="example">Load example instead</button>`,
      "Create",
      () => {
        const plan = PlanEditor.create($("title").value, mm($("fw").value), mm($("fh").value));
        fit();
        commit(plan, "r1");
      },
    );
    $("example").onclick = () => {
      fit();
      commit(examplePlan, "r5");
      $("modal").close();
    };
  };
  $("help").onclick = () =>
    dialog(
      "Keyboard shortcuts",
      [
        ["V", "Select"],
        ["S", "Split a room"],
        ["R", "Rotate the split"],
        ["D", "Add a door"],
        ["J", "Join rooms"],
        ["Space + drag", "Pan"],
        ["0", "Fit drawing"],
        ["Ctrl + Z", "Undo"],
        ["Ctrl + Shift + Z", "Redo"],
        ["Esc", "Cancel"],
      ]
        .map(([key, title]) => `<p class="heading">${title}<kbd>${key}</kbd></p>`)
        .join(""),
      "Done",
    );
  function download(ext, type, text) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download =
      (store.plan.name.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 64) || "plan") + "." + ext;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  }
  $("save").onclick = () =>
    download("json", "application/json", JSON.stringify(store.plan, null, 2) + "\n");
  $("export").onclick = () => download("svg", "image/svg+xml", PlanView.exportSVG(store.plan, view));
  $("open").onclick = () => $("import").click();
  $("import").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 1048576) throw new Error("Choose a JSON plan under 1 MiB.");
      const plan = geo.validate(JSON.parse(await file.text()));
      fit();
      commit(plan, plan.rooms[0].id);
    } catch (error) {
      notify(error instanceof SyntaxError ? "This file isn't valid JSON." : error.message);
    }
  };
  document.addEventListener("keydown", (e) => {
    if ($("modal").open || e.target.matches("input,textarea,select,[contenteditable]")) return;
    if (e.key === "Escape") {
      release(false);
      switchMode("select");
      return;
    }
    if (drag) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === "z" || key === "y") {
        e.preventDefault();
        step(key === "y" || e.shiftKey ? "redo" : "undo");
      }
      if (key === "s") {
        e.preventDefault();
        $("save").click();
      }
      return;
    }
    if (e.altKey) return;
    if (key === " " && !e.target.matches("button")) {
      e.preventDefault();
      space = true;
      canvas.dataset.mode = "pan";
    }
    if (e.repeat) return;
    const tool = { v: "select", s: "split", d: "door", j: "join" }[key];
    if (tool) switchMode(tool);
    if (key === "r" && mode === "split") {
      axis = axis === "x" ? "y" : "x";
      render();
    }
    if (key === "0") $("fit").click();
    if (key === "delete") $("remove")?.click();
  });
  function clearSpace() {
    space = false;
    canvas.dataset.mode = mode;
  }
  window.addEventListener("keyup", (e) => {
    if (e.key === " ") clearSpace();
  });
  window.addEventListener("blur", () => {
    clearSpace();
    release(false);
  });
  new ResizeObserver(() => paint()).observe($("viewport"));
  render();
})();
