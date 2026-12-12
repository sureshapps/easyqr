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
get('account-switch').onclick = () => mode(!signup);
get('account-close').onclick = () => dialog.close();
dialog.onclose = () => form.reset();
document.addEventListener('easyqr:expired', () => setUser(null));
get('logout').onclick = async () => {
  try {
    await request({action:'signout'});
    history.replaceState(null, '', location.pathname);
    setUser(null);
    window.scrollTo(0, 0);
  } catch (error) { alert(error.message); }
};

form.onsubmit = async event => {
  event.preventDefault();
  const controls = [get('account-submit'),get('account-switch'),get('account-close')];
  controls.forEach(el => el.disabled = true);
  try {
    const result = await request({ action: signup ? 'signup' : 'signin', ...Object.fromEntries(new FormData(form)) });
    dialog.close();
    history.replaceState(null, '', '#dashboard');
    setUser(result.user);
    get(user.role === 'admin' ? 'report-title' : 'dashboard-title').focus();
  } catch (error) {
    message.textContent = error.message;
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
}).catch(() => {});
