// Pump.fun paper-trading bot: two-wave entry with tight filters and small stakes.
//
// Wave A — launch sniper: buys a coin in its first few slots when the launch looks
// organic (real reserves in range, a small creator buy, exactly two distinct
// non-creator buyers, no dev sell, low sell pressure, limited run-up, non-negative
// recent flow).
// Wave B — dip recovery: a coin that dumped hard off its early high and is being
// bought again gets a smaller stake. The first dump has already flushed the
// bundlers, so the second wave of buyers is the signal.
//
// A third probe wave (tiny stakes on live buying pressure) was tried and removed:
// on the dev window it cost more in fees than it earned, dragging net PnL from
// -0.007 to -0.035 SOL. A loose sniper was tried too (0.3 SOL reserves, 1-3
// buyers, 200% run-up): -0.255 SOL over 279 coins. Being picky is what keeps
// this bot near breakeven.
//
// Exits (both waves): take half at +80%, exit fully at +80%, cut at -12%, never
// hold past 30 slots, leave at once when the creator sells, and leave when the
// tape goes stale or the recent flow turns sharply negative.
//
// Everything here is a pure function of the batches the harness feeds in: no
// clock, no randomness, no network, no files, no secrets. The same batches
// always produce the same orders.

import {
  BPS,
  type Batch,
  type BotState,
  type OrderInput,
  type Pubkey,
} from './vendor/makefun-bot.ts';

export interface Params {
  /** Wave A: oldest age (slots since create) at which a first buy may be decided. */
  sniperMaxAge: number;
  /** Wave A stake, lamports. */
  sniperStake: number;
  /** Wave B: youngest / oldest age for a dip-recovery buy. */
  dipMinAge: number;
  dipMaxAge: number;
  /** Wave B stake, lamports. */
  dipStake: number;
  /** Wave B: how far (bps) the price must have fallen from its early high. */
  dipDropBps: number;
  /** Wave B: how far (bps) the price must have recovered from its low. */
  dipRecoverBps: number;
  /** Wave B: minimum recent net flow, lamports. */
  dipMinFlow: number;
  /** Wave B: minimum distinct non-creator buyers seen. */
  dipMinBuyers: number;
  /** Wave C: youngest / oldest age for a probe buy. */
  probeMinAge: number;
  probeMaxAge: number;
  /** Wave C stake, lamports. */
  probeStake: number;
  /** Wave C: minimum recent net flow, lamports. */
  probeMinFlow: number;
  /** Wave C: minimum distinct non-creator buyers seen. */
  probeMinBuyers: number;
  /** Smallest single buy worth paying the tx fee for, lamports. */
  minBuy: number;
  /** Real SOL reserve window at decision time, lamports. */
  minRealSol: number;
  maxRealSol: number;
  /** Wave C needs deeper reserves than the other waves. */
  probeMinRealSol: number;
  /** Creator's own buys in the create slot: at most this many lamports. */
  maxDevBuy: number;
  /** Distinct non-creator buyers before a Wave A entry: exactly this many. */
  sniperBuyers: number;
  /** Lamports sold by others / lamports bought, as bps, at most (Wave A). */
  maxSellRatioBps: number;
  /** Largest single non-creator sell, as bps of the real SOL reserve, at most. */
  maxBigSellBps: number;
  /** Price now over the create price, as bps: at most (Wave A). */
  maxRunupBps: number;
  /** Recent-flow window (slots) and what it must show (Wave A). */
  flowWindow: number;
  minFlow: number;
  /** Skip a coin whose creator sold before entry. */
  skipDevSold: boolean;
  /** Slippage allowed on buys (bps). */
  buySlippageBps: number;
  /** First take-profit: sell this share of the position at this gain over cost. */
  tp1Bps: number;
  tp1PartBps: number;
  /** After the first take-profit, stop out at this much under cost (bps). */
  slAfterTp1Bps: number;
  /** Full exit at this gain over cost (bps). */
  tpBps: number;
  /** Full exit at this loss under cost (bps). */
  slBps: number;
  /** Trailing stop: once up at least this much, exit on a fall of this much from the best value. Set above any reachable gain to disable (tried: letting winners run to +200% with a 20% trail lost more than banking at +80%). */
  trailArmBps: number;
  trailBps: number;
  /** Exit after holding this many slots (probes use probeMaxHold instead). */
  maxHold: number;
  probeMaxHold: number;
  /** Exit when the creator sells while held. */
  exitOnDevSell: boolean;
  /** Exit when no trade has hit the coin for this many slots. */
  staleSlots: number;
  /** Exit when the recent net flow falls below minus this many lamports. */
  exitFlow: number;
}

