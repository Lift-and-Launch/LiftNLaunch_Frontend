import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Briefcase, Loader2, FileText, StickyNote, AlertTriangle, Radio } from 'lucide-react';
import { coachApi, normalizeCoachList, parseCoachError } from '../../api/coach';
import { createCoachSocket } from '../../api/coachSocket';
import { useAuth } from '../../context/AuthContext';
import { isCoachRole } from '../../utils/roles';
import { StatusBadge, LoadingBlock, ErrorBox, AiDisclosure, createRequestGuard, coachBtn, coachCard, coachLink } from '../../components/coach/CoachShared';
import { useCoachAiConsent } from '../../components/coach/AiConsent';
import Seo from '../../seo/Seo';

function buildEscalationMap(data) {
  const raw = data?.supportEscalations;
  if (!raw) return {};
  if (Array.isArray(raw)) {
    return raw.reduce((acc, item) => {
      const id = item?.caseId || item?.case?._id || item?.case || item?._id;
      if (id) acc[String(id)] = item;
      return acc;
    }, {});
  }
  if (typeof raw === 'object') return raw;
  return {};
}

function getCaseEscalation(caseItem, escalationMap) {
  const mapped = escalationMap?.[String(caseItem?._id)];
  if (mapped && typeof mapped === 'object') return mapped;
  if (caseItem?.supportRequested) return caseItem;
  if (caseItem?.humanRecord?.supportRequested) return caseItem.humanRecord;
  if (caseItem?.escalation?.supportRequested) return caseItem.escalation;
  return null;
}

