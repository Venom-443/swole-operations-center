// The Year in review tab: one card per year, one for the whole log, and the picture to share.
import { MIN_WORKOUTS } from './review.js';

export const RESULT = {
  honors: { word: 'Passed with honors', level: 'info', year: 'The auditor cried a little.', all: 'The auditor asked for your autograph.' },
  passed: { word: 'Passed', level: 'info', year: 'Solid year. The paperwork checks out.', all: 'You keep coming back. The paperwork checks out.' },
  findings: { word: 'Passed, with findings', level: 'medium', year: 'We have notes.', all: 'On and off, but mostly on. We have notes.' },
  failed: { word: 'Failed', level: 'critical', year: 'Your gym membership had a better year than you did.', all: 'Your gym membership has been to the gym more than you have.' },
};
const joke = (r) => RESULT[r.result][r.id === 'all' ? 'all' : 'year'].replace('Solid year.', r.live ? 'Solid year so far.' : 'Solid year.');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const n = (x) => Math.round(x).toLocaleString();
const date = (t, year) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
const label = (r, b) => (r.id === 'all' ? String(b.label) : new Date(2024, b.label, 1).toLocaleDateString(undefined, { month: 'narrow' }));
export const title = (r) => (r.id === 'all' ? 'All time' : r.live ? `${r.id} so far` : r.id);
const versus = ({ versus: v, id, live }) => (!v ? '' : v > 0 ? `${v} more ${v === 1 ? 'workout' : 'workouts'} than ${id - 1}.` : live ? `${-v} to go to match ${id - 1}.` : `${-v} fewer ${v === -1 ? 'workout' : 'workouts'} than ${id - 1}.`);
const what = (r) => (r.id === 'all' ? 'Lifetime security audit' : 'Annual security audit');

// Everything worth saying about a period, in the order it matters. Shared by the page, the picture and the text copy.
function facts(r, fmt, unit) {
  const all = r.id === 'all', w = r.kg * (unit === 'lb' ? 2.20462 : 1);
  const gap = (g) => `${g.days} days, ${g.open ? 'and counting since' : 'from'} ${date(g.from, all)}`;
  const when = (t) => new Date(t).toLocaleDateString(undefined, all ? { month: 'short', year: 'numeric' } : { month: 'short' });
  // The old best can be from an earlier year, so these dates always carry one.
  const long = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  return {
    stats: [['Workouts', n(r.workouts)], ['Weight lifted', `${n(w)} ${unit}`], [`Weeks trained (${Math.round(r.uptime * 100)}%)`, `${r.weeks.on} of ${r.weeks.of}`], ['Best streak', `${r.streak} ${r.streak === 1 ? 'week' : 'weeks'}`]],
    lifts: r.lifts.map((l) => {
      const up = l.best.kg - l.start.kg, set = (s) => `${fmt(s.kg)} × ${s.reps}`;
      return { name: l.name, from: set(l.start), to: set(l.best), then: when(l.start.at), at: when(l.best.at),
        reps: Object.entries(l.plates[unit]).map(([w, k]) => `${w} × ${k}`).join(', '), record: l.record && !all, moved: l.best.at !== l.start.at,
        gain: up > 0.2 ? `+${fmt(up)}` : l.best.reps > l.start.reps ? `+${l.best.reps - l.start.reps} ${l.best.reps - l.start.reps === 1 ? 'rep' : 'reps'}` : 'Held steady' };
    }),
    findings: [
      ...r.improved.map((x, i) => [i ? 'Runner-up' : 'Most improved', `${x.title}, up ${Math.round(x.gain * 100)}%`]),
      r.records && [all ? 'Lifts improved' : 'New bests', `${n(r.records)} ${r.records === 1 ? 'exercise' : 'exercises'}`,
        r.gains.map((g) => ({ name: g.title, up: `+${Math.round(g.gain * 100) || '<1'}%`, sets: [`${fmt(g.from.kg)} × ${g.from.reps}`, long(g.from.at), `${fmt(g.to.kg)} × ${g.to.reps}`, long(g.to.at)] }))],
      r.favorite && ['Go-to exercise', `${r.favorite.title}, ${n(r.favorite.sets)} sets`],
      r.most && ['Most trained', `${cap(r.most.name)}, ${n(r.most.sets)} sets`],
      r.least.name !== r.most?.name && ['Least trained', `${cap(r.least.name)}, ${r.least.sets ? `${n(r.least.sets)} direct sets` : 'no direct sets'}`],
      r.gap?.days >= 7 && ['Longest outage', gap(r.gap)],
      r.legGap ? r.legGap.days >= 14 && ['Longest leg outage', gap(r.legGap)] : ['Leg days', 'None. The auditor has concerns.'],
    ].filter(Boolean),
    breaks: r.breaks.map((b) => `${b.to ? `Went dark for ${Math.round(b.days / 30.4)} months` : `Dark for ${Math.round(b.days / 30.4)} months and counting`}, ${date(b.from, true)}${b.to ? ` to ${date(b.to, true)}. Then you came back, and that’s the part that counts.` : '. The door is still open.'}`),
    cars: r.kg >= 3000 ? `You lifted about ${n(r.kg / 1500)} cars.` : '',
  };
}

