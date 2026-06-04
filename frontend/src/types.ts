export type StreakSide = "down" | "up";

export interface TradeRecord {
  date: string;
  open: number;
  close: number;
  shares: number;
  pnl: number;
  equityAfter: number;
  returnPct: number;
}

export interface EquityPoint {
  date: string;
  equity: number;
}

export interface BacktestStats {
  trades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  finalEquity: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
}

export interface BacktestResult {
  id: string;
  side: StreakSide;
  streakLength: number;
  label: string;
  description: string;
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  stats: BacktestStats;
}

export interface BacktestResponse {
  ticker: string;
  requestedStart: string;
  requestedEnd: string;
  effectiveStart: string;
  effectiveEnd: string;
  startingCapital: number;
  barsUsed: number;
  results: BacktestResult[];
  warnings: string[];
}
