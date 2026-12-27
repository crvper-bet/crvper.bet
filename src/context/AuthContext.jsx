import React, { createContext, useContext, useState, useEffect } from 'react';
import { storage } from '../services/storage';
import {
  GENERIC_AUTH_ERROR,
  assertRateLimitAllowed,
  clearRateLimit,
  getCurrentSessionId,
  recordRateLimitAttempt
} from '../services/security';

const AuthContext = createContext();

const ADMIN_AUTH_KEY = 'crvper_admin_auth_v1';
const LEGACY_ADMIN_AUTH_KEY = 'crvper_admin_auth';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => storage.getCurrentUser());
  const [adminLoggedIn, setAdminLoggedIn] = useState(() => {
    return (
      localStorage.getItem(ADMIN_AUTH_KEY) === 'true' ||
      localStorage.getItem(LEGACY_ADMIN_AUTH_KEY) === 'true'
    );
  });
  const [promoter, setPromoter] = useState(() => storage.getCurrentPromoter());
  const [showCompulsoryModal, setShowCompulsoryModal] = useState(false);
  const [walletFlash, setWalletFlash] = useState(null); // { amount, type: 'up' | 'down' }

  // Listen to cross-component wallet updates & remote session revocation
  useEffect(() => {
    const handleWalletDelta = (e) => {
      const fresh = storage.getCurrentUser();
      if (!e?.detail || typeof e.detail.newBalance !== 'number') {
        if (fresh) setUser(fresh);
        return;
      }
      const { newBalance, deltaAmount } = e.detail;
      setUser(prev => {
        if (fresh) return { ...fresh, walletBalance: newBalance };
        return prev ? { ...prev, walletBalance: newBalance } : null;
      });
      if (deltaAmount > 0) {
        setWalletFlash({ amount: `+₹${Number(deltaAmount).toFixed(2)}`, type: 'up' });
      } else if (deltaAmount < 0) {
        setWalletFlash({ amount: `-₹${Math.abs(Number(deltaAmount)).toFixed(2)}`, type: 'down' });
      }
      setTimeout(() => setWalletFlash(null), 1800);
    };

    const handleUserUpdate = () => {
      setUser(storage.getCurrentUser());
    };

    const handlePromoterUpdate = () => {
      setPromoter(storage.getCurrentPromoter());
    };

    const handleSessionRevoked = (e) => {
      const detail = e?.detail || {};
      const curr = storage.getCurrentUser();
      if (!curr || !detail.userId || String(curr.id) !== String(detail.userId)) return;
      const mySessionId = getCurrentSessionId();
      if (
        (detail.sessionId && detail.sessionId === mySessionId) ||
        (detail.keepSessionId && detail.keepSessionId !== mySessionId)
      ) {
        storage.setCurrentUser(null);
        setUser(null);
      }
    };

    window.addEventListener('crvper_wallet_delta', handleWalletDelta);
    window.addEventListener('crvper_user_updated', handleUserUpdate);
    window.addEventListener('crvper_promoter_updated', handlePromoterUpdate);
    window.addEventListener('crvper_session_revoked', handleSessionRevoked);

    return () => {
      window.removeEventListener('crvper_wallet_delta', handleWalletDelta);
      window.removeEventListener('crvper_user_updated', handleUserUpdate);
      window.removeEventListener('crvper_promoter_updated', handlePromoterUpdate);
      window.removeEventListener('crvper_session_revoked', handleSessionRevoked);
    };
  }, []);

  // Verify HttpOnly server admin session if local flag is present
  useEffect(() => {
    if (!adminLoggedIn || typeof fetch === 'undefined') return;
    fetch('/api/admin-auth', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.authenticated === false && !import.meta.env?.DEV) {
          localStorage.removeItem(ADMIN_AUTH_KEY);
          localStorage.removeItem(LEGACY_ADMIN_AUTH_KEY);
          setAdminLoggedIn(false);
        }
      })
      .catch(() => {});
  }, [adminLoggedIn]);

  const login = async (phone, password) => {
    const logged = await storage.loginUser(phone, password);
    setUser(logged);
    return logged;
  };

  const register = async (phone, password, inviteCode) => {
    const created = await storage.registerUser({ phone, password, inviteCode });
    setUser(created);
    return created;
  };

  const logout = () => {
    const cur = storage.getCurrentUser();
    const sid = getCurrentSessionId();
    if (cur?.id && sid) {
      try { storage.revokeDeviceSession(cur.id, sid); } catch {}
    }
    storage.setCurrentUser(null);
    setUser(null);
  };

  // Server-backed admin authentication (never embeds VITE_ADMIN_* secrets in production bundle)
  const loginAdmin = async (username, password) => {
    const rateKey = 'admin_portal_login';
    assertRateLimitAllowed(rateKey, { maxAttempts: 6, windowMs: 300_000, lockMs: 300_000 });

    const res = await fetch('/api/admin-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username, password })
    });

    if (res.ok) {
      clearRateLimit(rateKey);
      localStorage.setItem(ADMIN_AUTH_KEY, 'true');
      localStorage.removeItem(LEGACY_ADMIN_AUTH_KEY);
      setAdminLoggedIn(true);
      return true;
    }

    const payload = await res.json().catch(() => ({}));
    if (res.status === 429) {
      throw new Error(payload.error || 'Too many login attempts. Please wait and try again.');
    }
    if (res.status === 503 && payload.code === 'ADMIN_ENV_MISSING') {
      throw new Error(payload.error);
    }
    recordRateLimitAttempt(rateKey, { maxAttempts: 6, windowMs: 300_000, lockMs: 300_000 });
    throw new Error(GENERIC_AUTH_ERROR);
  };

  const logoutAdmin = () => {
    localStorage.removeItem(ADMIN_AUTH_KEY);
    localStorage.removeItem(LEGACY_ADMIN_AUTH_KEY);
    setAdminLoggedIn(false);
    if (typeof fetch !== 'undefined') {
      fetch('/api/admin-auth', { method: 'DELETE', credentials: 'include' }).catch(() => {});
    }
  };

  const loginPromoter = async (phone, password) => {
    const p = await storage.loginPromoter(phone, password);
    setPromoter(p);
    return p;
  };

  const registerPromoter = async (phone, socialUsername, password) => {
    const p = await storage.registerPromoter({ phone, socialUsername, password });
    setPromoter(p);
    return p;
  };

  const logoutPromoter = () => {
    storage.setCurrentPromoter(null);
    setPromoter(null);
  };

  // Direct wallet modifier with immediate reactive broadcast
  const modifyBalance = (deltaAmount, reason) => {
    if (!user) return null;
    return storage.updateWalletBalance(user.id, deltaAmount, reason);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        adminLoggedIn,
        promoter,
        walletFlash,
        showCompulsoryModal,
        setShowCompulsoryModal,
        login,
        register,
        logout,
        loginAdmin,
        logoutAdmin,
        loginPromoter,
        registerPromoter,
        logoutPromoter,
        modifyBalance,
        refreshUser: () => setUser(storage.getCurrentUser())
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
