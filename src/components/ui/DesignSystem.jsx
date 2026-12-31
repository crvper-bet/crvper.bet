import React, { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { AlertCircle, CheckCircle2, Clock, Info, Loader2, X, XCircle } from 'lucide-react';

/**
 * Merge Tailwind utility classes cleanly without conflicts.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Smoothly animates numeric balance transitions using requestAnimationFrame.
 * Lightweight, zero dependencies, respects prefers-reduced-motion.
 */
export function AnimatedNumber({
  value = 0,
  prefix = '',
  suffix = '',
  decimals = 2,
  duration = 520,
  className = ''
}) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    const startVal = prevRef.current;
    const diff = target - startVal;
    if (Math.abs(diff) < 0.005) {
      setDisplay(target);
      prevRef.current = target;
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(target);
      prevRef.current = target;
      return;
    }

    let rafId = null;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + diff * eased;
      setDisplay(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(target);
        prevRef.current = target;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      prevRef.current = target;
    };
  }, [target, duration]);

  const formatted = display.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });

  return (
    <span className={`tabular-nums-mono ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Unified fintech status badge across User, Promoter, and Admin views.
 */
const STATUS_STYLES = {
  SUCCESSFUL: {
    label: 'Successful',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    dot: 'bg-emerald-400',
    icon: CheckCircle2
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    dot: 'bg-emerald-400',
    icon: CheckCircle2
  },
  APPROVED: {
    label: 'Confirmed',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    dot: 'bg-emerald-400',
    icon: CheckCircle2
  },
  CONFIRMED: {
    label: 'Confirmed',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    dot: 'bg-emerald-400',
    icon: CheckCircle2
  },
  PROCESSING: {
    label: 'Processing',
    className: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
    dot: 'bg-blue-400',
    icon: Loader2,
    spin: true
  },
  PENDING: {
    label: 'Pending',
    className: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    dot: 'bg-amber-400',
    icon: Clock
  },
  REJECTED: {
    label: 'Rejected',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    dot: 'bg-rose-400',
    icon: XCircle
  },
  FAILED: {
    label: 'Rejected',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    dot: 'bg-rose-400',
    icon: XCircle
  }
};

export function StatusBadge({ status, labelOverride, showIcon = true, className = '' }) {
  const key = String(status || 'PENDING').trim().toUpperCase();
  const cfg = STATUS_STYLES[key] || STATUS_STYLES.PENDING;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${cfg.className} ${className}`}
    >
      {showIcon ? (
        <Icon className={`w-3 h-3 shrink-0 ${cfg.spin ? 'animate-spin' : ''}`} />
      ) : (
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      )}
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}

/**
 * Reusable KPI Stat Card for Dashboards (Admin, Promoter, Home).
 */
