// The Lantern Keeper's Last Watch — a one-room escape game.
// One room, one frame: a lighthouse keeper's study just before dawn.
// Three locks: a brass-key desk drawer, a keypad wall safe whose code is
// counted off the bookshelf, and a symbol dial on the door chain whose
// order is woven into the rug in plain sight. All art is drawn on canvas,
// all sound is synthesised; no assets, no network.
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const W = 1280, H = 720;
let scale = 1, ox = 0, oy = 0, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  scale = Math.min(innerWidth / W, innerHeight / H);
  ox = (innerWidth - W * scale) / 2; oy = (innerHeight - H * scale) / 2;
}
addEventListener('resize', resize); resize();

const SYMBOLS = ['sun', 'moon', 'wave', 'star', 'anchor'];
const state = {
  screen: 'title', panel: null, t: 0, startedAt: 0, elapsed: 0, clicks: 0, hints: 0,
  msg: 'Dawn is coming. Click the room — start low, start soft.', msgT: 0,
  rugSearched: false, hasKey: false, drawerOpen: false, hasPage: false,
  safeOpen: false, hasCrank: false, crankIn: false, dial: [0, 0, 0], chainOff: false,
  keypad: '', selected: null, shake: 0, catAwake: 0, muted: false, wonAt: 0,
};
const SOLUTION = { code: '352', dial: [1, 2, 3] }; // teal/red/gold spines; moon, wave, star
const params = new URLSearchParams(location.search);
function applyShot() {
  const shot = params.get('shot');
  if (!shot) return;
  state.screen = 'play'; state.startedAt = performance.now() - 75400;
  if (shot === 'play' || shot === 'keypad' || shot === 'dial' || shot === 'win') {
    state.rugSearched = true; state.hasKey = true; state.drawerOpen = true; state.hasPage = true;
    state.msg = 'The drawer held a torn log page. Sea-glass, ember, brass…';
  }
  if (shot === 'keypad') { state.panel = 'keypad'; state.keypad = '35'; }
  if (shot === 'dial' || shot === 'win') {
    state.safeOpen = true; state.hasCrank = true; state.crankIn = true; state.dial = [1, 2, 0];
    state.panel = 'dial'; state.msg = 'The crank turns. Moon, wave… one ring left.';
  }
  if (shot === 'win') { state.panel = null; state.dial = [1, 2, 3]; state.chainOff = true; state.screen = 'win'; state.wonAt = 75400; }
}
applyShot();

// ---------- audio (synthesised, starts on first click) ----------
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* silent */ } } if (AC && AC.state === 'suspended') AC.resume(); }
function tone(f, dur = 0.12, type = 'sine', vol = 0.08, when = 0, slide = 0) {
  if (!AC || state.muted) return;
  const t = AC.currentTime + when, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
}
const sClick = () => tone(660, 0.05, 'triangle', 0.05);
const sPick = () => { tone(880, 0.09, 'triangle', 0.07); tone(1318, 0.12, 'triangle', 0.06, 0.07); };
const sUnlock = () => { tone(220, 0.08, 'square', 0.04); tone(440, 0.1, 'triangle', 0.08, 0.09); tone(880, 0.18, 'triangle', 0.07, 0.18); };
const sBad = () => tone(160, 0.18, 'sawtooth', 0.045, 0, -60);
const sWin = () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.08, i * 0.13));

