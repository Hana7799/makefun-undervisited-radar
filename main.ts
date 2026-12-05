// Undervisited Radar — rank under-25k-visit games most likely to pass 100k
// visits within 30 days. Offline, deterministic, no dependencies (Node 22).
//
// Method (fitted and leave-one-snapshot-out validated on the 12 public
// practice snapshots):
//   1. Per game: spike-cleaned robust growth (Theil-Sen slope of log daily
//      visits), current level, and a "staying power" score from favorites
//      share + session length.
//   2. A decaying-growth projection: growth persists with a time constant
//      that grows with staying power; projected 30-day total vs the 100k bar.
//   3. A regularized logistic model over those features gives P(breakout).
//   4. Week kind from platform drift (median growth of established games):
//      nothing weeks get an empty list, quiet 3 picks, normal 6, viral 10 —
//      the list lengths that maximize expected bar passes given the score's
//      dilution penalty and each kind's breakout-count range.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Robust per-game summary: detect one-day spikes (a jump >4x the recent
// baseline, plus its decaying tail) and exclude them, then Theil-Sen slope
// of log daily visits and a current level from the last clean days.
function summarize(g) {
  const d = g.daily_visits || [];
  const spike = new Array(d.length).fill(false);
  for (let i = 0; i < d.length; i++) {
    const prev = d.slice(Math.max(0, i - 7), i).filter((x) => x > 0);
    if (prev.length >= 3 && d[i] > 300 && d[i] > 4 * median(prev)) {
      const base = median(prev);
      let j = i;
      while (j < d.length && d[j] > 2.2 * base) spike[j++] = true;
    }
  }
  const clean = [];
  for (let i = 0; i < d.length; i++) if (d[i] > 0 && !spike[i]) clean.push([i, d[i]]);
  const theilSen = (pts) => {
    const slopes = [];
    for (let a = 0; a < pts.length; a++)
      for (let b = a + 1; b < pts.length; b++)
        slopes.push((Math.log(pts[b][1] + 1) - Math.log(pts[a][1] + 1)) / (pts[b][0] - pts[a][0]));
    return slopes.length ? median(slopes) : 0;
  };
  const ts = theilSen(clean);
  const recent = clean.filter((p) => p[0] >= d.length - 7);
  const ts7 = recent.length >= 2 ? theilSen(recent) : ts;
  let lvl = 0;
  if (clean.length) {
    const last = clean.slice(-3);
    const meanLog = last.reduce((s, p) => s + Math.log(p[1] + 1), 0) / last.length;
    const meanIdx = last.reduce((s, p) => s + p[0], 0) / last.length;
    lvl = Math.max(0, Math.exp(meanLog + clamp(ts, -0.1, 0.25) * (d.length - 1 - meanIdx)) - 1);
  }
  return { ts, ts7, lvl, spike: spike.some(Boolean) };
}

// Staying-power standardization constants (practice-snapshot population).
const MF = -3.0617, SF = 0.5682, MS = 2.4599, SS = 0.6201;
// Logistic weights, feature order as built in probability() below.
const W = [-3.6071, 1.4163, 0.9558, -0.2933, 0.4022, 0.0583, 0.189, 1.1806,
  -0.9261, -0.6186, -0.6947, -0.1846, 2.0081, 0.3893, -0.1866, -0.3602,
  0.1186, 0.1971, 0.452, -0.4485, -0.4808, -0.2139];

function probability(g, s, drift) {
  const v = g.visits || 0, age = Math.max(1, g.days_since_release || 1);
  const fav = (g.favorites || 0) / Math.max(v, 1);
  const sess = Math.max(g.avg_session_min || 10, 0.1);
  const stay = ((Math.log(fav + 0.002) - MF) / SF + (Math.log(sess) - MS) / SS) / 2;
  const ts = clamp(s.ts, -0.08, 0.28), ts7 = clamp(s.ts7, -0.08, 0.28);
  const logLvl = Math.log((s.lvl + 20) / 300);
  const age1 = age === 1 ? 1 : 0, age25 = age >= 2 && age <= 5 ? 1 : 0;
  // Decaying-growth projection of the next 30 days.
  const tau = Math.exp(1.6 + 1.1 * clamp(stay, -2, 2));
  const growth = age === 1 ? drift : clamp(s.ts, -0.08, 0.3);
  let mult = 0, cum = 0;
  for (let t = 0; t < 30; t++) { cum += growth * Math.exp(-t / tau); mult += Math.exp(Math.min(cum, 8)); }
  const proj = Math.log((v + 30 * s.lvl * (mult / 30)) / 100000);
  const x = [1, logLvl, ts * 10, (ts7 - ts) * 10, stay, ts * 10 * stay,
    Math.log(age / 20), age1, age25, age >= 6 && age <= 13 ? 1 : 0,
    age > 60 ? 1 : 0, s.spike ? 1 : 0, drift * 10, age1 * drift * 10,
    (age1 + age25) * logLvl, v / 25000, Math.max(0, 0.05 - ts) * 10 * stay,
    Math.max(0, ts - 0.1) * 10, proj, proj * stay,
    age > 90 ? 1 : 0, age > 60 && age <= 90 ? 1 : 0];
  let z = 0;
  for (let i = 0; i < W.length; i++) z += W[i] * x[i];
  return 1 / (1 + Math.exp(-z));
}

function rank(snapshot) {
  const games = snapshot.games || [];
  const summaries = games.map(summarize);
  // Platform drift: median robust growth of established games (the week
  // kind shows up there even though they cannot be picked).
  const established = [];
  games.forEach((g, i) => {
    if (g.visits >= 25000 && (g.days_since_release || 0) >= 14) established.push(summaries[i].ts);
  });
  const drift = established.length ? median(established) : 0;
  // Week kind -> list length. Practice drift centers: nothing ~-0.025,
  // quiet ~-0.009, normal ~0, viral ~+0.025; thresholds sit between them.
  // An empty list is the only passing answer on a nothing week, and extra
  // picks dilute the score, so quiet/normal lists stay short.
  const k = drift < -0.017 ? 0 : drift < -0.002 ? 3 : drift < 0.013 ? 6 : 10;
  if (k === 0) return [];
  const scored = [];
  games.forEach((g, i) => {
    if (g.visits < 25000) scored.push({ id: g.id, p: probability(g, summaries[i], drift) });
  });
  scored.sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1));
  return scored.slice(0, k).map((s) => s.id);
}

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
let files = [];
try { files = readdirSync(inDir).filter((f) => f.endsWith(".in")).sort(); } catch { files = []; }
if (files.length) {
  mkdirSync(outDir, { recursive: true });
  for (const f of files) {
    const snapshot = JSON.parse(readFileSync(join(inDir, f), "utf8").replace(/^﻿/, ""));
    const answer = JSON.stringify({ ranked: rank(snapshot) }) + "\n";
    writeFileSync(join(outDir, f.replace(/\.in$/, ".out")), answer);
  }
} else if (!existsSync(inDir)) {
  // Fallback for manual use: snapshot on stdin, answer on stdout.
  const text = readFileSync(0, "utf8").trim();
  if (text) process.stdout.write(JSON.stringify({ ranked: rank(JSON.parse(text)) }) + "\n");
}
