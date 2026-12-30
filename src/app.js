// Request in, Response out. The same handler runs on Cloudflare Workers and on Node.
// It holds no database: tokens live encrypted in the lifter's own cookie, and workouts pass straight through.

import { LIFTS, records } from '../public/engine.js';

const WEB = 'https://hevy.com', API = 'https://api.hevyapp.com';
const SESSION = '__Host-soc', STATE = '__Host-soc-state';
const KEEP_DAYS = 180, MAX_PAGES = 30, TEMPLATE_PAGES = 10, MAX_HISTORY = 6, // under Cloudflare's 50 requests per visit
  SESSION_AGE = 60 * 60 * 24 * 60;
const enc = new TextEncoder(), dec = new TextDecoder();

const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function aesKey(secret) {
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function seal(data, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(JSON.stringify(data)));
  return `${b64(iv)}.${b64(new Uint8Array(ct))}`;
}
export async function unseal(value, secret) {
  try {
    const [iv, ct] = value.split('.').map(unb64);
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aesKey(secret), ct)));
  } catch { return null; }
}

const cookie = (name, value, age) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
const readCookie = (req, name) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
const json = (data, status = 200, cookies = []) => {
  const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  cookies.forEach((c) => h.append('set-cookie', c));
  return new Response(JSON.stringify(data), { status, headers: h });
};
const redirect = (to, cookies = []) => {
  const h = new Headers({ location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  cookies.forEach((c) => h.append('set-cookie', c));
  return new Response(null, { status: 302, headers: h });
};

class HevyError extends Error { constructor(status) { super(`Hevy answered ${status}`); this.status = status; } }

async function token(env, params) {
  const res = await fetch(`${env.HEVY_WEB ?? WEB}/api/token`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: env.HEVY_CLIENT_ID, client_secret: env.HEVY_CLIENT_SECRET }),
  });
  if (!res.ok) throw new HevyError(res.status);
  return res.json();
}
const sessionFrom = (t, old = {}) => ({
  a: t.access_token, r: t.refresh_token, x: Date.now() + (t.expires_in ?? 3600) * 1000, u: t.username ?? old.u ?? 'lifter',
});
async function sessionCookie(s, env) {
  const sealed = await seal(s, env.SESSION_SECRET);
  // Browsers drop cookies over 4 KB. Without the refresh token the lifter simply signs in again after an hour.
  return cookie(SESSION, sealed.length < 3900 ? sealed : await seal({ ...s, r: null }, env.SESSION_SECRET), SESSION_AGE);
}

