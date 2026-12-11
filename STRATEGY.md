# Strategy notes — Pump.fun Paper Sprint 3

## Idea (pre-registered before the first backtest)

Most pump.fun launches lose money after fees. The edge, if any, is in being
picky about which launches to buy and small about how much to risk, so the
result is spread across many coins instead of depending on two or three
runners. Three waves:

1. **Sniper** — organic-looking launches in their first 3 slots.
2. **Dip recovery** — coins that dumped ≥30% off their early high and are
   being bought again.
3. **Probe** — tiny stakes on coins with strong live buying pressure, to keep
   the run above the 20-coin round-trip guardrail.

Exits: half at +80%, full at +200% with a trailing stop (armed +100%, 20%
give-back), −12% stop-loss, 30-slot hold cap (15 for probes), exit on dev
sell, stale exit, negative-flow exit.

## What changed vs the previous instance

- Stake 0.05 SOL → 0.03 / 0.02 / 0.01 SOL per wave (smaller, more coins).
- Full take-profit +80% → +200% with a trailing stop (winners run further).
- New probe wave (0.01 SOL) as a guardrail safety net.
- No order splitting / fill pacing: this competition's guardrail is 20
  distinct mints, not a fill count, so splitting would only burn tx fees.
- Filters carried over from the previous instance's measurements (real SOL
  4–30, creator buy ≤2 SOL, exactly 2 buyers, sell ratio ≤25%, run-up ≤100%,
  flow ≥0); they were not re-tuned on this dev window.

## Results (kit `grade-local`, driver process — Docker is not available here)

Dev and stress numbers are filled in after the runs below. Honest reporting:
if the stress median is negative or most copies lose money, the strategy is
not robust and the entry is a lottery ticket, not an edge.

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
