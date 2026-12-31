import React, { useEffect, useRef, useState } from 'react';

export interface BalanceTickerProps {
  value: number;
  currency?: string;
  decimals?: number;
  hidden?: boolean;
  className?: string;
  sizeClassName?: string;
}

interface FloatingDelta {
  id: number;
  text: string;
  positive: boolean;
}

function formatInr(amount: number, currency: string, decimals: number): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `${currency}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`;
}

export function BalanceTicker({
  value,
  currency = '₹',
  decimals = 2,
  hidden = false,
  className = '',
  sizeClassName = 'text-2xl sm:text-3xl font-extrabold'
}: BalanceTickerProps) {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : 0;
  const prevRef = useRef<number>(numeric);
  const idRef = useRef<number>(1);
  const [delta, setDelta] = useState<FloatingDelta | null>(null);

  useEffect(() => {
    const prev = prevRef.current;
    const diff = Number((numeric - prev).toFixed(2));
    prevRef.current = numeric;

    if (Math.abs(diff) < 0.01) return;

    const id = idRef.current++;
    const positive = diff > 0;
    const absStr = Math.abs(diff).toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });

    setDelta({
      id,
      text: `${positive ? '+' : '-'}${currency}${absStr}`,
      positive
    });

    const timer = window.setTimeout(() => {
      setDelta((curr) => (curr && curr.id === id ? null : curr));
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [numeric, currency, decimals]);

  return (
    <span className={`relative inline-flex items-center num-display tabular-nums ${className}`}>
      <span className={`${sizeClassName} tracking-tight leading-none`}>
        {hidden ? `${currency} ••••••` : formatInr(numeric, currency, decimals)}
      </span>

      {delta && !hidden && (
        <span
          key={delta.id}
          role="status"
          aria-live="polite"
          className={`animate-delta-float absolute -top-5 right-0 whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums border shadow-lg ${
            delta.positive
              ? 'bg-emerald-950/95 border-emerald-400/70 text-emerald-300'
              : 'bg-rose-950/95 border-rose-400/70 text-rose-300'
          }`}
        >
          {delta.text}
        </span>
      )}
    </span>
  );
}

export default BalanceTicker;
