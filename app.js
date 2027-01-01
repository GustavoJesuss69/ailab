import * as THREE from './vendor/three.module.js';

const REC = new URLSearchParams(location.search).has('rec');
if (REC) document.body.classList.add('rec');

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- content ----------
const STEPS = [
  {
    short: 'Meaning',
    title: 'The prompt becomes meaning',
    body: 'The model does not read a sentence the way we do. It splits the prompt into small pieces called tokens. Each token turns into a list of numbers that carries its meaning.',
  },
  {
    short: 'Noise',
    title: 'It starts from pure noise',
    body: 'The video does not begin as a picture. It begins as random noise, like static on an old TV. Nothing in that noise is the scene yet.',
  },
  {
    short: 'Denoise',
    title: 'Noise is removed step by step',
    body: 'The model cleans the noise a little at a time. The meaning of the prompt guides what should appear. Drag the slider from noise to a clear frame.',
  },
  {
    short: 'Frames',
    title: 'Frames must match over time',
    body: 'A video is a row of frames. Each frame has to agree with the frames beside it, so the boat stays the same boat and moves smoothly.',
  },
  {
    short: 'Glitches',
    title: 'Where glitches come from',
    body: 'Glitches show up when frames stop agreeing, or when the clip ends too soon. Turn each problem on to see it.',
  },
  {
    short: 'Fixes',
    title: 'A better prompt fixes each one',
    body: 'Say the full length, describe the clip scene by scene, and add rules for what must not happen. Turn each fix on and watch the glitch go away.',
  },
];

const PROMPT = ['A', 'small', 'boat', 'sails', 'across', 'a', 'calm', 'lake'];

const state = {
  step: 0,
  stepStart: 0,
  denoise: 0,        // 0 noise .. 1 clear
  denoiseTarget: 0,
  glitch: { jump: 0, morph: 0, short: 0 },
  glitchOn: { jump: false, morph: false, short: false },
  fix: { length: 0, scenes: 0, rules: 0 },
  fixOn: { length: false, scenes: false, rules: false },
};

// ---------- DOM ----------
const $ = s => document.querySelector(s);
const stepsEl = $('#steps');
const dotsEl = $('#dots');
STEPS.forEach((s, i) => {
  const b = document.createElement('button');
  b.className = 'stepbtn';
  b.setAttribute('role', 'tab');
  b.dataset.step = i;
  b.innerHTML = '<span class="n">' + (i + 1) + '</span><span class="lbl">' + s.short + '</span>';
  b.addEventListener('click', () => goStep(i));
  stepsEl.appendChild(b);
  const d = document.createElement('i');
  dotsEl.appendChild(d);
});

function goStep(i) {
  i = clamp(i, 0, STEPS.length - 1);
  if (i === state.step && state.entered) return;
  state.step = i;
  state.stepStart = performance.now();
  state.entered = true;
  if (i === 2) { state.denoise = 0; state.denoiseTarget = 0; }
  renderCopy();
  updateNav();
}

function updateNav() {
  [...stepsEl.children].forEach((b, i) => b.classList.toggle('on', i === state.step));
  [...dotsEl.children].forEach((d, i) => d.classList.toggle('on', i === state.step));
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
  [k, t, b].forEach(el => { el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); });
  const c = $('#controls');
  c.innerHTML = '';
  if (state.step === 2) {
    c.innerHTML = '<div class="sliderbox"><div class="sliderhead"><span>Denoise</span><span class="r" id="slabel">Noise</span></div>' +
      '<div class="slider" id="slider"><div class="track"></div><div class="fill" id="sfill"></div><div class="thumb" id="sthumb"></div></div>' +
      '<div class="sliderends"><span>Noise</span><span>Clear frame</span></div></div>';
    bindSlider();
  } else if (state.step === 4) {
    const items = [
      ['jump', 'Scene jumps', 'The clip suddenly cuts to a different place'],
      ['morph', 'Morphing characters', 'The boat slowly changes into something else'],
      ['short', 'Clip cut short', 'The video ends before the action is done'],
    ];
    items.forEach(([key, name, sub]) => {
      const btn = document.createElement('button');
      btn.className = 'toggle bad' + (state.glitchOn[key] ? ' on' : '');
      btn.dataset.glitch = key;
      btn.innerHTML = '<span class="ttext"><span class="tname">' + name + '</span><span class="tsub">' + sub + '</span></span><span class="switch"><i></i></span>';
      btn.addEventListener('click', () => { state.glitchOn[key] = !state.glitchOn[key]; btn.classList.toggle('on', state.glitchOn[key]); });
      c.appendChild(btn);
    });
  } else if (state.step === 5) {
    const items = [
      ['length', 'State the full length', 'short', 'Clip cut short'],
      ['scenes', 'Describe it scene by scene', 'jump', 'Scene jumps'],
      ['rules', 'Add must not rules', 'morph', 'Morphing characters'],
    ];
    items.forEach(([key, name, g, gname]) => {
      const btn = document.createElement('button');
      btn.className = 'toggle good' + (state.fixOn[key] ? ' on' : '');
      btn.dataset.fix = key;
      btn.innerHTML = '<span class="ttext"><span class="tname">' + name + '</span><span class="pair">Fixes <b class="g' + (state.fixOn[key] ? ' fixed' : '') + '">' + gname + '</b></span></span><span class="switch"><i></i></span>';
      btn.addEventListener('click', () => {
        state.fixOn[key] = !state.fixOn[key];
        btn.classList.toggle('on', state.fixOn[key]);
        btn.querySelector('.g').classList.toggle('fixed', state.fixOn[key]);
      });
      c.appendChild(btn);
    });
  }
}

