/* Navigation only. Never hand a chat, credentials or settings across the frame. */
(() => {
  'use strict';
  const el = id => document.getElementById('dswi-shell-' + id);
  const dialog = el('window'), stage = el('stage'), state = el('state');
  const entry = el('open'), retry = el('retry'), note = el('note');
  const vv = window.visualViewport;
  let frame, watch, entryId = 0, noticeTimer;
  const nonce = Date.now().toString(36);
  function fit() {
    if (!dialog.open) return;
    dialog.style.setProperty('--vvh', (vv?.height || window.innerHeight) + 'px');
    dialog.style.setProperty('--vvy', (vv?.offsetTop || 0) + 'px');
  }
  function ready() {
    clearTimeout(noticeTimer);
    state.hidden = true;
    retry.hidden = true;
    el('direct').hidden = true;
    el('sub').textContent = 'White Inter · 继续对话';
  }
  function problem() {
    if (state.hidden) return;
    note.textContent = 'White Inter 还没打开。可以重试，或在新标签页打开同一份 White。';
    retry.hidden = false;
    el('direct').hidden = false;
    el('sub').textContent = 'White Inter · 重新连接';
  }
  function mount() {
    clearTimeout(noticeTimer);
    watch?.disconnect();
    frame?.remove();
    state.hidden = false;
    retry.hidden = true;
    el('direct').hidden = true;
    note.textContent = '正在打开 White Inter…';
    const view = document.createElement('iframe');
    view.id = 'dswi-shell-frame';
    view.title = 'White Inter 对话';
    view.referrerPolicy = 'no-referrer';
    view.src = './white/index.html';
    view.addEventListener('load', () => {
      if (view !== frame) return;
      let root;
      try { root = view.contentDocument?.getElementById('root'); } catch {}
      if (!root) { problem(); return; }
      const syncColor = () => {
        const doc = root.ownerDocument;
        const color = view.contentWindow.getComputedStyle(doc.body).backgroundColor;
        const rgb = color.match(/\d+(?:\.\d+)?/g);
        const theme = doc.documentElement.dataset.theme;
        const dark = rgb && rgb.length === 3
          ? (+rgb[0] * 299 + +rgb[1] * 587 + +rgb[2] * 114 < 140000)
          : theme === 'dark';
        dialog.classList.toggle('dswi-shell-dark', dark);
      };
      watch?.disconnect();
      watch = new MutationObserver(syncColor);
      watch.observe(root.ownerDocument.documentElement, {attributes:true, attributeFilter:['data-theme','class','style']});
      syncColor();
      if (root.firstElementChild) ready();
      else {
        const observer = new MutationObserver(() => {
          if (root.firstElementChild && view === frame) { observer.disconnect(); ready(); }
        });
        observer.observe(root, {childList:true});
      }
    });
    view.addEventListener('error', problem);
    frame = view;
    stage.append(view);
    noticeTimer = setTimeout(problem, 25000);
  }
  function open(push) {
    if (dialog.open || document.getElementById('lockscr')) return;
    dialog.showModal();
    document.documentElement.classList.add('dswi-shell-active');
    fit();
    if (!frame) mount();
    if (push) {
      try {
        history.pushState({ibw:nonce, id:++entryId}, '');
      } catch { /* Navigation buttons work without History API support. */ }
    }
  }
  function hide(desk) {
    if (!dialog.open) return;
    // Leave this exact iframe mounted, including its in-flight fetches.
    dialog.close();
    document.documentElement.classList.remove('dswi-shell-active');
    if (desk) {
      _sec.profile = 'cal';
      navTo('profile');
    } else {
      entry.focus({preventScroll:true});
    }
  }
  function leave(desk) {
    if (!dialog.open) return;
    hide(desk);
    if (history.state?.ibw === nonce) history.back();
  }
  entry.addEventListener('click', () => open(true));
  el('list').addEventListener('click', () => leave(false));
  el('desk').addEventListener('click', () => leave(true));
  retry.addEventListener('click', mount);
  dialog.addEventListener('cancel', e => { e.preventDefault(); leave(false); });
  window.addEventListener('popstate', e => {
    if (e.state?.ibw === nonce) open(false);
    else hide(false);
  });
  // A native dialog is in the top layer. Yield it if IB puts up its lock screen.
  new MutationObserver(() => {
    if (dialog.open && document.getElementById('lockscr')) leave(false);
  }).observe(document.body, {childList:true});
  vv?.addEventListener('resize', fit);
  vv?.addEventListener('scroll', fit);
  window.addEventListener('resize', fit);
})();
