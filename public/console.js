import { analyse, badges, bronze, challenge, missions, normalize, shelf, strength, total, trend, RANKS, RULES, SEVERITIES, TRADE, verified, weekStart, wins } from './engine.js';
import { auditCard, auditText, drawAudits, title } from './audit.js';
import { demo, demoHistory } from './demo.js';
import { oldLink, scoreLink, yearLink } from './friend.js';
import { reviews } from './review.js';
import { drawBody, partsOf, sides } from './body.js';

const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: nothing is remembered */ } },
  drop(k) { try { localStorage.removeItem(k); } catch { /* same */ } },
};
const CACHE = 'soc-logs-3', DESK = 'soc-desk', ME = 'soc-me', EARNED = 'soc-earned', YEARS = 'soc-years-3';
let raw = null, live = false, result = null, desk = { excuses: {}, open: [] }, closedNow = [], pending = null;

let unit = store.get('soc-units', /^en-(US|LR)|^my/.test(navigator.language) ? 'lb' : 'kg');
const fmt = (kg) => (unit === 'lb' ? `${Math.round(kg * 2.20462 * 2) / 2} lb` : `${Math.round(kg * 10) / 10} kg`);

const NAMES = { traps: 'Traps', shoulders: 'Shoulders', 'rear delts': 'Rear delts', chest: 'Chest', back: 'Back', arms: 'Arms', forearms: 'Forearms', core: 'Core', glutes: 'Glutes', quads: 'Quads', hams: 'Hamstrings', calves: 'Calves' };
const ago = (a) => (a.days === null ? 'nothing logged' : a.days === 0 ? 'worked today' : a.days === 1 ? 'worked yesterday' : `${a.days} days ago`);
const how = (a) => (a.level > 1 ? `, helping in ${a.via}` : '');

let picked = null, side = 'Front';
function pick(id, from) {
  picked = id; const has = id ? sides(id) : [];
  side = has.includes(from) ? from : has[0] ?? 'Front';
  drawMap(result.assets);
}
const button = (text, run, props = {}) => { const b = h('button', { textContent: text, ...props }); b.addEventListener('click', run); return b; };

function drawMap(assets) {
  const list = (st) => assets.filter((a) => st.includes(a.status)).sort((a, b) => (b.days ?? 1e9) - (a.days ?? 1e9));
  const missed = list(['offline', 'degraded']), days = (a) => (a.days === null ? 'never logged' : `${a.days} days`);
  drawBody($('map'), Object.fromEntries(assets.map((a) => [a.id, { status: a.status, text: `${NAMES[a.id]}: ${ago(a)}${how(a)}` }])),
    picked ? `${NAMES[picked]}, ${side.toLowerCase()} view, with its parts named.`
      : missed.length ? `Body map, front and back. In red: ${missed.map((a) => `${NAMES[a.id]}, ${days(a)}`).join('; ')}.` : 'Body map, front and back. Nothing is in red.',
    { picked, side, pick });
  if (picked) {
    const a = assets.find((x) => x.id === picked), other = sides(picked).find((x) => x !== side);
    const twin = { shoulders: ['rear delts', 'Back'], 'rear delts': ['shoulders', 'Front'] }[picked];
    const state = a.status === 'unknown' ? 'Nothing in your log works this yet.' : a.days === null ? 'Never logged.'
      : `${a.days === 0 ? 'Worked today' : a.days === 1 ? 'Worked yesterday' : `Last worked ${a.days} days ago`}${a.level > 1 ? ', as a helper,' : ''} by ${a.via}.`;
    return $('watch').replaceChildren(h('h3', { textContent: NAMES[picked] }), h('p', { className: ['offline', 'degraded'].includes(a.status) ? 'off' : 'on', textContent: state }),
      h('ul', {}, ...partsOf(picked, side).map(([name, proper]) => h('li', {}, h('strong', { textContent: name }), `: ${proper}`))),
      h('div', { className: 'row' }, other ? button(`See the ${other.toLowerCase()}`, () => pick(picked, other), { className: 'ghost' }) : null, twin ? button(`See ${twin[0] === 'shoulders' ? 'front and side' : 'rear'} delts`, () => pick(...twin), { className: 'ghost' }) : null, button('Whole body', () => pick(null), { className: 'ghost' })));
  }
  const row = (cls, title, items, withDays) => items.length ? h('p', { className: cls }, h('strong', { textContent: title }),
    ...items.flatMap((a, i) => [i ? ', ' : '', button(NAMES[a.id], () => pick(a.id), { className: 'link' }), withDays ? ` (${days(a)})` : ''])) : null;
  $('watch').replaceChildren(...[
    row('off', 'Missed, 8 days or more: ', missed, true), row('on', 'On track: ', list(['online'])),
    result.empty ? null : row('none', 'Not in your log: ', list(['unknown'])),
    h('p', { className: 'hint', textContent: 'Tap a muscle to see what’s in it.' }),
  ].filter(Boolean));
}

const tickets = () => result.alerts.filter((a) => a.severity !== 'info');
const verdict = () => {
  if (result.empty) return ['No logs received.', 'Hevy sent us no workouts from the last 180 days. Finish one and come back.'];
  const top = tickets()[0];
  return top ? [top.headline, top.plain] : ['All systems swole.', 'Nothing in your training needs attention. The analyst is suspicious, but has nothing to show for it.'];
};

