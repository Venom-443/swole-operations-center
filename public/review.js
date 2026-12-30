// Year in review. Pure functions, like engine.js: the whole log in, one summary per year out.
import { context, DAY, daysBetween, hits, isLeg, LIFTS, MAJORS, normalize, plateReps, sum, volume, weekStart } from './engine.js';

export const MIN_WORKOUTS = 5; // a year with fewer gets no card, but still counts in the all-time one
const better = (a, b) => a.kg > b.kg || (a.kg === b.kg && a.reps > b.reps);
const top = (sets) => sets.reduce((m, s) => (!m || better(s, m) ? s : m), null);
const week = (t) => Math.round((weekStart(t) - weekStart(0)) / (7 * DAY));
const GROUPS = { ...MAJORS, shoulders: ['shoulders', 'rear delts'], arms: ['arms', 'forearms'], core: ['core'] };
const groupOf = (id) => Object.keys(GROUPS).find((k) => GROUPS[k].includes(id)) ?? (id === 'calves' ? 'legs' : id === 'traps' ? 'back' : null);

// A lift nobody has settled into yet climbs fast just from finding the right weight. So the first 5 sessions and 6 weeks
// are the baseline, and they start over after 3 months away from it. Only sessions after that can show progress.
function settled(s) {
  let block = 0;
  return s.filter((x, i) => {
    if (i && x.at - s[i - 1].at > 90 * DAY) block = i;
    return i - block >= 5 && x.at - s[block].at >= 42 * DAY;
  });
}
// When someone really started: the first of 5 workouts within 90 days, in a year with 5 or more. One-off entries before
// that, like an old max typed in by hand, don't count as training or as time off.
function startOf(log, count, yearOf) {
  const i = log.findIndex((w) => count[yearOf(w.start)] >= MIN_WORKOUTS);
  if (i < 0) return 0;
  const k = log.findIndex((w, n) => n >= i && log[n + 4] && log[n + 4].start - w.start <= 90 * DAY);
  return k < 0 ? i : k;
}

// The longest gap that began in this period. It ends at the next session, or today.
function longestGap(days, from, to, now) {
  let gap = null;
  days.forEach((t, i) => {
    if (t < from || t >= to) return;
    const end = days[i + 1] ?? now, d = daysBetween(t, end);
    if (!gap || d > gap.days) gap = { days: d, from: t, open: days[i + 1] === undefined };
  });
  return gap;
}

