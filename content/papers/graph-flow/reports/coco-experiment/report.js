"use strict";

const $ = (id) => document.getElementById(id);
const byId = new Map(IMAGES.map((m) => [m.id, m]));
const gain = (m) => m.scores[1][2] - m.scores[0][2];
const fixed = (v) => v.toFixed(3);
const signed = (v) => (v < 0 ? "−" : "+") + fixed(Math.abs(v));

function element(tag, properties = {}, ...children) {
  const e = Object.assign(document.createElement(tag), properties);
  e.append(...children);
  return e;
}

function svg(tag, attributes = {}, ...children) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
  e.append(...children);
  return e;
}

/* Two images on top of each other, with a movable cut between them */

const LEFT = {
  gc: ["GrabCut", "gc-seg.webp"],
  coco: ["COCO annotation", "coco-annotation.webp"],
  nodata: ["Smoothing only", "corrected-seg-without-data.webp"],
};

function comparison(stage) {
  const back = element("img", { alt: "" });
  const front = element("img", { alt: "" });
  const left = element("span", { className: "tag left" });
  const range = element("input", { type: "range", min: 0, max: 100, step: 0.5 });
  range.setAttribute("aria-label", "Position of the cut between the two images");
  stage.append(
    element("div", { className: "layer" }, back),
    element("div", { className: "layer front" }, front),
    element("div", { className: "handle" }),
    left,
    element("span", { className: "tag right", textContent: "graph-flow" }),
    range
  );
  const cut = () => stage.style.setProperty("--cut", range.value + "%");
  range.addEventListener("input", cut);

  return {
    show(m, against = "gc") {
      const [name, file] = LEFT[against];
      left.textContent = name;
      back.src = `data/${m.id}/${file}`;
      back.alt = `Image ${m.id}, ${m.cat}: ${name}`;
      front.src = `data/${m.id}/corrected-seg-with-data.webp`;
      front.alt = `Image ${m.id}, ${m.cat}: outline corrected by graph-flow`;
      stage.style.aspectRatio = `${m.w} / ${m.h}`;
      stage.style.setProperty("--ratio", m.w / m.h);
    },
    // Shows the whole image or only the object, with the cut in the middle of the object
    frame(m, on) {
      const [x0, y0, x1, y1] = m.box;
      const scale = on ? Math.max(1, Math.min(6, 0.85 * m.w / (x1 - x0), 0.85 * m.h / (y1 - y0))) : 1;
      const shift = (middle) => Math.min(0, Math.max(1 - scale, 0.5 - middle * scale)) * 100;
      const x = (x0 + x1) / 2 / m.w, y = (y0 + y1) / 2 / m.h;
      back.style.transform = front.style.transform = `translate(${shift(x)}%, ${shift(y)}%) scale(${scale})`;
      range.value = x * scale * 100 + shift(x);
      cut();
    },
  };
}

const opening = comparison($("opening-stage"));
opening.show(byId.get(2592));
opening.frame(byId.get(2592), false);

/* Gallery */

const tools = $("tools").elements;
const ORDER = {
  id: (a, b) => a.id - b.id,
  gain: (a, b) => gain(b) - gain(a),
  loss: (a, b) => gain(a) - gain(b),
  best: (a, b) => b.scores[1][2] - a.scores[1][2],
  worst: (a, b) => a.scores[1][2] - b.scores[1][2],
};
let shown = [];

for (const group of [...new Set(IMAGES.map((m) => m.group))].sort()) {
  const n = IMAGES.filter((m) => m.group === group).length;
  tools.group.append(new Option(`${group[0].toUpperCase()}${group.slice(1)} (${n})`, group));
}

const cards = new Map(IMAGES.map((m) => [m.id, element("li", {},
  element("a", { href: `#${m.id}` },
    element("img", { src: `thumbnails/${m.id}.webp`, alt: "", loading: "lazy", width: 400, height: 300 }),
    element("span", { className: "name", textContent: m.cat }),
    element("span", { className: "meta" },
      element("span", { textContent: `${m.id}` }),
      element("span", { textContent: `${fixed(m.scores[1][2])} (${signed(gain(m))})`, title: "Score, and difference to GrabCut" }))))]));