function bindSlider() {
  const sl = $('#slider');
  const set = clientX => {
    const r = sl.getBoundingClientRect();
    state.denoiseTarget = clamp((clientX - r.left) / r.width);
  };
  let drag = false;
  sl.addEventListener('pointerdown', e => { drag = true; sl.setPointerCapture(e.pointerId); set(e.clientX); });
  sl.addEventListener('pointermove', e => { if (drag) set(e.clientX); });
  sl.addEventListener('pointerup', () => { drag = false; });
  sl.addEventListener('pointercancel', () => { drag = false; });
}
function paintSlider() {
  if (state.step !== 2) return;
  const f = $('#sfill'), th = $('#sthumb'), lb = $('#slabel');
  if (!f) return;
  const v = state.denoise;
  f.style.width = (v * 100) + '%';
  th.style.left = (v * 100) + '%';
  lb.textContent = v < 0.08 ? 'Noise' : v > 0.92 ? 'Clear frame' : 'Cleaning';
}

$('#prev').addEventListener('click', () => goStep(state.step - 1));
$('#next').addEventListener('click', () => goStep(state.step + 1));
window.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') goStep(state.step + 1);
  if (e.key === 'ArrowLeft') goStep(state.step - 1);
});

// press feedback
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('button');
  if (b) { b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 160); }
});

