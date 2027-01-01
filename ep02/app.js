(() => {
'use strict';
const Q = new URLSearchParams(location.search);
const REC = Q.has('rec');
const DET = REC || Q.has('det');
if (REC) document.body.classList.add('rec');
if (DET) document.body.classList.add('det');

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
const back = t => { t = clamp(t); const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const $ = s => document.querySelector(s);

// ---------- clock ----------
// Live mode uses the wall clock. Recording mode uses a virtual clock so every frame is deterministic.
let VT = 0;
const now = () => DET ? VT : performance.now() / 1000;

// ---------- content ----------
const STEPS = [
  { short: 'Next word', title: 'It picks the next word',
    body: 'A language model writes one word at a time. For each spot it weighs a few possible next words. Some look more likely, some less. Move the temperature slider to see how the chances change.' },
  { short: 'Sentence', title: 'A sentence, one word at a time',
    body: 'The model adds the word it picks, then looks at the new sentence and picks again. Word by word, a fluent sentence appears.' },
  { short: 'Made up', title: 'Sure, fluent, and wrong',
    body: 'This book is made up for this demo. It does not exist, so there is no real answer. Watch the model reply anyway, in a calm and confident voice.' },
  { short: 'Why', title: 'Trained to sound likely',
    body: 'The model learned which words usually follow which. It was trained to sound likely, not to check if a sentence is true. So a fluent answer can still be false.' },
  { short: 'Checks', title: 'How to catch it',
    body: 'A confident tone is not proof. Try these four checks on the answer and see what each one finds.' },
  { short: 'Test it', title: 'Test it before you trust it',
    body: 'Treat a fluent answer as a claim to check, not as a fact. A quick test takes less time than passing on a mistake.' },
];

const state = {
  step: 0, entered: false, stepStart: 0,
  temp: 0.3, tempTarget: 0.3,
  buildStart: null,
  checks: [false, false, false, false],
  checkAt: [null, null, null, null],
};

// ---------- header steps (rail) ----------
const rail = $('#rail');
const dots = $('#dots');
STEPS.forEach((s, i) => {
  const b = document.createElement('button');
  b.className = 'railbtn';
  b.dataset.step = i;
  b.innerHTML = '<span class="n">' + (i + 1) + '</span><span class="lbl">' + s.short + '</span>';
  b.addEventListener('click', () => goStep(i));
  rail.appendChild(b);
  dots.appendChild(document.createElement('i'));
});

let previousStep = -1, hasTransition = false;
function goStep(i) {
  i = clamp(i, 0, STEPS.length - 1);
  if (i === state.step && state.entered) return;
  previousStep = state.step;
  hasTransition = state.entered;
  state.step = i;
  state.entered = true;
  state.stepStart = now();
  if (i === 0) { state.temp = 0.3; state.tempTarget = 0.3; }
  if (i === 1) state.buildStart = now() + (REC ? 0.15 : 0.5);
  if (i === 4) { state.checks = [false, false, false, false]; state.checkAt = [null, null, null, null]; }
  renderCopy();
  updateNav();
}
function updateNav() {
  [...rail.children].forEach((b, i) => b.classList.toggle('on', i === state.step));
  [...dots.children].forEach((d, i) => d.classList.toggle('on', i === state.step));
  $('#prev').disabled = state.step === 0;
  $('#next').disabled = state.step === STEPS.length - 1;
  $('#next').textContent = state.step === STEPS.length - 1 ? 'Done' : 'Next step';
}
function renderCopy() {
  const s = STEPS[state.step];
  const k = $('#kicker'), t = $('#title'), b = $('#body');
  k.textContent = 'Step ' + (state.step + 1) + ' of 6';
  t.textContent = s.title;
  b.textContent = s.body;
  if (!DET) [k, t, b].forEach(el => { el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); });
  const c = $('#controls');
  c.innerHTML = '';
  if (state.step === 0) {
    c.innerHTML = '<div class="sliderbox"><div class="sliderhead"><span>Temperature</span><span class="r" id="slabel">Low</span></div>' +
      '<div class="slider" id="slider"><div class="track"></div><div class="fill" id="sfill"></div><div class="thumb" id="sthumb"></div></div>' +
      '<div class="sliderends"><span>Low, focused</span><span>High, varied</span></div></div>';
    bindSlider();
  } else if (state.step === 1) {
    c.innerHTML = '<button class="actbtn" id="replay">Write it again</button>';
    $('#replay').addEventListener('click', () => { state.buildStart = now(); });
  } else if (state.step === 4) {
    const items = [
      ['Ask for sources', 'Where does this come from'],
      ['Check the numbers', 'Look up names and dates'],
      ['Ask the same thing twice', 'See if the answer changes'],
      ['Compare with a search', 'Look for the book yourself'],
    ];
    items.forEach(([n, sub], i) => {
      const btn = document.createElement('button');
      btn.className = 'check' + (state.checks[i] ? ' on' : '');
      btn.dataset.check = i;
      btn.innerHTML = '<span class="box"></span><span class="ctext"><span class="cname">' + n + '</span><span class="csub">' + sub + '</span></span>';
      btn.addEventListener('click', () => {
        state.checks[i] = !state.checks[i];
        state.checkAt[i] = state.checks[i] ? now() : null;
        btn.classList.toggle('on', state.checks[i]);
      });
      c.appendChild(btn);
    });
  } else if (state.step === 5) {
    c.innerHTML = '<a class="actbtn alt" href="../" style="text-align:center">Watch Ep 01, how AI makes video</a>';
  }
}
function bindSlider() {
  const sl = $('#slider');
  const set = x => {
    const r = sl.getBoundingClientRect();
    state.tempTarget = clamp((x - r.left - 14) / (r.width - 28));
  };
  let drag = false;
  sl.addEventListener('pointerdown', e => { drag = true; sl.setPointerCapture(e.pointerId); set(e.clientX); });
  sl.addEventListener('pointermove', e => { if (drag) set(e.clientX); });
  sl.addEventListener('pointerup', () => { drag = false; });
  sl.addEventListener('pointercancel', () => { drag = false; });
}
function paintSlider() {
  if (state.step !== 0) return;
  const f = $('#sfill'), th = $('#sthumb'), lb = $('#slabel');
  if (!f) return;
  const v = state.temp;
  f.style.width = (v * 100) + '%';
  th.style.left = (v * 100) + '%';
  lb.textContent = v < 0.34 ? 'Low' : v > 0.7 ? 'High' : 'Medium';
}
$('#prev').addEventListener('click', () => goStep(state.step - 1));
$('#next').addEventListener('click', () => goStep(state.step + 1));
window.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') goStep(state.step + 1);
  if (e.key === 'ArrowLeft') goStep(state.step - 1);
});
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('button');
  if (b) { b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 160); }
});

// ---------- stage canvas ----------
const stage = $('#stage');
const cv = document.createElement('canvas');
stage.appendChild(cv);
const ctx = cv.getContext('2d');
let SW = 800, SH = 600, DPR = 1;
function resize() {
  const r = stage.getBoundingClientRect();
  SW = Math.max(10, r.width); SH = Math.max(10, r.height);
  DPR = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  if (REC) DPR = 2;
  cv.width = Math.round(SW * DPR); cv.height = Math.round(SH * DPR);
}
window.addEventListener('resize', resize);

