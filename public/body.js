// The body map: one half of a front and a back view, mirrored. Original drawing, one path per muscle group.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e; };

const SHAPE = 'M0 50 L10 51 C10 60 12 66 20 70 C30 75 42 76 52 80 C65 86 71 98 71 112 C76 126 78 146 77 166 C85 182 88 206 80 238 C84 250 85 264 81 276 C78 284 70 285 67 278 C64 268 64 254 66 241 C61 222 57 198 56 176 C52 160 50 142 49 126 C49 146 44 166 40 186 C39 198 42 210 46 222 C54 250 54 290 46 340 C51 362 52 388 43 414 C41 426 40 436 42 446 C44 456 38 459 30 459 C22 459 19 455 21 446 C22 430 20 414 18 398 C15 378 17 360 19 344 C16 312 8 284 2 262 L0 262 Z';
const ARM = { arms: 'M53 117 C59 122 65 122 70 118 C74 134 75 152 73 169 C69 174 62 174 58 170 C54 152 52 134 53 117 Z', forearms: 'M58 177 C63 181 70 181 75 177 C82 193 83 214 77 237 C74 241 70 241 67 238 C65 218 59 198 58 177 Z' };
const FRONT = {
  traps: ['M10 59 C13 68 26 74 42 78 C28 81 14 81 5 83 L7 66 Z'],
  shoulders: ['M44 80 C60 81 69 95 68 113 C62 118 56 117 52 111 C51 99 48 89 39 83 Z'],
  chest: ['M2 87 C14 82 28 82 37 86 C46 94 50 104 49 114 C42 127 18 131 2 123 Z'],
  ...ARM,
  core: ['M2 129 C9 131 15 132 20 131 L20 148 L2 149 Z', 'M2 152 L20 151 L20 169 L2 171 Z', 'M2 174 L20 172 C20 182 19 190 18 196 L2 200 Z', 'M2 203 L17 200 C14 218 8 234 2 242 Z', 'M23 131 C32 130 40 126 46 121 C47 142 42 164 37 185 C36 199 39 210 42 220 C34 217 26 209 21 198 C24 178 24 152 23 131 Z'],
  quads: ['M27 246 C36 236 42 232 45 230 C52 256 51 296 44 334 C40 344 35 344 33 336 C29 304 25 274 27 246 Z', 'M6 262 C14 254 20 250 24 249 C22 278 27 308 30 338 C28 344 23 343 21 336 C18 308 11 284 6 262 Z'],
  calves: ['M34 354 C41 352 46 358 47 372 C48 390 44 404 39 416 C35 398 33 374 34 354 Z', 'M30 356 C24 354 20 360 20 372 C20 390 24 408 28 420 C31 400 31 376 30 356 Z'],
};
const BACK = {
  // Rear delts have their own status, so they sit under their own name.
  traps: ['M2 56 L10 59 C13 69 28 75 46 79 C31 88 15 108 2 142 Z'],
  'rear delts': ['M49 80 C62 83 69 96 68 113 C62 118 56 117 52 111 C50 101 44 93 36 90 Z'],
  back: ['M33 93 C42 96 48 104 49 116 C49 140 43 162 36 180 C26 178 12 164 5 144 C12 122 22 104 33 93 Z', 'M2 152 C8 168 20 181 34 186 C32 194 32 199 33 204 C22 200 10 200 2 204 Z'],
  ...ARM,
  glutes: ['M2 209 C14 204 30 206 41 214 C50 230 51 248 46 260 C32 271 14 270 3 260 Z'],
  hams: ['M27 273 C35 272 42 269 47 265 C51 290 49 318 43 342 C38 340 34 340 31 342 C27 318 26 296 27 273 Z', 'M6 268 C12 272 18 273 23 273 C22 296 24 320 27 343 C24 344 22 345 21 347 C18 318 12 292 6 268 Z'],
  calves: ['M34 352 C41 349 47 356 48 372 C49 388 45 400 39 407 C34 402 32 392 33 376 Z', 'M30 352 C24 350 19 358 19 372 C19 390 23 402 29 408 C32 398 32 380 31 366 Z'],
};

