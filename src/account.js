import { request } from './api-client.js';
import { connectAdmin } from './admin.js';
import { connectWorkspace } from './workspace.js';

const get = id => document.getElementById(id);
const dialog = get('account-dialog');
const open = get('account-open');
const adminOpen = get('admin-open');
const form = get('account-form');
const name = get('account-name');
const email = get('account-email');
const password = get('account-password');
const bio = get('account-bio');
const submit = get('account-submit');
const switchMode = get('account-switch');
const message = get('account-message');
let user;
let mode = 'signin';
let busy = false;

function status(text = '', ok = false) {
  message.textContent = text;
  message.classList.toggle('success', ok);
}

function showMode(next) {
  mode = next;
  const signup = mode === 'signup';
  const profile = mode === 'profile';
  const title = profile ? 'Your profile' : signup ? 'Create an account' : 'Sign in';
  get('account-title').textContent = title;
  submit.textContent = profile ? 'Save profile' : title;
  switchMode.textContent = profile ? 'Sign out' : signup ? 'Already have an account? Sign in' : 'Create an account';
  get('account-name-field').hidden = !signup && !profile;
  get('account-password-field').hidden = profile;
  get('account-bio-field').hidden = !profile;
  name.required = signup || profile;
  email.readOnly = profile;
  password.disabled = profile;
  password.required = !profile;
  password.minLength = signup ? 12 : 0;
  password.autocomplete = signup ? 'new-password' : 'current-password';
  password.value = '';
  if (profile) {
    name.value = user.name;
    email.value = user.email;
    bio.value = user.bio;
  }
  open.textContent = user ? 'My profile' : 'Sign in';
  adminOpen.hidden = !profile || user?.role !== 'admin';
  status();
}

async function account(body) {
  return (await request(body)).user;
}
connectAdmin(request, dialog);
connectWorkspace(request);
function publishUser() {
  document.dispatchEvent(new CustomEvent('easyqr:session', { detail: user }));
}
document.querySelectorAll('[data-signup]').forEach(button => {
  button.addEventListener('click', () => showAccount('signup'));
});
get('workspace-profile').addEventListener('click', () => open.click());
get('workspace-admin').addEventListener('click', () => {
  open.click();
  adminOpen.click();
});
document.addEventListener('easyqr:expired', () => {
  user = null;
  showMode('signin');
  publishUser();
});

function setBusy(value) {
  busy = value;
  submit.disabled = value;
  switchMode.disabled = value;
  form.setAttribute('aria-busy', String(value));
}

async function showAccount(initialMode) {
  if (dialog.open || busy) return;
  showMode(user ? 'profile' : initialMode);
  dialog.showModal();
  if (mode === 'signup') name.focus();
  if (mode === 'signin') email.focus();
  if (user) return;
  setBusy(true);
  try {
    user = await account();
    if (user) showMode('profile');
    publishUser();
  } catch (error) {
    status(error.message);
  } finally {
    setBusy(false);
  }
}
open.addEventListener('click', () => showAccount('signin'));
get('account-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { password.value = ''; });

switchMode.addEventListener('click', async () => {
  if (busy) return;
  if (mode !== 'profile') {
    showMode(mode === 'signin' ? 'signup' : 'signin');
    (mode === 'signup' ? name : email).focus();
    return;
  }
  setBusy(true);
  status();
  try {
    user = await account({ action: 'signout' });
    form.reset();
    showMode('signin');
    status('Signed out.', true);
    publishUser();
  } catch (error) {
    status(error.message);
  } finally {
    setBusy(false);
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  setBusy(true);
  status();
  try {
    user = await account({ action: mode, ...Object.fromEntries(new FormData(form)) });
    const saved = mode === 'profile';
    showMode('profile');
    publishUser();
    if (saved) status('Profile saved.', true);
    else {
      dialog.close();
      get('dashboard-title').focus();
    }
  } catch (error) {
    status(error.message);
  } finally {
    setBusy(false);
  }
});

// Reflect a returning user's session in the header before they open the dialog.
account().then(current => {
  if (current && !dialog.open) {
    user = current;
    open.textContent = 'My profile';
    publishUser();
  }
}).catch(() => {});
