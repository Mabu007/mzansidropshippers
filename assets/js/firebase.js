import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail, updateProfile } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

const config = window.MZ_FIREBASE_CONFIG || {};
export const ready = Boolean(config.apiKey && config.projectId && !String(config.apiKey).startsWith('REPLACE_'));
export const auth = ready ? getAuth(initializeApp(config)) : null;
export { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail, updateProfile };

export async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');
  if (auth?.currentUser) headers.set('Authorization', 'Bearer ' + await auth.currentUser.getIdToken());
  const response = await fetch(path, { ...options, headers });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Request failed.');
  return result;
}

export function showToast(message, type = 'info') {
  let node = document.querySelector('#toast');
  if (!node) { node = document.createElement('div'); node.id = 'toast'; node.className = 'toast'; document.body.append(node); }
  node.textContent = message; node.dataset.type = type; node.classList.add('visible');
  clearTimeout(window.__toastTimer); window.__toastTimer = setTimeout(() => node.classList.remove('visible'), 3500);
}