// ---------- pictures ----------
const FW = 640, FH = 400;
function drawLake(ctx, p, morph) {
  // p: boat progress 0..1 across the lake
  const sky = ctx.createLinearGradient(0, 0, 0, FH * 0.62);
  sky.addColorStop(0, '#f9c98a');
  sky.addColorStop(0.55, '#f6a36f');
  sky.addColorStop(1, '#ef7d62');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FW, FH);
  // sun
  ctx.fillStyle = '#ffe7a8';
  ctx.beginPath(); ctx.arc(FW * 0.74, FH * 0.36, 46, 0, Math.PI * 2); ctx.fill();
  // hills
  ctx.fillStyle = '#c9635a';
  ctx.beginPath(); ctx.moveTo(0, FH * 0.6);
  ctx.quadraticCurveTo(FW * 0.18, FH * 0.42, FW * 0.38, FH * 0.6);
  ctx.quadraticCurveTo(FW * 0.55, FH * 0.47, FW * 0.72, FH * 0.6);
  ctx.lineTo(FW, FH * 0.6); ctx.lineTo(0, FH * 0.6); ctx.fill();
  ctx.fillStyle = '#a94f52';
  ctx.beginPath(); ctx.moveTo(FW * 0.45, FH * 0.6);
  ctx.quadraticCurveTo(FW * 0.7, FH * 0.4, FW, FH * 0.58);
  ctx.lineTo(FW, FH * 0.62); ctx.lineTo(FW * 0.45, FH * 0.62); ctx.fill();
  // water
  const water = ctx.createLinearGradient(0, FH * 0.6, 0, FH);
  water.addColorStop(0, '#4f6fb8');
  water.addColorStop(1, '#2c447f');
  ctx.fillStyle = water;
  ctx.fillRect(0, FH * 0.6, FW, FH * 0.4);
  // reflection
  ctx.fillStyle = 'rgba(255,220,150,.45)';
  for (let i = 0; i < 6; i++) ctx.fillRect(FW * 0.74 - 40 + i * 3, FH * 0.64 + i * 16, 80 - i * 6, 5);
  // ripples
  ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(40 + i * 110, FH * 0.86 - (i % 2) * 30); ctx.lineTo(100 + i * 110, FH * 0.86 - (i % 2) * 30); ctx.stroke(); }

  const bx = lerp(FW * 0.18, FW * 0.8, p);
  const by = FH * 0.74;
  ctx.save();
  ctx.translate(bx, by);
  const m = morph || 0;
  // hull
  ctx.fillStyle = '#f4efe6';
  ctx.beginPath();
  ctx.moveTo(-62, 0);
  ctx.quadraticCurveTo(0, 34, 62, 0);
  ctx.quadraticCurveTo(0, -6, -62, 0);
  ctx.fill();
  ctx.fillStyle = '#d9cdbb';
  ctx.fillRect(-62, -3, 124, 5);
  // sail
  ctx.fillStyle = '#fffaf3';
  ctx.beginPath();
  ctx.moveTo(4, -8);
  ctx.lineTo(4, -118);
  ctx.quadraticCurveTo(70, -70, 58, -8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ef4b2b';
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(-4, -96);
  ctx.quadraticCurveTo(-52, -50, -46, -8);
  ctx.closePath(); ctx.fill();
  // mast
  ctx.strokeStyle = '#3a2e26'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -124); ctx.stroke();
  if (m > 0.01) {
    // the boat melts into a round purple creature
    ctx.globalAlpha = Math.min(1, m * 1.15);
    ctx.fillStyle = '#7a4fa3';
    ctx.beginPath(); ctx.ellipse(0, -46, 58, 50, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-50, -70); ctx.lineTo(-66, -118); ctx.lineTo(-22, -88); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(50, -70); ctx.lineTo(66, -118); ctx.lineTo(22, -88); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fffaf3';
    ctx.beginPath(); ctx.arc(-20, -54, 13, 0, Math.PI * 2); ctx.arc(20, -54, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d1a17';
    ctx.beginPath(); ctx.arc(-18, -52, 6, 0, Math.PI * 2); ctx.arc(22, -52, 6, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawCity(ctx, p) {
  const sky = ctx.createLinearGradient(0, 0, 0, FH);
  sky.addColorStop(0, '#1d2450');
  sky.addColorStop(1, '#3b3f78');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, FW, FH);
  ctx.fillStyle = '#f3ecc8';
  ctx.beginPath(); ctx.arc(FW * 0.2, FH * 0.2, 30, 0, Math.PI * 2); ctx.fill();
  const rnd = mulberry32(7);
  for (let i = 0; i < 9; i++) {
    const w = 50 + rnd() * 40, h = 120 + rnd() * 150;
    const x = i * 72 - 10;
    ctx.fillStyle = i % 2 ? '#2a2f63' : '#232857';
    ctx.fillRect(x, FH - 70 - h, w, h);
    ctx.fillStyle = '#f2c66d';
    for (let y = FH - 60 - h; y < FH - 90; y += 26) for (let xx = x + 10; xx < x + w - 12; xx += 20) if (rnd() > 0.4) ctx.fillRect(xx, y, 9, 12);
  }
  ctx.fillStyle = '#171a38'; ctx.fillRect(0, FH - 70, FW, 70);
  ctx.fillStyle = '#e8e2cf';
  for (let x = 10; x < FW; x += 70) ctx.fillRect(x, FH - 38, 36, 5);
  // a small car moving
  const cx = lerp(60, FW - 140, p);
  ctx.fillStyle = '#ef4b2b';
  ctx.beginPath(); ctx.roundRect(cx, FH - 62, 90, 30, 8); ctx.fill();
  ctx.fillStyle = '#1c1916';
  ctx.beginPath(); ctx.arc(cx + 20, FH - 30, 10, 0, Math.PI * 2); ctx.arc(cx + 70, FH - 30, 10, 0, Math.PI * 2); ctx.fill();
}

// noise fields
const noiseCache = new Map();
function noiseCanvas(seed) {
  if (noiseCache.has(seed)) return noiseCache.get(seed);
  const c = document.createElement('canvas');
  c.width = FW / 2; c.height = FH / 2;
  const x = c.getContext('2d');
  const img = x.createImageData(c.width, c.height);
  const r = mulberry32(seed * 7919 + 17);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r();
    img.data[i] = 90 + v * 150 + r() * 20;
    img.data[i + 1] = 80 + r() * 150;
    img.data[i + 2] = 110 + r() * 140;
    img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  noiseCache.set(seed, c);
  if (noiseCache.size > 40) noiseCache.delete(noiseCache.keys().next().value);
  return c;
}

const frameCache = new Map();
function baseFrame(kind, p, morph) {
  const key = kind + '|' + p.toFixed(3) + '|' + (morph || 0).toFixed(2);
  if (frameCache.has(key)) return frameCache.get(key);
  const c = document.createElement('canvas');
  c.width = FW; c.height = FH;
  const x = c.getContext('2d');
  if (kind === 'city') drawCity(x, p); else drawLake(x, p, morph);
  frameCache.set(key, c);
  if (frameCache.size > 80) frameCache.delete(frameCache.keys().next().value);
  return c;
}

// compose a frame with noise amount a (1 = pure noise)
const comp = document.createElement('canvas');
comp.width = FW; comp.height = FH;
const compCtx = comp.getContext('2d');
function composeFrame(kind, p, morph, noiseAmt, t, seedOff) {
  const x = compCtx;
  x.globalAlpha = 1;
  x.drawImage(baseFrame(kind, p, morph), 0, 0);
  if (noiseAmt > 0.001) {
    const seed = Math.floor(t * 9) % 12 + (seedOff || 0) * 13;
    x.globalAlpha = Math.pow(noiseAmt, 0.8);
    x.imageSmoothingEnabled = false;
    x.drawImage(noiseCanvas(seed), 0, 0, FW, FH);
    x.imageSmoothingEnabled = true;
    x.globalAlpha = 1;
  }
  return comp;
}

// ---------- three ----------
const stage = $('#stage');
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setClearColor(0xefe7d8, 1);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
let SW = 1, SH = 1;

function resize() {
  const r = stage.getBoundingClientRect();
  SW = Math.max(1, Math.round(r.width));
  SH = Math.max(1, Math.round(r.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  renderer.setPixelRatio(dpr);
  renderer.setSize(SW, SH, false);
  camera.left = -SW / 2; camera.right = SW / 2; camera.top = SH / 2; camera.bottom = -SH / 2;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
resize();

// background dots pattern via a plane
{
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#efe7d8'; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#dfd3bf'; x.beginPath(); x.arc(32, 32, 3.2, 0, Math.PI * 2); x.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshBasicMaterial({ map: tex }));
  m.position.z = -50;
  scene.add(m);
  window.__bgTex = tex;
}

function makePlane(w, h) {
  const c = document.createElement('canvas');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.scale.set(w, h, 1);
  scene.add(mesh);
  return { mesh, canvas: c, tex, mat };
}

// shadow plane
function makeShadow() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 10, 64, 64, 64);
  g.addColorStop(0, 'rgba(70,50,20,.28)'); g.addColorStop(1, 'rgba(70,50,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  scene.add(mesh);
  return mesh;
}

// frame cards
const NFRAMES = 5;
const cards = [];
for (let i = 0; i < NFRAMES; i++) {
  const card = makePlane(1, 1);
  card.shadow = makeShadow();
  card.canvas.width = FW + 36; card.canvas.height = FH + 36;
  cards.push(card);
}
// prompt card
const promptCard = makePlane(1, 1);
promptCard.shadow = makeShadow();

// token chips and vector bars are drawn on one overlay canvas plane covering the stage
const overlay = makePlane(1, 1);

// consistency links
const linkGroup = new THREE.Group();
scene.add(linkGroup);
const links = [];
for (let i = 0; i < NFRAMES - 1; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x2447e8, transparent: true }));
  linkGroup.add(m);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0x2447e8, transparent: true }));
  linkGroup.add(dot);
  links.push({ m, dot });
}

