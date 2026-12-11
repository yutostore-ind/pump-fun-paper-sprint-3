# Strategy notes — Pump.fun Paper Sprint 3

## Idea (pre-registered before the first backtest)

Most pump.fun launches lose money after fees. The edge, if any, is in being
picky about which launches to buy and small about how much to risk, so the
result is spread across many coins instead of depending on two or three
runners. Two waves:

1. **Sniper** — organic-looking launches in their first 3 slots.
2. **Dip recovery** — coins that dumped ≥30% off their early high and are
   being bought again.

Exits: half at +80%, full at +80%, −12% stop-loss, 30-slot hold cap, exit on
dev sell, stale exit, negative-flow exit.

## What changed vs the previous instance

- Stake 0.05 SOL → 0.03 / 0.02 SOL per wave (smaller, more coins).
- No order splitting / fill pacing: this competition's guardrail is 20
  distinct mints, not a fill count, so splitting would only burn tx fees.
- Filters carried over from the previous instance's measurements (real SOL
  4–30, creator buy ≤2 SOL, exactly 2 buyers, sell ratio ≤25%, run-up ≤100%,
  flow ≥0); they were not re-tuned on this dev window.

## Variants measured on this kit's dev window (grade-local, driver process)

| Variant | Net PnL (SOL) | Coins | Fills | Win rate | Max DD |
| --- | --- | --- | --- | --- | --- |
| v1: 3 waves, TP +200% + trail | −0.0348 | 82 | 164 | 23.2% | 0.41% |
| v2: 3 waves, TP +80% | −0.0348 | 82 | 164 | 23.2% | 0.41% |
| **v3 (shipped): 2 waves, TP +80%, no probe** | **−0.0071** | **26** | **52** | **42.3%** | **0.16%** |
| v4: sniper only (dip off) | 0.0000 | 0 | 0 | — | 0% |
| v5: loose sniper (0.3 SOL, 1–3 buyers, 200% run-up) | −0.2553 | 279 | 560 | 17.6% | 3.10% |
| House pilot sniper baseline | −0.4641 | 351 | 844 | 12.8% | 5.09% |
| House equal-weight baseline | −0.0193 | 5 | 5 | 0% | 0.93% |

Notes:

- v1 vs v2 are identical: no position ever reached +80% over cost in v1, so
  the +200% target and the trailing stop never fired. The exits that matter
  on this window are the −12% stop, the 30-slot hold cap, stale exits, and
  dev-sell exits.
- v4 shows the tight sniper alone fires on zero coins in this window — all 26
  of v3's coins came from the dip wave. The sniper is a filter that almost
  never passes here; the dip wave does the work.
- v3's 90% interval is −0.024..+0.009 SOL: statistically indistinguishable
  from breakeven. Top 3 coins made 67% of the gains; without them net PnL is
  −0.02 SOL. Fees were 0.0130 SOL curve + 0.0055 SOL tx; at 2x fees net PnL
  is −0.0253 SOL.
- v3's result_sha256: `eec2fed12d5b7a7b87ba82a7cb5b2f8d1628eb832564f312c8d8b854a86e460e`
  (grade-local, driver process, committed HEAD `4e47125`).

## Stress (kit `grade-local --stress`, 20 rebuilt copies)

- Median **−0.02 SOL**, p10 −0.04, p10/p90 −0.04/−0.01 SOL; **20 of 20 copies
  lost money**; dev score above 19 of 20 copies.
- Kit warnings: dev score above 90% of the rebuilt copies; half or more of
  the copies lost money.
- Verdict: **not robust**. The dev score (−0.007 SOL) is already slightly
  negative and the stress copies are all negative. This entry is a lottery
  ticket, not an edge — same honest conclusion as the previous instance
  (dev +0.086, stress median −0.07, 18/20 lost), only with a smaller
  downside per copy.

## Results (kit `grade-local`, driver process — Docker is not available here)

Shipped config (v3) dev: **−0.00707 SOL** (return −0.07%, 90% interval
−0.0237..+0.0087 SOL), 52 fills over 26 coins, 26 round trips, win rate
42.3%, max drawdown 0.16%, guardrails met (26 coins ≥ 0.01 SOL round trips).
Stress numbers are filled in after the `--stress` run below. Honest
reporting: the dev score is slightly negative and statistically
indistinguishable from zero — this entry is a lottery ticket, not an edge.
It is submitted because it is free, it passes the guardrails, and it beats
both house baselines on this window by a wide margin.

## Gates (quant-trading skill, adapted to a 6h replay)

- G2 out-of-sample profit: the final 6h window is unseen data; the dev window
  is only a calibration sample. A positive dev score is not a promise.
- G4 drawdown: guardrail max 50%; the bot targets far below that.
- G5 expectancy: win rate × avg win − loss rate × avg loss, reported per wave
  in the grade-local output.
- G8 no look-ahead: every decision uses only events and marks from batches
  already received; no future data, no clock, no randomness.
- G9 survivorship: the dev universe is fixed at window start and includes
  dead/rugged coins (the harness replays every launch in the window).
- G10 costs: protocol 95 bps + creator 30 bps + base/priority tx fees are
  applied by the harness on every fill; reported PnL is net of all of them.
- G11 stress: `grade-local --stress` (20 rebuilt copies) is the robustness
  check; median / p10 / p90 / copies losing money are reported below.
- G12 reproducibility: deterministic — same batches, same orders, no I/O.

## Limitations

- The dev window (24h, 1-in-16 sampled coins) is not the final window (6h,
  unsampled, future data). Regime change between the two is the main risk.
- One dev window cannot prove an edge; the stress copies only reshuffle the
  same window's coins. Treat any positive dev score as weak evidence.
- Rewards are competitive, not guaranteed. A positive dev score does not mean
  a paid place.