// ---------- helpers ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function fill(x, y, w, h, c, r = 0) { ctx.fillStyle = c; if (r) { rr(x, y, w, h, r); ctx.fill(); } else ctx.fillRect(x, y, w, h); }
function text(s, x, y, size = 20, c = '#f3e9d2', align = 'left', font = 'Georgia, serif', weight = '') {
  ctx.fillStyle = c; ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function say(s) { state.msg = s; state.msgT = state.t; statusEl.textContent = s; }
function stage() {
  if (!state.hasKey) return 0;
  if (!state.drawerOpen) return 1;
  if (!state.safeOpen) return 2;
  if (!state.crankIn) return 3;
  if (!state.chainOff) return 4;
  return 5;
}
const OBJECTIVES = [
  'Search the room for a way into the desk',
  'Open the locked desk drawer',
  'Crack the wall safe (count the shelf)',
  'Fit the crank beside the door',
  'Set the door dial — the rug remembers',
  'Step into the dawn',
];
const HINTS = [
  'Something glints where feet land first. Try the rug.',
  'The brass key fits the desk drawer. Click the drawer.',
  'Read the log page, then count teal, red and gold book spines.',
  'The safe held a crank. Click the dial housing beside the door.',
  'The rug border reads left to right: moon, wave, star.',
  'You are out. The lamp can rest now.',
];

// ---------- room art ----------
function drawRoom() {
  const t = state.t;
  // back wall
  const wall = ctx.createLinearGradient(0, 0, 0, 560);
  wall.addColorStop(0, '#2c3e57'); wall.addColorStop(0.7, '#24344c'); wall.addColorStop(1, '#1c2a3f');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, W, 560);
  ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 2;
  for (let x = 40; x < W; x += 86) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 560); ctx.stroke(); }
  fill(0, 540, W, 14, '#141f30');
  // floor with perspective planks
  const fl = ctx.createLinearGradient(0, 554, 0, H);
  fl.addColorStop(0, '#5a4030'); fl.addColorStop(1, '#3a281c');
  ctx.fillStyle = fl; ctx.fillRect(0, 554, W, H - 554);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) { const x = i * 128; ctx.beginPath(); ctx.moveTo(640 + (x - 640) * 0.72, 554); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 578; y < H; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  drawWindow(t); drawPainting(); drawClock(t); drawShelf(); drawDesk(t);
  drawSafe(); drawDoor(t); drawLamp(t); drawRug(); drawCat(t); drawPlant(t);
  // dust motes in the lamp light
  ctx.fillStyle = 'rgba(255,230,170,0.5)';
  for (let i = 0; i < 42; i++) {
    const x = (i * 173 + Math.sin(t * 0.3 + i) * 22 + 1280) % 1280;
    const y = 90 + ((i * 97 + t * 9) % 430);
    ctx.globalAlpha = 0.12 + 0.2 * Math.abs(Math.sin(t + i));
    ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawWindow(t) {
  // arched window, dawn sea outside
  ctx.save();
  ctx.beginPath(); ctx.moveTo(78, 430); ctx.lineTo(78, 180); ctx.quadraticCurveTo(78, 74, 190, 74);
  ctx.quadraticCurveTo(302, 74, 302, 180); ctx.lineTo(302, 430); ctx.closePath(); ctx.clip();
  const sky = ctx.createLinearGradient(0, 60, 0, 430);
  sky.addColorStop(0, '#1d2f52'); sky.addColorStop(0.55, '#7a5a7e'); sky.addColorStop(0.82, '#e8906a'); sky.addColorStop(1, '#f7c873');
  ctx.fillStyle = sky; ctx.fillRect(60, 60, 260, 380);
  ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(190, 356, 34, 0, 7); ctx.fill(); // rising sun
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 26; i++) { const x = 86 + (i * 67) % 210, y = 92 + (i * 41) % 150; ctx.globalAlpha = Math.max(0, 0.8 - y / 260); ctx.fillRect(x, y, 2, 2); }
  ctx.globalAlpha = 1;
  // sea
  ctx.fillStyle = '#274b6b'; ctx.fillRect(60, 356, 260, 84);
  ctx.strokeStyle = 'rgba(255,205,140,0.75)'; ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const y = 366 + i * 8, wob = Math.sin(t * 1.6 + i * 1.7) * 8;
    ctx.beginPath(); ctx.moveTo(150 + wob, y); ctx.lineTo(232 - wob, y); ctx.stroke();
  }
  // distant headland + tiny lighthouse
  ctx.fillStyle = '#16263e'; ctx.beginPath(); ctx.moveTo(60, 356); ctx.lineTo(140, 322); ctx.lineTo(196, 356); ctx.closePath(); ctx.fill();
  fill(126, 292, 10, 34, '#e8e0cc'); fill(126, 300, 10, 6, '#c8554a'); fill(126, 312, 10, 6, '#c8554a');
  const beam = 0.5 + 0.5 * Math.sin(t * 0.7);
  ctx.fillStyle = `rgba(255,240,180,${0.10 + beam * 0.16})`;
  ctx.beginPath(); ctx.moveTo(131, 290); ctx.lineTo(302, 252 + beam * 40); ctx.lineTo(302, 300 + beam * 40); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#0f1826'; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.moveTo(78, 430); ctx.lineTo(78, 180); ctx.quadraticCurveTo(78, 74, 190, 74);
  ctx.quadraticCurveTo(302, 74, 302, 180); ctx.lineTo(302, 430); ctx.stroke();
  ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(190, 78); ctx.lineTo(190, 430); ctx.moveTo(80, 258); ctx.lineTo(300, 258); ctx.stroke();
  fill(58, 430, 264, 14, '#4a3423', 3);
  // curtains
  ctx.fillStyle = '#6e3548';
  ctx.beginPath(); ctx.moveTo(66, 70); ctx.quadraticCurveTo(120, 210, 92, 420); ctx.lineTo(60, 420); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(314, 70); ctx.quadraticCurveTo(260, 210, 288, 420); ctx.lineTo(320, 420); ctx.closePath(); ctx.fill();
}
function drawPainting() {
  fill(392, 84, 196, 138, '#8a6a34', 4); fill(402, 94, 176, 118, '#1b2c47');
  const g = ctx.createLinearGradient(0, 94, 0, 212); g.addColorStop(0, '#24365c'); g.addColorStop(1, '#c97a5a');
  ctx.fillStyle = g; ctx.fillRect(402, 94, 176, 118);
  ctx.fillStyle = '#f4e3b2'; ctx.beginPath(); ctx.arc(452, 128, 15, 0, 7); ctx.fill();
  ctx.fillStyle = '#31497a'; ctx.beginPath(); ctx.arc(462, 122, 13, 0, 7); ctx.fill(); // crescent moon
  ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 2;
  [[516, 116], [544, 140], [496, 150]].forEach(([x, y]) => {
    ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y); ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7); ctx.stroke();
  });
  ctx.strokeStyle = '#9fd4e8'; ctx.lineWidth = 3;
  for (let r = 0; r < 3; r++) { ctx.beginPath(); for (let x = 410; x <= 570; x += 8) ctx.lineTo(x, 182 + r * 11 + Math.sin(x / 18 + r) * 4); ctx.stroke(); }
  text('the keeper’s chart', 490, 236, 14, 'rgba(243,233,210,0.75)', 'center', 'Georgia, serif', 'italic');
}
function drawClock(t) {
  const x = 728, y = 150;
  fill(x - 44, y - 62, 88, 196, '#4a3423', 10); fill(x - 36, y - 54, 72, 180, '#5d4230', 8);
  ctx.fillStyle = '#f0e4c4'; ctx.beginPath(); ctx.arc(x, y - 14, 31, 0, 7); ctx.fill();
  ctx.strokeStyle = '#2c2118'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 14, 31, 0, 7); ctx.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(x + Math.sin(a) * 25, y - 14 - Math.cos(a) * 25); ctx.lineTo(x + Math.sin(a) * 29, y - 14 - Math.cos(a) * 29); ctx.stroke(); }
  const ha = (5.92 / 12) * Math.PI * 2, ma = (55 / 60) * Math.PI * 2;
  ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x + Math.sin(ha) * 16, y - 14 - Math.cos(ha) * 16); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x + Math.sin(ma) * 24, y - 14 - Math.cos(ma) * 24); ctx.stroke();
  const swing = Math.sin(t * 2.2) * 0.32;
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y + 30); ctx.lineTo(x + Math.sin(swing) * 62, y + 30 + Math.cos(swing) * 62); ctx.stroke();
  ctx.fillStyle = '#e3b959'; ctx.beginPath(); ctx.arc(x + Math.sin(swing) * 62, y + 30 + Math.cos(swing) * 62, 10, 0, 7); ctx.fill();
}
const BOOK_COLORS = { teal: '#2e8b8b', red: '#b84a42', gold: '#d9a441' };
// exactly 3 teal, 5 red, 2 gold — the safe code, in plain sight
const BOOKS = ['red', 'teal', 'red', 'gold', 'red', 'teal', 'red', 'red', 'teal', 'gold'];
function drawShelf() {
  fill(372, 286, 252, 258, '#3d2b1d', 4); fill(384, 298, 228, 234, '#2a1e14');
  [368, 448, 524].forEach(y => fill(384, y, 228, 10, '#543d28'));
  let x = 396;
  BOOKS.forEach((c, i) => {
    const h = 56 + (i * 13) % 14, w = 19;
    fill(x, 368 - h, w, h, BOOK_COLORS[c], 2);
    fill(x + 3, 368 - h + 8, w - 6, 3, 'rgba(255,240,200,0.55)');
    fill(x + 3, 360, w - 6, 3, 'rgba(0,0,0,0.3)');
    x += w + 3;
  });
  // middle shelf: jars, a model boat, stacked logs
  [410, 446].forEach((jx, i) => { fill(jx, 408, 28, 40, i ? '#7d9db5' : '#a8c3a0', 6); fill(jx + 4, 400, 20, 10, '#8a6a34', 3); });
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(512, 438); ctx.lineTo(574, 438); ctx.lineTo(560, 450); ctx.lineTo(524, 450); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(543, 438); ctx.lineTo(543, 402); ctx.lineTo(566, 434); ctx.closePath();
  ctx.fillStyle = '#e8e0cc'; ctx.fill(); ctx.stroke();
  [0, 1, 2].forEach(i => fill(404 + i * 4, 500 - i * 15, 92, 13, ['#6e4a5a', '#46617a', '#77683a'][i], 2));
  text('log books', 452, 522, 13, 'rgba(243,233,210,0.6)', 'center', 'Georgia, serif', 'italic');
  // brass telescope on the bottom shelf
  ctx.save(); ctx.translate(548, 500); ctx.rotate(-0.32);
  fill(-34, -6, 68, 12, '#b08a3e', 5); fill(26, -8, 14, 16, '#8a6a34', 3); ctx.restore();
}
function drawDesk(t) {
  fill(96, 452, 300, 16, '#6b4a2f', 3);
  fill(112, 468, 20, 84, '#4a3423'); fill(360, 468, 20, 84, '#4a3423');
  // papers, ink, candle, mug
  ctx.save(); ctx.translate(176, 444); ctx.rotate(-0.08); fill(-52, -8, 104, 14, '#efe4c8', 2);
  ctx.strokeStyle = 'rgba(60,50,40,0.6)'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-42, -3 + i * 5); ctx.lineTo(30 - i * 14, -3 + i * 5); ctx.stroke(); }
  ctx.restore();
  fill(258, 432, 16, 20, '#22304a', 3);
  const flick = Math.sin(t * 11) * 1.6 + Math.sin(t * 23) * 0.8;
  fill(312, 424, 12, 28, '#e8e0cc', 3);
  ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.ellipse(318 + flick * 0.4, 414, 5, 10 + flick, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,180,80,0.16)'; ctx.beginPath(); ctx.arc(318, 416, 44, 0, 7); ctx.fill();
  fill(340, 434, 22, 18, '#b84a42', 4);
  // the locked drawer (centre of the desk front)
  fill(196, 474, 150, 62, '#543d28', 4);
  ctx.strokeStyle = state.drawerOpen ? '#2e8b8b' : '#c9a24d'; ctx.lineWidth = 2.5; rr(204, 482, 134, 46, 3); ctx.stroke();
  if (state.drawerOpen) {
    fill(204, 482, 134, 46, '#1e150d', 3);
    ctx.save(); ctx.translate(238, 500); ctx.rotate(-0.06); fill(-30, -14, 60, 30, '#efe4c8', 2); ctx.restore();
    text('open', 306, 506, 14, '#9fd4c8', 'center', 'Georgia, serif', 'italic');
  } else {
    ctx.fillStyle = '#e3b959'; ctx.beginPath(); ctx.arc(271, 500, 9, 0, 7); ctx.fill();
    fill(268, 500, 6, 12, '#2c2118', 3);
    text('locked drawer', 271, 524, 13, 'rgba(243,233,210,0.75)', 'center', 'Georgia, serif', 'italic');
  }
  // chair with cushion
  fill(150, 520, 86, 14, '#5d4230', 4); fill(158, 534, 12, 34, '#4a3423'); fill(216, 534, 12, 34, '#4a3423');
  fill(156, 506, 74, 16, '#6e3548', 7);
}
function drawSafe() {
  const x = 806, y = 300;
  fill(x, y, 150, 150, '#39424f', 10); fill(x + 10, y + 10, 130, 130, '#454f5e', 8);
  ctx.strokeStyle = '#20262f'; ctx.lineWidth = 3; rr(x + 10, y + 10, 130, 130, 8); ctx.stroke();
  if (state.safeOpen) {
    fill(x + 22, y + 22, 106, 106, '#141a21', 6);
    text('empty —', x + 75, y + 66, 16, '#9fd4c8', 'center', 'Georgia, serif', 'italic');
    text('crank taken', x + 75, y + 90, 16, '#9fd4c8', 'center', 'Georgia, serif', 'italic');
    // swung-open door
    ctx.save(); ctx.translate(x + 140, y + 75); ctx.transform(0.42, 0.1, 0, 1, 0, 0);
    fill(0, -65, 130, 130, '#4d5866', 8); ctx.restore();
  } else {
    // keypad hint plate + handle wheel
    fill(x + 30, y + 24, 90, 44, '#20262f', 5);
    text('• • •', x + 75, y + 47, 24, '#7fe0c3', 'center', 'monospace', 'bold');
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x + 75, y + 104, 24, 0, 7); ctx.stroke();
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; ctx.beginPath(); ctx.moveTo(x + 75, y + 104); ctx.lineTo(x + 75 + Math.cos(a) * 24, y + 104 + Math.sin(a) * 24); ctx.stroke(); }
    text('wall safe', x + 75, y + 168, 14, 'rgba(243,233,210,0.75)', 'center', 'Georgia, serif', 'italic');
  }
}
function drawSymbol(name, x, y, s, c) {
  ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = Math.max(2, s / 7); ctx.lineCap = 'round';
  if (name === 'sun') { ctx.beginPath(); ctx.arc(x, y, s * 0.34, 0, 7); ctx.stroke(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * s * 0.46, y + Math.sin(a) * s * 0.46); ctx.lineTo(x + Math.cos(a) * s * 0.62, y + Math.sin(a) * s * 0.62); ctx.stroke(); } }
  if (name === 'moon') { ctx.beginPath(); ctx.arc(x, y, s * 0.42, 0.6, 5.6); ctx.stroke(); ctx.beginPath(); ctx.arc(x + s * 0.22, y - s * 0.1, s * 0.34, 0.9, 5.3); ctx.stroke(); }
  if (name === 'wave') { for (let r = -1; r <= 1; r++) { ctx.beginPath(); for (let i = -10; i <= 10; i++) ctx.lineTo(x + i * s / 16, y + r * s * 0.3 + Math.sin(i / 3) * s * 0.12); ctx.stroke(); } }
  if (name === 'star') { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? s * 0.24 : s * 0.52; const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); ctx.fill(); }
  if (name === 'anchor') { ctx.beginPath(); ctx.arc(x, y - s * 0.34, s * 0.14, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y - s * 0.2); ctx.lineTo(x, y + s * 0.44); ctx.moveTo(x - s * 0.3, y - s * 0.02); ctx.lineTo(x + s * 0.3, y - s * 0.02); ctx.moveTo(x - s * 0.42, y + s * 0.18); ctx.quadraticCurveTo(x, y + s * 0.62, x + s * 0.42, y + s * 0.18); ctx.stroke(); }
}
function drawDoor(t) {
  const x = 1024, y = 128, w = 178, h = 426;
  fill(x - 12, y - 12, w + 24, h + 12, '#141f30', 6);
  if (state.chainOff) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#f7c873'); g.addColorStop(0.6, '#e8906a'); g.addColorStop(1, '#7a9db5');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,246,214,0.9)'; ctx.beginPath(); ctx.arc(x + w / 2, y + 150, 42, 0, 7); ctx.fill();
    ctx.fillStyle = '#274b6b'; ctx.fillRect(x, y + 300, w, h - 300);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + 16, y + 322 + i * 20); ctx.lineTo(x + w - 16, y + 322 + i * 20 + Math.sin(t * 2 + i) * 3); ctx.stroke(); }
    // door swung inward
    ctx.save(); ctx.translate(x, y); ctx.transform(0.3, 0.06, 0, 1, 0, 0); fill(0, 0, w, h, '#4a3423'); ctx.restore();
    text('open — dawn!', x + w / 2, y - 30, 17, '#ffd98a', 'center', 'Georgia, serif', 'bold italic');
  } else {
    fill(x, y, w, h, '#5d4230');
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + i * w / 4, y); ctx.lineTo(x + i * w / 4, y + h); ctx.stroke(); }
    [y + 52, y + 196, y + 340].forEach(py => { ctx.strokeStyle = '#3d2b1d'; ctx.lineWidth = 4; rr(x + 18, py, w - 36, 104, 4); ctx.stroke(); });
    ctx.fillStyle = '#e3b959'; ctx.beginPath(); ctx.arc(x + 26, y + 238, 10, 0, 7); ctx.fill();
    // the chain + symbol dial housing
    ctx.strokeStyle = '#9aa5b1'; ctx.lineWidth = 5; ctx.setLineDash([9, 6]);
    ctx.beginPath(); ctx.moveTo(x - 6, y + 210); ctx.quadraticCurveTo(x + w / 2, y + 246, x + w + 6, y + 210); ctx.stroke();
    ctx.setLineDash([]);
    const dx = x + w / 2, dy = y + 238;
    ctx.fillStyle = '#39424f'; ctx.beginPath(); ctx.arc(dx, dy, 54, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(dx, dy, 54, 0, 7); ctx.stroke();
    state.dial.forEach((s, i) => drawSymbol(SYMBOLS[s], dx - 34 + i * 34, dy, 30, '#ffe9b0'));
    text('symbol dial', dx, dy + 74, 14, 'rgba(243,233,210,0.8)', 'center', 'Georgia, serif', 'italic');
    if (state.crankIn) text('crank fitted ✓', dx, dy - 62, 14, '#9fd4c8', 'center', 'Georgia, serif', 'italic');
  }
}
function drawLamp(t) {
  const sway = Math.sin(t * 0.8) * 6, x = 640 + sway;
  ctx.strokeStyle = '#141f30'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(640, 0); ctx.lineTo(x, 58); ctx.stroke();
  const glow = ctx.createRadialGradient(x, 92, 6, x, 92, 300);
  glow.addColorStop(0, 'rgba(255,214,140,0.34)'); glow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = glow; ctx.fillRect(x - 300, 0, 600, 420);
  fill(x - 26, 56, 52, 14, '#8a6a34', 4);
  ctx.fillStyle = 'rgba(255,226,160,0.92)';
  ctx.beginPath(); ctx.moveTo(x - 20, 70); ctx.lineTo(x + 20, 70); ctx.lineTo(x + 30, 116); ctx.lineTo(x - 30, 116); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff6da'; ctx.beginPath(); ctx.ellipse(x, 94, 9, 15 + Math.sin(t * 9) * 1.5, 0, 0, 7); ctx.fill();
  fill(x - 32, 116, 64, 10, '#8a6a34', 4);
}
function drawRug() {
  // the clue in plain sight: moon, wave, star woven along the border
  ctx.save();
  ctx.beginPath(); ctx.moveTo(330, 612); ctx.lineTo(950, 612); ctx.lineTo(1010, 700); ctx.lineTo(270, 700); ctx.closePath();
  ctx.fillStyle = '#5e2f3e'; ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(356, 626); ctx.lineTo(924, 626); ctx.lineTo(968, 688); ctx.lineTo(312, 688); ctx.closePath();
  ctx.strokeStyle = 'rgba(201,162,77,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  drawSymbol('moon', 520, 642, 40, '#ffe9b0');
  drawSymbol('wave', 640, 642, 40, '#9fd4e8');
  drawSymbol('star', 760, 642, 40, '#ffe9b0');
  if (!state.rugSearched) {
    const glint = 0.5 + 0.5 * Math.sin(state.t * 3);
    ctx.fillStyle = `rgba(255,233,176,${0.35 + glint * 0.6})`;
    ctx.beginPath(); ctx.arc(402, 640, 4 + glint * 2, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.moveTo(330, 612); ctx.lineTo(430, 612); ctx.lineTo(404, 656); ctx.lineTo(312, 656); ctx.closePath(); ctx.fill();
  }
}
function drawCat(t) {
  const x = 768, y = 548, awake = state.t - state.catAwake < 2.4 && state.catAwake > 0;
  fill(x - 52, y - 6, 104, 14, '#6e3548', 7); // cushion on the floorboards
  ctx.fillStyle = '#3a3f4a';
  ctx.beginPath(); ctx.ellipse(x, y - 22, 44, 24, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 38, y - 34, 19, 0, 7); ctx.fill();
  [[x + 26, y - 48], [x + 46, y - 50]].forEach(([ex, ey]) => {
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + 6, ey - 13); ctx.lineTo(ex + 13, ey + 2); ctx.closePath(); ctx.fill();
  });
  ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 42, y - 18);
  ctx.quadraticCurveTo(x - 72, y - 30 + Math.sin(t * 1.4) * 6, x - 64, y - 52 + Math.sin(t * 1.4) * 8); ctx.stroke();
  if (awake) {
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(x + 32, y - 36, 3.4, 0, 7); ctx.arc(x + 46, y - 36, 3.4, 0, 7); ctx.fill();
    text('mrrp?', x + 52, y - 74, 16, '#f3e9d2', 'left', 'Georgia, serif', 'italic');
  } else {
    ctx.strokeStyle = '#20242e'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x + 32, y - 34, 4, 0.2, 2.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 46, y - 34, 4, 0.2, 2.9); ctx.stroke();
    text('z z', x + 56, y - 66 + Math.sin(t * 1.2) * 3, 15, 'rgba(243,233,210,0.65)', 'left', 'Georgia, serif', 'italic');
  }
}
function drawPlant(t) {
  fill(664, 492, 44, 52, '#9a5a44', 5); fill(660, 486, 52, 12, '#7d4634', 4);
  ctx.strokeStyle = '#3f7d5a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.42 + Math.sin(t + i) * 0.03;
    ctx.beginPath(); ctx.moveTo(686, 490);
    ctx.quadraticCurveTo(686 + Math.cos(a) * 34, 490 + Math.sin(a) * 44, 686 + Math.cos(a) * 56, 490 + Math.sin(a) * 72); ctx.stroke();
    ctx.fillStyle = '#4c9468';
    ctx.beginPath(); ctx.ellipse(686 + Math.cos(a) * 56, 490 + Math.sin(a) * 72, 11, 6, a, 0, 7); ctx.fill();
  }
}

