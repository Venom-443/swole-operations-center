import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { oldLink, readFriend, scoreLink, yearLink } from '../public/friend.js';
import { reviews } from '../public/review.js';
import { demoHistory } from '../public/demo.js';
import { ageFactor, analyse, badges, challenge, missions, normalize, plateReps, records, RULES, shelf, score, strength, total, trend, verified, wins } from '../public/engine.js';
import { demo } from '../public/demo.js';
import { handle, seal, unseal } from '../src/app.js';

const NOW = new Date(2026, 11, 28, 12).getTime(), DAY = 864e5; // a Monday
const T = { sq: { primary_muscle_group: 'quadriceps' }, bp: { primary_muscle_group: 'chest' }, bc: { primary_muscle_group: 'biceps' }, rw: { primary_muscle_group: 'upper_back' }, run: { primary_muscle_group: 'cardio' } };
const NAME = { sq: 'Squat (Barbell)', bp: 'Bench Press (Barbell)', bc: 'Bicep Curl', rw: 'Row', run: 'Treadmill' };
const sets = (n, kg, reps, type = 'normal') => Array.from({ length: n }, () => ({ type, weight_kg: kg, reps }));
const wo = (daysAgo, lifts, { hour = 12, minutes = 60 } = {}) => {
  const d = new Date(NOW - daysAgo * DAY); d.setHours(hour, 0, 0, 0);
  return { id: `${daysAgo}-${hour}`, title: 'W', start_time: d.toISOString(), end_time: new Date(+d + minutes * 6e4).toISOString(), exercises: lifts.map(([id, ...s]) => ({ title: NAME[id], exercise_template_id: id, sets: s.flat() })) };
};
const run = (...workouts) => analyse({ workouts, templates: T }, { now: NOW });
const has = (r, id) => r.alerts.some((a) => a.id === id);

