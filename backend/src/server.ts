import express from "express";
import cors from "cors";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { fetchEodBars } from "./thetadata.js";
import { runAllBacktests } from "./backtest.js";
import { BacktestResponse, DailyBar } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.resolve(__dirname, "../data/cache");

const app = express();
app.use(cors());
app.use(express.json());

const STARTING_CAPITAL = 100_000;

// Subtract N calendar days from an ISO date (used to warm up streak detection
// before the requested range so early in-range days have valid signals).
function minusDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

async function writeCsvCache(
  ticker: string,
  start: string,
  end: string,
  bars: DailyBar[]
): Promise<void> {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    const file = path.join(CACHE_DIR, `${ticker}_${start}_${end}.csv`);
    const header = "date,open,high,low,close,volume\n";
    const rows = bars
      .map((b) => `${b.date},${b.open},${b.high},${b.low},${b.close},${b.volume}`)
      .join("\n");
    await fs.writeFile(file, header + rows + "\n");
  } catch {
    // Caching is best-effort; never fail the request over it.
  }
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/backtest", async (req, res) => {
  const { ticker, start, end } = req.body ?? {};

  if (!ticker || !start || !end) {
    return res.status(400).json({ error: "ticker, start and end are required." });
  }
  if (start > end) {
    return res.status(400).json({ error: "Start date must be on or before end date." });
  }

  const root = String(ticker).trim().toUpperCase();
  const warnings: string[] = [];

  try {
    // Fetch a 20-calendar-day buffer before the requested start so streaks
    // that begin just before the range can still trigger in-range trades.
    const fetchStart = minusDays(start, 20);
    const bars = await fetchEodBars(root, fetchStart, end);

    await writeCsvCache(root, start, end, bars);

    // Bars that actually fall inside the requested window (for reporting).
    const inRange = bars.filter((b) => b.date >= start && b.date <= end);
    if (inRange.length === 0) {
      return res.status(404).json({
        error: `No trading days for ${root} between ${start} and ${end}.`,
      });
    }
    if (inRange.length < 6) {
      warnings.push(
        "Very short date range \u2014 longer streaks (3, 4) may produce few or no trades."
      );
    }

    const results = runAllBacktests(bars, start, STARTING_CAPITAL);

    const payload: BacktestResponse = {
      ticker: root,
      requestedStart: start,
      requestedEnd: end,
      effectiveStart: inRange[0].date,
      effectiveEnd: inRange[inRange.length - 1].date,
      startingCapital: STARTING_CAPITAL,
      barsUsed: inRange.length,
      results,
      warnings,
    };

    res.json(payload);
  } catch (err) {
    res.status(502).json({ error: (err as Error).message });
  }
});

const PORT = Number(process.env.PORT ?? 4000);
app.listen(PORT, () => {
  console.log(`Streak backtester API listening on http://127.0.0.1:${PORT}`);
  console.log(`Theta Terminal expected at ${process.env.THETA_BASE_URL ?? "http://127.0.0.1:25510"}`);
});
