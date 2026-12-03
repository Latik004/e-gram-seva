/**
 * Shared API & UI helper functions for E-Gram Seva
 */

const AUTH_TOKEN_KEY = 'egram_token';
const AUTH_USER_KEY = 'egram_user';

function getToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

function getCurrentUser() {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveAuth(token, user) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
}

function clearAuth() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

/**
 * Wrapper around fetch() that automatically attaches JWT token and parses JSON.
 */
async function apiFetch(url, options = {}) {
  const token = getToken();
  const headers = options.headers ? { ...options.headers } : {};

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Only set JSON content-type if body is not FormData
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }

  return data;
}

/**
 * Render a clean status badge for an application status.
 */
function renderStatusBadge(status) {
  const map = {
    'Submitted': 'badge-submitted',
    'Under Review': 'badge-review',
    'Correction Requested': 'badge-correction',
    'Approved': 'badge-approved',
    'Rejected': 'badge-rejected'
  };
  const cls = map[status] || 'badge-submitted';
  return `<span class="badge ${cls}">${escapeHtml(status)}</span>`;
}

/**
 * Format SQLite timestamp or date string into a readable date.
 */
function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr.replace(' ', 'T'));
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

/**
 * Escape HTML to prevent XSS when inserting user-provided text.
 */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Show a clear success or error alert inside a target container element.
 */
function showAlert(containerId, message, type = 'success') {
  const box = document.getElementById(containerId);
  if (!box) return;

  const isError = type === 'error';
  box.className = isError
    ? 'p-3 rounded-md border border-red-300 bg-red-50 text-red-800 text-sm font-medium mb-4'
    : 'p-3 rounded-md border border-green-300 bg-green-50 text-green-800 text-sm font-medium mb-4';
  box.textContent = message;
  box.classList.remove('hidden');
}

function hideAlert(containerId) {
  const box = document.getElementById(containerId);
  if (box) box.classList.add('hidden');
}
