// The smallest browser surface the modules touch on import, so HTML builders that use
// them (core/breakdown-view.js) can be tested under Node. Adapted from concatn8-modules'
// tests/dom-stub.mjs. Behaviour that needs a real page is checked by the browser tests.

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};
const attrs = {};
globalThis.document = {
  documentElement: { setAttribute: (k, v) => (attrs[k] = v), getAttribute: (k) => attrs[k] },
  querySelectorAll: () => [],
  addEventListener: () => {},
};
globalThis.window = { addEventListener: () => {} };
// web-core's ui reads two media queries on import.
globalThis.matchMedia = () => ({ matches: false, addEventListener: () => {} });
