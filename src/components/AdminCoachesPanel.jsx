import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Loader2,
  PlusCircle,
  Power,
  Star,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { coachApi, parseCoachError } from '../api/coach';

export default function AdminCoachesPanel() {
  const [coaches, setCoaches] = useState([]);
  const [maxCoaches, setMaxCoaches] = useState(5);
  const [ratingsData, setRatingsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ email: '', name: '', password: '' });
  const [removeTarget, setRemoveTarget] = useState(null);
  const [deleteAccount, setDeleteAccount] = useState(false);
  const [removing, setRemoving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [coachRes, ratingsRes] = await Promise.all([
        coachApi.listCoaches(),
        coachApi.getCoachRatingsChart(),
      ]);
      const cData = coachRes?.data || coachRes;
      const list = Array.isArray(cData) ? cData : cData?.coaches || [];
      setCoaches(list);
      if (cData?.maxCoaches) setMaxCoaches(cData.maxCoaches);
      setRatingsData(ratingsRes?.data || ratingsRes || null);
    } catch (err) {
      setError(parseCoachError(err, 'Failed to load coaches').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const activeCount = coaches.filter((c) => c.status !== 'inactive').length;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.email.trim()) return;
    setCreating(true);
    setError('');
    setSuccess('');
    try {
      const body = { email: form.email.trim() };
      if (form.name.trim()) body.name = form.name.trim();
      if (form.password) body.password = form.password;
      await coachApi.createCoach(body);
      setForm({ email: '', name: '', password: '' });
      setSuccess('Human coach added to the pool.');
      await loadAll();
    } catch (err) {
      setError(parseCoachError(err, 'Could not add coach').message);
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (coach) => {
    const id = coach._id || coach.coachId;
    if (!id) return;
    const nextStatus = coach.status === 'inactive' ? 'active' : 'inactive';
    setBusyId(id);
    setError('');
    setSuccess('');
    try {
      await coachApi.setCoachStatus(id, nextStatus);
      setSuccess(`Coach status updated to ${nextStatus}.`);
      await loadAll();
    } catch (err) {
      setError(parseCoachError(err, 'Could not update coach status').message);
    } finally {
      setBusyId(null);
    }
  };

  const openRemoveModal = (coach) => {
    setDeleteAccount(false);
    setRemoveTarget(coach);
  };

  const confirmRemoveCoach = async () => {
    const id = removeTarget?._id || removeTarget?.coachId;
    if (!id || removing) return;
    setRemoving(true);
    setError('');
    setSuccess('');
    try {
      const res = await coachApi.removeHumanCoach(id, deleteAccount);
      const removed = res?.data;
      setSuccess(
        removed?.accountDeleted
          ? `Coach ${removed.email || ''} permanently deleted.`
          : `${removed?.name || removeTarget?.name || 'Coach'} removed from human coaches (user account kept active).`
      );
      setRemoveTarget(null);
      setDeleteAccount(false);
      await loadAll();
    } catch (err) {
      setError(parseCoachError(err, 'Could not remove coach').message);
    } finally {
      setRemoving(false);
    }
  };

  const ratedCoaches = ratingsData?.coaches || [];
  const summary = ratingsData?.summary || {};
  const allFeedback = ratedCoaches
    .flatMap((c) =>
      (c.recentFeedback || []).map((f) => ({
        ...f,
        coachName: c.name || c.email,
      }))
    )
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  return (
    <div className="space-y-8 animate-fade-in">
      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-2xl font-bold border border-red-100 flex items-center gap-2 text-sm">
          <AlertCircle size={18} className="text-red-500 shrink-0" /> {error}
        </div>
      )}
      {success && (
        <div className="p-4 bg-green-50 text-green-700 rounded-2xl font-bold border border-green-100 flex items-center gap-2 text-sm">
          <CheckCircle2 size={18} className="text-green-600 shrink-0" /> {success}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-3xl border border-gray-100 p-6 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Active Coaches Pool
            </p>
            <p className="text-3xl font-black text-gray-900 mt-1">
              {summary.activeCoaches ?? activeCount} / {summary.maxCoaches ?? maxCoaches}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-yellow-50 text-yellow-600 flex items-center justify-center">
            <Users size={22} />
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-gray-100 p-6 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Overall Avg Rating
            </p>
            <p className="text-3xl font-black text-gray-900 mt-1">
              {summary.overallAverageRating != null
                ? Number(summary.overallAverageRating).toFixed(1)
                : '—'}{' '}
              <span className="text-lg text-yellow-500">★</span>
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center">
            <Star size={22} />
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-gray-100 p-6 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Total Ratings Submitted
            </p>
            <p className="text-3xl font-black text-gray-900 mt-1">
              {summary.totalRatings ?? 0}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <BarChart3 size={22} />
          </div>
        </div>
      </div>

      {/* Add / Promote Coach Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white p-6 sm:p-8 rounded-[2rem] border border-gray-100 shadow-sm space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-black text-gray-900 tracking-tight">
              Human Coaches Manager
            </h2>
            <p className="text-xs font-bold text-gray-400 mt-0.5">
              Promote an existing user by email, or create a brand-new coach account (max {maxCoaches} active).
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-yellow-100 text-yellow-800">
            {activeCount} / {maxCoaches} Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
              Email *
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="coach@liftandlaunch.co"
              className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-bold outline-none focus:border-yellow-400"
            />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
              Name (new user)
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Coach Name"
              className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-bold outline-none focus:border-yellow-400"
            />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
              Password (new user)
            </label>
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-bold outline-none focus:border-yellow-400"
            />
          </div>
          <button
            type="submit"
            disabled={creating || !form.email.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-black text-xs font-black uppercase tracking-widest transition-all disabled:opacity-50 cursor-pointer"
          >
            {creating ? <Loader2 className="animate-spin" size={15} /> : <PlusCircle size={15} />}
            {creating ? 'Adding…' : 'Add Coach'}
          </button>
        </div>

        {/* Coaches List */}
        {loading ? (
          <div className="py-8 flex items-center justify-center text-gray-400 text-xs font-bold gap-2">
            <Loader2 className="animate-spin" size={16} /> Loading coaches…
          </div>
        ) : coaches.length === 0 ? (
          <p className="text-sm font-bold text-gray-400 py-4">No coaches configured yet.</p>
        ) : (
          <div className="divide-y divide-gray-100 border border-gray-100 rounded-2xl overflow-hidden">
            {coaches.map((c) => {
              const id = c._id || c.coachId;
              const isInactive = c.status === 'inactive';
              return (
                <div
                  key={id}
                  className="p-4 bg-white flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs ${
                        isInactive
                          ? 'bg-gray-100 text-gray-400'
                          : 'bg-yellow-400 text-black'
                      }`}
                    >
                      <UserCheck size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-black text-gray-900">{c.name || 'Unnamed Coach'}</p>
                      <p className="text-xs font-medium text-gray-500">{c.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                        isInactive
                          ? 'bg-gray-100 text-gray-500'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {c.status || 'active'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(c)}
                      disabled={busyId === id}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 hover:border-yellow-400 text-[10px] font-black uppercase tracking-widest text-gray-700 cursor-pointer disabled:opacity-50"
                    >
                      {busyId === id ? (
                        <Loader2 className="animate-spin" size={12} />
                      ) : (
                        <Power size={12} />
                      )}
                      {isInactive ? 'Activate' : 'Deactivate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openRemoveModal(c)}
                      disabled={busyId === id || removing}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[10px] font-black uppercase tracking-widest text-rose-700 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 size={12} />
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </form>

      {/* Coach Performance & Rating Chart */}
      <section className="bg-white p-6 sm:p-8 rounded-[2rem] border border-gray-100 shadow-sm space-y-6">
        <div>
          <h2 className="text-lg font-black text-gray-900 tracking-tight">
            Coach Performance &amp; Rating Chart
          </h2>
          <p className="text-xs font-bold text-gray-400 mt-0.5">
            Average rating (0–5★), star distribution, and session outcomes across coaches.
          </p>
        </div>

        {ratedCoaches.length === 0 ? (
          <p className="text-sm font-bold text-gray-400">No coach rating data yet.</p>
        ) : (
          <div className="space-y-5">
            {ratedCoaches.map((c) => {
              const avg = Number(c.averageRating || 0);
              const pct = Math.max(0, Math.min(100, (avg / 5) * 100));
              const breakdown = c.ratingBreakdown || {};
              return (
                <div
                  key={c.coachId}
                  className="p-5 rounded-2xl border border-gray-100 bg-gray-50/50 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-black text-gray-900">{c.name || c.email}</p>
                      <p className="text-xs font-medium text-gray-500">{c.email}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                        Completed: {c.completedCount ?? 0}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700">
                        Timed out: {c.timedOutCount ?? 0}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-yellow-100 text-yellow-900 font-black">
                        {avg > 0 ? avg.toFixed(1) : '—'} ★ ({c.totalRatings ?? 0})
                      </span>
                    </div>
                  </div>

                  {/* Bar chart */}
                  <div className="w-full h-3.5 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-yellow-400 to-amber-500 transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Star distribution 1-5 */}
                  <div className="flex flex-wrap gap-3 text-[11px] font-bold text-gray-600">
                    {[5, 4, 3, 2, 1].map((star) => (
                      <span
                        key={star}
                        className="px-2.5 py-1 rounded-lg bg-white border border-gray-200"
                      >
                        {star}★: {breakdown[String(star)] ?? breakdown[star] ?? 0}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Recent User Feedback Table */}
        <div className="space-y-3 pt-2">
          <h3 className="text-xs font-black uppercase tracking-widest text-gray-400">
            Recent User Feedback
          </h3>
          {allFeedback.length === 0 ? (
            <p className="text-sm font-medium text-gray-400">No feedback submitted yet.</p>
          ) : (
            <div className="overflow-x-auto border border-gray-100 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-[10px] font-black uppercase tracking-widest text-gray-400">
                  <tr>
                    <th className="px-4 py-3">Coach</th>
                    <th className="px-4 py-3">Rating</th>
                    <th className="px-4 py-3">Feedback</th>
                    <th className="px-4 py-3">Founder</th>
                    <th className="px-4 py-3">Case</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                  {allFeedback.slice(0, 15).map((fb, i) => (
                    <tr key={fb.id || i} className="bg-white">
                      <td className="px-4 py-3 font-bold text-gray-900">{fb.coachName}</td>
                      <td className="px-4 py-3 font-black text-yellow-700">{fb.rating} ★</td>
                      <td className="px-4 py-3 max-w-xs truncate">{fb.feedback || '—'}</td>
                      <td className="px-4 py-3">{fb.founder?.name || '—'}</td>
                      <td className="px-4 py-3">{fb.case?.title || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {removeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !removing) setRemoveTarget(null);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-3xl p-7 shadow-2xl border border-gray-100 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-rose-600">
                  Remove Human Coach
                </p>
                <h3 className="text-xl font-black text-gray-900 mt-1">
                  {removeTarget.name || removeTarget.email}
                </h3>
              </div>
              <button
                type="button"
                disabled={removing}
                onClick={() => setRemoveTarget(null)}
                className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 cursor-pointer"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-sm font-medium text-gray-600 leading-relaxed">
              This removes the coach from the Human Coaches pool (freeing 1 of the 5 slots) and
              demotes their role back to <span className="font-bold text-gray-900">user</span>{' '}
              while keeping their account active.
            </p>

            <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-rose-100 bg-rose-50/50 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteAccount}
                disabled={removing}
                onChange={(e) => setDeleteAccount(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-rose-600"
              />
              <span className="text-xs font-bold text-rose-800">
                Also permanently delete user account (cannot be undone)
              </span>
            </label>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={confirmRemoveCoach}
                disabled={removing}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-widest cursor-pointer disabled:opacity-50"
              >
                {removing ? <Loader2 className="animate-spin" size={14} /> : <Trash2 size={14} />}
                {removing ? 'Removing…' : deleteAccount ? 'Delete Account' : 'Remove Coach'}
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={() => setRemoveTarget(null)}
                className="px-5 py-3 rounded-xl border border-gray-200 text-xs font-black uppercase tracking-widest text-gray-600 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
