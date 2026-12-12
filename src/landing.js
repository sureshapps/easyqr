const home = document.getElementById('home');
const help = document.getElementById('help');

function showLandingPanel() {
  const showHelp = ['#help', '#how', '#faq'].includes(location.hash);
  home.hidden = showHelp;
  help.hidden = !showHelp;

  if (showHelp || location.hash === '#home') {
    const panel = showHelp ? help : home;
    panel.focus({ preventScroll: true });
    const target = location.hash === '#faq' ? document.getElementById('faq') : panel;
    target.scrollIntoView({ block: 'start' });
  }
}

window.addEventListener('hashchange', showLandingPanel);
showLandingPanel();
