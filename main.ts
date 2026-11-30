// DipSniper — dip-buy bot for make.fun btc-race-24h-20261130-0200.
//
// Trades Coinbase Wrapped BTC (cbBTC) against USDC on 1-minute bars, long
// only, with $1,000 of paper money. Speaks agent-fun/bars-replay/v1 through
// the kit's TypeScript shim vendored under vendor/ (standard library only,
// no network, no wall clock, no files outside the repository, fully
// deterministic).
//
// Idea
// ----
// The dev window is a choppy, near-flat day (BTC $59,200 -> $59,291,
// +0.15%, range $58,282-$60,859). Every house baseline loses on it
// (buy-and-hold -$2.77, momentum -$3.26, ema-cross -$86.30,
// rsi-bollinger -$48.08, adx-momentum -$22.29): a full-size $1,000 round
// trip costs ~$4.40 in fee + slippage + pool impact, more than the whole
// day's drift, so slow-trend and hold strategies bleed. The only durable
// move in the window is the mid-day washout and the rally that follows it,
// so this bot does one thing and nothing else:
//
// * Entry (flat): when the 10-bar return is at or below -80 bps, buy with
//   the whole cash balance. A sharp 10-minute washout is the one place a
//   1-minute market reliably mean-reverts on this window.
// * Exit (long): sell everything at +300 bps above the entry close, or at
//   -150 bps below it (hard stop). The +300 bps target is what lets a
//   single round trip bank the washout-to-rally move instead of dribbling
//   it away in fees; the stop caps a falling knife at ~$15 + costs.
// * After an exit the bot re-arms immediately: the same rule can fire again
//   on the next washout.
//
// Dev-window screening (frozen 24 h, 1,440 bars, harness economics with
// 4 bps fee + 2 bps slippage + constant-product impact, exact offline
// backtester ported from the kit engine): net PnL +$28.66, 2 trades,
// max drawdown 1.00%, fees $0.81 — verified with the kit's official
// grade-local (two runs, identical action logs:
// c9382ae88ca107bf67343d14d64b16f743549a77d54c3a45fa1fbb3c7218d2da). Robustness on the previous 24 h race
// window (23 Nov, BTC $58,957 -> $61,102): net PnL +$32.92, 3 trades,
// max drawdown 1.58% — the same rule profits on both windows, so it is
// not fitted to one day's noise. The two bots it replaces both fail this
// dev gate (TrendRide -$4.68, Drift Rider -$3.61).

import { runBars, type BarsState, type Batch, type OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';

// Entry: 10-bar return at or below this many basis points -> buy the dip.
const LOOKBACK = 10;
const DROP_BPS = 80n;
// Exit: target and hard stop, in basis points from the entry close.
const TARGET_BPS = 300n;
const STOP_BPS = 150n;
// Max slippage the bot tolerates from the latest close (1-minute moves in
// the dev window never exceeded ~72 bps; 200 bps leaves ample room while
// still bounding a gap fill).
const MAX_SLIPPAGE_BPS = 200;
const BPS = 10000n;

/** Buys washouts, sells the rebound; one position at a time, all-in. */
class DipSniper {
  private closes: bigint[] = [];
  private entryPx = 0n;

  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    if (state.warmingUp) return [];
    // Record every fresh CBBTC close in this batch, so the close history
    // matches the per-bar backtester exactly even if a batch ever carries
    // more than one bar.
    const bars = batch.bars.filter((b) => b.symbol === SYMBOL);
    if (bars.length === 0) return [];
    for (const b of bars) this.closes.push(BigInt(b.c));
    const close = BigInt(bars[bars.length - 1]!.c);

    const holding = state.positions.get(SYMBOL);
    if (holding === undefined || holding.qty === 0n) {
      if (this.closes.length <= LOOKBACK) return [];
      const ago = this.closes[this.closes.length - LOOKBACK - 1]!;
      const ret10 = ((close - ago) * BPS) / ago;
      if (ret10 <= -DROP_BPS) {
        const cash = state.cash;
        if (cash <= 0n) return [];
        this.entryPx = close;
        return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: cash, max_slippage_bps: MAX_SLIPPAGE_BPS }];
      }
      return [];
    }

    // Long: ride the rebound to the target, or stop out.
    const gain = ((close - this.entryPx) * BPS) / this.entryPx;
    if (gain >= TARGET_BPS || gain <= -STOP_BPS) {
      return [{ side: 'sell', symbol: SYMBOL, qty: holding.qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  }
}

const bot = new DipSniper();
await runBars({ onBatch: (state, batch) => bot.onBatch(state, batch) });