test('empty account and junk rows do not crash', () => {
  assert.equal(run().empty, true);
  assert.equal(analyse({ workouts: [{ id: 'x', start_time: 'nope' }] }).empty, true);
  assert.equal(run({ id: 'y', start_time: new Date(NOW).toISOString(), exercises: null }).empty, false);
});
test('leg outage: boundaries, recovery, and total absence is a different ticket', () => {
  const up = (d) => wo(d, [['bp', sets(3, 80, 8)]]), legs = (d) => wo(d, [['sq', sets(3, 80, 8)]]);
  assert.equal(has(run(legs(7), up(3), up(1)), 'SOC-001'), false);
  assert.equal(run(legs(8), up(3), up(1)).alerts.find((a) => a.id === 'SOC-001').severity, 'high');
  assert.equal(run(legs(14), up(3), up(1)).alerts.find((a) => a.id === 'SOC-001').severity, 'critical');
  assert.equal(has(run(up(10), up(5), up(1)), 'SOC-001'), true);
  const away = run(up(30), up(25), legs(20));
  assert.equal(has(away, 'SOC-001'), false);
  assert.equal(has(away, 'SOC-009'), true);
});
test('brute force needs a real stall: extra reps clear it', () => {
  const at = (reps) => run(...reps.map((r, i) => wo((reps.length - i) * 3, [['bp', sets(3, 100, r)]])));
  assert.equal(has(at([5, 5, 5, 5, 5]), 'SOC-002'), true);
  assert.equal(has(at([5, 5, 6, 6, 7]), 'SOC-002'), false);
});
test('personal best fires on a gain only', () => {
  const at = (kgs) => run(...kgs.map((k, i) => wo((kgs.length - i) * 2, [['bp', sets(3, k, 5)]])));
  assert.equal(has(at([80, 80, 80, 80, 90]), 'SOC-003'), true);
  assert.equal(has(at([90, 80, 80, 80, 85]), 'SOC-003'), false);
});
test('warm-up sets are not counted, and logging them clears the bypass', () => {
  const cold = [2, 5, 9].map((d) => wo(d, [['bp', sets(3, 100, 5)]]));
  const warm = [2, 5, 9].map((d) => wo(d, [['bp', sets(1, 40, 10, 'warmup'), sets(3, 100, 5)]]));
  assert.equal(has(run(...cold), 'SOC-011'), true);
  assert.equal(has(run(...warm), 'SOC-011'), false);
  assert.equal(run(...warm).stats.sets28, 9);
});
test('curl flood, impossible travel, ego jump, timeout, cardio', () => {
  assert.equal(has(run(wo(2, [['bc', sets(12, 20, 10)]])), 'SOC-006'), true);
  assert.equal(has(run(wo(2, [['bp', sets(12, 60, 10)]], { minutes: 6 })), 'SOC-008'), true);
  assert.equal(has(run(wo(5, [['bp', sets(3, 100, 5)]]), wo(2, [['bp', sets(1, 120, 1)]])), 'SOC-012'), true);
  assert.equal(has(run(wo(2, [['bp', sets(5, 60, 10)]], { minutes: 200 })), 'SOC-010'), true);
  const four = [1, 3, 5, 7].map((d) => wo(d, [['bp', sets(3, 60, 10)]]));
  assert.equal(has(run(...four), 'SOC-014'), true);
  assert.equal(has(run(...four, wo(2, [['run', [{ type: 'normal', duration_seconds: 600 }]]])), 'SOC-014'), false);
});
const at = (r, id) => r.alerts.find((a) => a.id === id);
const lift = (daysAgo, title, muscle, secondary = []) => ({ daysAgo, title, muscle, secondary });
const named = (...list) => analyse({
  workouts: list.map((l) => ({ ...wo(l.daysAgo, []), exercises: [{ title: l.title, exercise_template_id: l.title, sets: sets(3, 60, 8) }] })),
  templates: Object.fromEntries(list.map((l) => [l.title, { primary_muscle_group: l.muscle, secondary_muscle_groups: l.secondary }])),
}, { now: NOW });
const asset = (r, id) => r.assets.find((a) => a.id === id);
test('indirect work counts: helpers from Hevy, and support from the lift itself', () => {
  const r = named(lift(2, 'Squat (Barbell)', 'quadriceps'), lift(1, 'Bent Over Row (Barbell)', 'upper_back', ['biceps']));
  assert.deepEqual([asset(r, 'core').status, asset(r, 'core').level], ['online', 3]);
  assert.deepEqual([asset(r, 'arms').status, asset(r, 'arms').level], ['online', 2]);
  assert.equal(asset(r, 'traps').status, 'online');
  assert.equal(asset(named(lift(1, 'Squat (Smith Machine)', 'quadriceps')), 'core').status, 'unknown');
  assert.equal(asset(named(lift(1, 'Seated Leg Curl (Machine)', 'hamstrings')), 'arms').status, 'unknown');
});
test('a quiet group gets a ticket only if it was trained before and nothing works it', () => {
  const bench = lift(1, 'Bench Press (Barbell)', 'chest');
  assert.equal(at(named(lift(104, 'Cable Crunch', 'abdominals'), bench), 'SOC-016').headline, 'You haven’t worked your core in 104 days.');
  assert.equal(at(named(lift(104, 'Cable Crunch', 'abdominals'), lift(6, 'Squat (Barbell)', 'quadriceps'), bench), 'SOC-016'), undefined);
  assert.equal(at(named(lift(40, 'Leg Press', 'quadriceps'), bench), 'SOC-016'), undefined); // core never logged: left alone
  assert.equal(at(named(lift(104, 'Cable Crunch', 'abdominals'), lift(9, 'Bench Press (Barbell)', 'chest')), 'SOC-016'), undefined);
});
test('a steady weekly schedule is praised, and only flagged when a major group is missing', () => {
  const week = (w, ...l) => l.map(([d, id]) => wo(w * 7 + d, [[id, sets(4, 60, 8)]]));
  const weeks = (...l) => Array.from({ length: 8 }, (_, w) => week(w, ...l)).flat();
  const full = analyse({ workouts: [...weeks([0, 'bp'], [5, 'sq'], [4, 'rw'])], templates: T }, { now: NOW });
  assert.equal(at(full, 'SOC-005').severity, 'info');
  assert.match(at(full, 'SOC-005').plain, /chest on Mondays/);
  const noLegs = run(...weeks([0, 'bp'], [4, 'rw']));
  assert.equal(at(noLegs, 'SOC-005').severity, 'low');
  assert.match(at(noLegs, 'SOC-005').plain, /but legs had no work/);
});
test('rear delt work is a pull, not a push', () => {
  const r = named(...Array.from({ length: 8 }, (_, i) => lift(i + 1, 'Rear Delt Reverse Fly (Cable)', 'shoulders')));
  assert.equal(at(r, 'SOC-013'), undefined);
});
test('a balanced week is a clean bill', () => {
  const r = run(wo(6, [['sq', sets(1, 40, 8, 'warmup'), sets(5, 80, 8)]]), wo(4, [['rw', sets(5, 60, 8)]]), wo(2, [['bp', sets(1, 40, 8, 'warmup'), sets(5, 80, 8)], ['run', [{ type: 'normal', duration_seconds: 600 }]]]));
  assert.deepEqual(r.alerts.filter((a) => a.severity !== 'info'), []);
});
test('demo works on every day of a year, and rules are complete', () => {
  for (let i = 0; i < 366; i++) assert.equal(analyse(demo(NOW + i * DAY), { now: NOW + i * DAY }).level, 'critical');
  for (const r of RULES) for (const k of ['id', 'name', 'topic', 'term', 'logic', 'wrong', 'run']) assert.ok(r[k], `${r.id}.${k}`);
  for (const a of analyse(demo(NOW), { now: NOW }).alerts) assert.ok(a.plain && a.fix, a.id);
});