function updateGallery() {
  const search = tools.search.value.trim().toLowerCase();
  shown = IMAGES
    .filter((m) => !tools.group.value || m.group === tools.group.value)
    .filter((m) => !search || String(m.id).startsWith(search) || m.cat.includes(search))
    .sort(ORDER[tools.order.value]);
  $("grid").replaceChildren(...shown.map((m) => cards.get(m.id)));
  $("empty").hidden = shown.length > 0;
  $("count").textContent = shown.length === 1 ? "1 image" : `${shown.length} images`;
  const visible = new Set(shown);
  for (const [m, dot] of dots) dot.classList.toggle("off", !visible.has(m));
}

/* Chart: score of GrabCut against score of graph-flow */

const dots = new Map();
{
  const size = 520, pad = { left: 46, right: 10, top: 10, bottom: 44 };
  const low = 0.65, high = 1;
  const x = (v) => pad.left + (v - low) / (high - low) * (size - pad.left - pad.right);
  const y = (v) => size - pad.bottom - (v - low) / (high - low) * (size - pad.top - pad.bottom);
  const label = (text, attributes) => svg("text", attributes, text);
  const chart = svg("svg", { viewBox: `0 0 ${size} ${size}`, role: "img", "aria-label": "Scatter plot of the score of graph-flow against the score of GrabCut. 121 of 211 images are above the diagonal." });
  for (const v of [0.7, 0.8, 0.9, 1]) {
    chart.append(
      svg("line", { class: "axis", x1: x(low), x2: x(high), y1: y(v), y2: y(v) }),
      svg("line", { class: "axis", x1: x(v), x2: x(v), y1: y(low), y2: y(high) }),
      label(v.toFixed(1), { x: x(v), y: y(low) + 18, "text-anchor": "middle" }),
      label(v.toFixed(1), { x: x(low) - 8, y: y(v) + 4, "text-anchor": "end" }));
  }
  chart.append(
    svg("line", { class: "even", x1: x(low), y1: y(low), x2: x(high), y2: y(high) }),
    label("Score of GrabCut", { x: x((low + high) / 2), y: size - 6, "text-anchor": "middle" }),
    label("Score of graph-flow", { x: 0, y: 0, "text-anchor": "middle", transform: `translate(12 ${y((low + high) / 2)}) rotate(-90)` }),
    label("graph-flow better", { x: x(0.665), y: y(0.975) }),
    label("GrabCut better", { x: x(0.985), y: y(0.668), "text-anchor": "end" }));
  for (const m of IMAGES) {
    const dot = svg("circle", { cx: x(m.scores[0][2]), cy: y(m.scores[1][2]), r: 5, class: gain(m) > 0 ? "" : "below" });
    dots.set(m, dot);
    chart.append(dot);
  }

  const hit = svg("rect", { class: "hit", x: pad.left, y: 0, width: size - pad.left, height: size - pad.bottom });
  const tip = element("div", { id: "tip", hidden: true });
  tip.style.display = "none";
  chart.append(hit);
  $("chart").append(chart, tip);

  let near = null;
  const point = (event) => {
    const box = chart.getBoundingClientRect(), k = size / box.width;
    const px = (event.clientX - box.left) * k, py = (event.clientY - box.top) * k;
    let best = 18, found = null;
    for (const [m, dot] of dots) {
      if (dot.classList.contains("off")) continue;
      const d = Math.hypot(dot.getAttribute("cx") - px, dot.getAttribute("cy") - py);
      if (d < best) [best, found] = [d, m];
    }
    if (near !== found) {
      if (near) dots.get(near).classList.remove("near");
      near = found;
      hit.classList.toggle("on", !!near);
      tip.style.display = near ? "" : "none";
      if (!near) return;
      dots.get(near).classList.add("near");
      tip.replaceChildren(
        element("img", { src: `thumbnails/${near.id}.webp`, alt: "" }),
        element("div", {},
          element("strong", { textContent: `${near.cat}, ${near.id}` }), element("br"),
          `graph-flow ${fixed(near.scores[1][2])}`, element("br"),
          `GrabCut ${fixed(near.scores[0][2])}`));
      const cx = dots.get(near).getAttribute("cx") / k, cy = dots.get(near).getAttribute("cy") / k;
      tip.style.left = Math.max(0, Math.min(box.width - tip.offsetWidth, cx - tip.offsetWidth - 14)) + "px";
      tip.style.top = Math.max(0, cy - tip.offsetHeight / 2) + "px";
    }
  };
  hit.addEventListener("pointermove", point);
  hit.addEventListener("pointerleave", () => {
    if (near) dots.get(near).classList.remove("near");
    near = null;
    tip.style.display = "none";
  });
  hit.addEventListener("click", (event) => {
    point(event);
    if (near) location.hash = near.id;
  });
}