// ---------- HUD ----------
function inventory() {
  const items = [];
  if (state.hasKey) items.push({ id: 'key', label: 'key' });
  if (state.hasPage) items.push({ id: 'page', label: 'page' });
  if (state.hasCrank) items.push({ id: 'crank', label: 'crank' });
  return items;
}
function drawItemIcon(id, x, y) {
  ctx.strokeStyle = '#ffe9b0'; ctx.fillStyle = '#ffe9b0'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  if (id === 'key') {
    ctx.beginPath(); ctx.arc(x - 12, y, 9, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + 22, y); ctx.moveTo(x + 14, y); ctx.lineTo(x + 14, y + 9); ctx.moveTo(x + 22, y); ctx.lineTo(x + 22, y + 11); ctx.stroke();
  } else if (id === 'page') {
    fill(x - 13, y - 16, 26, 32, '#efe4c8', 2);
    ctx.strokeStyle = 'rgba(60,50,40,0.7)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 8, y - 8 + i * 7); ctx.lineTo(x + 8 - (i % 2) * 5, y - 8 + i * 7); ctx.stroke(); }
  } else {
    ctx.beginPath(); ctx.arc(x - 14, y + 10, 8, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 14, y + 10); ctx.lineTo(x + 6, y - 8); ctx.lineTo(x + 20, y - 8); ctx.stroke();
    fill(x + 16, y - 14, 9, 12, '#b84a42', 3);
  }
}
function drawHUD() {
  // objective card
  fill(18, 16, 342, 64, 'rgba(10,16,28,0.72)', 10);
  ctx.strokeStyle = 'rgba(201,162,77,0.5)'; ctx.lineWidth = 1.5; rr(18, 16, 342, 64, 10); ctx.stroke();
  text('LAST WATCH', 34, 34, 13, '#c9a24d', 'left', 'Georgia, serif', 'bold');
  text(OBJECTIVES[stage()], 34, 58, 16.5, '#f3e9d2');
  // timer + buttons
  const secs = Math.floor((state.screen === 'win' ? state.wonAt : state.elapsed) / 1000);
  const clock = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  fill(1052, 16, 210, 44, 'rgba(10,16,28,0.72)', 10);
  text('⏱ ' + clock, 1070, 39, 19, '#f3e9d2', 'left', 'monospace', 'bold');
  text(state.muted ? '🔇 M' : '🔊 M', 1196, 39, 15, '#c9d4e4', 'center');
  // message bar
  fill(240, 664, 800, 42, 'rgba(10,16,28,0.78)', 21);
  ctx.strokeStyle = 'rgba(201,162,77,0.45)'; rr(240, 664, 800, 42, 21); ctx.stroke();
  text(state.msg, 640, 686, 18, '#ffe9b0', 'center', 'Georgia, serif', 'italic');
  // inventory
  const items = inventory();
  fill(18, 600, 206, 104, 'rgba(10,16,28,0.72)', 12);
  ctx.strokeStyle = 'rgba(201,162,77,0.5)'; rr(18, 600, 206, 104, 12); ctx.stroke();
  text('INVENTORY', 34, 620, 12, '#c9a24d', 'left', 'Georgia, serif', 'bold');
  if (!items.length) text('empty — search the room', 34, 656, 14.5, 'rgba(243,233,210,0.6)', 'left', 'Georgia, serif', 'italic');
  items.forEach((it, i) => {
    const x = 34 + i * 62, y = 636;
    fill(x, y, 54, 54, state.selected === it.id ? 'rgba(201,162,77,0.35)' : 'rgba(255,255,255,0.07)', 9);
    ctx.strokeStyle = state.selected === it.id ? '#ffd98a' : 'rgba(255,255,255,0.18)'; rr(x, y, 54, 54, 9); ctx.stroke();
    drawItemIcon(it.id, x + 27, y + 24);
    text(it.label, x + 27, y + 45, 11.5, '#f3e9d2', 'center');
  });
  // hint button
  fill(1120, 600, 142, 46, 'rgba(10,16,28,0.72)', 12);
  ctx.strokeStyle = 'rgba(201,162,77,0.5)'; rr(1120, 600, 142, 46, 12); ctx.stroke();
  text('💡 Hint (H)', 1191, 624, 17, '#ffe9b0', 'center');
  text('click objects to search · Esc closes panels', 1191, 668, 12.5, 'rgba(243,233,210,0.55)', 'center', 'Georgia, serif', 'italic');
}