function review(log, all, from, to, now) {
  const mine = log.filter((w) => w.start >= from && w.start < to);
  // Weeks count from the first workout ever, and a year still running stops today.
  const a = week(Math.max(from, log[0].start)), b = week(Math.min(to - 1, now)), on = new Set(mine.map((w) => week(w.start)));
  let streak = 0;
  for (let w = a, n = 0; w <= b; w++) { n = on.has(w) ? n + 1 : 0; streak = Math.max(streak, n); }
  // A week that is still running only counts once it has a workout, and a calendar year never shows more than 52.
  const span = b - a + 1 - (b === week(now) && !on.has(b) ? 1 : 0), of = to - from < 367 * DAY && from !== log[0].start ? Math.min(52, span) : span;
  const weeks = { on: Math.min(on.size, of), of }, uptime = weeks.on / weeks.of;
  const starts = log.map((w) => w.start), breaks = starts.flatMap((t, i) => { const end = starts[i + 1] ?? now, d = daysBetween(t, end); return t >= from && t < to && d >= 180 ? [{ days: d, from: t, to: starts[i + 1] ?? null }] : []; });

  // Real sets, not estimates: the best of the first 4 weeks of each lift against the best of the whole period.
  const lifts = LIFTS.flatMap(({ id, name }) => {
    const sets = all.sets[id].filter((s) => s.at >= from && s.at < to);
    if (!sets.length) return [];
    const start = top(sets.filter((s) => s.at < sets[0].at + 28 * DAY)), best = top(sets), before = top(all.sets[id].filter((s) => s.at < from));
    return [{ id, name, start, best, plates: plateReps(sets), record: Boolean(before && better(best, before)) }];
  });

  const gains = [];
  for (const s of all.history) {
    const now = settled(s).filter((x) => x.at >= from && x.at < to);
    if (!now.length) continue;
    const peak = (list) => list.reduce((m, x) => (x.e1 > m.e1 ? x : m)), old = peak(s.filter((x) => x.at < now[0].at)), best = peak(now), gain = best.e1 / old.e1 - 1;
    if (gain > 0.005) gains.push({ title: s.at(-1).title, gain, sessions: now.length, from: { ...old.set, at: old.at }, to: { ...best.set, at: best.at } });
  }
  gains.sort((x, y) => y.gain - x.gain);
  const improved = gains.filter((g) => g.sessions >= 3 && g.gain > 0.01).slice(0, 2), records = gains.length;

  const byTitle = {}, byGroup = Object.fromEntries(Object.keys(GROUPS).map((k) => [k, 0]));
  for (const w of mine) for (const l of w.lifts) {
    if (!l.sets.length) continue;
    byTitle[l.title] = (byTitle[l.title] ?? 0) + l.sets.length;
    for (const g of new Set([...hits(l)].filter(([, level]) => level === 1).map(([id]) => groupOf(id)))) if (g) byGroup[g] += l.sets.length;
  }
  const rank = (o) => Object.entries(o).sort((x, y) => y[1] - x[1]);
  const [favorite, favSets] = rank(byTitle)[0] ?? [], most = rank(byGroup)[0], least = rank(Object.fromEntries(Object.keys(MAJORS).map((k) => [k, byGroup[k]]))).at(-1);
  return {
    first: mine[0].start, workouts: mine.length, sets: sum(mine, (w) => w.setCount), kg: sum(mine, volume),
    hours: Math.round(sum(mine, (w) => Math.min(w.minutes, 180)) / 60), // a forgotten Finish button is not a 9 hour workout
    weeks, breaks, uptime, streak, result: uptime >= 0.9 ? 'honors' : uptime >= 0.7 ? 'passed' : uptime >= 0.45 ? 'findings' : 'failed',
    lifts, improved, records, gains, favorite: favorite && { title: favorite, sets: favSets },
    most: most[1] ? { name: most[0], sets: most[1] } : null, least: { name: least[0], sets: least[1] },
    gap: longestGap(log.map((w) => w.start), from, to, now), legGap: longestGap(all.legDays, from, to, now),
  };
}

// { years: newest first, total: the whole log, skipped: years with too few workouts }
export function reviews(raw, now = Date.now()) {
  const every = normalize(raw, now).filter((w) => w.start <= now), yearOf = (t) => new Date(t).getFullYear(), jan = (y) => +new Date(y, 0, 1);
  const count = {}, months = {};
  for (const w of every) count[yearOf(w.start)] = (count[yearOf(w.start)] ?? 0) + 1;
  if (!Object.values(count).some((n) => n >= MIN_WORKOUTS)) return { years: [], total: null, skipped: [], dropped: 0 };
  const dropped = startOf(every, count, yearOf), log = every.slice(dropped); // older one-offs still count as earlier bests
  const sets = Object.fromEntries(LIFTS.map(({ id, match }) => [id, every.flatMap((w) => w.lifts.filter((l) => match.test(l.title)).flatMap((l) => l.sets.filter((s) => s.kg > 0 && s.reps >= 1).map((s) => ({ kg: s.kg, reps: s.reps, at: w.start }))))]));
  const all = { sets, history: [...context(every, now, String).history.values()], legDays: log.filter(isLeg).map((w) => w.start) };
  for (const w of log) { const y = yearOf(w.start); (months[y] ??= Array(12).fill(0))[new Date(w.start).getMonth()]++; }
  const years = [], skipped = [], first = yearOf(log[0].start), current = yearOf(now);
  for (let y = current; y >= first; y--) {
    if (!count[y]) continue;
    if (count[y] < MIN_WORKOUTS) { skipped.push(y); continue; }
    const before = count[y - 1] >= MIN_WORKOUTS ? count[y] - count[y - 1] : null;
    years.push({ id: String(y), live: y === current, versus: before, bars: months[y].map((n, m) => ({ label: m, n })), ...review(log, all, jan(y), jan(y + 1), now) });
  }
  const n = (y) => sum(months[y] ?? [], (x) => x);
  const bars = Array.from({ length: current - first + 1 }, (_, i) => ({ label: first + i, n: n(first + i) }));
  return { years, skipped, dropped, total: { id: 'all', live: true, versus: null, bars, ...review(log, all, log[0].start, now + 1, now) } };
}
