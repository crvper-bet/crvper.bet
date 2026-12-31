import React, { useState, useEffect, useRef } from 'react';
import { X, Send, ShieldCheck, Headphones } from 'lucide-react';
import { storage } from '../services/storage';
import { useAuth } from '../context/AuthContext';
import { AccessibleModal } from './ui/DesignSystem';

export default function CustomerSupportModal({ isOpen, onClose }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !user) return;

    const loadChat = async () => {
      const chat = await storage.getUserChatAsync(user.id);
      setMessages(chat?.messages || []);
    };

    loadChat();

    const handleSupportUpdated = async (e) => {
      if (e.detail?.userId && String(e.detail.userId) !== String(user.id)) return;
      const chat = await storage.getUserChatAsync(user.id);
      setMessages(chat?.messages || []);
    };

    window.addEventListener('crvper_support_updated', handleSupportUpdated);
    return () => window.removeEventListener('crvper_support_updated', handleSupportUpdated);
  }, [isOpen, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!isOpen) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || !user) return;
    const textToSend = input.trim();
    setInput('');
    await storage.sendSupportMessage(user.id, user.phone, textToSend, 'user');
    const updated = await storage.getUserChatAsync(user.id);
    setMessages(updated?.messages || []);
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="support-modal-title"
      backdropClassName="bg-slate-950/75 backdrop-blur-sm"
      containerClassName="w-full max-w-md h-[min(560px,85dvh)] max-h-[90dvh] obsidian-card border border-white/15 rounded-3xl flex flex-col overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] animate-modal-in"
    >
      {/* Obsidian Header */}
      <div className="obsidian-header text-white px-4 py-3.5 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#f0ca6c]/15 border border-[#f0ca6c]/35 flex items-center justify-center text-[#f0ca6c]">
            <Headphones className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span id="support-modal-title" className="font-extrabold text-white text-sm tracking-tight">
                Crvper.bet Support
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-emerald-400/30" />
            </div>
            <p className="text-[11px] text-emerald-300 font-medium">Online 24/7 • Direct assistance</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close support chat"
          className="w-9 h-9 flex items-center justify-center rounded-xl bg-[#161f2f] hover:bg-white/15 border border-white/10 text-slate-200 transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Notice */}
      <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-4 py-2 flex items-center gap-2 text-xs text-emerald-200 font-medium">
        <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
        <span>Support tickets are reviewed directly by official admins.</span>
      </div>

      {/* Messages */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#070a0f]">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="w-12 h-12 rounded-2xl bg-[#f0ca6c]/15 border border-[#f0ca6c]/30 flex items-center justify-center text-[#f0ca6c] mb-3">
              <Headphones className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-white">How can we help you today?</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Ask about deposits, withdrawals, game rounds, or account verification.
            </p>
          </div>
        )}
        {messages.map((m) => {
          const isAdmin = m.sender === 'admin';
          return (
            <div
              key={m.id}
              className={`flex flex-col ${isAdmin ? 'items-start' : 'items-end'}`}
            >
              <div
                className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed shadow-sm ${
                  isAdmin
                    ? 'bg-[#161f2f] text-slate-100 border border-white/10 rounded-tl-sm'
                    : 'bg-gradient-to-r from-[#f0ca6c] to-[#d4a546] text-[#0b0e14] font-medium rounded-tr-sm'
                }`}
              >
                {m.text}
              </div>
              <span className="text-[11px] text-slate-500 mt-1 px-1">
                {isAdmin ? 'Support Agent' : 'You'} • {m.time}
              </span>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="p-3 bg-[#0e141f] border-t border-white/10 flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-label="Support message"
          placeholder="Describe your question or issue..."
          className="fintech-input py-2.5"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          aria-label="Send message"
          className="btn-primary w-11 h-11 shrink-0 flex items-center justify-center"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </AccessibleModal>
  );
}
