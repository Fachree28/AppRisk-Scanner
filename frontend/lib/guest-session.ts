const GUEST_SESSION_KEY = 'apprisk_guest_session_id';

function createGuestSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export function getOrCreateGuestSessionId(): string {
  if (typeof window === 'undefined') return '';
  const existing = window.localStorage.getItem(GUEST_SESSION_KEY);
  if (existing) return existing;
  const created = createGuestSessionId();
  window.localStorage.setItem(GUEST_SESSION_KEY, created);
  return created;
}

export function rotateGuestSessionId(): string {
  if (typeof window === 'undefined') return '';
  const created = createGuestSessionId();
  window.localStorage.setItem(GUEST_SESSION_KEY, created);
  return created;
}
