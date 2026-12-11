const actions = {
  admin_suspend: { label: 'Suspend', prompt: 'Suspend this account and sign it out everywhere?', done: 'Account suspended.' },
  admin_reactivate: { label: 'Reactivate', done: 'Account reactivated.' },
  admin_revoke: { label: 'Revoke sessions', prompt: 'Sign this account out everywhere?', done: 'Sessions revoked.' },
};

export function connectAdmin(request, profileDialog) {
  const get = id => document.getElementById(id);
  const dialog = get('admin-dialog');
  const opener = get('admin-open');
  const search = get('admin-search');
  const query = get('admin-query');
  const message = get('admin-message');
  const list = get('admin-users');
  const counts = get('admin-counts');
  const previous = get('admin-prev');
  const next = get('admin-next');
  let filter = '';
  let history = [null];
  let nextCursor;
  let busy = false;

  function status(text, success = false) {
    message.textContent = text;
    message.classList.toggle('success', success);
  }

  function setBusy(value) {
    busy = value;
    dialog.setAttribute('aria-busy', String(value));
    search.querySelector('button').disabled = value;
    for (const button of list.querySelectorAll('button')) button.disabled = value;
    previous.disabled = value || history.length < 2;
    next.disabled = value || !nextCursor;
  }

  function row(account) {
    const item = document.createElement('li');
    const details = document.createElement('div');
    const name = document.createElement('strong');
    const email = document.createElement('small');
    const badge = document.createElement('span');
    name.textContent = account.name;
    email.textContent = account.email;
    badge.className = 'admin-badge';
    badge.textContent = account.role === 'admin' ? 'Admin' : account.suspendedAt ? 'Suspended' : 'Active';
    details.append(name, email, badge);
    item.append(details);
    if (account.role !== 'admin') {
      const controls = document.createElement('div');
      controls.className = 'admin-actions';
      const keys = account.suspendedAt ? ['admin_reactivate'] : ['admin_suspend', 'admin_revoke'];
      for (const action of keys) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'nav-button';
        button.textContent = actions[action].label;
        button.addEventListener('click', async () => {
          if (busy) return;
          const options = actions[action];
          if (options.prompt && !window.confirm(options.prompt)) return;
          setBusy(true);
          status('');
          try {
            await request({ action, userId: account.id });
            await loadUsers(history, options.done);
          } catch (error) {
            status(error.message);
          } finally {
            setBusy(false);
          }
        });
        controls.append(button);
      }
      item.append(controls);
    }
    return item;
  }

  async function loadUsers(pages, success = '') {
    setBusy(true);
    status('Loading accounts…');
    try {
      const data = await request({ action: 'admin_list', search: filter, before: pages.at(-1) });
      if (!dialog.open) return;
      history = pages;
      nextCursor = data.next;
      for (const key of ['total', 'admins', 'suspended']) get(`admin-${key}`).textContent = data.counts[key];
      counts.hidden = false;
      list.replaceChildren(...data.users.map(row));
      status(success || (data.users.length ? '' : 'No matching accounts.'), Boolean(success));
    } catch (error) {
      list.replaceChildren();
      counts.hidden = true;
      nextCursor = null;
      status(error.message);
    } finally {
      setBusy(false);
    }
  }

  opener.addEventListener('click', () => {
    if (busy) return;
    profileDialog.close();
    filter = query.value = '';
    history = [null];
    nextCursor = null;
    counts.hidden = true;
    list.replaceChildren();
    dialog.showModal();
    loadUsers(history);
  });
  get('admin-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => get('account-open').focus());
  search.addEventListener('submit', event => {
    event.preventDefault();
    if (busy) return;
    filter = query.value.trim();
    loadUsers([null]);
  });
  previous.addEventListener('click', () => loadUsers(history.slice(0, -1)));
  next.addEventListener('click', () => loadUsers([...history, nextCursor]));
}