// ---------- panels ----------
function panelBox(w, h, title) {
  fill(0, 0, W, H, 'rgba(6,10,18,0.62)');
  const x = (W - w) / 2 + (state.shake > 0 ? Math.sin(state.t * 60) * 6 * state.shake : 0), y = (H - h) / 2;
  fill(x, y, w, h, '#1d2a40', 16);
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2; rr(x, y, w, h, 16); ctx.stroke();
  text(title, W / 2, y + 38, 26, '#ffe9b0', 'center', 'Georgia, serif', 'bold');
  text('✕', x + w - 30, y + 34, 22, '#c9d4e4', 'center');
  return { x, y };
}
function drawKeypad() {
  const { x, y } = panelBox(380, 520, 'Wall Safe');
  text('three digits — the shelf remembers', W / 2, y + 72, 15.5, 'rgba(243,233,210,0.7)', 'center', 'Georgia, serif', 'italic');
  fill(x + 70, y + 92, 240, 58, '#0d1622', 8);
  const shown = (state.keypad + '···').slice(0, 3).split('').join('  ');
  text(shown, W / 2, y + 122, 36, '#7fe0c3', 'center', 'monospace', 'bold');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];
  keys.forEach((k, i) => {
    const kx = x + 62 + (i % 3) * 92, ky = y + 172 + Math.floor(i / 3) * 72;
    fill(kx, ky, 76, 58, k === 'C' || k === '⌫' ? '#5e2f3e' : '#2c3e57', 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; rr(kx, ky, 76, 58, 10); ctx.stroke();
    text(k, kx + 38, ky + 30, 26, '#f3e9d2', 'center', 'monospace', 'bold');
  });
  text('type digits on your keyboard too', W / 2, y + 492, 13.5, 'rgba(243,233,210,0.55)', 'center', 'Georgia, serif', 'italic');
}
function drawDial() {
  const { x, y } = panelBox(560, 430, 'Door Chain Dial');
  text(state.crankIn ? 'click a ring to turn it — left to right' : 'the rings will not turn without a crank', W / 2, y + 74, 16, 'rgba(243,233,210,0.75)', 'center', 'Georgia, serif', 'italic');
  state.dial.forEach((s, i) => {
    const cx = W / 2 - 150 + i * 150, cy = y + 196;
    ctx.fillStyle = '#39424f'; ctx.beginPath(); ctx.arc(cx, cy, 64, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 64, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 50, 0, 7); ctx.stroke();
    drawSymbol(SYMBOLS[s], cx, cy, 62, '#ffe9b0');
    text(SYMBOLS[s], cx, cy + 88, 16, '#f3e9d2', 'center', 'Georgia, serif', 'italic');
    text('▲', cx, cy - 82, 15, '#c9a24d', 'center');
  });
  if (state.crankIn) {
    ctx.save(); ctx.translate(W / 2, y + 352); ctx.rotate(state.t * 0.6);
    ctx.strokeStyle = '#e3b959'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, 0); ctx.stroke(); ctx.restore();
    fill(W / 2 + 24, y + 340, 12, 24, '#b84a42', 5);
    text('crank fitted', W / 2, y + 396, 15, '#9fd4c8', 'center', 'Georgia, serif', 'italic');
  } else {
    text('🔒 find what turns it', W / 2, y + 368, 17, '#e8a0a0', 'center');
  }
}
function drawNote() {
  const { x, y } = panelBox(520, 400, 'Torn Log Page');
  ctx.save(); ctx.translate(W / 2, y + 216); ctx.rotate(-0.015);
  fill(-208, -128, 416, 256, '#efe4c8', 4);
  ctx.strokeStyle = 'rgba(120,90,50,0.5)'; rr(-208, -128, 416, 256, 4); ctx.stroke();
  const lines = [
    'Last watch. If I oversleep, forgive me —',
    'the chain is set so the cat cannot wander.',
    '',
    'The safe remembers the shelf, in order:',
    'sea-glass, then ember, then brass.',
    'Count the spines. Nothing more, nothing less.',
    '',
    'And the door? The rug under your feet',
    'has said it every night for twenty years.',
    '— E. Vane, keeper',
  ];
  lines.forEach((l, i) => text(l, 0, -96 + i * 24, 17.5, '#3a2e20', 'center', 'Georgia, serif', i === 9 ? 'italic' : ''));
  ctx.restore();
}
function drawShelfZoom() {
  const { y } = panelBox(640, 380, 'The Bookshelf');
  text('ten spines, three colours — count them', W / 2, y + 76, 16, 'rgba(243,233,210,0.75)', 'center', 'Georgia, serif', 'italic');
  let x = W / 2 - 205;
  BOOKS.forEach((c, i) => {
    const h = 128 + (i * 17) % 30;
    fill(x, y + 280 - h, 36, h, BOOK_COLORS[c], 3);
    fill(x + 5, y + 280 - h + 14, 26, 4, 'rgba(255,240,200,0.55)');
    x += 41;
  });
  fill(W / 2 - 220, y + 280, 440, 12, '#543d28', 3);
  [['sea-glass', '#2e8b8b'], ['ember', '#b84a42'], ['brass', '#d9a441']].forEach(([name, c], i) => {
    const lx = W / 2 - 150 + i * 150;
    fill(lx - 52, y + 316, 18, 18, c, 3);
    text(name, lx - 26, y + 326, 16, '#f3e9d2', 'left', 'Georgia, serif', 'italic');
  });
}
function drawPaintingZoom() {
  const { y } = panelBox(600, 430, 'The Keeper’s Chart');
  const g = ctx.createLinearGradient(0, y + 90, 0, y + 330);
  g.addColorStop(0, '#24365c'); g.addColorStop(1, '#c97a5a');
  ctx.fillStyle = g; ctx.fillRect(W / 2 - 240, y + 90, 480, 240);
  ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 8; ctx.strokeRect(W / 2 - 240, y + 90, 480, 240);
  drawSymbol('moon', W / 2 - 140, y + 160, 74, '#f4e3b2');
  drawSymbol('star', W / 2 + 130, y + 150, 54, '#ffe9b0');
  drawSymbol('wave', W / 2, y + 268, 110, '#9fd4e8');
  text('“first the moon drowns, then the wave, then the star”', W / 2, y + 372, 18, '#ffe9b0', 'center', 'Georgia, serif', 'italic');
  text('— pencilled on the frame, in a keeper’s hand', W / 2, y + 400, 14, 'rgba(243,233,210,0.6)', 'center', 'Georgia, serif', 'italic');
}

