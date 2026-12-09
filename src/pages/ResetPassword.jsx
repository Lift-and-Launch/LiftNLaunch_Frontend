import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/axios';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const initialEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [validating, setValidating] = useState(Boolean(token));
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    setValidating(true);
    setTokenInvalid(false);
    setError('');

    (async () => {
      try {
        const res = await api.post('/auth/verify-reset-code', { token });
        if (cancelled) return;
        if (res.data?.data?.email) {
          setEmail(res.data.data.email);
        }
      } catch (err) {
        if (cancelled) return;
        setTokenInvalid(true);
        setError(
          err.response?.data?.message ||
            'This reset link is invalid or has expired. Please request a new one.'
        );
      } finally {
        if (!cancelled) setValidating(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const payload = token
        ? { token, password, confirmPassword }
        : {
            email: email.trim(),
            code: code.replace(/\D/g, ''),
            password,
            confirmPassword,
          };

      const res = await api.post('/auth/reset-password', payload);
      navigate('/signin', {
        replace: true,
        state: {
          notice:
            res.data?.message ||
            'Password has been reset successfully. You can now sign in with your new password.',
        },
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md bg-white p-10 rounded-3xl shadow-xl border border-gray-100">
        <div className="text-center mb-8">
          <h2 className="text-3xl font-black text-gray-900 mb-2">Reset Password</h2>
          <p className="text-gray-500 text-sm">
            {email ? `Choose a new password for ${email}.` : 'Enter your new password below.'}
          </p>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-100 text-rose-600 p-4 rounded-xl text-sm mb-5 font-bold">
            {error}
          </div>
        )}

        {validating ? (
          <div className="py-8 text-center text-sm font-bold text-gray-500">
            Validating reset link...
          </div>
        ) : tokenInvalid ? (
          <div className="text-center space-y-4">
            <Link
              to="/forgot-password"
              className="inline-block w-full bg-yellow-400 hover:bg-yellow-500 text-black font-black py-4 rounded-xl shadow-lg transition-all"
            >
              Request a new reset link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!token && (
              <>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full px-5 py-4 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-yellow-400/50 focus:border-yellow-400 transition-all font-medium"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">
                    6-Digit Recovery Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    required
                    className="w-full px-5 py-4 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-yellow-400/50 focus:border-yellow-400 transition-all font-mono text-center text-xl tracking-[0.35em]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">New Password</label>
              <input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-5 py-4 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-yellow-400/50 focus:border-yellow-400 transition-all font-medium"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full px-5 py-4 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-yellow-400/50 focus:border-yellow-400 transition-all font-medium"
              />
            </div>

            <button
              type="submit"
              disabled={loading || (!token && code.length !== 6)}
              className="w-full bg-yellow-400 hover:bg-yellow-500 text-black font-black py-4 rounded-xl shadow-lg hover:shadow-xl transition-all disabled:opacity-50"
            >
              {loading ? 'Resetting...' : 'Reset password'}
            </button>
          </form>
        )}

        <div className="mt-8 text-center">
          <Link to="/signin" className="text-yellow-600 font-bold text-sm hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
