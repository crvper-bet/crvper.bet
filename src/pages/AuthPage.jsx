import React, { useState } from 'react';
import { Eye, EyeOff, Shield, Users, ArrowRight, Zap, Gift, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';

export default function AuthPage({ onAdminClick, onPromoterClick, onComplete }) {
  const { login, register } = useAuth();
  const [isRegister, setIsRegister] = useState(true);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('ref') || '';
  });
  const [agreed, setAgreed] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    sounds.playClick();

    const cleanPhone = phone.trim();
    if (!cleanPhone || cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (!password || password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }

    if (isRegister) {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (!agreed) {
        setError('Please agree to terms and conditions.');
        return;
      }
    }

    setLoading(true);
    try {
      if (isRegister) {
        await register(cleanPhone, password, inviteCode);
        sounds.playRegister();
      } else {
        await login(cleanPhone, password);
        sounds.playLogin();
      }
      if (onComplete) onComplete();
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060b14] flex flex-col items-center justify-center p-4 selection:bg-blue-500/30 selection:text-white relative overflow-hidden">
      {/* Ambient glows */}
      <div className="absolute -top-32 left-1/4 w-96 h-96 bg-blue-600/12 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-violet-600/12 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-[430px] fintech-card rounded-3xl p-6 sm:p-8 relative z-10 animate-fade-up">
        {/* Brand */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2.5 mb-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 p-[1.5px] shadow-glow-blue">
              <div className="w-full h-full bg-[#080e1a] rounded-[10.5px] flex items-center justify-center">
                <Zap className="w-5 h-5 text-blue-400 fill-blue-400/20" />
              </div>
            </div>
            <span className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              CRVPER<span className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">.BET</span>
            </span>
          </div>
          <p className="text-xs text-slate-400">
            {isRegister ? 'Create your account to start in seconds' : 'Sign in to access your vault & games'}
          </p>

          {/* Segmented Tab Switcher */}
          <div className="grid grid-cols-2 bg-[#080e1a] border border-slate-800/90 p-1 rounded-2xl mt-5">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setIsRegister(true);
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-semibold transition-all duration-200 ${
                isRegister
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-glow-blue'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setIsRegister(false);
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-semibold transition-all duration-200 ${
                !isRegister
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-glow-blue'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
          </div>
        </div>

        {/* Signup Bonus Info */}
        {isRegister && (
          <div className="mb-4 p-3 rounded-2xl bg-gradient-to-r from-blue-500/10 to-violet-500/10 border border-blue-500/20 flex items-center gap-2.5 text-xs text-blue-200">
            <div className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-500/25 flex items-center justify-center shrink-0">
              <Gift className="w-3.5 h-3.5 text-blue-300" />
            </div>
            <span className="font-medium leading-snug">
              <strong className="text-white">₹150 Welcome Bonus</strong> credited automatically on registration.
            </span>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center font-medium animate-fade-in">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Phone */}
          <div>
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Mobile Number
            </label>
            <div className="relative flex items-center bg-[#0b1220] border border-slate-700/70 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 rounded-xl overflow-hidden transition-all">
              <div className="flex items-center gap-1.5 px-3 py-2.5 border-r border-slate-800 bg-[#0f172a] text-xs font-semibold text-slate-300 select-none">
                <span className="tabular-nums-mono">+91</span>
              </div>
              <input
                type="tel"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit mobile number"
                className="w-full bg-transparent px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none tabular-nums-mono font-semibold"
                required
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Password
            </label>
            <div className="relative flex items-center bg-[#0b1220] border border-slate-700/70 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 rounded-xl overflow-hidden transition-all">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isRegister ? 'Create a password' : 'Enter your password'}
                className="w-full bg-transparent px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="p-2.5 text-slate-400 hover:text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 rounded-lg"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          {isRegister && (
            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Confirm Password
              </label>
              <div className="relative flex items-center bg-[#0b1220] border border-slate-700/70 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 rounded-xl overflow-hidden transition-all">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full bg-transparent px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  className="p-2.5 text-slate-400 hover:text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 rounded-lg"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {/* Invite Code */}
          {isRegister && (
            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Referral Code <span className="text-slate-600 normal-case font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Enter invite code"
                className="fintech-input tabular-nums-mono uppercase"
              />
              {inviteCode && (
                <p className="text-[11px] text-emerald-400 mt-1.5 flex items-center gap-1 font-medium">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Referral reward linked to your first deposit.</span>
                </p>
              )}
            </div>
          )}

          {/* Terms */}
          {isRegister && (
            <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 rounded border-slate-700 text-blue-500 focus:ring-blue-500/30 bg-[#0b1220]"
              />
              <span className="text-[11px] text-slate-400 leading-relaxed">
                I confirm I am 18+ and accept the <span className="text-blue-400 font-semibold">Terms of Service</span> &amp; Fair Play Policy.
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full mt-2 py-3 px-4 text-sm flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Please wait...</span>
              </>
            ) : (
              <>
                <span>{isRegister ? 'Create Account & Claim ₹150' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer Portal Links */}
        <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
          <button
            type="button"
            onClick={onAdminClick}
            className="hover:text-blue-400 transition flex items-center gap-1.5 font-medium"
          >
            <Shield className="w-3.5 h-3.5 text-blue-400/80" />
            <span>Admin Portal</span>
          </button>

          <button
            type="button"
            onClick={onPromoterClick}
            className="hover:text-violet-400 transition flex items-center gap-1.5 font-medium"
          >
            <Users className="w-3.5 h-3.5 text-violet-400/80" />
            <span>Promoter Hub (20%)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
