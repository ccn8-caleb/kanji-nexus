// Kanji Nexus's settings for the shared concatn8 modules (site/js/c8/, copied from
// ccn8-caleb/concatn8-modules). This file is Kanji Nexus's own: copying a new release of
// the modules never touches it. The fields a module reads are required.

import { APP_VERSION, BUILD, BUILD_DATE, CHANGELOG_URL } from '../core/version.js';

export default {
  // localStorage keys: kanji_nexus_lang, kanji_nexus_theme, kanji_nexus_gdrive_token,
  // kanji_nexus_seen_version (unchanged from before the modules).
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
  // shell/hub.js: the header, tab bar, Data panel frame and version footer.
  shell: {
    name: 'Kanji Nexus',
    pickerId: 'kanji-nexus',
    // The nav, in order. To add a mini-app, add it here and create <file> with the same header slots.
    pages: [
      { id: 'map', ja: 'マップ', en: 'Map', tipJa: '漢字・熟語ネットワーク図', tipEn: 'Kanji & Compound Network Map', file: 'index.html', icon: 'map' },
      { id: 'stats', ja: '統計・索引', en: 'Stats & Index', tipJa: '統計ダッシュボードと五十音索引', tipEn: 'Statistics & Kana Index', file: 'stats.html', icon: 'stats' },
      { id: 'drill', ja: '復習ドリル', en: 'SRS Drill', tipJa: '間隔反復フラッシュカード練習', tipEn: 'Spaced Repetition Flashcard Drill', file: 'drill.html', icon: 'drill' },
    ],
    version: { app: APP_VERSION, build: BUILD, date: BUILD_DATE, changelog: CHANGELOG_URL },
    credits: [
      { ja: '辞書データ', en: 'Dictionary data', html: '<a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project" target="_blank" rel="noopener noreferrer">JMdict</a> © <a href="https://www.edrdg.org/edrdg/licence.html" target="_blank" rel="noopener noreferrer">EDRDG, CC BY-SA 4.0</a>' },
      { ja: '漢字データ', en: 'Kanji data', html: '<a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project" target="_blank" rel="noopener noreferrer">KANJIDIC2</a>, <a href="https://www.edrdg.org/krad/kradinf.html" target="_blank" rel="noopener noreferrer">KRADFILE</a> © <a href="https://www.edrdg.org/edrdg/licence.html" target="_blank" rel="noopener noreferrer">EDRDG, CC BY-SA 4.0</a>; <a href="https://kanjivg.tagaini.net" target="_blank" rel="noopener noreferrer">KanjiVG</a> © Ulrich Apel, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a>' },
    ],
  },
};
