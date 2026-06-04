import { BacktestResponse } from "./types";

export async function runBacktest(
  ticker: string,
  start: string,
  end: string
): Promise<BacktestResponse> {
  const res = await fetch("/api/backtest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticker, start, end }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error ?? `Request failed (HTTP ${res.status}).`);
  }
  return data as BacktestResponse;
}
