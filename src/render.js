// SVG coordinates are display pixels. The floor model always stays in millimetres.
const PlanView = (() => {
  const palette = {
    living: ["#edf2fa", "#8faede"],
    kitchen: ["#f9eddc", "#dfaa67"],
    bed: ["#eeebf8", "#ad9add"],
    bath: ["#e1f1f5", "#80c5d8"],
    hall: ["#f4f2ef", "#c4b9ae"],
    work: ["#e5f2e9", "#82bd9f"],
    other: ["#f2f4f7", "#acb8c9"],
  };
  const esc = (s) =>
    String(s).replace(
      /[<>&"']/g,
      (c) =>
        ({
          "<": "&lt;",
          ">": "&gt;",
          "&": "&amp;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const area = (mm2) => (mm2 / 1e6).toFixed(2).replace(/\.?0+$/, "") + " m²";
  const metres = (v) => (v / 1000).toFixed(3).replace(/\.?0+$/, "");
  const links = (edge, d) => (edge.a === d.a && edge.b === d.b) || (edge.a === d.b && edge.b === d.a);
  function transform(plan, w, h, view) {
    const rim = view.dimensions ? 49 : 18;
    const scale = Math.max(
      0.0001,
      Math.min((w - 2 * rim) / plan.width, (h - 2 * rim) / plan.height) * view.zoom,
    );
    return {
      scale,
      x: (w - plan.width * scale) / 2 + view.dx,
      y: (h - plan.height * scale) / 2 + view.dy,
    };
  }
  const line = (x, y, a, b, attrs = "") => `<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" ${attrs}/>`;
  const rect = (x, y, w, h, r = 0, attrs = "") =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${attrs}/>`;
  function dimensions(length, text, vertical) {
    return `<g transform="${vertical ? "rotate(-90)" : ""}" stroke="#7d8b9d" stroke-width="1" fill="none">
      <path d="M0 -11V-34M${length} -11V-34M0 -26H${length}M-4 -22l8 -8M${length - 4} -22l8 -8"/>
      ${rect(length / 2 - 36, -36, 72, 20, 3, 'fill="#f6f8fa" stroke="none"')}
      <text x="${length / 2}" y="-22" font-size="12" font-weight="550" stroke="none" fill="#475769">${text} m</text>
    </g>`;
  }

  // Small drafting symbols suggest a room's use. They never affect measurements.
  function furniture(r, s) {
    const bw = r.w * s,
      bh = r.h * s;
    if (bw < 68 || bh < 63) return "";
    let shapes = "";
    function at(x, y, contents) {
      return `<g transform="translate(${x} ${y})">${contents}</g>`;
    }
    const table = rect(0, 0, 1100, 600, 170);
    const plant =
      '<circle r="300"/><path d="M-210 0Q-55 -150 0 0Q200 -145 210 0Q130 150 0 0Q-50 170 -210 0ZM0 0Q-160 -180 0 -220Q140 -200 0 0Q180 230 0 220Q-120 170 0 0"/>';
    const chair = rect(0, 0, 440, 420, 95) + rect(30, 335, 380, 80, 40);
    if (r.kind === "living" && r.w >= 5000 && r.h >= 2800) {
      const sofa =
        rect(0, 0, 2370, 880, 140) +
        rect(0, 0, 180, 850, 60) +
        rect(2190, 0, 180, 850, 60) +
        rect(180, 670, 2010, 200, 80) +
        rect(180, 0, 670, 660, 60) +
        rect(850, 0, 670, 660, 60) +
        rect(1520, 0, 670, 660, 60);
      shapes =
        at(430, r.h - 1170, sofa) +
        at(1050, r.h - 2200, table) +
        at(480, 610, plant) +
        at(
          r.w - 1900,
          r.h - 1740,
          rect(0, 0, 960, 1050, 170) + at(270, -415, chair) + at(270, 1050, chair),
        );
    } else if (r.kind === "bed" && r.w >= 3800 && r.h >= 3400) {
      const x = r.w - 1960;
      shapes =
        at(
          x,
          165,
          rect(0, 0, 1710, 2050, 65) +
            rect(105, 75, 710, 390, 110) +
            rect(895, 75, 710, 390, 110) +
            rect(0, 560, 1710, 1490, 50) +
            line(0, 760, 1710, 760),
        ) +
        at(x - 640, 165, rect(0, 0, 510, 510, 45) + '<circle cx="255" cy="255" r="150"/>') +
        at(150, r.h - 740, rect(0, 0, Math.min(r.w - 300, 2200), 610) + line(1100, 0, 1100, 610)) +
        at(r.w - 500, r.h - 500, plant);
    } else if (r.kind === "work" && r.w >= 2800 && r.h >= 2800) {
      shapes =
        at(
          220,
          200,
          rect(0, 0, 1760, 720, 40) +
            rect(530, 175, 700, 100, 20) +
            rect(630, 435, 500, 185, 28) +
            at(660, 715, chair),
        ) +
        at(r.w - 510, 520, plant) +
        at(170, r.h - 700, rect(0, 0, 1280, 540) + line(640, 0, 640, 540));
    } else if (r.kind === "kitchen" && r.w >= 3200 && r.h >= 3000) {
      shapes =
        at(
          170,
          160,
          rect(0, 0, r.w - 340, 650, 32) +
            rect(420, 80, 840, 490, 80) +
            rect(490, 130, 465, 385, 45) +
            rect(r.w - 1240, 75, 665, 510, 22) +
            [0, 1, 2, 3]
              .map(
                (i) =>
                  `<circle cx="${r.w - 1060 + (i % 2) * 300}" cy="${205 + Math.floor(i / 2) * 240}" r="92"/>`,
              )
              .join(""),
        ) +
        at(
          900,
          r.h - 1000,
          rect(0, 0, Math.min(2300, r.w - 1150), 720, 90) +
            at(300, -410, chair) +
            at(1250, -410, chair),
        );
    } else if (r.kind === "bath" && r.w >= 2100 && r.h >= 2800) {
      shapes =
        at(
          150,
          155,
          rect(0, 0, 1760, 825, 55) +
            rect(95, 85, 1570, 650, 310) +
            '<circle cx="260" cy="410" r="48"/>',
        ) +
        at(
          r.w - 860,
          r.h - 830,
          rect(0, 0, 735, 660, 55) + '<ellipse cx="365" cy="310" rx="275" ry="200"/>',
        );
    }
    if (!shapes) return "";
    return `<g transform="scale(${s})" fill="white" fill-opacity=".45" stroke="#4f647c" stroke-opacity=".47" stroke-width="${1 / s}" stroke-linejoin="round">${shapes}</g>`;
  }

  function draw(plan, w, h, view, selection, exporting = false) {
    const { scale: s, x, y } = transform(plan, w, h, view);
    const W = plan.width * s,
      H = plan.height * s;
    const edges = PlanGeometry.walls(plan);
    const out = [];
    const ink = "#303d4b",
      blue = "#205dd8";
    out.push(
      `<g font-family="Segoe UI,Arial,sans-serif" text-anchor="middle" transform="translate(${x} ${y})">`,
    );
    if (view.dimensions) {
      out.push(dimensions(W, metres(plan.width), false));
      out.push(`<g transform="translate(0 ${H})">${dimensions(H, metres(plan.height), true)}</g>`);
    }
    for (const r of plan.rooms) {
      const active = !exporting && r.id === selection;
      const rw = r.w * s,
        rh = r.h * s;
      const font = Math.min(16, Math.max(10, Math.min(rh * 0.23, rw * 0.13, s < 0.04 ? 12 : 16)));
      const maxLen = Math.floor((rw - 10) / (font * 0.61));
      const name = r.name.length > maxLen ? r.name.slice(0, Math.max(1, maxLen - 1)) + "…" : r.name;
      const base = palette[r.kind][0];
      const clr = active ? "#deebff" : base;
      out.push(
        `<g transform="translate(${r.x * s} ${r.y * s})">${rect(
          0,
          0,
          rw,
          rh,
          0,
          `fill="${clr}" ${exporting ? "" : 'data-room="' + r.id + '"'}`,
        )}<g pointer-events="none">`,
      );
      if (view.furniture && rh > 103 && rw > 95) out.push(furniture(r, s));
      if (rh > 20 && rw > 40) {
        const showArea = rh > 55 && rw > 62;
        const cy = rh / 2;
        const textStyle = `paint-order="stroke" stroke="${clr}" stroke-width="5" stroke-linejoin="round"`;
        out.push(
          `<text x="${rw / 2}" y="${cy + (showArea ? -2 : 4)}" font-size="${font}" font-weight="650" fill="${active ? blue : ink}" ${textStyle}>${esc(name)}</text>`,
        );
        if (showArea)
          out.push(
            `<text x="${rw / 2}" y="${cy + 15}" font-size="12" fill="#536479" ${textStyle}>${area(r.w * r.h)}</text>`,
          );
      }
      out.push("</g></g>");
    }
    const edgeLine = (e, attrs) =>
      e.axis === "x"
        ? line(e.at * s, e.start * s, e.at * s, e.end * s, attrs)
        : line(e.start * s, e.at * s, e.end * s, e.at * s, attrs);
    for (const e of edges) out.push(edgeLine(e, `stroke="${ink}" stroke-width="4"`));
    out.push(rect(0, 0, W, H, 0, `fill="none" stroke="${ink}" stroke-width="7"`));
    const room = plan.rooms.find((r) => r.id === selection);
    if (room && !exporting)
      out.push(
        rect(
          room.x * s + 3,
          room.y * s + 3,
          Math.max(0, room.w * s - 6),
          Math.max(0, room.h * s - 6),
          0,
          `stroke="${blue}" stroke-width="2" fill="none" pointer-events="none"`,
        ),
      );
    if (!exporting)
      edges.forEach((e, i) => {
        out.push(
          edgeLine(e, `stroke="transparent" stroke-width="14" data-wall="${i}" data-axis="${e.axis}"`),
        );
        if (room && (e.a === room.id || e.b === room.id) && e.end - e.start >= 800) {
          const a = e.axis === "x" ? e.at : (e.start + e.end) / 2,
            b = e.axis === "x" ? (e.start + e.end) / 2 : e.at;
          out.push(
            `<g transform="translate(${a * s} ${b * s}) rotate(${e.axis === "x" ? 0 : 90})" pointer-events="none">${rect(-4, -12, 8, 24, 4, 'stroke="white" stroke-width="1.5" fill="' + blue + '"')}<path d="M0 -6V6" stroke="white"/></g>`,
          );
        }
      });
    for (const d of plan.doors) {
      const e = edges.find((e) => links(e, d)),
        vertical = e.axis === "x";
      const start = (d.center - d.width / 2) * s,
        size = d.width * s;
      const transform = vertical
        ? `translate(${e.at * s} ${start}) matrix(0 1 1 0 0 0)`
        : `translate(${start} ${e.at * s})`;
      const color = !exporting && selection === d.id ? blue : "#566779";
      out.push(`<g transform="${transform}"><g pointer-events="none">
        ${rect(0, -5, size, 10, 0, 'fill="white"')}
        <path d="M0 -2V${-size}M0 0H${size}" fill="none" stroke="${color}" stroke-width="1.6"/>
        <path d="M0 ${-size}A${size} ${size} 0 0 1 ${size} 0" stroke="${color}" fill="none" stroke-width="1.2"/>
        </g>${exporting ? "" : rect(0, -size, size, size + 7, 2, `data-door="${d.id}" fill="${selection === d.id ? blue : "transparent"}" fill-opacity=".15"`)}</g>`);
    }
    out.push("</g>");
    return out.join("");
  }
  function exportSVG(plan, view) {
    const ratio = plan.width / plan.height;
    const w = Math.round(1500 * Math.min(1, ratio)) + 116,
      h = Math.round(1500 * Math.min(1, 1 / ratio)) + 116;
    const data = draw(plan, w, h, { ...view, zoom: 1, dx: 0, dy: 0 }, null, true);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><title>${esc(plan.name)}</title><rect width="100%" height="100%" fill="white"/>${data}</svg>`;
  }
  return { palette, esc, area, metres, transform, links, draw, exportSVG };
})();
