/* Midsem Radar pitch deck generator.
 *
 *   node build_deck.js          -> build/deck_static.pptx + build/anims.json
 *   python animate.py           -> ../MidsemRadar_Pitch.pptx (adds transitions + animations)
 *
 * Every animated element gets a unique objectName; anims.json says what each one does.
 * The radar motif is named "!!radar" on every slide so PowerPoint's Morph transition glides it
 * between positions and sizes.
 */
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const sharp = require("sharp");

const FE = path.resolve(__dirname, "../../frontend/node_modules");
const React = require(FE + "/react");
const { renderToStaticMarkup } = require(FE + "/react-dom/server");
const Lucide = require(FE + "/lucide-react");

const ASSETS = path.join(__dirname, "assets");
const BUILD = path.join(__dirname, "build");
fs.mkdirSync(BUILD, { recursive: true });
const metrics = JSON.parse(fs.readFileSync(path.join(__dirname, "../../models/metrics.json"), "utf8"));

// ------------------------------------------------------------------ palette & type
const BG = "0B0F17", CARD = "141A26", CARD2 = "1B2333", LINE = "2A3346";
const TEXT = "F2F4F8", MUTED = "9AA4B8", DIM = "6B7489";
const BLUE = "4C9AFF", ORANGE = "F26B3A", RED = "F25C5C", GREEN = "2BC48A", AMBER = "F5A524", VIOLET = "9B8CFF";
const FONT = "Segoe UI", LIGHT = "Segoe UI Light";
const W = 13.333, H = 7.5;

const THEME = {
  name: "Midsem Radar", headFontFace: FONT, bodyFontFace: FONT,
  colors: { dk1: BG, lt1: "FFFFFF", dk2: CARD, lt2: TEXT, accent1: BLUE, accent2: ORANGE, accent3: GREEN,
            accent4: AMBER, accent5: RED, accent6: VIOLET, hlink: BLUE, folHlink: VIOLET },
};

// ------------------------------------------------------------------ numbers from the real metrics
const M = metrics.model, RULE = metrics.rule_baseline, SAME = metrics.same_flag_budget;
const FAIR = metrics.fairness, SPLIT = metrics.split;
const pct = (x, d = 0) => (100 * x).toFixed(d);
const IMP = metrics.permutation_importance_auc_drop;
const nextImp = Math.max(...Object.entries(IMP).filter(([k]) => k !== "mid_pct").map(([, v]) => v));
const MID_X = Math.round(IMP.mid_pct / nextImp);
const N_TEST = SPLIT.n_test.toLocaleString("en-US");
const N_ALL = (SPLIT.n_train + SPLIT.n_test).toLocaleString("en-US");

// ------------------------------------------------------------------ image helpers
const b64 = (buf) => "image/png;base64," + buf.toString("base64");

async function svgPng(svg, w, h) {
  return sharp(Buffer.from(svg), { density: 300 }).resize(w, h).png().toBuffer();
}

