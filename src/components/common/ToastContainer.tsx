import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '../../store/useToastStore';

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-2xl backdrop-blur ${
            t.tone === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100'
              : t.tone === 'error'
                ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
                : t.tone === 'warning'
                  ? 'border-amber-500/40 bg-amber-950/90 text-amber-100'
                  : 'border-zinc-700 bg-zinc-900/95 text-zinc-100'
          }`}
        >
          {t.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : t.tone === 'error' || t.tone === 'warning' ? (
            <AlertCircle
              className={`h-4 w-4 shrink-0 ${
                t.tone === 'error' ? 'text-rose-400' : 'text-amber-400'
              }`}
            />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-sky-400" />
          )}
          <span className="flex-1 text-xs font-medium leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
