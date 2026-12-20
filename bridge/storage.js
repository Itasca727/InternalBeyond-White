/* Prefix only IB settings. The browser's Storage prototype stays untouched. */
const ibwLocal = (() => {
  'use strict';
  const prefix = 'ibw1:ib:';
  function keys() {
    const list = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) list.push(k.slice(prefix.length));
    }
    return list;
  }
  return Object.freeze({
    getItem(k) { return localStorage.getItem(prefix + k); },
    setItem(k, v) { return localStorage.setItem(prefix + k, v); },
    removeItem(k) { return localStorage.removeItem(prefix + k); },
    get length() { return keys().length; },
    key(i) { return keys()[i] ?? null; }
  });
})();
