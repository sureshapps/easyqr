import { request } from './api-client.js';
import { connectAdmin } from './admin.js';
import { connectWorkspace } from './workspace.js';
import { connectPages } from './pages.js';
import './pages.css';

const get = id => document.getElementById(id);
const dialog = get('account-dialog');
const form = get('account-form');
const message = get('account-message');
const open = get('account-open');
let user;
let signup = false;
let challenge;
const code = get('email-code');
const resend = get('resend-code');

function verification(value) {
  challenge = value;
  const verifying = Boolean(value);
  get('verification-field').hidden = code.disabled = !verifying;
  get('account-email').readOnly = verifying;
  get('account-name-field').hidden = !signup || verifying;
  get('account-password-field').hidden = verifying;
  code.value = '';
  if (verifying) {
    get('account-title').textContent = 'Verify your email';
    get('account-submit').textContent = 'Verify and create account';
    get('account-switch').textContent = 'Edit account details';
    code.focus();
  }
}

connectAdmin(request);
connectWorkspace(request);
connectPages(setUser);

function setUser(current) {
  user = current;
  open.textContent = user ? 'My profile' : 'Sign in';
  document.dispatchEvent(new CustomEvent('easyqr:session', { detail: current }));
}
function mode(register) {
  signup = register;
  verification(null);
  const title = signup ? 'Create an account' : 'Sign in';
  get('account-title').textContent = get('account-submit').textContent = title;
  get('account-switch').textContent = signup ? 'Already have an account? Sign in' : 'Create an account';
  get('account-name-field').hidden = !signup;
  get('account-name').required = signup;
  get('account-password').minLength = signup ? 12 : 0;
  get('account-password').autocomplete = signup ? 'new-password' : 'current-password';
  get('account-password').value = get('login-otp').value = message.textContent = '';
  get('otp-field').hidden = true;
  get(signup ? 'account-name' : 'account-email').focus();
}
function showAccount(register) {
  if (user) {
    location.hash = 'profile';
    return;
  }
  dialog.showModal();
  mode(register);
}
document.querySelectorAll('[data-signup]').forEach(button => {
  button.onclick = () => showAccount(true);
});
open.onclick = () => showAccount(false);
get('account-switch').onclick = () => mode(challenge ? true : !signup);
get('account-close').onclick = () => dialog.close();
dialog.onclose = () => {
  form.reset();
  verification(null);
};
dialog.oncancel = event => {
  if (get('account-submit').disabled) event.preventDefault();
};
document.addEventListener('easyqr:expired', () => setUser(null));
get('logout').onclick = async () => {
  try {
    await request({action:'signout'});
    history.replaceState(null, '', location.pathname);
    setUser(null);
    window.scrollTo(0, 0);
  } catch (error) { alert(error.message); }
};

form.onsubmit = event => {
  event.preventDefault();
  submitAccount(signup ? (challenge ? 'verify_signup' : 'signup') : 'signin');
};
resend.onclick = () => submitAccount('signup');

async function submitAccount(action) {
  if (get('account-submit').disabled) return;
  message.classList.remove('success');
  message.textContent = '';
  const controls = [resend,get('account-submit'),get('account-switch'),get('account-close')];
  controls.forEach(el => el.disabled = true);
  try {
    const fields = Object.fromEntries(new FormData(form));
    const result = await request({ action, challenge, ...fields });
    if (action === 'signup') {
      verification(result.challenge);
      message.classList.add('success');
      message.textContent = 'Code sent to ' + fields.email;
      return;
    }
    dialog.close();
    history.replaceState(null, '', '#dashboard');
    setUser(result.user);
    get(user.role === 'admin' ? 'report-title' : 'dashboard-title').focus();
  } catch (error) {
    message.textContent = error.message;
    if (challenge) code.select();
    if (error.message.includes('authenticator')) {
      get('otp-field').hidden = false;
      get('login-otp').select();
    }
  } finally {
    controls.forEach(el => el.disabled = false);
  }
};

request().then(({user: current}) => {
  if (current && !user && !dialog.open) setUser(current);
}).catch(error => {
  if (error instanceof TypeError) document.getElementById('offline-status').hidden = false;
});
