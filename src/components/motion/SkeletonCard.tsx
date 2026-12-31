import React from 'react';

export type SkeletonCardVariant = 'history' | 'winners' | 'activity' | 'deposit';

export interface SkeletonCardProps {
  variant?: SkeletonCardVariant;
  rows?: number;
  className?: string;
}

export function SkeletonCard({
  variant = 'history',
  rows = 5,
  className = ''
}: SkeletonCardProps) {
  if (variant === 'deposit') {
    return (
      <div
        aria-busy="true"
        aria-label="Loading deposit details"
        className={`obsidian-card rounded-3xl p-4 sm:p-5 space-y-4 ${className}`}
      >
        <div className="flex items-center justify-between">
          <div className="animate-crv-shimmer h-3.5 w-32 rounded-full" />
          <div className="animate-crv-shimmer h-6 w-24 rounded-full" />
        </div>
        <div className="animate-crv-shimmer w-[220px] h-[220px] mx-auto rounded-2xl" />
        <div className="animate-crv-shimmer h-14 w-full rounded-2xl" />
        <div className="animate-crv-shimmer h-12 w-full rounded-2xl" />
      </div>
    );
  }

  if (variant === 'winners') {
    return (
      <div
        aria-busy="true"
        aria-label="Loading live winners"
        className={`obsidian-card rounded-2xl p-4 space-y-2.5 ${className}`}
      >
        <div className="flex items-center justify-between mb-1">
          <div className="animate-crv-shimmer h-4 w-36 rounded-full" />
          <div className="animate-crv-shimmer h-5 w-14 rounded-full" />
        </div>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="obsidian-subcard rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 h-[54px]"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="animate-crv-shimmer w-7 h-7 rounded-lg shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="animate-crv-shimmer h-3 w-28 rounded-full" />
                <div className="animate-crv-shimmer h-2.5 w-20 rounded-full" />
              </div>
            </div>
            <div className="animate-crv-shimmer h-4 w-16 rounded-full shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'activity') {
    return (
      <div
        aria-busy="true"
        aria-label="Loading activity records"
        className={`space-y-2.5 ${className}`}
      >
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="obsidian-card rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 h-[68px]"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="animate-crv-shimmer w-10 h-10 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="animate-crv-shimmer h-3.5 w-32 rounded-full" />
                <div className="animate-crv-shimmer h-2.5 w-24 rounded-full" />
              </div>
            </div>
            <div className="space-y-1.5 text-right shrink-0">
              <div className="animate-crv-shimmer h-3.5 w-16 rounded-full ml-auto" />
              <div className="animate-crv-shimmer h-4 w-14 rounded-full ml-auto" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Default: 'history' (WinGo Game History / My Bets rows)
  return (
    <div
      aria-busy="true"
      aria-label="Loading round history"
      className={`obsidian-card rounded-2xl overflow-hidden ${className}`}
    >
      <div className="animate-crv-shimmer h-9 w-full rounded-none" />
      <div className="divide-y divide-slate-800/80">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="px-3 py-2.5 flex items-center justify-between gap-3 h-[44px]"
          >
            <div className="animate-crv-shimmer h-3 w-28 rounded-full" />
            <div className="animate-crv-shimmer h-4 w-6 rounded-full" />
            <div className="animate-crv-shimmer h-3 w-12 rounded-full" />
            <div className="animate-crv-shimmer h-3 w-6 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default SkeletonCard;