// What is inside each group: [plain name, proper name, x, y]. Negative x points at the left half.
const PARTS = {
  Front: {
    traps: [['Upper traps', 'upper trapezius', 24, 76]],
    shoulders: [['Front delt', 'anterior deltoid', 47, 94], ['Side delt', 'lateral deltoid', -63, 101]],
    chest: [['Upper chest', 'clavicular pectoralis major', 24, 91], ['Lower chest', 'sternal pectoralis major', -24, 118]],
    arms: [['Biceps', 'biceps brachii', 62, 140], ['Brachialis', 'under the biceps', -69, 158]],
    forearms: [['Inner forearm', 'wrist flexors', 65, 205], ['Outer forearm', 'brachioradialis', -76, 196]],
    core: [['Upper abs', 'rectus abdominis', 11, 141], ['Obliques', 'external oblique', -36, 168], ['Lower abs', 'rectus abdominis', 9, 212]],
    quads: [['Outer quad', 'vastus lateralis', 44, 282], ['Front quad', 'rectus femoris', -31, 268], ['Teardrop', 'vastus medialis', -26, 326]],
    calves: [['Shin', 'tibialis anterior', 41, 374], ['Inner calf', 'gastrocnemius', -24, 372]],
  },
  Back: {
    traps: [['Upper traps', 'upper trapezius', 20, 74], ['Middle traps', 'middle trapezius', -17, 97], ['Lower traps', 'lower trapezius', 5, 124]],
    'rear delts': [['Rear delt', 'posterior deltoid', 57, 98]],
    back: [['Upper back', 'teres major and rhomboids', -38, 108], ['Lats', 'latissimus dorsi', 34, 145], ['Lower back', 'erector spinae', -12, 186]],
    arms: [['Long triceps', 'triceps, long head', 58, 136], ['Outer triceps', 'triceps, lateral head', -68, 132]],
    forearms: [['Top forearm', 'wrist extensors', 68, 205]],
    glutes: [['Glute max', 'gluteus maximus', 24, 240], ['Glute med', 'gluteus medius', -36, 219]],
    hams: [['Outer ham', 'biceps femoris', 38, 300], ['Inner ham', 'semitendinosus', -16, 292]],
    calves: [['Outer calf', 'gastrocnemius, lateral head', 41, 372], ['Inner calf', 'gastrocnemius, medial head', -24, 380]],
  },
};
export const sides = (id) => Object.keys(PARTS).filter((k) => PARTS[k][id]);
export const partsOf = (id, side) => PARTS[side][id];

function figure(side, by, x, picked, pick) {
  const parts = side === 'Front' ? FRONT : BACK;
  const half = (flip) => el('g', flip ? { transform: 'scale(-1 1)' } : {}, el('path', { d: SHAPE, class: 'skin' }),
    ...Object.entries(parts).map(([id, d]) => {
      const g = el('g', { class: `m ${by[id].status}${picked ? (picked === id ? ' picked' : ' dim') : ''}` }, ...[d].flat().map((q) => el('path', { d: q })));
      g.append(el('title', {}, by[id].text));
      g.addEventListener('click', () => pick(id, side));
      return g;
    }));
  const out = el('g', { transform: `translate(${x} 0)` },
    el('ellipse', { cx: 0, cy: 30, rx: 17, ry: 22, class: 'skin' }), half(false), half(true),
    el('text', { x: 0, y: 482, 'text-anchor': 'middle' }, side));
  // On shift: a headset, because somebody has to answer the alerts.
  if (side === 'Front') out.append(el('path', { d: 'M-18 30 C-20 0 20 0 18 30', class: 'gear' }), el('rect', { x: -23, y: 24, width: 9, height: 15, rx: 4, class: 'cup' }), el('rect', { x: 14, y: 24, width: 9, height: 15, rx: 4, class: 'cup' }), el('path', { d: 'M-18 38 C-17 46 -11 47 -5 45', class: 'gear' }));
  return out;
}
// Lines from each part of the picked muscle out to its name.
function callouts(id, side) {
  return PARTS[side][id].flatMap(([name, , x, y]) => {
    const s = Math.sign(x), d = `M${x} ${y} L${s * 88} ${y - 14} H${s * 98}`;
    return [el('path', { d, class: 'halo' }), el('path', { d, class: 'lead' }), el('circle', { cx: x, cy: y, r: 4, class: 'dot' }),
      el('text', { x: s * 102, y: y - 8.5, 'text-anchor': s > 0 ? 'start' : 'end', class: 'part' }, name)];
  });
}
// `by` maps each group to { status, text }. With `picked`, one figure fills the frame and its parts are named.
export function drawBody(svg, by, summary, { picked = null, side = 'Front', pick = () => {} } = {}) {
  if (picked) svg.replaceChildren(figure(side, by, 195, picked, pick), el('g', { transform: 'translate(195 0)' }, ...callouts(picked, side)));
  else svg.replaceChildren(figure('Front', by, 98, null, pick), figure('Back', by, 292, null, pick));
  svg.setAttribute('aria-label', summary);
}
