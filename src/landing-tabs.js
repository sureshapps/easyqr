const landing = document.querySelector('#sign-in-gate');
const tablist = landing.querySelector('[role="tablist"]');
const tabs = [...tablist.querySelectorAll('[role="tab"]')];
const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
const helpSections = new Set(['#how', '#faq']);

function activate(hash) {
  const active = hash === '#help' || helpSections.has(hash) ? 1 : 0;
  tabs.forEach((tab, index) => {
    const selected = index === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    panels[index].hidden = !selected;
  });
  return tabs[active];
}

function select(hash) {
  if (location.hash !== hash) history.pushState(null, '', hash);
  return activate(hash);
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => select('#' + panels[index].id));
});

tablist.addEventListener('keydown', event => {
  const index = tabs.indexOf(event.target);
  if (index < 0) return;
  const target = {
    ArrowLeft: (index + tabs.length - 1) % tabs.length,
    ArrowRight: (index + 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1,
  }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  select('#' + panels[target].id).focus();
});

document.querySelectorAll('a[href="#how"], a[href="#faq"]').forEach(link => {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    select(link.hash).focus({ preventScroll: true });
    // Keep the tabs in view while opening the first help section.
    const target = link.hash === '#faq' ? document.querySelector('#faq') : tablist;
    target.scrollIntoView();
  });
});

function openLinkedPanel() {
  const hash = location.hash;
  activate(hash);
  if (!landing.hidden && helpSections.has(hash)) {
    document.querySelector(hash).scrollIntoView();
  }
}

window.addEventListener('hashchange', openLinkedPanel);
openLinkedPanel();