$("tools").addEventListener("input", updateGallery);
$("tools").addEventListener("submit", (event) => event.preventDefault());
updateGallery();

/* Detail of an image. The address of an image is #<id>. */

const dialog = $("detail");
const detail = comparison($("detail-stage"));
let current = null;

function numbers(m) {
  const [gc, flow, alone] = m.scores;
  const row = (name, ...values) => element("tr", {},
    Object.assign(element("th", { textContent: name }), { scope: "row" }), ...values.map((v) => element("td", { textContent: v })));
  const head = element("tr", {}, element("th"), ...["GrabCut", "graph-flow", "Smoothing only"].map((t) => element("th", { textContent: t, scope: "col" })));
  $("numbers").replaceChildren(
    element("thead", {}, head),
    element("tbody", {},
      row("Score", fixed(gc[2]), fixed(flow[2]), fixed(alone[2])),
      row("Precision", fixed(gc[0]), fixed(flow[0]), fixed(alone[0])),
      row("Recall", fixed(gc[1]), fixed(flow[1]), fixed(alone[1])),
      row("Elastica", m.elastica[0].toFixed(1), m.elastica[1].toFixed(1), ""),
      row("Inflection points", m.inflections[0], m.inflections[1], "")));
}

// Called by data/<id>/profile.js
function showProfiles(id, profiles) {
  if (!current || current.id !== id) return;
  const w = 400, h = 110, left = 34;
  const y = (v) => h - 4 - v / (2 * Math.PI) * (h - 26);
  $("profiles").replaceChildren(...profiles.map((angles, k) => {
    const name = ["GrabCut", "graph-flow"][k];
    const plot = svg("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": `Direction of the outline of ${name}` });
    [["0°", 0], ["180°", Math.PI], ["360°", 2 * Math.PI]].forEach(([text, v]) => plot.append(
      svg("line", { class: "axis", x1: left, x2: w, y1: y(v), y2: y(v) }),
      svg("text", { x: left - 6, y: y(v) + 4, "text-anchor": "end" }, text)));
    const points = angles.map((a, i) => `${(left + i / (angles.length - 1) * (w - left)).toFixed(1)},${y(a).toFixed(1)}`);
    plot.append(svg("text", { x: left, y: 11 }, name), svg("polyline", { points: points.join(" ") }));
    return plot;
  }));
}

function open(m) {
  current = m;
  $("detail-title").textContent = `${m.cat}, image ${m.id}`;
  detail.show(m, $("against").querySelector(":checked").value);
  detail.frame(m, $("zoom").checked);
  numbers(m);
  $("profiles").replaceChildren();
  const script = element("script", { src: `data/${m.id}/profile.js` });
  script.addEventListener("load", () => script.remove());
  document.head.append(script);
  const i = shown.indexOf(m);
  $("previous").disabled = i <= 0;
  $("next").disabled = i < 0 || i === shown.length - 1;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function step(by) {
  const m = shown[shown.indexOf(current) + by];
  if (current && shown.includes(current) && m) location.replace(`#${m.id}`);
}

function route() {
  const m = byId.get(Number(location.hash.slice(1)));
  if (m) open(m);
  else if (dialog.open) dialog.close();
}

$("previous").addEventListener("click", () => step(-1));
$("next").addEventListener("click", () => step(1));
$("close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener("close", () => {
  current = null;
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
});
dialog.addEventListener("keydown", (event) => {
  if (event.target.matches("input")) return; // the arrows move the cut
  if (event.key === "ArrowLeft") step(-1);
  if (event.key === "ArrowRight") step(1);
});
$("against").addEventListener("change", (event) => detail.show(current, event.target.value));
$("zoom").addEventListener("change", (event) => detail.frame(current, event.target.checked));
window.addEventListener("hashchange", route);
route();
