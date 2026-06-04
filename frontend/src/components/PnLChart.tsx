import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { BacktestResult } from "../types";

const fmtMoney = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 0 });
const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

interface TipProps {
  active?: boolean;
  payload?: Array<{ payload: { date: string; equity: number } }>;
}
function ChartTip({ active, payload }: TipProps) {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rc-tip">
      <div className="d">{p.date}</div>
      <div className="e">${fmtMoney(p.equity)}</div>
    </div>
  );
}

export default function PnLChart({ result }: { result: BacktestResult }) {
  const { side, label, description, equityCurve, stats } = result;
  const color = side === "down" ? "var(--down)" : "var(--up)";
  const gradId = `g-${result.id}`;
  const ret = stats.totalReturnPct;
  const hasTrades = stats.trades > 0;

  return (
    <div className="card">
      <div className="card-top">
        <span className="card-label">{label}</span>
        <span className={`card-return ${ret >= 0 ? "pos" : "neg"}`}>
          {fmtPct(ret)}
        </span>
      </div>
      <p className="card-desc">{description}</p>

      {hasTrades ? (
        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={equityCurve}
              margin={{ top: 6, right: 8, bottom: 0, left: 8 }}
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" hide />
              <YAxis
                domain={["dataMin", "dataMax"]}
                hide
                allowDataOverflow
              />
              <ReferenceLine
                y={100000}
                stroke="var(--text-faint)"
                strokeDasharray="2 4"
                strokeWidth={1}
              />
              <Tooltip content={<ChartTip />} />
              <Area
                type="monotone"
                dataKey="equity"
                stroke={color}
                strokeWidth={1.8}
                fill={`url(#${gradId})`}
                isAnimationActive={false}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="no-trades">NO QUALIFYING TRADES IN RANGE</div>
      )}

      <div className="stat-row">
        <div className="stat">
          <span className="k">Final</span>
          <span className="v">${fmtMoney(stats.finalEquity)}</span>
        </div>
        <div className="stat">
          <span className="k">Trades</span>
          <span className="v">{stats.trades}</span>
        </div>
        <div className="stat">
          <span className="k">Win&nbsp;rate</span>
          <span className="v">
            {hasTrades ? `${stats.winRatePct.toFixed(0)}%` : "\u2014"}
          </span>
        </div>
        <div className="stat">
          <span className="k">Max&nbsp;DD</span>
          <span className="v">
            {hasTrades ? `${stats.maxDrawdownPct.toFixed(1)}%` : "\u2014"}
          </span>
        </div>
      </div>
    </div>
  );
}