// --- Sign-in and data flow against a stand-in for Hevy ---
const SECRET = 'x'.repeat(40);
async function fakeHevy(t, opts = {}) {
  const seen = { refresh: 0, paths: [], tokens: [] };
  let valid = 'access-1', nextRefresh = 'refresh-1';
  const srv = createServer(async (q, s) => {
    let body = ''; for await (const c of q) body += c;
    const out = (code, d) => s.writeHead(code, { 'content-type': 'application/json' }).end(d === undefined ? '' : JSON.stringify(d));
    const u = new URL(q.url, 'http://x'); seen.paths.push(u.pathname + u.search);
    if (u.pathname === '/api/token') {
      const p = Object.fromEntries(new URLSearchParams(body)); seen.tokens.push(p);
      if (p.client_secret !== 'shh') return out(401, {});
      if (p.grant_type === 'authorization_code') return p.code === 'good' ? out(200, { access_token: valid, refresh_token: nextRefresh, expires_in: opts.expires ?? 3600, username: 'jane_lifts' }) : out(400, {});
      if (p.refresh_token !== nextRefresh) return out(400, {});
      seen.refresh++; valid = `access-${seen.refresh + 1}`; nextRefresh = `refresh-${seen.refresh + 1}`;
      return out(200, { access_token: valid, refresh_token: nextRefresh, expires_in: 3600 });
    }
    if (q.headers.authorization !== `Bearer ${valid}`) return out(401);
    if (opts.status) return out(opts.status);
    if (u.pathname === '/v1/workouts') {
      const page = +u.searchParams.get('page'), w = wo(0, [['bp', sets(3, 100, 5)]]);
      const recent = new Date(Date.now() - page * DAY).toISOString();
      return out(200, { page, page_count: 3, workouts: [{ ...w, id: `w${page}`, start_time: recent, end_time: recent, description: 'PRIVATE', media: [{ url: 'PRIVATE' }] }] });
    }
    if (u.pathname.startsWith('/v1/exercise_history/')) {
      const set = (weight_kg, reps, set_type = 'normal') => ({ weight_kg, reps, set_type, workout_title: 'PRIVATE', workout_start_time: '2023-05-01T10:00:00Z' });
      return u.pathname.endsWith('/sq') ? out(200, { exercise_history: [set(180, 1), set(160, 5), set(300, 1, 'warmup'), set(null, 5)] }) : out(500);
    }
    const n = +u.searchParams.get('page');
    out(200, { page: n, page_count: 3, exercise_templates: n === 2 ? [{ id: 'sq', title: 'Squat (Barbell)' }] : n === 3 ? [{ id: 'other', title: 'Plank' }] : [{ title: 'Bench Press (Barbell)', id: 'bp', type: 'weight_reps', primary_muscle_group: 'chest', secondary_muscle_groups: [] }] });
  });
  await new Promise((ok) => srv.listen(0, ok)); t.after(() => srv.close());
  const at = `http://localhost:${srv.address().port}`;
  return { seen, env: { HEVY_WEB: at, HEVY_API: at, HEVY_CLIENT_ID: 'id', HEVY_CLIENT_SECRET: 'shh', SESSION_SECRET: SECRET, APP_URL: 'https://soc.test' }, expire: () => { valid = 'gone'; } };
}
const req = (path, cookie = '', init = {}) => new Request(`https://soc.test${path}`, { ...init, headers: { cookie, ...init.headers } });
const jar = (res) => res.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');
async function signIn(env) {
  const a = await handle(req('/auth/login'), env), state = new URL(a.headers.get('location')).searchParams.get('state');
  return handle(req(`/oauth/callback?code=good&state=${state}`, jar(a)), env);
}