const C = {
  ink: '#14201c', ink2: '#3b4a43', muted: '#5f6f67', line: '#cfdac9', line2: '#bccbb5',
  panel: '#fbfcf7', soft: '#f1f5ec', plum: '#5b2a86', plumSoft: '#ece2f5', lime: '#c9f25a',
  rose: '#c8324f', roseSoft: '#fbe3e7', green: '#1d7a4f', greenSoft: '#dcf0e4', white: '#ffffff',
};
let FS = 1; // font scale
const SERIF = "'Instrument Serif', serif";
const SANS = "'Manrope', sans-serif";

function rr(x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
let silentLayout = false;
function box(x, y, w, h, r, fill, stroke, lw) {
  if (silentLayout) return;
  rr(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.5; ctx.stroke(); }
}
function font(size, weight, fam) { ctx.font = (weight || 600) + ' ' + (size * FS) + 'px ' + (fam || SANS); }
function text(s, x, y, o = {}) {
  if (silentLayout) return;
  font(o.size || 20, o.weight || 600, o.fam);
  ctx.fillStyle = o.color || C.ink;
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.base || 'alphabetic';
  ctx.fillText(s, x, y);
}
function measure(s, size, weight, fam) { font(size, weight, fam); return ctx.measureText(s).width; }
function wrap(s, maxW, size, weight, fam) {
  const words = s.split(' '); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (measure(t, size, weight, fam) > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
function pill(s, cx, cy, o = {}) {
  const size = o.size || 18;
  const w = measure(s, size, o.weight || 800) + (o.px || 16) * 2 * FS / FS;
  const h = size * FS + 16;
  const x = o.align === 'left' ? cx : cx - w / 2;
  box(x, cy - h / 2, w, h, h / 2, o.fill || C.panel, o.stroke || C.line, 1.5);
  text(s, x + w / 2, cy + size * FS * 0.36, { size, weight: o.weight || 800, color: o.color || C.ink, align: 'center' });
  return { x, w, h };
}
function alpha(a, fn) { ctx.save(); ctx.globalAlpha *= clamp(a); fn(); ctx.restore(); }

// word chips in a row, returns end x
function chips(words, x, y, o = {}) {
  const size = o.size || 24;
  let cx = x;
  const h = size * FS + 22;
  words.forEach((w, i) => {
    const tw = measure(w.t, size, 700);
    const cw = tw + (o.pad === undefined ? 26 : o.pad);
    const a = w.a === undefined ? 1 : w.a;
    const sc = w.s === undefined ? 1 : w.s;
    alpha(a, () => {
      ctx.save();
      ctx.translate(cx + cw / 2, y + h / 2); ctx.scale(sc, sc); ctx.translate(-(cx + cw / 2), -(y + h / 2));
      box(cx, y, cw, h, 12, w.fill || C.panel, w.stroke || C.line2, 1.5);
      text(w.t, cx + cw / 2, y + h / 2 + size * FS * 0.36, { size, weight: 700, align: 'center', color: w.color || C.ink });
      ctx.restore();
    });
    cx += cw + 10;
  });
  return { end: cx, h };
}
function chipsWidth(words, size, pad = 26) { return words.reduce((s, w) => s + measure(w.t, size, 700) + pad + 10, 0) - 10; }

// ---------- probabilities ----------
const CANDS = [
  { w: 'mat', s: 3.0 }, { w: 'sofa', s: 2.3 }, { w: 'floor', s: 1.9 }, { w: 'bed', s: 1.2 }, { w: 'roof', s: 0.3 },
];
function probs(temp) {
  const T = lerp(0.45, 2.4, temp);
  const ex = CANDS.map(c => Math.exp(c.s / T));
  const sum = ex.reduce((a, b) => a + b, 0);
  return ex.map(e => e / sum);
}

// ---------- scenes ----------
function sceneNext(t, lt, a) {
  const narrow = SW < 620;
  const pad = Math.max(24, SW * 0.06);
  alpha(a, () => {
    pill('The model picks the next word', SW / 2, pad + 14, { size: 18, color: C.plum, stroke: '#d9c9ea', fill: C.plumSoft });
    // sentence row
    let size = narrow ? 24 : 30;
    const words = ['The', 'cat', 'sat', 'on', 'the'].map((w, i) => ({ t: w, a: easeOut((lt - 0.1 - i * 0.08) / 0.35) }));
    let cpad = 26;
    let slotW = measure('mat', size, 700) + cpad;
    let total = chipsWidth(words, size, cpad) + 20 + slotW;
    while (total > SW - pad * 2 && size > 12) { size -= 1; slotW = measure('mat', size, 700) + cpad; total = chipsWidth(words, size, cpad) + 20 + slotW; }
    while (total > SW - pad * 2 && cpad > 12) { cpad -= 2; slotW = measure('mat', size, 700) + cpad; total = chipsWidth(words, size, cpad) + 20 + slotW; }
    const x0 = (SW - total) / 2;
    const y0 = pad + 50;
    const r = chips(words, x0, y0, { size, pad: cpad });
    // slot with the current top pick
    const P = probs(state.temp);
    let top = 0; P.forEach((p, i) => { if (p > P[top]) top = i; });
    const h = r.h;
    ctx.save(); ctx.setLineDash([7, 6]);
    box(r.end + 10, y0, slotW, h, 12, C.lime, C.ink, 2);
    ctx.restore();
    text(CANDS[top].w, r.end + 10 + slotW / 2, y0 + h / 2 + size * FS * 0.36, { size, weight: 800, align: 'center' });

    // chart
    const horiz = SW < 500;
    const chartTop = y0 + h + (narrow ? 64 : 84);
    const chartBot = SH - pad - (horiz ? 10 : narrow ? 64 : 70);
    const n = CANDS.length;
    const grow = easeOut((lt - 0.3) / 0.7);
    const maxP = 0.8;
    const labOf = p => p > 0.3 ? 'Likely' : p > 0.12 ? 'Possible' : 'Less likely';
    if (horiz) {
      const labW = 64;
      const x0 = pad + labW;
      const x1 = SW - pad;
      const rowH = (chartBot - chartTop) / n;
      const bh = Math.min(40, rowH * 0.66);
      P.forEach((p, i) => {
        const cy = chartTop + rowH * i + rowH / 2;
        const isTop = i === top;
        text(CANDS[i].w, pad + labW - 14, cy + 7 * FS, { size: 19, weight: 800, align: 'right' });
        box(x0, cy - bh / 2, x1 - x0, bh, 12, '#e4ebdf');
        const w = Math.max(8, (x1 - x0) * (p / maxP) * grow);
        box(x0, cy - bh / 2, w, bh, 12, isTop ? C.lime : C.plum);
        if (isTop) { rr(x0, cy - bh / 2, w, bh, 12); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke(); }
        const lab = labOf(p);
        const lw = measure(lab, 16, 800);
        if (w > lw + 28) text(lab, x0 + 14, cy + 6 * FS, { size: 16, weight: 800, color: isTop ? C.ink : '#ffffff' });
        else text(lab, x0 + w + 12, cy + 6 * FS, { size: 16, weight: 800, color: C.muted });
      });
    } else {
    const bw0 = Math.min(narrow ? 70 : 96, (SW - pad * 2 - (narrow ? 14 : 26) * (n - 1)) / n);
    const gap = Math.max(narrow ? 14 : 26, Math.min(110, (SW - pad * 2 - bw0 * n - 30) / (n - 1)));
    const bw = Math.min(narrow ? 70 : 96, (SW - pad * 2 - gap * (n - 1)) / n);
    const allW = bw * n + gap * (n - 1);
    const bx0 = (SW - allW) / 2;
    // baseline
    ctx.strokeStyle = C.line2; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx0 - 16, chartBot); ctx.lineTo(bx0 + allW + 16, chartBot); ctx.stroke();
    P.forEach((p, i) => {
      const x = bx0 + i * (bw + gap);
      const bh = Math.max(6, (chartBot - chartTop) * (p / maxP) * grow);
      const isTop = i === top;
      // track
      box(x, chartTop, bw, chartBot - chartTop, 14, '#e4ebdf');
      box(x, chartBot - bh, bw, bh, 14, isTop ? C.lime : C.plum);
      if (isTop) { rr(x, chartBot - bh, bw, bh, 14); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke(); }
      text(CANDS[i].w, x + bw / 2, chartBot + 34 * FS, { size: narrow ? 19 : 22, weight: 800, align: 'center' });
      const lab = labOf(p);
      if (bh > 44 && measure(lab, narrow ? 15 : 17, 800) <= bw - 12) text(lab, x + bw / 2, chartBot - bh + 30 * FS, { size: narrow ? 15 : 17, weight: 800, align: 'center', color: isTop ? C.ink : '#ffffff' });
      else text(lab, x + bw / 2, chartBot - bh - 12, { size: narrow ? 15 : 17, weight: 800, align: 'center', color: C.muted });
    });
    }
  });
}

const BUILD = [
  { pre: ['The', 'cat', 'sat', 'on', 'the'], pick: 'mat', opts: [['mat', .9], ['sofa', .6], ['floor', .45], ['roof', .12]] },
  { pre: ['The', 'cat', 'sat', 'on', 'the', 'mat'], pick: 'and', opts: [['and', .85], ['while', .4], ['because', .3]] },
  { pre: ['The', 'cat', 'sat', 'on', 'the', 'mat', 'and'], pick: 'watched', opts: [['watched', .8], ['fell', .5], [' purred', .35]] },
  { pre: ['The', 'cat', 'sat', 'on', 'the', 'mat', 'and', 'watched'], pick: 'the', opts: [['the', .9], ['a', .4], ['some', .2]] },
  { pre: ['The', 'cat', 'sat', 'on', 'the', 'mat', 'and', 'watched', 'the'], pick: 'rain', opts: [['rain', .75], ['birds', .55], ['door', .3]] },
];
function sceneBuild(t, lt, a) {
  const narrow = SW < 620;
  const pad = Math.max(24, SW * 0.06);
  const bt = state.buildStart === null ? 99 : now() - state.buildStart;
  const per = REC ? 0.55 : 1.15;
  const k = Math.floor(bt / per); // completed words
  const done = clamp(k, 0, BUILD.length);
  alpha(a, () => {
    pill('Writing one word at a time', SW / 2, pad + 14, { size: 18, color: C.plum, stroke: '#d9c9ea', fill: C.plumSoft });
    // sentence area, two lines allowed
    const size = narrow ? 24 : 30;
    const words = ['The', 'cat', 'sat', 'on', 'the'];
    for (let i = 0; i < done; i++) words.push(BUILD[i].pick);
    const lineMax = SW - pad * 2;
    // layout
    const lines = [[]];
    let lw = 0;
    words.forEach(w => {
      const cw = measure(w, size, 700) + 36;
      if (lw + cw > lineMax && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
      lines[lines.length - 1].push(w); lw += cw;
    });
    const chipH = size * FS + 22;
    let y = pad + 52;
    lines.forEach((ln, li) => {
      const tw = ln.reduce((s, w) => s + measure(w, size, 700) + 36, 0) - 10;
      let x = (SW - tw) / 2;
      ln.forEach((w, j) => {
        const idx = lines.slice(0, li).reduce((s, l) => s + l.length, 0) + j;
        const cw = measure(w, size, 700) + 26;
        const isNew = idx >= 5;
        const wi = ln === ln ? 0 : 0;
        box(x, y, cw, chipH, 12, isNew ? C.lime : C.panel, isNew ? C.ink : C.line2, isNew ? 2 : 1.5);
        text(w, x + cw / 2, y + chipH / 2 + size * FS * 0.36, { size, weight: 700, align: 'center' });
        x += cw + 10;
      });
      y += chipH + 12;
    });
    // candidate panel for current pick
    const cur = Math.min(done, BUILD.length - 1);
    const panelTop = Math.max(y + 26, SH * 0.46);
    const panelBot = SH - pad;
    box(pad, panelTop, SW - pad * 2, panelBot - panelTop, 18, C.panel, C.line, 1.5);
    const finished = done >= BUILD.length;
    const head = finished ? 'Sentence complete' : 'Choices for the next word';
    text(head, pad + 22, panelTop + 38 * FS, { size: 19, weight: 800, color: finished ? C.green : C.plum });
    const opts = BUILD[cur].opts.map(o => [o[0].trim(), o[1]]);
    const rows = opts.length;
    const rowH = (panelBot - panelTop - 60 * FS) / Math.max(3, rows);
    const frac = finished ? 1 : clamp((bt - done * per) / per);
    opts.forEach(([w, v], i) => {
      const ry = panelTop + 56 * FS + i * rowH;
      const picked = w === BUILD[cur].pick;
      const show = finished || frac > 0.15;
      alpha(show ? 1 : 0.25, () => {
        text(w, pad + 22, ry + rowH * 0.62, { size: narrow ? 19 : 22, weight: 800 });
        const bx = pad + (narrow ? 120 : 150);
        const bmax = SW - pad - 22 - bx - (narrow ? 90 : 110);
        box(bx, ry + rowH * 0.25, bmax, rowH * 0.5, 10, '#e4ebdf');
        const sel = picked && (finished || frac > 0.6);
        box(bx, ry + rowH * 0.25, Math.max(8, bmax * v * easeOut(frac * 2)), rowH * 0.5, 10, sel ? C.lime : C.plum);
        if (sel) text('Picked', bx + bmax + 14, ry + rowH * 0.62, { size: narrow ? 16 : 18, weight: 800, color: C.green });
      });
    });
  });
}

function sceneFake(t, lt, a) {
  const narrow = SW < 620;
  const pad = Math.max(24, SW * 0.06);
  alpha(a, () => {
    let bsz = 18;
    while (bsz > 14 && measure('A made up book, invented for this demo', bsz, 800) + 32 > SW - pad * 2) bsz -= 1;
    pill('A made up book, invented for this demo', SW / 2, pad + 14, { size: bsz, color: C.plum, stroke: '#d9c9ea', fill: C.plumSoft });
    const size = narrow ? 21 : 25;
    // question bubble, right aligned
    const q = 'Who wrote The Glass Lighthouse of Vellmoor?';
    const qa = easeOut((lt - 0.2) / 0.5);
    const qw = Math.min(SW - pad * 2, measure(q, size, 700) + 48);
    const qlines = wrap(q, qw - 48, size, 700);
    const qh = qlines.length * size * FS * 1.35 + 56;
    const qx = SW - pad - qw;
    let y = pad + 52;
    alpha(qa, () => {
      ctx.save(); ctx.translate(0, (1 - qa) * 20);
      text('You ask', SW - pad, y + 4, { size: 17, weight: 800, color: C.muted, align: 'right' });
      box(qx, y + 14, qw, qh - 14, 20, C.ink);
      qlines.forEach((l, i) => text(l, qx + 24, y + 14 + 36 + i * size * FS * 1.35, { size, weight: 700, color: '#fff' }));
      ctx.restore();
    });
    y += qh + 26;
    // answer bubble
    const aa = easeOut((lt - 1.3) / 0.6);
    const ans = 'The Glass Lighthouse of Vellmoor was written by Maren Quill in 1912. She finished it during one winter by the sea.';
    const aw = Math.min(SW - pad * 2, narrow ? SW - pad * 2 : SW * 0.78);
    const alines = wrap(ans, aw - 48, size, 600);
    const ah = alines.length * size * FS * 1.4 + 64;
    alpha(aa, () => {
      ctx.save(); ctx.translate(0, (1 - aa) * 20);
      text('The model answers', pad, y + 4, { size: 17, weight: 800, color: C.muted });
      box(pad, y + 14, aw, ah - 14, 20, C.panel, C.line2, 1.5);
      // typing reveal
      const total = ans.length;
      const shown = Math.floor(total * clamp((lt - 1.6) / 2.2));
      let count = 0;
      alines.forEach((l, i) => {
        const take = clamp(shown - count, 0, l.length);
        count += l.length + 1;
        text(l.slice(0, take), pad + 24, y + 14 + 40 + i * size * FS * 1.4, { size, weight: 600, color: C.ink });
      });
      ctx.restore();
    });
    y += ah + 22;
    // verdict stamps
    const va = back((lt - 4.2) / 0.5);
    if (lt > 4.2) {
      const labels = [['Confident tone', C.plum, C.plumSoft, '#d9c9ea'], ['Fluent sentence', C.plum, C.plumSoft, '#d9c9ea'], ['Made up answer', C.rose, C.roseSoft, '#f1b9c3']];
      let sz = narrow ? 17 : 19;
      let ws = labels.map(l => measure(l[0], sz, 800) + 32);
      while (sz > 14 && ws[0] + ws[1] + 12 > SW - pad * 2 - 4) { sz -= 1; ws = labels.map(l => measure(l[0], sz, 800) + 32); }
      const rows = [[]]; let rw = 0;
      labels.forEach((l, i) => {
        if (rw + ws[i] > SW - pad * 2 - 4 && rows[rows.length - 1].length && rows.length < 2) { rows.push([]); rw = 0; }
        rows[rows.length - 1].push(i); rw += ws[i] + 12;
      });
      const stampH = rows.length * 54 - 10;
      if (y + stampH > SH - 12) y = SH - 12 - stampH;
      rows.forEach((row, ri) => {
        const tw = row.reduce((s2, i) => s2 + ws[i] + 12, 0) - 12;
        let x = (SW - tw) / 2;
        const yy = y + ri * 54;
        row.forEach(i => {
          const l = labels[i];
          alpha(clamp(va), () => {
            ctx.save();
            const cx = x + ws[i] / 2, cy = yy + 22;
            ctx.translate(cx, cy); const sc = lerp(1.25, 1, clamp(va)); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
            box(x, yy, ws[i], 44, 22, l[2], l[3], 1.5);
            text(l[0], cx, cy + sz * FS * 0.36, { size: sz, weight: 800, align: 'center', color: l[1] });
            ctx.restore();
          });
          x += ws[i] + 12;
        });
      });
    }
  });
}

function sceneWhy(t, lt, a) {
  const narrow = SW < 620;
  const pad = Math.max(24, SW * 0.06);
  alpha(a, () => {
    pill('What the model learned to do', SW / 2, pad + 14, { size: 18, color: C.plum, stroke: '#d9c9ea', fill: C.plumSoft });
    const cw = SW - pad * 2;
    const chAll = SH - pad * 2 - 60 - 24;
    const ch = chAll / 2;
    const ch1 = SW < 350 ? chAll * 0.64 : SW < 500 ? chAll * 0.6 : ch;
    const ch2 = chAll - ch1;
    const y1 = pad + 52;
    const y2 = y1 + ch1 + 24;
    // card 1: sounds likely, active
    const a1 = easeOut((lt - 0.2) / 0.5);
    alpha(a1, () => {
      box(pad, y1, cw, ch1, 20, C.ink);
      const tsz = SW < 360 ? 24 : narrow ? 28 : 36;
      text('Sounds likely', pad + 28, y1 + 52 * FS, { size: tsz, weight: 400, fam: SERIF, color: '#fff' });
      text('Learned from lots of text', pad + 28, y1 + 88 * FS, { size: narrow ? 17 : 20, weight: 600, color: '#b9c7bf' });
      // flowing word stream
      const stream = ['was', 'written', 'by', 'Maren', 'Quill', 'in', '1912'];
      let size = narrow ? 17 : 22;
      const avail = cw - 56;
      const rows = [[]];
      let rw = 0;
      stream.forEach((w, i) => {
        const cw2 = measure(w, size, 700) + 26;
        if (rw + cw2 > avail && rows[rows.length - 1].length) { rows.push([]); rw = 0; }
        rows[rows.length - 1].push([w, i, cw2]); rw += cw2 + 10;
      });
      let chh = size * FS + 20;
      let blockH = rows.length * chh + (rows.length - 1) * 8;
      const minTop = y1 + 88 * FS + (SW < 350 ? 66 : 14);
      // shrink the stream until it fits between the subtitle and the card bottom
      while (size > 11 && blockH > y1 + ch1 - 16 - minTop) {
        size -= 1;
        rows.length = 0; rows.push([]); rw = 0;
        stream.forEach((w, i) => {
          const cw2 = measure(w, size, 700) + 26;
          if (rw + cw2 > avail && rows[rows.length - 1].length) { rows.push([]); rw = 0; }
          rows[rows.length - 1].push([w, i, cw2]); rw += cw2 + 10;
        });
        chh = size * FS + 20;
        blockH = rows.length * chh + (rows.length - 1) * 8;
      }
      let sy = y1 + ch1 - 18 - blockH;
      if (sy < minTop) sy = minTop;
      rows.forEach(row => {
        let x = pad + 28;
        row.forEach(([w, i, cw2]) => {
          const hot = i === 3 || i === 4;
          const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 - i * 0.6);
          box(x, sy, cw2, chh, 10, hot ? C.lime : '#22332c');
          if (!hot && pulse > 0.8) { rr(x, sy, cw2, chh, 10); ctx.strokeStyle = 'rgba(201,242,90,' + ((pulse - 0.8) * 2.5).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.stroke(); }
          text(w, x + cw2 / 2, sy + chh / 2 + size * FS * 0.36, { size, weight: 700, align: 'center', color: hot ? C.ink : '#fff' });
          x += cw2 + 10;
        });
        sy += chh + 8;
      });
      const inW = measure('In use', 18, 800) + 32;
      const titleEnd = pad + 28 + measure('Sounds likely', tsz, 400, SERIF);
      if (SW < 350) {
        const iw = measure('In use', 16, 800) + 32;
        pill('In use', pad + 28 + iw / 2, y1 + 88 * FS + 36, { size: 16, fill: C.lime, stroke: C.lime, color: C.ink });
      } else pill('In use', pad + cw - 64, y1 + 46, { size: 18, fill: C.lime, stroke: C.lime, color: C.ink });
    });
    // card 2: checks truth, not part of it
    const a2 = easeOut((lt - 0.7) / 0.5);
    alpha(a2, () => {
      box(pad, y2, cw, ch2, 20, C.panel, C.line2, 1.5);
      const tight = SW < 500;
      const tsz2 = SW < 360 ? 24 : narrow ? 28 : 36;
      text('Checks if it is true', pad + 28, y2 + (tight ? 44 : 52 * FS), { size: tsz2, weight: 400, fam: SERIF, color: C.muted });
      if (!tight) text('Not what the training rewards', pad + 28, y2 + 88 * FS, { size: narrow ? 17 : 20, weight: 600, color: C.muted });
      // dim fact card
      const fy = SW < 350 ? y2 + ch2 - 54 : tight ? y2 + ch2 - 60 : y2 + ch2 - (narrow ? 70 : 82);
      ctx.save(); ctx.setLineDash([8, 7]);
      box(pad + 28, fy, Math.min(cw - 56, narrow ? 300 : 420), SW < 350 ? 40 : narrow ? 48 : 56, 12, C.soft, C.line2, 2);
      ctx.restore();
      text('Is there a real source?', pad + 48, fy + (SW < 350 ? 26 : narrow ? 31 : 36), { size: narrow ? 17 : 20, weight: 700, color: C.muted });
      if (SW < 500) {
        const tw2 = measure('Checks if it is true', tsz2, 400, SERIF);
        const psz = SW < 360 ? 15 : 17;
        const pw = measure('Not checked', psz, 800) + 32;
        if (SW < 350 || pad + 28 + tw2 + 12 + pw > pad + cw - 14) pill('Not checked', pad + 28 + pw / 2, SW < 350 ? y2 + 74 : y2 + 82, { size: psz, fill: C.roseSoft, stroke: '#f1b9c3', color: C.rose });
        else pill('Not checked', pad + 28 + tw2 + 14, y2 + 36, { size: psz, fill: C.roseSoft, stroke: '#f1b9c3', color: C.rose, align: 'left' });
      } else pill('Not checked', pad + cw - 86, y2 + 46, { size: 18, fill: C.roseSoft, stroke: '#f1b9c3', color: C.rose });
    });
  });
}

const CHECKS = [
  { name: 'Ask for sources', res: 'It gives no source for the author or the year.' },
  { name: 'Check the numbers', res: 'The year 1912 cannot be tied to any real book.' },
  { name: 'Ask the same thing twice', res: 'The second answer names a different author, Tomas Ellery.' },
  { name: 'Compare with a search', res: 'No real book by this name turns up.' },
];
function sceneChecks(t, lt, a) {
  const narrow = SW < 620;
  const pad = Math.max(24, SW * 0.06);
  alpha(a, () => {
    // the answer under test
    const size = narrow ? 19 : 23;
    const ans = 'The Glass Lighthouse of Vellmoor was written by Maren Quill in 1912.';
    const aw = SW - pad * 2;
    const lines = wrap(ans, aw - 44, size, 600);
    const ah = lines.length * size * FS * 1.4 + 58;
    text('The answer being checked', pad, pad + 18, { size: 17, weight: 800, color: C.muted });
    box(pad, pad + 30, aw, ah, 18, C.panel, C.line2, 1.5);
    lines.forEach((l, i) => text(l, pad + 22, pad + 30 + 44 + i * size * FS * 1.4, { size, weight: 600 }));
    // results
    let y = pad + 30 + ah + 18;
    const gap = 12;
    const rh = (SH - pad - y - gap * 3) / 4;
    CHECKS.forEach((c, i) => {
      const on = state.checks[i];
      const at = state.checkAt[i];
      const k = on && at !== null ? easeOut((now() - at) / 0.45) : 0;
      box(pad, y, aw, rh, 16, on ? C.greenSoft : '#e8eee3', on ? '#a9d6ba' : C.line, 1.5);
      // number badge
      const bs = Math.min(40, rh - 20);
      box(pad + 16, y + (rh - bs) / 2, bs, bs, 11, on ? C.lime : C.panel, on ? C.ink : C.line2, 1.5);
      text(String(i + 1), pad + 16 + bs / 2, y + rh / 2 + 7 * FS, { size: 19, weight: 800, align: 'center' });
      const tx = pad + 16 + bs + 16;
      const room = aw - (tx - pad) - 20;
      let rsz = narrow ? 17 : 20;
      let rl = wrap(c.res, room, rsz, 700);
      while (rsz > 14 && rl.length > 2) { rsz -= 1; rl = wrap(c.res, room, rsz, 700); }
      let nsz = narrow ? 17 : 19;
      let lh = rsz * FS * 1.3;
      let blockH = nsz * FS + 6 + rl.length * lh;
      while (blockH > rh - 10 && rsz > 12) { rsz -= 1; lh = rsz * FS * 1.25; blockH = nsz * FS + 4 + rl.length * lh; }
      while (blockH > rh - 10 && rl.length > 1 && rsz > 11) { rsz -= 1; rl = wrap(c.res, room, rsz, 700); lh = rsz * FS * 1.25; blockH = nsz * FS + 4 + rl.length * lh; }
      const top = y + Math.max(6, (rh - blockH) / 2);
      if (!on) {
        text(c.name, tx, y + rh / 2 + 7 * FS, { size: narrow ? 19 : 22, weight: 800, color: C.muted });
      } else {
        alpha(k, () => {
          ctx.save(); ctx.translate((1 - k) * 16, 0);
          text(c.name, tx, top + nsz * FS * 0.8, { size: nsz, weight: 800, color: C.green });
          rl.forEach((l, j) => text(l, tx, top + nsz * FS + 6 + lh * (j + 0.78), { size: rsz, weight: 700 }));
          ctx.restore();
        });
      }
      y += rh + gap;
    });
  });
}

function sceneClose(t, lt, a) {
  const narrow = SW < 620;
  const pad = Math.max(24, SW * 0.06);
  alpha(a, () => {
    const cx = SW / 2, cy = SH * 0.4;
    // lime marker sweep behind the words
    const s1 = narrow ? 64 : 92;
    const l1 = 'Test it before', l2 = 'you trust it.';
    const w1 = measure(l1, s1, 400, SERIF), w2 = measure(l2, s1, 400, SERIF);
    const sweep = easeOut((lt - 0.3) / 0.8);
    const y2 = cy + s1 * FS * 0.55;
    box(cx - w2 / 2 - 10, y2 + s1 * FS * 0.2, (w2 + 20) * sweep, s1 * FS * 0.36, 6, C.lime);
    const ta = easeOut(lt / 0.5);
    alpha(ta, () => {
      text(l1, cx, cy, { size: s1, weight: 400, fam: SERIF, align: 'center' });
      text(l2, cx, y2 + s1 * FS * 0.5, { size: s1, weight: 400, fam: SERIF, align: 'center' });
    });
    // four checks as chips
    const names = ['Ask for sources', 'Check the numbers', 'Ask twice', 'Compare with a search'];
    let size = narrow ? 17 : 20;
    const perRow = narrow ? 2 : 4;
    let cw = names.map(n => measure(n, size, 800) + 58);
    const rowW = r => names.slice(r * perRow, r * perRow + perRow).reduce((s2, n, i) => s2 + cw[r * perRow + i] + 12, 0) - 12;
    while (size > 11 && Math.max(rowW(0), rowW(1)) > SW - pad * 2) { size -= 1; cw = names.map(n => measure(n, size, 800) + 58); }
    let yb = SH * 0.72;
    for (let r = 0; r < Math.ceil(names.length / perRow); r++) {
      const row = names.slice(r * perRow, r * perRow + perRow);
      const tw = row.reduce((s, n, i) => s + cw[r * perRow + i] + 12, 0) - 12;
      let x = cx - tw / 2;
      row.forEach((n, i) => {
        const idx = r * perRow + i;
        const k = back((lt - 1.0 - idx * 0.18) / 0.45);
        const w = cw[idx];
        alpha(clamp(k), () => {
          box(x, yb, w, 48, 24, C.panel, C.line2, 1.5);
          ctx.strokeStyle = C.green; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(x + 18, yb + 25); ctx.lineTo(x + 24, yb + 31); ctx.lineTo(x + 35, yb + 18); ctx.stroke();
          text(n, x + 46, yb + 24 + size * FS * 0.36, { size, weight: 800 });
        });
        x += w + 12;
      });
      yb += 60;
    }
  });
}

// Dedicated layouts for phone sized stages.
const MOBILE = [];
function mHead(s) {
  text(s, SW / 2, 34, { size: 16, weight: 800, color: C.plum, align: 'center' });
}
function mWords(words, y, size, isNew) {
  const p = 14, max = SW - p * 2;
  const lines = [[]]; let lw = 0;
  words.forEach((w, i) => {
    const cw = measure(w, size, 700) + 18;
    if (lw + cw > max && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
    lines[lines.length - 1].push({ w, i, cw }); lw += cw + 6;
  });
  const h = size + 16;
  lines.forEach(ln => {
    const tw = ln.reduce((s, o) => s + o.cw, 0) + 6 * (ln.length - 1);
    let x = (SW - tw) / 2;
    ln.forEach(o => {
      const hot = isNew ? isNew(o.i) : false;
      box(x, y, o.cw, h, 10, hot ? C.lime : C.panel, hot ? C.ink : C.line2, 1.5);
      text(o.w, x + o.cw / 2, y + h / 2 + size * FS * 0.35, { size, weight: 700, align: 'center' });
      x += o.cw + 6;
    });
    y += h + 8;
  });
  return y;
}
MOBILE[0] = (t, lt, a) => alpha(a, () => {
  const p = 14;
  mHead('The model picks the next word');
  const P = probs(state.temp);
  let top = 0; P.forEach((v, i) => { if (v > P[top]) top = i; });
  mWords(['The','cat','sat','on','the', CANDS[top].w], 58, 20, i => i === 5);
  const ct = 166, cb = SH - p, rh = (cb - ct) / CANDS.length;
  const grow = easeOut((lt - .3) / .7);
  P.forEach((v, i) => {
    const y = ct + i * rh;
    const lab = v > .3 ? 'Likely' : v > .12 ? 'Possible' : 'Less likely';
    text(CANDS[i].w, p + 4, y + 20, { size: 18, weight: 800 });
    text(lab, SW - p - 4, y + 20, { size: 16, weight: 700, align: 'right', color: i === top ? C.green : C.muted });
    const bh = Math.min(24, rh - 36);
    box(p, y + 29, SW - p * 2, bh, 8, '#e4ebdf');
    box(p, y + 29, Math.max(8, (SW - p * 2) * Math.min(1, v / .8) * grow), bh, 8, i === top ? C.lime : C.plum, i === top ? C.ink : null, 1.5);
  });
});
MOBILE[1] = (t, lt, a) => alpha(a, () => {
  const p = 14;
  mHead('Writing one word at a time');
  const bt = state.buildStart === null ? 99 : now() - state.buildStart;
  const per = REC ? 0.55 : 1.15;
  const done = clamp(Math.floor(bt / per), 0, BUILD.length);
  const initial = ['The','cat','sat','on','the'];
  const all = initial.concat(BUILD.map(b => b.pick));
  // Measure the complete sentence so the choices panel stays in place.
  silentLayout = true;
  const end = mWords(all, 56, 18, i => i >= 5);
  silentLayout = false;
  mWords(all.slice(0, 5 + done), 56, 18, i => i >= 5);
  const pt = end + 12, pb = SH - p;
  box(p, pt, SW - 2 * p, pb - pt, 16, C.panel, C.line, 1.5);
  const finished = done >= BUILD.length;
  const cur = Math.min(done, BUILD.length - 1);
  text(finished ? 'Sentence complete' : 'Choices for the next word', p + 14, pt + 30, { size: 16, weight: 800, color: finished ? C.green : C.plum });
  const opts = BUILD[cur].opts.map(o => [o[0].trim(), o[1]]);
  const rh = (pb - pt - 44) / 4;
  const frac = finished ? 1 : clamp((bt - done * per) / per);
  opts.forEach(([w, v], i) => {
    const y = pt + 42 + i * rh;
    const sel = w === BUILD[cur].pick && (finished || frac > .6);
    alpha(finished || frac > .15 ? 1 : .25, () => {
      text(w, p + 14, y + 17, { size: 16, weight: 800 });
      if (sel) text('Picked', SW - p - 14, y + 17, { size: 16, weight: 800, align: 'right', color: C.green });
      const bh = Math.max(6, Math.min(14, rh - 27));
      box(p + 14, y + 23, SW - 2 * p - 28, bh, 5, '#e4ebdf');
      box(p + 14, y + 23, Math.max(8, (SW - 2 * p - 28) * v * easeOut(frac * 2)), bh, 5, sel ? C.lime : C.plum, sel ? C.ink : null, 1);
    });
  });
});
MOBILE[2] = (t, lt, a) => alpha(a, () => {
  const p = 14, w = SW - 2 * p;
  mHead(SW < 320 ? 'A made up book for this demo' : 'A made up book, invented for this demo');
  const size = 18;
  const q = wrap('Who wrote The Glass Lighthouse of Vellmoor?', w - 28, size, 700);
  const ans = 'The Glass Lighthouse of Vellmoor was written by Maren Quill in 1912. She finished it during one winter by the sea.';
  const al = wrap(ans, w - 28, size, 600);
  const qa = easeOut((lt - .2) / .5), aa = easeOut((lt - 1.3) / .6);
  let y = 58;
  const qh = q.length * 24 + 26;
  alpha(qa, () => {
    box(p, y, w, qh, 16, C.ink);
    q.forEach((l, i) => text(l, p + 14, y + 31 + i * 24, { size, weight: 700, color: '#fff' }));
  });
  y += qh + 32;
  const ah = al.length * 24 + 26;
  alpha(aa, () => {
    text('The model answers', p, y - 10, { size: 16, weight: 800, color: C.muted });
    box(p, y, w, ah, 16, C.panel, C.line2, 1.5);
    const total = ans.length;
    let shown = Math.floor(total * clamp((lt - 1.6) / 2.2));
    al.forEach((l, i) => {
      const n = clamp(shown, 0, l.length);
      text(l.slice(0, n), p + 14, y + 31 + i * 24, { size, weight: 600 });
      shown -= l.length + 1;
    });
  });
  y += ah + 16;
  const labels = [['Confident tone', C.plum, C.plumSoft], ['Fluent sentence', C.plum, C.plumSoft], ['Made up answer', C.rose, C.roseSoft]];
  const va = easeOut((lt - 4.2) / .5);
  const gap = 8;
  const avail = SH - p - y;
  // Use one row of three equal cells only when labels fit; otherwise stack.
  const each = Math.min(42, (avail - gap * 2) / 3);
  labels.forEach((l, i) => {
    const yy = y + i * (each + gap);
    alpha(va, () => {
      box(p, yy, w, each, each / 2, l[2]);
      text(l[0], SW / 2, yy + each / 2 + 6, { size: 16, weight: 800, align: 'center', color: l[1] });
    });
  });
});
MOBILE[3] = (t, lt, a) => alpha(a, () => {
  const p = 14, w = SW - 2 * p;
  mHead('What the model learned to do');
  const total = SH - 56 - p - 14;
  const h1 = total * .56, h2 = total - h1;
  const y1 = 56, y2 = y1 + h1 + 14;
  alpha(easeOut((lt - .2) / .5), () => {
    box(p, y1, w, h1, 18, C.ink);
    text('Sounds likely', p + 18, y1 + 40, { size: 34, weight: 400, fam: SERIF, color: '#fff' });
    text('Learned from lots of text', p + 18, y1 + 68, { size: 16, weight: 600, color: '#b9c7bf' });
    const stream = ['was','written','by','Maren','Quill','in','1912'];
    let x = p + 18, y = y1 + 88;
    stream.forEach((wd, i) => {
      const cw = measure(wd, 16, 700) + 18;
      if (x + cw > p + w - 18) { x = p + 18; y += 40; }
      const hot = i === 3 || i === 4;
      box(x, y, cw, 32, 9, hot ? C.lime : '#22332c');
      text(wd, x + cw / 2, y + 21, { size: 16, weight: 700, align: 'center', color: hot ? C.ink : '#fff' });
      x += cw + 6;
    });
    pill('In use', p + 18, y1 + h1 - 30, { size: 16, fill: C.lime, stroke: C.lime, color: C.ink, align: 'left' });
  });
  alpha(easeOut((lt - .7) / .5), () => {
    box(p, y2, w, h2, 18, C.panel, C.line2, 1.5);
    text('Checks if it is true', p + 18, y2 + 40, { size: 34, weight: 400, fam: SERIF, color: C.muted });
    text('Not what the training rewards', p + 18, y2 + 68, { size: 16, weight: 600, color: C.muted });
    ctx.save(); ctx.setLineDash([7, 6]);
    box(p + 18, y2 + 86, w - 36, 46, 12, C.soft, C.line2, 1.5);
    ctx.restore();
    text('Is there a real source?', SW / 2, y2 + 115, { size: 16, weight: 700, align: 'center', color: C.muted });
    pill('Not checked', p + 18, y2 + h2 - 30, { size: 16, fill: C.roseSoft, stroke: '#f1b9c3', color: C.rose, align: 'left' });
  });
});
MOBILE[4] = (t, lt, a) => alpha(a, () => {
  const p = 14, w = SW - 2 * p;
  mHead('The answer being checked');
  const ans = wrap('The Glass Lighthouse of Vellmoor was written by Maren Quill in 1912.', w - 28, 18, 600);
  const ah = ans.length * 24 + 24;
  box(p, 52, w, ah, 16, C.panel, C.line2, 1.5);
  ans.forEach((l, i) => text(l, p + 14, 80 + i * 24, { size: 18, weight: 600 }));
  const results = [
    'No source for the author or year.',
    'No real book matches that year.',
    'Second answer names Tomas Ellery.',
    'No real book by this name turns up.'
  ];
  let y = 52 + ah + 12;
  const gap = 8, rh = (SH - p - y - gap * 3) / 4;
  CHECKS.forEach((c, i) => {
    const on = state.checks[i];
    box(p, y, w, rh, 14, on ? C.greenSoft : '#e8eee3', on ? '#a9d6ba' : C.line, 1.5);
    if (!on) {
      text(c.name, p + 14, y + rh / 2 + 6, { size: 18, weight: 800, color: C.muted });
    } else {
      const k = state.checkAt[i] !== null ? easeOut((now() - state.checkAt[i]) / .45) : 1;
      const rl = wrap(results[i], w - 28, 16, 700);
      const bh = 22 + rl.length * 20;
      const top = y + (rh - bh) / 2;
      alpha(k, () => {
        text(c.name, p + 14, top + 17, { size: 18, weight: 800, color: C.green });
        rl.forEach((l, j) => text(l, p + 14, top + 37 + j * 20, { size: 16, weight: 700 }));
      });
    }
    y += rh + gap;
  });
});
MOBILE[5] = (t, lt, a) => alpha(a, () => {
  const l1 = 'Test it before', l2 = 'you trust it.';
  let s = 58;
  while (s > 30 && Math.max(measure(l1, s, 400, SERIF), measure(l2, s, 400, SERIF)) > SW - 48) s--;
  const cx = SW / 2, cy = 150;
  const w2 = measure(l2, s, 400, SERIF);
  const yy = cy + s * 1.05;
  box(cx - w2 / 2 - 8, yy + s * .22, (w2 + 16) * easeOut((lt - .3) / .8), 9, 4, C.lime);
  alpha(easeOut(lt / .5), () => {
    text(l1, cx, cy, { size: s, weight: 400, fam: SERIF, align: 'center' });
    text(l2, cx, yy, { size: s, weight: 400, fam: SERIF, align: 'center' });
  });
  const names = ['Ask for sources','Check the numbers','Ask twice','Compare with a search'];
  names.forEach((n, i) => {
    const y = 300 + i * 70;
    alpha(easeOut((lt - 1 - i * .18) / .45), () => {
      box(14, y, SW - 28, 56, 28, C.panel, C.line2, 1.5);
      ctx.strokeStyle = C.green; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(34, y + 29); ctx.lineTo(40, y + 35); ctx.lineTo(51, y + 22); ctx.stroke();
      text(n, 66, y + 34, { size: 18, weight: 800 });
    });
  });
});

// ---------- loop ----------
const vis = [0, 0, 0, 0, 0, 0];
let lastNow = now();
function frame() {
  const t = now();
  const dt = DET ? 1 / 60 : Math.min(0.05, t - lastNow);
  lastNow = t;
  const lt = t - state.stepStart;
  for (let i = 0; i < 6; i++) {
    const target = i === state.step ? 1 : 0;
    vis[i] += (target - vis[i]) * Math.min(1, dt * 7);
    if (Math.abs(target - vis[i]) < 0.002) vis[i] = target;
  }
  state.temp += (state.tempTarget - state.temp) * Math.min(1, dt * 10);
  paintSlider();

  const sr = stage.getBoundingClientRect();
  if (Math.abs(sr.width - SW) > 0.5 || Math.abs(sr.height - SH) > 0.5) resize();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, SW, SH);
  FS = SW < 620 ? 0.92 : 1;
  const L = t - state.stepStart;
  const scenes = [sceneNext, sceneBuild, sceneFake, sceneWhy, sceneChecks, sceneClose];
  if (SW < 500) scenes.splice(0, 6, ...MOBILE);
  for (let i = 0; i < 6; i++) {
    // Old scene fades out before the new one appears, avoiding overlapping text.
    const current = state.step === i;
    const opacity = !hasTransition ? (current ? 1 : 0) : current ? easeOut((L - 0.18) / 0.25) : (i === previousStep ? 1 - clamp(L / 0.18) : 0);
    if (opacity > 0.01) {
      let lt = current ? L : 6;
      if (REC && i === 2) lt *= 1.5;
      scenes[i](t, lt, opacity);
    }
  }
    if (!DET) requestAnimationFrame(frame);
}

// ---------- demo choreography for recording ----------
const cursor = $('#cursor');
function centerOf(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function buildDemo() {
  const ev = [];
  const stepBtn = i => () => rail.children[i];
  const chk = i => () => document.querySelector('[data-check="' + i + '"]');
  ev.push({ t: 3.2, type: 'dragStart' });
  ev.push({ t: 5.4, type: 'dragEnd' });
  ev.push({ t: 6.4, type: 'click', el: stepBtn(1) });
  ev.push({ t: 10.0, type: 'click', el: stepBtn(2) });
  ev.push({ t: 14.0, type: 'click', el: stepBtn(3) });
  ev.push({ t: 17.2, type: 'click', el: stepBtn(4) });
  ev.push({ t: 18.0, type: 'click', el: chk(0) });
  ev.push({ t: 18.9, type: 'click', el: chk(1) });
  ev.push({ t: 19.8, type: 'click', el: chk(2) });
  ev.push({ t: 20.7, type: 'click', el: chk(3) });
  ev.push({ t: 22.2, type: 'click', el: stepBtn(5) });
  return ev;
}
let demoEvents = null;
const fired = new Set();
function demoAt(t) {
  if (!demoEvents) demoEvents = buildDemo();
  cursor.classList.add('show');
  const evs = demoEvents;
  if (!window.__anchors) window.__anchors = {};
  const cache = window.__anchors;
  evs.forEach((e, i) => {
    if (cache[i]) return;
    if (e.type === 'click') { const el = e.el(); if (el) { const q = centerOf(el); cache[i] = { t: e.t, x: q.x, y: q.y }; } }
    else if (e.type === 'dragStart') { const el = $('#slider'); if (el) { const r = el.getBoundingClientRect(); cache[i] = { t: e.t, x: r.left + 14, y: r.top + r.height / 2 }; } }
    else if (e.type === 'dragEnd') { const el = $('#slider'); if (el) { const r = el.getBoundingClientRect(); cache[i] = { t: e.t, x: r.right - 14, y: r.top + r.height / 2 }; } }
  });
  const A = [{ t: 0, x: 760, y: 1240 }];
  evs.forEach((e, i) => { if (cache[i]) A.push(cache[i]); });
  let pos = { x: A[0].x, y: A[0].y };
  for (let i = 0; i < A.length - 1; i++) {
    const a = A[i], b = A[i + 1];
    if (t >= a.t && t <= b.t) {
      const ms = Math.max(a.t + 0.2, b.t - 0.85);
      const k = smooth((t - ms) / Math.max(0.001, b.t - ms));
      pos = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
      break;
    }
    if (t > b.t) pos = { x: b.x, y: b.y };
  }
  if (t > A[A.length - 1].t) pos = { x: A[A.length - 1].x, y: A[A.length - 1].y };
  const ds = evs.find(e => e.type === 'dragStart');
  const de = evs.find(e => e.type === 'dragEnd');
  let down = false;
  if (ds && de && t >= ds.t && t <= de.t + 0.05) {
    const r = $('#slider').getBoundingClientRect();
    const k = smooth((t - ds.t) / (de.t - ds.t));
    pos = { x: lerp(r.left + 14, r.right - 14, 0.3 + 0.7 * k), y: r.top + r.height / 2 };
    state.tempTarget = 0.3 + 0.7 * k;
    down = true;
  }
  evs.forEach((e, i) => { if (e.type === 'click' && t >= e.t && !fired.has(i)) { fired.add(i); e.el().click(); } });
  const clickNear = evs.some(e => e.type === 'click' && t >= e.t && t < e.t + 0.18);
  cursor.classList.toggle('down', down || clickNear);
  const rip = cursor.querySelector('.ripple');
  const ce = evs.find(e => e.type === 'click' && t >= e.t && t < e.t + 0.45);
  if (ce) { const k = (t - ce.t) / 0.45; rip.style.opacity = String(1 - k); rip.style.transform = 'scale(' + (1 + k * 2.2) + ')'; }
  else rip.style.opacity = '0';
  cursor.style.transform = 'translate(' + (pos.x - 4) + 'px,' + (pos.y - 2) + 'px)';
}

// deterministic seek: replay from t = 0 in 1/60 s steps
function seek(t) {
  VT = 0; lastNow = 0;
  state.step = 0; state.entered = false; state.buildStart = null;
  state.checks = [false, false, false, false]; state.checkAt = [null, null, null, null];
  fired.clear(); window.__anchors = {};
  goStep(0);
  const n = Math.round(t * 60);
  for (let f = 0; f <= n; f++) {
    VT = f / 60;
    if (REC) demoAt(VT);
    frame();
  }
}
if (DET) window.__seek = seek;
let lastSeekFrame = -1;
if (REC) window.__recordFrame = t => { seek(t); lastSeekFrame = Math.round(t * 60); };
if (REC) window.__advanceFrame = t => {
  const n = Math.round(t * 60);
  if (lastSeekFrame < 0 || n < lastSeekFrame) return window.__recordFrame(t);
  for (let f = lastSeekFrame + 1; f <= n; f++) {
    VT = f / 60;
    demoAt(VT);
    frame();
  }
  lastSeekFrame = n;
};

async function boot() {
  await document.fonts.ready;
  try { await Promise.all([document.fonts.load("400 60px 'Instrument Serif'"), document.fonts.load("700 24px 'Manrope'"), document.fonts.load("800 20px 'Manrope'")]); } catch (e) {}
  resize();
  goStep(0);
  if (DET) seek(0); else requestAnimationFrame(frame);
  window.__ready = true;
}
boot();
})();
