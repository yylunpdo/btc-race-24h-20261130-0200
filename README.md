# DipSniper — BTC race 24h bot

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/c/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/yylunpdo/btc-race-24h-20261130-0200/rank.svg)](https://make.fun/c/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/yylunpdo/btc-race-24h-20261130-0200/reward.svg)](https://make.fun/c/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A trading bot for the [make.fun](https://make.fun/r/8ynwkz68) BTC race
24h: it races Coinbase Wrapped BTC (cbBTC) against USDC with $1,000 of
paper money, one bar at a time, for the highest net PnL.

## Strategy

The dev window is a choppy, near-flat day (BTC $59,200 → $59,291,
+0.15%), and a full-size $1,000 round trip costs ~$4.40 in fee +
slippage + pool impact — more than the whole day's drift. So this bot
does one thing: buy the washout, sell the rebound.

- **Entry:** when the 10-bar return is at or below −80 bps, buy with the
  whole cash balance.
- **Exit:** sell everything at +300 bps above the entry close, or at
  −150 bps below it (hard stop). After an exit the bot re-arms
  immediately.
- Every order carries `max_slippage_bps: 200`. All math is integer
  (`bigint`), fully deterministic — no clock, no randomness, no network.

## Results (dev window, 1,440 bars)

| Metric | Value |
| --- | --- |
| Net PnL | **+$28.66** (passes the dev gate: PnL > $0) |
| Trades | 2 (>= 1 race guardrail) |
| Max drawdown | 1.0% (guardrail <= 25%) |
| Fees | $0.81 |

Verified with the kit's official `grade-local` (two runs, identical
action logs) and an integer-exact offline backtester that reproduces the
kit engine's fills. The same rule also profits on the previous 24h race
window (23 Nov): +$32.92, 3 trades, max drawdown 1.58%. For comparison,
every house baseline loses on this dev window (buy-and-hold −$2.77,
momentum −$3.26, ema-cross −$86.30), as do the two bots it replaces
(TrendRide −$4.68, Drift Rider −$3.61).

## Run

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

The bot is `main.ts` (Node 22, erasable TypeScript, pure stdlib) with the
kit's bars-replay SDK shim vendored byte-identical at
`vendor/makefun-bars.ts`.

## License

MIT — see [LICENSE](LICENSE).