test('sign in, fetch every page, strip private fields', async (t) => {
  const { env, seen } = await fakeHevy(t);
  const b = await signIn(env);
  assert.equal(b.headers.get('location'), '/');
  assert.ok(b.headers.getSetCookie().every((c) => /HttpOnly; Secure; SameSite=Lax/.test(c)));
  assert.ok(!b.headers.getSetCookie().join().includes('access-1'));
  const res = await handle(req('/api/logs', jar(b)), env), text = await res.text(), d = JSON.parse(text);
  assert.equal(res.status, 200); assert.equal(d.workouts.length, 3); assert.equal(d.username, 'jane_lifts');
  assert.equal(d.templates.bp.primary_muscle_group, 'chest');
  assert.ok(!/PRIVATE|access-|refresh-/.test(text));
  assert.equal(seen.paths.filter((p) => p.startsWith('/v1/exercise_templates')).length, 3);
  // The old squat best is found, warm-ups are ignored, and a lift that fails to load is left out.
  assert.deepEqual([d.records.squat.heaviest.kg, Math.round(d.records.squat.best.max), d.records.bench], [180, 187, undefined]);
  assert.equal(d.templates.sq, undefined);
});
test('forged state, declined access and a bad code are refused', async (t) => {
  const { env, seen } = await fakeHevy(t);
  const a = await handle(req('/auth/login'), env), state = new URL(a.headers.get('location')).searchParams.get('state');
  for (const [q, c, want] of [[`code=good&state=${state}`, '', 'state'], ['code=good&state=forged', jar(a), 'state'], [`error=access_denied&state=${state}`, jar(a), 'declined'], [`code=bad&state=${state}`, jar(a), 'failed']]) {
    const r = await handle(req(`/oauth/callback?${q}`, c), env);
    assert.equal(r.headers.get('location'), `/?notice=${want}`); assert.equal(jar(r), '');
  }
  assert.equal(seen.tokens.length, 1);
});
test('expired and revoked tokens', async (t) => {
  const { env, seen, expire } = await fakeHevy(t, { expires: 0 });
  const b = await signIn(env), r = await handle(req('/api/logs', jar(b)), env);
  assert.equal(r.status, 200); assert.equal(seen.refresh, 1);
  const again = await handle(req('/api/logs', jar(r)), env);
  assert.equal(again.status, 200); assert.equal(seen.refresh, 1); // the rotated session is reused
  expire();
  const healed = await handle(req('/api/logs', jar(r)), env);
  assert.equal(healed.status, 200); assert.equal(seen.refresh, 2);
  const stale = await handle(req('/api/logs', jar(b)), env); // a used refresh token
  assert.equal(stale.status, 401); assert.deepEqual([(await stale.json()).error, stale.headers.getSetCookie()], ['try_again', []]); // maybe another tab just renewed it
  const gone = await handle(req('/api/logs?again', jar(b)), env);
  assert.equal(gone.status, 401); assert.match(gone.headers.getSetCookie()[0], /Max-Age=0/);
});
test('a rotated token survives a Hevy failure', async (t) => {
  for (const [status, want] of [[429, 429], [500, 502]]) {
    const { env } = await fakeHevy(t, { expires: 0, status });
    const r = await handle(req('/api/logs', jar(await signIn(env))), env);
    assert.equal(r.status, want); assert.match(jar(r), /__Host-soc=/);
  }
});
test('an account with no workouts (404) is empty, not an error', async (t) => {
  const { env } = await fakeHevy(t, { status: 404 });
  const r = await handle(req('/api/logs', jar(await signIn(env))), env);
  assert.equal(r.status, 200); assert.deepEqual((await r.json()).workouts, []);
});
test('cookies cannot be tampered with, sign-out needs our own origin', async (t) => {
  const { env } = await fakeHevy(t);
  const v = await seal({ a: 1 }, SECRET);
  assert.deepEqual(await unseal(v, SECRET), { a: 1 });
  assert.equal(await unseal(`${v.slice(0, -3)}AAA`, SECRET), null);
  assert.equal(await unseal(v, 'y'.repeat(40)), null);
  assert.equal((await handle(req('/auth/logout', '', { method: 'POST', headers: { origin: 'https://evil.test' } }), env)).status, 403);
  assert.equal((await handle(req('/auth/logout', '', { method: 'POST', headers: { origin: 'https://soc.test' } }), env)).status, 200);
  assert.equal((await handle(req('/api/logs'), env)).status, 401);
});

