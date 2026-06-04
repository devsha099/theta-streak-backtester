import {
  DailyBar,
  StreakSide,
  TradeRecord,
  EquityPoint,
  BacktestStats,
  BacktestResult,
} from "./types.js";

// The 8 backtests: down-streaks of length 1..4 and up-streaks of length 1..4.
interface BacktestDef {
  id: string;
  side: StreakSide;
  streakLength: number;
}

const BACKTEST_DEFS: BacktestDef[] = [
  { id: "down-1", side: "down", streakLength: 1 },
  { id: "down-2", side: "down", streakLength: 2 },
  { id: "down-3", side: "down", streakLength: 3 },
  { id: "down-4", side: "down", streakLength: 4 },
  { id: "up-1", side: "up", streakLength: 1 },
  { id: "up-2", side: "up", streakLength: 2 },
  { id: "up-3", side: "up", streakLength: 3 },
  { id: "up-4", side: "up", streakLength: 4 },
];

function label(side: StreakSide, k: number): string {
  const word = side === "down" ? "Down" : "Up";
  return `${word} streak \u00d7${k} \u2192 trade day N+${k}`;
}

function description(side: StreakSide, k: number): string {
  const dir = side === "down" ? "negative" : "positive";
  const days =
    k === 1 ? "day N" : `days N through N+${k - 1}`;
  return (
    `If the stock closed ${dir} (close vs prior close) on ${days}, ` +
    `buy at the open of day N+${k} and sell at the close of day N+${k}. ` +
    `After firing, the counter resets and waits for a fresh ${k}-day ${dir} streak.`
  );
}

// Classify a bar's close vs the prior bar's close. Returns +1 / -1 / 0.
function dayDirection(bar: DailyBar, prev: DailyBar | undefined): number {
  if (!prev) return 0;
  if (bar.close < prev.close) return -1;
  if (bar.close > prev.close) return 1;
  return 0;
}

function computeStats(
  trades: TradeRecord[],
  startingCapital: number,
  finalEquity: number,
  curve: EquityPoint[]
): BacktestStats {
  const wins = trades.filter((t) => t.pnl > 0).length;
  const losses = trades.filter((t) => t.pnl < 0).length;

  // Max drawdown across the equity curve (peak-to-trough, %).
  let peak = -Infinity;
  let maxDd = 0;
  for (const p of curve) {
    if (p.equity > peak) peak = p.equity;
    if (peak > 0) {
      const dd = (peak - p.equity) / peak;
      if (dd > maxDd) maxDd = dd;
    }
  }

  return {
    trades: trades.length,
    wins,
    losses,
    winRatePct: trades.length ? (wins / trades.length) * 100 : 0,
    finalEquity,
    totalReturnPct: (finalEquity / startingCapital - 1) * 100,
    maxDrawdownPct: maxDd * 100,
  };
}

/**
 * Run one streak backtest over the bar series.
 *
 * @param bars            full bar series (may include warm-up bars before rangeStart)
 * @param rangeStart      ISO date; only trades on/after this day are recorded
 * @param rangeEnd        ISO date; trades never fall after this (data ends here)
 * @param startingCapital starting equity for THIS backtest
 */
function runOne(
  def: BacktestDef,
  bars: DailyBar[],
  rangeStart: string,
  startingCapital: number
): BacktestResult {
  const { side, streakLength: k } = def;
  const want = side === "down" ? -1 : 1;

  let streak = 0;
  let equity = startingCapital;
  const trades: TradeRecord[] = [];

  for (let i = 0; i < bars.length; i++) {
    const dir = dayDirection(bars[i], bars[i - 1]);

    // Update this backtest's independent streak counter.
    streak = dir === want ? streak + 1 : 0;

    if (streak === k) {
      const tradeBar = bars[i + 1]; // buy open / sell close on the NEXT day
      if (tradeBar && tradeBar.date >= rangeStart) {
        const shares = equity / tradeBar.open; // all-in, fractional shares
        const pnl = shares * (tradeBar.close - tradeBar.open);
        equity += pnl;
        trades.push({
          date: tradeBar.date,
          open: tradeBar.open,
          close: tradeBar.close,
          shares,
          pnl,
          equityAfter: equity,
          returnPct: (tradeBar.close / tradeBar.open - 1) * 100,
        });
      }
      streak = 0; // reset and wait for a fresh streak
    }
  }

  // Build equity curve: seed with the starting point, then one point per trade.
  const seedDate =
    trades.length > 0 ? trades[0].date : rangeStart;
  const curve: EquityPoint[] = [{ date: seedDate, equity: startingCapital }];
  for (const t of trades) curve.push({ date: t.date, equity: t.equityAfter });

  return {
    id: def.id,
    side,
    streakLength: k,
    label: label(side, k),
    description: description(side, k),
    equityCurve: curve,
    trades,
    stats: computeStats(trades, startingCapital, equity, curve),
  };
}

/**
 * Run all 8 backtests. Each starts independently at `startingCapital`.
 */
export function runAllBacktests(
  bars: DailyBar[],
  rangeStart: string,
  startingCapital: number
): BacktestResult[] {
  return BACKTEST_DEFS.map((def) =>
    runOne(def, bars, rangeStart, startingCapital)
  );
}