export function drawAudits(box, data, { h, fmt, unit, picked, pick, share }) {
  const list = [...data.years, data.total].filter(Boolean);
  if (!list.length) return box.replaceChildren(h('p', { className: 'empty', textContent: `Nothing to audit yet. Log ${MIN_WORKOUTS} workouts and come back.` }));
  const r = list.find((x) => x.id === picked) ?? list[0];
  const cards = h('div', { className: 'years' }, ...list.map((x) => {
    const b = h('button', { className: x.id === 'all' ? 'year all' : 'year' }, h('b', { textContent: title(x) }), h('span', { className: 'stamp', textContent: RESULT[x.result].word }), h('small', { textContent: `${n(x.workouts)} workouts` }));
    b.dataset.level = RESULT[x.result].level; b.dataset.id = x.id;
    b.setAttribute('aria-pressed', x === r);
    b.addEventListener('click', () => pick(x.id));
    return b;
  }));

  const f = facts(r, fmt, unit), max = Math.max(...r.bars.map((b) => b.n), 1);
  const stamp = h('p', { className: 'stamp big', textContent: RESULT[r.result].word }); stamp.dataset.level = RESULT[r.result].level;
  const chart = h('div', { className: 'trend months' }, ...r.bars.map((b) => { const bar = h('b'); bar.style.height = `${(b.n / max) * 90}px`; return h('div', {}, h('span', { textContent: b.n || '' }), bar, h('small', { textContent: label(r, b) })); }));
  chart.style.gridTemplateColumns = `repeat(${r.bars.length},minmax(0,1fr))`;
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-label', `Workouts: ${r.bars.map((b) => `${r.id === 'all' ? b.label : new Date(2024, b.label, 1).toLocaleDateString(undefined, { month: 'long' })} ${b.n}`).join(', ')}`);
  const send = h('button', { className: 'button', textContent: 'Share with a friend' }); send.addEventListener('click', () => share(r));

  box.replaceChildren(cards, h('article', { className: 'audit', id: 'audit' },
    h('div', { className: 'audit-head' }, h('div', {}, h('p', { className: 'meta', textContent: r.id === 'all' ? `${what(r)}, since ${date(r.first, true)}` : what(r) }), h('h2', { textContent: title(r) })), stamp),
    h('p', { className: 'lede', textContent: [joke(r), versus(r), f.cars].filter(Boolean).join(' ') }),
    ...f.breaks.map((t) => h('p', { className: 'dark', textContent: t })),
    h('dl', { className: 'pair four' }, ...f.stats.map(([k, v]) => h('div', {}, h('dt', { textContent: k }), h('dd', { textContent: v })))),
    f.lifts.length ? h('h3', { textContent: 'Lift upgrades' }) : null,
    f.lifts.length ? h('ul', { className: 'upgrades' }, ...f.lifts.map((l) => h('li', {},
      h('strong', { textContent: l.name }), h('span', {}, ...(l.moved ? [h('span', { className: 'nb' }, l.from, h('small', { textContent: ` ${l.then}` })), ' → '] : []), h('span', { className: 'nb' }, l.to, h('small', { textContent: ` ${l.at}` })), l.reps ? h('small', { className: 'reps', textContent: `Most reps: ${l.reps}` }) : null),
      h('b', { className: l.gain[0] === '+' ? 'up' : '', textContent: l.gain }), l.record ? h('em', { className: 'fired', textContent: 'Best ever' }) : h('em')))) : null,
    h('h3', { textContent: r.id === 'all' ? 'Workouts by year' : 'Workouts by month' }), chart,
    h('h3', { textContent: 'Findings' }), h('dl', { className: 'findings' }, ...f.findings.map(([k, v, list]) => h('div', {}, h('dt', { textContent: k }), !list ? h('dd', { textContent: v }) : h('dd', {}, h('details', {}, h('summary', { textContent: v }),
      h('ul', { className: 'bests' }, ...list.map((g) => h('li', {}, h('strong', { textContent: g.name }), h('b', { textContent: g.up }),
        h('span', {}, h('span', { className: 'nb' }, g.sets[0], h('small', { textContent: ` ${g.sets[1]}` })), ' → ', h('span', { className: 'nb' }, g.sets[2], h('small', { textContent: ` ${g.sets[3]}` }))))))))))),
    h('div', { className: 'row left' }, send)),
  h('p', { className: 'lede small', textContent: `Upgrades compare your best set in the first 4 weeks with your best of the whole ${r.id === 'all' ? 'log' : 'year'}. The result follows how many weeks you trained. A lift can only be most improved after 5 sessions and 6 weeks, so finding your starting weight doesn’t count. Percentages compare estimated maxes, so more reps count too.${data.dropped ? ` We start counting ${date(data.total.first, true)}, when you began training regularly. ${data.dropped === 1 ? 'One older entry is' : `${data.dropped} older entries are`} left out.` : ''}${data.skipped.length ? ` No card for ${data.skipped.join(' or ')}: fewer than ${MIN_WORKOUTS} workouts.` : ''}` }));
}

