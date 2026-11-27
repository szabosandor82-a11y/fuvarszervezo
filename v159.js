/* ===== FUVARSZERVEZŐ V159 – OUTLOOK IMPORT A FÜGGŐ RENDELÉSEKNÉL ===========
   A Függő rendelések oldal tetején egy „Outlook import ide” mező: a ide
   húzott levél (.msg vagy rendelés-PDF) az Outlook import előnézetébe kerül,
   de minden rendelés eleve „Függő rendelésbe” jelöléssel, alapból a
   KÖVETKEZŐ munkanapi rákérdezéssel. Az előnézetben minden javítható (szám,
   projekt, dátum, egyéb melléklet); az „Importálás” után a rendelések CSAK a
   függők közé kerülnek, és a program visszaáll a Függő rendelések oldalra. */
(function (global) {
  'use strict';
  const api = () => global.V41OutlookImport;
  const nextWorkday = () => {
    const d = new Date(); d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const fmt = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}.${m[2]}.${m[3]}.` : ''; };

  async function importToPendingV159(fileList) {
    const files = [...(fileList || [])].filter(file => /\.(msg|pdf)$/i.test(file.name || ''));
    if (!files.length) { global.alert?.('Ide Outlook-levelet (.msg) vagy rendelés-PDF-et húzz.'); return 0; }
    const before = new Set((api()?.getPending?.() || []).map(entry => entry._id));
    await api()?.processFiles?.(files, 'dobozos');
    const all = api()?.getPending?.() || [];
    const fresh = all.filter(entry => !before.has(entry._id));
    const date = nextWorkday();
    for (const entry of fresh) {
      entry.pendingV151 = { date: entry.pendingV151?.date || date };
      entry.fromPendingPageV159 = true;
    }
    api()?.setPending?.(all);
    if (fresh.length) {
      global.showPage?.('outlookImport');
      showBanner();
    }
    return fresh.length;
  }

  function showBanner() {
    const page = document.getElementById('outlookImport');
    if (!page) return;
    let banner = document.getElementById('v159PendingBanner');
    const count = (api()?.getPending?.() || []).filter(e => e.fromPendingPageV159).length;
    if (!count) { banner?.remove(); return; }
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'v159PendingBanner'; banner.className = 'v159-pending-banner';
      const head = page.querySelector('.page-head');
      if (head) head.after(banner); else page.prepend(banner);
    }
    banner.textContent = `⏳ A Függő rendelések oldalról: ${count} rendelés a függők közé kerül (rákérdezés alapból ${fmt(nextWorkday())}). Ellenőrizd, javítsd, majd importáld.`;
  }

  function installDropZone() {
    const section = document.getElementById('pendingOrders');
    if (!section || section.querySelector('.v159-pending-drop')) return;
    const zone = document.createElement('div');
    zone.className = 'v159-pending-drop'; zone.tabIndex = 0; zone.setAttribute('role', 'button');
    zone.innerHTML = '⇩ Outlook import ide – húzd ide a levelet (.msg) vagy a rendelés PDF-jét, vagy kattints<input type="file" accept=".msg,.pdf" multiple hidden>';
    const input = zone.querySelector('input');
    zone.addEventListener('click', event => { if (event.target !== input) input.click(); });
    zone.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); } });
    input.addEventListener('change', () => { importToPendingV159(input.files); input.value = ''; });
    for (const type of ['dragenter', 'dragover']) zone.addEventListener(type, event => { event.preventDefault(); event.stopPropagation(); zone.classList.add('drag'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag'));
    zone.addEventListener('drop', event => { event.preventDefault(); event.stopPropagation(); zone.classList.remove('drag'); importToPendingV159(event.dataTransfer?.files); });
    const head = section.querySelector('.page-head');
    if (head) head.after(zone); else section.prepend(zone);
  }

  /* importálás után vissza a Függő rendelések oldalra */
  function watchCommit() {
    document.addEventListener('click', event => {
      if (!event.target?.closest?.('#v38CommitImport')) return;
      const had = (api()?.getPending?.() || []).some(e => e.fromPendingPageV159 && e.approved);
      if (!had) return;
      let tries = 0;
      const check = () => {
        const left = (api()?.getPending?.() || []).filter(e => e.fromPendingPageV159);
        if (left.some(e => e.approved) && ++tries < 30) { setTimeout(check, 300); return; }
        showBanner();
        if (!left.length) { global.showPage?.('pendingOrders'); global.toastV147?.('A rendelések a Függő rendelések közé kerültek.'); }
      };
      setTimeout(check, 400);
    }, true);
  }

  global.v159ImportToPending = importToPendingV159;
  global.v159NextWorkday = nextWorkday;
  if (typeof document !== 'undefined') {
    const start = () => { installDropZone(); watchCommit(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
