/* ===== FUVARSZERVEZŐ V159/V160 – OUTLOOK IMPORT A FÜGGŐ RENDELÉSEKNÉL ======
   A Függő rendelések oldal tetején „⇩ Outlook import ide” mező. Az ide
   húzott levél (.msg vagy rendelés-PDF) előnézete UGYANEZEN AZ OLDALON
   jelenik meg – ugyanazokkal a kártyákkal, mint az Outlook importnál (szám,
   projekt, dátum, egyéb melléklet javítható) –, minden rendelés eleve
   „Függő rendelésbe” jelöléssel, a KÖVETKEZŐ munkanapi rákérdezéssel.
   „Importálás a függők közé” után csak a függők közé kerülnek.

   V160: az előnézet nem az Outlook import oldalon, hanem itt látszik; az
   Outlook import oldal félbehagyott előnézete külön marad (nem keveredik).
   A behúzáskor a sáv nem „remeg” (a gyermekelemek fölött nem veszti el a
   kiemelést). */
(function (global) {
  'use strict';
  const api = () => global.V41OutlookImport;
  const nextWorkday = () => {
    const d = new Date(); d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const isFlagged = entry => !!entry?.fromPendingPageV159;

  /* a két előnézet (Outlook import oldal / Függő rendelések oldal) külön él:
     mindig az aktuális oldalé van a közös listában, a másik félre van téve */
  let stashedImport = [];      // az Outlook import oldal előnézete, amíg itt vagyunk
  let stashedPending = [];     // a függő-oldali előnézet, amíg máshol vagyunk
  let mode = 'import';         // melyik előnézet van most a közös listában
  let previewHome = null;      // a Dobozos előnézet eredeti helye

  function currentPage() {
    return document.querySelector('section.page.active')?.id || '';
  }
  function swapTo(target) {
    const list = api()?.getPending?.() || [];
    if (target === mode) return;
    if (target === 'pending') {
      stashedImport = list.filter(e => !isFlagged(e));
      api()?.setPending?.([...stashedPending, ...list.filter(isFlagged)]);
      stashedPending = [];
    } else {
      stashedPending = list.filter(isFlagged);
      api()?.setPending?.([...stashedImport, ...list.filter(e => !isFlagged(e))]);
      stashedImport = [];
    }
    mode = target;
  }
  function movePreview(toPending) {
    const preview = document.getElementById('v41BoxPreview');
    const host = document.getElementById('v160PendingPreview');
    if (!preview || !host) return;
    if (!previewHome) previewHome = { parent: preview.parentElement, next: preview.nextSibling };
    if (toPending) { if (preview.parentElement !== host) host.appendChild(preview); }
    else if (previewHome && preview.parentElement !== previewHome.parent) previewHome.parent.insertBefore(preview, previewHome.next);
  }
  function refreshPanel() {
    const panel = document.getElementById('v160PendingImport');
    if (!panel) return;
    const list = (api()?.getPending?.() || []).filter(isFlagged);
    panel.hidden = !list.length;
    const approved = list.filter(e => e.approved).length;
    const summary = panel.querySelector('.v160-summary');
    if (summary) summary.textContent = `${list.length} rendelés az előnézetben · jóváhagyva: ${approved} · rákérdezés alapból: ${nextWorkday().replace(/-/g, '.')}.`;
    const commit = panel.querySelector('.v160-commit');
    if (commit) commit.disabled = !approved;
  }
  function syncWithPage() {
    const onPending = currentPage() === 'pendingOrders';
    swapTo(onPending ? 'pending' : 'import');
    movePreview(onPending);
    if (onPending) api()?.setPending?.(api()?.getPending?.() || []);
    refreshPanel();
  }

  async function importToPendingV159(fileList) {
    const files = [...(fileList || [])].filter(file => /\.(msg|pdf)$/i.test(file.name || ''));
    if (!files.length) { global.alert?.('Ide Outlook-levelet (.msg) vagy rendelés-PDF-et húzz.'); return 0; }
    if (currentPage() === 'pendingOrders') syncWithPage();
    else swapTo('pending');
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
    if (currentPage() === 'pendingOrders') movePreview(true);
    refreshPanel();
    document.getElementById('v160PendingImport')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    return fresh.length;
  }

  async function commitPendingImportV160() {
    const list = (api()?.getPending?.() || []).filter(isFlagged);
    if (!list.some(e => e.approved)) return;
    await api()?.commitImport?.();
    refreshPanel();
    const left = (api()?.getPending?.() || []).filter(isFlagged);
    if (!left.length) global.toastV147?.('A rendelések a Függő rendelések közé kerültek.');
    try { global.showPage?.('pendingOrders'); } catch (_) {}
  }

  /* a behúzás kiemelése remegés nélkül: a gyermekelemek fölött a böngésző
     „kilépett / belépett” jelzései nem kapcsolgatják a kiemelést */
  function steadyDrop(zone, onFiles) {
    let depth = 0;
    zone.addEventListener('dragenter', event => { event.preventDefault(); event.stopPropagation(); depth++; zone.classList.add('v161-dragover'); });
    zone.addEventListener('dragover', event => { event.preventDefault(); event.stopPropagation(); });
    zone.addEventListener('dragleave', event => { event.stopPropagation(); depth = Math.max(0, depth - 1); if (!depth) zone.classList.remove('v161-dragover'); });
    zone.addEventListener('drop', event => { event.preventDefault(); event.stopPropagation(); depth = 0; zone.classList.remove('v161-dragover'); onFiles(event.dataTransfer?.files); });
  }

  function installUi() {
    const section = document.getElementById('pendingOrders');
    if (!section || section.querySelector('.v159-pending-drop')) return;
    const zone = document.createElement('div');
    zone.className = 'v159-pending-drop'; zone.tabIndex = 0; zone.setAttribute('role', 'button');
    zone.innerHTML = '<span>⇩ Outlook import ide – húzd ide a levelet (.msg) vagy a rendelés PDF-jét, vagy kattints</span><input type="file" accept=".msg,.pdf" multiple hidden>';
    const input = zone.querySelector('input');
    zone.addEventListener('click', event => { if (event.target !== input) input.click(); });
    zone.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); } });
    input.addEventListener('change', () => { importToPendingV159(input.files); input.value = ''; });
    steadyDrop(zone, files => importToPendingV159(files));

    const panel = document.createElement('div');
    panel.id = 'v160PendingImport'; panel.className = 'panel v160-pending-import'; panel.hidden = true;
    panel.innerHTML = `<div class="v160-head"><b>Előnézet – ezek a függők közé kerülnek</b><span class="v160-summary"></span></div>
      <div id="v160PendingPreview"></div>
      <div class="v160-actions"><button type="button" class="secondary v160-clear">Előnézet törlése</button><button type="button" class="v160-commit" disabled>Importálás a függők közé</button></div>`;
    panel.querySelector('.v160-commit').addEventListener('click', commitPendingImportV160);
    panel.querySelector('.v160-clear').addEventListener('click', () => {
      if (!global.confirm?.('Törlöd az előnézetet? (A Függő rendelések nem változnak.)')) return;
      api()?.setPending?.((api()?.getPending?.() || []).filter(e => !isFlagged(e)));
      refreshPanel();
    });
    const head = section.querySelector('.page-head');
    if (head) { head.after(zone); zone.after(panel); } else { section.prepend(panel); section.prepend(zone); }

    /* oldalváltáskor az előnézet a helyére kerül */
    const orig = global.showPage;
    if (typeof orig === 'function' && !orig.__v160) {
      const wrapped = function () { const r = orig.apply(this, arguments); try { syncWithPage(); } catch (e) { console.warn('[V160] előnézet', e); } return r; };
      wrapped.__v160 = true;
      global.showPage = wrapped;
      try { showPage = wrapped; } catch (_) {}
    }
    /* a kártyák változásakor (jóváhagyás, törlés) a gomb és az összesítés frissül */
    const preview = document.getElementById('v41BoxPreview');
    if (preview) new MutationObserver(() => { if (mode === 'pending') refreshPanel(); }).observe(preview, { childList: true, subtree: true });
  }

  global.v159ImportToPending = importToPendingV159;
  global.v160CommitPendingImport = commitPendingImportV160;
  global.v159NextWorkday = nextWorkday;
  global.v160SteadyDrop = steadyDrop;
  if (typeof document !== 'undefined') {
    const start = () => installUi();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
