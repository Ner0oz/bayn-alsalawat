// Usage: <script src=".../widget.js" data-cities="jeddah-sa"></script>
// Optional: data-lang="ar", data-length="60", data-email="you@company.com", data-visitor="no"
// The page also gets a "meeting:pick" event with the chosen time.
(() => {
  const tag = document.currentScript, d = tag.dataset, frame = document.createElement('iframe');
  const lang = d.lang || (document.documentElement.lang.startsWith('ar') ? 'ar' : 'en');
  const q = new URLSearchParams({ c: d.cities || 'jeddah-sa', l: d.length || 30, g: lang, v: d.visitor === 'no' ? 0 : 1 });
  frame.src = new URL('widget/', tag.src) + '#' + q;
  frame.title = lang === 'ar' ? 'اختيار موعد الاجتماع' : 'Pick a meeting time';
  frame.allow = 'clipboard-write';
  frame.style.cssText = 'display:block;width:100%;max-width:26rem;height:640px;border:0;border-radius:12px;color-scheme:light';
  tag.after(frame);
  addEventListener('message', e => {
    if (e.source !== frame.contentWindow || !e.data) return;
    if (e.data.meeting === 'size') frame.style.height = Math.min(Math.max(+e.data.height || 0, 300), 2000) + 'px';
    if (e.data.meeting === 'pick') {
      const go = frame.dispatchEvent(new CustomEvent('meeting:pick', { detail: e.data.detail, bubbles: true, cancelable: true }));
      if (go && d.email) location.href = 'mailto:' + encodeURIComponent(d.email).replace('%40', '@') + '?subject=' + encodeURIComponent(lang === 'ar' ? 'موعد اجتماع' : 'Meeting time') + '&body=' + encodeURIComponent(e.data.detail.text);
    }
  });
})();