function drawStatus() {
  const [head, plain] = verdict(), st = result.stats, n = tickets().length;
  $('status').dataset.level = result.empty ? 'none' : result.score.level;
  $('headline').textContent = head;
  $('plain').textContent = plain; $('sample').hidden = live;
  $('who').textContent = live ? `Monitoring ${raw.username}${raw.truncated ? ', most recent 300 workouts' : ''}` : 'Example: Chad Sample, a lifter we made up';
  if (result.empty) $('level').replaceChildren();
  else {
    const { value, word } = result.score, bar = h('div', { className: 'bar' }, ...Array.from({ length: 10 }, (_, k) => { const x = h('i'); x.append(h('b')); x.firstChild.style.width = `${Math.min(1, Math.max(0, value - k)) * 100}%`; return x; }));
    bar.setAttribute('aria-hidden', 'true');
    $('level').replaceChildren(h('p', { className: 'score' }, h('b', { textContent: value }), '/10 ', h('strong', { textContent: word })), bar,
      h('p', { className: 'small', textContent: value === 10 ? 'Security score. A perfect 10: no open tickets.' : 'Security score. You start at 10 and each open ticket takes points off.' }));
  }
  const stat = (v, k) => h('div', {}, h('dt', { textContent: k }), h('dd', {}, v));
  $('stats').replaceChildren(...(st ? [
    stat(h('a', { href: '#queue-h', textContent: n }), ''),
    stat(`${Math.round(st.uptime * 100)}%`, st.knownWeeks === 1 ? 'of this week trained' : `of the last ${st.knownWeeks} weeks trained`),
    stat(st.sets28.toLocaleString(), 'sets in 28 days'),
  ] : []));
  if (st) {
    const link = $('stats').querySelector('a'); link.setAttribute('aria-label', `${n} open ${n === 1 ? 'ticket' : 'tickets'}, go to the list`);
    $('stats').querySelector('dt').append(h('a', { href: '#queue-h', textContent: n === 1 ? 'open ticket' : 'open tickets', tabIndex: -1 }));
  }
  $('share').hidden = $('challenge').hidden = result.empty;
  addressForSharing();
  drawMap(result.assets);
}

// The badge on a ticket: how many points it takes off the score.
const plate = (sev) => { const { cost, label } = SEVERITIES[sev], p = h('div', { className: 'plate' }, h('b', { textContent: `−${cost}` }), h('small', { textContent: label })); p.dataset.level = sev; p.setAttribute('role', 'img'); p.setAttribute('aria-label', `${label}: takes ${cost} ${cost === 1 ? 'point' : 'points'} off your score`); return p; };

function ticket(a) {
  const ex = desk.excuses[a.key];
  const file = h('button', { className: 'ghost', textContent: ex ? 'File another excuse' : 'File an excuse' });
  file.addEventListener('click', () => openExcuse(a));
  return h('article', { className: 'ticket' }, plate(a.severity),
    h('div', {},
      h('p', { className: 'meta', textContent: `Security alert: ${a.name.toLowerCase()}` }),
      h('h3', { textContent: a.headline }),
      h('p', { className: 'says', textContent: a.fix }),
    ex && h('p', { className: 'excused' }, h('strong', { textContent: `Excuse on file${ex.count > 1 ? ` (number ${ex.count})` : ''}: ` }), `“${ex.text}” Noted. The ticket stays open.`),
      h('div', { className: 'acts' }, why(a), file)));
}
const why = (a) => h('details', {}, h('summary', { textContent: 'Why?' }),
  h('p', { textContent: a.plain }), h('p', {}, h('strong', { textContent: 'In IT terms: ' }), a.term),
  h('p', {}, h('strong', { textContent: 'What we saw: ' })), h('ul', {}, ...a.evidence.map((e) => h('li', { textContent: e }))),
  h('p', {}, h('strong', { textContent: 'The rule: ' }), a.logic),
  h('p', {}, h('strong', { textContent: 'When it’s wrong: ' }), a.wrong));

let showAll = false; // the first three tickets are enough to start with
function drawQueue() {
  const open = tickets(), good = result.alerts.filter((a) => a.severity === 'info');
  $('closed').replaceChildren(...(closedNow.length ? [h('p', { className: 'closed', textContent: `Closed by training since your last visit: ${closedNow.join(', ')}.` })] : []));
  $('alerts').replaceChildren(...(open.length ? [...open.slice(0, showAll ? 99 : 3).map(ticket),
    ...(open.length > 3 && !showAll ? [button(`Show ${open.length - 3} more`, () => { showAll = true; drawQueue(); $('alerts').children[3].querySelector('summary').focus(); }, { className: 'ghost' })] : [])] : [h('p', { className: 'empty', textContent: result.empty ? 'The queue is empty because the gym is.' : 'Nothing to fix. Go home.' })]));
  $('good').replaceChildren(...good.map((a) => h('article', {}, h('p', { className: 'meta', textContent: a.topic }), h('h3', { textContent: a.headline }), why(a))));
  $('good-section').hidden = !good.length;
}

