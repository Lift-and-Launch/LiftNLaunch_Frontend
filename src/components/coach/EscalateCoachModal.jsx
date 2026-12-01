import React, { useEffect } from 'react';
import { LifeBuoy, Loader2, X } from 'lucide-react';
import { coachBtn } from './CoachShared';

export const ESCALATE_PRESETS = [
  'Need help prioritizing next steps',
  'Stuck on pricing or revenue model',
  'Want a second opinion on diagnosis',
  'Ready for a live coaching session',
];

/**
 * Shared modal for requesting a human coach escalation from Case Home or Coach Chat.
 */
export default function EscalateCoachModal({
  open,
  reason,
  setReason,
  submitting,
  error,
  onClose,
  onSubmit,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="escalate-coach-title"
        className="w-full max-w-lg rounded-[2rem] bg-white shadow-2xl border border-gray-100 overflow-hidden animate-[fadeInUp_0.3s_ease-out]"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-yellow-400 via-amber-300 to-yellow-500" />
        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl bg-yellow-100 text-yellow-700 flex items-center justify-center shrink-0 shadow-inner">
                <LifeBuoy size={22} />
              </div>
              <div>
                <h2 id="escalate-coach-title" className="text-xl font-black text-gray-900 tracking-tight">
                  Request human coach
                </h2>
                <p className="text-sm text-gray-500 font-medium mt-1 leading-relaxed">
                  A Lift &amp; Launch coach will review your case and follow up. Add context if you’d like.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className={`${coachBtn} p-2 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-700`}
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Quick reasons
            </p>
            <div className="flex flex-wrap gap-2">
              {ESCALATE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={submitting}
                  onClick={() => setReason(preset)}
                  className={`${coachBtn} px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                    reason === preset
                      ? 'bg-yellow-400 border-yellow-400 text-black'
                      : 'bg-gray-50 border-gray-200 text-gray-600 hover:border-yellow-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="escalate-reason"
              className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2"
            >
              Details (optional)
            </label>
            <textarea
              id="escalate-reason"
              rows={4}
              value={reason}
              disabled={submitting}
              onChange={(e) => setReason(e.target.value)}
              placeholder="What would you like help with?"
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-yellow-400/30 focus:border-yellow-400 outline-none font-medium text-sm text-gray-900 placeholder:text-gray-400 resize-none transition-all"
            />
          </div>

          {error && (
            <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={onSubmit}
              disabled={submitting}
              className={`${coachBtn} inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-black text-xs font-black uppercase tracking-widest shadow-md shadow-yellow-400/20`}
            >
              {submitting ? <Loader2 className="animate-spin" size={14} /> : <LifeBuoy size={14} />}
              {submitting ? 'Sending…' : 'Send request'}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className={`${coachBtn} px-5 py-3 rounded-xl border border-gray-200 text-xs font-black uppercase tracking-widest text-gray-500 hover:bg-gray-50`}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
