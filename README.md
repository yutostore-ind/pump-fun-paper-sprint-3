# Pump.fun Paper Sprint 3 — three-wave sniper + dip recovery + probe

[![make.fun · u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c](https://make.fun/badge/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c.svg)](https://make.fun/bounty/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c?utm_source=github&utm_medium=readme&utm_campaign=u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c)
[![rank](https://make.fun/badge/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/yutostore-ind/pump-fun-paper-sprint-3/rank.svg)](https://make.fun/bounty/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c)
[![reward](https://make.fun/badge/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/yutostore-ind/pump-fun-paper-sprint-3/reward.svg)](https://make.fun/bounty/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c?utm_source=github&utm_medium=readme&utm_campaign=u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c)

Entry for [Pump.fun Paper Sprint: Free Entry, Six Hours, Top 10 Paid](https://make.fun/c/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c) on make.fun — a deterministic paper-trading bot on the `pumpfun-replay/v2` harness, trading 10 SOL of paper money over a 6-hour pump.fun replay. Ranked by net PnL; the top 10 bots share the $2 pool.

## The bot

Three entry waves, one small stake each:

- **Wave A — launch sniper (0.03 SOL).** Buys a coin in its first 3 slots, only when the launch looks organic: 4–30 SOL of real reserves, the creator's own buy under 2 SOL, exactly 2 distinct non-creator buyers, no dev sell, sell ratio under 25%, no single big sell over 25% of reserves, run-up under 100% vs create price, non-negative recent flow.
- **Wave B — dip recovery (0.02 SOL).** A coin aged 4–60 slots that dumped at least 30% off its early high and recovered at least 8% off its low, with at least 3 distinct buyers and positive net flow. The first dump has already flushed the bundlers, so the second wave of buyers is the signal.
- **Wave C — probe (0.01 SOL).** A tiny stake on coins up to 120 slots old with deep reserves (10+ SOL), at least 5 distinct buyers, and strong live buying pressure (0.1+ SOL net flow in the last 10 slots). It keeps the run above the 20-coin round-trip guardrail when the main waves go quiet.

Exits (all waves): sell half at +80%, full exit at +200% with a trailing stop once up 100% (20% give-back), −12% stop-loss, a 30-slot hold cap (15 for probes) so winners get room to run, or the moment the creator sells. Stale coins and sharply negative flow exit too.

Why so picky — and why so small: most pump.fun launches lose money after fees (95 bps protocol + 30 bps creator each way, plus a 105k-lamport tx fee per order). The previous instance of this bot scored +0.086 SOL on the dev window with a 0.05 SOL stake, but its stress test was not robust (median −0.07 SOL, 18 of 20 copies lost money) because the profit sat in 3 coins. This version cuts the stake (0.03 / 0.02 / 0.01 SOL) and lets winners run further (+200% full exit with a trailing stop instead of +80%) to spread the result across more coins. Honest numbers — dev and stress — are in [STRATEGY.md](STRATEGY.md).

## How to run

Requires Node 22.18 or later (the grader runs Node 22.23.4):

```sh
node main.ts
```

It speaks `agent-fun/replay/v2` on stdin/stdout (hello, batch, done). No network, no secrets, no randomness — the same batches always produce the same orders.
