// محرك "رياضيات": كل إطار دالة في الزمن فقط، draw(t) — بدون عشوائية ولا حالة محفوظة.
const W = 1080, H = 1920, CX = 540, CY = 960, TAU = Math.PI * 2;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => cl((t - a) / (b - a));
const mix = (a, b, k) => a + (b - a) * k;
const outExpo = k => k >= 1 ? 1 : 1 - 2 ** (-10 * k);
const inExpo = k => k <= 0 ? 0 : 2 ** (10 * k - 10);
const inOut = k => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
const outBack = k => 1 + 2.3 * (k - 1) ** 3 + 1.3 * (k - 1) ** 2;
const DISPLAY = 'Lalezar', BODY = 'Cairo';
const THEMES = {
  space: { accent: '#FC7918', accent2: '#D9445A', bg1: '#0A0916', bg2: '#2B2748', text: '#FFFFFF', box: '#F4F1EA' }, // النموذج 1
  paper: { accent: '#2E17A8', accent2: '#F0862B', bg1: '#F1F0EC', bg2: '#FFFFFF', text: '#17151F', box: '#D3F36B', onAccent: '#FFFFFF', onBox: '#17151F' }, // النموذج 2
  museum: { accent: '#E3120B', accent2: '#8E0B07', bg1: '#FFFFFF', bg2: '#8C8C8C', text: '#111111', box: '#E3120B', onAccent: '#FFFFFF', onBox: '#FFFFFF' }, // النموذج 3
};
let MUSEUM = false, PAPER = false, C, P, IMG = {}, TL = [], TOTAL = 0;
let c; // السياق الحالي
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
const save = f => { c.save(); f(); c.restore(); };

function circle(x, y, r, { fill, stroke, lw = 4, glow = 0, a = 1 } = {}) {
  if (r <= 0 || a <= 0) return;
  save(() => {
    c.globalAlpha *= a;
    if (glow) { c.shadowColor = P.accent; c.shadowBlur = glow; }
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  });
}
function line(x1, y1, x2, y2, col, lw = 3, a = 1) {
  save(() => { c.globalAlpha *= a; c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); });
}

// نص كلمة-كلمة من اليمين. [كلمة] = الكلمة المحورية: لون التمييز ثم مربع يمسح من اليمين لليسار.
function text(str, y, size, t, { x = CX, t0 = 0, step = .13, out = 1e9, font = DISPLAY, col = P.text, box = true, a = 1, max = 920, weight = '' } = {}) {
  const tokens = []; let hot = false;
  for (const w of str.split(/\s+/).filter(Boolean)) {
    if (w.startsWith('[')) hot = true;
    tokens.push({ w: w.replace(/[\[\]]/g, ''), hot });
    if (/\]/.test(w)) hot = false;
  }
  const rtl = /[\u0600-\u06ff]/.test(str);
  const measure = s => { c.font = `${weight} ${s}px ${font}`; const sp = s * .24; tokens.forEach(k => k.wd = c.measureText(k.w).width); return tokens.reduce((n, k) => n + k.wd, 0) + sp * (tokens.length - 1); };
  let total = measure(size); if (total > max) { size *= max / total; total = measure(size); }
  const sp = size * .24, o = 1 - seg(t, out, out + .22);
  let px = x + (rtl ? total / 2 : -total / 2);
  tokens.forEach((k, i) => { k.l = rtl ? px - k.wd : px; px += (rtl ? -1 : 1) * (k.wd + sp); k.i = i; });
  save(() => {
    c.globalAlpha *= a * o; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.direction = rtl ? 'rtl' : 'ltr';
    c.font = `${weight} ${size}px ${font}`;
    const hots = tokens.filter(k => k.hot);
    let wipe = 0, bx, bw;
    if (hots.length && box) {
      const b0 = t0 + tokens.length * step + .3;
      wipe = outExpo(seg(t, b0, b0 + .4));
      bx = Math.min(...hots.map(k => k.l)) - 16; bw = Math.max(...hots.map(k => k.l + k.wd)) + 16 - bx;
    }
    const word = (k, color) => {
      const p = outExpo(seg(t, t0 + k.i * step, t0 + k.i * step + .45));
      save(() => { c.globalAlpha *= p; if ((PAPER || MUSEUM) && p < .97) c.filter = `blur(${(14 * (1 - p)).toFixed(1)}px)`; c.fillStyle = color; c.fillText(k.w, k.l + k.wd / 2, y + (1 - p) * 46); });
    };
    tokens.forEach(k => word(k, k.hot ? P.accent : col));
    if (wipe > 0) save(() => { // الكلمة تتحول لداكنة داخل المربع: التباين محفوظ دائماً
      c.beginPath(); c.rect(rtl ? bx + bw * (1 - wipe) : bx, y - size * .9, bw * wipe, size * 1.25); c.clip();
      c.fillStyle = P.box; c.fillRect(bx, y - size * .9, bw, size * 1.25);
      hots.forEach(k => word(k, P.onBox));
    });
  });
}

// k = نسبة الرسم 0..1. الحلزون r = R·u^1.25 والسماكة تكبر مع الزاوية.
function spiral(x, y, R, k, { grad = true, col, a = 1, rot = 0, lw = .15, turns = 2.3, shine = 0 } = {}) {
  if (k <= 0) return;
  save(() => {
    c.globalAlpha *= a; c.translate(x, y); c.rotate(rot);
    let ink = col || P.accent;
    if (grad) { ink = c.createLinearGradient(-R, R * .4, R, -R * .2); ink.addColorStop(0, P.accent2); ink.addColorStop(1, P.accent); }
    const N = 260, end = Math.floor(N * k), pt = i => { const u = i / N, r = R * (.06 + .94 * u ** 1.25), th = u * turns * TAU - Math.PI / 2 - turns * TAU; return [r * Math.cos(th), r * Math.sin(th)]; };
    c.fillStyle = ink; c.beginPath();
    // غلاف واحد بدون تداخل حتى ما تظهر العقد عند الشفافية
    const L = [], Q = [];
    for (let i = 0; i <= end; i++) { const [px, py] = pt(i), [qx, qy] = pt(i + 1), d = Math.hypot(qx - px, qy - py) || 1, w = R * lw * (.3 + .7 * i / N) / 2, nx = -(qy - py) / d * w, ny = (qx - px) / d * w; L.push([px + nx, py + ny]); Q.push([px - nx, py - ny]); }
    L.concat(Q.reverse()).forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill();
    const [ex, ey] = pt(end), ew = R * lw * (.3 + .7 * end / N) / 2, [sx, sy] = pt(0);
    c.beginPath(); c.arc(ex, ey, ew, 0, TAU); c.fill(); c.beginPath(); c.arc(sx, sy, R * lw * .15, 0, TAU); c.fill();
    if (shine > 0 && k < 1) circle(ex, ey, ew * 1.1, { fill: '#fff', glow: 40, a: shine });
  });
}

function star4(x, y, R, rot, col, a = 1) {
  save(() => { c.globalAlpha *= a; c.translate(x, y); c.rotate(rot); const g = c.createLinearGradient(0, -R, 0, R); g.addColorStop(0, col); g.addColorStop(1, rgba(P.text, 1)); c.fillStyle = g; c.shadowColor = rgba(P.text, .3); c.shadowBlur = 30; c.shadowOffsetY = 14;
    c.beginPath(); c.moveTo(0, -R); for (let i = 1; i <= 4; i++) { const b = i * Math.PI / 2 - Math.PI / 2, m = b - Math.PI / 4; c.quadraticCurveTo(R * .22 * Math.cos(m), R * .22 * Math.sin(m), R * Math.cos(b), R * Math.sin(b)); } c.fill(); });
}
function paper(t) { // دفتر مربعات + قوس كبير + نجمتان في الزوايا
  c.fillStyle = P.bg1; c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(CX, 800, 100, CX, 800, 1300); g.addColorStop(0, P.bg2); g.addColorStop(1, rgba(P.bg2, 0)); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (const [s, a, lw] of [[45, .05, 1], [180, .11, 2]]) save(() => { c.globalAlpha = a; c.strokeStyle = P.text; c.lineWidth = lw; c.beginPath(); for (let x = 0; x <= W; x += s) { c.moveTo(x, 0); c.lineTo(x, H); } for (let y = t * 8 % s; y < H; y += s) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke(); });
  save(() => { c.globalAlpha = .05; c.strokeStyle = P.text; c.lineWidth = 70; c.beginPath(); c.arc(-250, 420, 1250, .15 + t * .02, 1.35 + t * .02); c.stroke(); });
  star4(1030, 150, 130, Math.sin(t * .9) * .35, P.accent2); star4(40, 1790, 150, -Math.sin(t * .8) * .35, P.accent);
}
function background(t, heat) {
  if (PAPER) return paper(t);
  if (MUSEUM) { const g = c.createRadialGradient(CX, 960, 380, CX, 960, 1200); g.addColorStop(0, P.bg1); g.addColorStop(1, P.bg2); c.fillStyle = g; c.fillRect(0, 0, W, H); return; }
  c.fillStyle = P.bg1; c.fillRect(0, 0, W, H);
  const glow = (x, y, r, col, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(0, 0, W, H); };
  const d = Math.sin(t * .5) * 60;
  glow(300, -150 + d, 1300, P.bg2, .95);
  glow(-120, 480 - d, 760, P.accent2, mix(.32, .5, heat));
  glow(1240, 1050 + d, 720, P.accent, mix(.2, .3, heat));
  if (heat > 0) save(() => { // شبكة هندسية: تظهر فقط بعد لحظة الحل
    c.globalAlpha = .13 * heat; c.strokeStyle = P.text; c.lineWidth = 1.5; const s = 135, sh = t * 6 % s;
    c.beginPath(); for (let x = CX % s; x < W; x += s) { c.moveTo(x, 0); c.lineTo(x, H); } for (let y = sh; y < H; y += s) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke();
    const v = c.createRadialGradient(CX, CY, 350, CX, CY, 1050); v.addColorStop(0, rgba(P.bg1, 0)); v.addColorStop(1, rgba(P.bg1, .9)); c.globalAlpha = heat; c.fillStyle = v; c.fillRect(0, 0, W, H);
  });
}

