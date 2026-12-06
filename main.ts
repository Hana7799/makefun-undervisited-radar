// Undervisited Radar: rank under-25k-visit games likeliest to pass 100k in
// 30 days. Offline, deterministic, no deps (Node 22). Spike-cleaned growth,
// level, staying power and consistency -> decaying-growth projection +
// logistic P(breakout), LOO-validated on 12 practice snapshots, bagged
// weights. Drift sets list length: nothing 0, quiet 3, normal 6, viral 10.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x)), log1 = (x) => Math.log(x + 1);
function median(xs) {
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return !s.length ? 0 : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
// Drop spikes (>4x baseline + tail); Theil-Sen log-growth, level, volatility.
function summarize(g) {
  const d = g.daily_visits || [], spike = new Array(d.length).fill(false);
  for (let i = 0; i < d.length; i++) {
    const prev = d.slice(Math.max(0, i - 7), i).filter((x) => x > 0);
    if (prev.length >= 3 && d[i] > 300 && d[i] > 4 * median(prev))
      for (let j = i; j < d.length && d[j] > 2.2 * median(prev); j++) spike[j] = true;
  }
  const clean = d.map((v, i) => [i, v]).filter(([i, v]) => v > 0 && !spike[i]);
  const slope = (pts) => {
    const s = [];
    for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++)
      s.push((log1(pts[b][1]) - log1(pts[a][1])) / (pts[b][0] - pts[a][0]));
    return s.length ? median(s) : 0;
  };
  const ts = slope(clean), recent = clean.filter((p) => p[0] >= d.length - 7);
  let lvl = 0;
  if (clean.length) {
    const last = clean.slice(-3), avg = (f) => last.reduce((s, p) => s + f(p), 0) / last.length;
    lvl = Math.max(0, Math.exp(avg((p) => log1(p[1]))
      + clamp(ts, -0.1, 0.25) * (d.length - 1 - avg((p) => p[0]))) - 1);
  }
  const diffs = [];
  for (let i = 1; i < d.length; i++)
    if (d[i] > 0 && d[i - 1] > 0) diffs.push(Math.abs(log1(d[i]) - log1(d[i - 1])));
  const vol = diffs.length ? diffs.reduce((s, x) => s + x, 0) / diffs.length : 0;
  return { ts, ts7: recent.length >= 2 ? slope(recent) : ts, lvl, vol, spike: spike.some(Boolean) };
}
const MF = -3.062, SF = 0.568, MS = 2.46, SS = 0.62; // staying-power standardization
const W = [-3.279, 1.492, 1.033, -0.4, 0.556, -0.013, 0.326, 1.531, -0.789, -0.725, -0.957, -0.31, 2.651, 0.59, -0.299, -0.494, 0.295, 0.165, 0.592, -0.514, -0.669, -0.287, -0.433, -0.355];
function probability(g, s, drift) {
  const v = g.visits || 0, age = Math.max(1, g.days_since_release || 1);
  const fav = (g.favorites || 0) / Math.max(v, 1), sess = Math.max(g.avg_session_min || 10, 0.1);
  const stay = ((Math.log(fav + 0.002) - MF) / SF + (Math.log(sess) - MS) / SS) / 2;
  const ts = clamp(s.ts, -0.08, 0.28), ts7 = clamp(s.ts7, -0.08, 0.28), logLvl = Math.log((s.lvl + 20) / 300);
  const band = (a, b) => +(age >= a && age <= b), age1 = +(age === 1), age25 = band(2, 5);
  // 30-day projection: decaying growth, slower decay for higher stay.
  const tau = Math.exp(1.6 + 1.1 * clamp(stay, -2, 2)), growth = age === 1 ? drift : clamp(s.ts, -0.08, 0.3);
  let mult = 0, cum = 0;
  for (let t = 0; t < 30; t++) { cum += growth * Math.exp(-t / tau); mult += Math.exp(Math.min(cum, 8)); }
  const proj = Math.log((v + s.lvl * mult) / 100000);
  const x = [1, logLvl, ts * 10, (ts7 - ts) * 10, stay, ts * 10 * stay, Math.log(age / 20), age1,
    age25, band(6, 13), +(age > 60), +s.spike, drift * 10, age1 * drift * 10, (age1 + age25) * logLvl,
    v / 25000, Math.max(0, 0.05 - ts) * 10 * stay, Math.max(0, ts - 0.1) * 10, proj, proj * stay,
    +(age > 90), band(61, 90), s.vol * 2, stay * stay];
  return 1 / (1 + Math.exp(-x.reduce((z, xi, i) => z + W[i] * xi, 0)));
}
function rank(snapshot) {
  const games = snapshot.games || [], sums = games.map(summarize);
  // Drift = median growth of established games (centers -0.025/-0.009/0/+0.025).
  const drift = median(games.flatMap((g, i) => g.visits >= 25000
    && (g.days_since_release || 0) >= 14 ? [sums[i].ts] : []));
  const k = drift < -0.017 ? 0 : drift < -0.002 ? 3 : drift < 0.013 ? 6 : 10;
  if (!k) return [];
  return games.flatMap((g, i) => g.visits < 25000 ? [{ id: g.id, p: probability(g, sums[i], drift) }] : [])
    .sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1)).slice(0, k).map((s) => s.id);
}
const inDir = process.env.MAKEFUN_INPUT_DIR || "/input", outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
let files = [];
try { files = readdirSync(inDir).filter((f) => f.endsWith(".in")).sort(); } catch { files = []; }
if (files.length) {
  mkdirSync(outDir, { recursive: true });
  for (const f of files) {
    const snap = JSON.parse(readFileSync(`${inDir}/${f}`, "utf8").replace(/^﻿/, ""));
    writeFileSync(`${outDir}/${f.replace(/\.in$/, ".out")}`, JSON.stringify({ ranked: rank(snap) }) + "\n");
  }
}
