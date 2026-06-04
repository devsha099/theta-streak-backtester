import { DailyBar } from "./types.js";

// Base URL of the locally-running Theta Terminal REST endpoint.
//   v3 terminal (current):  http://127.0.0.1:25503/v3   <-- default
//   v2 terminal (legacy):   http://127.0.0.1:25510/v2
// Override with the THETA_BASE_URL env var.
const THETA_BASE_URL =
  process.env.THETA_BASE_URL ?? "http://127.0.0.1:25503/v3";

// Treat anything containing "/v3" as the v3 API (different path + response).
const IS_V3 = /\/v3(\b|\/|$)/.test(THETA_BASE_URL);

// yyyy-mm-dd -> yyyymmdd (accepted by both v2 and v3)
function toThetaDate(iso: string): string {
  return iso.replace(/-/g, "");
}

// Normalize a date cell that may be "2024-01-02", "2024-01-02T16:00:00.000",
// or an 8-digit "20240102" into ISO yyyy-mm-dd.
function normalizeDate(raw: string): string {
  const s = String(raw).trim();
  if (s.includes("-")) return s.slice(0, 10);
  const digits = s.replace(/[^0-9]/g, "").slice(0, 8);
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
}

function buildUrl(root: string, startIso: string, endIso: string): string {
  const start = toThetaDate(startIso);
  const end = toThetaDate(endIso);
  if (IS_V3) {
    // v3: /stock/history/eod?symbol=...  (CSV is the default + simplest to parse)
    return (
      `${THETA_BASE_URL}/stock/history/eod` +
      `?symbol=${encodeURIComponent(root)}` +
      `&start_date=${start}&end_date=${end}&format=csv`
    );
  }
  // v2: /hist/stock/eod?root=...  (legacy JSON envelope)
  return (
    `${THETA_BASE_URL}/hist/stock/eod` +
    `?root=${encodeURIComponent(root)}` +
    `&start_date=${start}&end_date=${end}&venue=utp_cta`
  );
}

// ---- v3 CSV parsing: map columns by header name ----
function parseV3Csv(text: string, root: string): DailyBar[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    throw new Error(
      `No EOD data returned for ${root}. On the free tier only ~1 year of ` +
        `recent history is available, and only US trading days are returned.`
    );
  }
  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const iOpen = col("open");
  const iHigh = col("high");
  const iLow = col("low");
  const iClose = col("close");
  const iVol = col("volume");
  // v3 may label the day column "date" or "timestamp".
  const dateNames = ["date", "timestamp", "created", "last_trade"];
  const iDate = dateNames.map(col).find((i) => i >= 0) ?? -1;

  if ([iOpen, iHigh, iLow, iClose, iDate].some((i) => i < 0)) {
    throw new Error(`v3 response missing OHLC columns. Header: ${header.join(",")}`);
  }

  return lines.slice(1).map((line) => {
    const c = line.split(",");
    return {
      date: normalizeDate(c[iDate]),
      open: Number(c[iOpen]),
      high: Number(c[iHigh]),
      low: Number(c[iLow]),
      close: Number(c[iClose]),
      volume: iVol >= 0 ? Number(c[iVol]) : 0,
    };
  });
}

// ---- v2 JSON parsing: header.format + response[[...]] ----
interface V2Response {
  header?: { format?: string[]; error_type?: string | null; error_msg?: string | null };
  response?: unknown[][];
}
function parseV2Json(data: V2Response, root: string): DailyBar[] {
  const errType = data.header?.error_type;
  if (errType && errType !== "null") {
    throw new Error(`ThetaData error for ${root}: ${errType} ${data.header?.error_msg ?? ""}`.trim());
  }
  const format = data.header?.format;
  const rows = data.response;
  if (!format || !rows) throw new Error(`Unexpected v2 response shape for ${root}.`);
  if (rows.length === 0) throw new Error(`No EOD data returned for ${root} (free tier: ~1yr).`);

  const idx = (name: string) => format.indexOf(name);
  const iOpen = idx("open"), iHigh = idx("high"), iLow = idx("low");
  const iClose = idx("close"), iVol = idx("volume"), iDate = idx("date");
  if ([iOpen, iHigh, iLow, iClose, iDate].some((i) => i < 0)) {
    throw new Error(`v2 response missing OHLC fields. Format: ${format.join(",")}`);
  }
  return rows.map((row) => ({
    date: normalizeDate(String(row[iDate])),
    open: Number(row[iOpen]),
    high: Number(row[iHigh]),
    low: Number(row[iLow]),
    close: Number(row[iClose]),
    volume: iVol >= 0 ? Number(row[iVol]) : 0,
  }));
}

/**
 * Fetch daily EOD bars for a stock over [startIso, endIso] (inclusive),
 * sorted ascending by date. Works against either the v3 or v2 Theta Terminal
 * depending on THETA_BASE_URL. EOD stock data is on the free tier.
 */
export async function fetchEodBars(
  ticker: string,
  startIso: string,
  endIso: string
): Promise<DailyBar[]> {
  const root = ticker.trim().toUpperCase();
  const url = buildUrl(root, startIso, endIso);

  let res: Response;
  try {
    res = await fetch(url, {
  headers: { Accept: "*/*" },
});
  } catch (err) {
    throw new Error(
      `Could not reach the Theta Terminal at ${THETA_BASE_URL}. ` +
        `Make sure it is running and logged in. (${(err as Error).message})`
    );
  }

  const body = await res.text();
  if (!res.ok) {
    // v3 errors often come back as JSON even on the CSV endpoint.
    let detail = body.slice(0, 200);
    try {
      const j = JSON.parse(body);
      detail = j.error ?? j.message ?? j.header?.error_msg ?? detail;
    } catch {
      /* not json */
    }
    throw new Error(`Theta Terminal returned HTTP ${res.status} for ${root}: ${detail}`);
  }

  let bars: DailyBar[];
  if (IS_V3) {
    // Defensive: if the body is JSON (error or json-format), handle it.
    const trimmed = body.trimStart();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      const j = JSON.parse(body);
      if (!Array.isArray(j)) {
        throw new Error(`ThetaData error for ${root}: ${j.error ?? JSON.stringify(j).slice(0, 200)}`);
      }
      bars = (j as Record<string, unknown>[]).map((o) => ({
        date: normalizeDate(String(o.date ?? o.timestamp)),
        open: Number(o.open),
        high: Number(o.high),
        low: Number(o.low),
        close: Number(o.close),
        volume: o.volume != null ? Number(o.volume) : 0,
      }));
    } else {
      bars = parseV3Csv(body, root);
    }
  } else {
    bars = parseV2Json(JSON.parse(body) as V2Response, root);
  }

  return bars
    .filter((b) => b.open > 0 && b.close > 0 && b.date.length === 10)
    .sort((a, b) => a.date.localeCompare(b.date));
}
