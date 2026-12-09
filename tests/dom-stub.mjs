// The smallest browser surface the modules touch, so HTML builders that use them
// (core/breakdown-view.js) and the progress store (core/srs.js) can be tested under
// Node. Adapted from concatn8-modules' tests/dom-stub.mjs. Behaviour that needs a real page is checked by the browser tests.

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
globalThis.window = { addEventListener: () => {}, dispatchEvent: () => true };
globalThis.CustomEvent ??= class CustomEvent extends Event {
  constructor(type, init) {
    super(type);
    this.detail = init?.detail;
  }
};
// web-core's ui reads two media queries on import.
globalThis.matchMedia = () => ({ matches: false, addEventListener: () => {} });