async function radarPng() {
  const rings = [470, 360, 250, 140].map((r, i) =>
    `<circle cx="500" cy="500" r="${r}" fill="none" stroke="#${BLUE}" stroke-opacity="${0.55 - i * 0.07}" stroke-width="${i === 0 ? 5 : 3}"/>`).join("");
  const ticks = Array.from({ length: 36 }, (_, i) => {
    const a = (i * 10 * Math.PI) / 180, r1 = 470, r2 = i % 3 === 0 ? 448 : 458;
    return `<line x1="${500 + r1 * Math.cos(a)}" y1="${500 + r1 * Math.sin(a)}" x2="${500 + r2 * Math.cos(a)}" y2="${500 + r2 * Math.sin(a)}" stroke="#${BLUE}" stroke-opacity="0.6" stroke-width="3"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">
    <defs><radialGradient id="g" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#${BLUE}" stop-opacity="0.22"/><stop offset="100%" stop-color="#${BLUE}" stop-opacity="0.02"/></radialGradient></defs>
    <circle cx="500" cy="500" r="470" fill="url(#g)"/>${rings}${ticks}
    <line x1="30" y1="500" x2="970" y2="500" stroke="#${BLUE}" stroke-opacity="0.25" stroke-width="2"/>
    <line x1="500" y1="30" x2="500" y2="970" stroke="#${BLUE}" stroke-opacity="0.25" stroke-width="2"/>
    <circle cx="500" cy="500" r="9" fill="#${BLUE}"/></svg>`;
  return svgPng(svg, 1000, 1000);
}

async function sweepPng() {
  // a 50-degree wedge whose leading edge points east; it spins around the image centre
  const a2 = (-50 * Math.PI) / 180, r = 470;
  const x2 = 500 + r * Math.cos(a2), y2 = 500 + r * Math.sin(a2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">
    <defs><linearGradient id="s" x1="1" y1="0.55" x2="0.55" y2="0" gradientUnits="objectBoundingBox">
      <stop offset="0%" stop-color="#${BLUE}" stop-opacity="0.55"/><stop offset="100%" stop-color="#${BLUE}" stop-opacity="0"/></linearGradient></defs>
    <path d="M500,500 L970,500 A${r},${r} 0 0,0 ${x2},${y2} Z" fill="url(#s)"/>
    <line x1="500" y1="500" x2="970" y2="500" stroke="#9CC6FF" stroke-width="5" stroke-opacity="0.9"/></svg>`;
  return svgPng(svg, 1000, 1000);
}

async function glowPng(color = BLUE, alpha = 0.35) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><defs><radialGradient id="g">
    <stop offset="0%" stop-color="#${color}" stop-opacity="${alpha}"/><stop offset="100%" stop-color="#${color}" stop-opacity="0"/>
    </radialGradient></defs><rect width="800" height="800" fill="url(#g)"/></svg>`;
  return svgPng(svg, 800, 800);
}

async function icon(name, color = "#FFFFFF", px = 160) {
  const svg = renderToStaticMarkup(React.createElement(Lucide[name], { color, size: 64, strokeWidth: 2 }));
  return svgPng(svg, px, px);
}

/** Screenshot with rounded corners (sharp mask), returned with its pixel size. */
async function rounded(file, radius = 28) {
  const img = sharp(path.join(ASSETS, file));
  const { width, height } = await img.metadata();
  const mask = Buffer.from(`<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${radius}" ry="${radius}"/></svg>`);
  const buf = await img.composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  return { buf, width, height };
}

function fit(imgW, imgH, boxW, boxH) {
  const s = Math.min(boxW / imgW, boxH / imgH);
  return { w: imgW * s, h: imgH * s };
}

// ------------------------------------------------------------------ deck scaffolding
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.title = "Midsem Radar";
pres.subject = "Hack After Hours 2026 pitch, Team ByteMe";
pres.author = "Team ByteMe";
pres.company = "Team ByteMe";
pres.theme = { headFontFace: FONT, bodyFontFace: FONT };

pres.defineSlideMaster({
  title: "HERO",
  background: { color: BG },
  objects: [],
});
pres.defineSlideMaster({
  title: "DARK",
  background: { color: BG },
  objects: [
    { text: { text: "Midsem Radar  ·  Team ByteMe  ·  Hack After Hours 2026",
              options: { x: 0.6, y: 7.02, w: 7, h: 0.3, fontSize: 10, color: DIM, fontFace: FONT, margin: 0 } } },
  ],
  slideNumber: { x: 12.1, y: 7.02, w: 0.65, h: 0.3, fontSize: 10, color: DIM, fontFace: FONT, align: "right" },
});

const ANIMS = {};      // slideNo -> { transition, anims: [] }
let slideNo = 0;
let cur = null;

function newSlide(master, section, transition) {
  slideNo += 1;
  if (section) pres.addSection({ title: section });
  cur = pres.addSlide({ masterName: master, sectionTitle: currentSection(section) });
  ANIMS[slideNo] = { transition, anims: [] };
  return cur;
}
let _section = null;
function currentSection(s) { if (s) _section = s; return _section; }

/** Register an animation for the element named `name` on the current slide. */
function anim(name, fx, delay = 0, dur = 500, extra = {}) {
  ANIMS[slideNo].anims.push({ name, fx, delay, dur, ...extra });
}

let _n = 0;
const nm = (key) => `s${slideNo}_${key}_${++_n}`;

function text(t, opts, a) {
  const name = opts.objectName || nm("txt");
  cur.addText(t, { fontFace: FONT, color: TEXT, margin: 0, valign: "top", isTextBox: true, ...opts, objectName: name });
  if (a) anim(name, ...a);
  return name;
}

function shape(type, opts, a) {
  const name = opts.objectName || nm("shp");
  cur.addShape(type, { ...opts, objectName: name });
  if (a) anim(name, ...a);
  return name;
}

function image(buf, opts, a) {
  const name = opts.objectName || nm("img");
  cur.addImage({ data: b64(buf), ...opts, objectName: name });
  if (a) anim(name, ...a);
  return name;
}

const shadow = () => ({ type: "outer", blur: 14, offset: 4, angle: 90, color: "000000", opacity: 0.45 });

function card(x, y, w, h, a, fill = CARD) {
  return shape(pres.ShapeType.roundRect, {
    x, y, w, h, rectRadius: 0.12, fill: { color: fill }, line: { color: LINE, width: 0.75 }, shadow: shadow(),
  }, a);
}

function chip(t, x, y, w, color, a, opts = {}) {
  return text(t, {
    x, y, w, h: 0.38, shape: pres.ShapeType.roundRect, rectRadius: 0.19, fill: { color: CARD2 },
    line: { color: LINE, width: 0.75 }, fontSize: 12, bold: true, color, align: "center", valign: "middle",
    margin: [0, 6, 0, 6], ...opts,
  }, a);
}

function title(t, a = ["float", 100, 600]) {
  return text(t, { x: 0.6, y: 0.45, w: 11.4, h: 0.85, fontSize: 34, bold: true, color: TEXT, valign: "middle", fit: "shrink" }, a);
}

function kicker(t, color = BLUE, a = ["fade", 0, 400]) {
  return text(t.toUpperCase(), { x: 0.6, y: 0.22, w: 11, h: 0.3, fontSize: 12, bold: true, color, charSpacing: 2 }, a);
}

function iconCircle(buf, x, y, d, color, a) {
  const c = shape(pres.ShapeType.ellipse, { x, y, w: d, h: d, fill: { color } }, a);
  const pad = d * 0.24;
  const i = image(buf, { x: x + pad, y: y + pad, w: d - 2 * pad, h: d - 2 * pad }, a);
  return [c, i];
}

let RADAR, SWEEP, GLOW, GLOW_O;
function radar(x, y, size, transparency = 0) {
  cur.addImage({ data: b64(RADAR), x, y, w: size, h: size, transparency, objectName: "!!radar" });
}

function notes(s) { cur.addNotes(s.trim().replace(/^ +/gm, "")); }

// ------------------------------------------------------------------ slides
async function build() {
  RADAR = await radarPng();
  SWEEP = await sweepPng();
  GLOW = await glowPng(BLUE, 0.38);
  GLOW_O = await glowPng(ORANGE, 0.22);
  const I = {};
  for (const n of ["Eye", "HelpCircle", "CalendarClock", "Radar", "PhoneCall", "Wrench", "ShieldCheck",
                   "MessageCircle", "Layers", "Lock", "LayoutDashboard", "BrainCircuit", "Target",
                   "GraduationCap", "Mail", "Sparkles", "Database", "Server", "Rocket", "School",
                   "LineChart", "Users", "Activity"]) I[n] = await icon(n);

  // ================================================================ 1. Title
  newSlide("HERO", "Problem", { type: "fade", thruBlk: true });
  image(GLOW, { x: 5.6, y: -1.4, w: 9.2, h: 9.2 }, ["fade", 0, 1200]);
  radar(7.25, 0.55, 6.4);
  anim("!!radar", "zoom", 100, 900);
  image(SWEEP, { x: 7.25, y: 0.55, w: 6.4, h: 6.4, objectName: "!!sweep" }, ["fade", 700, 500]);
  anim("!!sweep", "spin", 700, 4000, { repeat: "indefinite" });
  // blips: students the radar has picked up
  [[9.15, 2.0, RED, 1300], [11.6, 2.75, ORANGE, 1550], [10.3, 4.55, AMBER, 1800], [8.6, 4.2, GREEN, 2050]].forEach(([x, y, c, d]) => {
    shape(pres.ShapeType.ellipse, { x, y, w: 0.22, h: 0.22, fill: { color: c }, line: { color: BG, width: 2 } }, ["zoom", d, 350]);
  });
  text("HACK AFTER HOURS 2026  ·  EDTECH TRACK", { x: 0.75, y: 1.55, w: 6.4, h: 0.35, fontSize: 13, bold: true, color: BLUE, charSpacing: 3 }, ["fade", 300, 500]);
  text("Midsem Radar", { x: 0.7, y: 1.95, w: 7.2, h: 1.3, fontSize: 66, bold: true, color: TEXT }, ["float", 450, 700]);
  text([
    { text: "Early-warning systems tell universities ", options: { color: MUTED } },
    { text: "who", options: { color: TEXT, bold: true } },
    { text: " is struggling. We read the midsem, find out ", options: { color: MUTED } },
    { text: "why", options: { color: ORANGE, bold: true } },
    { text: ", and fix the weeks that are left.", options: { color: MUTED } },
  ], { x: 0.75, y: 3.35, w: 6.3, h: 1.4, fontSize: 21, lineSpacingMultiple: 1.15 }, ["float", 750, 700]);
  chip("Team ByteMe", 0.75, 5.15, 1.75, TEXT, ["zoom", 1100, 400]);
  chip("Nabeel  ·  Vishal", 2.65, 5.15, 2.1, MUTED, ["zoom", 1250, 400], { bold: false });
  notes(`[0:00 – 0:15] PRESENTER 1
  "Hi, we're Team ByteMe, and this is Midsem Radar."
  (Let the radar sweep run for a beat.)
  "Early-warning systems tell universities WHO is struggling. We read the midsem, find out WHY, and fix the weeks that are left."
  → click`);

  // ================================================================ 2. Hook
  newSlide("DARK", null, { type: "morph" });
  radar(10.3, 3.9, 4.6, 55);
  kicker("Semester I 2026-27 · BITS Pilani Dubai · from the official handouts", ORANGE);
  text([{ text: "4 midsems. ", options: { color: TEXT } }, { text: "5 days.", options: { color: ORANGE } }],
    { x: 0.6, y: 0.75, w: 11, h: 1.5, fontSize: 80, bold: true }, ["fly", 200, 700]);
  const days = [["MON 19 OCT", "CS F351", "Theory of Computation", "30%"], ["WED 21 OCT", "CS F342", "Computer Architecture", "25%"],
                ["THU 22 OCT", "CS F372", "Operating Systems", "25%"], ["FRI 23 OCT", "MGTS F211", "Principles of Management", "30%"]];
  days.forEach(([d, code, name, wgt], i) => {
    const x = 0.6 + i * 2.55, y = 2.65, d0 = 800 + i * 220;
    card(x, y, 2.35, 2.05, ["rise", d0, 500]);
    text(d, { x: x + 0.25, y: y + 0.22, w: 1.9, h: 0.3, fontSize: 12, bold: true, color: ORANGE, charSpacing: 1 }, ["rise", d0, 500]);
    text(code, { x: x + 0.25, y: y + 0.55, w: 1.9, h: 0.5, fontSize: 24, bold: true, color: TEXT }, ["rise", d0, 500]);
    text(name, { x: x + 0.25, y: y + 1.05, w: 1.95, h: 0.4, fontSize: 12, color: MUTED }, ["rise", d0, 500]);
    text(`Midsem · ${wgt} of grade`, { x: x + 0.25, y: y + 1.5, w: 1.95, h: 0.3, fontSize: 12, color: TEXT }, ["rise", d0, 500]);
  });
  text([
    { text: "Then the compres: ", options: { color: MUTED } },
    { text: "4 in 9 days", options: { color: RED, bold: true } },
    { text: " (16–24 Dec).  And each professor only ever sees their own course.", options: { color: MUTED } },
  ], { x: 0.6, y: 5.15, w: 9.6, h: 0.9, fontSize: 20 }, ["float", 1900, 600]);
  notes(`[0:15 – 0:40] PRESENTER 1
  "Quick show of hands: who here has had three evaluations in one week?"
  (pause, hands go up)
  "This is real, from our own 2026-27 handouts: four midsems in five days, 19 to 23 October. And the compres? Four in nine days in December."
  "And here's the thing: each professor only ever sees their own course. Nobody sees the whole week."
  → click`);

  // ================================================================ 3. Problem
  newSlide("DARK", null, { type: "morph" });
  radar(11.0, -1.3, 3.6, 70);
  kicker("The problem");
  title("Students fall behind quietly. Nobody sees it.");
  const probs = [
    ["Eye", BLUE, "Each professor sees one course", "A student can look fine in every single course and still be drowning in all four at once."],
    ["HelpCircle", ORANGE, "Alerts say who, never why", "Early-warning tools flag a name. Overload, a topic gap, illness and family each need very different help."],
    ["CalendarClock", RED, "Too early means no signal", "Before the midsem only a quiz or two is graded, so any prediction is a guess. Act too late and the compre is lost."],
  ];
  probs.forEach(([ic, col, h, body], i) => {
    const x = 0.6 + i * 4.1, y = 1.85, d0 = 500 + i * 300;
    card(x, y, 3.8, 4.4, ["rise", d0, 550]);
    iconCircle(I[ic], x + 0.35, y + 0.4, 0.95, col, ["zoom", d0 + 150, 400]);
    text(h, { x: x + 0.35, y: y + 1.6, w: 3.15, h: 0.95, fontSize: 21, bold: true }, ["rise", d0 + 150, 500]);
    text(body, { x: x + 0.35, y: y + 2.6, w: 3.15, h: 1.6, fontSize: 15, color: MUTED, lineSpacingMultiple: 1.15 }, ["rise", d0 + 250, 500]);
  });
  notes(`[0:40 – 1:05] PRESENTER 1
  "Students fall behind quietly: a few missed classes, a weak quiz, a late submission."
  "Three problems: one, every professor sees just their course. Two, existing alert tools say WHO is at risk, never WHY, and overload needs very different help from a topic gap or a family problem. Three, timing. Before the midsem there's nothing graded worth predicting from."
  → click`);

  // ================================================================ 4. Why after the midsem
  newSlide("DARK", null, { type: "morph" });
  radar(-1.6, 4.4, 4.2, 70);
  kicker("The moment that matters");
  title("After the midsem: real signal, still time to act");
  const start = new Date("2026-08-25"), end = new Date("2026-12-26");
  const span = (end - start) / 864e5;
  const X0 = 0.9, XW = 11.5, LY = 3.15;
  const xd = (iso) => X0 + ((new Date(iso) - start) / 864e5 / span) * XW;
  shape(pres.ShapeType.rect, { x: X0, y: LY, w: XW, h: 0.06, fill: { color: LINE } }, ["wipe", 300, 900]);
  text("25 Aug", { x: X0 - 0.4, y: LY - 0.45, w: 0.8, h: 0.3, fontSize: 11, color: DIM, align: "center" }, ["fade", 300, 400]);
  text("24 Dec", { x: X0 + XW - 0.4, y: LY - 0.45, w: 0.8, h: 0.3, fontSize: 11, color: DIM, align: "center" }, ["fade", 300, 400]);
  const evts = [
    ["2026-10-03", "2026-10-08", "Quizzes", MUTED, 900],
    ["2026-10-19", "2026-10-23", "4 midsems", ORANGE, 1100],
    ["2026-11-12", "2026-11-21", "3 quizzes", AMBER, 1700],
    ["2026-12-16", "2026-12-24", "4 compres", RED, 1900],
  ];
  evts.forEach(([a, b, label, col, d]) => {
    const x1 = xd(a), x2 = Math.max(xd(b), x1 + 0.18);
    shape(pres.ShapeType.roundRect, { x: x1, y: LY - 0.12, w: x2 - x1, h: 0.3, rectRadius: 0.15, fill: { color: col } }, ["zoom", d, 400]);
    text(label, { x: (x1 + x2) / 2 - 0.9, y: LY + 0.3, w: 1.8, h: 0.35, fontSize: 13, bold: true, color: col, align: "center" }, ["fade", d + 100, 400]);
  });
  // "today" pin
  const xt = xd("2026-11-02");
  shape(pres.ShapeType.rect, { x: xt - 0.015, y: LY - 1.05, w: 0.03, h: 1.05, fill: { color: BLUE } }, ["fly_down", 1350, 500]);
  text("2 Nov · Midsem Radar runs", { x: xt - 1.5, y: LY - 1.5, w: 3.0, h: 0.42, shape: pres.ShapeType.roundRect, rectRadius: 0.21,
    fill: { color: BLUE }, fontSize: 14, bold: true, color: "FFFFFF", align: "center", valign: "middle" }, ["fly_down", 1350, 500]);
  const stats = [
    ["35%", "of the grade is decided once the midsem is in", BLUE],
    ["65%", "is still open: quizzes, labs and the compre", GREEN],
    [`${MID_X}×`, "the predictive weight of the midsem vs any other signal (OULAD)", ORANGE],
  ];
  stats.forEach(([big, small, col], i) => {
    const x = 0.6 + i * 4.1, d0 = 2200 + i * 250;
    text(big, { x, y: 4.35, w: 3.8, h: 1.2, fontSize: 60, fontFace: LIGHT, color: col }, ["rise", d0, 550]);
    text(small, { x, y: 5.5, w: 3.6, h: 0.9, fontSize: 15, color: MUTED }, ["rise", d0 + 100, 500]);
  });
  notes(`[1:05 – 1:25] PRESENTER 1
  "So WHEN should you act? Not before the midsem: there's nothing to go on. Right after it."
  "By 2 November, about 35% of the grade is decided, and 65% is still open. And in the data we trained on, the midsem is by far the strongest signal: about ${MID_X} times any other feature."
  "That's the moment Midsem Radar is built for."
  → click`);

  // ================================================================ 5. Solution
  newSlide("DARK", "Solution and demo", { type: "flythrough" });
  radar(11.4, 5.4, 2.4, 60);
  kicker("Our solution");
  title("Find who. Ask why. Fix the weeks that are left.");
  const cols = [
    ["1", "FIND WHO", BLUE, "Radar", ["Risk of a poor final result, per student", "Reasons from midsem marks by topic", "What-if simulator, live on the real model"]],
    ["2", "ASK WHY", ORANGE, "PhoneCall", ["One-click AI phone check-in", "Voice agent finds the real reason", "Routed to a TA, tutor or counsellor"]],
    ["3", "FIX THE WEEKS LEFT", GREEN, "Wrench", ["Clash detector across all courses", "Compre Marks at Stake + grade forecaster", "Self-Advocate email + Radar Assistant chat"]],
  ];
  cols.forEach(([n, h, col, ic, items], i) => {
    const x = 0.6 + i * 4.15, y = 1.75, d0 = 450 + i * 450;
    card(x, y, 3.75, 4.75, ["rise", d0, 550]);
    iconCircle(I[ic], x + 0.35, y + 0.4, 0.95, col, ["zoom", d0 + 150, 400]);
    text(`${n}  ${h}`, { x: x + 0.35, y: y + 1.55, w: 3.2, h: 0.45, fontSize: 18, bold: true, color: col, charSpacing: 1 }, ["rise", d0 + 150, 500]);
    text(items.map((t, k) => ({ text: t, options: { bullet: { indent: 16 }, breakLine: k < items.length - 1 } })),
      { x: x + 0.35, y: y + 2.15, w: 3.15, h: 2.4, fontSize: 15, color: TEXT, paraSpaceAfter: 10 }, ["rise", d0 + 250, 500]);
    if (i < 2) shape(pres.ShapeType.chevron, { x: x + 3.82, y: y + 2.1, w: 0.26, h: 0.45, fill: { color: LINE } }, ["fade", d0 + 400, 300]);
  });
  notes(`[1:25 – 1:40] PRESENTER 2
  "Midsem Radar does three things. It finds WHO, with a risk score and plain-English reasons. It asks WHY, with a real phone call. And it fixes the weeks that are left."
  "Let me show you."
  → SWITCH TO THE LIVE APP (slides 6–10 are the backup if anything misbehaves).`);

  // ================================================================ 6. Demo: professor dashboard
  newSlide("DARK", null, { type: "gallery" });
  kicker("Demo · the professor's Monday morning");
  title("Six flags, and every flag explains itself");
  const dash = await rounded("dashboard.png", 30);
  let f = fit(dash.width, dash.height, 8.4, 5.25);
  card(0.6 - 0.06, 1.55 - 0.06, f.w + 0.12, f.h + 0.12, ["zoom", 300, 700], CARD2);
  image(dash.buf, { x: 0.6, y: 1.55, w: f.w, h: f.h }, ["zoom", 300, 700]);
  const calls = [
    ["1", "Heavy window ahead", "4 compres in 9 days, spotted across all four courses", ORANGE],
    ["2", "Ranked by risk", "Probability of a poor final result, from the model", RED],
    ["3", "Reasons, not labels", "Midsem marks by topic, attendance trend, missed work", BLUE],
  ];
  calls.forEach(([n, h, body, col], i) => {
    const x = 9.35, y = 1.65 + i * 1.7, d0 = 1100 + i * 350;
    shape(pres.ShapeType.ellipse, { x, y, w: 0.5, h: 0.5, fill: { color: col } }, ["zoom", d0, 350]);
    text(n, { x, y, w: 0.5, h: 0.5, fontSize: 16, bold: true, color: "FFFFFF", align: "center", valign: "middle" }, ["zoom", d0, 350]);
    text(h, { x: x + 0.7, y: y - 0.02, w: 3.0, h: 0.45, fontSize: 18, bold: true }, ["rise", d0 + 100, 450]);
    text(body, { x: x + 0.7, y: y + 0.45, w: 3.0, h: 0.95, fontSize: 14, color: MUTED }, ["rise", d0 + 180, 450]);
  });
  notes(`[DEMO 0:00 – 0:25] PRESENTER 2 (live app; this slide is the backup)
  "This is the professor's view for Computer Architecture on 2 November, right after the midsems."
  "Top: the next heavy window, across ALL four courses: four compres in nine days. 100% of the class sits all four."
  "Below, six students need attention, ranked by the risk of a poor final result. And every flag explains itself: midsem marks, attendance trend, missed work."
  "Let's open Aisha."`);

  // ================================================================ 7. Demo: Aisha + what-if
  newSlide("DARK", null, { type: "morph" });
  radar(11.9, -0.9, 2.4, 65);
  kicker("Demo · open a student");
  title("Aisha: 78% risk, and a way out");
  const rs = await rounded("student_reasons.png", 26);
  f = fit(rs.width, rs.height, 6.1, 5.25);
  image(rs.buf, { x: 0.6, y: 1.55, w: f.w, h: f.h }, ["float", 300, 650]);
  const wi = await rounded("whatif.png", 26);
  const f2 = fit(wi.width, wi.height, 3.9, 5.25);
  const wx = 0.6 + f.w + 0.35;
  image(wi.buf, { x: wx, y: 1.55, w: f2.w, h: f2.h }, ["float", 700, 650]);
  const px = wx + f2.w + 0.3;
  text("78%", { x: px, y: 1.8, w: 2.2, h: 0.95, fontSize: 54, fontFace: LIGHT, color: RED }, ["zoom", 1300, 450]);
  shape(pres.ShapeType.downArrow, { x: px + 0.6, y: 2.8, w: 0.5, h: 0.65, fill: { color: LINE } }, ["fly_down", 1650, 400]);
  text("59%", { x: px, y: 3.5, w: 2.2, h: 0.95, fontSize: 54, fontFace: LIGHT, color: AMBER }, ["zoom", 1900, 450]);
  text("Attend 95%, score 75% on the next quiz, hand tutorials in on time: re-scored live, against the whole class.",
    { x: px, y: 4.65, w: Math.max(W - px - 0.5, 1.8), h: 1.9, fontSize: 13, color: MUTED }, ["fade", 2200, 500]);
  notes(`[DEMO 0:25 – 0:55] PRESENTER 2
  "Aisha: 78% risk of a poor final result. Why? Her midsem was 25 out of 50, and the midsem marks by topic show exactly where: single-cycle datapath. Attendance dropped after week 4, and she missed two tutorials."
  "We don't just label her. We show her the way out: drag the sliders. Attend 95% for three weeks, 75% on the next quiz, hand tutorials in on time, and the REAL model re-scores her against the whole class: 78 down to 59."
  "But numbers don't tell us WHY. So we ask."`);

  // ================================================================ 8. AI check-in call
  newSlide("DARK", null, { type: "ripple" });
  kicker("Demo · ask why", ORANGE);
  title("One click. A real phone call. The reason why.");
  // phone mock
  const PX = 0.85, PY = 1.5, PW = 3.55, PH = 5.25;
  shape(pres.ShapeType.roundRect, { x: PX, y: PY, w: PW, h: PH, rectRadius: 0.35, fill: { color: "070A10" }, line: { color: LINE, width: 2 }, shadow: shadow() }, ["fly_left", 200, 700]);
  shape(pres.ShapeType.roundRect, { x: PX + 1.25, y: PY + 0.14, w: 1.05, h: 0.16, rectRadius: 0.08, fill: { color: CARD2 } }, ["fly_left", 200, 700]);
  text("Midsem Radar check-in  ·  0:41", { x: PX + 0.2, y: PY + 0.42, w: PW - 0.4, h: 0.3, fontSize: 11, color: MUTED, align: "center" }, ["fly_left", 200, 700]);
  const bubbles = [
    ["agent", "Now that the midsems are done, how's Computer Architecture going?"],
    ["user", "Honestly, not great. Four midsems in one week, and now I'm lost on pipelining hazards."],
    ["agent", "Is it mainly the workload, or a topic you're stuck on?"],
    ["user", "Both. And the compres are four in nine days again."],
  ];
  let by = PY + 0.85;
  bubbles.forEach(([who, t], i) => {
    const bw = 2.75, bh = t.length > 60 ? 1.05 : 0.78;
    const bx = who === "agent" ? PX + 0.2 : PX + PW - 0.2 - bw;
    text(t, { x: bx, y: by, w: bw, h: bh, shape: pres.ShapeType.roundRect, rectRadius: 0.14,
      fill: { color: who === "agent" ? CARD2 : "1F4E8C" }, fontSize: 11.5, color: TEXT, valign: "middle",
      margin: [4, 8, 4, 8] }, ["rise", 900 + i * 650, 400]);
    by += bh + 0.14;
  });
  // flow on the right
  const steps = [
    ["LayoutDashboard", BLUE, "Dashboard places the call", "Sends name, top reasons, the heavy window, weakest topic"],
    ["PhoneCall", ORANGE, "Voice agent calls the student", "ElevenLabs Conversational AI over our Twilio number. Opt-in, under two minutes"],
    ["BrainCircuit", VIOLET, "The reason comes back, tagged", "Overload + Topic gap   ·   94.7% accurate on 38 test calls"],
    ["GraduationCap", GREEN, "Routed to the right help", "TA slot on pipelining this week + a Self-Advocate request"],
  ];
  steps.forEach(([ic, col, h, body], i) => {
    const x = 5.0, y = 1.6 + i * 1.22, d0 = 1100 + i * 500;
    iconCircle(I[ic], x, y, 0.72, col, ["zoom", d0, 400]);
    text(h, { x: x + 0.95, y: y - 0.02, w: 6.8, h: 0.4, fontSize: 18, bold: true }, ["rise", d0 + 100, 450]);
    text(body, { x: x + 0.95, y: y + 0.38, w: 6.8, h: 0.55, fontSize: 14, color: MUTED }, ["rise", d0 + 180, 450]);
  });
  text("Tested end to end: during the build, the dashboard rang a teammate's phone and the result was back in 35 seconds.",
    { x: 5.0, y: 6.45, w: 7.6, h: 0.45, fontSize: 12, italic: true, color: DIM }, ["fade", 3300, 500]);
  notes(`[DEMO 0:55 – 1:30] PRESENTER 2 + PRESENTER 1 (on speaker)
  Click "Check in with a call". Presenter 1's phone rings ON SPEAKER.
  Presenter 1, as Aisha: "Honestly, not great. I had four midsems in one week and I'm completely lost on pipelining hazards." Stay on the line until the agent wraps up (≈40 s). Do NOT hang up early: a call cut short comes back as "Other".
  PRESENTER 2 while it processes: "That's an ElevenLabs voice agent, calling from our Twilio number. It never mentions a risk score. It just asks what's getting in the way."
  When the card updates: "Overload plus topic gap. And the next step: a TA slot on pipelining, and help asking for flexibility."
  FALLBACK: if the call fails, restart the backend with DEMO_MODE=1, or narrate this slide.`);

  // ================================================================ 9. Fix the weeks left
  newSlide("DARK", null, { type: "conveyor" });
  kicker("Demo · fix the weeks that are left", GREEN);
  title("Where the marks are, and what's still reachable");
  const trio = [
    ["marks_at_stake.png", "Compre Marks at Stake", "Past compres × her own topic scores: 21 of 80 marks at stake on topics already taught, 44 more still to come", ORANGE],
    ["forecaster.png", "Grade forecaster", "Relative grading + the NC rule, against her predicted score: B is a big jump, C is a stretch", GREEN],
    ["self_advocate.png", "Self-Advocate", "A polite, evidence-backed request from the clash data. She reviews it and sends it herself", BLUE],
  ];
  for (let i = 0; i < trio.length; i++) {
    const [file, h, body, col] = trio[i];
    const im = await rounded(file, 24);
    const x = 0.6 + i * 4.12, d0 = 300 + i * 500;
    const ff = fit(im.width, im.height, 3.85, 3.75);
    image(im.buf, { x: x + (3.85 - ff.w) / 2, y: 1.4, w: ff.w, h: ff.h }, ["rise", d0, 600]);
    text(h, { x, y: 5.2, w: 3.85, h: 0.4, fontSize: 18, bold: true, color: col }, ["rise", d0 + 250, 450]);
    text(body, { x, y: 5.62, w: 3.85, h: 1.1, fontSize: 13, color: MUTED }, ["rise", d0 + 350, 450]);
  }
  notes(`[DEMO 1:30 – 1:50] PRESENTER 2
  "Now fix the weeks that are left. Compre Marks at Stake: past compre papers times HER OWN topic scores. 21 of 80 compre marks are at stake on topics she's already been taught, and 44 more are on topics still to come, so she can plan for them now."
  "The grade forecaster knows BITS relative grading and the NC rule: a B needs 86% on the rest, a big jump from her predicted score; a C is a stretch."
  "And Self-Advocate drafts a polite, evidence-backed request. She reviews it and sends it. Nothing goes out on its own."`);

  // ================================================================ 10. Radar Assistant
  newSlide("DARK", null, { type: "morph" });
  radar(-1.1, -1.1, 3.4, 65);
  kicker("Demo · Radar Assistant", VIOLET);
  title("Just ask. Answers come from her own data.");
  const ch = await rounded("chat.png", 26);
  f = fit(ch.width, ch.height, 4.2, 5.3);
  image(ch.buf, { x: 0.9, y: 1.5, w: f.w, h: f.h }, ["fly_left", 300, 700]);
  const qs = ["Who needs help first this week?", "Why is the risk this high?", "Which topics cost the most marks in the compre?", "What do I need for a B?"];
  qs.forEach((q, i) => chip(q, 5.75, 1.65 + i * 0.55, Math.min(0.13 * q.length + 0.6, 6.6), TEXT, ["fly_right", 700 + i * 220, 450], { bold: false, align: "left", margin: [0, 12, 0, 12] }));
  const pts = [
    ["Grounded", "answers only from this class's or this student's own risk, reasons, clash and marks"],
    ["Fast", "Groq running gpt-oss-120b: replies in one to two seconds"],
    ["Never stalls", "an offline fallback answers the common questions if the network drops"],
  ];
  pts.forEach(([h, body], i) => {
    text([{ text: h + "  ", options: { bold: true, color: VIOLET } }, { text: body, options: { color: MUTED } }],
      { x: 5.75, y: 4.15 + i * 0.75, w: 6.9, h: 0.7, fontSize: 15 }, ["rise", 1700 + i * 250, 450]);
  });
  notes(`[DEMO 1:50 – 2:00] PRESENTER 2
  "And anyone can just ask. 'Which topics cost the most marks in the compre?' Radar Assistant answers from Aisha's own data, in about a second, and it has an offline fallback so it never stalls on stage."
  → back to the slides (or click to slide 11).`);

  // ================================================================ 11. AI & data
  newSlide("DARK", "AI and data", { type: "prism" });
  kicker("The AI / data component");
  title(`Trained and tested on ${N_ALL} real students`);
  const big = [
    [M.roc_auc.toFixed(3), "ROC-AUC on students the model never saw", BLUE],
    [`${pct(M.recall)}%`, `of struggling students caught, vs ${pct(RULE.recall)}% for the "failed the midsem" rule`, GREEN],
    [`+${(100 * (SAME.recall_model - SAME.recall_rule)).toFixed(1)} pts`, "recall with the same number of flags as the rule, and better precision", ORANGE],
  ];
  big.forEach(([n, l, col], i) => {
    const y = 1.6 + i * 1.65, d0 = 400 + i * 350;
    text(n, { x: 0.6, y, w: 3.4, h: 0.95, fontSize: 50, fontFace: LIGHT, color: col }, ["zoom", d0, 500]);
    anim(ANIMS[slideNo].anims[ANIMS[slideNo].anims.length - 1].name, "pulse", d0 + 900, 400, { grp: 1 });
    text(l, { x: 0.6, y: y + 0.92, w: 4.6, h: 0.65, fontSize: 13.5, color: MUTED }, ["fade", d0 + 200, 450]);
  });
  const chartName = "s11_chart";
  cur.addChart(pres.ChartType.bar, [{
    name: "Recall",
    labels: ["Rule: failed or missed\nthe midsem, or low\nengagement", "Midsem Radar,\nsame no. of flags", "Midsem Radar,\nrecall-first threshold"],
    values: [Math.round(1000 * RULE.recall) / 10, Math.round(1000 * SAME.recall_model) / 10, Math.round(1000 * M.recall) / 10],
  }], {
    x: 5.55, y: 1.45, w: 7.2, h: 4.55, barDir: "col", barGapWidthPct: 55,
    chartColors: ["5A6478", "7FB5FF", BLUE], showLegend: false,
    showValue: true, dataLabelPosition: "outEnd", dataLabelColor: TEXT, dataLabelFontSize: 16, dataLabelFontBold: true,
    dataLabelFontFace: FONT, dataLabelFormatCode: '0.0"%"',
    showTitle: true, title: "Share of struggling students caught (recall)", titleColor: MUTED, titleFontSize: 14, titleFontFace: FONT,
    catAxisLabelColor: MUTED, catAxisLabelFontSize: 12, catAxisLabelFontFace: FONT, catAxisLineShow: false,
    valAxisHidden: true, valAxisMinVal: 0, valAxisMaxVal: 100,
    valGridLine: { style: "none" }, catGridLine: { style: "none" },
    plotArea: { fill: { color: BG } }, objectName: chartName,
  });
  anim(chartName, "wipe_up", 1000, 900);
  text(`OULAD (Open University, CC BY 4.0)  ·  temporal hold-out: train on 2013–2014B, test on 2014J (${N_TEST} students)  ·  predict fail or withdraw from what's known at the midsem  ·  gradient boosting with monotonic constraints`,
    { x: 5.6, y: 6.1, w: 7.1, h: 0.75, fontSize: 11, color: DIM }, ["fade", 1800, 500]);
  notes(`[2:00 – 2:40] PRESENTER 1
  "Is any of this real? The model is trained on the Open University dataset: ${N_ALL} real students, cut at the midsem, predicting whether they'll fail or withdraw."
  "We test on a later term it never saw: ${N_TEST} students. ROC-AUC ${M.roc_auc.toFixed(2)}. It catches ${pct(M.recall)}% of struggling students; the obvious rule, 'flag whoever failed the midsem', catches ${pct(RULE.recall)}%."
  "We tune for recall on purpose. A missed student costs a failed course. A false alarm costs one friendly phone call. And even flagging the same number of students as the rule, we catch more, with better precision."`);

  // ================================================================ 12. Trust
  newSlide("DARK", null, { type: "morph" });
  radar(11.3, 4.8, 3.2, 70);
  kicker("Tested, fair, and on the student's side");
  title("We measured everything, not just the model");
  const g = FAIR.gender, dd = FAIR.disability;
  const grid = [
    ["ShieldCheck", GREEN, "Fairness check", `Recall gap ${(100 * g.recall_gap).toFixed(1)} pts across gender and ${(100 * dd.recall_gap).toFixed(1)} pts across disability, on the held-out term`],
    ["MessageCircle", ORANGE, "Reason classifier: 94.7%", "36 of 38 scripted check-in calls tagged correctly (overload, topic gap, health, personal, other). Offline fallback: 86.8%"],
    ["Layers", VIOLET, "CLO tagger: 93.3%", "14 of 15 ToC 2025-26 midsem questions match the official CLO tags (96.7% by marks)"],
    ["Lock", BLUE, "Privacy by design", "Students opt in. Risk is an offer of help, never a label. The student sends every email. The demo class is fully synthetic"],
  ];
  grid.forEach(([ic, col, h, body], i) => {
    const x = 0.6 + (i % 2) * 5.6, y = 1.6 + Math.floor(i / 2) * 2.55, d0 = 400 + i * 300;
    card(x, y, 5.3, 2.3, ["zoom", d0, 500]);
    iconCircle(I[ic], x + 0.3, y + 0.35, 0.8, col, ["zoom", d0 + 150, 400]);
    text(h, { x: x + 1.3, y: y + 0.38, w: 3.8, h: 0.5, fontSize: 20, bold: true }, ["rise", d0 + 200, 450]);
    text(body, { x: x + 1.3, y: y + 0.95, w: 3.75, h: 1.25, fontSize: 13.5, color: MUTED }, ["rise", d0 + 280, 450]);
  });
  notes(`[2:40 – 3:00] PRESENTER 1
  "We didn't stop at the model. Fairness: the recall gap is about two points across gender and one across disability."
  "The reason classifier gets 94.7% on 38 scripted calls. An AI question tagger matches the official CLO tags on 14 of 15 questions."
  "And privacy is built in: opt-in only, risk is an offer of help, never a label, and the student sends every email."`);

  // ================================================================ 13. Architecture
  newSlide("DARK", null, { type: "reveal" });
  kicker("How it's built");
  title("Built tonight, demo-safe by design");
  const boxes = [
    // [x, y, w, h, icon, colour, heading, body, delay]
    [0.6, 1.6, 3.6, 1.05, "Database", BLUE, "OULAD", `${N_ALL} students, assessments, clicks`, 300],
    [0.6, 2.85, 3.6, 1.05, "School", BLUE, "2026-27 handouts", "Evaluation schedules, weights, CLOs", 450],
    [0.6, 4.1, 3.6, 1.05, "Target", BLUE, "Past BITS papers", "Topic share of every midsem and compre", 600],
    [0.6, 5.35, 3.6, 1.05, "Users", BLUE, "Synthetic class", "60 students, fixed seed, no real data", 750],
    [4.85, 2.2, 3.65, 1.3, "Activity", GREEN, "Risk model", "Gradient boosting + quantile models (scikit-learn)", 1050],
    [4.85, 3.85, 3.65, 1.3, "Server", GREEN, "FastAPI backend", "What-if, clashes, Marks at Stake, forecaster", 1250],
    [9.1, 1.6, 3.6, 1.2, "LayoutDashboard", VIOLET, "React dashboard", "Vite · Tailwind · professor + student views", 1550],
    [9.1, 3.0, 3.6, 1.2, "PhoneCall", ORANGE, "ElevenLabs + Twilio", "Outbound voice check-in, transcript, analysis", 1700],
    [9.1, 4.4, 3.6, 1.2, "Sparkles", VIOLET, "Groq LLM", "gpt-oss-120b: reasons, emails, chat, CLO tags", 1850],
  ];
  boxes.forEach(([x, y, w, h, ic, col, head, body, d]) => {
    card(x, y, w, h, ["zoom", d, 400], CARD);
    iconCircle(I[ic], x + 0.2, y + (h - 0.6) / 2, 0.6, col, ["zoom", d + 80, 350]);
    text(head, { x: x + 0.95, y: y + 0.17, w: w - 1.1, h: 0.38, fontSize: 15, bold: true }, ["fade", d + 120, 350]);
    text(body, { x: x + 0.95, y: y + 0.52, w: w - 1.1, h: h - 0.6, fontSize: 11.5, color: MUTED }, ["fade", d + 160, 350]);
  });
  [[4.25, 2.85], [4.25, 4.5]].forEach(([x, y], i) =>
    shape(pres.ShapeType.rightArrow, { x, y, w: 0.5, h: 0.35, fill: { color: LINE } }, ["wipe", 950 + i * 150, 300]));
  [[8.55, 2.55], [8.55, 4.3]].forEach(([x, y], i) =>
    shape(pres.ShapeType.rightArrow, { x, y, w: 0.5, h: 0.35, fill: { color: LINE } }, ["wipe", 1450 + i * 150, 300]));
  chip("Every AI call has an offline fallback, switchable with DEMO_MODE=1", 6.0, 5.95, 6.7, GREEN, ["zoom", 2200, 450], { fontSize: 13 });
  notes(`[3:00 – 3:15] PRESENTER 2 (keep it quick; it's here for the judges' questions)
  "Under the hood: a scikit-learn model trained on OULAD, a FastAPI backend, a React dashboard, ElevenLabs and Twilio for the call, Groq for the language work."
  "And every external call has an offline fallback, so the demo never depends on luck."`);

  // ================================================================ 14. Impact & roadmap
  newSlide("DARK", "Impact", { type: "window" });
  radar(-1.3, 4.6, 4.0, 70);
  kicker("Impact and feasibility");
  title("Every university has a midsem, and a compre week");
  const road = [
    ["NOW", "Working prototype", "Real 2026-27 BITS schedules, OULAD-trained model, live voice check-in", BLUE],
    ["NEXT", "Consented pilot", "One BITS Dubai batch, LMS export, students opt in", GREEN],
    ["THEN", "Plug into the LMS", "Moodle / Canvas plug-in, WhatsApp nudges, campus-wide clash view", VIOLET],
    ["ALWAYS", "Close the loop", "Measure whether the TA slot or extension actually lifted the compre score", ORANGE],
  ];
  shape(pres.ShapeType.rect, { x: 0.95, y: 2.35, w: 11.4, h: 0.05, fill: { color: LINE } }, ["wipe", 300, 900]);
  road.forEach(([tag, h, body, col], i) => {
    const x = 0.6 + i * 3.05, d0 = 700 + i * 350;
    shape(pres.ShapeType.ellipse, { x: x + 0.22, y: 2.17, w: 0.4, h: 0.4, fill: { color: col }, line: { color: BG, width: 3 } }, ["zoom", d0, 350]);
    text(tag, { x, y: 1.65, w: 2.8, h: 0.35, fontSize: 13, bold: true, color: col, charSpacing: 2 }, ["fade", d0, 350]);
    text(h, { x, y: 2.85, w: 2.8, h: 0.5, fontSize: 20, bold: true }, ["rise", d0 + 100, 450]);
    text(body, { x, y: 3.4, w: 2.75, h: 1.3, fontSize: 14, color: MUTED }, ["rise", d0 + 180, 450]);
  });
  text([
    { text: "Feasible today: ", options: { bold: true, color: TEXT } },
    { text: "everything it needs (attendance, quiz and midsem marks, LMS logs, the evaluation calendar) already exists in every university's systems. No new data collection, just joining what's there.", options: { color: MUTED } },
  ], { x: 3.4, y: 5.25, w: 9.3, h: 1.2, fontSize: 16 }, ["float", 2300, 600]);
  notes(`[3:15 – 3:55] PRESENTER 1
  "Every university has a midsem, and a compre week. Everything Midsem Radar needs (attendance, marks, LMS logs, the calendar) already exists. No new data collection."
  "Next: a consented pilot with one BITS Dubai batch. Then an LMS plug-in for Moodle or Canvas, with WhatsApp nudges. And always: close the loop, by measuring whether the TA slot or the extension actually lifted the compre score."
  "And it doesn't replace counsellors. It gets students to them faster."
  → click`);

  // ================================================================ 15. Close
  newSlide("HERO", null, { type: "vortex" });
  image(GLOW, { x: 3.0, y: -1.5, w: 7.3, h: 7.3 }, ["fade", 0, 1000]);
  radar(4.17, 0.35, 5.0);
  image(SWEEP, { x: 4.17, y: 0.35, w: 5.0, h: 5.0, objectName: "!!sweep" }, ["fade", 500, 400]);
  anim("!!sweep", "spin", 500, 4000, { repeat: "indefinite" });
  text([
    { text: "Read the midsem. ", options: { color: TEXT } },
    { text: "Find out why. ", options: { color: ORANGE } },
    { text: "Fix the weeks that are left.", options: { color: GREEN } },
  ], { x: 0.4, y: 5.25, w: 12.5, h: 0.75, fontSize: 28, bold: true, align: "center" }, ["float", 700, 700]);
  text("Midsem Radar  ·  Team ByteMe  ·  github.com/snabeel1/hah26-byteme", { x: 0.6, y: 6.1, w: 12.1, h: 0.4, fontSize: 15, color: MUTED, align: "center" }, ["fade", 1300, 500]);
  text("Thank you. Questions?", { x: 0.6, y: 6.6, w: 12.1, h: 0.4, fontSize: 15, bold: true, color: BLUE, align: "center" }, ["fade", 1700, 500]);
  notes(`[3:55 – 4:10] PRESENTER 1
  "Midsem Radar. Read the midsem. Find out why. Fix the weeks that are left."
  "Thank you. We'd love your questions."
  (Leave this slide up during Q&A. Likely questions and answers are in pitch/PITCH_SCRIPT.md.)`);

  // ------------------------------------------------------------------ write
  const out = path.join(BUILD, "deck_static.pptx");
  await pres.writeFile({ fileName: out });
  fs.writeFileSync(path.join(BUILD, "anims.json"), JSON.stringify(ANIMS, null, 1));
  const { applyTheme } = require(process.env.APPLY_THEME);
  await applyTheme(out, THEME);
  console.log("wrote", out, "slides:", slideNo, "animations:", Object.values(ANIMS).reduce((s, a) => s + a.anims.length, 0));
}

build().catch((e) => { console.error(e); process.exit(1); });
