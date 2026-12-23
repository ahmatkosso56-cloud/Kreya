// Chargé avec « node --import » : redirige le client Neon vers tests/local-db.mjs.
// Toute autre requête vers Neon est bloquée, pour qu’un test n’atteigne jamais la vraie base.
const nativeFetch = globalThis.fetch;

function wrap(nextFetch) {
  return function localDatabaseFetch(input, init) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url ?? '';
    if (/^https:\/\/[^/]*kreya-local\.test\/sql/.test(url)) {
      return nativeFetch(`http://127.0.0.1:${process.env.KREYA_LOCAL_DB_PORT}/sql`, init);
    }
    if (/^https:\/\/[^/]*neon\.(tech|build)\//.test(url)) throw new Error('Accès à la base Neon réelle bloqué pendant les tests.');
    // Prestataires externes : redirigés vers un faux serveur lancé par le scénario, jamais contactés.
    const external = url.match(/^https:\/\/(api-checkout\.cinetpay\.com|api\.flutterwave\.com|app\.paydunya\.com|exp\.host|api\.resend\.com|api\.anthropic\.com)(\/.*)$/);
    if (external) return nativeFetch(`http://127.0.0.1:${process.env.KREYA_MOCK_PORT}/${external[1]}${external[2]}`, init);
    return nextFetch(input, init);
  };
}

// Expo remplace le fetch global au démarrage : on ré-enveloppe chaque remplaçant.
let current = wrap(nativeFetch);
Object.defineProperty(globalThis, 'fetch', {
  configurable: true,
  enumerable: true,
  get: () => current,
  set: (value) => { current = wrap(value); },
});
