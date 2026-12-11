import { connectAdmin } from './admin.js';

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

async function request(body) {
  const response = await fetch('/api/account', body ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : {});
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Accounts are temporarily unavailable. Try again later.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

async function account(body) {
  return (await request(body)).user;
}
connectAdmin(request, dialog);

function setBusy(value) {
  busy = value;
  submit.disabled = value;
  switchMode.disabled = value;
  form.setAttribute('aria-busy', String(value));
}

open.addEventListener('click', async () => {
  showMode(user ? 'profile' : 'signin');
  dialog.showModal();
  if (user) return;
  setBusy(true);
  try {
    user = await account();
    if (user) showMode('profile');
  } catch (error) {
    status(error.message);
  } finally {
    setBusy(false);
  }
});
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
    status(saved ? 'Profile saved.' : 'You’re signed in.', true);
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
  }
}).catch(() => {});
