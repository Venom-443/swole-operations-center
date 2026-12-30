// Detection engine. Pure functions: workouts in, alerts out. No network, no DOM, no storage.
// Runs in the browser, so a lifter's log is analysed on their own device.

export const DAY = 864e5;
// What each ticket takes off a score that starts at 10.
export const SEVERITIES = {
  critical: { cost: 3, label: 'Urgent' },
  high: { cost: 2, label: 'Important' },
  medium: { cost: 1, label: 'Worth fixing' },
  low: { cost: 0.5, label: 'Minor' },
  info: { cost: 0, label: 'Good' },
};
const ORDER = Object.keys(SEVERITIES);

// Hevy muscle group -> asset on the network map.
const ASSET_OF = {
  traps: 'traps', neck: 'traps', shoulders: 'shoulders', chest: 'chest',
  lats: 'back', upper_back: 'back', lower_back: 'back',
  biceps: 'arms', triceps: 'arms', forearms: 'forearms', abdominals: 'core',
  glutes: 'glutes', abductors: 'glutes', adductors: 'glutes',
  quadriceps: 'quads', hamstrings: 'hams', calves: 'calves',
};
export const ASSETS = ['traps', 'shoulders', 'rear delts', 'chest', 'back', 'arms', 'forearms', 'core', 'glutes', 'quads', 'hams', 'calves'];
const LEGS = new Set(['glutes', 'quads', 'hams', 'calves']);
const PUSH = new Set(['chest', 'shoulders', 'triceps']);
const PULL = new Set(['lats', 'upper_back', 'biceps', 'traps']);
const COMPOUND = /squat|bench press|deadlift|overhead press|military press/i;

// Used only when Hevy's own muscle group is missing. First match wins.
const GUESS = [
  [/run|treadmill|cycling|bike|rowing machine|elliptical|stair|walk|jump rope|hiit|swim/i, 'cardio'],
  [/leg curl|romanian|stiff leg|good morning|hamstring|nordic/i, 'hamstrings'],
  [/calf|calves/i, 'calves'],
  [/hip thrust|glute|abduct|adduct|deadlift/i, 'glutes'],
  [/squat|leg press|leg extension|lunge|step up/i, 'quadriceps'],
  [/tricep|skull|pushdown|dip/i, 'triceps'],
  [/wrist|forearm/i, 'forearms'],
  [/curl/i, 'biceps'],
  [/shrug/i, 'traps'],
  [/overhead press|shoulder|lateral raise|military|arnold|face pull/i, 'shoulders'],
  [/bench|chest|fly|push up|pec/i, 'chest'],
  [/pulldown|pull up|chin up/i, 'lats'],
  [/row/i, 'upper_back'],
  [/crunch|plank|ab |abs|leg raise|sit up/i, 'abdominals'],
];
const guess = (title) => GUESS.find(([re]) => re.test(title))?.[1] ?? 'other';

