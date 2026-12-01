// Kanji Nexus's settings for the shared concatn8 modules (site/js/c8/, copied from
// ccn8-caleb/concatn8-modules). This file is Kanji Nexus's own: copying a new release of
// the modules never touches it. The fields a module reads are required.

import { BUILD } from '../core/version.js';

export default {
  // localStorage keys: kanji_nexus_lang, kanji_nexus_theme, kanji_nexus_gdrive_token
  // (unchanged from before the modules).
  storagePrefix: 'kanji_nexus',
  defaultLang: 'ja',
  // <meta name="theme-color"> for each theme.
  themeColor: { light: '#ffffff', dark: '#0f172a' },
  serviceWorker: new URL('../../sw.js', import.meta.url),
  // japanese/dict.js: JMdict shards built at deploy (site/dict/), versioned per build.
  dict: { url: new URL('../../dict/', import.meta.url), version: BUILD },
  // drive/auth.js: the OAuth client ID (public by design; '' hides Drive sync). Its
  // "Authorized JavaScript origins" must list every origin the site is served from, e.g.
  // https://kanjinexus.concatn8.com and http://localhost:8000. Setup: README, "Google Drive sync".
  drive: { clientId: '1055288958071-h695nenuouqugs68paoi820v9s7p5nnl.apps.googleusercontent.com' },
};
