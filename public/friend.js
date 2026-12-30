// Shared links, like /friend?r=score-17-2-14. They open friend.html, a page of its own that never asks Hevy or our server
// for anybody's data. It used to be one page with the results after a #, but some chat apps drop that part of a link.
// Only numbers are accepted, and every word on the page is ours: a made-up link can't put text here.
import { grade, RULES } from './engine.js';
import { RESULT } from './audit.js';

const RISKY = RULES.filter((r) => !['SOC-003', 'SOC-017', 'SOC-018'].includes(r.id)); // good news is never the top problem
export const scoreLink = (result, open) => `/friend?r=score-${result.score.value * 2}-${open.length}-${open[0] ? Number(open[0].id.slice(4)) : 0}`;
export const yearLink = (r) => `/friend?r=year-${r.id === 'all' ? 0 : r.id}-${r.workouts}-${r.weeks.on}-${r.weeks.of}-${r.streak}`;
// Links from the first version kept their numbers after a #.
export function oldLink(hash) {
  if (!hash.startsWith('#friend')) return null;
  const q = new URLSearchParams(hash.slice(1)), kind = q.get('friend');
  return `/friend?r=${encodeURIComponent([kind, ...(kind === 'year' ? ['y', 'w', 'on', 'of', 'b'] : ['s', 'n', 't']).map((k) => q.get(k) ?? 0)].join('-'))}`;
}

// { kind: 'broken' }: a link that got cut off or edited.
export function readFriend(search) {
  const [kind, ...parts] = (new URLSearchParams(search).get('r') ?? '').split('-'), broken = { kind: 'broken' };
  if (!parts.length || !parts.every((x) => /^\d{1,6}$/.test(x))) return broken;
  const v = parts.map(Number);
  if (kind === 'score' && v.length === 3) {
    const [s, open, t] = v, rule = RISKY.find((r) => Number(r.id.slice(4)) === t);
    return s < 2 || s > 20 || open > 40 ? broken : { kind, score: grade(s / 2), open, top: open && rule ? { topic: rule.topic, name: rule.name } : null };
  }
  if (kind === 'year' && v.length === 5) {
    const [y, workouts, on, of, streak] = v, up = on / of;
    if (y > 2100 || (y && y < 1990) || !workouts || !on || !streak || on > of || streak > of + 1) return broken;
    return { kind, year: y || null, workouts, on, of, streak, result: up >= 0.9 ? 'honors' : up >= 0.7 ? 'passed' : up >= 0.45 ? 'findings' : 'failed' };
  }
  return broken;
}

export function drawFriend(box, f, h) {
  const go = h('a', { className: 'button', href: '/', textContent: 'See my own score' });
  const stats = (...list) => h('dl', { className: 'pair four' }, ...list.map(([k, v]) => h('div', {}, h('dt', { textContent: k }), h('dd', { textContent: v }))));
  const card = (level, meta, big, word, ...rest) => {
    const stamp = h('p', { className: 'stamp big', textContent: word }); stamp.dataset.level = level;
    return h('article', { className: 'audit' }, h('div', { className: 'audit-head' }, h('div', {}, h('p', { className: 'meta', textContent: meta }), h('h2', { textContent: big })), stamp), ...rest);
  };
  if (f.kind === 'broken') return box.replaceChildren(h('h1', { className: 'h1', textContent: 'This link is damaged.' }), h('p', { className: 'lede', textContent: 'Part of it went missing on the way. Ask your friend to send it again.' }), h('div', { className: 'row left' }, go));
  box.replaceChildren(
    h('h1', { className: 'h1', textContent: f.kind === 'score' ? 'Your friend wants to be beaten.' : 'Your friend’s audit is in.' }),
    h('p', { className: 'lede', textContent: 'These are your friend’s results. None of yours are on this page, and they can’t see yours unless you send them.' }),
    f.kind === 'score'
      ? card(f.score.level, 'Your friend’s security score', `${f.score.value}/10`, f.score.word,
        h('p', { className: 'lede', textContent: `${f.open === 1 ? '1 open ticket' : `${f.open || 'No'} open tickets`}.` }),
        f.top ? h('p', { className: 'plain' }, h('strong', { textContent: 'Biggest problem: ' }), `${f.top.topic}. Security alert: ${f.top.name.toLowerCase()}.`) : null)
      : card(RESULT[f.result].level, f.year ? 'Your friend’s annual security audit' : 'Your friend’s lifetime security audit', f.year ?? 'All time', RESULT[f.result].word,
        stats(['Workouts', f.workouts.toLocaleString()], [`Weeks trained (${Math.round((f.on / f.of) * 100)}%)`, `${f.on} of ${f.of}`], ['Best streak', `${f.streak} ${f.streak === 1 ? 'week' : 'weeks'}`])),
    h('div', { className: 'row left friend-go' }, go));
}
