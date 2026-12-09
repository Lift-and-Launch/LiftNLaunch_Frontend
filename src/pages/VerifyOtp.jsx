import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isSuperAdmin } from '../utils/roles';

export default function VerifyOtp() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    loading,
    needsEmailOtp,
    verifyEmailOtp,
    resendEmailOtp,
    cancelAdminOtp,
    restorePendingOtp,
  } = useAuth();

  const fromState = location.state?.from;
  const from =
    typeof fromState === 'string'
      ? fromState
      : fromState?.pathname
      ? `${fromState.pathname}${fromState.search || ''}`
      : null;

  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    restorePendingOtp();
  }, [restorePendingOtp]);

  useEffect(() => {
    if (loading || !user || user.otpRequired) return;

    if (isSuperAdmin(user.role)) {
      navigate(from || '/admin/dashboard', { replace: true });
      return;
    }
    if (user.role === 'coach') {
      navigate(from || '/dashboard/coach/caseload', { replace: true });
      return;
    }
    navigate(from || '/dashboard', { replace: true });
  }, [user, loading, navigate, from]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);

    const result = await verifyEmailOtp(otp);
    if (!result.success) {
      setError(result.message || 'Invalid verification code');
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setInfo('');
    setSubmitting(true);
    const result = await resendEmailOtp();
    if (result.success) {
      setInfo('A new verification code was sent to your email.');
      setOtp('');
    } else {
      setError(result.message || 'Could not resend the code.');
    }
    setSubmitting(false);
  };

  if (loading) return null;
  if (user && !user.otpRequired) return null;

  if (!needsEmailOtp) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
        <div className="w-full max-w-md bg-white p-10 rounded-3xl shadow-xl border border-gray-100 text-center space-y-4">
          <h2 className="text-2xl font-black text-gray-900">Verification expired</h2>
          <p className="text-gray-500">Sign in again to receive a new email verification code.</p>
          <Link
            to="/signin"
            className="inline-block bg-yellow-400 hover:bg-yellow-500 text-black font-black py-3 px-6 rounded-xl"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md bg-white p-10 rounded-3xl shadow-xl border border-gray-100">
        <div className="text-center mb-8">
          <h2 className="text-3xl font-black text-gray-900 mb-2">Verify your email</h2>
          <p className="text-gray-500 text-sm">
            Enter the 6-digit verification code sent to{' '}
            <span className="font-bold text-gray-700">{user?.email || 'your email'}</span>.
          </p>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-100 text-rose-600 p-4 rounded-xl text-sm mb-5 font-bold">
            {error}
          </div>
        )}

        {info && (
          <div className="bg-emerald-50 border border-emerald-100 text-emerald-700 p-4 rounded-xl text-sm mb-5 font-bold">
            {info}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-2">Verification code</label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              required
              className="w-full px-5 py-4 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-yellow-400/50 focus:border-yellow-400 transition-all font-mono text-center text-2xl tracking-[0.4em]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || otp.length !== 6}
            className="w-full bg-yellow-400 hover:bg-yellow-500 text-black font-black py-4 rounded-xl shadow-lg hover:shadow-xl transition-all disabled:opacity-50"
          >
            {submitting ? 'Verifying...' : 'Verify & continue'}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between text-sm">
          <button
            type="button"
            disabled={submitting}
            onClick={handleResend}
            className="font-bold text-yellow-600 hover:text-yellow-700 disabled:opacity-50 cursor-pointer"
          >
            Resend code
          </button>
          <button
            type="button"
            onClick={() => {
              cancelAdminOtp();
              navigate('/signin', { replace: true });
            }}
            className="font-medium text-gray-500 hover:text-gray-700 cursor-pointer"
          >
            Use another account
          </button>
        </div>
      </div>
    </div>
  );
}
