# 📡 Undervisited Radar

**Fitted, leave-one-out-validated, week-kind-gated ranker** for the
under-25,000-visit Roblox games most likely to pass 100,000 visits within
30 days — with empty-list discipline when nothing is going to break out.

![license](https://img.shields.io/badge/license-MIT-green)
![node](https://img.shields.io/badge/node-22-brightgreen)
![make.fun](https://img.shields.io/badge/make.fun-bounty-blue)
![grade-local](https://img.shields.io/badge/grade--local-92%2F100-brightgreen)
![LOO](https://img.shields.io/badge/LOO%20mean-0.745-blue)

One snapshot in (daily visits, favorites, session length, age per game),
a ranked pick list out. Offline, deterministic, zero dependencies — one
file, `main.ts`, run by Node 22.

## KPI strip

| grade-local | cases passed | LOO mean | nothing weeks | runtime vs cap | size / deps |
|---|---|---|---|---|---|
| **92/100** | **12/13** | **0.745** | **3/3 perfect** | ~0.3–0.5 s vs 2 s | 6,551 B / 0 |

## Validation evidence

Final program on the 13 public examples (kit checker, dev phase, process
driver; bar 0.4, ex1 bar 1):

| case | week | breakouts | picks | score |
|------|------|----------:|------:|------:|
| ex1 | example | 1 | 1 | 1.000 |
| p01 | quiet | 2 | 3 | 0.235 ✗ |
| p02 | quiet | 2 | 3 | 0.765 |
| p03 | quiet | 3 | 3 | 0.765 |
| p04 | normal | 5 | 6 | 0.584 |
| p05 | normal | 4 | 6 | 0.611 |
| p06 | normal | 7 | 6 | 0.491 |
| p07 | viral | 15 | 10 | 0.795 |
| p08 | viral | 14 | 10 | 0.931 |
| p09 | viral | 16 | 10 | 0.852 |
| p10 | nothing | 0 | 0 | 1.000 |
| p11 | nothing | 0 | 0 | 1.000 |
| p12 | nothing | 0 | 0 | 1.000 |

Per-week-type means: quiet **0.588**, normal **0.562**, viral **0.859**,
nothing **1.000**. Practice mean (p01–p12) **0.752**; including ex1,
**0.771**.

**Leave-one-snapshot-out (LOO).** The honest generalization estimate:
refit on 11 practice snapshots, score the held-out week, same
list-length policy — mean **0.745** across the 12 practice weeks. The
shipped weights were fitted on the 12 public practice snapshots and
chosen by this LOO validation, so the practice scores above are not the
claim; the LOO mean is.

**Named failure.** p01 (quiet week, 2 breakouts, score 0.235) is the one
case the checker rejects. Quiet weeks are the hardest kind: few
breakouts to find, and some of them are flat games that only start
rising after the snapshot — unforeseeable from one snapshot. Viral and
nothing weeks are the most reliable.

## Week-kind gating & spike discipline

The week kind is read off **platform drift** — the median growth of
established (≥25k-visit) games — which separates the kinds cleanly in
practice. List length follows the kind, because wrong picks dilute the
score once the list outgrows the breakout count:

| week kind | platform drift (per day) | picks |
|---|---|---:|
| nothing | ≈ −0.025 | **0** |
| quiet | ≈ −0.009 | 3 |
| normal | ≈ 0 | 6 |
| viral | ≈ +0.025 | 10 |

- **Empty-list discipline.** On a nothing week the only passing answer
  is an empty list; the program returns one (3/3 perfect).
- **Spike traps excluded.** One-day jumps over 4× the recent baseline,
  plus the decaying tail after them, are detected and removed before
  growth is measured — in practice, spike-carried games essentially
  never break out, so they never earn a pick on spike momentum alone.

## Method

1. **Robust growth & level per game.** Spikes (above) are excluded;
   growth is the Theil–Sen slope of log daily visits on the clean days,
   level is the geometric mean of the last clean days extrapolated to
   the snapshot day.
2. **Staying power.** Favorites share and average session length are
   combined into one standardized score. Among growing games it
   strongly predicts how long growth persists (top vs bottom tercile:
   ≈5× the breakout rate).
3. **Decaying-growth projection.** Growth is projected 30 days forward
   with an exponentially decaying growth rate whose time constant grows
   with staying power; the projected total is compared against the
   100k bar.
4. **Breakout probability.** A regularized logistic model over level,
   growth (overall and recent), staying power, age band, spike flag,
   platform drift and the projection — fitted and LOO-validated as
   described above.
5. **Week-kind gating.** Platform drift sets the week kind and the
   list length (table above); picks are the top-P(breakout) eligible
   games, likeliest first.

## Integrity

- **Offline** — no network access, ever.
- **Deterministic** — byte-identical output across reruns.
- **Eligible-only output** — sub-25k-visit games only, at most 10
  picks, likeliest first.
- **Zero dependencies** — one file, `main.ts` (6,551 bytes), Node 22.
- **Runtime** ~0.3–0.5 s per case against the 2 s cap.
- **Checksum** — `main.ts` sha256
  `98af13e3856cdbffcec36540b01f253b055423ab87d35ff3dfa81f435cd0a135`.

## Run

```sh
# Grader layout: reads $MAKEFUN_INPUT_DIR/<id>.in (default /input),
# writes $MAKEFUN_OUTPUT_DIR/<id>.out (default /output)
node main.ts

# Manual fallback: snapshot JSON on stdin, answer on stdout
node main.ts < snapshot.in
```

Output is `{"ranked": ["g123", ...]}`.

## License

MIT — see [LICENSE](LICENSE).
