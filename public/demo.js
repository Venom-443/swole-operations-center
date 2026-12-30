// An invented lifter, generated relative to today, so the console works before anyone signs in.
const T = {
  bench: ['Bench Press (Barbell)', 'chest', ['triceps', 'shoulders']],
  incline: ['Incline Bench Press (Dumbbell)', 'chest', ['shoulders']],
  ohp: ['Overhead Press (Barbell)', 'shoulders', ['triceps']],
  lateral: ['Lateral Raise (Dumbbell)', 'shoulders', []],
  pushdown: ['Triceps Pushdown', 'triceps', []],
  row: ['Bent Over Row (Barbell)', 'upper_back', ['lats', 'biceps', 'traps']],
  pulldown: ['Lat Pulldown (Cable)', 'lats', ['biceps']],
  curl: ['Bicep Curl (Barbell)', 'biceps', ['forearms']],
  hammer: ['Hammer Curl (Dumbbell)', 'biceps', ['forearms']],
  squat: ['Squat (Barbell)', 'quadriceps', ['glutes', 'hamstrings']],
  calf: ['Standing Calf Raise', 'calves', []],
  crunch: ['Cable Crunch', 'abdominals', []],
};
export function demo(now = Date.now()) {
  const templates = {}, workouts = [];
  for (const [id, [, m, s]] of Object.entries(T)) templates[id] = { type: 'weight_reps', primary_muscle_group: m, secondary_muscle_groups: s };
  const ex = (id, kg, reps, n = 3) => ({
    title: T[id][0], exercise_template_id: id,
    sets: Array.from({ length: n }, () => ({ type: 'normal', weight_kg: kg, reps, rpe: null })),
  });
  const add = (daysAgo, hour, minutes, title, exercises) => {
    const d = new Date(now); d.setDate(d.getDate() - daysAgo); d.setHours(Math.floor(hour), (hour % 1) * 60, 0, 0);
    if (+d > now) return;
    workouts.push({ id: `demo-${daysAgo}`, title, start_time: d.toISOString(), end_time: new Date(+d + minutes * 6e4).toISOString(), exercises });
  };
  const sinceMonday = (new Date(now).getDay() + 6) % 7;
  for (let wk = 16; wk >= 0; wk--) {
    const mon = wk * 7 + sinceMonday, up = 16 - wk;
    add(mon, 18, 70, 'International Chest Day', [ex('bench', wk < 7 ? 100 : 82.5 + up * 1.5, wk < 7 ? 5 : 6, 5), ex('incline', 24 + (up >> 2) * 2, 9, 4), ex('pushdown', 30, 12)]);
    add(mon - 2, 18.5, wk === 1 ? 247 : 65, wk === 1 ? 'Back and Biceps (long rest)' : 'Back and Biceps', [ex('row', 70, 8), ex('pulldown', 55 + up * 1.25, 8), ex('curl', 35, 10, 4), ex('hammer', 16, 10)]);
    if (wk > 2 && mon - 3 > 16) add(mon - 3, 18, 60, 'Leg Day', [ex('squat', 90 + up, 5, 4), ex('calf', 60, 12)]);
    if (wk === 2) add(mon - 4, 23.7, 9, 'Quick Pump', [ex('lateral', 10, 12, 6), ex('curl', 30, 12, 6), ex('pushdown', 30, 12, 4)]);
    else add(mon - 4, 17.5, 60, 'Shoulders and Mirrors', [ex('ohp', 40 + (up >> 2) * 2.5, 6), ex('lateral', 10, 12), ex('curl', 32.5, 10), ex('crunch', 40, 15)]);
  }
  const set = (kg, reps, daysAgo) => ({ kg, reps, at: now - daysAgo * 864e5, max: reps === 1 ? kg : kg * (1 + reps / 30) });
  const record = (...s) => ({ heaviest: set(...s), best: set(...s) });
  return { workouts, templates, username: 'demo_lifter', records: { squat: record(125, 1, 420), deadlift: record(140, 2, 390) } };
}

// The same lifter's older years, for Year in review. The last 17 weeks are the log above.
export function demoHistory(now = Date.now()) {
  const recent = demo(now), workouts = [], sinceMonday = (new Date(now).getDay() + 6) % 7;
  const templates = { ...recent.templates, dead: { type: 'weight_reps', primary_muscle_group: 'glutes', secondary_muscle_groups: ['hamstrings', 'lower_back'] } };
  const ex = (id, kg, reps, n = 3) => ({ title: T[id]?.[0] ?? 'Deadlift (Barbell)', exercise_template_id: id, sets: Array.from({ length: n }, () => ({ type: 'normal', weight_kg: Math.round(kg / 2.5) * 2.5, reps })) });
  const add = (daysAgo, title, exercises) => {
    const d = new Date(now); d.setDate(d.getDate() - daysAgo); d.setHours(18, 0, 0, 0);
    workouts.push({ id: `old-${daysAgo}`, title, start_time: d.toISOString(), end_time: new Date(+d + 65 * 6e4).toISOString(), exercises });
  };
  for (let wk = 135; wk >= 17; wk--) {
    const p = (135 - wk) / 118, mon = wk * 7 + sinceMonday; // 0 at the first week, 1 just before the recent log
    if ([128, 127, 119, 104, 103, 91, 78, 66, 65, 64, 52, 39, 38].includes(wk)) continue; // life happened
    add(mon, 'Chest Day', [ex('bench', 55 + p * 27, 6, 5), ex('incline', 14 + p * 10, 9), ex('pushdown', 20 + p * 10, 12)]);
    add(mon - 2, 'Back Day', [ex('row', 45 + p * 25, 8), ex('pulldown', 40 + p * 14, 8), ex('curl', 22 + p * 12, 10)]);
    if (wk > 60 || wk % 3 === 0) add(mon - 4, 'Leg Day', [ex('squat', wk > 60 ? 60 + (135 - wk) * 0.8 : 85, 5, 4), ...(wk > 56 && wk % 2 ? [ex('dead', 80 + (135 - wk) * 0.7, 4)] : [])]);
  }
  add(420, 'Heavy Singles', [ex('squat', 125, 1, 1)]);
  add(390, 'Pull Day', [ex('dead', 140, 2, 1)]);
  return { workouts: [...workouts, ...recent.workouts], templates, username: recent.username };
}