function paintCard(card, src, alpha, border) {
  const c = card.canvas, x = c.getContext('2d');
  const W = c.width, H = c.height;
  x.clearRect(0, 0, W, H);
  x.fillStyle = '#fffaf3';
  x.beginPath(); x.roundRect(0, 0, W, H, 26); x.fill();
  x.save();
  x.beginPath(); x.roundRect(18, 18, W - 36, H - 36, 14); x.clip();
  if (src) x.drawImage(src, 18, 18, W - 36, H - 36);
  else { x.fillStyle = '#e6dccb'; x.fillRect(18, 18, W - 36, H - 36); }
  x.restore();
  x.lineWidth = 6;
  x.strokeStyle = border || '#e2d7c5';
  x.beginPath(); x.roundRect(3, 3, W - 6, H - 6, 26); x.stroke();
  card.tex.needsUpdate = true;
  card.mat.opacity = alpha;
}

// ---------- tags ----------
const tagsEl = $('#tags');
const tagPool = [];
function tag(i, text, x, y, cls, alpha) {
  let el = tagPool[i];
  if (!el) { el = document.createElement('div'); el.className = 'tag'; tagsEl.appendChild(el); tagPool[i] = el; }
  el.textContent = text;
  el.className = 'tag' + (cls ? ' ' + cls : '');
  el.style.left = (x + SW / 2) + 'px';
  el.style.top = (SH / 2 - y) + 'px';
  el.style.opacity = alpha;
  el.style.display = alpha > 0.01 ? 'block' : 'none';
}
function hideTagsFrom(n) { for (let i = n; i < tagPool.length; i++) tagPool[i].style.display = 'none'; }

// ---------- layout helpers ----------
function fitRow(n, gap, aspect, maxW, maxH) {
  // returns card width/height for n cards in a row
  let w = (maxW - gap * (n - 1)) / n;
  let h = w / aspect;
  if (h > maxH) { h = maxH; w = h * aspect; }
  return { w, h };
}

const CARD_ASPECT = (FW + 36) / (FH + 36);

// ---------- render loop ----------
let lastT = performance.now();
const vis = { s: [0, 0, 0, 0, 0, 0] };

