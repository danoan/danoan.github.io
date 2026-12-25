"use strict";

const $ = (id) => document.getElementById(id);

// In the order of the keys of IMAGES (data.js)
const PARAMETERS = [
  { name: "Radius", group: "Step", values: ["5", "9"], about: "Disk used to measure the curvature" },
  { name: "Optimization band", group: "Step", values: ["1", "2", "5"], about: "How far from the outline a step can change the shape" },
  { name: "Neighborhood size", group: "Step", values: ["2", "4"], about: "Largest erosion and dilation tried in each step" },
  { name: "Length weight", group: "Choose", values: ["0", "0.001", "0.01", "0.1"], about: "Prefers shorter outlines" },
  { name: "Data weight", group: "Propose", values: ["0", "1", "5"], about: "Keeps the proposed shapes close to the image colors" },
  { name: "Data weight", group: "Choose", values: ["0", "1", "5"], about: "Prefers shapes close to the image colors" },
  { name: "Curvature weight", group: "Propose", values: ["0", "1", "5"], about: "Makes the proposed shapes smooth" },
  { name: "Curvature weight", group: "Choose", values: ["0", "1", "5"], about: "Prefers smooth outlines" },
];
const GROUPS = { Step: "Distances in pixels", Propose: "Weights to propose shapes", Choose: "Weights to choose the best shape" };
const EXAMPLES = [
  ["Balanced", "5 5 2 0.001 1 1 1 1"],
  ["Little smoothing", "5 2 2 0 0 0 1 0"],
  ["Smoothing only", "5 2 2 0.001 0 0 1 1"],
  ["Too smooth", "9 5 4 0 0 0 5 5"],
  ["Collapsed", "5 5 2 0.1 0 0 1 1"],
];

const uses = new Map(); // number of combinations with each image
for (const image of Object.values(IMAGES)) uses.set(image, (uses.get(image) || 0) + 1);

let current = EXAMPLES[0][1].split(" ");
let varied = 1; // parameter shown in the strip

const imageOf = (values) => IMAGES[values.join(" ")];
const file = (image) => `images/${image}.webp`;
const withValue = (i, value) => current.map((v, j) => (j === i ? value : v));

function element(tag, properties = {}, ...children) {
  const e = Object.assign(document.createElement(tag), properties);
  e.append(...children);
  return e;
}

/* Controls */

const inputs = PARAMETERS.map((p, i) => p.values.map((value) =>
  element("input", { type: "radio", name: `p${i}`, value, onchange: () => { varied = i; choose(withValue(i, value)); } })));

for (const [group, title] of Object.entries(GROUPS)) {
  const section = element("div", { className: "group" }, element("h2", { textContent: title }));
  PARAMETERS.forEach((p, i) => {
    if (p.group !== group) return;
    const values = element("div", { className: "values" },
      ...inputs[i].map((input) => element("label", {}, input, element("span", { textContent: input.value }))));
    values.setAttribute("role", "radiogroup");
    values.setAttribute("aria-label", `${p.name}, ${title.toLowerCase()}`);
    section.append(element("div", { className: "parameter" },
      element("div", {}, element("span", { className: "name", textContent: p.name }), element("span", { className: "meta", textContent: p.about })),
      values));
  });
  $("parameters").append(section);
}

const examples = EXAMPLES.map(([textContent, key]) =>
  element("button", { type: "button", textContent, onclick: () => choose(key.split(" ")) }));
$("examples").append(...examples);

PARAMETERS.forEach((p, i) => $("varied").append(new Option(p.group === "Step" ? p.name : `${p.name} (${p.group.toLowerCase()})`, i)));
$("varied").addEventListener("change", (event) => { varied = Number(event.target.value); showStrip(); });

/* Result */

function showStrip() {
  $("varied").value = varied;
  $("strip").replaceChildren(...PARAMETERS[varied].values.map((value) => {
    const image = imageOf(withValue(varied, value));
    const name = element("span", { className: "name", textContent: value });
    if (!image) return element("li", {}, element("div", { className: "none", textContent: "No result" }), name);

    const chosen = value === current[varied];
    const note = chosen ? "Chosen above" : image === imageOf(current) ? "Same result" : "";
    const button = element("button", { type: "button", onclick: () => {
      choose(withValue(varied, value));
      $("strip").querySelector("[aria-pressed=true]").focus({ preventScroll: true });
    } },
      element("img", { src: file(image), alt: "", width: 321, height: 481 }), name, element("span", { className: "meta", textContent: note }));
    button.setAttribute("aria-pressed", chosen);
    return element("li", {}, button);
  }));
}

function show() {
  const image = imageOf(current), others = uses.get(image) - 1;
  $("front").src = file(image);
  inputs.forEach((group, i) => group.forEach((input) => {
    input.checked = input.value === current[i];
    input.disabled = !imageOf(withValue(i, input.value));
    input.title = input.disabled ? "No result with the other values" : "";
  }));
  examples.forEach((button, i) => button.setAttribute("aria-pressed", EXAMPLES[i][1] === current.join(" ")));
  $("same").textContent = others === 0 ? "No other combination gives this result."
    : `${others} other ${others === 1 ? "combination gives" : "combinations give"} exactly this result.`;
  showStrip();
}

// The address has the chosen values, so that a result can be shared: #5,1,2,0,1,0,1,0
function choose(values) {
  current = values;
  history.replaceState(null, "", "#" + current.join(","));
  show();
}

function route() {
  const values = location.hash.slice(1).split(",");
  if (imageOf(values)) current = values;
  show();
}

/* Comparison */

$("cut").addEventListener("input", (event) => $("stage").style.setProperty("--cut", event.target.value + "%"));

function compare() {
  const input = $("against").querySelector(":checked");
  const name = input.parentElement.textContent.trim();
  $("back").src = input.value;
  $("back").alt = name;
  $("back-name").textContent = name;
}
$("against").addEventListener("change", compare);

window.addEventListener("hashchange", route);
compare();
route();
