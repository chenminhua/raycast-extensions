import { Icon, MenuBarExtra, open } from "@raycast/api";
import { homedir } from "node:os";
import { join } from "node:path";
import { promises as fs } from "node:fs";
import { useEffect, useState } from "react";

const CODEX_USAGE_URL = "https://chatgpt.com/codex/settings/usage";
const SESSION_ROOT = join(homedir(), ".codex", "sessions");
const MAX_SESSION_FILES = 40;

type RateLimitWindow = {
  used_percent?: number;
  window_minutes?: number;
  resets_at?: number;
};

type RateLimits = {
  limit_id?: string;
  limit_name?: string | null;
  primary?: RateLimitWindow;
  secondary?: RateLimitWindow;
  plan_type?: string | null;
};

type SessionEvent = {
  timestamp?: string;
  type?: string;
  payload?: {
    type?: string;
    rate_limits?: RateLimits;
  };
};

type LimitStatus = {
  id: string;
  name: string;
  planType: string | null;
  updatedAt: string;
  primary: RateLimitWindow;
  secondary: RateLimitWindow;
};

type StatusState = {
  limits: LimitStatus[];
  isLoading: boolean;
  error: string | null;
  scannedFiles: number;
};

function formatPercentLeft(window?: RateLimitWindow) {
  if (!window || typeof window.used_percent !== "number") return "unknown";
  return `${Math.max(0, Math.round(100 - window.used_percent))}% left`;
}

function formatWindowLabel(window?: RateLimitWindow) {
  if (!window || typeof window.window_minutes !== "number") return "Unknown";
  if (window.window_minutes === 300) return "5h";
  if (window.window_minutes === 10080) return "Weekly";
  if (window.window_minutes % 60 === 0) return `${window.window_minutes / 60}h`;
  return `${window.window_minutes}m`;
}

function formatResetTime(unixSeconds?: number) {
  if (!unixSeconds) return "reset time unknown";
  const resetDate = new Date(unixSeconds * 1000);
  const now = new Date();
  const sameDay = resetDate.toDateString() === now.toDateString();
  const timePart = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(resetDate);

  if (sameDay) {
    return `resets ${timePart}`;
  }

  const datePart = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(resetDate);

  return `resets ${timePart} on ${datePart}`;
}

function getLimitName(rateLimits: RateLimits) {
  if (rateLimits.limit_name?.trim()) return rateLimits.limit_name.trim();
  if (rateLimits.limit_id === "codex") return "OpenAI Codex";
  return rateLimits.limit_id ?? "Unknown Limit";
}

function sortDesc(values: string[]) {
  return [...values].sort((a, b) => b.localeCompare(a));
}

async function getRecentSessionFiles(limit: number) {
  const files: string[] = [];
  const years = sortDesc(await fs.readdir(SESSION_ROOT));

  for (const year of years) {
    const yearPath = join(SESSION_ROOT, year);
    const yearStat = await fs.stat(yearPath);
    if (!yearStat.isDirectory()) continue;

    const months = sortDesc(await fs.readdir(yearPath));
    for (const month of months) {
      const monthPath = join(yearPath, month);
      const monthStat = await fs.stat(monthPath);
      if (!monthStat.isDirectory()) continue;

      const days = sortDesc(await fs.readdir(monthPath));
      for (const day of days) {
        const dayPath = join(monthPath, day);
        const dayStat = await fs.stat(dayPath);
        if (!dayStat.isDirectory()) continue;

        const dayFiles = sortDesc(await fs.readdir(dayPath));
        for (const file of dayFiles) {
          if (!file.endsWith(".jsonl")) continue;
          files.push(join(dayPath, file));
          if (files.length >= limit) {
            return files;
          }
        }
      }
    }
  }

  return files;
}