function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;
  const local = (now - state.stepStart) / 1000;

  // ease visibility of each step
  for (let i = 0; i < 6; i++) {
    const target = i === state.step ? 1 : 0;
    vis.s[i] += (target - vis.s[i]) * Math.min(1, dt * 7);
    if (Math.abs(target - vis.s[i]) < 0.002) vis.s[i] = target;
  }
  state.denoise += (state.denoiseTarget - state.denoise) * Math.min(1, dt * 10);
  for (const k of ['jump', 'morph', 'short']) state.glitch[k] += ((state.glitchOn[k] ? 1 : 0) - state.glitch[k]) * Math.min(1, dt * 6);
  for (const k of ['length', 'scenes', 'rules']) state.fix[k] += ((state.fixOn[k] ? 1 : 0) - state.fix[k]) * Math.min(1, dt * 6);
  paintSlider();

  draw(t, local);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function setCard(card, x, y, w, h, rot, z) {
  card.mesh.position.set(x, y, z || 0);
  card.mesh.scale.set(w, h, 1);
  card.mesh.rotation.z = rot || 0;
  card.shadow.position.set(x + w * 0.02, y - h * 0.05, (z || 0) - 0.5);
  card.shadow.scale.set(w * 1.15, h * 1.2, 1);
  card.shadow.rotation.z = rot || 0;
}

function hideCard(card) { card.mat.opacity = 0; card.shadow.material.opacity = 0; card.mesh.visible = false; card.shadow.visible = false; }
function showCard(card, a) { card.mesh.visible = a > 0.01; card.shadow.visible = a > 0.01; card.shadow.material.opacity = a; }

function draw(t, local) {
  const portrait = SH > SW * 0.95;
  let tagN = 0;
  cards.forEach(hideCard);
  hideCard(promptCard);
  overlay.mat.opacity = 0; overlay.mesh.visible = false;
  links.forEach(l => { l.m.material.opacity = 0; l.dot.material.opacity = 0; });

  const pad = Math.min(SW, SH) * 0.06;

  // ----- step 1: tokens -----
  if (vis.s[0] > 0.01) {
    const a = vis.s[0];
    const lt = state.step === 0 ? local : 3;
    drawTokens(t, lt, a, portrait);
    tagN = tokensTags(tagN, lt, a, portrait);
  }

  // ----- step 2 and 3: single big frame -----
  const a23 = Math.max(vis.s[1], vis.s[2]);
  if (a23 > 0.01) {
    const card = cards[0];
    const maxW = SW - pad * 2, maxH = SH - pad * 2 - SH * 0.12;
    let w = Math.min(maxW, maxH * CARD_ASPECT) * 0.92;
    let h = w / CARD_ASPECT;
    const y = SH * 0.04;
    let noiseAmt, kind = 'lake';
    if (vis.s[1] >= vis.s[2]) noiseAmt = 1;
    else noiseAmt = 1 - state.denoise;
    const src = composeFrame(kind, 0.5, 0, noiseAmt, t, 0);
    paintCard(card, src, a23, noiseAmt > 0.5 ? '#cfc3b0' : '#b9c3f8');
    const bob = Math.sin(t * 1.2) * 4;
    setCard(card, 0, y + bob, w, h, Math.sin(t * 0.6) * 0.012, 1);
    showCard(card, a23);
    const label = vis.s[1] >= vis.s[2] ? 'Pure noise' : (state.denoise > 0.92 ? 'Clear frame' : state.denoise < 0.08 ? 'Pure noise' : 'Taking shape');
    const cls = label === 'Clear frame' ? 'cobalt' : '';
    tag(tagN++, label, 0, y + bob - h / 2 - 34, cls, a23);
  }

  // ----- steps 4, 5, 6: row of frames -----
  const a456 = Math.max(vis.s[3], vis.s[4], vis.s[5]);
  if (a456 > 0.01) {
    tagN = drawRow(t, local, a456, portrait, tagN);
  }

  hideTagsFrom(tagN);
}