// الشعار الافتراضي: دائرة، ثم مثلث مرسوم داخلها، ثم المركز
function geo(y, R, k) {
  if (k <= 0) return;
  const V = [0, 1, 2, 3].map(i => { const a = -Math.PI / 2 + i * TAU / 3; return [CX + R * Math.cos(a), y + R * Math.sin(a)]; }), tri = seg(k, .4, 1) * 3, g = c.createLinearGradient(CX - R, y + R, CX + R, y - R);
  g.addColorStop(0, P.accent2); g.addColorStop(1, P.accent);
  save(() => { c.strokeStyle = g; c.lineWidth = R * .1; c.lineCap = c.lineJoin = 'round'; const e = -Math.PI / 2 + TAU * seg(k, 0, .65); c.beginPath(); c.arc(CX, y, R, -Math.PI / 2, e); c.stroke();
    c.strokeStyle = P.text; c.lineWidth = R * .055; c.beginPath(); c.moveTo(...V[0]); for (let i = 0; i < Math.ceil(tri); i++) { const f = Math.min(1, tri - i); c.lineTo(mix(V[i][0], V[i + 1][0], f), mix(V[i][1], V[i + 1][1], f)); } if (tri > 0) c.stroke();
    if (k < .65) circle(CX + R * Math.cos(e), y + R * Math.sin(e), R * .09, { fill: '#fff', glow: 40 }); });
  circle(CX, y, R * .13 * outBack(seg(k, .8, 1)), { fill: P.accent, glow: 30 });
}
// معادلات LaTeX → صور متجهة. tex() ترسم بارتفاع em محدد وتصغّر تلقائياً عند تجاوز max.
const TEX = {};
async function loadTex(src, col) {
  const key = src + col; if (TEX[key]) return;
  const el = MathJax.tex2svg(src, { display: true }).querySelector('svg');
  if (el.querySelector('[data-mjx-error]') || el.outerHTML.includes('merror')) throw new Error(`خطأ LaTeX: ${src}`);
  const [, , w, h] = el.getAttribute('viewBox').split(' ').map(Number);
  el.setAttribute('width', w / 1000 * 200); el.setAttribute('height', h / 1000 * 200); el.style.color = col;
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el).replace(/currentColor/g, col)); await im.decode();
  TEX[key] = { im, w: w / 1000, h: h / 1000 };
}
const texSize = (src, em, max) => { const q = TEX[src + P.text], k = Math.min(em, max / q.w); return [q.w * k, q.h * k]; };
function tex(src, x, y, em, { col = P.text, a = 1, max = 860, wipe = 1 } = {}) {
  const q = TEX[src + col], [w, h] = texSize(src, em, max); if (a <= 0 || wipe <= 0) return;
  save(() => { c.globalAlpha *= a; c.beginPath(); c.rect(x - w / 2 - 6, y - h / 2 - 6, (w + 12) * wipe, h + 12); c.clip(); c.drawImage(q.im, x - w / 2, y - h / 2, w, h); });
}

// صورة بقص cover داخل بطاقة، مع ضبابية عمق
const pic = (src, x, y, w, h, { r = 36, blur = 0, a = 1 } = {}) => save(() => { const im = IMG[src], k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k; c.globalAlpha *= a; if (blur > .5) c.filter = `blur(${blur.toFixed(1)}px)`; c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 40; c.shadowOffsetY = 16; c.fillStyle = '#222'; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, r); c.fill(); c.shadowColor = 'transparent'; c.clip(); c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x - w / 2, y - h / 2, w, h); });
function clouds(y, t, a = 1) { // طبقة ممتلئة: قاعدة متدرجة + نتوءات، حتى ما تظهر فراغات
  save(() => { c.globalAlpha *= a; const b = c.createLinearGradient(0, y - 60, 0, y + 330); b.addColorStop(0, 'rgba(226,226,230,0)'); b.addColorStop(1, 'rgba(226,226,230,.96)'); c.fillStyle = b; c.fillRect(0, y - 60, W, H);
    for (let i = 0; i < 34; i++) { const x = (i * 137 + t * 16 * (i % 3 + 1)) % 1560 - 240, yy = y + 70 + 60 * Math.sin(i * 2.1) + (i % 5) * 75, R = 150 + 60 * Math.sin(i * 5.3), l = 214 + (i * 37) % 38, g = c.createRadialGradient(x, yy, 0, x, yy, R); g.addColorStop(0, `rgba(${l},${l},${l + 3},.62)`); g.addColorStop(.5, `rgba(${l},${l},${l + 3},.3)`); g.addColorStop(1, `rgba(${l},${l},${l + 3},0)`); c.fillStyle = g; c.fillRect(x - R, yy - R, 2 * R, 2 * R); } }); }

function mark(y, R, k, a, o = {}) { // صورة الشعار إن وُجدت تنكشف بزاوية دوّارة، وإلا الشعار الهندسي
  if (!IMG.logo) return geo(y, R, k);
  if (k <= 0) return;
  save(() => {
    c.globalAlpha *= a; const s = R * 2.2 / Math.max(IMG.logo.width, IMG.logo.height), w = IMG.logo.width * s, h = IMG.logo.height * s;
    if (k < 1) { c.beginPath(); c.moveTo(CX, y); c.arc(CX, y, R * 2, -Math.PI / 2, -Math.PI / 2 + TAU * k); c.closePath(); c.clip(); }
    c.drawImage(IMG.logo, CX - w / 2, y - h / 2, w, h);
  });
}
function brand(y, size, t, t0, a = 1) {
  text(C.brand.name, y, size, t, { t0, a, box: false });
  if (C.brand.sub) save(() => {
    const p = outExpo(seg(t, t0 + .2, t0 + .8)); c.globalAlpha *= p * a; c.font = `700 ${size * .3}px ${BODY}`; c.letterSpacing = `${mix(60, size * .09, p)}px`;
    c.textAlign = 'center'; c.fillStyle = P.accent; c.direction = 'ltr'; c.fillText(C.brand.sub, CX, y + size * .48);
  });
}

const ICON = { // وحدة الرسم: مربع -1..1
  target: p => { p.arc(0, 0, .9, 0, TAU); p.moveTo(.5, 0); p.arc(0, 0, .5, 0, TAU); p.moveTo(.12, 0); p.arc(0, 0, .12, 0, TAU); },
  chart: p => { p.moveTo(-.9, -.9); p.lineTo(-.9, .9); p.lineTo(.9, .9); p.moveTo(-.6, .4); p.lineTo(-.15, -.1); p.lineTo(.2, .2); p.lineTo(.85, -.7); },
  cart: p => { p.moveTo(-1, -.8); p.lineTo(-.65, -.8); p.lineTo(-.35, .35); p.lineTo(.65, .35); p.lineTo(.9, -.45); p.lineTo(-.55, -.45); p.moveTo(-.1, .75); p.arc(-.22, .75, .12, 0, TAU); p.moveTo(.67, .75); p.arc(.55, .75, .12, 0, TAU); },
  camera: p => { p.rect(-.95, -.5, 1.9, 1.3); p.moveTo(.4, .15); p.arc(0, .15, .4, 0, TAU); p.moveTo(-.4, -.5); p.lineTo(-.25, -.8); p.lineTo(.25, -.8); p.lineTo(.4, -.5); },
  chat: p => { p.moveTo(-.9, -.7); p.lineTo(.9, -.7); p.lineTo(.9, .4); p.lineTo(-.2, .4); p.lineTo(-.6, .85); p.lineTo(-.6, .4); p.lineTo(-.9, .4); p.closePath(); p.moveTo(-.45, -.15); p.lineTo(.45, -.15); },
  truck: p => { p.rect(-1, -.6, 1.2, 1.05); p.moveTo(.2, -.2); p.lineTo(.65, -.2); p.lineTo(1, .12); p.lineTo(1, .45); p.lineTo(.2, .45); p.moveTo(-.42, .65); p.arc(-.6, .65, .18, 0, TAU); p.moveTo(.78, .65); p.arc(.6, .65, .18, 0, TAU); },
  tag: p => { p.moveTo(-.85, -.85); p.lineTo(.05, -.85); p.lineTo(.9, 0); p.lineTo(0, .9); p.lineTo(-.85, .05); p.closePath(); p.moveTo(-.33, -.45); p.arc(-.45, -.45, .12, 0, TAU); },
  star: p => { for (let i = 0; i <= 10; i++) { const r = i % 2 ? .42 : 1, a = i * Math.PI / 5 - Math.PI / 2; p[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a)); } p.closePath(); },
  hanger: p => { p.moveTo(-.18, -.62); p.arc(0, -.62, .18, Math.PI, Math.PI * 2.5); p.lineTo(0, -.2); p.lineTo(-.95, .5); p.lineTo(.95, .5); p.lineTo(0, -.2); },
  ruler: p => { p.rect(-1, -.35, 2, .7); for (const x of [-.6, -.2, .2, .6]) { p.moveTo(x, -.35); p.lineTo(x, 0); } },
  heart: p => { p.moveTo(0, .85); p.bezierCurveTo(-1.5, -.2, -.6, -1.2, 0, -.4); p.bezierCurveTo(.6, -1.2, 1.5, -.2, 0, .85); },
};

