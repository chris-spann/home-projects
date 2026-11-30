// Minimal structured logger. Works in both server (Node) and client (browser)
// contexts. Every line is tagged with a scope so output can be filtered per
// subsystem, e.g. grep '\[repo\]' or grep '\[actions\]'.
//
// On the server, lines are ALSO appended to logs/home-projects.log. The
// terminal is fine for watching live, but a file is what makes a past failure
// diagnosable after the fact. On AWS Lambda the filesystem is read-only, so the
// file sink is skipped there and CloudWatch gets the console output instead.

type LogLevel = "debug" | "info" | "warn" | "error";

const isServer = typeof window === "undefined";

// Resolved lazily and cached: importing node:fs at module scope would break
// this module for client components that import the same logger.
let appendLine: ((line: string) => void) | null | undefined;

function getAppender(): ((line: string) => void) | null {
  if (appendLine !== undefined) return appendLine;
  if (!isServer || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VITEST) {
    appendLine = null;
    return appendLine;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("fs") as typeof import("fs");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require("path") as typeof import("path");
    const dir = path.join(process.cwd(), "logs");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, "home-projects.log");
    appendLine = (line: string) => {
      try {
        fs.appendFileSync(file, line + "\n");
      } catch {
        // Never let logging failures break a request.
      }
    };
  } catch {
    appendLine = null;
  }
  return appendLine;
}

function serialize(data: unknown): string {
  try {
    return JSON.stringify(
      data,
      (_key, value) => {
        if (typeof value === "bigint") return value.toString();
        if (value instanceof Error) {
          return { name: value.name, message: value.message, stack: value.stack };
        }
        return value;
      },
      2,
    );
  } catch {
    return String(data);
  }
}

function emit(level: LogLevel, scope: string, message: string, data?: unknown) {
  const prefix = `[${new Date().toISOString()}] [${level.toUpperCase()}] [${scope}] ${message}`;
  const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  if (data !== undefined) {
    fn(prefix, data);
  } else {
    fn(prefix);
  }

  const append = getAppender();
  if (append) {
    append(data !== undefined ? `${prefix} ${serialize(data)}` : prefix);
  }
}

export function scopedLogger(scope: string) {
  return {
    debug: (message: string, data?: unknown) => emit("debug", scope, message, data),
    info: (message: string, data?: unknown) => emit("info", scope, message, data),
    warn: (message: string, data?: unknown) => emit("warn", scope, message, data),
    error: (message: string, data?: unknown) => emit("error", scope, message, data),
  };
}
