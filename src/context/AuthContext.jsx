import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

import api from '../api/axios';
import {
  isSuperAdmin,
  isPendingAdminSession,
  isPendingOtpSession,
  hasPendingAdminOtp,
  hasPendingOtp,
  parseOtpRequestPayload,
  USER_STORAGE_KEY,
  ADMIN_OTP_SESSION_KEY,
  readPendingOtpSession,
} from '../utils/roles';

const AuthContext = createContext();

const persistVerifiedSession = (userData) => {
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userData));
  sessionStorage.removeItem(ADMIN_OTP_SESSION_KEY);
};

const persistPendingOtpSession = (userData) => {
  sessionStorage.setItem(ADMIN_OTP_SESSION_KEY, JSON.stringify(userData));
  localStorage.removeItem(USER_STORAGE_KEY);
};

const clearAllSessions = () => {
  localStorage.removeItem(USER_STORAGE_KEY);
  sessionStorage.removeItem(ADMIN_OTP_SESSION_KEY);
};

const buildSession = (payload, extras = {}) => ({
  ...payload.user,
  token: payload.token,
  isSubscribed: payload.user?.isSubscribed || false,
  ...extras,
});

/** Merge /auth/me payload — server is source of truth for entitlement & coach fields. */
const mergeApiUser = (existing, apiUser, tokenExtras = {}) => {
  const subscribed =
    apiUser.isSubscribed ?? apiUser.subscription?.isSubscribed ?? existing.isSubscribed ?? false;
  const complimentaryAccess =
    apiUser.subscription?.complimentaryAccess ??
    apiUser.complimentaryAccess ??
    existing.subscription?.complimentaryAccess ??
    null;
  return {
    ...existing,
    ...apiUser,
    isSubscribed: Boolean(subscribed),
    subscription: {
      ...(existing.subscription || {}),
      ...(apiUser.subscription || {}),
      complimentaryAccess,
    },
    adminApprovalStatus: apiUser.adminApprovalStatus ?? existing.adminApprovalStatus,
    ...tokenExtras,
  };
};