export function auditText(r, fmt, unit) {
  const f = facts(r, fmt, unit);
  return [`${what(r).toUpperCase()}: ${title(r)}`, `Result: ${RESULT[r.result].word}`, '', ...f.stats.map(([k, v]) => `${k}: ${v}`), '',
    ...f.lifts.map((l) => `${l.name}: ${l.moved ? `${l.from} (${l.then}) to ${l.to} (${l.at})` : `${l.to} (${l.at})`}, ${l.gain}${l.reps ? `. Most reps: ${l.reps}` : ''}`), '', ...f.findings.map(([k, v]) => `${k}: ${v}`), '', 'Swole Operations Center'].join('\n');
}

export function auditCard(c, r, { fmt, unit, live, color, on, fit, foot }) {
  const f = facts(r, fmt, unit), big = (px) => { c.font = `700 ${px}px "Barlow Condensed"`; }, small = (px, w = 400) => { c.font = `${w} ${px}px Barlow`; };
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.fillStyle = '#141414'; c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = color; c.fillRect(0, 0, 1080, 330); c.fillStyle = on;
  small(34, 600); c.fillText(what(r), 70, 84);
  if (!live) { c.textAlign = 'right'; c.fillText('Made-up example', 1010, 84); c.textAlign = 'left'; }
  big(150); c.fillText(title(r), 64, 222); big(58); c.fillText(RESULT[r.result].word, 70, 292);
  f.stats.forEach(([k, v], i) => { const x = 70 + (i % 2) * 480, y = 400 + (i >> 1) * 112; c.fillStyle = '#b4b4b4'; small(28); c.fillText(k, x, y); c.fillStyle = '#f3f3f3'; big(60); c.fillText(fit(c, v, 450), x, y + 58); });
  let y = 654;
  const rule = () => { c.fillStyle = '#3b3b3b'; c.fillRect(70, y, 940, 3); y += 54; };
  rule();
  for (const l of f.lifts) {
    c.fillStyle = '#f3f3f3'; big(42); c.fillText(l.name, 70, y); small(27); c.fillText(fit(c, `${l.moved ? `${l.from} ${l.then} → ` : ''}${l.to} ${l.at}`.replace(/ (lb|kg)/g, ''), 520), 340, y);
    c.textAlign = 'right'; big(42); c.fillStyle = l.gain[0] === '+' ? '#4fc487' : '#b4b4b4'; c.fillText(l.gain, 1010, y); c.textAlign = 'left'; y += 56;
  }
  if (f.lifts.length) { y -= 22; rule(); }
  const plates = f.lifts.find((l) => l.reps); // bench first, then squat and deadlift
  if (plates) f.findings.unshift(['Most reps', `${plates.name}: ${plates.reps}`]);
  const room = Math.floor((1205 - y) / 45) + 1, list = f.findings.length > room ? f.findings.filter(([k]) => !/^(New bests|Lifts improved|Go-to exercise)$/.test(k)) : f.findings;
  for (const [k, v] of list.slice(0, room)) {
    c.fillStyle = '#b4b4b4'; small(30); c.fillText(k, 70, y); c.fillStyle = '#f3f3f3'; small(30, 600); c.fillText(fit(c, v, 660), 340, y); y += 45;
  }
  c.fillStyle = '#f3f3f3';
  return foot(c);
}
