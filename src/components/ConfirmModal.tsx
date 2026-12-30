import React, { useState } from 'react';
import { Loader2, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { ConfirmState } from '../types';

interface ConfirmModalProps {
  state: ConfirmState | null;
  onClose: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ state, onClose }) => {
  const [submitting, setSubmitting] = useState(false);

  if (!state || !state.open) return null;

  const isDanger = state.variant === 'danger';

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await state.onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0F2952]/35 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="glass-panel-strong w-full max-w-md rounded-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isDanger
                  ? 'bg-red-100 text-red-700'
                  : 'bg-blue-100 text-[#1D4ED8]'
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3
                id="confirm-modal-title"
                className="text-base font-semibold text-[#0F172A]"
              >
                {state.title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#475569]">
                {state.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1 text-[#64748B] transition-colors hover:bg-blue-50 hover:text-[#0F172A]"
            aria-label="Tutup dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {state.details && state.details.length > 0 && (
          <div className="glass-subtle mt-4 divide-y divide-blue-200/50 rounded-xl px-4 py-1">
            {state.details.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-4 py-2 text-sm"
              >
                <span className="text-[#475569]">{item.label}</span>
                <span className="text-right font-medium text-[#0F172A] tabular-nums">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-10 whitespace-nowrap rounded-xl border border-slate-200 bg-white/80 px-4 text-sm font-medium text-[#1E293B] transition-colors hover:bg-white disabled:opacity-60"
          >
            {state.cancelLabel ?? 'Batal'}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className={`inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold text-white shadow-sm transition-all disabled:opacity-60 ${
              isDanger
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-gradient-to-r from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#0F2952]'
            }`}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{state.confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
