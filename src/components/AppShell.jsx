import React, { useState, useRef } from 'react';
import { Headphones } from 'lucide-react';
import BottomNav from './BottomNav';
import ConnectionOverlay from './ConnectionOverlay';
import { sounds } from '../services/audio';

/**
 * Persistent AppShell that remains mounted across Home, Activity, Promotion,
 * Account, Wallet, Deposit, and Withdraw routes so BottomNav NEVER vanishes.
 * Compact draggable support FAB hides automatically inside full-screen games.
 */
export default function AppShell({
  activeTab,
  showBottomNav = true,
  showFloatingWidget = true,
  dark = false,
  onChangeTab,
  onOpenSupport,
  children
}) {
  const [fabPos, setFabPos] = useState({ right: 12, bottom: 96 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origRight: 12, origBottom: 96, moved: false });

  const handlePointerDown = (e) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origRight: fabPos.right,
      origBottom: fabPos.bottom,
      moved: false
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;

    const maxRight = Math.max(12, window.innerWidth - 56);
    const maxBottom = Math.max(90, window.innerHeight - 120);
    setFabPos({
      right: Math.min(maxRight, Math.max(8, dragRef.current.origRight - dx)),
      bottom: Math.min(maxBottom, Math.max(84, dragRef.current.origBottom - dy))
    });
  };

  const handlePointerUp = () => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved && onOpenSupport) {
      sounds.playClick();
      onOpenSupport();
    }
  };

  return (
    <div
      className="theme-dark min-h-[100dvh] w-full flex flex-col relative bg-[#070a0f] text-slate-100"
    >
      <ConnectionOverlay dark={true} />

      <div className={`flex-1 w-full ${showBottomNav ? 'pb-shell' : ''}`}>
        {children}
      </div>

      {/* Compact, non-blocking draggable Support FAB (hidden in full-screen games like Aviator) */}
      {showFloatingWidget && showBottomNav && (
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => { dragRef.current.active = false; }}
          aria-label="Open 24/7 Support (draggable)"
          title="24/7 Support • Drag to move"
          style={{
            right: `${fabPos.right}px`,
            bottom: `calc(${fabPos.bottom}px + env(safe-area-inset-bottom, 0px))`
          }}
          className="fixed z-30 w-11 h-11 rounded-full bg-[#121a2a] border border-amber-300/40 shadow-[0_8px_20px_-4px_rgba(0,0,0,0.65)] text-[#f0ca6c] flex items-center justify-center touch-none cursor-grab active:cursor-grabbing active:scale-95 transition-shadow hover:border-amber-300/70"
        >
          <Headphones className="w-5 h-5" />
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[#121a2a]" />
        </button>
      )}

      {showBottomNav && (
        <BottomNav activeTab={activeTab} onChangeTab={onChangeTab} />
      )}
    </div>
  );
}
