// ---- Shared backend types ----

// One trading day of EOD data (raw, unadjusted for now).
export interface DailyBar {
  date: string; // ISO yyyy-mm-dd
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// Direction a backtest reacts to.
export type StreakSide = "down" | "up";

// One executed trade inside a backtest.
export interface TradeRecord {
  date: string; // the trade day (entry open + exit close happen here)
  open: number;
  close: number;
  shares: number;
  pnl: number; // dollar P/L of this trade
  equityAfter: number; // account equity after closing the trade
  returnPct: number; // (close/open - 1) * 100
}

// A point on the equity curve we send to the chart.
export interface EquityPoint {
  date: string;
  equity: number;
}

// Summary stats for one backtest.
export interface BacktestStats {
  trades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  finalEquity: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
}

// One of the 8 backtests, fully resolved.
export interface BacktestResult {
  id: string; // e.g. "down-1"
  side: StreakSide;
  streakLength: number; // k: number of consecutive days that must match
  label: string; // human label for the chart
  description: string; // full rule text
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  stats: BacktestStats;
}

// Full response for one Backtest button click.
export interface BacktestResponse {
  ticker: string;
  requestedStart: string;
  requestedEnd: string;
  effectiveStart: string; // first trading day actually used in range
  effectiveEnd: string; // last trading day actually used in range
  startingCapital: number;
  barsUsed: number;
  results: BacktestResult[];
  warnings: string[];
}
