// Simple sync layer for Guanpian.
// Server URL: same origin via Vite proxy in dev; can also be an absolute URL.
// Set window.GUANPIAN_API_BASE to override (e.g. mobile pointing at desktop).

const BASE = (typeof window !== 'undefined' && window.GUANPIAN_API_BASE) || '';

export async function fetchMeta() {
  try {
    const res = await fetch(`${BASE}/api/meta`, { cache: 'no-store' });
    if (!res.ok) throw new Error('bad status');
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchThemes() {
  const res = await fetch(`${BASE}/api/themes`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json(); // { updatedAt, themes }
}

// PUT full replace with conflict resolution
export async function pushThemes(themes, updatedAt) {
  const res = await fetch(`${BASE}/api/themes`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ themes, updatedAt }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json(); // { ok, updatedAt, action: 'accepted'|'rejected', themes? }
}

export async function patchTheme(theme) {
  const res = await fetch(`${BASE}/api/themes/${encodeURIComponent(theme.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(theme),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function deleteTheme(id) {
  const res = await fetch(`${BASE}/api/themes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export function isOnline() {
  return fetchMeta().then(m => !!m).catch(() => false);
}
