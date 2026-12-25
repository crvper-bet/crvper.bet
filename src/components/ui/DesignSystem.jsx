import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';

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
    className: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-400',
    icon: CheckCircle2
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-400',
    icon: CheckCircle2
  },
  APPROVED: {
    label: 'Confirmed',
    className: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-400',
    icon: CheckCircle2
  },
  CONFIRMED: {
    label: 'Confirmed',
    className: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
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
    className: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
    dot: 'bg-amber-400',
    icon: Clock
  },
  REJECTED: {
    label: 'Rejected',
    className: 'bg-rose-500/12 text-rose-300 border-rose-500/30',
    dot: 'bg-rose-400',
    icon: XCircle
  },
  FAILED: {
    label: 'Rejected',
    className: 'bg-rose-500/12 text-rose-300 border-rose-500/30',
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
    blue: 'bg-blue-500/12 text-blue-400 border-blue-500/20',
    violet: 'bg-violet-500/12 text-violet-400 border-violet-500/20',
    emerald: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/20',
    amber: 'bg-amber-500/12 text-amber-400 border-amber-500/20',
    rose: 'bg-rose-500/12 text-rose-400 border-rose-500/20'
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
    <div className="flex flex-col items-center justify-center text-center py-10 px-4 rounded-2xl border border-slate-800/70 bg-[#0b1220]/50">
      {Icon && (
        <div className="w-11 h-11 rounded-2xl bg-slate-800/70 border border-slate-700/60 flex items-center justify-center text-slate-400 mb-3">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <p className="text-sm font-semibold text-slate-200">{title}</p>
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
    <div className="w-full" style={{ height }}>
      <div className="h-full flex items-end justify-between gap-2 sm:gap-3 pt-4 pb-6 relative">
        {/* Horizontal guide lines */}
        <div className="absolute inset-x-0 top-4 bottom-6 flex flex-col justify-between pointer-events-none">
          <div className="border-t border-dashed border-slate-800/80" />
          <div className="border-t border-dashed border-slate-800/80" />
          <div className="border-t border-slate-800/80" />
        </div>

        {data.map((item, idx) => {
          const val = Number(item.value || 0);
          const pct = Math.max(val > 0 ? 6 : 2, Math.round((val / max) * 100));
          return (
            <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full relative group z-10 min-w-0">
              <div className="text-[10px] tabular-nums-mono text-slate-300 font-semibold mb-1.5 opacity-90 group-hover:opacity-100 truncate max-w-full">
                {item.displayValue ?? `₹${val.toLocaleString('en-IN')}`}
              </div>
              <div
                className={`w-full max-w-[44px] rounded-t-lg transition-all duration-500 ${item.barClass || 'bg-gradient-to-t from-blue-600/80 to-violet-500'}`}
                style={{ height: `${pct}%` }}
                title={`${item.label}: ${item.displayValue ?? val}`}
              />
              <span className="absolute -bottom-5 text-[10px] font-medium text-slate-400 truncate max-w-full">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