// token layout stored for tags
let tokenLayout = null;
function drawTokens(t, lt, a, portrait) {
  overlay.mesh.visible = true;
  overlay.mat.opacity = a;
  const c = overlay.canvas;
  const dpr = 2;
  if (c.width !== SW * dpr || c.height !== SH * dpr) { c.width = SW * dpr; c.height = SH * dpr; }
  overlay.mesh.scale.set(SW, SH, 1);
  overlay.mesh.position.set(0, 0, 2);
  const x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, SW, SH);

  // phases: 0..0.8 sentence together, 0.8..2.0 split into tokens, 2.0..3.4 vectors grow
  const split = easeOut((lt - 0.6) / 1.1);
  const vec = easeOut((lt - 2.0) / 1.2);

  const words = PROMPT;
  const fontSize = Math.round(clamp(SW * 0.052, 26, 58));
  x.font = '600 ' + fontSize + 'px Outfit, sans-serif';
  const gapJoined = fontSize * 0.32;
  const gapSplit = fontSize * 0.75;
  const padX = fontSize * 0.42, padY = fontSize * 0.3;
  const widths = words.map(w => x.measureText(w).width);
  const chipW = widths.map(w => w + padX * 2);
  const totalJoined = widths.reduce((s, w) => s + w, 0) + gapJoined * (words.length - 1);
  const totalSplit = chipW.reduce((s, w) => s + w, 0) + gapSplit * (words.length - 1);
  const scaleFit = Math.min(1, (SW * 0.9) / totalSplit);
  x.save();
  x.translate(SW / 2, SH / 2);
  x.scale(scaleFit, scaleFit);

  const yLine = -SH * 0.16 / scaleFit;
  const chipH = fontSize + padY * 2;

  // positions
  let jx = -totalJoined / 2;
  let sx = -totalSplit / 2;
  const centers = [];
  words.forEach((w, i) => {
    const joinedCx = jx + widths[i] / 2;
    const splitCx = sx + chipW[i] / 2;
    jx += widths[i] + gapJoined;
    sx += chipW[i] + gapSplit;
    centers.push(lerp(joinedCx, splitCx, split));
  });

  // prompt bubble behind when joined
  const bubbleA = 1 - split;
  if (bubbleA > 0.01) {
    x.globalAlpha = bubbleA;
    x.fillStyle = '#fffaf3';
    x.strokeStyle = '#ddd2c0'; x.lineWidth = 3;
    x.beginPath(); x.roundRect(-totalJoined / 2 - fontSize * 0.9, yLine - chipH / 2 - 6, totalJoined + fontSize * 1.8, chipH + 12, 22); x.fill(); x.stroke();
    x.globalAlpha = 1;
  }

  words.forEach((w, i) => {
    const cx = centers[i];
    const appear = easeOut((lt - 0.05 * i) / 0.5);
    x.globalAlpha = appear;
    if (split > 0.01) {
      x.fillStyle = i % 2 ? '#e3e7fd' : '#fde4dd';
      x.strokeStyle = i % 2 ? '#2447e8' : '#ef4b2b';
      x.lineWidth = 2.5;
      x.globalAlpha = appear * split;
      x.beginPath(); x.roundRect(cx - chipW[i] / 2, yLine - chipH / 2, chipW[i], chipH, 14); x.fill(); x.stroke();
      x.globalAlpha = appear;
    }
    x.fillStyle = '#1d1a17';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '600 ' + fontSize + 'px Outfit, sans-serif';
    x.fillText(w, cx, yLine + 1);
    x.globalAlpha = 1;
  });

  // vectors
  const rnd = mulberry32(42);
  const barN = 6;
  const vTop = yLine + chipH / 2 + fontSize * 1.3;
  const vH = Math.min(SH * 0.34 / scaleFit, fontSize * 5.2);
  const barW = Math.max(6, fontSize * 0.2);
  const barGap = barW * 0.55;
  words.forEach((w, i) => {
    const cx = centers[i];
    const groupW = barN * barW + (barN - 1) * barGap;
    for (let b = 0; b < barN; b++) {
      const hv = 0.25 + rnd() * 0.75;
      const delay = i * 0.06 + b * 0.03;
      const g = easeOut((vec - delay) / 0.6);
      const bh = vH * hv * g;
      const bx = cx - groupW / 2 + b * (barW + barGap);
      const hue = b % 3;
      x.fillStyle = hue === 0 ? '#2447e8' : hue === 1 ? '#ef4b2b' : '#1d1a17';
      x.globalAlpha = g;
      x.beginPath(); x.roundRect(bx, vTop + (vH - bh), barW, bh, barW / 2); x.fill();
    }
    // connector
    x.globalAlpha = vec * 0.8;
    x.strokeStyle = '#b8ab97'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(cx, yLine + chipH / 2 + 4); x.lineTo(cx, vTop - 8); x.stroke();
    x.globalAlpha = 1;
  });
  x.restore();
  overlay.tex.needsUpdate = true;

  tokenLayout = { yLine: SH / 2 - (SH / 2 + yLine * scaleFit), split, vec, scaleFit, yTopLine: -(yLine * scaleFit), chipH: chipH * scaleFit, vTop: -(vTop * scaleFit), vH: vH * scaleFit };
}

function tokensTags(n, lt, a, portrait) {
  if (!tokenLayout) return n;
  const L = tokenLayout;
  const topY = L.yTopLine + L.chipH / 2 + 46;
  if (L.split < 0.5) tag(n++, 'Your prompt', 0, topY, '', a * (1 - L.split * 2));
  else tag(n++, 'Tokens', 0, topY, 'coral', a * ((L.split - 0.5) * 2));
  if (L.vec > 0.05) tag(n++, 'Meaning, as numbers', 0, L.vTop - L.vH - 40, 'cobalt', a * L.vec);
  return n;
}