// ---------- screens ----------
function drawTitle() {
  drawRoom();
  fill(0, 0, W, H, 'rgba(6,10,18,0.45)');
  fill(330, 108, 620, 470, 'rgba(16,24,40,0.92)', 20);
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2; rr(330, 108, 620, 470, 20); ctx.stroke();
  drawSymbol('moon', 470, 178, 44, '#ffe9b0'); drawSymbol('wave', 640, 178, 44, '#9fd4e8'); drawSymbol('star', 810, 178, 44, '#ffe9b0');
  text('THE LANTERN KEEPER’S', 640, 244, 40, '#f3e9d2', 'center', 'Georgia, serif', 'bold');
  text('LAST WATCH', 640, 292, 52, '#ffd98a', 'center', 'Georgia, serif', 'bold');
  text('One room. Three locks. Dawn in a few minutes.', 640, 342, 19, 'rgba(243,233,210,0.85)', 'center', 'Georgia, serif', 'italic');
  const how = [
    '🔍  Click objects to search them',
    '🎒  What you find goes in the inventory (bottom left)',
    '🔢  A drawer, a keypad safe, a symbol dial',
    '🧶  The clue you need most is in plain sight',
  ];
  how.forEach((l, i) => text(l, 640, 388 + i * 32, 17.5, '#dbe4f2', 'center'));
  const pulse = 1 + Math.sin(state.t * 3) * 0.02;
  ctx.save(); ctx.translate(640, 534); ctx.scale(pulse, pulse);
  fill(-130, -28, 260, 56, '#b84a42', 28);
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2; rr(-130, -28, 260, 56, 28); ctx.stroke();
  text('▶  Begin the watch', 0, 2, 22, '#fff6da', 'center', 'Georgia, serif', 'bold');
  ctx.restore();
}
function drawWin() {
  drawRoom(); drawHUD();
  fill(0, 0, W, H, 'rgba(6,10,18,0.35)');
  fill(360, 150, 560, 400, 'rgba(16,24,40,0.93)', 20);
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2; rr(360, 150, 560, 400, 20); ctx.stroke();
  text('🌅', 640, 222, 54, '#ffd98a', 'center');
  text('You step into the dawn', 640, 282, 38, '#ffd98a', 'center', 'Georgia, serif', 'bold');
  text('The chain drops. The cat follows, unimpressed.', 640, 326, 18, 'rgba(243,233,210,0.85)', 'center', 'Georgia, serif', 'italic');
  const secs = Math.floor(state.wonAt / 1000);
  const clock = `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, '0')}s`;
  text(`⏱  ${clock}      🖱  ${state.clicks} clicks      💡  ${state.hints} hints`, 640, 382, 20, '#f3e9d2', 'center');
  const grade = secs < 180 && state.hints === 0 ? 'Keeper-grade. E. Vane would nod.' : secs < 360 ? 'A fine watch, keeper.' : 'Out before the kettle boiled dry.';
  text(grade, 640, 422, 17, '#9fd4c8', 'center', 'Georgia, serif', 'italic');
  fill(510, 456, 260, 56, '#2e8b8b', 28);
  ctx.strokeStyle = '#ffd98a'; rr(510, 456, 260, 56, 28); ctx.stroke();
  text('↻  Play again (R)', 640, 485, 21, '#fff6da', 'center', 'Georgia, serif', 'bold');
}
function frame(now) {
  state.t = now / 1000;
  if (state.screen === 'play' && !params.get('shot')) state.elapsed = now - state.startedAt;
  if (params.get('shot')) state.elapsed = 75400;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - 0.04);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, innerWidth, innerHeight);
  ctx.translate(ox, oy); ctx.scale(scale, scale);
  if (state.screen === 'title') drawTitle();
  else if (state.screen === 'win') drawWin();
  else {
    drawRoom(); drawHUD();
    if (state.panel === 'keypad') drawKeypad();
    if (state.panel === 'dial') drawDial();
    if (state.panel === 'note') drawNote();
    if (state.panel === 'shelf') drawShelfZoom();
    if (state.panel === 'painting') drawPaintingZoom();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- interaction ----------
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
}
const inBox = (p, x, y, w, h) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
function reset() {
  Object.assign(state, {
    screen: 'play', panel: null, clicks: 0, hints: 0, rugSearched: false, hasKey: false,
    drawerOpen: false, hasPage: false, safeOpen: false, hasCrank: false, crankIn: false,
    dial: [0, 0, 0], chainOff: false, keypad: '', selected: null, wonAt: 0,
    startedAt: performance.now(), elapsed: 0,
  });
  say('Dawn is coming. The door chain will not wait.');
}
function win() {
  state.chainOff = true; state.panel = null; state.screen = 'win';
  state.wonAt = state.elapsed || (performance.now() - state.startedAt);
  sWin(); say('Moon, wave, star — the chain drops. Dawn!');
}
function pressKey(k) {
  if (k === 'C') { state.keypad = ''; sClick(); return; }
  if (k === '⌫') { state.keypad = state.keypad.slice(0, -1); sClick(); return; }
  if (state.keypad.length >= 3) return;
  state.keypad += k; tone(520 + Number(k) * 40, 0.07, 'triangle', 0.06);
  if (state.keypad.length === 3) {
    if (state.keypad === SOLUTION.code) {
      state.safeOpen = true; state.hasCrank = true; state.panel = null; sUnlock();
      say('Click — the safe opens. A crank handle inside! Taken.');
    } else {
      state.shake = 1; sBad(); say('The safe buzzes. Count the shelf again: sea-glass, ember, brass.');
      setTimeout(() => { state.keypad = ''; }, 450);
    }
  }
}
function turnDial(i) {
  if (!state.crankIn) { sBad(); state.shake = 0.7; say('The rings will not turn. Something must crank them.'); return; }
  state.dial[i] = (state.dial[i] + 1) % SYMBOLS.length;
  tone(340 + i * 90, 0.09, 'square', 0.035); sClick();
  if (state.dial.every((v, j) => v === SOLUTION.dial[j])) setTimeout(win, 350);
  else say(`Ring ${i + 1}: ${SYMBOLS[state.dial[i]]}. The rug reads left to right…`);
}
canvas.addEventListener('pointerdown', (e) => {
  audio();
  const p = toGame(e);
  if (state.screen === 'title') {
    if (inBox(p, 510, 506, 260, 56)) { reset(); sPick(); }
    return;
  }
  if (state.screen === 'win') {
    if (inBox(p, 510, 456, 260, 56)) { reset(); sClick(); }
    return;
  }
  state.clicks++;
  // HUD buttons first
  if (inBox(p, 1120, 600, 142, 46)) { state.hints++; say('💡 ' + HINTS[stage()]); sClick(); return; }
  if (inBox(p, 1180, 16, 82, 44)) { state.muted = !state.muted; say(state.muted ? 'Sound off.' : 'Sound on.'); return; }
  const items = inventory();
  for (let i = 0; i < items.length; i++) {
    if (inBox(p, 34 + i * 62, 636, 54, 54)) {
      const it = items[i]; state.selected = it.id; sClick();
      if (it.id === 'page') state.panel = 'note';
      else say(it.id === 'key' ? 'A small brass key, warm from the rug.' : 'A heavy crank handle. It fits something by the door.');
      return;
    }
  }
  if (state.panel) {
    const dims = { keypad: [380, 520], dial: [560, 430], note: [520, 400], shelf: [640, 380], painting: [600, 430] }[state.panel];
    const px = (W - dims[0]) / 2, py = (H - dims[1]) / 2;
    if (!inBox(p, px, py, dims[0], dims[1]) || inBox(p, px + dims[0] - 52, py + 12, 44, 44)) { state.panel = null; sClick(); return; }
    if (state.panel === 'keypad') {
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];
      keys.forEach((k, i) => {
        if (inBox(p, px + 62 + (i % 3) * 92, py + 172 + Math.floor(i / 3) * 72, 76, 58)) pressKey(k);
      });
    }
    if (state.panel === 'dial') {
      for (let i = 0; i < 3; i++) {
        const cx = W / 2 - 150 + i * 150, cy = py + 196;
        if (Math.hypot(p.x - cx, p.y - cy) < 70) turnDial(i);
      }
    }
    return;
  }
  // room hotspots, front to back
  if (inBox(p, 270, 606, 740, 100)) { // rug
    if (!state.rugSearched) {
      state.rugSearched = true; state.hasKey = true; sPick();
      say('Under the rug corner: a brass key! And look — moon, wave, star woven in the border.');
    } else say('Moon, wave, star — woven left to right. In plain sight all along.');
    return;
  }
  if (inBox(p, 196, 468, 150, 74)) { // drawer
    if (state.drawerOpen) { state.panel = 'note'; sClick(); }
    else if (state.hasKey) {
      state.drawerOpen = true; state.hasPage = true; sUnlock();
      say('The brass key turns. Inside: a torn log page. (Click it in your inventory.)');
    } else { sBad(); state.shake = 0.6; say('Locked. A small brass key would fit. Search low, search soft.'); }
    return;
  }
  if (inBox(p, 806, 300, 150, 150)) { // safe
    if (state.safeOpen) say('The safe is empty. The crank was the treasure.');
    else { state.panel = 'keypad'; sClick(); say(state.hasPage ? 'Three digits. Sea-glass, ember, brass — count the shelf.' : 'A keypad safe. Three digits. The room must know them.'); }
    return;
  }
  if (inBox(p, 1000, 110, 230, 450)) { // door + dial
    if (state.hasCrank && !state.crankIn) {
      state.crankIn = true; sUnlock();
      say('The crank slots into the dial housing with a satisfying clunk.');
      state.panel = 'dial';
    } else { state.panel = 'dial'; sClick(); }
    return;
  }
  if (inBox(p, 372, 286, 252, 258)) { state.panel = 'shelf'; sClick(); return; }
  if (inBox(p, 392, 84, 196, 152)) { state.panel = 'painting'; sClick(); return; }
  if (inBox(p, 678, 80, 100, 220)) { sClick(); say('Five fifty-five. The pendulum keeps the last of the night.'); return; }
  if (inBox(p, 60, 60, 270, 390)) { sClick(); say('Dawn over the harbour. The lamp out there answers yours.'); return; }
  if (inBox(p, 690, 490, 170, 80)) { state.catAwake = state.t; tone(720, 0.16, 'sine', 0.06, 0, 260); say('The keeper’s cat opens one eye. It knows every secret here.'); return; }
  if (inBox(p, 96, 420, 300, 50)) { sClick(); say('Log entries, cold tea, a candle burning low.'); return; }
  sClick();
});
addEventListener('keydown', (e) => {
  audio();
  if (e.key === 'Escape') state.panel = null;
  if (e.key === 'h' || e.key === 'H') { if (state.screen === 'play') { state.hints++; say('💡 ' + HINTS[stage()]); } }
  if (e.key === 'm' || e.key === 'M') state.muted = !state.muted;
  if ((e.key === 'r' || e.key === 'R') && state.screen === 'win') reset();
  if (e.key === 'Enter' && state.screen === 'title') reset();
  if (state.panel === 'keypad') {
    if (/^[0-9]$/.test(e.key)) pressKey(e.key);
    if (e.key === 'Backspace') pressKey('⌫');
  }
  if (state.panel === 'dial' && ['1', '2', '3'].includes(e.key)) turnDial(Number(e.key) - 1);
});
