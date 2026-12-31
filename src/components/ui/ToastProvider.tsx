"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type ToastKind = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

const EVENT_NAME = "teeszone:toast";

function emitToast(kind: ToastKind, message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { kind, message } }));
}

export const notify = {
  success: (message: string) => emitToast("success", message),
  error: (message: string) => emitToast("error", message),
  warning: (message: string) => emitToast("warning", message),
  info: (message: string) => emitToast("info", message),
};

export function ToastProvider() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<{ kind?: ToastKind; message?: string }>;
      const msg = String(custom.detail?.message || "").trim();
      if (!msg) return;
      const id = Date.now() + Math.random();
      const kind = custom.detail?.kind || "info";
      setToasts((prev) => [...prev.slice(-3), { id, kind, message: msg }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    };
    window.addEventListener(EVENT_NAME, handler);
    return () => window.removeEventListener(EVENT_NAME, handler);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((t) => {
        const style =
          t.kind === "success"
            ? "border-emerald-200 bg-emerald-50 text-emerald-950"
            : t.kind === "error"
              ? "border-rose-200 bg-rose-50 text-rose-950"
              : t.kind === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-950"
                : "border-line bg-white text-ink";
        const Icon =
          t.kind === "success"
            ? CheckCircle2
            : t.kind === "error" || t.kind === "warning"
              ? AlertCircle
              : Info;
        const iconColor =
          t.kind === "success"
            ? "text-emerald-600"
            : t.kind === "error"
              ? "text-rose-700"
              : t.kind === "warning"
                ? "text-amber-600"
                : "text-[#80011F]";
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-medium shadow-lg ${style}`}
          >
            <Icon size={17} className={`${iconColor} shrink-0 mt-0.5`} />
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              aria-label="Dismiss notification"
              className="rounded p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