export default function CoachCaseload() {
  const { user, loading: authLoading } = useAuth();
  const { runWithConsent, ConsentModal } = useCoachAiConsent();
  const [cases, setCases] = useState([]);
  const [escalationMap, setEscalationMap] = useState({});
  const [handoffs, setHandoffs] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [record, setRecord] = useState(null);
  const [brief, setBrief] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState('');
  const [taskTitle, setTaskTitle] = useState('');

  const allowed = isCoachRole(user?.role);

  useEffect(() => {
    if (!allowed) return undefined;
    const guard = createRequestGuard();
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const [res, handoffsRes] = await Promise.all([
          coachApi.getCaseload(),
          coachApi.listHandoffs().catch(() => null),
        ]);
        if (guard.cancelled) return;
        const list = Array.isArray(res.data) ? res.data : res.data?.cases || [];
        setCases(list);
        setEscalationMap(buildEscalationMap(res.data));
        if (handoffsRes) {
          setHandoffs(normalizeCoachList(handoffsRes, ['handoffs', 'tickets']));
        }
        setSelectedId((prev) => prev || list[0]?._id || null);
      } catch (err) {
        if (guard.cancelled) return;
        setError(parseCoachError(err, 'Failed to load caseload'));
      } finally {
        if (!guard.cancelled) setLoading(false);
      }
    })();
    return () => guard.cancel();
  }, [allowed]);

  useEffect(() => {
    if (!selectedId || !allowed) return undefined;
    const guard = createRequestGuard();
    setBusy(true);
    (async () => {
      try {
        const [recRes, briefRes] = await Promise.all([
          coachApi.getHumanRecord(selectedId),
          coachApi.getCoachBrief(selectedId).catch(() => null),
        ]);
        if (guard.cancelled) return;
        setRecord(recRes.data);
        setBrief(briefRes?.data || null);
      } catch (err) {
        if (guard.cancelled) return;
        setError(parseCoachError(err));
      } finally {
        if (!guard.cancelled) setBusy(false);
      }
    })();
    return () => guard.cancel();
  }, [selectedId, allowed]);

  // Live Socket.IO updates for incoming handoff requests
  useEffect(() => {
    if (!allowed) return undefined;
    const socket = createCoachSocket();
    const myId = user?._id || user?.id;

    socket.on('handoff:requested', (payload) => {
      if (!payload?.ticketId) return;
      setHandoffs((prev) => {
        if (prev.some((t) => String(t._id) === String(payload.ticketId))) return prev;
        return [
          {
            _id: payload.ticketId,
            status: 'pending',
            reason: payload.reason,
            createdAt: payload.createdAt,
            caseId: { _id: payload.caseId, title: payload.caseTitle || 'Business Case' },
            founderId: { name: payload.founderName || 'Founder' },
            sessionId: payload.sessionId,
          },
          ...prev,
        ];
      });
    });

    socket.on('handoff:claimed', (payload) => {
      if (!payload?.ticketId) return;
      setHandoffs((prev) =>
        prev
          .map((t) =>
            String(t._id) === String(payload.ticketId)
              ? {
                  ...t,
                  status: 'claimed',
                  claimedByCoachId: payload.claimedByCoachId,
                  claimedByName: payload.claimedByName,
                }
              : t
          )
          .filter((t) => {
            if (String(t._id) !== String(payload.ticketId)) return true;
            if (!myId || !payload.claimedByCoachId) return true;
            return String(payload.claimedByCoachId) === String(myId);
          })
      );
    });

    socket.on('handoff:completed', (payload) => {
      if (!payload?.ticketId) return;
      setHandoffs((prev) =>
        prev.map((t) =>
          String(t._id) === String(payload.ticketId) ? { ...t, status: 'completed' } : t
        )
      );
    });

    socket.on('handoff:timed_out', (payload) => {
      if (!payload?.ticketId) return;
      setHandoffs((prev) =>
        prev.map((t) =>
          String(t._id) === String(payload.ticketId) ? { ...t, status: 'timed_out' } : t
        )
      );
    });

    return () => socket.disconnect();
  }, [allowed, user?._id, user?.id]);

  if (authLoading) return <LoadingBlock label="Checking access" />;
  if (!allowed) return <Navigate to="/dashboard/coach" replace />;

  const addNote = async (e) => {
    e.preventDefault();
    if (!note.trim() || !selectedId) return;
    setBusy(true);
    try {
      await coachApi.addNote(selectedId, { content: note.trim(), aiVisible: true });
      setNote('');
      const recRes = await coachApi.getHumanRecord(selectedId);
      setRecord(recRes.data);
    } catch (err) {
      setError(parseCoachError(err));
    } finally {
      setBusy(false);
    }
  };

  const addTask = async (e) => {
    e.preventDefault();
    if (!taskTitle.trim() || !selectedId) return;
    setBusy(true);
    try {
      await coachApi.addCoachTask(selectedId, { title: taskTitle.trim() });
      setTaskTitle('');
      const recRes = await coachApi.getHumanRecord(selectedId);
      setRecord(recRes.data);
    } catch (err) {
      setError(parseCoachError(err));
    } finally {
      setBusy(false);
    }
  };

  const generateBrief = async () => {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    try {
      await runWithConsent(async () => {
        const res = await coachApi.generateCoachBrief(selectedId);
        setBrief(res.data);
      });
    } catch (err) {
      setError(parseCoachError(err));
    } finally {
      setBusy(false);
    }
  };

  const notes = record?.notes || [];
  const tasks = record?.tasks || record?.coachTasks || [];

  return (
    <div className="min-h-screen bg-white">
      <Seo title="Coach Caseload | Business Coach" path="/dashboard/coach/caseload" noindex />
      {ConsentModal}
      <div className="max-w-6xl mx-auto px-6 py-12 space-y-8">
        <div>
          <p className="text-xs font-black uppercase tracking-widest text-yellow-600 mb-2">Human coach desk</p>
          <h1 className="text-3xl font-black text-gray-900 tracking-tight">Caseload</h1>
          <p className="text-gray-500 font-medium mt-2">Assigned cases, notes, tasks, and AI briefs.</p>
        </div>

        <ErrorBox error={error} onDismiss={() => setError(null)} />
        <AiDisclosure />

        {handoffs.length > 0 && (
          <section className="p-6 rounded-[2rem] border border-yellow-200 bg-yellow-50/40 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-black uppercase tracking-widest text-yellow-800 flex items-center gap-2">
                <Radio size={14} className="text-yellow-600" /> Incoming Handoff Requests ({handoffs.length})
              </h2>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {handoffs.map((h) => {
                const caseTitle =
                  (h.caseId && typeof h.caseId === 'object' ? h.caseId.title : null) ||
                  'Business Case';
                const founderName =
                  (h.founderId && typeof h.founderId === 'object' ? h.founderId.name : null) ||
                  'Founder';
                return (
                  <div
                    key={h._id}
                    className="p-4 rounded-2xl bg-white border border-yellow-200 shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-black text-sm text-gray-900 truncate">{caseTitle}</p>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-yellow-100 text-yellow-800 shrink-0">
                          {String(h.status || 'pending').replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-gray-500">Founder: {founderName}</p>
                      {h.reason && (
                        <p className="text-xs font-medium text-gray-600 line-clamp-2">
                          “{h.reason}”
                        </p>
                      )}
                    </div>
                    <Link
                      to={`/coach/handoff/${h._id}`}
                      className={`${coachBtn} inline-flex items-center justify-center px-3 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-black text-[10px] font-black uppercase tracking-widest`}
                    >
                      {h.status === 'pending' ? 'Review & Accept →' : 'Open Handoff →'}
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {loading ? (
          <LoadingBlock label="Loading caseload" />
        ) : cases.length === 0 ? (
          <div className="text-center py-16 rounded-[2rem] border border-dashed border-gray-200">
            <Briefcase className="mx-auto text-gray-300 mb-3" size={36} />
            <p className="font-bold text-gray-600">No assigned cases.</p>
          </div>
        ) : (
          <div className="grid lg:grid-cols-3 gap-6">
            <aside className="space-y-2">
              {cases.map((c) => {
                const escalation = getCaseEscalation(c, escalationMap);
                const needsAttention = Boolean(
                  escalation?.supportRequested ?? (escalation && escalation !== false)
                );
                return (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => setSelectedId(c._id)}
                    className={`${coachCard} group w-full text-left p-4 rounded-2xl border ${
                      selectedId === c._id ? 'border-yellow-400 bg-yellow-50 shadow-sm' : 'border-gray-100 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-black text-sm text-gray-900 transition-colors group-hover:text-yellow-800">
                        {c.title || 'Untitled'}
                      </p>
                      <StatusBadge status={c.status} />
                    </div>
                    {needsAttention && (
                      <div className="mt-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-yellow-100 text-yellow-800 border border-yellow-300">
                          <AlertTriangle size={11} /> Needs attention
                        </span>
                      </div>
                    )}
                    <Link
                      to={`/dashboard/coach/cases/${c._id}`}
                      className={`${coachLink} text-[10px] font-black uppercase tracking-widest text-yellow-700 mt-2 inline-block`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      Open case →
                    </Link>
                  </button>
                );
              })}
            </aside>

            <div className="lg:col-span-2 space-y-6">
              {busy && (
                <p className="text-xs font-bold text-gray-400 flex items-center gap-2">
                  <Loader2 className="animate-spin" size={14} /> Working…
                </p>
              )}

              {record?.supportRequested && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-amber-950 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-black uppercase tracking-widest text-amber-800">
                        Human support requested
                      </p>
                      {record.supportReason && (
                        <p className="text-sm font-bold text-amber-950">
                          Reason: &ldquo;{record.supportReason}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>
                  <Link
                    to={
                      record.supportSessionId
                        ? `/dashboard/coach/cases/${selectedId}/chat?session=${encodeURIComponent(record.supportSessionId)}`
                        : `/dashboard/coach/cases/${selectedId}`
                    }
                    className={`${coachBtn} px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-black text-[10px] font-black uppercase tracking-widest`}
                  >
                    {record.supportSessionId ? 'Open escalated chat →' : 'Open case →'}
                  </Link>
                </div>
              )}

              <section className="p-6 rounded-[2rem] border border-gray-100 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-black uppercase tracking-widest text-gray-400 flex items-center gap-2">
                    <FileText size={14} /> Coach brief
                  </h2>
                  <button
                    type="button"
                    onClick={generateBrief}
                    disabled={busy || !selectedId}
                    className={`${coachBtn} px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-xs font-black uppercase tracking-widest hover:shadow-md`}
                  >
                    Generate brief
                  </button>
                </div>
                {brief ? (
                  <pre className="text-xs font-medium text-gray-700 whitespace-pre-wrap max-h-64 overflow-auto">
                    {typeof brief === 'string' ? brief : JSON.stringify(brief.summary || brief.content || brief, null, 2)}
                  </pre>
                ) : (
                  <p className="text-sm text-gray-500">No brief yet.</p>
                )}
              </section>

              <section className="p-6 rounded-[2rem] border border-gray-100 space-y-4">
                <h2 className="text-sm font-black uppercase tracking-widest text-gray-400 flex items-center gap-2">
                  <StickyNote size={14} /> Notes
                </h2>
                <ul className="space-y-2 max-h-48 overflow-y-auto">
                  {notes.length === 0 ? (
                    <p className="text-sm text-gray-500">No notes yet.</p>
                  ) : (
                    notes.map((n) => (
                      <li key={n._id} className="p-3 rounded-xl bg-gray-50 text-sm font-medium text-gray-700">
                        {n.content}
                        {n.aiVisible && (
                          <span className="ml-2 text-[10px] font-black uppercase tracking-widest text-yellow-600">
                            AI visible
                          </span>
                        )}
                      </li>
                    ))
                  )}
                </ul>
                <form onSubmit={addNote} className="flex gap-2">
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add coach note…"
                    className="flex-1 px-4 py-3 rounded-xl border border-gray-200 font-bold text-sm"
                  />
                  <button type="submit" className={`${coachBtn} px-4 py-3 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-black uppercase tracking-widest hover:shadow-md`}>
                    Add
                  </button>
                </form>
              </section>

              <section className="p-6 rounded-[2rem] border border-gray-100 space-y-4">
                <h2 className="text-sm font-black uppercase tracking-widest text-gray-400">Coach tasks</h2>
                <ul className="space-y-2">
                  {tasks.length === 0 ? (
                    <p className="text-sm text-gray-500">No tasks yet.</p>
                  ) : (
                    tasks.map((t) => (
                      <li key={t._id} className="p-3 rounded-xl border border-gray-100 text-sm font-bold text-gray-800">
                        {t.title}
                      </li>
                    ))
                  )}
                </ul>
                <form onSubmit={addTask} className="flex gap-2">
                  <input
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="New task…"
                    className="flex-1 px-4 py-3 rounded-xl border border-gray-200 font-bold text-sm"
                  />
                  <button type="submit" className={`${coachBtn} px-4 py-3 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-xs font-black uppercase tracking-widest hover:shadow-md`}>
                    Add
                  </button>
                </form>
              </section>
            </div>
          </div>
        )}

        <Link to="/dashboard/coach" className={`${coachLink} text-xs font-black uppercase tracking-widest text-gray-400`}>
          ← My cases
        </Link>
      </div>
    </div>
  );
}
