import React, { useState } from 'react';
import {
  Eye, EyeOff, Shield, Users, ArrowRight, Gift, CheckCircle2,
  Loader2, Lock, AlertCircle, Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import BrandLogo from '../components/BrandLogo';
import { toUserFriendlyError } from '../services/errorMessages';
import { getPasswordChecks, validateNewPassword } from '../services/passwordPolicy';

export default function AuthPage({ onAdminClick, onPromoterClick, onComplete }) {
  const { login, register } = useAuth();
  const [isRegister, setIsRegister] = useState(true);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('ref') || '';
    } catch {
      return '';
    }
  });
  const [agreed, setAgreed] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const switchMode = (registerMode) => {
    if (isRegister === registerMode) return;
    sounds.playClick();
    setIsRegister(registerMode);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    sounds.playClick();

    const cleanPhone = phone.trim();
    if (!cleanPhone || cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (isRegister) {
      const pwdCheck = validateNewPassword(password);
      if (!pwdCheck.ok) {
        setError(pwdCheck.error);
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (!agreed) {
        setError('Please agree to terms and conditions.');
        return;
      }
    } else if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        await register(cleanPhone, password, inviteCode);
        try {
          sessionStorage.setItem('crvper_just_registered', '1');
        } catch {}
        sounds.playRegister();
      } else {
        await login(cleanPhone, password);
        sounds.playLogin();
      }
      if (onComplete) onComplete();
    } catch (err) {
      setError(toUserFriendlyError(err, 'Unable to complete sign in. Please check your details and try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#FFF5F5] text-slate-900 flex flex-col items-center justify-center px-4 py-6 sm:py-10 relative overflow-hidden">
      {/* Subtle ambient coral glow */}
      <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-[480px] h-[280px] bg-gradient-to-b from-rose-300/35 to-transparent rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-rose-200/35 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-[430px] relative z-10 animate-fade-up">
        {/* Card */}
        <div className="bg-white border border-[#F5D6D6] rounded-[28px] p-6 sm:p-8 shadow-[0_18px_48px_-20px_rgba(239,68,68,0.22),0_2px_6px_rgba(15,23,42,0.04)]">
          {/* Brand Header */}
          <div className="text-center mb-6">
            <div className="flex justify-center mb-3">
              <BrandLogo variant="light" size="lg" />
            </div>
            <h1 className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight">
              Online Betting App &amp; Color Trading
            </h1>
            <p className="text-xs text-slate-600 font-medium mt-1 leading-relaxed">
              {isRegister
                ? 'Play WinGo colour prediction, Aviator, Neon Tower, Mines & Plinko with fast UPI deposits.'
                : 'Welcome back — sign in to play WinGo, Aviator, Neon Tower & Mines.'}
            </p>

            {/* Sliding Segmented Tab Switcher */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="relative grid grid-cols-2 bg-[#FFF1F2] border border-[#F7DADA] p-1 rounded-2xl mt-5"
            >
              <span
                aria-hidden="true"
                className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-xl bg-gradient-to-r from-[#FF5A5F] to-[#EF4444] shadow-[0_6px_16px_-6px_rgba(239,68,68,0.55)] transition-transform duration-250 ease-out ${
                  isRegister ? 'translate-x-1' : 'translate-x-[calc(100%+4px)]'
                }`}
              />
              <button
                type="button"
                role="tab"
                aria-selected={isRegister}
                onClick={() => switchMode(true)}
                className={`relative z-10 py-2.5 rounded-xl text-xs sm:text-[13px] font-bold transition-colors duration-200 ${
                  isRegister ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!isRegister}
                onClick={() => switchMode(false)}
                className={`relative z-10 py-2.5 rounded-xl text-xs sm:text-[13px] font-bold transition-colors duration-200 ${
                  !isRegister ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
            </div>
          </div>

          {/* Smooth min-height container prevents jarring vertical jump between tabs */}
          <div className="min-h-[348px] flex flex-col justify-between">
            <div>
              {/* Signup Bonus Strip */}
              {isRegister && (
                <div className="mb-4 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-50 to-orange-50/70 border border-rose-200/80 flex items-center gap-2.5 text-xs animate-fade-in">
                  <div className="w-8 h-8 rounded-xl bg-white border border-rose-200 flex items-center justify-center shrink-0 shadow-sm">
                    <Gift className="w-4 h-4 text-[#EF4444]" />
                  </div>
                  <div className="leading-snug text-slate-700">
                    <strong className="text-slate-900 font-extrabold">₹150 Welcome Bonus</strong>{' '}
                    credited instantly when you join.
                  </div>
                </div>
              )}

              {/* Validation Error */}
              {error && (
                <div
                  role="alert"
                  className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-700 text-xs font-semibold flex items-center gap-2 animate-fade-in"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* Form */}
              <form
                key={isRegister ? 'register-form' : 'login-form'}
                onSubmit={handleSubmit}
                className="space-y-4 animate-fade-in"
                noValidate
              >
                {/* Mobile Number */}
                <div>
                  <label
                    htmlFor="auth-phone"
                    className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5"
                  >
                    Mobile Number
                  </label>
                  <div className="relative flex items-center bg-[#FFF9F9] border border-[#EBCACA] focus-within:bg-white focus-within:border-[#EF4444] focus-within:ring-4 focus-within:ring-rose-500/12 rounded-2xl overflow-hidden transition-all">
                    <div
                      aria-hidden="true"
                      className="flex items-center gap-1.5 px-3.5 py-3 border-r border-[#EBCACA] bg-[#FFF0F0] text-slate-900 select-none shrink-0"
                    >
                      <span className="text-sm font-extrabold tabular-nums tracking-tight text-slate-900">
                        +91
                      </span>
                    </div>
                    <input
                      id="auth-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter 10-digit number"
                      className="w-full min-h-[46px] bg-transparent px-3.5 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 placeholder:font-medium focus:outline-none tabular-nums font-bold tracking-[0.04em]"
                      required
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor="auth-password"
                    className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative flex items-center bg-[#FFF9F9] border border-[#EBCACA] focus-within:bg-white focus-within:border-[#EF4444] focus-within:ring-4 focus-within:ring-rose-500/12 rounded-2xl overflow-hidden transition-all">
                    <div className="pl-3.5 text-slate-400 shrink-0" aria-hidden="true">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="auth-password"
                      type={showPass ? 'text' : 'password'}
                      autoComplete={isRegister ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isRegister ? 'Min 8 chars, letters & 2+ numbers' : 'Enter your password'}
                      aria-describedby={isRegister ? 'password-policy-checklist' : undefined}
                      className="w-full min-h-[46px] bg-transparent px-3 py-3 text-[14px] text-slate-900 placeholder:text-slate-400 font-medium focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Live Password Strength Checklist (Register only) */}
                  {isRegister && (() => {
                    const checks = getPasswordChecks(password);
                    const items = [
                      { ok: checks.minLength, label: 'At least 8 characters' },
                      { ok: checks.hasLetter, label: 'At least 1 letter (a–z / A–Z)' },
                      { ok: checks.hasTwoDigits, label: 'At least 2 numbers (0–9)' },
                      { ok: checks.notAllSame, label: 'No all-same characters (e.g. 11111111)' }
                    ];
                    return (
                      <ul
                        id="password-policy-checklist"
                        aria-label="Password requirements"
                        className="mt-2 grid grid-cols-1 gap-1 px-3 py-2 rounded-xl bg-[#FFF9F9] border border-[#F2D5D5] text-[11px]"
                      >
                        {items.map((item) => (
                          <li
                            key={item.label}
                            className={`flex items-center gap-1.5 font-medium transition-colors ${
                              password.length === 0
                                ? 'text-slate-500'
                                : item.ok
                                ? 'text-emerald-700 font-semibold'
                                : 'text-rose-600'
                            }`}
                          >
                            <CheckCircle2
                              className={`w-3.5 h-3.5 shrink-0 ${
                                password.length === 0
                                  ? 'text-slate-300'
                                  : item.ok
                                  ? 'text-emerald-600'
                                  : 'text-rose-400'
                              }`}
                            />
                            <span>{item.label}</span>
                          </li>
                        ))}
                      </ul>
                    );
                  })()}
                </div>

                {/* Confirm Password (Register only) */}
                {isRegister && (
                  <div>
                    <label
                      htmlFor="auth-confirm"
                      className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <div className="relative flex items-center bg-[#FFF9F9] border border-[#EBCACA] focus-within:bg-white focus-within:border-[#EF4444] focus-within:ring-4 focus-within:ring-rose-500/12 rounded-2xl overflow-hidden transition-all">
                      <div className="pl-3.5 text-slate-400 shrink-0" aria-hidden="true">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        id="auth-confirm"
                        type={showConfirm ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full min-h-[46px] bg-transparent px-3 py-3 text-[14px] text-slate-900 placeholder:text-slate-400 font-medium focus:outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm(!showConfirm)}
                        aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
                      >
                        {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {/* Referral Code (Register only) */}
                {isRegister && (
                  <div>
                    <label
                      htmlFor="auth-ref"
                      className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5"
                    >
                      Referral Code{' '}
                      <span className="text-slate-400 normal-case font-medium">(optional)</span>
                    </label>
                    <input
                      id="auth-ref"
                      type="text"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="Enter invite code if you have one"
                      className="w-full min-h-[46px] bg-[#FFF9F9] border border-[#EBCACA] focus:bg-white focus:border-[#EF4444] focus:ring-4 focus:ring-rose-500/12 rounded-2xl px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 placeholder:font-normal placeholder:normal-case focus:outline-none tabular-nums-mono font-bold uppercase transition-all"
                    />
                    {inviteCode && (
                      <p className="text-[11px] text-emerald-700 mt-1.5 flex items-center gap-1 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Referral reward linked to your first deposit.</span>
                      </p>
                    )}
                  </div>
                )}

                {/* Sign-In reassuring hint to keep visual weight balanced */}
                {!isRegister && (
                  <div className="px-3.5 py-3 rounded-2xl bg-[#FFF6F6] border border-[#F5D6D6] flex items-center gap-2.5 text-xs text-slate-600">
                    <Sparkles className="w-4 h-4 text-[#EF4444] shrink-0" />
                    <span className="leading-snug">
                      Your wallet balance, active bets, and VIP tier sync automatically.
                    </span>
                  </div>
                )}

                {/* Terms (Register only) */}
                {isRegister && (
                  <label className="flex items-start gap-2.5 pt-0.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#EF4444] accent-[#EF4444] focus:ring-rose-500/30"
                    />
                    <span className="text-xs text-slate-600 leading-relaxed">
                      I confirm I am 18+ and accept the{' '}
                      <span className="text-[#EF4444] font-bold">Terms of Service</span> &amp; Fair Play Policy.
                    </span>
                  </label>
                )}

                {/* Submit CTA */}
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full min-h-[48px] mt-1 py-3 px-4 text-sm font-bold flex items-center justify-center gap-2"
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
            </div>

            {/* Footer Portal Links */}
            <div className="mt-6 pt-4 border-t border-[#F5E0E0] flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={onAdminClick}
                className="text-slate-600 hover:text-[#EF4444] transition flex items-center gap-1.5 font-semibold py-1"
              >
                <Shield className="w-3.5 h-3.5 text-slate-500" />
                <span>Admin Portal</span>
              </button>

              <button
                type="button"
                onClick={onPromoterClick}
                className="text-slate-600 hover:text-violet-700 transition flex items-center gap-1.5 font-semibold py-1"
              >
                <Users className="w-3.5 h-3.5 text-violet-600" />
                <span>Promoter Hub (20%)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