// --- Strength clearance. Bodyweight, sex and age live in this browser only.
let me = { kg: 82, sex: 'm', age: 31 }; // the invented lifter, until someone signs in
const LB = 2.20462;
function showMe() {
  $('weight-unit').textContent = unit;
  $('weight').value = me.kg ? Math.round(me.kg * (unit === 'lb' ? LB : 1) * 10) / 10 : '';
  $('sex').value = me.sex ?? ''; $('age').value = me.age ?? '';
}
$('me').addEventListener('submit', (e) => e.preventDefault());
$('me').addEventListener('change', () => {
  const w = parseFloat($('weight').value), age = parseInt($('age').value, 10);
  const kg = w > 0 ? w / (unit === 'lb' ? LB : 1) : 0;
  me = { kg: kg >= 25 && kg <= 350 ? kg : undefined, sex: $('sex').value || undefined, age: age >= 16 && age <= 110 ? age : undefined };
  if (live) store.set(ME, me);
  drawStrength();
});
// Rounded down to a weight you can load.
const load5 = (kg, round = Math.floor) => { const e = round === Math.ceil ? -0.01 : 0.01; return unit === 'lb' ? `${round((kg * LB + e) / 5) * 5} lb` : `${round((kg + e) / 2.5) * 2.5} kg`; };
const short = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
const stats = (...pairs) => h('dl', { className: 'pair' }, ...pairs.map(([k, v]) => h('div', {}, h('dt', { textContent: k }), h('dd', { textContent: v }))));
const more = (...kids) => h('details', {}, h('summary', { textContent: 'More' }), ...kids);
function drawStrength() {
  $('strength-section').hidden = $('badges-section').hidden = result.empty;
  if (result.empty) return;
  const lifts = strength(result.log, Date.now(), me, raw.records), none = lifts.filter((l) => !l.heaviest);
  $('me-sum').hidden = Boolean(me.kg && me.sex);
  drawMilestones(lifts); drawBadges();
  $('lifts').replaceChildren(...lifts.filter((l) => l.heaviest).map((l) => {
    const ladder = l.rank && h('div', { className: 'bar ladder' }, ...RANKS.slice(1).map((_, k) => { const x = h('i'); x.append(h('b')); x.firstChild.style.width = `${(k < l.step ? 1 : k === l.step ? l.progress : 0) * 100}%`; return x; }));
    ladder?.setAttribute('aria-hidden', 'true');
    return h('article', {},
      h('div', { className: 'lift' }, l.rank ? h('span', { className: `tier${l.step}` }, shield('rank', l.step)) : null,
        h('div', {}, h('p', { className: 'meta', textContent: l.name }), h('h3', { textContent: l.rank ? l.rank.name : fmt(l.heaviest.kg) }))),
      stats(['Best ever', fmt(l.heaviest.kg)], ['Max today', l.best ? `~${fmt(l.best.max)}` : 'Not lately'], ...(l.next ? [['Next level', load5(l.next.kg, Math.ceil)]] : [])),
      ladder,
      more(l.rank ? h('p', { textContent: `Level ${l.step + 1} of 5. ${l.rank.poke}${l.next ? ` Next up: ${l.next.name}.` : ''}` }) : null,
        h('p', {}, h('strong', { textContent: 'Best ever: ' }), `${fmt(l.heaviest.kg)} × ${l.heaviest.reps} on ${short(l.heaviest.at)}`),
        Object.keys(l.plates[unit]).length ? h('p', {}, h('strong', { textContent: 'Most reps: ' }), Object.entries(l.plates[unit]).map(([w, n]) => `${w} × ${n}`).join(', ')) : null,
        l.best ? h('p', {}, h('strong', { textContent: 'Max today: ' }), `an estimate from ${fmt(l.best.kg)} × ${l.best.reps} on ${short(l.best.at)}`) : null,
        l.best ? h('p', {}, h('strong', { textContent: 'Ready for about: ' }), ...l.ready.flatMap((r, i) => [i ? ', ' : '', h('span', { className: 'nb', textContent: `${load5(r.kg)} × ${r.reps}` })])) : null,
        l.rank ? h('p', {}, h('strong', { textContent: 'Level from: ' }), `${fmt(l.peak.kg)} × ${l.peak.reps} on ${short(l.peak.at)}, about ${l.ratio.toFixed(2)} × your bodyweight`) : null));
  }));
  $('lifts').classList.toggle('four', !none.length);
  $('unlogged').hidden = !none.length;
  $('unlogged').textContent = `Never logged: ${none.map((l) => l.name.toLowerCase()).join(', ')}. No points lost.`;
}