function drawRow(t, local, a, portrait, tagN) {
  const step = state.step;
  // glitch amounts depend on step
  let jump = 0, morph = 0, short = 0;
  if (step === 4 || (step !== 5 && vis.s[4] > vis.s[5] && vis.s[4] > vis.s[3])) {
    jump = state.glitch.jump; morph = state.glitch.morph; short = state.glitch.short;
  }
  if (step === 5 || vis.s[5] >= Math.max(vis.s[3], vis.s[4])) {
    jump = 1 - state.fix.scenes; morph = 1 - state.fix.rules; short = 1 - state.fix.length;
  }
  if (vis.s[3] > vis.s[4] && vis.s[3] > vis.s[5]) { jump = 0; morph = 0; short = 0; }

  const gap = Math.max(12, SW * 0.018);
  const pad = Math.min(SW, SH) * 0.05;
  let layout;
  if (portrait && SW < 900) {
    // still a row, smaller
  }
  const { w, h } = fitRow(NFRAMES, gap, CARD_ASPECT, SW - pad * 2, SH * 0.5);
  const totalW = w * NFRAMES + gap * (NFRAMES - 1);
  const x0 = -totalW / 2 + w / 2;
  const y = SH * 0.06;

  const appear = state.step >= 3 ? easeOut(local / 0.8) : 1;

  for (let i = 0; i < NFRAMES; i++) {
    const card = cards[i];
    const p = i / (NFRAMES - 1);
    let kind = 'lake';
    let m = 0;
    let missing = false;
    if (jump > 0.01 && (i === 2 || i === 3)) kind = 'city';
    if (morph > 0.01) m = morph * (0.35 + 0.65 * (i / (NFRAMES - 1)));
    if (short > 0.01 && i >= 3) missing = true;

    let src = null;
    let border = '#e2d7c5';
    if (missing) {
      border = '#f6b5a6';
    } else {
      // crossfade city by drawing city when jump strong; partial jump blends alpha
      src = composeFrame(kind, p, m, 0, t, 0);
      if (kind === 'city') border = '#f6b5a6';
      if (m > 0.3) border = '#f6b5a6';
    }
    const ai = a * clamp(appear * 1.4 - i * 0.08);
    paintCard(card, src, ai, border);
    if (missing) {
      // dashed empty look already blank; draw a coral slash? keep clean: draw text on card
      const c = card.canvas, x = c.getContext('2d');
      x.fillStyle = '#ef4b2b';
      x.font = '600 44px Outfit, sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('Missing', c.width / 2, c.height / 2);
      card.tex.needsUpdate = true;
    }
    const slide = (1 - clamp(appear * 1.4 - i * 0.08)) * 40;
    const bob = Math.sin(t * 1.1 + i * 0.7) * 3;
    // jump shakes the jumped frames
    const shake = kind === 'city' ? Math.sin(t * 9 + i) * 3 * jump : 0;
    setCard(card, x0 + i * (w + gap), y + bob + shake - slide, w, h, 0, 1);
    showCard(card, ai);
  }

  // links under frames
  const linkY = y - h / 2 - Math.max(26, h * 0.16);
  for (let i = 0; i < NFRAMES - 1; i++) {
    const l = links[i];
    const xa = x0 + i * (w + gap);
    const xb = x0 + (i + 1) * (w + gap);
    let broken = false;
    if (jump > 0.5 && (i === 1 || i === 3)) broken = true;
    if (morph > 0.5 && i >= 2) broken = true;
    if (short > 0.5 && i >= 2) broken = true;
    const col = broken ? 0xef4b2b : 0x2447e8;
    l.m.material.color.setHex(col);
    l.dot.material.color.setHex(col);
    const len = (xb - xa) * (broken ? 0.45 : 1);
    l.m.scale.set(len, broken ? 5 : 6, 1);
    l.m.position.set((xa + xb) / 2, linkY, 0.5);
    l.m.material.opacity = a * 0.95;
    l.dot.scale.set(broken ? 9 : 8, broken ? 9 : 8, 1);
    l.dot.position.set(xb, linkY, 0.6);
    l.dot.material.opacity = a;
  }
  // first dot
  const anyBroken = jump > 0.5 || morph > 0.5 || short > 0.5;
  const labelY = linkY - 46;
  if (!anyBroken) tag(tagN++, 'Same boat, smooth motion', 0, labelY, 'cobalt', a);
  else {
    const names = [];
    if (jump > 0.5) names.push('Scene jumps');
    if (morph > 0.5) names.push('Morphing');
    if (short > 0.5) names.push('Cut short');
    tag(tagN++, names.join(', '), 0, labelY, 'coral', a);
  }
  return tagN;
}

// ---------- demo choreography for recording ----------
const cursor = $('#cursor');
function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

