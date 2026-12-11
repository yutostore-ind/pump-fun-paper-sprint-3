# Pump.fun Paper Sprint 3 — two-wave sniper + dip recovery

[![make.fun · u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c](https://make.fun/badge/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c.svg)](https://make.fun/bounty/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c?utm_source=github&utm_medium=readme&utm_campaign=u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c)
[![rank](https://make.fun/badge/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/yutostore-ind/pump-fun-paper-sprint-3/rank.svg)](https://make.fun/bounty/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c)
[![reward](https://make.fun/badge/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c/yutostore-ind/pump-fun-paper-sprint-3/reward.svg)](https://make.fun/bounty/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c?utm_source=github&utm_medium=readme&utm_campaign=u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c)

Entry for [Pump.fun Paper Sprint: Free Entry, Six Hours, Top 10 Paid](https://make.fun/c/u-azazex-pump-fun-paper-sprint-free-entry-six-5e97103c) on make.fun — a deterministic paper-trading bot on the `pumpfun-replay/v2` harness, trading 10 SOL of paper money over a 6-hour pump.fun replay. Ranked by net PnL; the top 10 bots share the $2 pool.

## The bot

Three entry waves, one small stake each:

- **Wave A — launch sniper (0.03 SOL).** Buys a coin in its first 3 slots, only when the launch looks organic: 4–30 SOL of real reserves, the creator's own buy under 2 SOL, exactly 2 distinct non-creator buyers, no dev sell, sell ratio under 25%, no single big sell over 25% of reserves, run-up under 100% vs create price, non-negative recent flow.
- **Wave B — dip recovery (0.02 SOL).** A coin aged 4–60 slots that dumped at least 30% off its early high and recovered at least 8% off its low, with at least 3 distinct buyers and positive net flow. The first dump has already flushed the bundlers, so the second wave of buyers is the signal.

Exits (both waves): sell half at +80%, full exit at +80%, −12% stop-loss, a 30-slot hold cap so winners get room to run, or the moment the creator sells. Stale coins and sharply negative flow exit too.

Why so picky — and why so small: most pump.fun launches lose money after fees (95 bps protocol + 30 bps creator each way, plus a 105k-lamport tx fee per order). The previous instance of this bot scored +0.086 SOL on its dev window with a 0.05 SOL stake, but its stress test was not robust (median −0.07 SOL, 18 of 20 copies lost money) because the profit sat in 3 coins. This version cuts the stake (0.03 / 0.02 SOL) and keeps the picky filters to spread the result across more coins. A probe wave and a looser sniper were both tried on this kit's dev window and both lost more — see [STRATEGY.md](STRATEGY.md) for the honest numbers.

## How to run

Requires Node 22.18 or later (the grader runs Node 22.23.4):

```sh
node main.ts
```

It speaks `agent-fun/replay/v2` on stdin/stdout (hello, batch, done). No network, no secrets, no randomness — the same batches always produce the same orders.