export const epley = (kg, reps) => (reps === 1 ? kg : kg * (1 + reps / 30));
const midnight = (t) => new Date(t).setHours(0, 0, 0, 0);
// Rounding absorbs the 23 and 25 hour days around clock changes.
export const daysBetween = (a, b) => Math.max(0, Math.round((midnight(b) - midnight(a)) / DAY));
export const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const pct = (x) => `${Math.round(x * 100)}%`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function normalize({ workouts = [], templates = {} }, now = Date.now()) {
  const out = [];
  for (const w of workouts) {
    const start = Date.parse(w.start_time);
    if (!Number.isFinite(start) || start > now + DAY) continue;
    const end = Date.parse(w.end_time);
    const lifts = [];
    for (const e of w.exercises ?? []) {
      const t = templates[e.exercise_template_id];
      const title = String(e.title ?? 'Unknown exercise');
      const muscle = t?.primary_muscle_group || guess(title);
      const all = (e.sets ?? []).map((s) => ({
        type: s.type ?? 'normal', kg: s.weight_kg ?? null, reps: s.reps ?? null, rpe: s.rpe ?? null,
      }));
      const sets = all.filter((s) => s.type !== 'warmup');
      lifts.push({
        id: e.exercise_template_id || title, title, muscle,
        secondary: t?.secondary_muscle_groups ?? [],
        assisted: /assist/i.test(title) || /assist/i.test(t?.type ?? ''),
        warmups: all.length - sets.length, sets,
      });
    }
    out.push({
      id: w.id, title: String(w.title || 'Workout'), start,
      minutes: Number.isFinite(end) && end > start ? (end - start) / 6e4 : 0,
      late: Date.parse(w.created_at) - (end > start ? end : start) > DAY, // typed in afterwards; false when Hevy doesn't say
      lifts, setCount: sum(lifts, (l) => l.sets.length),
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

// Muscles a lift works that Hevy may not list. Counted as support, so a group is never called idle
// just because it has no exercise of its own.
const SUPPORT = [
  [/deadlift|rack pull/i, ['back', 'traps', 'core', 'forearms', 'glutes', 'hams']],
  [/^(?!.*(hack|machine|smith|pendulum|belt)).*squat/i, ['core', 'glutes', 'hams']],
  [/squat|leg press|lunge|step.?up/i, ['quads', 'glutes']],
  [/\brow\b(?!ing)|t.?bar/i, ['back', 'traps', 'arms', 'forearms', 'rear delts']],
  [/pull.?up|chin.?up|pull.?down/i, ['back', 'traps', 'arms', 'forearms']],
  [/overhead press|shoulder press|military|arnold|push press/i, ['shoulders', 'traps', 'arms']],
  [/^(?!.*(seated|machine|smith)).*(overhead press|push press|military)/i, ['core']],
  [/lateral raise|upright row/i, ['traps', 'shoulders']],
  [/face pull|rear delt|reverse fly|shrug/i, ['traps']],
  [/bench press|chest press|push.?up|\bdips?\b/i, ['shoulders', 'arms']],
  [/push.?up|ab wheel|hanging|carry|farmer/i, ['core']],
  [/carry|farmer/i, ['traps', 'forearms']],
  [/\bclean\b|snatch|thruster|swing/i, ['traps', 'shoulders', 'core', 'glutes', 'hams']],
  [/^(?!.*leg).*curl/i, ['arms', 'forearms']],
];
const REAR = /rear delt|reverse fly|face pull/i;
// Asset -> 1 main muscle, 2 helper muscle, 3 supporting muscle.
export function hits(l) {
  const out = new Map(), add = (id, level) => { if (id && !(out.get(id) <= level)) out.set(id, level); };
  if (l.muscle === 'full_body') for (const id of ['quads', 'glutes', 'back', 'core', 'shoulders']) add(id, 1);
  // Hevy files every delt under shoulders. Rear delts get their own entry, so pressing can't hide a gap there.
  const rear = REAR.test(l.title), asset = (m) => (rear && ASSET_OF[m] === 'shoulders' ? 'rear delts' : ASSET_OF[m]);
  if (rear) add('rear delts', 1);
  add(asset(l.muscle), 1);
  for (const m of l.secondary) add(asset(m), 2);
  for (const [re, ids] of SUPPORT) if (re.test(l.title)) for (const id of ids) add(id, 3);
  return out;
}
// A leg day needs a lift that targets the legs, or that Hevy lists them as helpers for.
export const isLeg = (w) => w.lifts.some((l) => l.sets.length && [...hits(l)].some(([a, level]) => LEGS.has(a) && level < 3));
const WEIGHT = [0, 1, 0.5, 0.25];
// Rear delt work is filed under shoulders in Hevy, but it is a pull.
const isPull = (l) => PULL.has(l.muscle) || REAR.test(l.title);
export const volume = (w) => sum(w.lifts, (l) => (l.assisted ? 0 : sum(l.sets, (s) => (s.kg ?? 0) * (s.reps ?? 0))));

export function context(log, now, fmt) {
  const between = (from, to) => log.filter((w) => now - w.start < from * DAY && now - w.start >= to * DAY);
  const last28 = between(28, 0);
  const muscleSets = {};
  for (const w of last28) for (const l of w.lifts) muscleSets[l.muscle] = (muscleSets[l.muscle] ?? 0) + l.sets.length;

  const history = new Map(); // lift id -> one entry per session, oldest first
  for (const w of log) {
    const perLift = new Map();
    for (const l of w.lifts) {
      if (l.assisted) continue;
      for (const s of l.sets) {
        if (!(s.kg > 0) || !(s.reps >= 1) || s.reps > 12) continue;
        const e1 = epley(s.kg, s.reps);
        const cur = perLift.get(l.id) ?? { title: l.title, at: w.start, top: 0, topReps: 0, e1: 0 };
        if (s.kg > cur.top || (s.kg === cur.top && s.reps > cur.topReps)) { cur.top = s.kg; cur.topReps = s.reps; }
        if (e1 > cur.e1) { cur.e1 = e1; cur.set = { kg: s.kg, reps: s.reps }; }
        perLift.set(l.id, cur);
      }
    }
    for (const [id, v] of perLift) history.set(id, [...(history.get(id) ?? []), v]);
  }
  return { log, now, fmt, between, last28, muscleSets, history, latest: log.at(-1) };
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const day = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

// Every rule: what it looks for, why it might be wrong, what fixes it.
export const RULES = [
  {
    id: 'SOC-001', name: 'Leg day outage', topic: 'Legs',
    term: 'A system has stopped responding, so someone gets paged at 3 am. This is you getting paged.',
    logic: 'No glute, quad, hamstring or calf sets for 8 days. Critical at 14.',
    wrong: 'Leg work logged as cardio or under a custom exercise with the wrong muscle group will not count.',
    fix: 'Train legs once. Any leg exercise restores service.',
    run({ log, now }) {
      if (log.length < 3) return;
      const last = log.findLast(isLeg);
      const since = last ? log.filter((w) => w.start > last.start) : log;
      if (!since.length) return; // no training at all is SOC-009's case
      const d = last ? daysBetween(last.start, now) : null;
      if (d !== null && d < 8) return;
      return {
        severity: d === null || d >= 14 ? 'critical' : 'high',
        headline: d === null ? 'There are no legs in your log.' : `Your legs have been offline for ${d} days.`,
        plain: d === null ? 'There is no leg training anywhere in your log.' : `You haven’t trained legs in ${d} days, but you did ${plural(since.length, 'other workout')} in that time.`,
        evidence: [
          last ? `Last contact: ${last.title}, ${day(last.start)}` : 'No leg traffic anywhere in the retained logs',
          `${plural(since.length, 'workout')} since then, ${sum(since, (w) => w.setCount)} sets, none below the waist`,
        ],
      };
    },
  },
  {
    id: 'SOC-002', name: 'Brute-force attack', topic: 'Stuck lift',
    term: 'A brute-force attack tries the same login over and over, hoping it works this time.',
    logic: 'Same top weight in 4 sessions of a lift in a row, with no better estimated max.',
    wrong: 'Planned maintenance, a cut or a deload looks identical from here.',
    fix: 'Change something. Add a rep, drop 10% and rebuild, or change the rep range.',
    run({ history, now, fmt }) {
      let worst;
      for (const s of history.values()) {
        if (s.length < 5 || now - s.at(-1).at > 21 * DAY) continue;
        let n = 1;
        while (n < s.length && s.at(-1 - n).top === s.at(-1).top) n++;
        if (n < 4) continue;
        const run = s.slice(-n);
        if (Math.max(...run.slice(1).map((x) => x.e1)) > run[0].e1 * 1.005) continue;
        // Big barbell lifts outrank a long-ignored triceps pushdown.
        const rank = n + (COMPOUND.test(run[0].title) ? 100 : 0);
        if (!worst || rank > worst.rank) worst = { n, rank, s: run };
      }
      if (!worst) return;
      const { n, s } = worst, l = s.at(-1);
      return {
        subject: l.title, severity: n >= 6 ? 'high' : 'medium',
        headline: `Your ${l.title} has been stuck for ${n} workouts.`,
        plain: `You have used the same top weight on ${l.title} for ${n} sessions in a row, with no progress.`,
        evidence: [
          `${fmt(l.top)} was the top weight ${n} sessions running`,
          `Reps at that weight: ${s.slice(-6).map((x) => x.topReps).join(', ')}`,
          `First attempt ${day(s[0].at)}, latest ${day(l.at)}`,
        ],
      };
    },
  },
  {
    id: 'SOC-003', name: 'Privilege escalation', topic: 'Personal record',
    term: 'Privilege escalation is when an account gains powers it didn’t have before. Usually bad news. Not today.',
    logic: 'Best estimated max for a lift, beaten in the last 14 days, after 4 or more earlier sessions.',
    wrong: 'Estimated from sets of 12 or fewer (Epley). Higher reps make it a looser guess.',
    fix: 'No action needed. Tell everyone.',
    run({ history, now, fmt }) {
      let best;
      for (const s of history.values()) {
        for (let i = Math.max(4, s.length - 6); i < s.length; i++) {
          if (now - s[i].at > 14 * DAY) continue;
          const prev = Math.max(...s.slice(0, i).map((x) => x.e1));
          const gain = s[i].e1 / prev - 1;
          if (gain > 0.005 && (!best || gain > best.gain)) best = { gain, prev, x: s[i] };
        }
      }
      if (!best) return;
      return {
        subject: best.x.title, severity: 'info',
        headline: `Your ${best.x.title} is getting stronger.`,
        plain: `Your estimated one-rep max on ${best.x.title} went up by ${fmt(best.x.e1 - best.prev)}.`,
        evidence: [
          `New estimated max ${fmt(best.x.e1)}, was ${fmt(best.prev)}`,
          `Granted ${day(best.x.at)}, top set ${fmt(best.x.top)} × ${best.x.topReps}`,
        ],
      };
    },
  },
  {
    id: 'SOC-004', name: 'Gains exfiltration', topic: 'Lifting less',
    term: 'Exfiltration is when data gets smuggled out of a network. Here it is your gains.',
    logic: 'Lifted volume over 28 days is down 30% or more on the 28 days before.',
    wrong: 'Bodyweight and assisted work carries no volume here. Deloads and holidays trigger it too.',
    fix: 'Contain the leak: one extra session, or one extra set per lift, this week.',
    run({ log, between, last28 }) {
      const before = between(56, 28);
      if (before.length < 4 || !last28.length || log[0].start > before[0].start) return;
      const a = sum(before, volume), b = sum(last28, volume);
      if (!a || b / a > 0.7) return;
      return {
        severity: b / a < 0.5 ? 'high' : 'medium',
        headline: `You’re lifting ${pct(1 - b / a)} less than last month.`,
        plain: `You lifted ${pct(1 - b / a)} less total weight in the last 28 days than in the 28 days before.`,
        evidence: [`Workouts: ${before.length} in the previous 28 days, ${last28.length} in the last 28`, `Volume is down ${pct(1 - b / a)} between the two`],
      };
    },
  },
  {
    id: 'SOC-005', name: 'Beaconing', topic: 'Training schedule',
    term: 'Beaconing is a signal sent on a fixed timer. Security teams always look twice at a pattern this regular. We looked.',
    logic: 'The same muscle group on the same weekday, in 6 or more of the last 8 weeks. That is praise. It only becomes a ticket if legs, back, chest or shoulders have had nothing for 14 days.',
    wrong: 'Uses the main muscle of each exercise to name the day.',
    fix: 'Keep the schedule. Give the missing group a day of its own.', goodFix: 'Nothing to fix. This is what a plan looks like.',
    run({ between, log, now }) {
      const recent = between(56, 0), habits = [];
      for (let d = 1; d <= 7; d++) {
        const onDay = recent.filter((w) => new Date(w.start).getDay() === d % 7), count = {};
        if (onDay.length < 6) continue;
        for (const w of onDay) {
          const groups = new Set();
          for (const l of w.lifts) if (l.sets.length) for (const [a, level] of hits(l)) if (level === 1) groups.add(Object.keys(MAJORS).find((k) => MAJORS[k].includes(a)));
          for (const g of groups) if (g) count[g] = (count[g] ?? 0) + 1;
        }
        const [group, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0] ?? [];
        if (n >= 6 && n / onDay.length >= 0.75) habits.push({ group, n, of: onDay.length, day: DAYS[d % 7] });
      }
      if (!habits.length) return;
      const missing = quiet(log, now, 14), kept = habits.filter((h) => !missing.includes(h.group));
      if (!kept.length) return;
      const says = listed(kept.map((h) => `${h.group} on ${h.day}s`));
      const evidence = kept.map((h) => `${h.day}: ${h.group}, ${h.n} of ${h.of} workouts`);
      if (missing.length) return {
        severity: 'low', headline: `You never miss ${kept[0].group} day. ${missing[0][0].toUpperCase() + missing[0].slice(1)}, though?`,
        plain: `You reliably train ${says}, but ${listed(missing)} had no work in the last 14 days.`, evidence,
      };
      return { severity: 'info', headline: 'Your schedule runs like clockwork.', plain: `You train ${says}, almost every week, and nothing major is being skipped.`, evidence };
    },
  },
  {
    id: 'SOC-006', name: 'Distributed denial of squats', topic: 'Curls over legs',
    term: 'A denial-of-service attack floods a system until nothing else gets through. Your flood is curls.',
    logic: 'More biceps sets than all leg sets combined over 28 days, 12 biceps sets minimum.',
    wrong: 'Counts main muscle only, so rows and chin-ups are not counted as biceps.',
    fix: 'Swap a few curl sets for squats, lunges or leg curls.',
    run({ muscleSets: m }) {
      const legs = sum(Object.entries(m), ([k, n]) => (LEGS.has(ASSET_OF[k]) ? n : 0));
      if ((m.biceps ?? 0) < 12 || m.biceps <= legs) return;
      return {
        severity: 'high', headline: `${m.biceps} sets of curls. ${legs} sets for legs.`,
        plain: `In 28 days you did ${m.biceps} sets for biceps and ${legs} for your whole lower body.`,
        evidence: [`Biceps sets, last 28 days: ${m.biceps}`, `Glutes, quads, hamstrings and calves together: ${legs}`],
      };
    },
  },
  {
    id: 'SOC-007', name: 'Anomalous login time', topic: 'Late-night workout',
    term: 'A login at a strange hour is a classic sign of a stolen account.',
    logic: 'A workout started between 11 pm and 4:30 am in the last 28 days.',
    wrong: 'Night shifts and travel. Times use the clock on this device.',
    fix: 'Get some sleep. If you work nights, ignore this one.',
    run({ last28 }) {
      const odd = last28.filter((w) => { const d = new Date(w.start), h = d.getHours() + d.getMinutes() / 60; return h >= 23 || h < 4.5; });
      if (!odd.length) return;
      const w = odd.at(-1);
      return {
        severity: odd.length > 3 ? 'medium' : 'low',
        headline: `You were lifting at ${new Date(w.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. Was that really you?`,
        plain: `You started a workout in the middle of the night${odd.length > 1 ? `, ${odd.length} times in 28 days` : ''}.`,
        evidence: [`${w.title}, ${day(w.start)}, ${plural(w.setCount, 'set')}`, `${plural(odd.length, 'after-hours session')} in 28 days`],
      };
    },
  },
  {
    id: 'SOC-008', name: 'Impossible travel', topic: 'Logged too fast',
    term: 'Impossible travel is when one account signs in from two cities minutes apart. It can’t be real.',
    logic: '10 or more sets at under 45 seconds a set, start to finish, in the last 28 days.',
    wrong: 'Almost certainly logged from memory afterwards.',
    fix: 'Log sets as you do them. The timer is also your rest timer.',
    run({ last28 }) {
      const w = last28.findLast((x) => x.setCount >= 10 && x.minutes > 0 && x.minutes / x.setCount < 0.75);
      if (!w) return;
      return {
        severity: 'medium', headline: `${w.setCount} sets in ${plural(Math.max(1, Math.round(w.minutes)), 'minute')}? Not possible.`,
        plain: `${w.title} fits ${w.setCount} sets into ${plural(Math.max(1, Math.round(w.minutes)), 'minute')}. You probably logged it afterwards.`,
        evidence: [`${w.title}, ${day(w.start)}`, `${Math.round((w.minutes * 60) / w.setCount)} seconds per set, rest and walking included`],
      };
    },
  },
  {
    id: 'SOC-009', name: 'Dormant account', topic: 'Not training',
    term: 'An account nobody uses gets flagged, then switched off.',
    logic: 'No workouts at all for 7 days. Critical at 14.',
    wrong: 'Rest, illness and holidays are real. So is forgetting to press Finish.',
    fix: 'Log in once. A short session counts.',
    run({ latest, now }) {
      const d = daysBetween(latest.start, now);
      if (d < 7) return;
      return {
        severity: d >= 14 ? 'critical' : 'high', headline: `No sign of you for ${d} days.`,
        plain: `You haven’t logged a workout in ${d} days.`,
        evidence: [`Last session: ${latest.title}, ${day(latest.start)}`, 'Membership fees are still being processed normally'],
      };
    },
  },
  {
    id: 'SOC-010', name: 'Session timeout not enforced', topic: 'Forgot to finish',
    term: 'Secure apps sign you out when you walk away. Your workout didn’t.',
    logic: 'A workout lasted more than 3 hours in the last 28 days.',
    wrong: 'Meets and very long powerlifting days.',
    fix: 'Press Finish before you drive home.',
    run({ last28 }) {
      const w = last28.filter((x) => x.minutes > 180).sort((a, b) => b.minutes - a.minutes)[0];
      if (!w) return;
      const h = Math.floor(w.minutes / 60), m = Math.round(w.minutes % 60);
      return {
        severity: 'low', headline: `You left a workout running for ${h} h ${m} min.`,
        plain: `One workout ran for ${h} h ${m} min. You probably forgot to press Finish.`,
        evidence: [`${w.title}, ${day(w.start)}, ${plural(w.setCount, 'set')}`, `That is one set every ${Math.round(w.minutes / Math.max(1, w.setCount))} minutes`],
      };
    },
  },
  {
    id: 'SOC-011', name: 'Warm-up authentication bypass', topic: 'Skipped warm-ups',
    term: 'An authentication bypass is getting in without the security check. Warm-ups are the check.',
    logic: 'Barbell squat, bench, deadlift or press opened at 85% or more of the day’s top weight with no warm-up set, 3 times in 28 days.',
    wrong: 'You may warm up and not log it. The log cannot tell the difference.',
    fix: 'Mark warm-up sets as W in Hevy, or do some.',
    run({ last28, fmt }) {
      const cold = [];
      for (const w of last28) for (const l of w.lifts) {
        if (!COMPOUND.test(l.title) || !/barbell/i.test(l.title) || l.warmups) continue;
        const kgs = l.sets.map((s) => s.kg ?? 0), top = Math.max(0, ...kgs);
        if (top >= 40 && kgs[0] >= top * 0.85) cold.push({ l, w, kg: kgs[0] });
      }
      if (cold.length < 3) return;
      const x = cold.at(-1);
      return {
        severity: 'medium', headline: `Straight to ${fmt(x.kg)} with no warm-up.`,
        plain: `${cold.length} times in 28 days, your first set on a big barbell lift was close to your heaviest, with no warm-up logged.`,
        evidence: [`${plural(cold.length, 'cold start')} in 28 days`, `Latest: ${x.l.title}, ${day(x.w.start)}, first set ${fmt(x.kg)}`],
      };
    },
  },
  {
    id: 'SOC-012', name: 'Ego buffer overflow', topic: 'Big jump in weight',
    term: 'A buffer overflow is forcing in more than there is room for. Things break.',
    logic: 'Top weight went 15% or more past your heaviest of the 8 sessions before it, for 1 or 2 reps, in the last 28 days.',
    wrong: 'A planned max test after a block of higher reps looks the same.',
    fix: 'Add weight in smaller steps.',
    run({ history, now, fmt }) {
      let worst;
      for (const s of history.values()) for (let i = 1; i < s.length; i++) {
        // Against the recent best, so a heavy day after a light day is not an alarm.
        const prev = s.slice(Math.max(0, i - 8), i).reduce((m, x) => (x.top > m.top ? x : m));
        const jump = s[i].top / prev.top - 1;
        if (now - s[i].at > 28 * DAY || jump < 0.15 || s[i].topReps > 2 || s[i].top < 40) continue;
        if (!worst || jump > worst.jump) worst = { jump, a: prev, b: s[i] };
      }
      if (!worst) return;
      const { a, b, jump } = worst;
      return {
        subject: b.title, severity: 'medium', headline: `You jumped ${pct(jump)} on ${b.title} in one go.`,
        plain: `You added ${pct(jump)} to ${b.title} in one session and got ${plural(b.topReps, 'rep')}.`,
        evidence: [`${fmt(a.top)} × ${a.topReps} on ${day(a.at)}, then ${fmt(b.top)} × ${b.topReps} on ${day(b.at)}`, `A ${pct(jump)} jump in one session`],
      };
    },
  },
  {
    id: 'SOC-013', name: 'Load balancer misconfigured', topic: 'Push and pull balance',
    term: 'A load balancer shares work evenly between servers. A favorite server is fine, as long as the others get something.',
    logic: 'Fewer than 24 pulling sets in 28 days (about 6 a week), while doing more than twice as many pushing sets. Focusing on chest is never a ticket by itself. Under 8 pulling sets costs a full point, otherwise half.',
    wrong: 'Counts main muscle only. 6 sets a week is a rule of thumb, not a medical limit.',
    fix: 'Add a row or a pulldown to the next push day.',
    run({ last28 }) {
      const count = (f) => sum(last28, (w) => sum(w.lifts, (l) => (f(l) ? l.sets.length : 0)));
      const pull = count(isPull), push = count((l) => PUSH.has(l.muscle) && !isPull(l));
      if (push < 20 || pull >= 24 || push <= pull * 2) return; // a chest focus is a choice, as long as the back gets its share
      return {
        severity: pull < 8 ? 'medium' : 'low', headline: pull ? `Your back is running on ${plural(pull, 'set')} in 4 weeks.` : 'You push, but you never pull.',
        plain: `You did ${plural(pull, 'pulling set')} (back, biceps, rear delts) in 28 days, next to ${push} pushing sets. Keep the chest focus, just feed the other side a little.`,
        evidence: [`Pushing sets: ${push}`, `Pulling sets: ${pull}`],
      };
    },
  },
  {
    id: 'SOC-014', name: 'Cardio reached end of life', topic: 'No cardio',
    term: 'Old software stops getting updates and slowly becomes a risk. So does your heart. Install the update.',
    logic: 'No cardio logged in 28 days, with 4 or more workouts in that time.',
    wrong: 'Cardio tracked on a watch or in another app is invisible here.',
    fix: 'Ten minutes on anything with a belt or pedals.',
    run({ last28, muscleSets: m, log }) {
      if (last28.length < 4 || m.cardio) return;
      const ever = log.findLast((w) => w.lifts.some((l) => l.muscle === 'cardio'));
      return {
        severity: 'low', headline: 'You haven’t done any cardio in 28 days.',
        plain: `You did ${plural(last28.length, 'workout')} in 28 days and logged no cardio.`,
        evidence: [ever ? `Last security update: ${day(ever.start)}` : 'No cardio anywhere in the retained logs', `${plural(last28.length, 'workout')} in 28 days, zero with cardio`],
      };
    },
  },
  {
    id: 'SOC-015', name: 'Phishing workout', topic: 'Very short workout',
    term: 'Phishing is something fake dressed up as the real thing.',
    logic: 'A session of 1 to 4 working sets in the last 14 days, when you usually do 10 or more.',
    wrong: 'Interrupted sessions, rehab and single heavy attempts.',
    fix: 'Next time, stay for the second exercise.',
    run({ between, log }) {
      const counts = log.map((w) => w.setCount).sort((a, b) => a - b), median = counts[counts.length >> 1];
      const w = between(14, 0).findLast((x) => x.setCount >= 1 && x.setCount <= 4 && !x.lifts.some((l) => l.muscle === 'cardio'));
      if (!w || median < 10) return;
      return {
        severity: 'low', headline: `That workout was only ${plural(w.setCount, 'set')}.`,
        plain: `${w.title} had only ${plural(w.setCount, 'working set')}. You usually do about ${median}.`,
        evidence: [`${w.title}, ${day(w.start)}: ${plural(w.setCount, 'working set')}`, `Your typical session has ${median}`],
      };
    },
  },
  {
    id: 'SOC-016', name: 'Host unreachable', topic: 'Neglected muscle',
    term: 'When a machine stops answering, IT calls it unreachable. Yours is attached to you, so no excuses.',
    logic: 'An upper-body or core group you have trained before gets no work for 21 days, not even as a helping muscle, while you keep training.',
    wrong: 'Indirect work is recognized by exercise name, so an unusual custom exercise can be missed. Groups you never log are left alone.',
    fix: 'Two or three sets for that group at the end of any workout.',
    run({ log, now, latest }) {
      if (daysBetween(latest.start, now) >= 7) return;
      const down = assets(log, now).filter((a) => !LEGS.has(a.id) && a.days >= 21).sort((a, b) => b.days - a.days);
      if (!down.length) return;
      const names = listed(down.map((a) => a.id));
      return {
        severity: 'low', headline: `You haven’t worked your ${down[0].id} in ${down[0].days} days.`,
        plain: `Nothing you logged in the last ${down.at(-1).days} days worked your ${names}, even indirectly.`,
        evidence: down.map((a) => `${a.id[0].toUpperCase() + a.id.slice(1)}: last worked ${a.days} days ago by ${a.via}`),
      };
    },
  },
  {
    id: 'SOC-017', name: 'Full network coverage', topic: 'Balanced training',
    term: 'Coverage means every machine on the network is being watched, so nothing can hide.',
    logic: 'Legs, back, chest and shoulders all worked within the last 10 days, with 4 or more workouts in 28 days.',
    wrong: 'Counts whether a group was worked, not whether it was enough.', fix: '', goodFix: 'Nothing to fix. Carry on.',
    run({ log, now, last28 }) {
      if (last28.length < 4 || quiet(log, now, 11).length) return;
      return { severity: 'info', headline: 'No muscle left behind.', plain: 'You worked legs, back, chest and shoulders in the last 10 days.', evidence: [`${last28.length} workouts in the last 28 days`] };
    },
  },
  {
    id: 'SOC-018', name: 'Perfect uptime', topic: 'Consistency',
    term: 'Uptime is how long a system has run without going down.',
    logic: 'At least one workout in every one of the last 8 weeks.',
    wrong: 'One short session counts the same as five long ones.', fix: '', goodFix: 'Nothing to fix. Rest days are still allowed.',
    run({ between, last28 }) {
      let n = 0;
      while (n < 26 && between((n + 1) * 7, n * 7).length) n++;
      if (n < 8) return;
      return { severity: 'info', headline: `${n} weeks in a row. Not one missed.`, plain: `You trained at least once a week for ${n} weeks in a row.`, evidence: [`${last28.length} workouts in the last 28 days`] };
    },
  },
];

export function assets(log, now) {
  return ASSETS.map((id) => {
    let last = null, load = 0, via = null, level = null;
    for (const w of log) for (const l of w.lifts) {
      const hit = l.sets.length ? hits(l).get(id) : null;
      if (!hit) continue;
      if (w.start !== last || hit < level) { via = l.title; level = hit; }
      last = w.start;
      if (now - w.start < 28 * DAY) load += l.sets.length * WEIGHT[hit];
    }
    const days = last === null ? null : daysBetween(last, now);
    // Never seen is not the same as neglected, except for legs, which nobody forgets by accident.
    const status = days === null ? (LEGS.has(id) && log.length >= 3 ? 'offline' : 'unknown') : days >= 14 ? 'offline' : days >= 8 ? 'degraded' : 'online';
    return { id, days, load, via, level, status };
  });
}
// The groups a balanced week needs, and which of them have gone quiet for `limit` days.
export const MAJORS = { legs: ['quads', 'hams', 'glutes'], back: ['back'], chest: ['chest'], shoulders: ['shoulders'] };
const quiet = (log, now, limit) => {
  const days = Object.fromEntries(assets(log, now).map((a) => [a.id, a.days ?? Infinity]));
  return Object.keys(MAJORS).filter((k) => Math.min(...MAJORS[k].map((id) => days[id])) >= limit);
};
const listed = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

export const grade = (value) => (value >= 8 ? { value, level: 'info', word: 'Strong' } : value >= 5 ? { value, level: 'medium', word: 'Needs work' } : { value, level: 'critical', word: 'At risk' });
// 10 is a clean sheet. Each open ticket costs points, and nobody goes below 1.
export function score(alerts) {
  const value = Math.max(1, 10 - sum(alerts, (a) => SEVERITIES[a.severity].cost));
  return grade(value);
}

// --- Strength check. `top` is lifted weight divided by bodyweight.
// Squat, bench and deadlift: 90th percentile of drug-tested, unequipped lifters aged 18 to 35,
// from 809,986 competition entries (van den Hoek et al., 2024, doi 10.1016/j.jsams.2024.07.005).
// Overhead press is not in that study: 65% of the bench figure, a rule of thumb.
export const LIFTS = [
  { id: 'bench', name: 'Bench press', match: /^(paused? )?bench press \(barbell\)/i, top: { m: 1.95, f: 1.35 } },
  { id: 'squat', name: 'Back squat', match: /^((low|high)[ -]bar |paused? |full |back )?squat \(barbell\)|^barbell back squat/i, top: { m: 2.83, f: 2.26 } },
  { id: 'deadlift', name: 'Deadlift', match: /^(sumo |conventional )?deadlift( \(barbell\))?$/i, top: { m: 3.25, f: 2.66 } },
  { id: 'press', name: 'Overhead press', match: /^(standing )?(overhead|military|shoulder) press \(barbell\)/i, top: { m: 1.27, f: 0.88 } },
];
export const RANKS = [
  { at: 0, name: 'Guest', plain: 'getting started', poke: 'Visitor badge only. Everyone starts here.' },
  { at: 0.35, name: 'User', plain: 'building', poke: 'You have a login. Keep using it.' },
  { at: 0.55, name: 'Power user', plain: 'solid', poke: 'Trusted with the heavy equipment.' },
  { at: 0.75, name: 'Admin', plain: 'strong', poke: 'People ask you to check their form.' },
  { at: 1, name: 'Root', plain: 'elite', poke: 'Full control of the bar. Use it wisely.' },
];
// Masters age factors used in powerlifting (McCulloch), with straight lines between the listed ages.
const AGE = [[40, 1], [45, 1.055], [50, 1.13], [55, 1.225], [60, 1.34], [65, 1.48], [70, 1.645], [75, 1.835], [80, 2.05]];
export function ageFactor(age) {
  if (!(age > 40)) return 1;
  const i = AGE.findIndex(([a]) => a >= age);
  if (i < 0) return AGE.at(-1)[1];
  const [a0, f0] = AGE[i - 1], [a1, f1] = AGE[i];
  return f0 + ((f1 - f0) * (age - a0)) / (a1 - a0);
}
// The most reps with 1, 2, 3 or more plates a side, leaving out weights beaten by a heavier one: { 225: 18, 315: 5 }.
export const PLATES = { lb: [135, 225, 315, 405, 495, 585, 675], kg: [60, 100, 140, 180, 220, 260, 300] };
export function plateReps(sets) {
  return Object.fromEntries(Object.entries(PLATES).map(([unit, marks]) => {
    const out = {}; let most = 1;
    for (const w of [...marks].reverse()) {
      const reps = Math.max(0, ...sets.filter((s) => s.kg * (unit === 'lb' ? 2.20462 : 1) >= w - 0.6).map((s) => s.reps));
      if (reps > most) out[w] = most = reps;
    }
    return [unit, out];
  }));
}
// The best sets ever, per big lift: the heaviest, and the one with the best estimated max (10 reps or fewer).
export function records(sets) {
  const out = {};
  for (const { lift, kg, reps, at, type } of sets) {
    if (!(kg > 0) || !(reps >= 1) || type === 'warmup' || !Number.isFinite(at)) continue;
    const r = (out[lift] ??= { heaviest: null, best: null }), h = r.heaviest;
    if (!h || kg > h.kg || (kg === h.kg && reps > h.reps)) r.heaviest = { kg, reps, at };
    if (reps <= 10 && !(r.best?.max >= epley(kg, reps))) r.best = { max: epley(kg, reps), kg, reps, at };
    (r.done ??= []).push({ kg, reps });
  }
  for (const r of Object.values(out)) { r.plates = plateReps(r.done); delete r.done; }
  return out;
}
// Per big lift: `heaviest` and `peak` (best estimate) are all-time, `best` is the estimate from the last 90 days.
// The level follows the all-time peak, so access once earned is never revoked. `me` is { kg, sex, age } and may be empty.
export function strength(log, now, me = {}, past = {}) {
  return LIFTS.map(({ id, name, match, top }) => {
    const sets = log.flatMap((w) => w.lifts.filter((l) => match.test(l.title)).flatMap((l) => l.sets.map((s) => ({ ...s, lift: id, at: w.start }))));
    const best = records(sets.filter((s) => now - s.at < 90 * DAY))[id]?.best ?? null, old = past[id];
    // Old rep counts come back as sets too, so one pass finds the best of both.
    const reps = Object.entries(old?.plates ?? {}).flatMap(([unit, o]) => Object.entries(o).map(([w, n]) => ({ kg: unit === 'lb' ? w / 2.20462 : +w, reps: n, at: 0 })));
    const all = records([...sets, old?.heaviest, old?.best, ...reps].filter(Boolean).map((s) => ({ ...s, lift: id })))[id];
    const out = { id, name, best, heaviest: all?.heaviest ?? null, peak: all?.best ?? null, plates: all?.plates ?? { lb: {}, kg: {} } };
    if (best) out.ready = [1, 5, 8].map((reps) => ({ reps, kg: reps === 1 ? best.max : best.max / (1 + reps / 30) }));
    if (!out.peak || !(me.kg > 0) || !top[me.sex]) return out;
    const elite = (top[me.sex] * me.kg) / ageFactor(me.age), share = out.peak.max / elite;
    const i = RANKS.findLastIndex((r) => share >= r.at), next = RANKS[i + 1];
    return { ...out, ratio: out.peak.max / me.kg, rank: RANKS[i], step: i, next: next && { name: next.name, kg: next.at * elite }, progress: next ? (share - RANKS[i].at) / (next.at - RANKS[i].at) : 1 };
  });
}

// Heaviest squat, bench and deadlift ever logged, added up. Real lifts only, no estimates.
export function total(lifts) {
  const parts = ['squat', 'bench', 'deadlift'].map((id) => lifts.find((l) => l.id === id));
  const kg = sum(parts, (l) => l.heaviest?.kg ?? 0);
  const goal = [500, 750, 1000, 1250, 1500, 1750, 2000].find((g) => g > kg * 2.20462 + 0.5) ?? 2500;
  return { kg, goal, parts };
}
// The score as it stood at the end of each of the last 8 weeks, worked out from the same log.
export function trend(raw, now = Date.now()) {
  return Array.from({ length: 8 }, (_, i) => {
    const t = now - (7 - i) * 7 * DAY;
    const r = analyse({ ...raw, workouts: raw.workouts.filter((w) => Date.parse(w.start_time) <= t) }, { now: t });
    return { at: t, ...(r.empty || t - r.log[0].start < 28 * DAY ? { value: null } : r.score) };
  });
}

// --- Weekly missions. Picked from the log as it stood on Monday, so they hold still all week.
// They follow what the lifter already does: their usual number of workouts, their own lifts.
export function weekStart(now) {
  const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return +d;
}
// What counts toward challenges: saved within a day of training, 10 minutes or longer, and not 10 sets in 5 minutes.
export const verified = (w) => !w.late && w.minutes >= 10 && !(w.setCount >= 10 && w.minutes / w.setCount < 0.75);
const usualWeek = (past) => {
  const counts = Array.from({ length: 8 }, (_, i) => past.between((i + 1) * 7, i * 7).length).filter(Boolean).sort((a, b) => a - b);
  return counts[counts.length >> 1] ?? 1;
};
export function missions(raw, { now = Date.now() } = {}) {
  const monday = weekStart(now), log = normalize(raw, now).filter((w) => w.start < monday || verified(w));
  const before = log.filter((w) => w.start < monday), week = log.filter((w) => w.start >= monday);
  if (!log.length) return [];
  const works = (ids) => week.some((w) => w.lifts.some((l) => l.sets.length && [...hits(l).keys()].some((id) => ids.includes(id))));
  const past = context(before, monday, String), all = context(log, now, String), list = [];
  const add = (id, title, done, goal = 1) => list.push({ id, title, done: Math.min(done, goal), goal });

  const usual = usualWeek(past);
  add('usual', usual === 1 ? 'Get one workout in' : `Get your usual ${usual} workouts in`, week.length, usual);

  const state = before.length ? assets(before, monday) : [], old = state.filter((a) => a.days >= 8).sort((a, b) => b.days - a.days);
  const leg = old.find((a) => MAJORS.legs.includes(a.id)), legsQuiet = leg && quiet(before, monday, 8).includes('legs');
  const gap = legsQuiet ? { ids: MAJORS.legs, name: 'legs', days: leg.days } : old.filter((a) => !LEGS.has(a.id)).map((a) => ({ ids: [a.id], name: a.id, days: a.days }))[0];
  if (gap) add('gap', `Work your ${gap.name} once`, +works(gap.ids));
  else add('cover', 'Train legs, back and chest', ['legs', 'back', 'chest'].filter((k) => works(MAJORS[k])).length, 3);

  const stuck = before.length && RULES.find((r) => r.id === 'SOC-002').run(past)?.subject;
  const beat = (title) => [...all.history.values()].some((s) => (!title || s.at(-1).title === title) && s.some((x, i) => i && x.at >= monday && x.e1 > s[i - 1].e1 * 1.001));
  if (stuck) add('stuck', `Add a rep or some weight on ${stuck.replace(' (Barbell)', '')}`, +beat(stuck));
  else add('beat', 'Add a rep or some weight on any lift', +beat());
  return list;
}

// --- The monthly challenge: three bigger goals, same rules about what counts.
const monthStart = (t, add = 0) => { const d = new Date(t); return +new Date(d.getFullYear(), d.getMonth() + add, 1); };
export function challenge(raw, { now = Date.now() } = {}) {
  const from = monthStart(now), to = monthStart(now, 1), log = normalize(raw, now).filter((w) => w.start < from || verified(w));
  if (!log.length) return [];
  const mine = log.filter((w) => w.start >= from), usual = usualWeek(context(log.filter((w) => w.start < from), from, String));
  const mondays = [];
  for (let m = weekStart(from + 6 * DAY); weekStart(m + 7.5 * DAY) <= to; m = weekStart(m + 7.5 * DAY)) mondays.push(m);
  const days = new Set(mine.map((w) => midnight(w.start))).size, on = new Set(mine.map((w) => weekStart(w.start)));
  const best = [...context(log, now, String).history.values()].some((s) => s.some((x, i) => i >= 5 && x.at >= from && x.e1 > Math.max(...s.slice(0, i).map((y) => y.e1)) * 1.001));
  const goal = Math.min(24, Math.max(4, usual * 4));
  return [
    { id: 'days', title: `Train on ${goal} different days`, done: Math.min(days, goal), goal },
    { id: 'weeks', title: 'Don’t miss a single full week', done: mondays.filter((m) => on.has(m)).length, goal: mondays.length },
    { id: 'best', title: 'Set a new best on a lift you know well', done: +best, goal: 1 },
  ];
}

// --- The badge ladder. A finished week is worth 1 Bronze, a finished month 2. Full sets trade up by themselves.
// The top takes 384 Bronze: about 5 years of never slipping.
export const TRADE = [{ name: 'Bronze', set: 4 }, { name: 'Silver', set: 3 }, { name: 'Gold', set: 2 }, { name: 'Plated', set: 2 }, { name: 'Jacked', set: 2 }, { name: 'Beast', set: 2 }, { name: 'Titan', set: 2 }, { name: 'Fully Swole', set: Infinity }];
export const bronze = ({ weeks = [], months = [] } = {}) => weeks.length + months.length * 2;
export function shelf(count) {
  let left = count;
  return TRADE.map(({ name, set }) => { const have = set === Infinity ? left : left % set; left = Math.floor(left / set); return { name, set, have }; });
}
// Every finished week and month in this log. Hevy gives the main page 180 days, so when older training is cut off, the
// first 8 visible weeks are only used as history: judging them would be guessing. `raw.full` marks a whole log.
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function wins(raw, now = Date.now()) {
  const times = raw.workouts.map((w) => [Date.parse(w.start_time), w]).filter(([t]) => t <= now).sort((a, b) => a[0] - b[0]);
  const weeks = [], months = [];
  if (!times.length) return { weeks, months };
  const t0 = times[0][0], cut = !raw.full && (raw.truncated || t0 < now - 173 * DAY), first = t0 + (cut ? 56 * DAY : 0);
  const upTo = (end) => ({ ...raw, workouts: times.filter(([t]) => t <= end && t > end - 212 * DAY).map(([, w]) => w) }); // never the next Monday's session
  const won = (list) => list.length > 0 && list.every((m) => m.done >= m.goal);
  const walk = (start, judge, out) => {
    for (let end = now, from = start(now); end >= t0; end = from - 1, from = start(end)) {
      if (cut && from < first) break;
      if (won(judge(upTo(end), { now: end }))) out.push(dayKey(from));
    }
  };
  walk(weekStart, missions, weeks); walk((t) => monthStart(t), challenge, months);
  return { weeks, months };
}

// --- Milestone badges. `tier` is 0 (locked) to 4, `n` the number reached. They stay earned once the log rolls past 180 days.
export function badges(log, now, unit = 'lb', past = {}) {
  if (!log.length) return [];
  const lifts = strength(log, now, {}, past), ctx = context(log, now, String), out = [];
  const step = (id, icon, value, goals, name, next = String) => {
    const tier = goals.filter((g) => value >= g).length, n = goals[Math.max(0, tier - 1)];
    out.push({ id, icon, tier, n, name: name(n), next: tier && goals[tier] === undefined ? null : next(goals[tier]) });
  };
  // Plates per side: 45 lb plates on a 45 lb bar, or 20 kg plates on a 20 kg bar.
  const [bar, pair, per] = unit === 'lb' ? [45, 90, 2.20462] : [20, 40, 1];
  for (const l of lifts.filter((x) => x.id !== 'press')) {
    const w = (l.heaviest?.kg ?? 0) * per, plates = Math.floor((w - bar + 0.5) / pair);
    step(`plates-${l.id}-${unit}`, 'plates', plates, l.id === 'bench' ? [1, 2, 3, 4] : [2, 3, 4, 5], (g) => `${g}-plate ${l.id}`, (g) => `${bar + pair * g} ${unit}`);
  }
  // Reps with two plates a side on the bench, or one if that's where the lifter is.
  const reps = lifts[0].plates[unit], two = Math.max(0, ...Object.entries(reps).filter(([w]) => w >= bar + 2 * pair).map(([, n]) => n)), mark = two ? bar + 2 * pair : bar + pair;
  const count = two || Math.max(0, ...Object.values(reps)), goals = [5, 10, 15, 20], tier = goals.filter((g) => count >= g).length;
  out.push({ id: `reps-bench-${mark}`, icon: 'repeat', tier, n: count, name: tier ? `${mark} bench × ${count}` : `${mark} bench × 5`, next: goals[tier] ? `${goals[tier]} reps` : null });
  const lb = (g) => `${g.toLocaleString('en-US')} lb`;
  step('total', 'trophy', total(lifts).kg * 2.20462 + 0.5, [500, 750, 1000, 1250], (g) => `${lb(g)} Big 3`, lb);
  let weeks = 0;
  while (weeks < 26 && ctx.between((weeks + 1) * 7, weeks * 7).length) weeks++;
  step('streak', 'flame', weeks, [4, 8, 12, 24], (g) => `${g} weeks straight`, (g) => `${g} weeks`);
  step('logged', 'calendar', log.length, [10, 25, 50, 75], (g) => `${g} workouts`, (g) => `${g} in 6 months`);
  return out;
}

export function analyse(raw, { now = Date.now(), fmt = (kg) => `${Math.round(kg * 10) / 10} kg` } = {}) {
  const log = normalize(raw, now);
  if (!log.length) return { empty: true, alerts: [], assets: assets([], now), log, stats: null, level: null };
  const ctx = context(log, now, fmt);
  const alerts = [];
  for (const { run, goodFix, ...rule } of RULES) {
    const hit = run(ctx), id = rule.id;
    if (hit) alerts.push({ ...rule, fix: hit.severity === 'info' && goodFix ? goodFix : rule.fix, key: hit.subject ? `${id}:${hit.subject}` : id, ...hit, headline: hit.headline.replace(' (Barbell)', '') });
  }
  alerts.sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
  const weeks = Array.from({ length: 12 }, (_, i) => ctx.between((12 - i) * 7, (11 - i) * 7).length);
  // A new lifter is not blamed for weeks before their first log.
  const known = Math.min(12, Math.ceil((now - log[0].start) / (7 * DAY)) || 1);
  return {
    empty: false, log, alerts, assets: assets(log, now),
    level: alerts.find((a) => a.severity !== 'info')?.severity ?? 'info',
    score: score(alerts),
    stats: {
      weeks, knownWeeks: known, uptime: weeks.slice(-known).filter(Boolean).length / known,
      sets28: sum(ctx.last28, (w) => w.setCount), workouts28: ctx.last28.length,
      events: sum(log, (w) => w.setCount), workouts: log.length,
    },
  };
}