/** Attach trial/plan fields from entitlements onto the session user. */
const mergeEntitlementsOntoUser = async (userBase) => {
  try {
    // Dynamic import avoids circular dependency at module load.
    const { fetchEntitlements } = await import("../utils/entitlements");
    const ent = await fetchEntitlements();
    if (!ent) return userBase;
    const complimentaryAccess =
      ent.complimentaryAccess ??
      userBase.subscription?.complimentaryAccess ??
      userBase.complimentaryAccess ??
      null;
    return {
      ...userBase,
      isSubscribed: Boolean(ent.isSubscribed ?? userBase.isSubscribed),
      isTrialing: Boolean(ent.isTrialing),
      trialUsed: Boolean(ent.trialUsed),
      trialEndsAt: ent.trialEndsAt || null,
      trialDaysRemaining: ent.trialDaysRemaining ?? null,
      subscriptionStatus: ent.subscriptionStatus || userBase.subscriptionStatus,
      cancelAtPeriodEnd: Boolean(
        ent.cancelAtPeriodEnd ?? userBase.subscription?.cancelAtPeriodEnd
      ),
      subscription: {
        ...(userBase.subscription || {}),
        plan: ent.plan || userBase.subscription?.plan,
        isSubscribed: Boolean(ent.isSubscribed),
        subscriptionStatus: ent.subscriptionStatus,
        status: ent.subscriptionStatus,
        currentPeriodEnd:
          ent.accessUntil ||
          ent.currentPeriodEnd ||
          ent.trialEndsAt ||
          userBase.subscription?.currentPeriodEnd,
        cancelAtPeriodEnd: Boolean(
          ent.cancelAtPeriodEnd ?? userBase.subscription?.cancelAtPeriodEnd
        ),
        accessUntil: ent.accessUntil || userBase.subscription?.accessUntil || null,
        complimentaryAccess,
      },
    };
  } catch {
    return userBase;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const cancelAdminOtp = useCallback(() => {
    setUser(null);
    clearAllSessions();
  }, []);

  const restorePendingOtp = useCallback(() => {
    const pending = readPendingOtpSession();
    if (pending && isPendingOtpSession(pending)) {
      setUser(pending);
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    const checkAuth = async () => {
      const pending = readPendingOtpSession();
      if (pending && isPendingOtpSession(pending)) {
        setUser(pending);
        setLoading(false);
        return;
      }

      const savedUser = localStorage.getItem(USER_STORAGE_KEY);
      if (!savedUser) {
        setLoading(false);
        return;
      }

      try {
        const userData = JSON.parse(savedUser);

        if (isPendingOtpSession(userData)) {
          clearAllSessions();
          setLoading(false);
          return;
        }

        const response = await api.get('/auth/me');
        if (response.data.success) {
          const merged = mergeApiUser(userData, response.data.user || {}, {
            token: userData.token,
            otpRequired: false,
            adminOtpVerified: true,
          });
          const withEntitlements = await mergeEntitlementsOntoUser(merged);
          setUser(withEntitlements);
          persistVerifiedSession(withEntitlements);
        } else {
          clearAllSessions();
        }
      } catch (error) {
        if (!readPendingOtpSession()) {
          console.error('Auth verification failed:', error);
          clearAllSessions();
        }
      }
      setLoading(false);
    };
    checkAuth();
  }, []);

  const login = async (email, password) => {
    try {
      const response = await api.post('/auth/signin', { email, password });
      const data = response.data;
      const role = data.user?.role;

      // All roles (user, coach, superadmin) may return otpRequired + pending JWT
      if (data.otpRequired) {
        const userData = buildSession(data, {
          otpRequired: true,
          adminOtpVerified: false,
          challengeId: data.challengeId ? String(data.challengeId) : null,
        });
        if (import.meta.env.DEV && data.devOtp) {
          console.info('[otp][dev only]', data.devOtp);
        }
        setUser(userData);
        persistPendingOtpSession(userData);

        if (!userData.challengeId && userData.token) {
          try {
            const reqPath = isSuperAdmin(role) ? '/admin/auth/otp/request' : '/auth/otp/request';
            const otpRes = await api.post(reqPath, {});
            const otpPayload = parseOtpRequestPayload(otpRes.data);
            if (otpPayload?.challengeId) {
              userData.challengeId = String(otpPayload.challengeId);
              if (import.meta.env.DEV && otpPayload.devOtp) {
                console.info('[otp][dev only]', otpPayload.devOtp);
              }
              setUser({ ...userData });
              persistPendingOtpSession(userData);
            }
          } catch (otpError) {
            console.error('OTP request failed:', otpError);
          }
        }

        return { success: true, otpRequired: true, role };
      }

      if (isSuperAdmin(role)) {
        return {
          success: false,
          message: 'Superadmin login requires OTP verification. Please try again.',
        };
      }

      if (data.success) {
        const userData = buildSession(data, {
          otpRequired: false,
          adminOtpVerified: true,
          challengeId: null,
        });
        const withEntitlements = await mergeEntitlementsOntoUser(userData);
        setUser(withEntitlements);
        persistVerifiedSession(withEntitlements);
        return { success: true };
      }

      return { success: false, message: data.message };
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, message: error.response?.data?.message || 'Login failed' };
    }
  };

  const verifyOtpChallenge = async (endpoint, code) => {
    const stored = user || readPendingOtpSession();
    if (!stored?.token || !stored?.challengeId) {
      return { success: false, message: 'No verification is pending. Sign in again.' };
    }

    const normalized = String(code || '').replace(/\D/g, '');
    if (normalized.length !== 6) {
      return { success: false, message: 'Enter the 6-digit code from your email.' };
    }

    try {
      const response = await api.post(endpoint, {
        challengeId: stored.challengeId,
        code: normalized,
      });
      const data = response.data;

      if (data.success && data.token) {
        let userData = {
          ...stored,
          ...(data.user || {}),
          token: data.token,
          otpRequired: false,
          adminOtpVerified: true,
          challengeId: null,
          isSubscribed: data.user?.isSubscribed ?? stored.isSubscribed,
        };

        try {
          const meRes = await api.get('/auth/me');
          if (meRes.data.success && meRes.data.user) {
            userData = mergeApiUser(userData, meRes.data.user, {
              token: data.token,
              otpRequired: false,
              adminOtpVerified: true,
              challengeId: null,
            });
          }
        } catch (meError) {
          console.warn('Could not refresh profile after OTP verify:', meError);
        }

        userData = await mergeEntitlementsOntoUser(userData);
        setUser(userData);
        persistVerifiedSession(userData);
        return { success: true, user: userData };
      }

      return { success: false, message: data.message || 'Invalid verification code' };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Invalid verification code',
      };
    }
  };

  const resendOtpChallenge = async (endpoint) => {
    const stored = user || readPendingOtpSession();
    if (!stored?.token) {
      return { success: false, message: 'No verification is pending. Sign in again.' };
    }

    try {
      const response = await api.post(endpoint, {});
      const payload = parseOtpRequestPayload(response.data);

      if (payload?.challengeId) {
        const updated = {
          ...stored,
          challengeId: String(payload.challengeId),
          otpRequired: true,
          adminOtpVerified: false,
        };
        if (import.meta.env.DEV && payload.devOtp) {
          console.info('[otp][dev only]', payload.devOtp);
        }
        setUser(updated);
        persistPendingOtpSession(updated);
        return { success: true };
      }

      return { success: false, message: response.data?.message || 'Could not resend the code.' };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Could not resend the verification code.',
      };
    }
  };

  const verifyAdminOtp = (code) => verifyOtpChallenge('/admin/auth/otp/verify', code);
  const resendAdminOtp = () => resendOtpChallenge('/admin/auth/otp/request');
  const verifyEmailOtp = (code) => verifyOtpChallenge('/auth/otp/verify', code);
  const resendEmailOtp = () => resendOtpChallenge('/auth/otp/request');

  const register = async (name, email, password, confirmPassword) => {
    try {
      const response = await api.post('/auth/signup', {
        name,
        email,
        password,
        confirmPassword,
      });
      const data = response.data;
      if (data.success) {
        if (data.otpRequired && data.token) {
          const userData = buildSession(data, {
            otpRequired: true,
            adminOtpVerified: false,
            challengeId: data.challengeId ? String(data.challengeId) : null,
          });
          setUser(userData);
          persistPendingOtpSession(userData);
          return {
            success: true,
            otpRequired: true,
            role: userData.role,
            message: data.message,
          };
        }
        return { success: true, message: data.message };
      }
      return { success: false, message: data.message };
    } catch (error) {
      console.error('Signup error:', error);
      return { success: false, message: error.response?.data?.message || 'Signup failed' };
    }
  };

  const subscribe = async (plan = 'starter') => {
    if (!user) return false;
    if (isSuperAdmin(user.role) && !user.adminOtpVerified) return false;

    // Manual activate — admin/dev only. Self-serve users should use Stripe Checkout.
    try {
      const response = await api.post('/subscription/activate', { plan });
      if (response.data.success) {
        await refreshUser();
        return true;
      }
    } catch (error) {
      console.error('Failed to activate subscription on server:', error);
    }
    return false;
  };

  const refreshUser = async () => {
    if (isPendingOtpSession(user)) return null;

    try {
      const response = await api.get('/auth/me');
      if (response.data.success) {
        const savedUser = localStorage.getItem(USER_STORAGE_KEY);
        const userData = savedUser ? JSON.parse(savedUser) : {};
        let updatedUser = mergeApiUser(userData, response.data.user || {}, {
          token: userData.token,
          otpRequired: false,
          adminOtpVerified: true,
        });

        updatedUser = await mergeEntitlementsOntoUser(updatedUser);

        setUser(updatedUser);
        persistVerifiedSession(updatedUser);
        return updatedUser;
      }
    } catch (error) {
      console.error('Failed to refresh user details:', error);
    }
    return null;
  };

  const logout = () => {
    setUser(null);
    clearAllSessions();
  };

  const needsAdminOtp = hasPendingAdminOtp(user);
  const needsEmailOtp = hasPendingOtp(user);

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        register,
        logout,
        subscribe,
        refreshUser,
        loading,
        needsAdminOtp,
        needsEmailOtp,
        verifyAdminOtp,
        resendAdminOtp,
        verifyEmailOtp,
        resendEmailOtp,
        cancelAdminOtp,
        restorePendingOtp,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
