// One status language everywhere: a circle that fills as work advances (Linear-style).
import type { IssueStatus } from "@/lib/types";

export const STATUS_HEX: Record<IssueStatus, string> = {
  backlog: "#a8a29e",
  todo: "#0284c7",
  in_progress: "#d97706",
  done: "#059669",
  wont_do: "#78716c",
};

export default function StatusIcon({
  status,
  size = 14,
  className = "",
  inverse = false,
}: {
  status: IssueStatus;
  size?: number;
  className?: string;
  /** White icon for solid coloured backgrounds. */
  inverse?: boolean;
}) {
  const c = inverse ? "#fff" : STATUS_HEX[status];
  const mark = inverse ? STATUS_HEX[status] : "#fff";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {status === "backlog" && (
        <circle
          cx="8"
          cy="8"
          r="6.25"
          fill="none"
          stroke={c}
          strokeWidth="1.6"
          strokeDasharray="2.4 2.1"
        />
      )}
      {status === "todo" && (
        <circle cx="8" cy="8" r="6.25" fill="none" stroke={c} strokeWidth="1.6" />
      )}
      {status === "in_progress" && (
        <>
          <circle cx="8" cy="8" r="6.25" fill="none" stroke={c} strokeWidth="1.6" />
          <path d="M8 3.5a4.5 4.5 0 0 1 0 9z" fill={c} />
        </>
      )}
      {status === "done" && (
        <>
          <circle cx="8" cy="8" r="7" fill={c} />
          <path
            d="m5 8.2 2 2 4-4.2"
            fill="none"
            stroke={mark}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {status === "wont_do" && (
        <>
          <circle cx="8" cy="8" r="7" fill={c} />
          <path
            d="m5.6 5.6 4.8 4.8m0-4.8-4.8 4.8"
            stroke={mark}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