function extractLatestLimits(
  raw: string,
  latestById: Map<string, LimitStatus>,
) {
  const lines = raw.split("\n");
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index]?.trim();
    if (!line) continue;

    let parsed: SessionEvent;
    try {
      parsed = JSON.parse(line) as SessionEvent;
    } catch {
      continue;
    }

    if (
      parsed.type !== "event_msg" ||
      parsed.payload?.type !== "token_count" ||
      !parsed.payload.rate_limits
    ) {
      continue;
    }

    const rateLimits = parsed.payload.rate_limits;
    const limitId = rateLimits.limit_id;
    if (!limitId || latestById.has(limitId)) continue;

    latestById.set(limitId, {
      id: limitId,
      name: getLimitName(rateLimits),
      planType: rateLimits.plan_type ?? null,
      updatedAt: parsed.timestamp ?? new Date(0).toISOString(),
      primary: rateLimits.primary ?? {},
      secondary: rateLimits.secondary ?? {},
    });
  }
}

async function loadCodexStatus() {
  const files = await getRecentSessionFiles(MAX_SESSION_FILES);
  const latestById = new Map<string, LimitStatus>();

  for (const filePath of files) {
    const raw = await fs.readFile(filePath, "utf8");
    extractLatestLimits(raw, latestById);
  }

  const limits = [...latestById.values()].sort((a, b) => {
    if (a.id === "codex") return -1;
    if (b.id === "codex") return 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return { limits, scannedFiles: files.length };
}

function useCodexStatus() {
  const [state, setState] = useState<StatusState>({
    limits: [],
    isLoading: true,
    error: null,
    scannedFiles: 0,
  });

  async function refresh() {
    try {
      const result = await loadCodexStatus();
      if (result.limits.length === 0) {
        throw new Error("No Codex rate-limit data found in ~/.codex/sessions");
      }
      setState({
        limits: result.limits,
        isLoading: false,
        error: null,
        scannedFiles: result.scannedFiles,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      setState({
        limits: [],
        isLoading: false,
        error: message,
        scannedFiles: 0,
      });
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  return { ...state, refresh };
}

function LimitSection({ limit }: { limit: LimitStatus }) {
  const planSuffix = limit.planType ? ` (${limit.planType})` : "";

  return (
    <MenuBarExtra.Section title={`${limit.name}${planSuffix}`}>
      <MenuBarExtra.Item
        title={`${formatWindowLabel(limit.primary)} limit`}
        subtitle={`${formatPercentLeft(limit.primary)} · ${formatResetTime(limit.primary.resets_at)}`}
      />
      <MenuBarExtra.Item
        title={`${formatWindowLabel(limit.secondary)} limit`}
        subtitle={`${formatPercentLeft(limit.secondary)} · ${formatResetTime(limit.secondary.resets_at)}`}
      />
    </MenuBarExtra.Section>
  );
}

export default function Command() {
  const { limits, isLoading, error, refresh, scannedFiles } = useCodexStatus();
  const mainLimit = limits.find((limit) => limit.id === "codex") ?? limits[0];
  const title = error
    ? "!"
    : mainLimit
      ? formatPercentLeft(mainLimit.primary).replace(" left", "").replace("unknown", "?")
      : "?";

  return (
    <MenuBarExtra
      title={title}
      icon={Icon.BarChart}
      isLoading={isLoading}
      tooltip="Codex usage limits"
    >
      {error ? <MenuBarExtra.Item title={`Error: ${error}`} /> : null}
      {!error && limits.length === 0 ? (
        <MenuBarExtra.Item title="No limit data found" />
      ) : null}
      {limits.map((limit) => (
        <LimitSection key={limit.id} limit={limit} />
      ))}

      <MenuBarExtra.Separator />
      <MenuBarExtra.Item
        title={`Scanned ${scannedFiles} recent session files`}
      />
      <MenuBarExtra.Item title={`Source: ${SESSION_ROOT}`} />
      <MenuBarExtra.Item
        title="Open Codex Usage Page"
        onAction={() => void open(CODEX_USAGE_URL)}
      />
      <MenuBarExtra.Item title="Refresh" onAction={() => void refresh()} />
    </MenuBarExtra>
  );
}
