/* CampusFlow AI support widget. Talks to /api/chat (or data-api on the script tag). */
(function () {
  if (window.__cfWidget) return;
  window.__cfWidget = true;

  var script = document.currentScript;
  var API = (script && script.getAttribute('data-api')) || '/api/chat';
  var history = [];
  var busy = false;

  var css = '' +
    '#cfw-btn{position:fixed;right:16px;bottom:16px;z-index:9998;width:56px;height:56px;border-radius:50%;border:0;cursor:pointer;background:#0284c7;color:#fff;box-shadow:0 4px 14px rgba(12,74,110,.35);font-size:26px;line-height:1}' +
    '#cfw-btn:focus-visible,#cfw-send:focus-visible,#cfw-in:focus-visible,#cfw-x:focus-visible{outline:3px solid #38bdf8;outline-offset:2px}' +
    '#cfw-box{position:fixed;right:16px;bottom:84px;z-index:9999;width:min(360px,calc(100vw - 32px));height:min(480px,calc(100vh - 110px));background:#fff;border:1px solid #dde3ec;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.2);display:none;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;color:#111827}' +
    '#cfw-box.open{display:flex}' +
    '#cfw-h{background:#0c4a6e;color:#fff;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;font-weight:600;font-size:15px}' +
    '#cfw-x{background:none;border:0;color:#fff;font-size:22px;cursor:pointer;line-height:1}' +
    '#cfw-m{flex:1;overflow-y:auto;padding:12px;background:#f0f4f8;display:flex;flex-direction:column;gap:8px}' +
    '.cfw-b{max-width:85%;padding:8px 11px;border-radius:12px;font-size:14px;line-height:1.4;white-space:pre-wrap;word-wrap:break-word}' +
    '.cfw-u{align-self:flex-end;background:#0284c7;color:#fff;border-bottom-right-radius:3px}' +
    '.cfw-a{align-self:flex-start;background:#fff;border:1px solid #dde3ec;border-bottom-left-radius:3px}' +
    '.cfw-go{align-self:flex-start;background:#e0f2fe;color:#0c4a6e;border:1px solid #38bdf8;border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer}' +
    '#cfw-f{display:flex;gap:8px;padding:10px;border-top:1px solid #dde3ec;background:#fff}' +
    '#cfw-in{flex:1;border:1px solid #c8d3e0;border-radius:10px;padding:9px 10px;font-size:14px;min-width:0}' +
    '#cfw-send{background:#0284c7;color:#fff;border:0;border-radius:10px;padding:0 14px;font-size:14px;cursor:pointer}' +
    '#cfw-send:disabled{opacity:.55;cursor:default}' +
    '#cfw-n{font-size:11px;color:#6b7280;padding:0 12px 8px;background:#fff}';

  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }

  var btn = el('button', { id: 'cfw-btn', type: 'button', 'aria-label': 'Open CampusFlow support chat' }, '💬');
  var box = el('div', { id: 'cfw-box', role: 'dialog', 'aria-label': 'CampusFlow support chat' });
  var head = el('div', { id: 'cfw-h' });
  head.appendChild(el('span', null, 'CampusFlow Support'));
  var x = el('button', { id: 'cfw-x', type: 'button', 'aria-label': 'Close chat' }, '×');
  head.appendChild(x);
  var msgs = el('div', { id: 'cfw-m', 'aria-live': 'polite' });
  var form = el('form', { id: 'cfw-f' });
  var input = el('input', { id: 'cfw-in', type: 'text', maxlength: '500', placeholder: 'Ask a question…', autocomplete: 'off', 'aria-label': 'Your message' });
  var send = el('button', { id: 'cfw-send', type: 'submit' }, 'Send');
  form.appendChild(input);
  form.appendChild(send);
  var note = el('div', { id: 'cfw-n' }, 'AI assistant — never share passwords or PINs.');
  box.appendChild(head); box.appendChild(msgs); box.appendChild(form); box.appendChild(note);
  document.body.appendChild(btn);
  document.body.appendChild(box);

  function add(text, cls) {
    var b = el('div', { 'class': 'cfw-b ' + cls }, text);
    msgs.appendChild(b);
    msgs.scrollTop = msgs.scrollHeight;
    return b;
  }

  function addGo(path) {
    var g = el('button', { 'class': 'cfw-go', type: 'button' }, 'Take me there →');
    g.addEventListener('click', function () {
      if (/^\/[a-z]+\.html$/.test(path)) window.location.href = path;
    });
    msgs.appendChild(g);
    msgs.scrollTop = msgs.scrollHeight;
  }

  function toggle(open) {
    var willOpen = open == null ? !box.classList.contains('open') : open;
    box.classList.toggle('open', willOpen);
    if (willOpen) {
      if (!msgs.children.length) add('Hi! I can answer questions about CampusFlow or take you to the right page. What do you need?', 'cfw-a');
      setTimeout(function () { input.focus(); }, 50);
    }
  }
  btn.addEventListener('click', function () { toggle(); });
  x.addEventListener('click', function () { toggle(false); btn.focus(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.classList.contains('open')) { toggle(false); btn.focus(); } });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text || busy) return;
    input.value = '';
    add(text, 'cfw-u');
    busy = true; send.disabled = true;
    var wait = add('…', 'cfw-a');
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, history: history.slice(-6) })
    }).then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (d) {
        var reply = (d && d.reply) || 'Something went wrong — please try again.';
        wait.textContent = reply;
        history.push({ role: 'user', text: text }, { role: 'model', text: reply });
        if (d && d.path) addGo(d.path);
      })
      .catch(function () { wait.textContent = 'Could not reach support right now. Please try again.'; })
      .then(function () { busy = false; send.disabled = false; msgs.scrollTop = msgs.scrollHeight; });
  });
})();