// --- Badges. The picture says what it's for, the color says how far: bronze, silver, gold, black.
const el = (tag, at = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
const ICONS = {
  // A loaded bar, with as many plates on each side as the badge is for.
  plates: (n) => { const w = Math.min(4.5, 13 / n - 1), at = Array.from({ length: n }, (_, i) => 5 + i * (w + 1)); return [el('rect', { x: 15.5, y: 31, width: 33, height: 3 }), ...at.flatMap((d) => [32 + d, 32 - d - w].map((x) => el('rect', { x, y: 20, width: w, height: 25, rx: 1 })))]; },
  trophy: () => [el('path', { d: 'M23 18H41V27C41 33 37 37 32 37S23 33 23 27Z M29.500 36H34.500V42H29.500Z M25 42H39V46H25Z' }), el('path', { class: 'stroke', d: 'M23 21H18.500C18.500 27 20 30 24.500 31 M41 21H45.500C45.500 27 44 30 39.500 31' })],
  flame: () => [el('path', { d: 'M33 15C35 22 43 25 43 35C43 42 38 47 32 47S21 42 21 35C21 30 24 27 25 23C27 25 28 27 28 29C31 26 33 21 33 15Z' })],
  calendar: () => [el('path', { d: 'M20 21H25V18H28V21H36V18H39V21H44V27H20Z' }), el('path', { class: 'stroke thin', d: 'M21 27V45H43V27 M27 35.500L31 39.500L38 31.500' })],
  repeat: () => [el('path', { class: 'stroke', d: 'M21 30C22 23 28 20 33 20.500C37 21 40 23 41.500 26M43 35C42 42 36 45 31 44.500C27 44 24 42 22.500 39' }), el('path', { d: 'M44.500 19V29H34.500Z M19.500 46V36H29.500Z' })],
  dumbbell: () => [el('path', { d: 'M26 30.500H38V35.500H26Z M21.500 22H26.500V44H21.500Z M37.500 22H42.500V44H37.500Z M17 26H20.500V40H17Z M43.500 26H47V40H43.500Z' })],
  check: () => [el('path', { class: 'stroke thick', d: 'M22 32L29 40L43 23' })],
  // Stripes, like a rank on a sleeve.
  rank: (n) => Array.from({ length: n }, (_, i) => el('path', { class: 'stroke', d: `M21 ${31 + n * 3.5 - i * 7}L32 ${24 + n * 3.5 - i * 7}L43 ${31 + n * 3.5 - i * 7}` })),
};
function shield(icon, n) {
  const s = el('svg', { viewBox: '6 0 52 65', class: 'shield', 'aria-hidden': 'true' });
  s.append(el('path', { class: 'edge', d: 'M32 3 C38 8 46 10 55 10 V31 C55 47 45 56 32 62 C19 56 9 47 9 31 V10 C18 10 26 8 32 3 Z' }),
    el('path', { class: 'face', d: 'M32 9 C38 13 44 15 50 15 V31 C50 43 42 51 32 56 C22 51 14 43 14 31 V15 C20 15 26 13 32 9 Z' }), ...ICONS[icon](n));
  return s;
}
const earned = () => { const e = live ? store.get(EARNED, null) : null; return e?.user === raw.username ? e : { user: raw.username }; };
const saveEarned = (part) => { if (live) store.set(EARNED, { ...earned(), ...part }); };
function drawBadges() {
  const mine = earned().tiers, tiers = { ...mine };
  const list = badges(result.log, Date.now(), unit, raw.records).map((b) => {
    const old = mine?.[b.id];
    if (old?.tier > b.tier) return { ...b, ...old }; // earned before, now older than the 180 days we can see
    if (b.tier) tiers[b.id] = { tier: b.tier, n: b.n, name: b.name, next: b.next };
    return { ...b, fresh: Boolean(mine && b.tier > (old?.tier ?? 0)) };
  }).sort((a, b) => b.tier - a.tier);
  saveEarned({ tiers });
  $('badges').replaceChildren(...list.map((b) => h('li', { className: `tier${b.tier}` }, shield(b.icon, b.n), h('strong', { textContent: b.name }),
    b.id === 'total' ? h('small', { textContent: 'Squat + bench + deadlift' }) : null,
    b.fresh ? h('span', { className: 'fired', textContent: 'New' }) : null, h('small', { textContent: b.tier ? b.next ? `Next: ${b.next}` : 'Top badge' : `Unlock: ${b.next}` }))));
}

// --- Weekly missions, the monthly challenge, and the badges for finishing them. Never part of the score.
const TOPS = [['check'], ['check'], ['check'], ['plates', 2], ['dumbbell'], ['flame'], ['plates', 4], ['trophy']];
const goalCard = (m) => {
  const ok = m.done >= m.goal, pips = h('div', { className: 'pips' }, ...Array.from({ length: m.goal }, (_, i) => h('i', { className: i < m.done ? 'on' : '' })));
  pips.setAttribute('aria-hidden', 'true');
  return h('article', { className: ok ? 'done' : '' }, h('h3', { textContent: m.title }), pips, h('p', { className: 'meta', textContent: ok ? 'Done' : m.goal > 1 ? `${m.done} of ${m.goal}` : 'To do' }));
};
function drawMissions() {
  $('missions-section').hidden = result.empty;
  if (result.empty) return;
  $('missions').replaceChildren(...missions(raw).map(goalCard));
  $('month-h').textContent = `${new Date().toLocaleDateString(undefined, { month: 'long' })} challenge`;
  $('challenge-list').replaceChildren(...challenge(raw).map(goalCard));
  const missed = normalize(raw).filter((w) => w.start >= weekStart(Date.now()) && !verified(w));
  $('uncounted').hidden = !missed.length;
  $('uncounted').textContent = `Not counted this week: ${missed.map((w) => `${w.title} (${w.late ? 'logged more than a day late' : w.minutes < 10 ? 'under 10 minutes' : 'too many sets for the time'})`).join(', ')}.`;

  // Weeks already won are remembered here, because this page only reads the last 180 days.
  const before = earned().won, now = wins(raw), join = (k) => [...new Set([...(before?.[k] ?? []), ...now[k]])];
  const won = { weeks: join('weeks'), months: join('months') }, n = bronze(won), was = bronze(before);
  saveEarned({ won });
  drawShelf(n);
  if (!live || counted()) $('count-all').hidden = true;
  if (before && n > was) {
    const old = shelf(was), top = shelf(n).findLastIndex((t, i) => t.have > old[i].have);
    $('earned').textContent = top > 0 ? `Trade-in: ${TRADE[top - 1].set} ${TRADE[top - 1].name} became 1 ${TRADE[top].name}.` : `Challenge complete. You earned ${n - was} Bronze.`;
    $('earned').hidden = false;
  }
}
function drawShelf(n) {
  $('shelf').replaceChildren(...shelf(n).map((t, i) => h('li', { className: t.have ? `rung${i + 1}` : 'tier0' }, shield(...TOPS[i]), h('strong', { textContent: t.name }),
    h('small', { textContent: t.set === Infinity ? t.have || 'The top' : `${t.have} of ${t.set}` }))));
}
// Badges cover the whole log. It is read once per device, in the background, and again every 90 days
// so nothing slips past the 180 days this page normally sees.
const counted = () => Date.now() - Number(earned().full ?? 0) < 90 * 864e5;
async function countAll() {
  if (!live || result.empty || counted()) return;
  const b = $('count-all');
  b.hidden = false; b.disabled = true; b.textContent = 'Counting your whole history…';
  await openYears(true);
  b.disabled = false; b.hidden = counted(); b.textContent = 'Couldn’t count your older workouts. Try again';
}
$('count-all').addEventListener('click', countAll);

// Scroll without changing the address, so a copied link always opens at the top.
$('stats').addEventListener('click', (e) => { if (e.target.closest('a')) { e.preventDefault(); $('queue-h').scrollIntoView(); } });
if (location.hash === '#queue-h') { history.replaceState(null, '', location.pathname); scrollTo(0, 0); }

const LEVEL = { info: 'good', medium: 'middling', critical: 'bad' };
function drawMilestones(lifts) {
  const weeks = trend(raw), seen = weeks.filter((w) => w.value !== null), first = seen[0], last = seen.at(-1);
  const chart = h('div', { className: 'trend' }, ...weeks.map((w) => {
    const b = h('b'), x = h('div', {}, h('span', { textContent: w.value ?? '' }), b, h('small', { textContent: new Date(w.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) }));
    b.style.height = `${(w.value ?? 0) * 9}px`; if (w.level) b.dataset.level = w.level; return x;
  }));
  chart.setAttribute('role', 'img'); chart.setAttribute('aria-label', `Score by week: ${seen.map((w) => `${short(w.at)} ${w.value}, ${LEVEL[w.level]}`).join('; ')}`);
  const d = seen.length > 1 ? last.value - first.value : 0;
  const t = total(lifts), lb = t.kg * LB, bar = h('div', { className: 'bar one' }, h('i', {}, h('b')));
  bar.querySelector('b').style.width = `${Math.min(100, (lb / t.goal) * 100)}%`; bar.setAttribute('aria-hidden', 'true');
  const goal = unit === 'lb' ? `${t.goal.toLocaleString()} lb` : `${Math.round(t.goal / LB)} kg (${t.goal.toLocaleString()} lb)`;
  $('milestones').replaceChildren(
    h('article', {}, h('p', { className: 'meta', textContent: 'Score, last 8 weeks' }), h('h3', { textContent: seen.length < 2 ? 'Too early to call.' : d > 0 ? `Up ${d}. The patches are working.` : d < 0 ? `Down ${-d}. Somebody left a door open.` : 'Holding steady.' }), chart),
    h('article', {}, h('p', { className: 'meta', textContent: 'Big 3 total: your best squat, bench and deadlift added up' }), h('h3', { textContent: fmt(t.kg) }), bar,
      h('p', { textContent: `${fmt(t.goal / LB - t.kg)} to go to ${goal}` }),
      h('p', { className: 'small', textContent: t.parts.map((l) => `${l.id[0].toUpperCase() + l.id.slice(1)} ${l.heaviest ? fmt(l.heaviest.kg) : 'not logged'}`).join(' + ') })));
}
function drawLog() {
  const line = (w) => {
    const top = w.lifts.filter((l) => l.sets.length).sort((a, b) => b.sets.length - a.sets.length)[0];
    const heavy = top && top.sets.reduce((m, x) => Math.max(m, x.kg ?? 0), 0);
    const what = top ? `mostly ${top.title}, ${top.sets.length} sets${heavy ? ` up to ${fmt(heavy)}` : ''}` : 'no sets logged';
    return h('li', {}, h('time', { textContent: new Date(w.start).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }),
      h('span', {}, h('strong', { textContent: w.title }), `: ${what}${w.minutes ? `. ${Math.round(w.minutes)} minutes` : ''}.`));
  };
  $('log').replaceChildren(...result.log.slice(-8).reverse().map(line));
}

function drawRules() {
  const fired = new Set(result.alerts.map((a) => a.id));
  $('rules').replaceChildren(...RULES.map((r) => h('div', { className: 'rule' },
    h('h3', {}, r.topic, fired.has(r.id) ? h('span', { className: 'fired', textContent: 'Fired' }) : null),
    h('p', { className: 'wrong', textContent: `${r.id}, ${r.name}` }), h('p', { textContent: r.logic }), h('p', { className: 'wrong', textContent: `When it’s wrong: ${r.wrong}` }))));
}

function render() { result = analyse(raw, { fmt }); drawStatus(); drawMissions(); drawQueue(); drawStrength(); drawLog(); drawRules(); }

// Tickets that were open last time and are gone now were closed by training, not by clicking.
function reconcile() {
  if (!live) return;
  desk = { excuses: {}, open: [], ...store.get(DESK, {}) };
  if (desk.user !== raw.username) desk = { user: raw.username, excuses: {}, open: [] };
  const now = new Set(result.alerts.map((a) => a.key));
  closedNow = result.empty ? [] : desk.open.filter((o) => !now.has(o.key)).map((o) => o.name);
  for (const k of Object.keys(desk.excuses)) if (!now.has(k)) delete desk.excuses[k];
  desk.open = result.alerts.filter((a) => a.severity !== 'info').map(({ key, topic }) => ({ key, name: topic }));
  store.set(DESK, desk);
}

const REASONS = ['The squat rack was occupied by curls', 'I walked a lot today', 'It was a deload. Yes, again', 'I forgot to log it', 'Risk accepted by management (me)'];
function openExcuse(a) {
  pending = a; $('excuse-for').textContent = a.headline; $('other').value = '';
  $('reasons').replaceChildren(...REASONS.map((r, i) => h('label', {}, h('input', { type: 'radio', name: 'reason', value: r, checked: i === 0 }), r)));
  $('excuse').returnValue = ''; $('excuse').showModal();
}
$('excuse').addEventListener('close', () => {
  if ($('excuse').returnValue !== 'file' || !pending) return;
  const text = $('other').value.trim() || document.querySelector('[name=reason]:checked').value;
  desk.excuses[pending.key] = { text, count: (desk.excuses[pending.key]?.count ?? 0) + 1 };
  if (live) store.set(DESK, desk);
  drawQueue();
});
// Enter in the text box should file the excuse, not cancel it.
$('other').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('excuse').close('file'); } });