test('score: starts at 10, loses points per ticket, never below 1', () => {
  const t = (...sev) => score(sev.map((severity) => ({ severity })));
  assert.deepEqual([t().value, t().level], [10, 'info']);
  assert.deepEqual([t('info', 'low', 'medium').value, t('low', 'medium').level], [8.5, 'info']);
  assert.deepEqual([t('critical').value, t('critical').level], [7, 'medium']);
  assert.deepEqual([t('critical', 'critical').value, t('critical', 'critical').level], [4, 'critical']);
  assert.equal(t(...Array(9).fill('critical')).value, 1);
});
test('strength: estimate, rank, age, and what does not count', () => {
  const get = (lifts, me) => Object.fromEntries(strength(run(...lifts).log, NOW, me).map((l) => [l.id, l]));
  const bench = wo(5, [['bp', sets(1, 100, 5)]]); // about 116.7 kg
  const a = get([bench], { kg: 80, sex: 'm' }).bench;
  assert.equal(Math.round(a.best.max * 10) / 10, 116.7);
  assert.deepEqual(a.ready.map((r) => Math.round(r.kg)), [117, 100, 92]);
  assert.equal(a.rank.name, 'Power user'); // 116.7 / (1.95 * 80) = 0.748
  assert.equal(get([bench], { kg: 80, sex: 'm', age: 50 }).bench.rank.name, 'Admin');
  assert.equal(get([wo(5, [['bp', sets(1, 156, 1)]])], { kg: 80, sex: 'm' }).bench.next, undefined);
  assert.equal(get([bench], {}).bench.rank, undefined);
  const none = get([wo(5, [['bp', sets(1, 60, 15)]]), wo(100, [['sq', sets(1, 100, 5)]])], { kg: 80, sex: 'm' });
  assert.equal(none.bench.best, null); assert.equal(none.squat.best, null); assert.equal(none.deadlift.best, null);
  assert.deepEqual([ageFactor(undefined), ageFactor(30), ageFactor(45), ageFactor(99)], [1, 1, 1.055, 2.05]);
});

test('strength: logged max and today’s estimate are kept apart', () => {
  const l = strength(run(wo(100, [['bp', sets(1, 170, 1)]]), wo(20, [['bp', sets(1, 161, 1)]]), wo(8, [['bp', sets(1, 143, 5)]])).log, NOW, { kg: 101, sex: 'm' })[0];
  assert.deepEqual([l.heaviest.kg, l.heaviest.reps], [170, 1]); // older than 90 days still counts as logged
  assert.equal(Math.round(l.best.max * 10) / 10, 166.8);
  assert.equal(Math.round(l.next.kg), 197); // where the next level starts, not a gap
});
test('strength: an old best sets the level, not today’s max', () => {
  const past = records([{ lift: 'squat', kg: 180, reps: 1, at: NOW - 900 * DAY }, { lift: 'deadlift', kg: 200, reps: 1, at: NOW - 900 * DAY }]);
  const log = run(wo(5, [['sq', sets(1, 120, 5)]])).log, [, s, d] = strength(log, NOW, { kg: 100, sex: 'm' }, past);
  assert.deepEqual([s.heaviest.kg, Math.round(s.best.max), s.rank.name], [180, 140, 'Power user']); // 180 / 283 = 0.64
  assert.deepEqual([d.best, d.heaviest.kg, d.rank.name], [null, 200, 'Power user']);
  assert.equal(Math.round(total(strength(log, NOW, {}, past)).kg), 380);
  assert.equal(badges(log, NOW, 'kg', past).find((b) => b.id === 'plates-squat-kg').name, '4-plate squat');
});
test('a heavy single after a light day is not an ego jump', () => {
  const plan = [[21, 150, 3], [18, 110, 8], [14, 152, 3], [11, 110, 8], [7, 155, 1]].map(([d, kg, r]) => wo(d, [['bp', sets(3, kg, r)]]));
  assert.equal(at(run(...plan), 'SOC-012'), undefined);
});
test('pressing covers front and side delts, never rear delts', () => {
  const press = lift(1, 'Bench Press (Barbell)', 'chest', ['shoulders', 'triceps']);
  const r = named(lift(40, 'Face Pull', 'shoulders'), press);
  assert.equal(asset(r, 'shoulders').status, 'online');
  assert.equal(asset(r, 'rear delts').days, 40);
  assert.match(at(r, 'SOC-016').plain, /rear delts/);
  assert.equal(asset(named(lift(2, 'Bent Over Row (Barbell)', 'upper_back'), press), 'rear delts').status, 'online');
  assert.equal(at(named(press), 'SOC-016'), undefined); // never trained: shown as not in the log, no ticket
});
test('total and weekly trend', () => {
  const t = total(strength(run(wo(2, [['bp', sets(1, 100, 1)], ['sq', sets(1, 140, 1)]])).log, NOW));
  assert.deepEqual([Math.round(t.kg), t.goal], [240, 750]);
  const w = trend(demo(NOW), NOW);
  assert.equal(w.length, 8); assert.equal(w.at(-1).value, analyse(demo(NOW), { now: NOW }).score.value);
  assert.ok(w[0].value > w.at(-1).value);
  assert.ok(trend({ workouts: [], templates: {} }, NOW).every((x) => x.value === null));
});