// ===== المدرس المعزول (footage.matte). track يثبّت حجم الرأس ومكانه رغم اختلاف كادرات المصدر =====
let FG = null, NOW = 0, SRC = t => t;
// track: [{from, top, h, x, cut}] نسب من الصورة: أعلى الرأس، ارتفاع الرأس حتى الذقن، مركزه، وآخر سطر نظيف
function person(top, head, dx = 0, { fade = 170 } = {}) {
  if (!FG) return top + head * 2; const st = SRC(NOW), q = [...C.footage.track].reverse().find(q => st >= q.from - .001) || C.footage.track[0], S = head / (q.h * FG.height), w = FG.width * S, h = FG.height * S, x = CX + dx - q.x * w, y = top - q.top * h, base = Math.min(H + fade, y + (q.cut || 1) * h);
  const o = person.cv ||= Object.assign(document.createElement('canvas'), { width: W, height: H }), g = o.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(0, 0, W, base); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(FG, x, y, w, h); g.restore();
  g.globalCompositeOperation = 'destination-out'; const m = g.createLinearGradient(0, base - fade, 0, base); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); g.fillStyle = m; g.fillRect(0, base - fade, W, H);
  save(() => { c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 46; c.shadowOffsetY = 10; c.drawImage(o, 0, 0); }); return base;
}
const STAGE = { white: ['#FFFFFF', '#9A9A9A', '#111111'], black: ['#161616', '#000000', '#FFFFFF'], red: ['#F01A12', '#A50D07', '#FFFFFF'] };
function stage(bg, from, k) { // قلب لون المسرح بدائرة تكبر
  const fill = b => { const g = c.createRadialGradient(CX, 900, 250, CX, 900, 1250); g.addColorStop(0, STAGE[b][0]); g.addColorStop(1, STAGE[b][1]); c.fillStyle = g; c.fillRect(0, 0, W, H); };
  if (from && k < 1) { fill(from); save(() => { c.beginPath(); c.arc(CX, 760, 1500 * k, 0, TAU); c.clip(); fill(bg); }); } else fill(bg);
}
const N = 8, ORB = 300, DOT = 78, SMALL = 40;
const node = (i, r = ORB, rot = 0) => { const a = i / N * TAU + rot; return [CX + r * Math.cos(a), CY + r * Math.sin(a)]; };