export const DEFAULT_PARAMS: Params = {
  sniperMaxAge: 3,
  sniperStake: 30_000_000,
  dipMinAge: 4,
  dipMaxAge: 60,
  dipStake: 20_000_000,
  dipDropBps: 3_000,
  dipRecoverBps: 800,
  dipMinFlow: 50_000_000,
  dipMinBuyers: 3,
  probeMinAge: 0,
  probeMaxAge: -1,
  probeStake: 10_000_000,
  probeMinFlow: 100_000_000,
  probeMinBuyers: 5,
  minBuy: 10_000_000,
  minRealSol: 4_000_000_000,
  maxRealSol: 30_000_000_000,
  probeMinRealSol: 10_000_000_000,
  maxDevBuy: 2_000_000_000,
  sniperBuyers: 2,
  maxSellRatioBps: 2_500,
  maxBigSellBps: 2_500,
  maxRunupBps: 10_000,
  flowWindow: 10,
  minFlow: 0,
  skipDevSold: true,
  buySlippageBps: 10_000,
  tp1Bps: 8_000,
  tp1PartBps: 5_000,
  slAfterTp1Bps: 0,
  tpBps: 8_000,
  slBps: 1_200,
  trailArmBps: 1_000_000,
  trailBps: 2_000,
  maxHold: 30,
  probeMaxHold: 15,
  exitOnDevSell: true,
  staleSlots: 600,
  exitFlow: 100_000_000,
};

interface Tick {
  slot: number;
  isBuy: boolean;
  sol: bigint;
  user: Pubkey;
}

/** Everything the bot remembers about one coin. */
interface Coin {
  mint: Pubkey;
  createSlot: number;
  creator: Pubkey;
  /** Create-time reserves: run-up and dip are measured against them. */
  vq0: bigint;
  vt0: bigint;
  /** Best (highest) and worst (lowest) price seen since create, as vq/vt pairs. */
  highVq: bigint;
  highVt: bigint;
  lowVq: bigint;
  lowVt: bigint;
  devBuy: bigint;
  trades: number;
  buyers: Set<Pubkey>;
  bought: bigint;
  soldByOthers: bigint;
  bigSellBps: bigint;
  devSold: boolean;
  lastTradeSlot: number;
  /** Trades of the last flowWindow slots (older ones dropped as new ones come). */
  recent: Tick[];
  /** Which wave bought this coin ('sniper' | 'dip' | 'probe'), if any. */
  wave: string | null;
  /** Never buy it again (exited, filtered out for good, or completed). */
  done: boolean;
  complete: boolean;
}

interface Held {
  openedSlot: number;
  txPaid: bigint;
  best: bigint;
  devSoldAtOpen: boolean;
  tookTp1: boolean;
  wave: string;
}

export interface Strategy {
  onBatch(state: BotState, batch: Batch): OrderInput[];
}

/** Curve fee on a sale: protocol 95 bps + creator 30 bps, rounded up. */
const FEE_BPS = 125n;

/** What selling `tokens` against (vq, vt) would pay after curve fees. */
function sellValue(tokens: bigint, vq: bigint, vt: bigint): bigint {
  if (tokens <= 0n || vt <= 0n) return 0n;
  const q = (tokens * vq) / (vt + tokens);
  return q - (q * FEE_BPS + BPS - 1n) / BPS;
}

/** Compare two prices given as (vq, vt) pairs: 1 if a > b, -1 if a < b, 0 if equal. */
function cmpPrice(aVq: bigint, aVt: bigint, bVq: bigint, bVt: bigint): number {
  const l = aVq * bVt;
  const r = bVq * aVt;
  return l > r ? 1 : l < r ? -1 : 0;
}