const WED = NOW + 2 * DAY; // NOW is a Monday
const miss = (list, opts = {}) => missions({ workouts: list, templates: T }, { now: WED, ...opts });
test('missions: based on Monday, progress from this week, usual volume', () => {
  const past = [2, 4, 6, 9, 11, 13, 16, 18, 20].map((d) => wo(d, [['bp', sets(3, 100, 5)], ['rw', sets(3, 60, 8)]]));
  const start = miss(past);
  assert.deepEqual(start.map((m) => m.id), ['usual', 'cover', 'stuck']); // legs never logged: no nagging about them
  assert.deepEqual([start[0].goal, start[0].done], [3, 0]);
  const later = miss([...past, wo(-1, [['bp', sets(3, 100, 6)]])]);
  assert.deepEqual(later.map((m) => m.id), start.map((m) => m.id)); // training does not reshuffle them
  assert.deepEqual(later.map((m) => m.done), [1, 1, 1]);
  assert.equal(miss([...past, wo(-1, [['bp', sets(3, 100, 5)]])])[2].done, 0); // a tie is not a win
});
test('missions: a gap is named, always three', () => {
  const list = [wo(20, [['sq', sets(3, 100, 5)]]), wo(6, [['bp', sets(3, 80, 5)]]), wo(3, [['rw', sets(3, 60, 8)]])];
  assert.equal(miss(list)[1].title, 'Work your legs once');
  assert.equal(miss([...list, wo(-1, [['sq', sets(3, 100, 5)]])])[1].done, 1);
  assert.deepEqual(miss(list).map((m) => m.id), ['usual', 'gap', 'beat']);
  assert.deepEqual(missions({ workouts: [] }, { now: WED }), []);
  assert.equal(miss([wo(0, [['bp', sets(3, 80, 5)]])])[0].goal, 1); // first week ever
});
test('badges: plates follow the unit', () => {
  const log = run(wo(5, [['bp', sets(1, 161, 1)], ['sq', sets(1, 102.06, 5)]])).log;
  const get = (unit) => Object.fromEntries(badges(log, NOW, unit).map((b) => [b.id, b]));
  const b = get('lb')['plates-bench-lb'];
  assert.deepEqual([b.tier, b.n, b.name, b.next], [3, 3, '3-plate bench', '405 lb']);
  assert.equal(get('lb')['plates-squat-lb'].name, '2-plate squat'); // 225 lb stored as kilos
  assert.deepEqual([get('lb')['plates-deadlift-lb'].tier, get('lb')['plates-deadlift-lb'].next], [0, '225 lb']);
  assert.equal(get('kg')['plates-bench-kg'].next, '180 kg');
});
test('shelf: full sets trade up', () => {
  const have = (n) => shelf(n).map((t) => t.have);
  assert.deepEqual([0, 3, 4, 11, 12, 24, 383, 384].map((n) => have(n).join('')), ['00000000', '30000000', '01000000', '32000000', '00100000', '00010000', '32111110', '00000001']);
});
test('perfect weeks: all three missions, judged within their own week', () => {
  const day = (d, kg) => wo(d, [['bp', sets(3, kg, 5)], ['rw', sets(3, 60, 8)], ['sq', sets(3, 80, 5)]]);
  const raw = (list, x = {}) => ({ workouts: list, templates: T, ...x });
  // NOW is a Monday, so day 7 is last Monday. One session a week, a little heavier every time.
  const up = [28, 21, 14, 7].map((d, i) => day(d, 80 + i * 5));
  assert.equal(wins(raw(up), NOW).weeks.length, 3); // the first week has nothing to beat
  // A flat last week does not borrow the heavier Monday that follows it.
  const flat = [day(21, 80), day(14, 85), day(7, 85), day(0, 90)];
  const got = wins(raw(flat), NOW + 6e4 * 60 * 23);
  assert.equal(got.weeks.length, 2);
  assert.equal(wins(raw(up, { truncated: true }), NOW).weeks.length, 0); // too little history to judge
  assert.deepEqual(wins({ workouts: [] }, NOW), { weeks: [], months: [] });
});

