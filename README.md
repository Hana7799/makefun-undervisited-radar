# 📡 Undervisited Radar

![license](https://img.shields.io/badge/license-MIT-green)
![node](https://img.shields.io/badge/node-22-brightgreen)
![make.fun](https://img.shields.io/badge/make.fun-bounty-blue)

Ranks the under-25,000-visit games most likely to pass 100,000 visits within
30 days, from one snapshot of daily visits, favorites, session length and
age. Offline, deterministic, zero dependencies — one file, `main.ts`, run by
Node 22.

## How it works

1. **Robust growth & level per game.** One-day spikes (a jump over 4× the
   recent baseline, plus the decaying tail after it) are detected and
   excluded — in the practice data spike-carried games essentially never
   break out. Growth is the Theil–Sen slope of log daily visits on the clean
   days; level is the geometric mean of the last clean days, extrapolated to
   the snapshot day.
2. **Staying power.** Favorites share and average session length are combined
   into one standardized score. Among growing games it strongly predicts how
   long growth persists (top vs bottom tercile: ~5× the breakout rate).
3. **Decaying-growth projection.** Growth is projected 30 days forward with
   an exponentially decaying growth rate whose time constant grows with
   staying power; the projected total is compared against the 100k bar.
4. **Breakout probability.** A regularized logistic model over level, growth
   (overall and recent), staying power, age band, spike flag, platform drift
   and the projection. Weights were fitted on the 12 public practice
   snapshots and chosen by leave-one-snapshot-out validation.
5. **Week kind from platform drift.** The median growth of established
   (≥25k-visit) games separates the week kinds cleanly in practice
   (nothing ≈ −0.025/day, quiet ≈ −0.009, normal ≈ 0, viral ≈ +0.025).
   List length follows the kind — **nothing: 0 picks** (the only passing
   answer), **quiet: 3, normal: 6, viral: 10** — because wrong picks dilute
   the score once the list outgrows the breakout count.

## Run

```sh
# Grader layout: reads $MAKEFUN_INPUT_DIR/<id>.in (default /input),
# writes $MAKEFUN_OUTPUT_DIR/<id>.out (default /output)
node main.ts

# Manual fallback: snapshot JSON on stdin, answer on stdout
node main.ts < snapshot.in
```

Output is `{"ranked": ["g123", ...]}`, likeliest breakout first, eligible
games only, at most 10. Runs in well under the 2 s per-case cap and is
byte-identical across reruns.

## Practice results

Final program on the 13 public examples (kit checker, bar 0.4; ex1 bar 1):

| case | week | breakouts | picks | score |
|------|------|----------:|------:|------:|
| ex1 | example | 1 | 1 | 1.000 |
| p01 | quiet | 2 | 3 | 0.235 |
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

12 of 13 pass. Honest generalization estimate: leave-one-snapshot-out
(refit on 11, score the held-out week) averages **0.745** across the 12
practice weeks with the same list-length policy — viral and nothing weeks
are the most reliable, quiet weeks the hardest (few breakouts, and some are
flat games that only start rising after the snapshot).

## License

MIT — see [LICENSE](LICENSE).