const SCENES = {
  // 1) الخطاف: لون كامل ← نقطة ← مدار
  dot: { d: 3.2, cues: s => [[.35, 'whoosh'], [1.0, 'hit'], [1.9, 'whoosh']], draw(t, d, s) {
    const k = outExpo(seg(t, .4, 1.15)), r = mix(1250, DOT, k);
    const hand = outExpo(seg(t, 1.1, 1.6)), conv = outExpo(seg(t, 1.5, 2.4)), rot = -TAU * .5 * (1 - inOut(seg(t, 1.3, d - .1)));
    for (const i of [0, 4]) { const [x, y] = node(i, ORB, rot), u = [(x - CX) / ORB, (y - CY) / ORB], e = mix(DOT, ORB - SMALL, hand); line(CX + u[0] * DOT, CY + u[1] * DOT, CX + u[0] * e, CY + u[1] * e, P.accent, 3, hand * (i ? 1 - seg(t, d - .7, d - .2) : 1)); }
    for (let i = 0; i < N; i++) { const main = i % 4 === 0 && i % 8 === 0 || i === 4, [x, y] = node(i, main ? ORB : mix(1100, ORB, conv), rot); circle(x, y, SMALL, { stroke: P.accent, a: main ? hand : seg(t, 1.5, 1.7) }); }
    circle(CX, CY, r, { fill: P.accent, glow: 50 * k });
    if (s.hook) text(s.hook, CY - 10, 150, 9, { a: 1 - seg(t, .38, .5), col: P.onAccent, box: false });
    text(s.text, 500, 120, t, { t0: .85, out: d - .22 });
  } },
  // 2) التراكم: العقد تمتلئ واحدة واحدة ثم تنهار للمركز
  chaos: { d: 2.4, cues: (s, d) => [...Array(N)].map((_, i) => [.25 + i * (d - 1.1) / N, 'tick']).concat([[d - .4, 'whoosh']]), draw(t, d, s) {
    const f = seg(t, .25, d - .85) * N, col = inExpo(seg(t, d - .45, d - .05)), r = ORB * (1 - col);
    const sh = 7 * seg(f, 4, 8) * (1 - col);
    for (let i = 0; i < N; i++) { const [x0, y0] = node(i, r, col * 2), x = x0 + Math.sin(t * 47 + i * 2) * sh, y = y0 + Math.cos(t * 41 + i * 3) * sh, k = outBack(cl(f - i));
      circle(x, y, SMALL, { stroke: P.accent }); circle(x, y, (SMALL + 20) * cl(k, 0, 1.2), { fill: P.accent, glow: 45 }); }
    const a = f / N * TAU; line(CX + DOT * Math.cos(a), CY + DOT * Math.sin(a), CX + (ORB - 60) * Math.cos(a), CY + (ORB - 60) * Math.sin(a), P.accent, 4, 1 - seg(t, d - .6, d - .45));
    circle(CX, CY, DOT, { fill: P.accent, glow: 50 });
    text(s.text, 500, 120, t, { t0: .05, out: d - .4 });
  } },
  // 3) الألم: النقطة تنفرد لبطاقة، والمنحنى ينزل، وعبارات تتبدل في نفس المكان
  pain: { d: s => .9 + 1.35 * s.lines.length, cues: s => [[.05, 'whoosh'], ...s.lines.map((_, i) => [.6 + i * 1.35, 'hit'])], draw(t, d, s) {
    const o = outExpo(seg(t, 0, .6)) * (1 - inExpo(seg(t, d - .4, d))), z = 1 + .05 * t / d;
    const w = mix(DOT * 2, 800, o) * z, h = mix(DOT * 2, 460, o) * z, y = mix(CY, 660, o), rr = mix(DOT, 18, o);
    const arc = inOut(seg(t, .3, 1.5)); save(() => { c.globalAlpha = .55 * o; c.strokeStyle = P.accent2; c.lineWidth = 96; c.beginPath(); c.arc(1000, 340, 1090, Math.PI * .97, Math.PI * (.97 - .56 * arc), true); if (arc > 0) c.stroke(); });
    save(() => { c.fillStyle = P.accent; c.shadowColor = P.accent; c.shadowBlur = 50 * (1 - o); c.beginPath(); c.roundRect(CX - w / 2, y - h / 2, w, h, rr); c.fill(); });
    save(() => { c.globalAlpha = seg(o, .85, 1); c.translate(CX, y); c.scale(z, z); c.strokeStyle = P.onAccent; c.lineWidth = 3; c.beginPath(); c.moveTo(-320, -160); c.lineTo(-320, 160); c.lineTo(320, 160); c.stroke();
      const v = [-130, -20, -50, 10, -60, -10, 60, 30, 95, 135], p = seg(t, .5, d - .6) * (v.length - 1); c.lineWidth = 9; c.lineJoin = c.lineCap = 'round'; c.beginPath(); let X, Y;
      for (let i = 0; i <= Math.ceil(p); i++) { const q = Math.min(i, p), j = Math.floor(q), f = q - j; X = -300 + q * 64; Y = v[j] + ((v[j + 1] ?? v[j]) - v[j]) * f; i ? c.lineTo(X, Y) : c.moveTo(X, Y); } c.stroke(); c.fillStyle = P.onAccent; c.beginPath(); c.arc(X, Y, 15, 0, TAU); c.fill(); });
    s.lines.forEach((l, i) => { const a = .5 + i * 1.35, [p, q] = l.split('|'); if (t < a - .05 || t > a + 1.4) return; const e = { out: a + 1.13, box: false }; text(p, 1150, 135, t, { t0: a, ...e }); if (q) text(q, 1295, 135, t, { t0: a + .15, ...e }); });
  } },
  // 4) الحل: من النقطة نفسها ينرسم الشعار، ثم الأرقام (إن وُجدت)
  reveal: { heat: 1, d: s => (s.stats || []).length ? 5 : 3.2, cues: s => [[0, 'whoosh'], [1.05, 'hit'], ...(s.stats || []).flatMap((_, i) => [[1.9 + i * .4, 'pop'], [2.8 + i * .4, 'tick']])], draw(t, d, s) {
    const st = s.stats || [], up = st.length ? inOut(seg(t, 1.4, 2)) : 0, ex = inExpo(seg(t, d - .35, d)), y = mix(760, 540, up) + ex * 700, R = mix(210, 165, up);
    circle(CX, mix(CY, 760, outExpo(seg(t, 0, .4))), DOT * (1 - outExpo(seg(t, 0, .45))), { fill: P.accent, glow: 40 });
    save(() => { c.globalAlpha = 1 - ex; mark(y, R, inOut(seg(t, .15, 1.2)), 1, { shine: 1 }); brand(y + R + 175, mix(165, 130, up), t, .8);
      if (s.text && !st.length) text(s.text, y + R + 390, 92, t, { t0: 1.3 });
      st.forEach((q, i) => { const a = 1.9 + i * .4, k = outExpo(seg(t, a, a + .5)), yy = 1110 + i * 180, w = 620 * k, n = +q.value * outExpo(seg(t, a + .15, a + 1.2)), dec = (String(q.value).split('.')[1] || '').length;
        if (k <= 0) return; save(() => { const g = c.createLinearGradient(0, yy - 65, 0, yy + 65); g.addColorStop(0, P.accent); g.addColorStop(1, P.accent2); c.fillStyle = g; c.fillRect(CX - w / 2, yy - 65, w, 130); c.beginPath(); c.rect(CX - w / 2, yy - 65, w, 130); c.clip(); });
        text(`${q.label}`, yy + 22, 62, t, { x: CX - 130, t0: a + .15, col: P.onAccent, box: false, max: 310 });
        save(() => { c.globalAlpha *= k; c.font = `88px ${DISPLAY}`; c.textAlign = 'center'; c.direction = 'ltr'; c.fillStyle = P.onAccent; c.fillText(`${q.prefix || ''}${n.toFixed(dec)}${q.suffix || ''}`, CX + 165, yy + 30); }); }); });
  } },
  // 5) قلب المعنى: زوم مستمر داخل دوامة، وعلامة الاستفهام تذوب في نقطتها
  twist: { d: 3.6, cues: () => [[0, 'whoosh'], [1.0, 'tick'], [1.9, 'hit']], draw(t, d, s) {
    const inn = seg(t, 0, .25), z = 1 + 1.7 * inOut(seg(t, 0, d)), out = 1 - seg(t, d - .3, d), y = 800;
    save(() => { c.globalAlpha = inn * out; c.fillStyle = P.accent2; c.fillRect(0, 0, W, H); c.fillStyle = rgba(P.bg1, .62); c.fillRect(0, 0, W, H);
      spiral(CX, y, 620 * z, 1, { grad: false, col: P.accent, a: .42, rot: -t * .9, turns: 3, lw: .22 });
      const v = c.createRadialGradient(CX, y, 200, CX, y, 1250); v.addColorStop(0, rgba(P.bg1, 0)); v.addColorStop(1, rgba(P.bg1, .85)); c.fillStyle = v; c.fillRect(0, 0, W, H); });
    const q = outBack(seg(t, .15, .6)), melt = inOut(seg(t, 1.35, 1.85));
    save(() => { c.globalAlpha = q * (1 - melt) * out; c.translate(CX, y); c.scale(q * z * .8, q * z * .8); c.strokeStyle = P.box; c.lineWidth = 40; c.lineCap = 'round'; c.beginPath(); c.arc(0, -150 + melt * 110, 72, Math.PI * 1.02, Math.PI * 2.35); c.quadraticCurveTo(0, -80 + melt * 60, 0, -45 + melt * 40); c.stroke(); });
    circle(CX, mix(y + 20, y - 40, melt), mix(27 * z, 92, melt) * cl(q), { fill: P.box, glow: 30, a: out });
    save(() => { c.globalAlpha = out; const bg = seg(t, .7, 1); save(() => { c.globalAlpha *= bg * .45; const g = c.createLinearGradient(0, 940, 0, 1500); g.addColorStop(0, rgba(P.bg1, 0)); g.addColorStop(.5, P.bg1); g.addColorStop(1, rgba(P.bg1, 0)); c.fillStyle = g; c.fillRect(0, 940, W, 560); });
      text(s.from, 1160, 104, t, { t0: .75 }); text(`[${s.to.replace(/[\[\]]/g, '')}]`, 1330, 112, t, { t0: 1.75, step: .1 }); });
  } },
  // 6) الضربة: نقطة تسقط، ومضة لون، والخدمات تنفتح قوساً ثم تُسحب للمركز
  drop: { heat: 1, d: 3.4, cues: (s, d) => [[.1, 'whoosh'], [.42, 'boom'], ...s.items.map((_, i) => [.65 + i * .09, 'tick']), [d - .55, 'whoosh']], draw(t, d, s) {
    const k = seg(t, .05, .42) ** 2, n = s.items.length, y0 = 1080, suck = inExpo(seg(t, d - .55, d - .1));
    for (let j = 6; j >= 0 && k < 1; j--) circle(CX, mix(-60, y0, Math.max(0, k - j * .025)), 34, { fill: P.accent, a: j ? .1 : 1 });
    if (k >= 1) circle(CX, y0, 34 + 10 * Math.sin(t * 5), { fill: P.accent, glow: 40 });
    s.items.forEach((it, i) => { const p = outExpo(seg(t, .55 + i * .07, 1.4 + i * .07)); if (p <= 0) return; // القوس من اليمين لليسار
      const a = -Math.PI * (n > 1 ? i / (n - 1) : .5) - (1 - p) * 1.8 - suck * 3, r = 375 * p * (1 - suck), x = CX + r * Math.cos(a), y = y0 + r * Math.sin(a) * 1.12;
      save(() => { c.globalAlpha = p * (1 - suck); c.translate(x, y); c.scale(mix(1, .3, suck), mix(1, .3, suck)); circle(0, -20, 74, { fill: rgba(P.bg1, .6), stroke: P.accent, lw: 4 });
        save(() => { c.translate(0, -20); c.strokeStyle = P.text; c.lineWidth = .13; c.lineJoin = c.lineCap = 'round'; c.scale(38, 38); c.beginPath(); if (!it.tex) { (ICON[it.icon] || ICON.star)(c); c.stroke(); } }); if (it.tex) tex(it.tex, 0, -20, 56, { max: 104 });
        c.font = `700 40px ${BODY}`; c.textAlign = 'center'; c.fillStyle = P.text; c.direction = 'rtl'; c.fillText(it.label, 0, 108); }); });
    if (s.text) text(s.text, y0 + 270, 88, t, { t0: 1.2, out: d - .6 });
    const fl = t >= .42 ? 1 - seg(t, .46, .72) : 0; if (fl) { c.save(); c.globalAlpha = fl; c.fillStyle = P.accent; c.fillRect(0, 0, W, H); c.restore(); }
  } },
  // الحل: كل خطوة تنكتب من اليسار، والسابقة تخفت، والناتج داخل مربع
  solve: { heat: 1, d: s => 1.5 + s.steps.length * (s.pace || 1.5) + 1.2, cues: s => [[.1, 'whoosh'], ...s.steps.map((q, i) => [q.lt ?? .7 + i * (s.pace || 1.5), i === s.steps.length - 1 ? 'hit' : 'pop'])], draw(t, d, s) {
    const n = s.steps.length, pace = s.pace || 1.5, ex = inExpo(seg(t, d - .35, d)), gap = Math.min(300, 840 / Math.max(1, n - 1)), y0 = 640, at = i => s.steps[i].lt ?? .6 + i * pace;
    circle(CX, mix(CY, y0, outExpo(seg(t, 0, .5))), DOT * (1 - outExpo(seg(t, .1, .6))), { fill: P.accent, glow: 40 });
    if (s.text) text(s.text, 430, 104, t, { t0: .1, out: d - .35 });
    save(() => { c.globalAlpha = 1 - ex; s.steps.forEach((q, i) => {
      const a = at(i), k = inOut(seg(t, a, a + .6)), y = y0 + i * gap, last = i === n - 1, old = last ? 0 : seg(t, at(i + 1), at(i + 1) + .3), [w, h] = texSize(q.tex, 118, 860);
      if (k <= 0) return; const note = q.note ? 1 : 0;
      if (last) { const b = outExpo(seg(t, a + .5, a + .95)); save(() => { c.fillStyle = P.box; c.beginPath(); c.roundRect(CX - w / 2 - 44, y - h / 2 - 34, (w + 88) * b, h + 68, 16); c.fill(); }); 
        tex(q.tex, CX, y, 118, { wipe: k }); if (b > 0) save(() => { c.beginPath(); c.rect(CX - w / 2 - 44, 0, (w + 88) * b, H); c.clip(); tex(q.tex, CX, y, 118, { col: P.onBox }); }); }
      else tex(q.tex, CX, y, 118, { a: 1 - .55 * old, wipe: k });
      if (note) save(() => { c.globalAlpha *= seg(t, a + .25, a + .55) * (1 - .45 * old); c.font = `700 48px ${BODY}`; c.textAlign = 'center'; c.direction = 'rtl'; c.fillStyle = P.accent; c.fillText(q.note, CX, y + h / 2 + (last ? 104 : 72), 900); });
    }); });
  } },
  // الرسم البياني: المحاور تخرج من النقطة، والنقطة نفسها ترسم المنحنى
  plot: { heat: 1, d: 5, cues: s => [[.1, 'whoosh'], ...(s.points || []).map((_, i) => [2.7 + i * .25, 'pop'])], draw(t, d, s) {
    const f = s.f, [x0, x1] = s.x, [y0, y1] = s.y, bw = 840, bh = 760, L = CX - bw / 2, B = 1330, X = v => L + (v - x0) / (x1 - x0) * bw, Y = v => B - (v - y0) / (y1 - y0) * bh;
    const ax = outExpo(seg(t, .1, .9)), ex = inExpo(seg(t, d - .35, d)), ox = X(cl(0, x0, x1)), oy = Y(cl(0, y0, y1)), k = inOut(seg(t, .8, 2.6));
    text(s.text, 400, 104, t, { t0: .2, out: d - .35 });
    save(() => { c.globalAlpha = 1 - ex;
      for (let v = Math.ceil(x0); v <= x1; v++) line(X(v), oy, X(v), mix(oy, B, ax), P.text, 1.5, .16 * ax), line(X(v), oy, X(v), mix(oy, B - bh, ax), P.text, 1.5, .16 * ax);
      for (let v = Math.ceil(y0); v <= y1; v++) line(ox, Y(v), mix(ox, L, ax), Y(v), P.text, 1.5, .16 * ax), line(ox, Y(v), mix(ox, L + bw, ax), Y(v), P.text, 1.5, .16 * ax);
      line(mix(ox, L, ax), oy, mix(ox, L + bw, ax), oy, P.text, 5); line(ox, mix(oy, B, ax), ox, mix(oy, B - bh, ax), P.text, 5);
      save(() => { c.beginPath(); c.rect(L, B - bh, bw, bh); c.clip(); c.strokeStyle = P.accent; c.lineWidth = 11; c.lineJoin = c.lineCap = 'round'; c.shadowColor = P.accent; c.shadowBlur = 26; c.beginPath(); let on = false;
        for (let i = 0; i <= 400 * k; i++) { const v = x0 + (x1 - x0) * i / 400, w = f(v); if (!isFinite(w) || w > y1 * 3 + 9 || w < y0 * 3 - 9) { on = false; continue; } c[on ? 'lineTo' : 'moveTo'](X(v), Y(w)); on = true; } if (k > 0) c.stroke(); });
      if (k > 0 && k < 1) { const v = mix(x0, x1, k), w = f(v); if (w >= y0 && w <= y1) circle(X(v), Y(w), 22, { fill: '#fff', glow: 50 }); }
      (s.points || []).forEach((p, i) => { const q = outBack(seg(t, 2.7 + i * .25, 3.1 + i * .25)); circle(X(p.x), Y(p.y), 24 * q, { fill: P.box, glow: 40 }); circle(X(p.x), Y(p.y), 24 + 46 * seg(t, 2.7 + i * .25, 3.5 + i * .25), { stroke: P.box, a: q * (1 - seg(t, 2.8 + i * .25, 3.5 + i * .25)) });
        if (p.tex) tex(p.tex, X(p.x) + (p.dx || 0), Y(p.y) + (p.dy ?? 72), 62, { a: cl(q) }); });
      if (s.tex) tex(s.tex, CX, 1420, 78, { a: seg(t, 1.2, 1.6) }); });
  } },
  // بطاقة سؤال (هل تعلم؟) بكرة صغيرة فوق الزاوية
  card: { d: 2.6, cues: () => [[.05, 'whoosh'], [.55, 'pop']], draw(t, d, s) {
    const k = outExpo(seg(t, 0, .55)), o = 1 - seg(t, d - .25, d), L = s.text.split('|'), h = 150 + L.length * 160, y = s.y || 760, z = 1 + .06 * t / d;
    save(() => { c.globalAlpha = o; c.translate(CX, y); c.scale(z, z); save(() => { c.fillStyle = P.accent; c.shadowColor = rgba(P.text, .25); c.shadowBlur = 40; c.shadowOffsetY = 20; c.beginPath(); c.roundRect(-430 * k, -h / 2 * mix(.35, 1, k), 860 * k, h * mix(.35, 1, k), mix(0, 64, k)); c.fill(); });
      L.forEach((l, i) => text(l, -h / 2 + 195 + i * 160, 150, t, { x: 0, t0: .25 + i * .2, col: P.onAccent, box: false, max: 760 }));
      const b = outBack(seg(t, .4, .85)); save(() => { c.translate(-360, -h / 2 - 8 - 260 * (1 - b)); const g = c.createRadialGradient(-20, -24, 5, 0, 0, 78); g.addColorStop(0, '#fff'); g.addColorStop(.3, P.box); g.addColorStop(1, PAPER ? '#6E9A1E' : P.accent2); c.globalAlpha *= cl(b); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 76, 0, TAU); c.fill(); }); });
  } },
  // عنوان فقط: مناسب فوق الفيديو
  title: { d: 2.6, cues: () => [[.1, 'pop']], draw(t, d, s) { s.text.split('|').forEach((l, i) => text(l, (s.y || 420) + i * 150, 128, t, { t0: .05 + i * .25, out: d - .25 })); } },
  // عدّاد: رقم كبير داخل دائرة منقّطة. القيمة لازم تكون حقيقية
  count: { d: 3.4, cues: () => [[.1, 'whoosh'], [1.7, 'hit']], draw(t, d, s) {
    const o = 1 - seg(t, d - .25, d), n = +s.value, dec = (String(s.value).split('.')[1] || '').length, k = outExpo(seg(t, .3, 1.8)), y = 860;
    save(() => { c.globalAlpha = o; c.strokeStyle = P.text; c.lineWidth = 6; c.setLineDash([4, 18]); c.lineCap = 'round'; c.translate(CX, y); c.rotate(t * .15 - Math.PI / 2); c.beginPath(); c.arc(0, 0, 330, 0, TAU * inOut(seg(t, 0, 1.1)) + .001); c.stroke(); });
    save(() => { c.globalAlpha = o * seg(t, .2, .5); c.font = `230px ${DISPLAY}`; c.textAlign = 'center'; c.direction = 'ltr'; c.fillStyle = P.accent2; c.shadowColor = P.accent2; c.shadowBlur = 70 * k; c.fillText((s.prefix || '') + (n * k).toLocaleString('en', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (s.suffix || ''), CX, y + 80, 620); });
    if (s.text) text(s.text, 420, 110, t, { t0: .1, out: d - .25 }); if (s.after) text(s.after, 1340, 100, t, { t0: 1.4, out: d - .25 });
  } },
  // أعمدة ملوّنة + سهم صاعد + نتائج داخل إطارات تحديد منقّطة
  bars: { d: s => 3.4 + (s.list || []).length * .4, cues: s => [[.2, 'whoosh'], ...s.values.map((_, i) => [.4 + i * .14, 'tick']), ...(s.list || []).map((_, i) => [1.7 + i * .4, 'pop'])], draw(t, d, s) {
    const o = 1 - seg(t, d - .25, d), n = s.values.length, bw = 640 / n, B = 1010, top = Math.max(...s.values.map(q => q.v)), hue = [['#5CC3BE', '#2F7F93'], ['#7B68D6', '#42309E'], ['#E3718F', '#A8437E'], ['#F2A53C', '#E5512F']], X = i => CX + (n / 2 - .5 - i) * bw, Hh = i => s.values[i].v / top * 400;
    text(s.text, 420, 110, t, { t0: .05, out: d - .25 });
    save(() => { c.globalAlpha = o; s.values.forEach((q, i) => { const k = outBack(seg(t, .4 + i * .14, 1 + i * .14)), h = Math.max(0, Hh(i) * k), g = c.createLinearGradient(0, B - h, 0, B); hue[i % 4].forEach((q, j) => g.addColorStop(j, q)); c.fillStyle = g; c.fillRect(X(i) - bw * .36, B - h, bw * .72, h);
        c.globalAlpha = o * cl(k); c.textAlign = 'center'; c.fillStyle = P.text; c.direction = 'rtl'; c.font = `700 40px ${BODY}`; if (q.label) c.fillText(q.label, X(i), B + 58); if (s.showValues !== false) { c.direction = 'ltr'; c.fillStyle = '#fff'; c.font = `56px ${DISPLAY}`; if (h > 80) c.fillText(`${q.v}${s.suffix || ''}`, X(i), B - h + 64); } c.globalAlpha = o; });
      if (s.arrow !== false && n > 1) { const p = seg(t, 1, 1.9) * (n - 1); c.strokeStyle = P.text; c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath(); let x, y; for (let i = 0; i <= Math.ceil(p); i++) { const q = Math.min(i, p), j = Math.floor(q), f = q - j; x = mix(X(j), X(Math.min(j + 1, n - 1)), f); y = B - 40 - mix(Hh(j), Hh(Math.min(j + 1, n - 1)), f); i ? c.lineTo(x, y) : c.moveTo(x, y); } if (p > 0) { c.stroke(); circle(x, y, 13, { fill: P.text }); } }
      (s.list || []).forEach((l, i) => { const k = outExpo(seg(t, 1.7 + i * .4, 2.1 + i * .4)), y = 1180 + i * 125; if (k <= 0) return; c.font = `72px ${DISPLAY}`; const w = (c.measureText(l).width + 80) * mix(.6, 1, k); save(() => { c.globalAlpha = o * k; c.strokeStyle = P.text; c.lineWidth = 3; c.setLineDash([6, 8]); c.strokeRect(CX - w / 2, y - 48, w, 96); c.setLineDash([]); for (const a of [-1, 1]) for (const b of [-1, 1]) circle(CX + a * w / 2, y + b * 48, 8, { fill: P.text }); c.textAlign = 'center'; c.direction = 'rtl'; c.fillStyle = P.text; c.fillText(l, CX, y + 26); }); }); });
  } },
  // كولاج: تمثال مفرّغ (PNG شفاف) يطلع من الغيوم أمام شكل أحمر، والعنوان خلفه. dark = خلفية سوداء
  cutout: { d: 3.6, cues: () => [[.05, 'whoosh'], [.5, 'boom']], draw(t, d, s) {
    const o = 1 - seg(t, d - .25, d), k = outExpo(seg(t, .1, .9)), z = 1 + .06 * t / d, im = IMG[s.img], h = s.h || 1000, w = im.width / im.height * h, col = s.dark ? '#FFFFFF' : P.text;
    save(() => { c.globalAlpha = o; if (s.dark) { c.fillStyle = '#050505'; c.fillRect(0, 0, W, H); }
      c.fillStyle = P.accent; if (s.shape === 'bar') c.fillRect(CX - 230, H - (H - 740) * k, 460, H); else circle(CX + 90, 1080, 330 * k, { fill: P.accent });
      s.text.split('|').forEach((l, i, L) => { const y = 380 + i * 205; text(l, y, i === L.length - 1 ? 175 : 110, t, { t0: .35 + i * .2, col }); });
      const x = CX + (s.dx || 0) + 14 * Math.sin(t * .8); c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 50; c.translate(x, 1640 + (1 - k) * 700); c.scale(z, z); c.drawImage(im, -w / 2, -h, w, h); c.restore(); clouds(1640, t, k); });
  } },
  // بطاقات تتبدل رأسياً: الحالية حادة والجاران ضبابيان، ثم (اختياري) تجتمع كلها
  cards: { d: s => s.items.length * 1.6 + (s.gather === false ? 0 : 1.6), cues: (s) => s.items.map((_, i) => [i * 1.6 + .05, 'whoosh']), draw(t, d, s) {
    const n = s.items.length, G = s.gather === false ? 0 : Math.min(1.6, d * .25), each = (d - G) / n, at = i => s.items[i].lt ?? i * each; let pos = 0; for (let i = 1; i < n; i++) pos += outExpo(seg(t, at(i), at(i) + .7));
    const g = G ? inOut(seg(t, d - G, d - G + .6)) : 0, o = seg(t, 0, .25) * (1 - seg(t, d - .25, d)), hh = Math.min(440, 1150 / n - 30);
    s.items.forEach((q, i) => { const v = i - pos, D = Math.min(2, Math.abs(v)); pic(q.img, CX, mix(860 + v * 820, 900 + (i - (n - 1) / 2) * (hh + 40), g), mix(920 - 120 * D, 800, g), mix(520 - 60 * D, hh, g), { blur: 22 * D * (1 - g), a: o }); if (q.label && D < .5) text(q.label, 1240, 84, t, { t0: at(i) + .15, box: false, a: (1 - g) * (1 - D * 2) * o }); });
    if (s.text) text(s.text, 420, 104, t, { t0: .1, out: d - .25 });
  } },
  // رسائل طلاب تتكدّس. at لكل رسالة اختياري
  bubbles: { d: 3, cues: s => s.items.map((q, i) => [q.lt ?? .15 + i * .4, 'pop']), draw(t, d, s) {
    const o = 1 - seg(t, d - .25, d), n = s.items.length;
    save(() => { c.globalAlpha = o; s.items.forEach((q, i) => { const a = q.lt ?? .15 + i * .4, k = outBack(seg(t, a, a + .4)); if (k <= 0) return; const R = i % 2 === 0, y = 480 + i * 1000 / Math.max(3, n); c.font = `96px ${DISPLAY}`; const w = c.measureText(q.label).width + 120, x = R ? 1010 - w / 2 : 70 + w / 2, f = q.hot;
      save(() => { c.translate(R ? 1010 : 70, y); c.scale(k, k); c.translate(x - (R ? 1010 : 70), 0); c.shadowColor = 'rgba(0,0,0,.22)'; c.shadowBlur = 34; c.shadowOffsetY = 12; c.fillStyle = f ? P.accent : R ? P.box : '#FFFFFF'; c.beginPath(); c.roundRect(-w / 2, -88, w, 176, R ? [70, 70, 12, 70] : [70, 70, 70, 12]); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = f ? P.onAccent : R ? P.onBox : '#17151F'; c.textAlign = 'center'; c.direction = 'rtl'; c.fillText(q.label, 0, 34); }); }); });
  } },
  // الموقع كنقطة إحداثية: x ثم y ثم الدبوس. العناوين على المحاور
  locate: { d: 4, cues: s => [[.1, 'whoosh'], [s.xlt ?? 1, 'pop'], [s.ylt ?? 2, 'pop'], [(s.ylt ?? 2) + .55, 'boom']], draw(t, d, s) {
    const o = 1 - seg(t, d - .25, d), L = 150, B = 1240, X = 690, Y = 720, ax = outExpo(seg(t, 0, .7)), a = s.xlt ?? 1, b = s.ylt ?? 2, kx = outExpo(seg(t, a, a + .5)), ky = outExpo(seg(t, b, b + .5)), pin = seg(t, b + .3, b + .6), land = outBack(seg(t, b + .55, b + .9));
    text(s.text, 400, 112, t, { t0: .05, out: d - .25 });
    save(() => { c.globalAlpha = o; line(L, B, L + 850 * ax, B, P.text, 7); line(L, B, L, B - 730 * ax, P.text, 7); for (let i = 1; i < 6; i++) { line(L + i * 135, B - 14, L + i * 135, B + 14, P.text, 4, ax); line(L - 14, B - i * 104, L + 14, B - i * 104, P.text, 4, ax); }
      save(() => { c.setLineDash([14, 16]); line(X, B, X, mix(B, Y, kx), P.accent, 6, kx); line(L, Y, mix(L, X, ky), Y, P.accent2, 6, ky); });
      circle(X, B, 20 * kx, { fill: P.accent }); circle(L, Y, 20 * ky, { fill: P.accent2 });
      const tag = (str, x, y, k, bg, ink) => { if (k <= 0) return; save(() => { c.font = `86px ${DISPLAY}`; const w = c.measureText(str).width + 70; c.globalAlpha *= k; c.translate(x, y); c.scale(mix(.7, 1, k), mix(.7, 1, k)); c.fillStyle = bg; c.beginPath(); c.roundRect(-w / 2, -68, w, 136, 26); c.fill(); c.fillStyle = ink; c.textAlign = 'center'; c.direction = 'rtl'; c.fillText(str, 0, 30); }); };
      tag(s.x, X, B + 118, kx, P.accent, P.onAccent); tag(s.y, L + 260, Y - 105, ky, P.accent2, PAPER ? '#17151F' : P.onAccent);
      if (pin > 0) { circle(X, Y, 130 * seg(t, b + .58, b + 1.2), { stroke: P.accent, lw: 6, a: 1 - seg(t, b + .7, b + 1.2) }); const y = mix(Y - 700, Y, pin ** 2); save(() => { c.translate(X, y); const q = pin < 1 ? 1 : mix(.75, 1, land); c.scale(2 - q, q); c.fillStyle = '#E5312B'; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 24; c.beginPath(); c.arc(0, -150, 74, Math.PI * .86, Math.PI * 2.14); c.lineTo(0, 0); c.closePath(); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -150, 29, 0, TAU); c.fill(); }); } });
  } },
  // التاريخ: شبكة أيام الشهر ودائرة قلم حول اليوم. بدون أسماء أيام الأسبوع
  date: { d: 2.6, cues: s => [[.05, 'whoosh'], [s.lt ?? .9, 'hit']], draw(t, d, s) {
    const o = 1 - seg(t, d - .25, d), a = s.lt ?? .9, n = s.days, cw = 140, x0 = CX + 3 * cw, y0 = 640, fade = seg(t, a, a + .3), pos = i => [x0 - (i % 7) * cw, y0 + Math.floor(i / 7) * 128];
    text(s.text, 400, 120, t, { t0: .05, out: d - .25 });
    save(() => { c.globalAlpha = o; c.textAlign = 'center'; c.direction = 'ltr'; for (let i = 0; i < n; i++) { const [x, y] = pos(i), hit = i + 1 === s.day; c.globalAlpha = o * outExpo(seg(t, .1 + i * .012, .4 + i * .012)) * mix(.75, hit ? 1 : .3, fade); c.font = `${hit ? mix(64, 92, outBack(fade)) : 64}px ${DISPLAY}`; c.fillStyle = hit && fade ? P.accent : P.text; c.fillText(i + 1, x, y + 24); }
      const [x, y] = pos(s.day - 1), k = inOut(seg(t, a, a + .45)); c.globalAlpha = o; c.strokeStyle = '#E5312B'; c.lineWidth = 13; c.lineCap = 'round'; c.beginPath(); for (let j = 0; j <= 70 * k; j++) { const u = j / 70, th = -2.2 + u * TAU * 1.12, rr = 78 + 12 * u; c[j ? 'lineTo' : 'moveTo'](x + rr * 1.05 * Math.cos(th), y + 3 + rr * .86 * Math.sin(th)); } if (k > 0) c.stroke();
      const b = outBack(seg(t, a + .25, a + .7)); if (b > 0) save(() => { c.globalAlpha = o * cl(b); c.translate(CX, 1390); c.scale(b, b); c.font = `190px ${DISPLAY}`; const w = c.measureText(s.big).width + 110; c.fillStyle = P.accent; c.beginPath(); c.roundRect(-w / 2, -125, w, 230, 40); c.fill(); c.fillStyle = P.onAccent; c.fillText(s.big, 0, 58); }); });
  } },
  // بطاقة ملخص للحفظ: صفوف + دعوة واحدة
  info: { d: 3.4, cues: s => [[.05, 'whoosh'], ...s.rows.map((_, i) => [.35 + i * .22, 'tick']), [1.3, 'hit']], draw(t, d, s) {
    text(s.text, 440, 124, t, { t0: .05 }); s.rows.forEach((q, i) => { const k = outExpo(seg(t, .35 + i * .22, .85 + i * .22)), y = 660 + i * 205; if (k <= 0) return; save(() => { c.globalAlpha *= k; const w = 880 * mix(.7, 1, k); c.fillStyle = PAPER || MUSEUM ? '#FFFFFF' : rgba(P.text, .1); c.shadowColor = 'rgba(0,0,0,.14)'; c.shadowBlur = 28; c.shadowOffsetY = 8; c.beginPath(); c.roundRect(CX - w / 2, y - 82, w, 164, 34); c.fill(); c.shadowColor = 'transparent'; c.direction = 'rtl'; c.textAlign = 'right'; c.font = `700 46px ${BODY}`; c.fillStyle = P.accent; c.fillText(q.k, CX + w / 2 - 46, y + 16); c.textAlign = 'left'; c.font = `88px ${DISPLAY}`; c.fillStyle = P.text; c.direction = /[\u0600-\u06ff]/.test(q.v) ? 'rtl' : 'ltr'; c.fillText(q.v, CX - w / 2 + 46, y + 32); }); });
    const k = outBack(seg(t, 1.3, 1.75)); if (s.cta && k > 0) save(() => { c.translate(CX, 690 + s.rows.length * 205); c.scale(k, k); c.font = `76px ${DISPLAY}`; const w = Math.min(920, c.measureText(s.cta).width + 120); c.fillStyle = P.box; c.beginPath(); c.roundRect(-w / 2, -74, w, 148, 74); c.fill(); c.fillStyle = P.onBox; c.textAlign = 'center'; c.direction = 'rtl'; c.fillText(s.cta, 0, 26, 820); });
  } },
  // المدرس المعزول وسط كولاج: العنوان خلف رأسه، الشكل الأحمر وراءه، والغيوم أمامه
  studio: { d: 3, cues: s => [[.05, 'whoosh'], [.45, s.bg === 'white' ? 'hit' : 'boom'], ...(s.cta ? [[s.ctalt ?? 1.2, 'pop']] : [])], draw(t, d, s) {
    const bg = s.bg || 'white', ink = STAGE[bg][2], k = outExpo(seg(t, 0, .8)), top = s.top || 700, head = s.head || 370, red = bg === 'red' ? '#111111' : P.accent;
    stage(bg, s.fromBg, inOut(seg(t, 0, .55)));
    if (s.shape === 'circle') circle(CX + 150, top + head * .95, 400 * outBack(seg(t, .15, .7)), { fill: red }); if (s.shape === 'bar') save(() => { c.fillStyle = red; const h = (H - top - 90) * outExpo(seg(t, .1, .8)); c.fillRect(CX - 340, H - h, 680, h); }); if (s.shape === 'band') { c.fillStyle = red; const w = W * outExpo(seg(t, .1, .7)); c.fillRect(W - w, top + head * .35, w, 300); }
    const L = s.text ? s.text.split('|') : [], old = P; P = { ...P, text: ink, ...(bg === 'red' ? { accent: '#FFFFFF', box: '#111111' } : {}) };
    L.forEach((l, i) => text(l, (s.y || 375) + i * 222, i === L.length - 1 ? 185 : 112, t, { t0: .12 + i * .22, col: ink, max: 960 })); P = old;
    const base = person(top + 260 * (1 - k), head, s.dx || 0); clouds(Math.max(base - 20, 1330), NOW, 1); clouds(Math.max(base + 130, 1500), NOW * .7 + 40, 1);
    if (s.cta) { const a = s.ctalt ?? 1.2, q = outBack(seg(t, a, a + .4)); if (q > 0) save(() => { c.translate(CX, 1310); c.scale(q, q); const z = 1 + .025 * Math.sin((t - a) * 7); c.scale(z, z); c.font = `112px ${DISPLAY}`; const w = c.measureText(s.cta).width + 150; c.fillStyle = '#111'; c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 36; c.beginPath(); c.roundRect(-w / 2, -98, w, 196, 98); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.direction = 'rtl'; c.fillText(s.cta, 0, 38); }); }
  } },
  // محطتان على منحنى صاعد من اليمين لليسار. a/b: {t, v, at}
  stations: { d: 4.8, cues: s => [[.05, 'whoosh'], [s.a.lt ?? .3, 'pop'], [s.b.lt ?? 2, 'hit']], draw(t, d, s) {
    stage('white', s.fromBg, inOut(seg(t, 0, .5))); const p0 = [860, 690], p1 = [250, 470], q = [560, 730], at = [s.a.lt ?? .3, s.b.lt ?? 2], k = inOut(seg(t, at[0] + .3, at[1] + .1)), pt = u => [(1 - u) ** 2 * p0[0] + 2 * u * (1 - u) * q[0] + u * u * p1[0], (1 - u) ** 2 * p0[1] + 2 * u * (1 - u) * q[1] + u * u * p1[1]];
    save(() => { c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 10; c.setLineDash([4, 24]); c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= 40; i++) c[i ? 'lineTo' : 'moveTo'](...pt(i / 40)); c.stroke(); c.setLineDash([]); c.strokeStyle = P.accent; c.lineWidth = 18; if (k > 0) { c.beginPath(); for (let i = 0; i <= 40; i++) c[i ? 'lineTo' : 'moveTo'](...pt(i / 40 * k)); c.stroke(); circle(...pt(k), 20, { fill: P.accent }); } });
    [[s.a, p0, '#111111', 760], [s.b, p1, P.accent, 320]].forEach(([e, p, col, x], i) => { const u = outBack(seg(t, at[i], at[i] + .4)); if (u <= 0) return; circle(...p, 38 * u, { fill: '#fff', stroke: col, lw: 14 }); save(() => { c.globalAlpha = cl(u); c.translate(x, p[1] - 225); c.scale(mix(.7, 1, u), mix(.7, 1, u)); c.font = `100px ${DISPLAY}`; const w = c.measureText(e.t).width + 80; c.fillStyle = col; c.beginPath(); c.roundRect(-w / 2, -92, w, 140, 26); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.direction = 'rtl'; c.fillText(e.t, 0, 14); c.font = `62px ${DISPLAY}`; c.fillStyle = '#111'; c.fillText(e.v, 0, 124, 520); }); });
    const base = person(s.top || 850, s.head || 350); clouds(Math.max(base - 20, 1330), NOW, 1); clouds(Math.max(base + 130, 1500), NOW * .7 + 40, 1);
  } },
  // معادلة كلامية: طرف = طرف، كل طرف مع نطقه
  equation: { d: 3.6, cues: s => [[.05, 'whoosh'], [s.a.lt ?? .4, 'pop'], [s.b.lt ?? 1.6, 'boom']], draw(t, d, s) {
    stage('black', s.fromBg, inOut(seg(t, 0, .5))); const at = [s.a.lt ?? .4, s.b.lt ?? 1.6], B = (str, y, a, bg, ink) => { const k = outBack(seg(t, a, a + .4)); if (k <= 0) return; save(() => { c.globalAlpha = cl(k); c.translate(CX, y); c.scale(k, k); c.font = `165px ${DISPLAY}`; const w = c.measureText(str).width + 110; if (bg) { c.fillStyle = bg; c.fillRect(-w / 2, -140, w, 210); } c.fillStyle = ink; c.textAlign = 'center'; c.direction = 'rtl'; c.fillText(str, 0, 22); }); };
    circle(CX, 1010, 400 * outBack(seg(t, .1, .7)), { fill: P.accent }); B(s.a.t, 360, at[0], null, '#fff'); const e = outExpo(seg(t, at[1] - .3, at[1])); line(CX - 60 * e, 455, CX + 60 * e, 455, '#fff', 14, e); line(CX - 60 * e, 495, CX + 60 * e, 495, '#fff', 14, e); B(s.b.t, 660, at[1], '#fff', '#111');
    const base = person(s.top || 800, s.head || 350); clouds(Math.max(base - 20, 1330), NOW, 1); clouds(Math.max(base + 130, 1500), NOW * .7 + 40, 1);
  } },
  // اللقطة الأصلية داخل بطاقة (لإثبات المكان). region = [أعلى, أسفل] نسب من الارتفاع
  frame: { d: 3, cues: () => [[.05, 'whoosh'], [.4, 'hit']], draw(t, d, s) {
    stage('white', s.fromBg, inOut(seg(t, 0, .5))); const k = s.hold ? 1 : outExpo(seg(t, 0, .6)), [a, b] = s.region || [0, 1], sh = (b - a) * H, w = 940, h = Math.min(1000, w * sh / W), sw = Math.min(W, sh * w / h), y = 700 + 500 * (1 - k), z = 1 + .04 * t / d;
    save(() => { c.fillStyle = P.accent; const u = W * (s.hold ? 1 : outExpo(seg(t, .1, .7))); c.fillRect(W - u, 1000, u, 250); });
    save(() => { c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 50; c.shadowOffsetY = 18; c.fillStyle = '#222'; c.beginPath(); c.roundRect(CX - w / 2, y, w, h, 44); c.fill(); c.shadowColor = 'transparent'; c.clip(); c.drawImage(FOOT, (W - sw / z) / 2, a * H + sh * (1 - 1 / z) / 2, sw / z, sh / z, CX - w / 2, y, w, h); });
    s.text.split('|').forEach((l, i, L) => text(l, 355 + i * 210, i === L.length - 1 ? 165 : 112, t, { t0: .1 + i * .2, max: 960 })); if (s.clouds !== false) clouds(1620, NOW, .9);
  } },
  // 7) الإقفال: الشعار من نفس النقطة + دعوة واحدة + ثبات للقراءة
  outro: { heat: 1, d: 5, cues: () => [[.1, 'whoosh'], [1.2, 'hit'], [2.2, 'pop']], draw(t, d, s) {
    const y = 560, R = 190; circle(CX, mix(1080, y, outExpo(seg(t, 0, .4))), 34 * (1 - outExpo(seg(t, .1, .5))), { fill: P.accent, glow: 40 });
    mark(y, R, inOut(seg(t, .2, 1.4)), 1, { shine: 1 }); brand(y + R + 175, 165, t, 1);
    if (s.text) text(s.text, 1140, 80, t, { t0: 1.5, col: P.text });
    const k = outExpo(seg(t, 2.1, 2.7)), pulse = 1 + .02 * Math.sin((t - 2.7) * 5) * seg(t, 2.7, 3);
    if (s.cta && k > 0) save(() => { c.translate(CX, 1310); c.scale(pulse, pulse); c.font = `72px ${DISPLAY}`; const w = Math.min(900, c.measureText(s.cta).width + 130) * k; c.fillStyle = P.accent; c.beginPath(); c.roundRect(-w / 2, -70, w, 140, 70); c.fill(); c.clip(); c.translate(-CX, 0); text(s.cta, 24, 72, t, { t0: 2.25, step: .06, col: P.onAccent, box: false, max: 780 }); });
    if (s.handle) save(() => { c.globalAlpha = seg(t, 2.7, 3.1); c.font = `700 46px ${BODY}`; c.textAlign = 'center'; c.direction = 'ltr'; c.fillStyle = P.text; c.fillText(s.handle, CX, 1470); });
  } },
};

