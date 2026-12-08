import { auth, ready, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, updateProfile, sendPasswordResetEmail, apiFetch, showToast } from './firebase.js';
const modal = document.querySelector('#auth-modal');
const form = document.querySelector('#auth-form');
let mode = 'register';
function openAuth(nextMode, role = 'distributor') {
  mode = nextMode;
  document.querySelector('#auth-role').value = role;
  document.querySelector('#auth-title').textContent = mode === 'register' ? 'Create your account' : 'Welcome back';
  document.querySelector('#auth-submit').textContent = mode === 'register' ? 'Create account' : 'Sign in';
  document.querySelector('#auth-name-wrap').hidden = mode === 'login';
  document.querySelector('#auth-business-wrap').hidden = mode !== 'register' || role !== 'supplier';
  document.querySelector('#auth-role-wrap').hidden = mode !== 'register';
  modal.showModal();
}
document.querySelectorAll('[data-auth]').forEach(el => el.addEventListener('click', () => openAuth(el.dataset.auth || 'register', el.dataset.role || 'distributor')));
document.querySelector('#auth-close').addEventListener('click', () => modal.close());
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!ready || !auth) return showToast('Add your Firebase Web App settings in assets/js/config.js first.', 'error');
  const button = document.querySelector('#auth-submit'); button.disabled = true;
  try {
    const data = new FormData(form); const email = String(data.get('email')).trim(); const password = String(data.get('password'));
    let credential;
    if (mode === 'register') {
      credential = await createUserWithEmailAndPassword(auth, email, password);
      const name = String(data.get('name') || '').trim(); await updateProfile(credential.user, { displayName: name });
      await apiFetch('/api/account/bootstrap', { method: 'POST', body: JSON.stringify({ role: data.get('role'), name, businessName: data.get('businessName') }) });
    } else credential = await signInWithEmailAndPassword(auth, email, password);
    location.href = '/dashboard.html';
  } catch (error) { showToast(error.message, 'error'); button.disabled = false; }
});
document.querySelector('#forgot-password').addEventListener('click', async event => {
  event.preventDefault(); const email = document.querySelector('#auth-email').value.trim();
  if (!ready || !auth) return showToast('Firebase is not configured yet.', 'error');
  if (!email) return showToast('Enter your email address first.', 'error');
  try { await sendPasswordResetEmail(auth, email); showToast('Password reset email sent.', 'success'); } catch (error) { showToast(error.message, 'error'); }
});
if (auth) onAuthStateChanged(auth, user => { const link = document.querySelector('#account-link'); if (link && user) { link.textContent = 'Dashboard'; link.href = '/dashboard.html'; } });
document.querySelector('#mobile-menu')?.addEventListener('click', () => document.querySelector('#main-nav').classList.toggle('open'));
document.querySelector('#year').textContent = new Date().getFullYear();

const requestedAuth = new URLSearchParams(location.search).get('auth');
if (requestedAuth === 'login') openAuth('login');