// timeline events in seconds
const DEMO = [];
function buildDemo() {
  // returns list of {t, type, ...}
  const ev = [];
  const stepBtn = i => () => stepsEl.children[i];
  // start on step 1 already
  ev.push({ t: 3.6, type: 'click', el: stepBtn(1) });
  ev.push({ t: 6.6, type: 'click', el: stepBtn(2) });
  ev.push({ t: 7.6, type: 'dragStart', el: () => $('#slider') });
  ev.push({ t: 10.2, type: 'dragEnd' });
  ev.push({ t: 11.0, type: 'click', el: stepBtn(3) });
  ev.push({ t: 14.2, type: 'click', el: stepBtn(4) });
  ev.push({ t: 15.2, type: 'click', el: () => document.querySelector('[data-glitch=jump]') });
  ev.push({ t: 16.4, type: 'click', el: () => document.querySelector('[data-glitch=morph]') });
  ev.push({ t: 17.6, type: 'click', el: () => document.querySelector('[data-glitch=short]') });
  ev.push({ t: 19.0, type: 'click', el: stepBtn(5) });
  ev.push({ t: 20.2, type: 'click', el: () => document.querySelector('[data-fix=length]') });
  ev.push({ t: 21.8, type: 'click', el: () => document.querySelector('[data-fix=scenes]') });
  ev.push({ t: 23.4, type: 'click', el: () => document.querySelector('[data-fix=rules]') });
  return ev;
}

let demoEvents = null;
let fired = new Set();
let cursorPos = { x: 540, y: 1100 };
let dragInfo = null;

function demoAt(t) {
  if (!demoEvents) demoEvents = buildDemo();
  cursor.classList.add('show');
  const evs = demoEvents;
  // anchors: each target position is cached the first time its element is on screen
  if (!window.__anchors) window.__anchors = {};
  const cache = window.__anchors;
  evs.forEach((e, i) => {
    if (cache[i]) return;
    if (e.type === 'click') {
      const el = e.el();
      if (el) { const q = centerOf(el); cache[i] = { t: e.t, x: q.x, y: q.y }; }
    } else if (e.type === 'dragStart') {
      const el = e.el();
      if (el) { const r = el.getBoundingClientRect(); cache[i] = { t: e.t, x: r.left + 14, y: r.top + r.height / 2 }; }
    } else if (e.type === 'dragEnd') {
      const el = document.querySelector('#slider');
      if (el) { const r = el.getBoundingClientRect(); cache[i] = { t: e.t, x: r.right - 14, y: r.top + r.height / 2 }; }
    }
  });
  const A = [{ t: 0, x: 700, y: 1230 }];
  evs.forEach((e, i) => { if (cache[i]) A.push(cache[i]); });
  let pos = { x: A[0].x, y: A[0].y };
  for (let i = 0; i < A.length - 1; i++) {
    const a = A[i], b = A[i + 1];
    if (t >= a.t && t <= b.t) {
      const moveStart = Math.max(a.t + 0.2, b.t - 0.85);
      const k = smooth((t - moveStart) / Math.max(0.001, b.t - moveStart));
      pos = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
      break;
    }
    if (t > b.t) pos = { x: b.x, y: b.y };
  }
  if (t > A[A.length - 1].t) pos = { x: A[A.length - 1].x, y: A[A.length - 1].y };
  // dragging overrides x
  const ds = evs.find(e => e.type === 'dragStart');
  const de = evs.find(e => e.type === 'dragEnd');
  let down = false;
  if (ds && de && t >= ds.t && t <= de.t + 0.05) {
    const r = $('#slider').getBoundingClientRect();
    const k = smooth((t - ds.t) / (de.t - ds.t));
    pos = { x: lerp(r.left + 14, r.right - 14, k), y: r.top + r.height / 2 };
    state.denoiseTarget = k;
    down = true;
  }
  // fire clicks
  evs.forEach((e, i) => {
    if (e.type === 'click' && t >= e.t && !fired.has(i)) {
      fired.add(i);
      e.el().click();
    }
  });
  const clickNear = evs.some(e => e.type === 'click' && t >= e.t && t < e.t + 0.18);
  cursor.classList.toggle('down', down || clickNear);
  const rip = cursor.querySelector('.ripple');
  const ce = evs.find(e => e.type === 'click' && t >= e.t && t < e.t + 0.45);
  if (ce) {
    const k = (t - ce.t) / 0.45;
    rip.style.opacity = String(1 - k);
    rip.style.transform = 'scale(' + (1 + k * 2.2) + ')';
  } else rip.style.opacity = '0';
  cursor.style.transform = 'translate(' + (pos.x - 4) + 'px,' + (pos.y - 2) + 'px)';
}

if (REC) {
  window.__recordFrame = t => { demoAt(t); };
}

// ---------- boot ----------
async function boot() {
  await document.fonts.ready;
  goStep(0);
  state.stepStart = performance.now();
  resize();
  window.__bgTex.repeat.set(6000 / 34, 6000 / 34);
  requestAnimationFrame(frame);
  window.__ready = true;
}
boot();
window.addEventListener('resize', () => { resize(); if (window.__bgTex) window.__bgTex.repeat.set(6000 / 34, 6000 / 34); });