async function get(env, path, access) {
  const res = await fetch(`${env.HEVY_API ?? API}${path}`, { headers: { authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new HevyError(res.status);
  return res.json();
}

// Only the fields the rules read. Notes, descriptions, photos and body data never reach the browser from here.
const trim = (w) => ({
  id: w.id, title: w.title, start_time: w.start_time, end_time: w.end_time, created_at: w.created_at,
  exercises: (w.exercises ?? []).map((e) => ({
    title: e.title, exercise_template_id: e.exercise_template_id,
    sets: (e.sets ?? []).map((s) => ({ type: s.type, weight_kg: s.weight_kg, reps: s.reps, rpe: s.rpe })),
  })),
});

async function allTemplates(env, access) {
  const page = (n) => get(env, `/v1/exercise_templates?page=${n}&pageSize=100`, access);
  const first = await page(1), more = Math.min(first.page_count ?? 1, TEMPLATE_PAGES) - 1;
  const rest = await Promise.all(Array.from({ length: Math.max(0, more) }, (_, i) => page(i + 2)));
  return [first, ...rest].flatMap((b) => b.exercise_templates ?? []);
}
const muscles = (t) => ({ type: t.type, primary_muscle_group: t.primary_muscle_group, secondary_muscle_groups: t.secondary_muscle_groups });

// The whole log, for Year in review. The page asks for it 100 workouts at a time, when that tab is opened or when badges are first counted.
async function history(env, access, from) {
  const page = async (n) => {
    try { return await get(env, `/v1/workouts?page=${n}&pageSize=10`, access); } catch (e) { if (e.status === 404) return {}; throw e; }
  };
  const first = await page(from), pages = Math.min(first.page_count ?? 1, 500), last = Math.min(from + 9, pages);
  const rest = await Promise.all(Array.from({ length: Math.max(0, last - from) }, (_, i) => page(from + 1 + i)));
  return { workouts: [first, ...rest].flatMap((b) => b.workouts ?? []).map(trim), next: last < pages ? last + 1 : null };
}
async function library(env, access) {
  return { templates: Object.fromEntries((await allTemplates(env, access)).map((t) => [t.id, muscles(t)])) };
}

export async function collect(env, access, now = Date.now()) {
  const oldest = now - KEEP_DAYS * 864e5, workouts = new Map();
  let truncated = false;
  for (let page = 1; ; page++) {
    let body;
    try { body = await get(env, `/v1/workouts?page=${page}&pageSize=10`, access); } catch (e) {
      if (e.status === 404) break; // an empty account, or one page past the end
      throw e;
    }
    const list = body.workouts ?? [];
    for (const w of list) if (Date.parse(w.start_time) >= oldest) workouts.set(w.id, trim(w));
    const done = !list.length || page >= (body.page_count ?? 1) || list.every((w) => Date.parse(w.start_time) < oldest);
    if (done) break;
    if (page >= MAX_PAGES) { truncated = true; break; }
  }
  const wanted = new Set([...workouts.values()].flatMap((w) => w.exercises.map((e) => e.exercise_template_id)));
  if (!workouts.size) return { workouts: [], templates: {}, truncated, records: {} };
  const templates = {}, big = [];
  try {
    for (const t of await allTemplates(env, access)) {
      const lift = LIFTS.find((l) => l.match.test(t.title ?? ''));
      if (lift) big.push({ id: t.id, lift: lift.id });
      if (wanted.has(t.id)) templates[t.id] = muscles(t);
    }
  } catch (e) {
    if (e.status === 401 || e.status === 429) throw e; // otherwise the engine falls back to exercise names
  }
  return { workouts: [...workouts.values()], templates, truncated, records: await bests(env, access, big, wanted) };
}
// All-time bests on the big lifts, from Hevy's full history of each one. Only the best sets are passed on.
// Exercises used lately go first, and a lift that can't be read is simply left out.
async function bests(env, access, big, recent) {
  const picks = big.sort((a, b) => recent.has(b.id) - recent.has(a.id)).slice(0, MAX_HISTORY);
  const sets = await Promise.all(picks.map(async ({ id, lift }) => {
    try {
      const body = await get(env, `/v1/exercise_history/${encodeURIComponent(id)}`, access);
      return (body.exercise_history ?? []).map((s) => ({ lift, kg: s.weight_kg, reps: s.reps, type: s.set_type, at: Date.parse(s.workout_start_time) }));
    } catch { return []; }
  }));
  return records(sets.flat());
}

// Opens the lifter's session, renews it if needed, and runs `work` with their access token.
async function withSession(req, env, again, work) {
  let s = await unseal(readCookie(req, SESSION) ?? '', env.SESSION_SECRET);
  if (!s) return json({ error: 'signed_out' }, 401);
  const set = [];
  const refresh = async () => {
    if (!s.r) throw new HevyError(401);
    s = sessionFrom(await token(env, { grant_type: 'refresh_token', refresh_token: s.r }), s);
    set.splice(0, 1, await sessionCookie(s, env)); // refresh tokens work once, so the new one is always sent back
  };
  try {
    if (s.x < Date.now() + 60000) await refresh();
    let data;
    try { data = await work(s.a); } catch (e) {
      if (e.status !== 401 || set.length) throw e;
      await refresh();
      data = await work(s.a);
    }
    return json({ ...data, username: s.u }, 200, set);
  } catch (e) {
    // Refresh tokens work once. If two tabs refresh together, the slower one lands here while the faster one has just
    // saved a good cookie, so the page asks once more before anything is deleted.
    if ([400, 401, 403].includes(e.status)) return again ? json({ error: 'signed_out' }, 401, [cookie(SESSION, '', 0)]) : json({ error: 'try_again' }, 401);
    if (e.status === 429) return json({ error: 'rate_limited' }, 429, set);
    console.error('hevy request failed:', e.status ?? e.name); // status only: no tokens, no workout data
    return json({ error: 'hevy_unavailable' }, 502, set);
  }
}

export async function handle(req, env) {
  const url = new URL(req.url), base = env.APP_URL?.replace(/\/$/, '') ?? url.origin;
  const callback = `${base}/oauth/callback`, route = `${req.method} ${url.pathname}`;

  if (route === 'GET /auth/login') {
    if (!env.HEVY_CLIENT_ID || !env.HEVY_CLIENT_SECRET || !env.SESSION_SECRET) return redirect('/?notice=setup');
    const state = b64(crypto.getRandomValues(new Uint8Array(24)));
    const to = `${env.HEVY_WEB ?? WEB}/oauth/authorize?${new URLSearchParams({ client_id: env.HEVY_CLIENT_ID, redirect_uri: callback, state })}`;
    return redirect(to, [cookie(STATE, state, 600)]);
  }
  if (route === 'GET /oauth/callback') {
    const q = url.searchParams, clear = cookie(STATE, '', 0), state = readCookie(req, STATE);
    if (!state || q.get('state') !== state) return redirect('/?notice=state', [clear]);
    if (q.get('error') || !q.get('code')) return redirect('/?notice=declined', [clear]);
    try {
      const s = sessionFrom(await token(env, { grant_type: 'authorization_code', code: q.get('code') }));
      return redirect('/', [clear, await sessionCookie(s, env)]);
    } catch (e) {
      console.error('token exchange failed:', e.status ?? e.name);
      return redirect('/?notice=failed', [clear]);
    }
  }
  if (route === 'POST /auth/logout') {
    if (req.headers.get('origin') !== new URL(base).origin) return json({ error: 'bad_origin' }, 403);
    return json({ ok: true }, 200, [cookie(SESSION, '', 0)]);
  }
  const again = url.searchParams.has('again');
  if (route === 'GET /api/logs') return withSession(req, env, again, (access) => collect(env, access));
  if (route === 'GET /api/templates') return withSession(req, env, again, (access) => library(env, access));
  if (route === 'GET /api/history') {
    const from = Number(url.searchParams.get('page') ?? 1);
    if (!Number.isInteger(from) || from < 1 || from > 500) return json({ error: 'bad_page' }, 400);
    return withSession(req, env, again, (access) => history(env, access, from));
  }
  return null;
}
