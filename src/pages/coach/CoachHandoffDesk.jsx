import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  Bot,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  Sparkles,
  User,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { coachApi, parseCoachError } from '../../api/coach';
import { createCoachSocket } from '../../api/coachSocket';
import { useAuth } from '../../context/AuthContext';
import CoachMarkdown from '../../components/coach/CoachMarkdown';
import {
  ErrorBox,
  LoadingBlock,
  coachBtn,
  createRequestGuard,
} from '../../components/coach/CoachShared';
import Seo from '../../seo/Seo';

function formatCountdown(deadline) {
  if (!deadline) return null;
  const diff = new Date(deadline).getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return '0:00';
  const totalSec = Math.floor(diff / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function appendUniqueHistory(prev, incoming) {
  if (!incoming) return prev;
  const incomingId = incoming._id ? String(incoming._id) : null;
  if (incomingId && prev.some((m) => String(m._id) === incomingId)) {
    return prev;
  }
  return [...prev, incoming];
}

export default function CoachHandoffDesk() {
  const { ticketId } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const { user } = useAuth();

  const [data, setData] = useState(null);
  const [chatHistory, setChatHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [notifying, setNotifying] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [sending, setSending] = useState(false);
  const [reply, setReply] = useState('');
  const [error, setError] = useState(null);
  const [info, setInfo] = useState('');
  const [countdown, setCountdown] = useState(null);
  const [userTyping, setUserTyping] = useState('');

  const socketRef = useRef(null);
  const threadRef = useRef(null);
  const typingTimerRef = useRef(null);

  const loadHandoff = useCallback(
    async (isActive = () => true) => {
      try {
        const res = await coachApi.getHandoff(ticketId, token);
        if (!isActive()) return;
        const payload = res?.data || res;
        setData(payload);
        setChatHistory(payload?.chatHistory || []);
        setError(null);
      } catch (err) {
        if (!isActive()) return;
        setError(parseCoachError(err, 'Failed to load handoff request'));
      }
    },
    [ticketId, token]
  );

  useEffect(() => {
    const guard = createRequestGuard();
    setLoading(true);
    (async () => {
      await loadHandoff(() => !guard.cancelled);
      if (!guard.cancelled) setLoading(false);
    })();
    return () => guard.cancel();
  }, [loadHandoff]);

  const ticket = data?.ticket;
  const caseObj = ticket?.caseId && typeof ticket.caseId === 'object' ? ticket.caseId : null;
  const caseId = caseObj?._id || ticket?.caseId || null;
  const sessionId =
    (ticket?.sessionId && typeof ticket.sessionId === 'object'
      ? ticket.sessionId._id
      : ticket?.sessionId) || null;
  const founderObj =
    ticket?.founderId && typeof ticket.founderId === 'object' ? ticket.founderId : null;
  const founderId = founderObj?._id || ticket?.founderId || null;

  // Countdown tick for 5-minute join window
  useEffect(() => {
    const deadline = ticket?.joinDeadlineAt;
    if (!deadline || ticket?.status === 'active' || ticket?.status === 'completed' || ticket?.status === 'timed_out') {
      setCountdown(null);
      return undefined;
    }
    setCountdown(formatCountdown(deadline));
    const timer = window.setInterval(() => {
      const next = formatCountdown(deadline);
      setCountdown(next);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [ticket?.joinDeadlineAt, ticket?.status]);

  // Socket.IO connection for ticket invalidation + live chat
  useEffect(() => {
    if (!ticketId) return undefined;
    const socket = createCoachSocket();
    socketRef.current = socket;

    const subscribe = () => {
      socket.emit('handoff:watch', { ticketId });
      if (data?.isClaimingCoach && caseId && sessionId) {
        socket.emit('session:join', { caseId, sessionId }, () => {});
      }
    };

    if (socket.connected) subscribe();
    socket.on('connect', subscribe);

    socket.on('handoff:claimed', (payload) => {
      if (payload?.ticketId !== ticketId) return;
      const myId = user?._id || user?.id;
      if (payload?.claimedByCoachId && myId && String(payload.claimedByCoachId) === String(myId)) {
        return;
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              canAccept: false,
              invalidated: prev.isClaimingCoach ? prev.invalidated : true,
            }
          : prev
      );
    });

    socket.on('handoff:user_notified', (payload) => {
      if (payload?.ticketId !== ticketId) return;
      setData((prev) =>
        prev
          ? {
              ...prev,
              ticket: {
                ...prev.ticket,
                status: 'waiting_user_join',
                joinDeadlineAt: payload.joinDeadlineAt,
              },
            }
          : prev
      );
    });

    socket.on('handoff:user_joined', (payload) => {
      if (payload?.ticketId && payload.ticketId !== ticketId) return;
      setData((prev) =>
        prev
          ? {
              ...prev,
              isUserActive: true,
              ticket: { ...prev.ticket, status: 'active' },
            }
          : prev
      );
      setInfo('Founder joined the live chat.');
    });

    socket.on('handoff:timed_out', (payload) => {
      if (payload?.ticketId && payload.ticketId !== ticketId) return;
      setData((prev) =>
        prev
          ? {
              ...prev,
              ticket: { ...prev.ticket, status: 'timed_out' },
            }
          : prev
      );
    });

    socket.on('handoff:completed', (payload) => {
      if (payload?.ticketId && payload.ticketId !== ticketId) return;
      setData((prev) =>
        prev
          ? {
              ...prev,
              ticket: { ...prev.ticket, status: 'completed' },
            }
          : prev
      );
    });

    socket.on('presence:update', (payload) => {
      if (sessionId && payload?.sessionId && payload.sessionId !== sessionId) return;
      const ids = Array.isArray(payload?.activeUserIds) ? payload.activeUserIds.map(String) : [];
      const active = founderId ? ids.includes(String(founderId)) : ids.length > 1;
      setData((prev) => (prev ? { ...prev, isUserActive: active } : prev));
    });

    socket.on('chat:message', (payload) => {
      if (sessionId && payload?.sessionId && payload.sessionId !== sessionId) return;
      if (payload?.message) {
        setChatHistory((prev) => appendUniqueHistory(prev, payload.message));
      }
    });

    socket.on('chat:typing', (payload) => {
      if (sessionId && payload?.sessionId && payload.sessionId !== sessionId) return;
      if (payload?.role === 'user') {
        setUserTyping(payload.isTyping ? `${payload.name || 'Founder'} is typing…` : '');
      }
    });

    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (sessionId) socket.emit('session:leave', { sessionId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [ticketId, data?.isClaimingCoach, caseId, sessionId, founderId, user?._id, user?.id]);

  // Auto-scroll chat history on new messages
  useEffect(() => {
    if (!threadRef.current) return;
    threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [chatHistory.length]);

  const handleAccept = async () => {
    setAccepting(true);
    setError(null);
    try {
      const res = await coachApi.acceptHandoff(ticketId, token);
      const payload = res?.data || res;
      setData(payload);
      setChatHistory(payload?.chatHistory || []);
      setInfo('Request accepted! You are now connected to this session.');
    } catch (err) {
      const parsed = parseCoachError(err, 'Could not accept request');
      if (parsed.status === 409) {
        setData((prev) => (prev ? { ...prev, canAccept: false, invalidated: true } : prev));
      }
      setError(parsed);
    } finally {
      setAccepting(false);
    }
  };

  const handleNotifyUser = async () => {
    setNotifying(true);
    setError(null);
    try {
      const res = await coachApi.notifyHandoffUser(ticketId);
      const payload = res?.data || res;
      setData((prev) =>
        prev
          ? {
              ...prev,
              ticket: payload?.ticket || {
                ...prev.ticket,
                status: 'waiting_user_join',
                joinDeadlineAt: payload?.joinDeadlineAt,
              },
            }
          : prev
      );
      setInfo(
        payload?.emailSent === false
          ? 'Join window started (5 minutes). Email delivery skipped in this environment.'
          : 'User notified with a 5-minute join link.'
      );
    } catch (err) {
      setError(parseCoachError(err, 'Could not notify user'));
    } finally {
      setNotifying(false);
    }
  };

  const handleSendMessage = async (e) => {
    e?.preventDefault?.();
    const content = reply.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    setReply('');
    if (socketRef.current && sessionId) {
      socketRef.current.emit('chat:typing', { sessionId, isTyping: false });
    }
    try {
      const res = await coachApi.sendHandoffMessage(ticketId, content);
      const msg = res?.data?.message || res?.message;
      if (msg) {
        setChatHistory((prev) => appendUniqueHistory(prev, msg));
      }
    } catch (err) {
      setReply(content);
      setError(parseCoachError(err, 'Failed to send message'));
    } finally {
      setSending(false);
    }
  };

  const handleComplete = async () => {
    setCompleting(true);
    setError(null);
    try {
      const res = await coachApi.completeHandoff(ticketId);
      const updatedTicket = res?.data?.ticket || res?.data || null;
      setData((prev) =>
        prev
          ? {
              ...prev,
              ticket: updatedTicket || { ...prev.ticket, status: 'completed' },
            }
          : prev
      );
      setInfo('Session marked complete. AI mode restored for the founder.');
    } catch (err) {
      setError(parseCoachError(err, 'Could not complete session'));
    } finally {
      setCompleting(false);
    }
  };

  const isInvalidated = Boolean(data?.invalidated && !data?.isClaimingCoach);
  const canAccept = Boolean(data?.canAccept && !isInvalidated);
  const isClaimingCoach = Boolean(data?.isClaimingCoach);
  const isClosed = ticket?.status === 'completed' || ticket?.status === 'timed_out';

  return (
    <div className="min-h-screen bg-gray-50/50">
      <Seo title="Coach Handoff Desk | Business Coach" path={`/coach/handoff/${ticketId}`} noindex />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/dashboard/coach/caseload"
            className={`${coachBtn} inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-gray-500 hover:text-gray-900`}
          >
            <ArrowLeft size={14} /> Back to Caseload
          </Link>
          {ticket?.status && (
            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-yellow-100 text-yellow-800 border border-yellow-200">
              {ticket.status.replace(/_/g, ' ')}
            </span>
          )}
        </div>

        <ErrorBox error={error} onDismiss={() => setError(null)} />
        {info && (
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3">
            <CheckCircle2 size={15} /> {info}
          </div>
        )}

        {loading ? (
          <LoadingBlock label="Loading handoff request" />
        ) : isInvalidated ? (
          <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm p-8 sm:p-10 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <AlertTriangle size={26} />
            </div>
            <h1 className="text-xl font-black text-gray-900 tracking-tight">
              Request Already Claimed
            </h1>
            <p className="text-sm font-medium text-gray-600 max-w-md mx-auto">
              This request has already been accepted by another coach and is no longer valid.
            </p>
            <Link
              to="/dashboard/coach/caseload"
              className={`${coachBtn} inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-yellow-400 hover:bg-yellow-500 text-black text-xs font-black uppercase tracking-widest`}
            >
              Return to Caseload
            </Link>
          </div>
        ) : !isClaimingCoach && canAccept ? (
          <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm p-8 space-y-6">
            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-yellow-600">
                Live Human Coach Request
              </p>
              <h1 className="text-2xl font-black text-gray-900 tracking-tight">
                {caseObj?.title || 'Business Case'}
              </h1>
              {founderObj && (
                <p className="text-sm font-bold text-gray-600">
                  Founder: {founderObj.name || 'Founder'}{' '}
                  {founderObj.email ? `(${founderObj.email})` : ''}
                </p>
              )}
            </div>

            {ticket?.reason && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-700 mb-1">
                  Founder’s Request Reason
                </p>
                <p className="text-sm font-bold text-amber-950">{ticket.reason}</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleAccept}
              disabled={accepting}
              className={`${coachBtn} inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-yellow-400 hover:bg-yellow-500 text-black text-xs font-black uppercase tracking-widest shadow-md shadow-yellow-400/25`}
            >
              {accepting ? <Loader2 className="animate-spin" size={16} /> : <UserCheck size={16} />}
              {accepting ? 'Claiming session…' : 'Accept Request'}
            </button>
          </div>
        ) : isClaimingCoach ? (
          <div className="space-y-5">
            {/* Top Header & Actions */}
            <div className="bg-white rounded-[2rem] border border-gray-100 shadow-sm p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-black text-gray-900 tracking-tight">
                    {caseObj?.title || 'Coaching Session'}
                  </h1>
                  {data?.isUserActive ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-black uppercase tracking-widest text-emerald-700">
                      <Wifi size={12} /> Founder Online
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 border border-gray-200 text-[10px] font-black uppercase tracking-widest text-gray-500">
                      <WifiOff size={12} /> Founder Offline
                    </span>
                  )}
                </div>
                {founderObj && (
                  <p className="text-xs font-bold text-gray-500">
                    {founderObj.name || 'Founder'} {founderObj.email ? `· ${founderObj.email}` : ''}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {!data?.isUserActive && !isClosed && (
                  <button
                    type="button"
                    onClick={handleNotifyUser}
                    disabled={notifying}
                    className={`${coachBtn} inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-yellow-300 bg-yellow-50 hover:bg-yellow-100 text-yellow-900 text-xs font-black uppercase tracking-widest`}
                  >
                    {notifying ? (
                      <Loader2 className="animate-spin" size={14} />
                    ) : (
                      <BellRing size={14} />
                    )}
                    {countdown ? `Waiting (${countdown})` : 'Notify User (5m)'}
                  </button>
                )}
                {!isClosed && (
                  <button
                    type="button"
                    onClick={handleComplete}
                    disabled={completing}
                    className={`${coachBtn} inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-black uppercase tracking-widest`}
                  >
                    {completing ? (
                      <Loader2 className="animate-spin" size={14} />
                    ) : (
                      <CheckCircle2 size={14} />
                    )}
                    End Session / Mark Done
                  </button>
                )}
              </div>
            </div>

            {countdown && !data?.isUserActive && !isClosed && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950 flex items-center gap-2.5 text-xs font-bold">
                <Clock size={15} className="text-amber-600 shrink-0" />
                Founder has been emailed. Join window expires in <span className="font-black">{countdown}</span>.
              </div>
            )}

            {/* AI Conversation Summary */}
            {data?.aiSummary && (
              <section className="bg-white rounded-[2rem] border border-gray-100 shadow-sm p-6 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-yellow-600 flex items-center gap-1.5">
                  <Sparkles size={13} /> AI Conversation Summary
                </p>
                <div className="text-sm font-medium text-gray-700 leading-relaxed">
                  <CoachMarkdown>{data.aiSummary}</CoachMarkdown>
                </div>
              </section>
            )}

            {/* Live Chat History & Reply Box */}
            <section className="bg-white rounded-[2rem] border border-gray-100 shadow-sm overflow-hidden flex flex-col h-[540px]">
              <div
                ref={threadRef}
                className="flex-1 overflow-y-auto p-5 space-y-4 bg-gray-50/40"
              >
                {chatHistory.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-10 font-medium">
                    No messages yet.
                  </p>
                ) : (
                  chatHistory.map((m, idx) => {
                    if (m.role === 'system') {
                      return (
                        <div key={m._id || `sys-${idx}`} className="flex justify-center">
                          <span className="px-3 py-1 rounded-full bg-gray-100 text-[11px] font-bold text-gray-500">
                            {m.content}
                          </span>
                        </div>
                      );
                    }
                    const isCoachMsg = m.role === 'human_coach';
                    const isFounder = m.role === 'user';
                    return (
                      <div
                        key={m._id || `msg-${idx}`}
                        className={`flex gap-2.5 ${isCoachMsg ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isCoachMsg && (
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-1 ${
                              isFounder
                                ? 'bg-yellow-400 text-black'
                                : 'bg-gray-900 text-yellow-400'
                            }`}
                          >
                            {isFounder ? <User size={14} /> : <Bot size={14} />}
                          </div>
                        )}
                        <div
                          className={`max-w-[78%] rounded-3xl px-4 py-3 text-sm font-medium leading-relaxed ${
                            isCoachMsg
                              ? 'bg-emerald-600 text-white rounded-br-md shadow-sm'
                              : isFounder
                              ? 'bg-white text-gray-900 border border-yellow-200 rounded-bl-md shadow-sm'
                              : 'bg-white text-gray-700 border border-gray-100 rounded-bl-md shadow-sm'
                          }`}
                        >
                          <p className="text-[10px] font-black uppercase tracking-widest opacity-70 mb-1">
                            {isCoachMsg
                              ? m.senderName || 'You (Human Coach)'
                              : isFounder
                              ? founderObj?.name || 'Founder'
                              : 'AI Coach'}
                          </p>
                          {isCoachMsg || isFounder ? (
                            <span className="whitespace-pre-wrap">{m.content}</span>
                          ) : (
                            <CoachMarkdown>{m.content}</CoachMarkdown>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                {userTyping && (
                  <p className="text-xs font-bold text-gray-500 px-2">{userTyping}</p>
                )}
              </div>

              <form
                onSubmit={handleSendMessage}
                className="border-t border-gray-100 bg-white p-3 flex items-end gap-2"
              >
                <textarea
                  rows={1}
                  value={reply}
                  disabled={sending || isClosed}
                  onChange={(e) => {
                    setReply(e.target.value);
                    if (socketRef.current && sessionId) {
                      socketRef.current.emit('chat:typing', {
                        sessionId,
                        isTyping: Boolean(e.target.value.trim()),
                      });
                      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
                      typingTimerRef.current = window.setTimeout(() => {
                        socketRef.current?.emit('chat:typing', { sessionId, isTyping: false });
                      }, 1800);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage(e);
                    }
                  }}
                  placeholder={
                    isClosed
                      ? `Session ${ticket?.status?.replace(/_/g, ' ')}`
                      : 'Reply to founder… (Enter to send)'
                  }
                  className="flex-1 resize-none px-4 py-2.5 rounded-2xl border border-gray-200 bg-gray-50 focus:bg-white focus:border-yellow-400 outline-none text-sm font-medium disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={sending || isClosed || !reply.trim()}
                  className={`${coachBtn} w-11 h-11 rounded-2xl bg-yellow-400 hover:bg-yellow-500 text-black flex items-center justify-center shrink-0`}
                >
                  {sending ? <Loader2 className="animate-spin" size={17} /> : <Send size={17} />}
                </button>
              </form>
            </section>
          </div>
        ) : (
          <div className="bg-white rounded-[2rem] border border-gray-100 p-8 text-center text-sm font-bold text-gray-500">
            Unable to display this handoff request.
          </div>
        )}
      </div>
    </div>
  );
}