// --- Year in review ---
const on = (y, m, d, exs) => { const t = +new Date(y, m, d, 18); return { ...wo(0, exs), id: `${y}-${m}-${d}`, start_time: new Date(t).toISOString(), end_time: new Date(t + 36e5).toISOString() }; };
test('reviews: one-off entries before regular training are left out, but still count as earlier bests', () => {
  const y23 = [1, 8, 15, 22].map((d) => on(2023, 2, d, [['bp', sets(1, 60, 5)]]));
  const y24 = [2, 9, 16, 23, 30].map((d, i) => on(2024, 3, d, [['bp', sets(1, 80 + i, 5)]])), later = on(2024, 11, 31, [['bp', sets(1, 100, 1)]]);
  const r = reviews({ workouts: [...y23, ...y24, later], templates: T }, +new Date(2025, 1, 1));
  assert.deepEqual([r.years.map((y) => y.id), r.skipped, r.total.workouts], [['2024'], [], 6]);
  const b = r.years[0].lifts[0];
  assert.deepEqual([b.start.kg, b.best.kg, b.record], [83, 100, true]); // first 4 weeks, then the whole year
  assert.deepEqual([r.total.lifts[0].start.kg, r.total.lifts[0].best.kg, r.dropped], [83, 100, 4]);
  assert.deepEqual([r.years[0].bars[3].n, r.years[0].bars[11].n, r.total.bars.map((x) => x.n)], [5, 1, [6, 0]]); // Dec 31 stays in its own year
  assert.equal(r.years[0].legGap, null); assert.equal(r.years[0].versus, null);
  assert.deepEqual([r.years[0].gap.days, r.years[0].gap.open], [245, false]);
  assert.deepEqual(r.total.breaks.map((b) => b.days), [245]); // 8 months off gets called out
  assert.deepEqual([r.total.weeks.on, r.total.weeks.of], [6, 43]);
  assert.deepEqual(reviews({ workouts: y23, templates: T }, NOW), { years: [], total: null, skipped: [], dropped: 0 });
});
test('reviews: the made-up lifter works on any day, including January 1', () => {
  for (let i = 0; i < 366; i += 5) { const r = reviews(demoHistory(NOW + i * DAY), NOW + i * DAY); assert.ok(r.total.uptime <= 1 && r.years.every((y) => y.uptime > 0 && y.uptime <= 1 && y.streak <= 54)); }
});
test('the whole log is read in steps, and page numbers are checked', async (t) => {
  const { env, seen } = await fakeHevy(t), c = jar(await signIn(env));
  const d = await (await handle(req('/api/history?page=1', c), env)).json();
  assert.deepEqual([d.workouts.length, d.next], [3, null]); assert.ok(!JSON.stringify(d).includes('PRIVATE'));
  for (const p of ['0', '-1', 'x', '1.5', '501']) assert.equal((await handle(req(`/api/history?page=${p}`, c), env)).status, 400);
  assert.equal((await handle(req('/api/history'), env)).status, 401);
  assert.equal((await (await handle(req('/api/templates', c), env)).json()).templates.bp.primary_muscle_group, 'chest');
  assert.equal(seen.paths.filter((p) => p.startsWith('/v1/workouts')).length, 3);
});