export function createStrategy(params: Params = DEFAULT_PARAMS): Strategy {
  const P = params;
  const coins = new Map<Pubkey, Coin>();
  const held = new Map<Pubkey, Held>();
  /** Mints with a sell in flight. */
  const selling = new Set<Pubkey>();

  function readEvents(batch: Batch): void {
    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        const vq = BigInt(e.virtual_quote_reserves);
        const vt = BigInt(e.virtual_token_reserves);
        coins.set(e.mint, {
          mint: e.mint,
          createSlot: e.slot,
          creator: e.creator,
          vq0: vq,
          vt0: vt,
          highVq: vq,
          highVt: vt,
          lowVq: vq,
          lowVt: vt,
          devBuy: 0n,
          trades: 0,
          buyers: new Set(),
          bought: 0n,
          soldByOthers: 0n,
          bigSellBps: 0n,
          devSold: false,
          lastTradeSlot: e.slot,
          recent: [],
          wave: null,
          done: false,
          complete: false,
        });
      } else if (e.event === 'TradeEvent') {
        const c = coins.get(e.mint);
        if (c === undefined) continue;
        const sol = BigInt(e.sol_amount);
        const vq = BigInt(e.virtual_quote_reserves);
        const vt = BigInt(e.virtual_token_reserves);
        c.trades += 1;
        c.lastTradeSlot = e.slot;
        c.recent.push({ slot: e.slot, isBuy: e.is_buy, sol, user: e.user });
        if (cmpPrice(vq, vt, c.highVq, c.highVt) > 0) {
          c.highVq = vq;
          c.highVt = vt;
        }
        if (cmpPrice(vq, vt, c.lowVq, c.lowVt) < 0) {
          c.lowVq = vq;
          c.lowVt = vt;
        }
        const isDev = e.user === c.creator;
        if (e.is_buy) {
          c.bought += sol;
          if (isDev && e.slot === c.createSlot) c.devBuy += sol;
          else if (!isDev) c.buyers.add(e.user);
        } else if (isDev) {
          c.devSold = true;
        } else {
          c.soldByOthers += sol;
          const rqBefore = BigInt(e.real_quote_reserves) + sol;
          if (rqBefore > 0n) {
            const bps = (sol * BPS) / rqBefore;
            if (bps > c.bigSellBps) c.bigSellBps = bps;
          }
        }
      } else {
        const c = coins.get(e.mint);
        if (c !== undefined) {
          c.complete = true;
          c.done = true;
        }
      }
    }
  }

  /** Net lamports bought minus sold, and distinct buyers, over the last flowWindow slots. */
  function flow(c: Coin, slot: number): { net: bigint; buyers: number } {
    const from = slot - P.flowWindow;
    let drop = 0;
    while (drop < c.recent.length && c.recent[drop]!.slot <= from) drop++;
    if (drop > 0) c.recent.splice(0, drop);
    let net = 0n;
    const buyers = new Set<Pubkey>();
    for (const t of c.recent) {
      if (t.isBuy) {
        net += t.sol;
        if (t.user !== c.creator) buyers.add(t.user);
      } else {
        net -= t.sol;
      }
    }
    return { net, buyers: buyers.size };
  }

  function hasPendingBuy(state: BotState, mint: Pubkey): boolean {
    for (const p of state.pending.values()) {
      if (p.order.mint === mint && p.order.side === 'buy') return true;
    }
    return false;
  }

  function hasPendingSell(state: BotState, mint: Pubkey): boolean {
    for (const p of state.pending.values()) {
      if (p.order.mint === mint && p.order.side === 'sell') return true;
    }
    return false;
  }

  return {
    onBatch(state, batch) {
      readEvents(batch);
      const orders: OrderInput[] = [];
      const cap = state.hello.caps.max_orders_per_batch;
      const tx = state.txFeeLamports();
      const marks = new Map<Pubkey, { vq: bigint; vt: bigint }>();
      for (const m of batch.marks) {
        marks.set(m.mint, {
          vq: BigInt(m.virtual_quote_reserves),
          vt: BigInt(m.virtual_token_reserves),
        });
      }

      for (const f of batch.fills) {
        // Harness closes carry a '_' client_id: the position is gone.
        if (f.client_id.startsWith('_')) {
          held.delete(f.mint);
          selling.delete(f.mint);
          continue;
        }
        const h = held.get(f.mint);
        if (f.status !== 'rejected' && h !== undefined) h.txPaid += BigInt(f.tx_fee_lamports);
        if (f.side === 'buy' && f.status === 'filled' && h === undefined) {
          const c = coins.get(f.mint);
          held.set(f.mint, {
            openedSlot: f.slot,
            txPaid: BigInt(f.tx_fee_lamports),
            best: 0n,
            devSoldAtOpen: c?.devSold ?? false,
            tookTp1: false,
            wave: c?.wave ?? 'sniper',
          });
        }
      }
      for (const mint of [...selling]) {
        if (!hasPendingSell(state, mint)) selling.delete(mint);
      }
      for (const mint of [...held.keys()]) {
        if (!state.positions.has(mint) && !selling.has(mint) && !hasPendingBuy(state, mint)) {
          held.delete(mint);
        }
      }

      // ---- Exits first: never let a new buy crowd out an exit. ----
      for (const [mint, pos] of state.positions) {
        if (orders.length >= cap) break;
        if (selling.has(mint)) continue;
        const c = coins.get(mint);
        let h = held.get(mint);
        if (h === undefined) {
          h = {
            openedSlot: state.slot,
            txPaid: tx,
            best: 0n,
            devSoldAtOpen: c?.devSold ?? false,
            tookTp1: false,
            wave: c?.wave ?? 'sniper',
          };
          held.set(mint, h);
        }
        let mk = marks.get(mint);
        if (mk === undefined) {
          const cv = state.curves.get(mint);
          if (cv === undefined) continue;
          mk = { vq: cv.virtual_quote_reserves, vt: cv.virtual_token_reserves };
        }
        const value = sellValue(pos.token_amount, mk.vq, mk.vt) - tx;
        const basis = pos.cost_lamports + h.txPaid;
        if (value > h.best) h.best = value;
        let exit = false;
        if (basis > 0n) {
          // Take half at +80%.
          if (!h.tookTp1 && value * BPS >= basis * (BPS + BigInt(P.tp1Bps))) {
            const part = (pos.token_amount * BigInt(P.tp1PartBps)) / BPS;
            if (part > 0n && part < pos.token_amount) {
              orders.push({ side: 'sell', mint, token_amount: part, max_slippage_bps: 10_000 });
              selling.add(mint);
              h.tookTp1 = true;
              h.best = 0n;
              continue;
            }
          }
          // Full take-profit at +80%: the rest goes with the first half's gain.
          if (value * BPS >= basis * (BPS + BigInt(P.tpBps))) exit = true;
          // Stop: -12%, or breakeven once half is banked.
          const sl = h.tookTp1 ? BigInt(P.slAfterTp1Bps) : BigInt(P.slBps);
          if (value * BPS <= basis * (BPS - sl)) exit = true;
          // Trailing stop: armed at +100%, exit on a 20% fall from the best value.
          if (
            h.best * BPS >= basis * (BPS + BigInt(P.trailArmBps)) &&
            value * BPS <= h.best * (BPS - BigInt(P.trailBps))
          ) {
            exit = true;
          }
        }
        const holdCap = h.wave === 'probe' ? P.probeMaxHold : P.maxHold;
        if (state.slot - h.openedSlot >= holdCap) exit = true;
        if (c !== undefined) {
          if (P.exitOnDevSell && c.devSold && !h.devSoldAtOpen) exit = true;
          if (state.slot - c.lastTradeSlot >= P.staleSlots) exit = true;
          if (flow(c, state.slot).net < -BigInt(P.exitFlow)) exit = true;
        }
        if (!exit) continue;
        orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
        selling.add(mint);
        if (c !== undefined) c.done = true;
      }

      // ---- Entries. ----
      let free = state.freeCashLamports() - tx * BigInt(orders.length);
      let open = state.committedPositionCount();
      for (const c of coins.values()) {
        if (orders.length >= cap) break;
        if (c.done || c.complete || c.wave !== null) continue;
        if (open >= state.hello.caps.max_open_positions) continue;
        const age = state.slot - c.createSlot;
        const curve = state.curves.get(c.mint);
        if (curve === undefined || curve.complete) continue;
        if (c.devSold && P.skipDevSold) {
          c.done = true;
          continue;
        }
        const vq = curve.virtual_quote_reserves;
        const vt = curve.virtual_token_reserves;
        const rq = curve.real_quote_reserves;
        const fl = flow(c, state.slot);

        // Wave A — launch sniper.
        if (age <= P.sniperMaxAge) {
          if (rq < BigInt(P.minRealSol) || rq > BigInt(P.maxRealSol)) continue;
          if (c.devBuy > BigInt(P.maxDevBuy)) continue;
          if (c.buyers.size !== P.sniperBuyers) continue;
          if (c.bought > 0n && c.soldByOthers * BPS > c.bought * BigInt(P.maxSellRatioBps)) continue;
          if (c.bigSellBps > BigInt(P.maxBigSellBps)) continue;
          const runup = (vq * c.vt0 * BPS) / (vt * c.vq0);
          if (runup > BigInt(P.maxRunupBps)) continue;
          if (fl.net < BigInt(P.minFlow)) continue;
          const maxBuy = state.maxBuyLamports(c.mint);
          const want = BigInt(P.sniperStake);
          const amount = want < maxBuy ? want : maxBuy;
          if (amount < BigInt(P.minBuy) || free < amount + tx) continue;
          orders.push({ side: 'buy', mint: c.mint, quote_lamports: amount, max_slippage_bps: P.buySlippageBps });
          free -= amount + tx;
          c.wave = 'sniper';
          open += 1;
          continue;
        }

        // Wave B — dip recovery.
        if (age >= P.dipMinAge && age <= P.dipMaxAge) {
          // Price fell at least 30% from its early high and recovered at least 8% from its low.
          const dropOk = cmpPrice(vq, vt, c.highVq, c.highVt) < 0;
          const fromHigh = (c.highVq * vt * BPS) / (c.highVt * vq);
          const fromLow = (vq * c.lowVt * BPS) / (vt * c.lowVq);
          if (!dropOk || fromHigh < BPS + BigInt(P.dipDropBps)) continue;
          if (fromLow < BPS + BigInt(P.dipRecoverBps)) continue;
          if (rq < BigInt(P.minRealSol) || rq > BigInt(P.maxRealSol)) continue;
          if (c.buyers.size < P.dipMinBuyers) continue;
          if (fl.net < BigInt(P.dipMinFlow)) continue;
          const maxBuy = state.maxBuyLamports(c.mint);
          const want = BigInt(P.dipStake);
          const amount = want < maxBuy ? want : maxBuy;
          if (amount < BigInt(P.minBuy) || free < amount + tx) continue;
          orders.push({ side: 'buy', mint: c.mint, quote_lamports: amount, max_slippage_bps: P.buySlippageBps });
          free -= amount + tx;
          c.wave = 'dip';
          open += 1;
          continue;
        }

        // Wave C — probe on live buying pressure.
        if (age >= P.probeMinAge && age <= P.probeMaxAge) {
          if (rq < BigInt(P.probeMinRealSol) || rq > BigInt(P.maxRealSol)) continue;
          if (c.buyers.size < P.probeMinBuyers) continue;
          if (fl.net < BigInt(P.probeMinFlow)) continue;
          const maxBuy = state.maxBuyLamports(c.mint);
          const want = BigInt(P.probeStake);
          const amount = want < maxBuy ? want : maxBuy;
          if (amount < BigInt(P.minBuy) || free < amount + tx) continue;
          orders.push({ side: 'buy', mint: c.mint, quote_lamports: amount, max_slippage_bps: P.buySlippageBps });
          free -= amount + tx;
          c.wave = 'probe';
          open += 1;
          continue;
        }

        // Too old for every wave: never consider it again.
        if (age > P.probeMaxAge) c.done = true;
      }
      return orders;
    },
  };
}