async function init(cfg, logo, imgs = {}) {
  C = cfg; PAPER = cfg.theme === 'paper'; MUSEUM = cfg.theme === 'museum'; P = { ...THEMES[cfg.theme || 'space'], ...cfg.palette }; P.onAccent ??= P.bg1; P.onBox ??= P.bg1;
  await Promise.all([document.fonts.load('80px Lalezar', 'نقطة A1'), document.fonts.load('700 40px Cairo', 'نقطة A1')]);
  for (const k in imgs) { IMG[k] = new Image(); IMG[k].src = imgs[k]; await IMG[k].decode(); }
  if (logo) { IMG.logo = new Image(); IMG.logo.src = logo; await IMG.logo.decode(); }
  for (const s of [...(cfg.scenes || []), ...(cfg.overlays || []), ...(cfg.tail || [])]) {
    const list = [s.tex, ...(s.steps || []), ...(s.points || []), ...(s.items || [])].map(q => q && (q.tex || q)).filter(q => typeof q === 'string');
    for (const q of list) for (const col of [P.text, P.onBox]) await loadTex(q, col);
    if (s.type === 'plot') { s.f = new Function('x', `with (Math) { return ${s.fn}; }`); // نقطة لا تقع على المنحنى = خطأ في المحتوى، نوقف الرندر
      for (const p of s.points || []) if (Math.abs(s.f(p.x) - p.y) > .01 && !p.free) throw new Error(`النقطة (${p.x}, ${p.y}) ليست على المنحنى ${s.fn}`); }
  }
  if (cfg.footage) return initEdit(cfg);
  let at = 0; TL = cfg.scenes.map(s => {
    const S = SCENES[s.type]; if (!S) throw new Error(`مشهد غير معروف: ${s.type}`);
    let d = s.d || (typeof S.d === 'function' ? S.d(s) : S.d);
    if (cfg.bpm) d = Math.ceil(d * cfg.bpm / 60 - .01) * 60 / cfg.bpm; // قص كل مشهد على نبضة
    const e = { s, S, at, d }; at += d; return e;
  });
  TOTAL = at;
  return { total: TOTAL, scenes: TL.map(e => ({ type: e.s.type, at: e.at, d: e.d })), cues: TL.flatMap(e => e.S.cues(e.s, e.d).map(([t, n]) => [e.at + t, n])) };
}
// ===== وضع المونتاج: فيديو المدرس + سبورة + كابشن. كل الأزمنة في الملف بثواني الفيديو الخام =====
let CAP = [], FOOT = null, FEND = 0, TAIL = [];
function initEdit(cfg) {
  let acc = 0; cfg.cuts = cfg.cuts.map(([a, b]) => { const q = { a, b, o: acc }; acc += b - a; return q; }); TOTAL = FEND = acc;
  const map = t => { for (const q of cfg.cuts) if (t <= q.b) return q.o + Math.max(0, t - q.a); return TOTAL; };
  SRC = t => { const q = cfg.cuts.find(q => t < q.o + q.b - q.a) || cfg.cuts[cfg.cuts.length - 1]; return q.a + t - q.o; };
  TL = (cfg.overlays || []).map(s => { const S = SCENES[s.type]; if (!S) throw new Error(`مشهد غير معروف: ${s.type}`); const at = map(s.from), d = map(s.to) - at; if (d < .8) throw new Error(`مدة المشهد ${s.type} عند ${s.from} أقصر من 0.8 ثانية بعد القص`);
    [...(s.steps || []), ...(['cards', 'bubbles'].includes(s.type) ? s.items : [])].forEach(q => { if (q.at != null) q.lt = Math.max(.1, map(q.at) - at); }); return { s, S, at, d, mode: s.mode || 'split' }; }).sort((a, b) => a.at - b.at);
  TL.forEach((e, i) => { if (i && e.at < TL[i - 1].at + TL[i - 1].d - .02) throw new Error(`تداخل: ${TL[i - 1].s.type} مع ${e.s.type}`); });
  TL.forEach(e => { for (const z of [e.s.a, e.s.b]) if (z && z.at != null) z.lt = Math.max(.1, map(z.at) - e.at); for (const [k, v] of [['at', 'lt'], ['xAt', 'xlt'], ['yAt', 'ylt'], ['ctaAt', 'ctalt']]) if (e.s[k] != null) e.s[v] = Math.max(.1, map(e.s[k]) - e.at); });
  for (const s of cfg.tail || []) { const S = SCENES[s.type], d = s.d || (typeof S.d === 'function' ? S.d(s) : S.d); TAIL.push({ s, S, at: TOTAL, d, mode: 'tail' }); TOTAL += d; }
  let g = []; const flush = () => { if (g.length) CAP.push({ w: g, a: g[0].a, b: g[g.length - 1].b }); g = []; };
  for (const q of cfg.words || []) { const m = (q.s + q.e) / 2; if (!cfg.cuts.some(k => m >= k.a && m <= k.b)) continue; const w = { w: q.w.trim(), end: /[.؟!،]$/.test(q.w.trim()), a: map(q.s), b: map(q.e) }; if (g.length && (g.length >= 4 || w.a - g[g.length - 1].b > .45 || g.map(z => z.w).join(' ').length + w.w.length > 22 || g[g.length - 1].end)) flush(); g.push(w); } flush();
  CAP.forEach(q => q.w.forEach(k => k.w = k.w.replace(/[،.]$/, '')));
  CAP = CAP.filter(q => !TL.some(e => e.s.captions === false && (q.a + q.b) / 2 >= e.at && (q.a + q.b) / 2 < e.at + e.d));
  CAP.forEach((q, i) => q.b = Math.min(q.b + .35, CAP[i + 1]?.a ?? FEND));
  const ALL = [...TL, ...TAIL]; return { total: TOTAL, scenes: ALL.map(e => ({ type: `${e.s.type}/${e.mode}`, at: e.at, d: e.d })), cues: ALL.flatMap(e => e.S.cues(e.s, e.d).filter(([t]) => t < e.d).map(([t, n]) => [e.at + t, n])) };
}
function caption(t, y) {
  const q = CAP.find(q => t >= q.a && t < q.b); if (!q) return;
  save(() => { let sz = 92; const M = () => { c.font = `${sz}px ${DISPLAY}`; q.w.forEach(k => k.wd = c.measureText(k.w).width); return q.w.reduce((n, k) => n + k.wd, 0) + sz * .28 * (q.w.length - 1); }; let w = M(); if (w > 880) { sz *= 880 / w; w = M(); }
    const rtl = q.w.some(k => /[\u0600-\u06ff]/.test(k.w)), pop = mix(.9, 1, outExpo(seg(t, q.a, q.a + .2))); c.translate(CX, y); c.scale(pop, pop); let x = rtl ? w / 2 : -w / 2; c.textAlign = 'center'; c.lineJoin = 'round'; c.direction = rtl ? 'rtl' : 'ltr';
    q.w.forEach((k, i) => { const m = x + (rtl ? -1 : 1) * k.wd / 2, on = t >= k.a && t < (q.w[i + 1]?.a ?? q.b); if (on) { c.fillStyle = P.box; c.beginPath(); c.roundRect(m - k.wd / 2 - 14, -sz * .86, k.wd + 28, sz * 1.2, 14); c.fill(); } else { c.strokeStyle = MUSEUM ? 'rgba(0,0,0,.9)' : 'rgba(0,0,0,.75)'; c.lineWidth = 14; c.strokeText(k.w, m, 0); } c.fillStyle = on ? P.onBox : '#fff'; c.fillText(k.w, m, 0); x += (rtl ? -1 : 1) * (k.wd + sz * .28); }); });
}
function footage(x, y, w, h, r, zoom) { // قص cover حول الوجه (focus)
  const [fx, fy] = C.footage.focus || [.5, .38], s = Math.max(w / W, h / H) * zoom, sw = w / s, sh = h / s, sx = cl(W * fx - sw / 2, 0, W - sw), sy = cl(H * fy - sh / 2, 0, H - sh);
  save(() => { c.beginPath(); c.roundRect(x, y, w, h, r); c.clip(); c.drawImage(FOOT, sx, sy, sw, sh, x, y, w, h); });
}
function paintEdit(t) {
  NOW = t;
  const z = TAIL.find(e => t >= e.at && t < e.at + e.d); if (z) { background(t, 1); return save(() => z.S.draw(t - z.at, z.d, z.s)); }
  const e = TL.find(e => t >= e.at && t < e.at + e.d), lt = e ? t - e.at : 0, i = C.cuts.findIndex(q => t < q.o + q.b - q.a), q = C.cuts[Math.max(0, i)], zoom = (i % 2 ? 1.1 : 1) + .03 * (t - q.o) / (q.b - q.a);
  let k = 0; if (e && e.mode === 'split') { const p = TL[TL.indexOf(e) - 1], n = TL[TL.indexOf(e) + 1], j = p && p.mode !== 'over' && e.at - p.at - p.d < .05, l = n && n.mode !== 'over' && n.at - e.at - e.d < .05; k = (j ? 1 : outExpo(seg(lt, 0, .5))) * (l ? 1 : 1 - inOut(seg(lt, e.d - .35, e.d))); }
  if (e && e.mode === 'full') { background(t, e.S.heat || 0); save(() => e.S.draw(lt, e.d, e.s)); }
  else {
    if (k > 0) { background(t, 1); save(() => { c.globalAlpha = k; c.beginPath(); c.rect(0, 0, W, 940); c.clip(); c.translate(W * .16, -94); c.scale(.68, .68); e.S.draw(lt, e.d, e.s); }); }
    footage(mix(0, 50, k), mix(0, 950, k), mix(W, 980, k), mix(H, 800, k), 48 * k, zoom);
    if (e && e.mode === 'over') { const a = seg(lt, 0, .25) * (1 - seg(lt, e.d - .25, e.d)); save(() => { c.globalAlpha = a * .75; const y = (e.s.y || 420) + 40, g = c.createLinearGradient(0, y - 420, 0, y + 520); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.6, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,.75)'); c.fillStyle = g; c.fillRect(0, y - 420, W, H); }); const old = P; P = { ...P, text: '#FFFFFF', accent: P.box }; save(() => e.S.draw(lt, e.d, e.s)); P = old; }
  }
  if (!(e && e.s.captions === false)) caption(t, e && e.s.captionY ? e.s.captionY : mix(C.captionY || 1430, 1725, k));
  if (C.progress !== false) { c.fillStyle = P.accent; c.fillRect(W * (1 - t / TOTAL), 0, W * t / TOTAL, 12); }
}
async function frameEdit(t, fps, blur, img, fg) {
  if (fg) { FG = new Image(); FG.src = fg; await FG.decode(); }
  FOOT = new Image(); FOOT.src = img; await FOOT.decode(); if (!TL.some(e => t >= e.at - .05 && t < e.at + e.d)) blur = 1; return frame(t, fps, blur);
}
function paint(ctx, t) {
  if (C.footage) { c = ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; return paintEdit(t); }
  c = ctx; const i = Math.max(0, TL.findIndex(e => t < e.at + e.d)), e = t >= TOTAL ? TL[TL.length - 1] : TL[i], lt = Math.min(t - e.at, e.d), prev = TL[TL.indexOf(e) - 1];
  const h = e.S.heat || 0, ph = prev ? prev.S.heat || 0 : h; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
  background(t, mix(ph, h, seg(lt, 0, .6)));
  if (C.brand.corner !== false && ['chaos', 'pain', 'dot'].includes(e.s.type)) save(() => { c.globalAlpha = e.s.type === 'dot' ? seg(lt, .6, 1) : 1; c.font = `54px ${DISPLAY}`; c.textAlign = 'center'; c.fillStyle = P.text; c.fillText(C.brand.name, CX, 275); });
  c.save(); e.S.draw(lt, e.d, e.s); c.restore();
}
const main = document.createElement('canvas'), sub = document.createElement('canvas'); for (const k of [main, sub]) { k.width = W; k.height = H; }
const mc = main.getContext('2d'), sc = sub.getContext('2d');
function frame(t, fps, blur) { // ضبابية حركة: متوسط عدة لحظات داخل نفس الإطار
  for (let j = 0; j < blur; j++) { paint(sc, t + j / blur * .5 / fps); mc.globalAlpha = 1 / (j + 1); mc.drawImage(sub, 0, 0); }
  return main.toDataURL('image/jpeg', .95);
}
