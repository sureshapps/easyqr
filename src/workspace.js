export function connectWorkspace(request) {
  const get = id => document.getElementById(id);
  const dashboard = get('dashboard');
  const gate = get('sign-in-gate');
  const library = get('qr-library');
  const list = get('qr-items');
  const message = get('qr-library-message');
  const query = get('qr-query');
  const save = get('save-qr');
  const title = get('qr-title');
  const previous = get('qr-prev');
  const next = get('qr-next');
  let viewer;
  let generated;
  let adminView = false;
  let filter = '';
  let pages = [null];
  let nextCursor;
  let revision = 0;

  async function api(body) {
    try {
      return await request(body);
    } catch (error) {
      if (error.status === 401) document.dispatchEvent(new Event('easyqr:expired'));
      throw error;
    }
  }

  function row(item) {
    const li = document.createElement('li');
    const description = document.createElement('div');
    const name = document.createElement('strong');
    const details = document.createElement('small');
    name.textContent = item.title;
    details.textContent = [
      item.type, new Date(item.createdAt).toLocaleDateString(), item.owner,
      item.restrictedAt ? 'Restricted by admin' : item.archivedAt ? 'Archived' : 'Available',
    ].filter(Boolean).join(' · ');
    description.append(name, details);
    li.append(description);
    const controls = document.createElement('div');
    controls.className = 'admin-actions';

    function button(label, action) {
      const control = document.createElement('button');
      control.className = 'nav-button';
      control.type = 'button';
      control.textContent = label;
      control.addEventListener('click', async () => {
        control.disabled = true;
        const current = revision;
        try {
          const result = await api({ action, id: item.id });
          if (current !== revision) return;
          if (action === 'qr_open') {
            document.dispatchEvent(new CustomEvent('easyqr:open-qr', { detail: result }));
            get('generator').scrollIntoView();
          } else {
            await load();
          }
        } catch (error) {
          if (current === revision) message.textContent = error.message;
        } finally {
          control.disabled = false;
        }
      });
      controls.append(control);
    }
    if (adminView) {
      button(item.restrictedAt ? 'Remove restriction' : 'Restrict', item.restrictedAt ? 'qr_admin_restore' : 'qr_admin_restrict');
    } else {
      if (!item.archivedAt && !item.restrictedAt) button('Open', 'qr_open');
      button(item.archivedAt ? 'Restore' : 'Archive', item.archivedAt ? 'qr_restore' : 'qr_archive');
    }
    li.append(controls);
    return li;
  }

  function showActivity(activity) {
    const peak = Math.max(1, ...activity.map(day => day.total));
    const bars = activity.map(day => {
      const item = document.createElement('li');
      const bar = document.createElement('span');
      bar.className = 'activity-bar';
      bar.style.setProperty('--bar-height', (100 * day.total / peak) + '%');
      const count = document.createElement('strong');
      count.textContent = day.total;
      const label = document.createElement('small');
      label.textContent = day.label;
      item.append(count, bar, label);
      return item;
    });
    get('qr-activity').replaceChildren(...bars);
  }

  async function load() {
    const current = ++revision;
    list.replaceChildren();
    previous.disabled = next.disabled = true;
    message.textContent = 'Loading QR codes…';
    try {
      const data = await api({ action: adminView ? 'qr_admin_list' : 'qr_list', search: filter, before: pages.at(-1) });
      if (current !== revision) return;
      nextCursor = data.next;
      previous.disabled = pages.length <= 1;
      next.disabled = !nextCursor;
      list.replaceChildren(...data.items.map(row));
      message.textContent = data.items.length ? '' : 'No saved QR codes found.';
      if (!adminView) {
        for (const key of ['total', 'active', 'recent']) get('qr-' + key).textContent = data.counts[key];
        showActivity(data.activity);
      }
    } catch (error) {
      if (current === revision) message.textContent = error.message;
    }
  }

  function view(admin) {
    adminView = admin;
    pages = [null];
    filter = query.value = '';
    get('qr-library-title').textContent = admin ? 'Manage all QR codes' : 'Saved QR codes';
    load();
  }

  document.addEventListener('easyqr:session', event => {
    const user = event.detail;
    const changedAccount = viewer?.email !== user?.email;
    viewer = user;
    dashboard.hidden = !user;
    gate.hidden = Boolean(user);
    document.body.classList.toggle('has-session', Boolean(user));
    get('workspace-user').textContent = user?.name || '';
    get('workspace-admin').hidden = get('workspace-admin-qr').hidden = user?.role !== 'admin';
    if (!user || changedAccount) {
      adminView = false;
      revision++;
      list.replaceChildren();
      get('qr-activity').replaceChildren();
      for (const key of ['total', 'active', 'recent']) get('qr-' + key).textContent = '—';
      title.value = '';
      if (user) view(false);
    }
  });
  dashboard.querySelector('a[href="#qr-library"]').addEventListener('click', () => {
    view(false);
    get('workspace-admin-qr').removeAttribute('aria-current');
    dashboard.querySelector('a[href="#qr-library"]').setAttribute('aria-current','page');
  });
  get('workspace-admin-qr').addEventListener('click', () => {
    document.dispatchEvent(new Event("easyqr:manage"));
    view(true);
    library.scrollIntoView();
  });
  get('qr-search').addEventListener('submit', event => {
    event.preventDefault();
    filter = query.value.trim();
    pages = [null];
    load();
  });
  previous.addEventListener('click', () => {
    pages.pop();
    load();
  });
  next.addEventListener('click', () => {
    pages.push(nextCursor);
    load();
  });
  document.addEventListener('easyqr:generated', event => {
    generated = event.detail;
    save.hidden = !generated;
  });
  save.addEventListener('submit', async event => {
    event.preventDefault();
    if (!generated || !viewer) return;
    const button = save.querySelector('button');
    const owner = viewer.email;
    button.disabled = true;
    try {
      await api({ action: 'qr_save', title: title.value, ...generated });
      if (viewer?.email !== owner) return;
      title.value = '';
      view(false);
      library.scrollIntoView();
    } catch (error) {
      if (viewer?.email === owner) get('design-message').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}
