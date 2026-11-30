"use client";

import { useCallback, useState } from "react";

interface ConfirmState {
  message: string;
  danger: boolean;
  resolve: (value: boolean) => void;
}

export function useConfirm() {
  const [state, setState] = useState<ConfirmState | null>(null);

  const confirm = useCallback((message: string, options?: { danger?: boolean }) => {
    return new Promise<boolean>((resolve) => {
      setState({ message, danger: options?.danger ?? true, resolve });
    });
  }, []);

  function settle(value: boolean) {
    state?.resolve(value);
    setState(null);
  }

  const dialog = state ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={() => settle(false)}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-xl bg-[var(--surface)] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm text-[var(--ink)] normal-case">{state.message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => settle(false)}
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm hover:bg-[var(--bg)]"
          >
            Cancel
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => settle(true)}
            className={`rounded-lg px-3 py-1.5 text-sm text-white ${
              state.danger
                ? "bg-[var(--danger)] hover:opacity-90"
                : "bg-[var(--accent)] hover:opacity-90"
            }`}
          >
            {state.danger ? "Delete" : "Confirm"}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { confirm, dialog };
}