test('most improved ignores the climb to a starting weight', () => {
  // Leg press for 4 weeks, jumping every time. Bench all year, a little better.
  const list = [];
  for (let d = 300; d > 0; d -= 4) list.push(wo(d, [['bp', sets(1, 80 + (300 - d) / 50, 5)]]));
  for (let i = 0; i < 12; i++) list.push(wo(120 - i * 2 - 1, [['cf', sets(1, 100 + i * 10, 5)]]));
  const r = reviews({ workouts: list, templates: T }, NOW).total;
  assert.deepEqual([r.improved.length, r.improved[0].title], [1, 'Bench Press (Barbell)']);
  const g = r.gains[0]; assert.ok(g.from.kg < g.to.kg && g.from.reps === 5 && g.from.at < g.to.at && r.gains.length === r.records);
});
test('plate reps: the most reps at each plate weight', () => {
  const lb = (w, reps) => ({ kg: w / 2.20462, reps });
  assert.deepEqual(plateReps([lb(225, 18), lb(315, 5), lb(355, 1), lb(135, 12)]).lb, { 225: 18, 315: 5 }); // 225 × 18 covers 135 too
  assert.deepEqual(plateReps([{ kg: 100, reps: 8 }]).kg, { 100: 8 });
  const past = records([{ lift: 'bench', ...lb(225, 18), at: NOW - 300 * DAY }]), log = run(wo(3, [['bp', sets(1, 142.88, 5)]])).log;
  const b = badges(log, NOW, 'lb', past).find((x) => x.id === 'reps-bench-225');
  assert.deepEqual([b.name, b.tier, b.next], ['225 bench × 18', 3, '20 reps']);
});
test('challenges only count workouts saved on time', () => {
  const at = (x) => normalize({ workouts: [{ ...wo(2, [['bp', sets(3, 80, 5)]], x), created_at: x?.created_at }], templates: T }, NOW)[0], late = (h) => new Date(NOW - 2 * DAY + h * 36e5).toISOString();
  assert.equal(verified(at()), true); // no save time given: trusted
  assert.equal(verified(at({ created_at: late(3) })), true);
  assert.equal(verified(at({ created_at: late(30) })), false);
  assert.equal(verified(at({ minutes: 5 })), false);
  const days = Array.from({ length: 40 }, (_, i) => wo(i * 2 + 1, [['bp', sets(3, 80 + (40 - i), 5)], ['rw', sets(3, 60, 8)], ['sq', sets(3, 80, 5)]]));
  const honest = wins({ workouts: days, templates: T }, NOW), cheat = wins({ workouts: days.map((w) => ({ ...w, created_at: new Date(NOW).toISOString() })), templates: T }, NOW);
  assert.ok(honest.weeks.length >= 1 && honest.months.length >= 1, JSON.stringify(honest));
  assert.deepEqual([cheat.weeks.length, cheat.months.length], [0, 0]);
  assert.deepEqual(challenge({ workouts: days, templates: T }, { now: NOW }).map((m) => m.id), ['days', 'weeks', 'best']);
});

// --- Shared links ---
const q = (link) => readFriend(new URL(link, 'https://x').search);
test('a shared link round-trips the sender’s totals and holds nothing else', () => {
  const s = q(scoreLink({ score: { value: 6.5 } }, [{ id: 'SOC-001', headline: 'PRIVATE' }, {}]));
  assert.deepEqual([s.score.value, s.score.word, s.open, s.top.topic], [6.5, 'Needs work', 2, 'Legs']);
  const link = yearLink({ id: '2026', workouts: 107, weeks: { on: 50, of: 52 }, streak: 26 }), y = q(link);
  assert.doesNotMatch(link, /#|&/); // chat apps mangle these
  assert.deepEqual([y.year, y.workouts, y.on, y.of, y.streak, y.result], [2026, 107, 50, 52, 26, 'honors']);
  assert.equal(q(yearLink({ id: 'all', workouts: 9, weeks: { on: 5, of: 9 }, streak: 2 })).year, null);
  assert.equal(q(scoreLink({ score: { value: 10 } }, [])).top, null);
  assert.equal(q(oldLink('#friend=score&s=13&n=2&t=1')).score.value, 6.5); // links sent before this version
});
test('edited or cut-off links are refused, and ordinary addresses are not links', () => {
  for (const bad of ['', '?r=', '?r=score', '?r=score-99-1-1', '?r=score-<b>-1-1', '?r=year-2026-5-60-52-1', '?r=hello-1', '?r=score--1-2-3']) assert.equal(readFriend(bad).kind, 'broken', bad);
  assert.equal(readFriend('?r=score-12-2-3').top, null); // a personal record is not a problem
  assert.equal(oldLink(''), null); assert.equal(oldLink('#queue-h'), null);
});
test('the friend page can’t reach anyone’s data', async () => {
  const { readFile } = await import('node:fs/promises'), read = (f) => readFile(new URL(`../public/${f}`, import.meta.url), 'utf8');
  assert.doesNotMatch(await read('friend.html'), /console\.js|auth\/login/);
  assert.doesNotMatch(await read('friend-page.js') + await read('friend.js') + await read('audit.js'), /fetch\(|localStorage|sessionStorage/);
});
test('the stylesheet avoids colors older iPhones can’t read', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.doesNotMatch(await readFile(new URL('../public/style.css', import.meta.url), 'utf8'), /light-dark\([^)]/);
});

test('a chest focus is not a ticket when pulling gets its share', () => {
  const plan = (push, pull) => at(run(...[2, 9, 16, 23].map((d) => wo(d, [['bp', sets(push, 80, 5)], ...(pull ? [['rw', sets(pull, 60, 8)]] : [])]))), 'SOC-013')?.severity;
  assert.deepEqual([plan(30, 6), plan(10, 6), plan(15, 3), plan(5, 3), plan(15, 1), plan(15, 0)], [undefined, undefined, 'low', undefined, 'medium', 'medium']);
});
