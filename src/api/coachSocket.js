import { io } from 'socket.io-client';
import { USER_STORAGE_KEY, readPendingOtpSession } from '../utils/roles';

function getAuthToken() {
  const pending = readPendingOtpSession();
  if (pending?.token) return pending.token;
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw)?.token : null;
  } catch {
    return null;
  }
}

export function createCoachSocket() {
  const apiUrl =
    import.meta.env.VITE_API_URL || 'https://liftnlaunch-backend.onrender.com/api';
  const socketOrigin = apiUrl.replace(/\/api\/?$/, '');

  return io(socketOrigin, {
    auth: { token: getAuthToken() },
    transports: ['websocket', 'polling'],
  });
}
