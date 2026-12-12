const offline = document.querySelector('#offline-status');
const retry = document.querySelector('#reconnect');
const area = document.querySelector('.install-area');
const install = document.querySelector('#install-app');
const help = document.querySelector('#install-help');
const standalone = matchMedia('(display-mode: standalone)');
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let promptEvent;

function updateConnection() {
  offline.hidden = navigator.onLine;
  if (navigator.onLine && !document.body.classList.contains('has-session') &&
      !document.querySelector('dialog[open]')) location.reload();
}
offline.hidden = navigator.onLine;
retry.onclick = () => location.reload();
window.addEventListener('offline', updateConnection);
window.addEventListener('online', updateConnection);

function updateInstall() {
  area.hidden = standalone.matches || navigator.standalone || !(ios || promptEvent);
}
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    updateInstall();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    area.hidden = true;
  });
  standalone.addEventListener('change', updateInstall);
  install.onclick = async () => {
    if (promptEvent) {
      const event = promptEvent;
      promptEvent = null;
      updateInstall();
      await event.prompt();
    } else if (ios) {
      help.textContent = 'Open EasyQR in Safari, tap Share, choose Add to Home Screen, then tap Add.';
      help.hidden = !help.hidden;
      install.setAttribute('aria-expanded', String(!help.hidden));
    }
  };
  navigator.serviceWorker.register('/sw.js').then(updateInstall)
    .catch(error => console.warn('EasyQR offline setup failed', error));
}
