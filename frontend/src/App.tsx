import { useState } from "react";
import { runBacktest } from "./api";
import { BacktestResponse, BacktestResult } from "./types";
import PnLChart from "./components/PnLChart";

// Default the date range to roughly the last 6 months (within the free tier's
// ~1 year of EOD history).
function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export default function App() {
  const [ticker, setTicker] = useState("AAPL");
  const [start, setStart] = useState(isoDaysAgo(180));
  const [end, setEnd] = useState(isoDaysAgo(1));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<BacktestResponse | null>(null);

  async function onRun() {
    setLoading(true);
    setError(null);
    try {
      const res = await runBacktest(ticker, start, end);
      setData(res);
    } catch (e) {
      setError((e as Error).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  const down = data?.results.filter((r) => r.side === "down") ?? [];
  const up = data?.results.filter((r) => r.side === "up") ?? [];

  return (
    <div className="app">
      <header className="masthead">
        <p className="eyebrow">ThetaData · EOD · Streak Tester</p>
        <h1 className="title">
          Streak<em> tester</em>
        </h1>
        <p className="subtitle">
          Eight independent daily backtests. Buy the open and sell the close the
          day after a run of consecutive down (or up) closes. Each book starts at
          $100,000, all-in, compounding.
        </p>
      </header>

      <div className="controls">
        <div className="field ticker">
          <label>Ticker</label>
          <input
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && onRun()}
            spellCheck={false}
          />
        </div>
        <div className="field date">
          <label>Start date</label>
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </div>
        <div className="field date">
          <label>End date</label>
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </div>
        <button className="run-btn" onClick={onRun} disabled={loading || !ticker}>
          {loading ? "Running\u2026" : "Backtest"}
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      {data && (
        <>
          <div className="meta-bar">
            <span>
              <b>{data.ticker}</b>
            </span>
            <span>
              Range <b>{data.effectiveStart}</b> &rarr; <b>{data.effectiveEnd}</b>
            </span>
            <span>
              <b>{data.barsUsed}</b> trading days
            </span>
            <span>
              Capital <b>${data.startingCapital.toLocaleString()}</b> / book
            </span>
          </div>
          {data.warnings.map((w, i) => (
            <p key={i} className="warning">
              {w}
            </p>
          ))}

          <Section
            side="down"
            title="Buy the dip"
            tag="after consecutive down closes"
            results={down}
          />
          <Section
            side="up"
            title="Ride the trend"
            tag="after consecutive up closes"
            results={up}
          />
        </>
      )}

      {!data && !error && (
        <div className="empty-state">
          <span className="big">Enter a ticker and a date range.</span>
          Requires the Theta Terminal running locally (v3 on port 25503).
          <br />
          Holidays and weekends are skipped automatically by the data feed.
        </div>
      )}
    </div>
  );
}

function Section({
  side,
  title,
  tag,
  results,
}: {
  side: "down" | "up";
  title: string;
  tag: string;
  results: BacktestResult[];
}) {
  return (
    <section>
      <div className={`section-head ${side}`}>
        <h2>{title}</h2>
        <span className="tag">{tag}</span>
        <span className="section-rule" />
      </div>
      <div className="grid">
        {results.map((r) => (
          <PnLChart key={r.id} result={r} />
        ))}
      </div>
    </section>
  );
}
