// Enregistre le service worker (sw.js, portée = dossier du site, donc /olycity-r6/ sur GitHub Pages).
// Quand une nouvelle version prend la main, on recharge une fois si la page n'a pas encore servi ;
// sinon la nouvelle version s'affichera au prochain rechargement.
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  const avaitUnSw = Boolean(navigator.serviceWorker.controller);
  let utilisee = false;
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { utilisee = true; }, { once: true, capture: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (avaitUnSw && !utilisee) location.reload();
  });
  const enregistrer = () => navigator.serviceWorker.register('sw.js').catch(() => { /* hors ligne ou refusé */ });
  if (document.readyState === 'complete') enregistrer(); else addEventListener('load', enregistrer, { once: true });
}
