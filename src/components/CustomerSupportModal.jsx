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
      containerClassName="coral-page w-full max-w-md h-[min(560px,85dvh)] max-h-[90dvh] fintech-card rounded-3xl flex flex-col overflow-hidden animate-modal-in"
    >
      {/* Header */}
      <div className="bg-[#0d1424] px-4 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400">
            <Headphones className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span id="support-modal-title" className="font-bold text-white text-sm">CRVPER Support Desk</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
            </div>
            <p className="text-[11px] text-slate-400">Online 24/7 • Direct admin assistance</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close support chat"
          className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Notice */}
      <div className="bg-blue-500/8 border-b border-blue-500/15 px-4 py-2 flex items-center gap-2 text-xs text-blue-200">
        <ShieldCheck className="w-4 h-4 shrink-0 text-blue-400" />
        <span>Support tickets are reviewed directly by official admins.</span>
      </div>

      {/* Messages */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#080e1a]/60">
        {messages.map((m) => {
          const isAdmin = m.sender === 'admin';
          return (
            <div
              key={m.id}
              className={`flex flex-col ${isAdmin ? 'items-start' : 'items-end'}`}
            >
              <div
                className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                  isAdmin
                    ? 'bg-[#121b2f] text-slate-200 border border-slate-700/60 rounded-tl-sm'
                    : 'bg-gradient-to-r from-blue-600 to-violet-600 text-white rounded-tr-sm shadow-glow-blue'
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
      <form onSubmit={handleSend} className="p-3 bg-[#0d1424] border-t border-slate-800/80 flex items-center gap-2">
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
          className="btn-primary w-10 h-10 shrink-0 flex items-center justify-center"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </AccessibleModal>
  );
}
