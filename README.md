# Streak Tester

Ever wondered what would your portfolio look like if you only bought a specific stock the day after it closes red or green? Or if you only bought a stock after it closes either red or green 2 days in a row? Or 3 or 4 days in a row? This is what this project is about

A daily streak backtester for US equities, powered by [ThetaData](https://www.thetadata.net/)
end-of-day (EOD) data which is available on the free tier (most recent ~1 year of history).

Enter a ticker and a date range, click **Backtest**, and the app runs 8 independent backtests
and draws 8 PnL curves. It will give some other information as well like the win rate and the final ending balance on each of those 8 backtests

## The 8 backtests

Every backtest is long-only: buy at the open of the day, sell at the close of the day, same day. A "negative" /
"positive" close means that day's close vs. the prior day's close. Each backtest starts at
**$100,000**, goes all-in on every signal, and compounds.

**Buy the dip (down streaks):**

 1 down close → buy open / sell close the next day 
 2 consecutive down closes → trade the following day 
 3 consecutive down closes → trade the following day 
 4 consecutive down closes → trade the following day 

**Ride the trend (up streaks):** the same four, mirrored for up closes.

**Reset semantics:** each backtest is an independent state machine. When its streak counter reaches
its length k, it fires one trade and resets to 0, so its streak windows never overlap *within
that backtest*. The other backtests keep their own counters running independently. (Example: the
2-day backtest over a 4-day losing run fires twice — on day N+2 and day N+4 — not three times.)




## Prerequisites

1. A ThetaData account (the free tier is enough). Sign up at thetadata.net.
2. **Theta Terminal** running locally and logged in. It exposes the REST API this app calls.
   - Download the terminal JAR and run it with your credentials (Java required).
   - The **v3** terminal listens on `http://127.0.0.1:25503/v3` — this is the app's default.
   - The legacy **v2** terminal listens on `http://127.0.0.1:25510` — set `THETA_BASE_URL`
     to `http://127.0.0.1:25510/v2` if you run v2 instead.
   - Leave it running while you use the app.
3. Node.js 18+ (for the built-in `fetch`).

## Run it

Open two terminals.

**Backend** (port 4000):
```bash
cd backend
npm install
npm run dev
```

**Frontend** (port 5173):
```bash
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173. The Vite dev server proxies `/api` to the backend automatically.

### Configuration
- `THETA_BASE_URL` — the Theta Terminal URL. Defaults to `http://127.0.0.1:25503/v3` (v3 terminal).
  Set it to `http://127.0.0.1:25510/v2` for the legacy v2 terminal. The client auto-detects v3 vs v2
  from the URL and adjusts the endpoint path (`/stock/history/eod?symbol=` vs `/hist/stock/eod?root=`)
  and the response parsing (v3 CSV vs v2 JSON) accordingly.
- `PORT` — backend port (default `4000`).

## How it works

- `backend/src/thetadata.ts` — fetches EOD bars from the local Theta Terminal. Supports both the v3
  terminal (`/stock/history/eod?symbol=…`, CSV parsed by header name) and the legacy v2 terminal
  (`/hist/stock/eod?root=…`, JSON `header.format`), auto-selected from `THETA_BASE_URL`.
- `backend/src/backtest.ts` — the 8 streak state machines, all-in compounding, and per-book stats
  (final equity, return, win rate, max drawdown).
- `backend/src/server.ts` — `POST /api/backtest`. Fetches a 20-day warm-up buffer before your start
  date so early in-range days have valid streak signals, caches the raw bars to
  `backend/data/cache/*.csv`, then runs all 8 backtests.
- `frontend/` — React + TypeScript (Vite) UI with 8 PnL charts (Recharts).

## Known limitations (v1)

- **Prices are raw / unadjusted.** A stock split shows up as a large fake "down day" and will create
  phantom streaks. The price fetch is isolated in `thetadata.ts` so split/dividend adjustment can be
  dropped in later. Don't fully trust results across a known split until that's added.
- **No transaction costs.** Commissions and slippage are assumed to be zero.
- **Free tier** gives ~1 year of recent EOD history and a 20-requests/minute limit. Each Backtest
  click is a single request, so you're well within the limit.
- Fractional shares are used so each trade fully deploys the current equity.