export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'blue',
  className = ''
}) {
  const accents = {
    blue: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
    violet: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    amber: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    rose: 'bg-rose-500/15 text-rose-300 border-rose-500/25'
  };
  const iconStyle = accents[accent] || accents.blue;

  return (
    <div className={`fintech-card-hover rounded-2xl p-4 sm:p-5 relative overflow-hidden ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider leading-tight">
          {label}
        </span>
        {Icon && (
          <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${iconStyle}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
      <div className="mt-2.5 text-xl sm:text-2xl font-bold text-white tracking-tight">
        {value}
      </div>
      {subtext && (
        <div className="mt-1 text-[11px] text-slate-400 font-medium truncate">
          {subtext}
        </div>
      )}
    </div>
  );
}

/**
 * Lightweight animated skeleton loader block.
 */
export function Skeleton({ className = 'h-4 w-full rounded-lg' }) {
  return <div className={`skeleton-shimmer ${className}`} aria-hidden="true" />;
}

/**
 * Clean Empty State block.
 */
export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4 rounded-2xl border border-white/10 obsidian-card">
      {Icon && (
        <div className="w-11 h-11 rounded-2xl bg-[#f0ca6c]/15 border border-[#f0ca6c]/30 flex items-center justify-center text-[#f0ca6c] mb-3">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <p className="text-sm font-semibold text-white">{title}</p>
      {description && (
        <p className="text-xs text-slate-400 mt-1 max-w-xs">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/**
 * Crisp responsive SVG bar chart for Admin analytics (zero dependencies).
 */
export function MiniBarChart({ data = [], height = 160 }) {
  const max = Math.max(1, ...data.map((d) => Number(d.value || 0)));
  return (
    <div className="w-full" style={{ minHeight: height }}>
      <div className="flex items-end justify-between gap-2 sm:gap-3 pt-4 pb-2 relative" style={{ height: Math.max(110, height - 28) }}>
        {/* Horizontal guide lines */}
        <div className="absolute inset-x-0 top-4 bottom-2 flex flex-col justify-between pointer-events-none">
          <div className="border-t border-dashed border-slate-800/80" />
          <div className="border-t border-dashed border-slate-800/80" />
          <div className="border-t border-slate-800/80" />
        </div>

        {data.map((item, idx) => {
          const val = Number(item.value || 0);
          const pct = Math.max(val > 0 ? 8 : 3, Math.round((val / max) * 100));
          return (
            <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full relative group z-10 min-w-0">
              <div className="text-[11px] tabular-nums-mono text-slate-300 font-semibold mb-1.5 truncate max-w-full">
                {item.displayValue ?? `₹${val.toLocaleString('en-IN')}`}
              </div>
              <div
                className={cn('w-full max-w-[44px] rounded-t-lg transition-all duration-500', item.barClass || 'bg-gradient-to-t from-blue-600/80 to-violet-500')}
                style={{ height: `${pct}%` }}
                aria-label={`${item.label}: ${item.displayValue ?? val}`}
                title={`${item.label}: ${item.displayValue ?? val}`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 sm:gap-3 border-t border-slate-800/60 pt-1.5">
        {data.map((item, idx) => (
          <span key={idx} className="flex-1 text-center text-[11px] font-medium text-slate-400 truncate min-w-0">
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Accessible modal shell with role="dialog", aria-modal, Escape close, and focus restoration.
 */
export function AccessibleModal({
  isOpen,
  onClose,
  labelledBy,
  align = 'center',
  backdropClassName = 'bg-black/75 backdrop-blur-md',
  containerClassName = '',
  children
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevActive = document.activeElement;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const raf = requestAnimationFrame(() => {
      const target = containerRef.current?.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (target && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      if (prevActive && typeof prevActive.focus === 'function') {
        prevActive.focus({ preventScroll: true });
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex justify-center modal-backdrop-sync',
        align === 'bottom' ? 'items-end p-0 sm:p-4' : 'items-center p-4',
        backdropClassName
      )}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={cn('modal-panel-sync', containerClassName)}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Global non-blocking Toast notification dispatcher (replaces browser alert()).
 */
export function showToast(message, type = 'error', duration = 3800) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('crvper_toast', {
      detail: {
        id: Date.now() + Math.random(),
        message: String(message || ''),
        type,
        duration
      }
    })
  );
}

export function ToastViewport() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const onToast = (e) => {
      const item = e.detail;
      if (!item?.message) return;
      setToasts((prev) => [...prev.slice(-3), item]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, item.duration || 3800);
    };
    window.addEventListener('crvper_toast', onToast);
    return () => window.removeEventListener('crvper_toast', onToast);
  }, []);

  if (toasts.length === 0) return null;

  const meta = {
    error: {
      wrap: 'bg-[#1a1019]/95 border-rose-500/45 text-rose-200 shadow-[0_14px_32px_-8px_rgba(244,63,94,0.45)]',
      icon: AlertCircle,
      iconColor: 'text-rose-400'
    },
    success: {
      wrap: 'bg-[#0b1b19]/95 border-emerald-500/45 text-emerald-200 shadow-[0_14px_32px_-8px_rgba(16,185,129,0.4)]',
      icon: CheckCircle2,
      iconColor: 'text-emerald-400'
    },
    info: {
      wrap: 'bg-[#0d1629]/95 border-blue-500/45 text-blue-200 shadow-[0_14px_32px_-8px_rgba(59,130,246,0.4)]',
      icon: Info,
      iconColor: 'text-blue-400'
    }
  };

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[80] flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((t) => {
        const cfg = meta[t.type] || meta.info;
        const Icon = cfg.icon;
        return (
          <div
            key={t.id}
            role={t.type === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border backdrop-blur-xl text-xs font-medium animate-fade-up',
              cfg.wrap
            )}
          >
            <Icon className={cn('w-4 h-4 shrink-0 mt-0.5', cfg.iconColor)} />
            <span className="flex-1 leading-relaxed">{t.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="p-0.5 rounded-lg text-slate-400 hover:text-white transition shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Reusable accessible confirmation dialog (replaces window.confirm()).
 */
export function ConfirmDialog({
  isOpen,
  title = 'Confirm Action',
  description = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel
}) {
  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onCancel}
      labelledBy="confirm-dialog-title"
      backdropClassName="bg-slate-950/75 backdrop-blur-sm"
      containerClassName="w-full max-w-sm obsidian-card border border-white/15 text-slate-100 rounded-3xl p-6 space-y-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] animate-modal-in"
    >
      <div>
        <h3 id="confirm-dialog-title" className="text-base font-extrabold text-white tracking-tight">
          {title}
        </h3>
        {description && (
          <p className="text-xs sm:text-[13px] text-slate-300 mt-1.5 leading-relaxed">{description}</p>
        )}
      </div>
      <div className="flex items-center gap-2.5 pt-1">
        <button type="button" onClick={onCancel} className="btn-ghost flex-1 min-h-[42px] py-2.5 text-xs font-bold">
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={cn(
            'flex-1 min-h-[42px] py-2.5 text-xs font-bold',
            variant === 'danger' ? 'btn-danger' : 'btn-primary'
          )}
        >
          {confirmLabel}
        </button>
      </div>
    </AccessibleModal>
  );
}