const reportText = () => {
  const open = result.alerts.filter((a) => a.severity !== 'info');
  return [`INCIDENT REPORT, ${new Date().toLocaleDateString(undefined, { dateStyle: 'long' })}`, `Score: ${result.score.value}/10, ${result.score.word.toLowerCase()}`, verdict()[0], '',
    ...open.slice(0, 5).map((a) => `[-${SEVERITIES[a.severity].cost}] ${a.topic}: ${desk.excuses[a.key] ? `“${desk.excuses[a.key].text}”` : a.plain}`),
    '', 'Root cause: the user.', 'Swole Operations Center'].join('\n');
};
function wrapText(c, text, x, y, width, lh, max = 9) {
  let line = '', n = 1;
  for (const word of text.split(' ')) {
    if (line && c.measureText(`${line} ${word}`).width > width) {
      if (n === max) { c.fillText(`${line}…`, x, y); return y; }
      c.fillText(line, x, y); line = word; y += lh; n++;
    } else line = line ? `${line} ${word}` : word;
  }
  c.fillText(line, x, y); return y;
}
const fonts = () => Promise.all(['700 40px "Barlow Condensed"', '400 30px Barlow', '600 30px Barlow'].map((f) => document.fonts.load(f)));
async function drawCard() {
  await fonts();
  const c = $('card').getContext('2d'), css = getComputedStyle($('status'));
  const bg = css.getPropertyValue('--c').trim(), on = css.getPropertyValue('--on').trim();
  c.fillStyle = bg; c.fillRect(0, 0, 1080, 1350); c.fillStyle = on; c.textBaseline = 'alphabetic';
  c.font = '600 34px Barlow';
  c.fillText(`Incident report, ${new Date().toLocaleDateString(undefined, { dateStyle: 'medium' })}`, 70, 104);
  if (!live) { c.textAlign = 'right'; c.fillText('Made-up example', 1010, 104); c.textAlign = 'left'; }
  c.font = '700 210px "Barlow Condensed"'; c.fillText(`${result.score.value}/10`, 64, 292);
  const wide = c.measureText(`${result.score.value}/10`).width;
  c.font = '700 64px "Barlow Condensed"'; c.fillText(result.score.word, 64 + wide + 34, 226);
  c.font = '600 34px Barlow'; c.fillText('Security score', 64 + wide + 34, 278);
  c.font = '700 72px "Barlow Condensed"';
  let y = wrapText(c, verdict()[0], 70, 398, 940, 74, 3) + 40;
  c.fillRect(70, y, 940, 5); y += 66;
  const open = tickets();
  if (!open.length) { c.font = '400 38px Barlow'; wrapText(c, 'No open tickets. The analyst has gone home early.', 70, y + 10, 900, 48); }
  for (const a of open.slice(0, 5)) {
    if (y > 1120) break;
    c.font = '700 50px "Barlow Condensed"'; c.fillText(`−${SEVERITIES[a.severity].cost}`, 70, y); c.fillText(a.topic, 180, y);
    c.font = '400 32px Barlow';
    y = wrapText(c, desk.excuses[a.key] ? `Excuse: “${desk.excuses[a.key].text}”` : a.plain, 180, y + 42, 825, 38, 2) + 62;
  }
  c.fillRect(70, 1216, 940, 5);
  c.font = '600 34px Barlow'; c.fillText(`Excuses filed: ${tickets().filter((a) => desk.excuses[a.key]).length}`, 70, 1280);
  await foot(c);
}
async function foot(c) {
  c.textAlign = 'right'; c.font = '700 40px "Barlow Condensed"'; c.fillText('Swole Operations Center', 895, 1281); c.textAlign = 'left';
  const logo = new Image(); logo.src = 'logo.svg';
  try { await logo.decode(); c.drawImage(logo, 910, 1226, 104, 104); } catch { /* the card works without it */ }
}
const blob = () => new Promise((ok) => $('card').toBlob(ok, 'image/png'));
// The same dialog shows the incident report, or one of the yearly audits.
let audit = null;
const NOTE = 'Nothing is posted unless you send it. The link that goes with it carries your totals.';
async function openReport(r) {
  audit = r;
  $('report-h').textContent = r ? `Security audit, ${title(r)}` : 'Incident report';
  $('card').setAttribute('aria-label', r ? 'Security audit card' : 'Incident report card');
  $('report-msg').textContent = r ? NOTE : `This card shows your score and open tickets. ${NOTE}`;
  $('report').showModal();
  await (r ? drawAudit(r) : drawCard());
}
$('share').addEventListener('click', () => openReport(null));
const fit = (c, text, width) => { let t = text; while (t.length > 1 && c.measureText(t).width > width) t = `${t.slice(0, -2).trimEnd()}…`; return t; };
async function drawAudit(r) {
  await fonts();
  const css = getComputedStyle(document.querySelector('.stamp.big'));
  await auditCard($('card').getContext('2d'), r, { fmt, unit, live, color: css.getPropertyValue('--c').trim(), on: css.getPropertyValue('--on').trim(), fit, foot });
}
// A link that opens on the sender's results, never on the visitor's own page. Sample data gets the plain address.
const link = (r) => location.origin + (!live ? '' : r ? yearLink(r) : scoreLink(result, tickets()));
// Phones share a page by its canonical address, not by what the address bar says. For a signed-in lifter that is their
// friend link, so the browser's own Share button works like ours. The page says so, next to the buttons.
function addressForSharing() {
  const mine = live && !result.empty, to = mine ? link() : `${location.origin}/`;
  document.querySelector('link[rel=canonical]').href = to;
  document.querySelector('meta[property="og:url"]').content = to;
  $('share-note').hidden = !mine;
}
// The lifter sends this themselves. It holds only the score and the top ticket.
$('challenge').addEventListener('click', async () => {
  const top = tickets()[0], text = live ? `My gym security score is ${result.score.value}/10. ${top ? `Top problem: ${top.headline}` : 'Zero open tickets.'} Think you can beat it? ${link()}` : `Get your gym security score out of 10: ${location.origin}`;
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); say('Challenge copied. Paste it to someone who skips leg day.'); } catch { say(text); }
  scrollTo({ top: 0 });
});
$('close-report').addEventListener('click', () => $('report').close());
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(`${audit ? auditText(audit, fmt, unit) : reportText()}\n${link(audit)}`); $('report-msg').textContent = 'Copied. Send it to someone who will judge you.'; } catch { $('report-msg').textContent = 'This browser blocked the copy.'; }
});
$('save').addEventListener('click', async () => {
  const file = new File([await blob()], audit ? `security-audit-${audit.id}.png` : 'incident-report.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: `${audit ? 'My gym security audit' : 'My gym incident report'}: ${link(audit)}` }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $('report-msg').textContent = 'Saved to your downloads. If nothing arrived, this browser blocks downloads here: use Copy text.';
});

const say = (t) => { $('notice').textContent = t; $('notice').hidden = !t; };
const NOTICES = {
  setup: 'Hevy sign-in is not configured on this server yet.', declined: 'Access declined. Good instinct. The sample data is still here.',
  state: 'That sign-in link had expired. Please try again.', failed: 'Hevy did not complete the sign-in. Please try again.',
};
const signedOut = () => { try { sessionStorage.removeItem(CACHE); sessionStorage.removeItem(YEARS); } catch { /* nothing cached */ } };

// Asks our server once more if another tab may have just renewed the sign-in.
async function api(path) {
  const ask = async (p) => { const r = await fetch(p, { signal: AbortSignal.timeout?.(90000) }); return [r, await r.json()]; };
  let [res, body] = await ask(path);
  if (body.error === 'try_again') { await new Promise((ok) => setTimeout(ok, 1500)); [res, body] = await ask(`${path}${path.includes('?') ? '&' : '?'}again`); }
  if (!res.ok) throw Object.assign(new Error(body.error), { code: body.error });
  return body;
}

// --- Year in review. The whole log is read when this tab is opened, or once per device to count badges. Only the summaries are kept, until the tab closes.
let years = null, yearPick = null, reading = null;
const drawYears = () => drawAudits($('years'), years, { h, fmt, unit, picked: yearPick, share: openReport,
  pick: (id) => { yearPick = id; drawYears(); $('years').querySelector(`[data-id="${id}"]`).focus({ preventScroll: true }); $('audit').scrollIntoView({ block: 'nearest' }); } });
async function readYears(fresh) {
  if (!live) return reviews(demoHistory());
  if (!fresh) try { const c = JSON.parse(sessionStorage.getItem(YEARS)); if (c?.user === raw.username && Date.now() - c.at < 18e5) return c.data; } catch { /* read it again */ }
  const found = new Map();
  const { templates } = await api('/api/templates');
  for (let page = 1; page;) {
    const part = await api(`/api/history?page=${page}`);
    for (const w of part.workouts) found.set(w.id, w);
    page = part.next;
    $('years-msg').textContent = `Reading your whole log: ${found.size.toLocaleString()} workouts so far…`;
  }
  const whole = { workouts: [...found.values()], templates, full: true }, data = reviews(whole);
  saveEarned({ won: wins(whole), full: Date.now() }); // the whole log settles it, on any device
  try { sessionStorage.setItem(YEARS, JSON.stringify({ at: Date.now(), user: raw.username, data })); } catch { /* fine */ }
  return data;
}
async function openYears(fresh) {
  if (years && !fresh) return drawYears();
  if (reading) return;
  const job = reading = {};
  $('years').replaceChildren(); $('years-msg').textContent = 'Opening the archives…';
  try {
    const data = await readYears(fresh);
    if (reading !== job) return; // signed in meanwhile: that read has its own turn
    years = data; $('years-msg').textContent = 'Pick a year, or your whole history.'; drawYears(); if (live) drawMissions();
  } catch (e) {
    if (reading !== job) return;
    $('years-msg').textContent = e.code === 'signed_out' ? 'Your sign-in ended. Reload the page and connect Hevy again.' : e.code === 'rate_limited' ? 'Hevy is rate limiting us. Try again in about 5 minutes.' : 'Couldn’t read your whole log. Switch tabs to try again.';
  } finally { if (reading === job) reading = null; }
}
function view(name) {
  for (const v of ['now', 'years']) { $(`view-${v}`).hidden = v !== name; $(`tab-${v}`).setAttribute('aria-pressed', v === name); }
  if (name === 'years') openYears();
}
$('tab-now').addEventListener('click', () => view('now'));
$('tab-years').addEventListener('click', () => view('years'));

async function load() {
  try { const c = JSON.parse(sessionStorage.getItem(CACHE)); if (c && Date.now() - c.at < 3e5) return c.data; } catch { /* fetch instead */ }
  const body = await api('/api/logs');
  try { sessionStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), data: body })); } catch { /* too big to cache, fine */ }
  return body;
}
async function boot() {
  const friend = oldLink(location.hash);
  if (friend) return location.replace(friend);
  $('units').value = unit;
  const note = new URLSearchParams(location.search).get('notice');
  if (NOTICES[note]) { say(NOTICES[note]); history.replaceState(null, '', location.pathname); }
  store.drop('soc-skip'); try { sessionStorage.removeItem('soc-logs'); } catch { /* same */ } store.drop('soc-badges'); // from earlier versions
  raw = demo(); showMe(); render(); document.documentElement.dataset.ready = '1'; try { sessionStorage.removeItem('soc-retry'); } catch { /* same */ } // the console is never blank while Hevy answers
  try {
    raw = await load(); live = true; me = store.get(ME, {}); showMe(); years = reading = null; picked = null; showAll = false;
    closedNow = []; render(); reconcile(); drawQueue();
    $('logout').hidden = false;
    if (!$('view-years').hidden) openYears();
    countAll();
    // The before-you-connect notice has done its job. The privacy link stays in the footer.
    document.querySelector('.notice:not(#notice)')?.setAttribute('hidden', '');
  } catch (e) {
    if (e.code === 'rate_limited') say('Hevy is rate limiting us. Your own logs should load again in about 5 minutes. Showing sample data.');
    if (e.code === 'hevy_unavailable') say('Hevy did not answer. Reload to try again. Showing sample data.');
    if (e.code) $(e.code === 'signed_out' ? 'login' : 'logout').hidden = false; // no code: a static preview without a server
    if (e.code === 'signed_out') signedOut();
    if (!e.code) say(e instanceof SyntaxError ? 'Preview with sample data. Connecting Hevy works on the deployed site.'
      : live ? 'Something in your log tripped us up. Reload to try again.' : 'Couldn’t reach the server. Check your connection and reload. Showing sample data.');
  }
}
$('units').addEventListener('change', (e) => { unit = e.target.value; store.set('soc-units', unit); showMe(); render(); if (years) drawYears(); });
$('logout').addEventListener('click', async () => {
  const res = await fetch('/auth/logout', { method: 'POST' }).catch(() => null);
  if (!res?.ok) return say('Sign-out failed. Please try again.');
  signedOut(); store.drop(DESK); store.drop(ME); store.drop(EARNED); location.reload();
});
boot();
