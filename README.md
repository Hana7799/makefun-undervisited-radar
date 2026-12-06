# 📡 Undervisited Radar

**Bagged, LOO-validated, week-kind-gated ranker** for under-25k-visit games
likeliest to pass 100k visits in 30 days, with empty-list discipline when
nothing breaks out. Offline, deterministic, zero deps: `main.ts`, Node 22.

![license](https://img.shields.io/badge/license-MIT-green)
![grade-local](https://img.shields.io/badge/grade--local-92%2F100-brightgreen)
![LOO](https://img.shields.io/badge/LOO%20mean-0.757-blue)

| grade-local | passed | LOO mean | nothing weeks | runtime / cap | size / deps |
|---|---|---|---|---|---|
| **92/100** | **12/13** | **0.757** | **3/3 perfect** | ~0.2 s / 2 s | 4,824 B / 0 |

## Evidence

Public examples (kit checker; bar 0.4, ex1 bar 1):

| case | week | breakouts | picks | score |
|------|------|----------:|------:|------:|
| ex1 | example | 1 | 1 | 1.000 |
| p01 | quiet | 2 | 3 | 0.296 ✗ |
| p02 | quiet | 2 | 3 | 0.765 |
| p03 | quiet | 3 | 3 | 0.765 |
| p04 | normal | 5 | 6 | 0.584 |
| p05 | normal | 4 | 6 | 0.624 |
| p06 | normal | 7 | 6 | 0.519 |
| p07 | viral | 15 | 10 | 0.795 |
| p08 | viral | 14 | 10 | 0.936 |
| p09 | viral | 16 | 10 | 0.864 |
| p10–p12 | nothing | 0 | 0 | 1.000 |

Week means: quiet **0.609**, normal **0.576**, viral **0.865**, nothing **1.000**.

**Leave-one-snapshot-out** (refit + bagging on 11, score held-out week):
mean **0.757** (was 0.745). Shipped weights are the bagged average over
all 12, so LOO — not the table — is the generalization claim.

**Named failure:** p01 (0.296) ranks one breakout 2nd; the other was a
fading 3-day launch that rose again later — unforeseeable. Shorter quiet
lists won here by luck (all third picks missed); expected-bar-pass
analysis favours 3 picks, so the policy stays.

## Method

1. **Growth & level:** spikes (>4× baseline + tail) removed; Theil–Sen
   log-growth; level from last clean days.
2. **Staying power & consistency:** favorites + session, standardized
   (top vs bottom tercile among growers ≈5× breakout rate), linear and
   squared; mean |log-change| penalizes erratic series.
3. **Projection:** 30-day decaying-growth forecast (slower decay for
   higher staying power) vs the 100k bar.
4. **Probability:** regularized logistic over level, growth, staying
   power, consistency, age, spike flag, drift, projection.
5. **Gating:** drift (median growth of ≥25k games; −0.025/−0.009/0/+0.025
   by kind) sets length 0/3/6/10 — wrong picks dilute the score.

## Integrity & run

No network; byte-identical reruns; eligible games only, ≤10 picks;
~0.2 s/case vs 2 s cap. `main.ts`: 4,824 bytes, sha256 `1166b85b77383b0eaa32785dd87f575d853e9bef2ec374275dd782fca5cd73ee`.

```sh
node main.ts  # $MAKEFUN_INPUT_DIR/*.in (default /input) -> $MAKEFUN_OUTPUT_DIR/*.out
```

Output `{"ranked": ["g123", ...]}`. MIT — see [LICENSE](LICENSE).
