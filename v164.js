/* ===== FUVARSZERVEZŐ V164 – NAPI ÉRTESÍTŐ LEVÉL A PROJEKTEKNEK ===========
   A kereső mellett „✉ Értesítés” gomb: a megnyitott nap fuvarjait projektenként
   összesíti, és projektenként egy Outlook-levélpiszkozatot (.eml, X-Unsent)
   készít – kitöltött címzettel, így csak a Küldés gombot kell megnyomni.
     - Tárgy: Szállítás - <projekt> - <nap>
     - Szöveg: a sablon, a fuvarok táblázata (rendelésszám, felrakó, ki viszi),
       az aláírás (a függő rendelések E-mail gombjáéval azonos, logóval).
     - Melléklet: a projekt fuvarjainak rendelés-PDF-jei.
     - Címzett: a projekt „Értesítendők” listája (Törzsadatok → Projektek);
       ha üres, a projekt alap átvevője és a fuvarokon szereplő átvevők.
   Minden aznapi fuvar bekerül (visszáru, teljesített, Martin / Platós is). */
(function (global) {
  'use strict';
  const st = () => (typeof state !== 'undefined' ? state : (global.state || {}));
  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const nrm = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fmtDay = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}.${m[2]}.${m[3]}.` : ''; };
  const isEmail = v => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(v || '').trim());

  function currentDate() {
    return document.getElementById('workDate')?.value || (typeof selectedDate !== 'undefined' ? selectedDate : '') || iso(new Date());
  }
  function driverName(order) {
    const v = (st().vehicles || []).find(x => String(x.id) === String(order.vehicleId));
    return v ? (v.driverName || v.name || '') : 'nincs sofőrhöz rendelve';
  }
  function orderLabel(order) {
    try { if (typeof global.orderLabelV145 === 'function') return global.orderLabelV145(order) || order.orderNo || '—'; } catch (_) {}
    return order.orderNo || '—';
  }
  function projectOf(order) {
    const list = st().projects || [];
    return list.find(p => order.projectId && String(p.id) === String(order.projectId))
      || list.find(p => nrm(p.name) && nrm(p.name) === nrm(order.projectName)) || null;
  }

  /* ---------- címzettek ---------- */
  function notifyIds(project) {
    return String(project?.notifyRecipientIds || '').split(',').map(x => x.trim()).filter(Boolean);
  }
  function recipientsFor(project, orders) {
    const people = st().recipients || [];
    /* V164.1: egy átvevőnél több e-mail cím is megadható (vesszővel) */
    const split = v => String(v || '').split(/[,;\s]+/).filter(isEmail);
    let emails = [
      ...peopleOfProject(project),
      ...notifyIds(project).map(id => people.find(r => String(r.id) === id)).filter(Boolean)
    ].flatMap(r => split(r.email));
    if (!emails.length) {
      const def = people.find(r => project && String(r.id) === String(project.defaultRecipientId));
      emails = [def?.email, ...orders.map(o => o.recipientEmail)].flatMap(split);
    }
    return [...new Set(emails.map(e => e.trim()))];
  }

  /* ---------- csoportosítás projektenként ---------- */
  function groupsFor(date) {
    const orders = (st().orders || []).filter(o => String(o.scheduleDate || '').slice(0, 10) === date);
    const map = new Map();
    for (const order of orders) {
      const project = projectOf(order);
      const name = project?.name || order.projectName || '';
      const key = project ? 'p:' + project.id : name ? 'n:' + nrm(name) : 'x:nincs';
      if (!map.has(key)) map.set(key, { key, project, name: name || 'Projekt nélkül', orders: [] });
      map.get(key).orders.push(order);
    }
    const groups = [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'hu'));
    for (const g of groups) g.to = recipientsFor(g.project, g.orders);
    return groups;
  }

  /* ---------- levél szövege ---------- */
  function dayPhrase(date) {
    const t = new Date(); t.setDate(t.getDate() + 1);
    return date === iso(t) ? 'A holnapi napra' : `A ${fmtDay(date).replace(/\.$/, '')}-i napra`;
  }
  function introHtml(group, date) {
    const rows = group.orders
      .slice().sort((a, b) => driverName(a).localeCompare(driverName(b), 'hu') || (a.sequence || 0) - (b.sequence || 0))
      .map(o => `<tr><td style="border:1px solid #c9d2da;padding:4px 8px">${esc(orderLabel(o))}${o.isReturn ? ' <i>(visszáru)</i>' : ''}</td>`
        + `<td style="border:1px solid #c9d2da;padding:4px 8px">${esc(o.pickupName || '')}${o.pickupAddress ? `<br><span style="color:#555">${esc(o.pickupAddress)}</span>` : ''}</td>`
        + `<td style="border:1px solid #c9d2da;padding:4px 8px">${esc(driverName(o))}</td></tr>`).join('');
    return `Sziasztok!<br><br>${dayPhrase(date)} az alábbi fuvarokat ütemeztem szállításra. Amennyiben nem kapjátok meg, akkor a következő munkanapra újra ütemezem.<br><br>`
      + `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt">`
      + `<tr style="background:#eef3f7"><th style="border:1px solid #c9d2da;padding:4px 8px;text-align:left">Rendelésszám</th><th style="border:1px solid #c9d2da;padding:4px 8px;text-align:left">Felrakó</th><th style="border:1px solid #c9d2da;padding:4px 8px;text-align:left">Ki viszi?</th></tr>`
      + rows + `</table><br>Üdvözlettel:<br>Szabó Sándor / Stand98<br>`;
  }

  /* ---------- az aláírás és a logó a V155 levélépítőjéből ----------
     (ugyanaz az aláírás, mint a függő rendelések E-mail gombjánál) */
  function b64ToText(b64) {
    const bin = atob(String(b64).replace(/\s+/g, ''));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(bytes) : decodeURIComponent(escape(bin));
  }
  let sigCache = null;
  function signatureParts() {
    if (sigCache) return sigCache;
    const eml = typeof global.v155BuildEml === 'function' ? global.v155BuildEml(null) : '';
    const htmlB64 = (eml.split('Content-Type: text/html; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n')[1] || '').split('\r\n\r\n')[0];
    const html = htmlB64 ? b64ToText(htmlB64) : '';
    const body = (html.match(/<body[^>]*>([\s\S]*)<\/body>/) || [])[1] || '';
    const sig = body.includes('Köszi!<br><br>') ? body.slice(body.indexOf('Köszi!<br><br>') + 'Köszi!<br><br>'.length) : '';
    const logo = (eml.split('Content-Disposition: inline; filename="stand98.png"\r\n\r\n')[1] || '').split('\r\n\r\n')[0].replace(/\s+/g, '');
    sigCache = { sig, logo };
    return sigCache;
  }

  /* ---------- MIME ---------- */
  const utf8 = text => (typeof TextEncoder !== 'undefined') ? new TextEncoder().encode(text) : Uint8Array.from(unescape(encodeURIComponent(text)), c => c.charCodeAt(0));
  function b64Bytes(bytes) { let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
  const wrap = s => s.replace(/.{1,76}/g, '$&\r\n').replace(/\r\n$/, '');
  const encWord = text => `=?UTF-8?B?${b64Bytes(utf8(text))}?=`;
  function buildEml({ to, subject, html, attachments }) {
    const { sig, logo } = signatureParts();
    const mix = 'mix_' + Math.random().toString(36).slice(2), rel = 'rel_' + Math.random().toString(36).slice(2);
    const full = `<html><head><meta charset="utf-8"></head><body style="font-family:Calibri,Arial,sans-serif;font-size:11pt">${html}<br>${sig}</body></html>`;
    const parts = ['X-Unsent: 1', `To: ${(to || []).join(', ')}`, `Subject: ${encWord(subject)}`, 'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${mix}"`, '', `--${mix}`];
    if (logo) {
      parts.push(`Content-Type: multipart/related; boundary="${rel}"`, '', `--${rel}`,
        'Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', wrap(b64Bytes(utf8(full))), '',
        `--${rel}`, 'Content-Type: image/png; name="stand98.png"', 'Content-Transfer-Encoding: base64', 'Content-ID: <stand98logo@fuvarszervezo>',
        'Content-Disposition: inline; filename="stand98.png"', '', wrap(logo), '', `--${rel}--`, '');
    } else {
      parts.push('Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', wrap(b64Bytes(utf8(full))), '');
    }
    for (const f of attachments || []) {
      if (!f?.bytes) continue;
      parts.push(`--${mix}`, `Content-Type: ${f.type || 'application/pdf'}; name="${encWord(f.name)}"`, 'Content-Transfer-Encoding: base64',
        `Content-Disposition: attachment; filename="${encWord(f.name)}"`, '', wrap(b64Bytes(f.bytes)), '');
    }
    parts.push(`--${mix}--`, '');
    return parts.join('\r\n');
  }

  /* ---------- a fuvarok rendelés-PDF-jei ---------- */
  const digits = v => String(v || '').replace(/\D/g, '').replace(/^0+/, '');
  function choosePdfs(files, order) {
    const pdfs = files.filter(f => /\.pdf$/i.test(f.name || '') && !/aj[aá]nlat/i.test(f.name || ''));
    if (!pdfs.length) return [];
    const nos = [order.orderNo, ...(order.sourceOrderNos || [])].map(digits).filter(n => n.length >= 3);
    const hit = pdfs.filter(f => nos.some(n => digits(f.name).includes(n) || String(f.name).includes(n)));
    if (hit.length) return hit;
    const orderPdf = pdfs.filter(f => /megrendel|rendel/i.test(f.name));
    return orderPdf.length ? orderPdf : pdfs.slice(0, 1);
  }
  function dataUrlBytes(dataUrl) {
    const m = String(dataUrl || '').match(/^data:[^,]*;base64,(.*)$/);
    return m ? Uint8Array.from(atob(m[1]), c => c.charCodeAt(0)) : null;
  }
  async function orderPdfs(order) {
    const ids = [...new Set([order.id, order.attachFromOrderIdV153, order.movedFromOrderId].filter(Boolean).map(String))];
    for (const id of ids) {
      let stored = [];
      try { stored = (await global.mailAttachmentsV108?.(id)) || []; } catch (_) {}
      const local = (typeof global.loadOrderAttachmentsV73 === 'function' ? global.loadOrderAttachmentsV73(id) || [] : [])
        .map(f => ({ name: f.name || f.fileName || '', bytes: dataUrlBytes(f.dataUrl) }));
      const pick = choosePdfs([...stored.map(f => ({ name: f.name, bytes: f.bytes instanceof Uint8Array ? f.bytes : f.bytes ? new Uint8Array(f.bytes) : null })), ...local].filter(f => f.bytes), order);
      if (pick.length) return pick;
    }
    for (const id of ids) {
      try {
        const list = (await global.V44Online?.listDeliveryFiles?.(id)) || [];
        const pick = choosePdfs(list.filter(f => f.url).map(f => ({ name: f.file_name || '', url: f.url })), order);
        const out = [];
        for (const f of pick) { const res = await fetch(f.url); if (res.ok) out.push({ name: f.name, bytes: new Uint8Array(await res.arrayBuffer()) }); }
        if (out.length) return out;
      } catch (error) { console.warn('[V164] melléklet letöltése', error); }
    }
    return [];
  }

  /* ---------- egy projekt levele ---------- */
  async function buildGroupMail(group, date) {
    const attachments = [];
    const missing = [];
    for (const order of group.orders) {
      const files = await orderPdfs(order);
      if (!files.length) missing.push(orderLabel(order));
      for (const f of files) if (!attachments.some(a => a.name === f.name && a.bytes.length === f.bytes.length)) attachments.push({ ...f, type: 'application/pdf' });
    }
    const subject = `Szállítás - ${group.name} - ${fmtDay(date)}`;
    const eml = buildEml({ to: group.to, subject, html: introHtml(group, date), attachments });
    const size = attachments.reduce((n, f) => n + f.bytes.length, 0);
    return { eml, subject, missing, size, count: attachments.length };
  }
  function download(name, text) {
    const blob = new Blob([text], { type: 'message/rfc822' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
  }
  const fileName = (group, date) => `Szallitas_${String(group.name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^0-9A-Za-z_-]+/g, '_').slice(0, 60)}_${date}.eml`;

  /* ---------- összesítő ablak ---------- */
  let dialogGroups = [];
  function openDialog() {
    const date = currentDate();
    dialogGroups = groupsFor(date);
    let dlg = document.getElementById('v164NotifyDialog');
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'v164NotifyDialog'; dlg.className = 'v164-dialog'; document.body.appendChild(dlg); }
    const rows = dialogGroups.map((g, i) => `<div class="v164-row" data-i="${i}">
        <div class="v164-name"><b>${esc(g.name)}</b><small>${g.orders.length} fuvar · ${esc(g.orders.map(orderLabel).join(', '))}</small></div>
        <label class="v164-to">Címzett${g.to.length ? '' : ' <span class="v164-warn">– nincs e-mail cím</span>'}<input data-v164-to value="${esc(g.to.join(', '))}" placeholder="nev@ceg.hu, …"></label>
        <span class="v164-status" data-v164-status></span>
        <button type="button" data-v164-one="${i}">✉ Levél</button>
      </div>`).join('');
    dlg.innerHTML = `<form method="dialog" class="v164-box">
      <header><b>Értesítés a projekteknek – ${esc(fmtDay(date))}</b><button type="button" class="ghost" data-v164-close>×</button></header>
      <p class="v164-hint">Projektenként egy Outlook-levél (kitöltött címzettel, a fuvarok listájával és a rendelés-PDF-ekkel). A címzett itt átírható; tartósan a Törzsadatok → Projektek „Értesítendők” mezőjében állítható.</p>
      ${rows || '<p>Ezen a napon nincs fuvar.</p>'}
      <footer>${dialogGroups.length > 1 ? '<button type="button" data-v164-all>✉ Összes levél</button>' : ''}<button type="button" class="secondary" data-v164-close>Bezárás</button></footer>
    </form>`;
    dlg.querySelectorAll('[data-v164-close]').forEach(b => b.addEventListener('click', () => dlg.close()));
    dlg.querySelectorAll('[data-v164-one]').forEach(b => b.addEventListener('click', () => sendOne(+b.dataset.v164One, date)));
    dlg.querySelector('[data-v164-all]')?.addEventListener('click', async () => { for (let i = 0; i < dialogGroups.length; i++) { await sendOne(i, date); await new Promise(r => setTimeout(r, 500)); } });
    if (!dlg.open) { try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); } }
    return dlg;
  }
  async function sendOne(i, date) {
    const g = dialogGroups[i];
    const row = document.querySelector(`#v164NotifyDialog .v164-row[data-i="${i}"]`);
    const status = row?.querySelector('[data-v164-status]');
    const typed = row?.querySelector('[data-v164-to]')?.value || '';
    g.to = typed.split(/[,;\s]+/).filter(isEmail);
    if (status) { status.textContent = 'Készül…'; status.className = 'v164-status'; }
    try {
      const mail = await buildGroupMail(g, date);
      download(fileName(g, date), mail.eml);
      const notes = [];
      notes.push(`✓ ${mail.count} PDF`);
      if (mail.missing.length) notes.push(`nincs PDF: ${mail.missing.join(', ')}`);
      if (mail.size > 20 * 1024 * 1024) notes.push(`⚠ ${Math.round(mail.size / 1048576)} MB – az Outlook visszautasíthatja`);
      if (!g.to.length) notes.push('⚠ nincs címzett');
      if (status) { status.textContent = notes.join(' · '); status.className = 'v164-status ' + (mail.missing.length || !g.to.length || mail.size > 20971520 ? 'warn' : 'ok'); }
      return mail;
    } catch (error) {
      console.warn('[V164] levél', error);
      if (status) { status.textContent = 'Hiba: ' + (error?.message || error); status.className = 'v164-status warn'; }
      return null;
    }
  }

  /* ---------- gomb a kereső mellett ---------- */
  function installButton() {
    const search = document.querySelector('.header-search');
    if (!search || document.getElementById('v164NotifyBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'v164NotifyBtn'; btn.type = 'button'; btn.className = 'v164-notify-btn';
    btn.title = 'A megnyitott nap fuvarjai – értesítő levél projektenként az építésvezetőknek';
    btn.textContent = '✉ Értesítés';
    btn.addEventListener('click', openDialog);
    search.after(btn);
  }

  /* ---------- V164.1: az átvevő projektje (gördülő menü) ----------
     Törzsadatok → Átvevők → szerkesztés: a „Projekt” mező gördülő menü a
     projektek listájából. A projekt értesítő levele mindenkinek megy, akinek
     ez a projekt van beállítva (pl. Moxy → 2–3 ember). */
  function projectIdOfRecipient(r) {
    const list = st().projects || [];
    if (r?.projectId && list.some(p => String(p.id) === String(r.projectId))) return String(r.projectId);
    const byName = list.find(p => nrm(p.name) && nrm(p.name) === nrm(r?.project));
    if (byName) return String(byName.id);
    return '';
  }
  function peopleOfProject(project) {
    if (!project) return [];
    return (st().recipients || []).filter(r => projectIdOfRecipient(r) === String(project.id));
  }
  global.v164RecipientProjectsHtml = recipient => {
    let pid = projectIdOfRecipient(recipient);
    if (!pid && recipient?.id) {                 // aki egy projekt alap átvevője, annak az a projektje
      const own = (st().projects || []).filter(p => String(p.defaultRecipientId) === String(recipient.id));
      if (own.length === 1) pid = String(own[0].id);
    }
    const projects = (st().projects || []).filter(p => p.active !== false || String(p.id) === pid)
      .slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'hu'));
    const current = projects.find(p => String(p.id) === pid);
    return `<label>Projekt<select data-v164-project>
        <option value="">– nincs projekthez rendelve –</option>
        ${projects.map(p => `<option value="${esc(p.id)}" ${String(p.id) === pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      </select><input type="hidden" data-mf="project" value="${esc(current?.name || recipient?.project || '')}"><input type="hidden" data-mf="projectId" value="${esc(pid)}"></label>`;
  };
  function enhanceRecipientDialog() {
    if (typeof document === 'undefined' || !document?.querySelector) return;
    const sel = document.querySelector('#masterFields select[data-v164-project]');
    if (!sel || sel.dataset.ready) return;
    sel.dataset.ready = '1';
    const label = sel.closest('label');
    sel.addEventListener('change', () => {
      const p = (st().projects || []).find(x => String(x.id) === sel.value);
      label.querySelector('input[data-mf="project"]').value = p?.name || '';
      label.querySelector('input[data-mf="projectId"]').value = p ? String(p.id) : '';
    });
  }

  /* a projekt szerkesztőjében: kik kapják a levelet (csak megjelenítés) */
  global.v164NotifyFieldHtml = (value, label, project) => {
    const people = peopleOfProject(project);
    return `<div class="v164-notify"><b>Értesítendők</b> <small>(az Átvevőknél, a „Projekt” menüben állítható)</small>
      <div class="v164-people">${people.length ? people.map(r => `<div class="v164-person">${esc(r.name)} · <small>${r.email ? esc(r.email) : '<span class="v164-warn">nincs e-mail</span>'}</small></div>`).join('') : '<small>Senki nincs ehhez a projekthez rendelve – a levél az alap átvevőnek megy.</small>'}</div>
    </div>`;
  };
  function enhanceMasterDialog() {}
  function wrapMasterSubmit() {}

  function install() {
    installButton();
    wrapMasterSubmit();
    if (!document.getElementById('v164Css')) {
      const css = document.createElement('style'); css.id = 'v164Css';
      css.textContent = `
        .v164-notify-btn{margin-left:8px;padding:8px 12px;border-radius:10px;border:0;background:#10b981;color:#fff;font-weight:700;cursor:pointer;white-space:nowrap}
        .v164-notify-btn:hover{background:#0ea371}
        .v164-dialog{max-width:900px;width:calc(100% - 32px);border:0;border-radius:14px;padding:0}
        .v164-box{padding:14px 16px}.v164-box header{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
        .v164-hint{font-size:12px;color:#55697a;margin:0 0 10px}
        .v164-row{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1.4fr) auto;gap:6px 10px;align-items:end;padding:8px 0;border-top:1px solid #e1e8ee}
        .v164-name small{display:block;color:#55697a;font-size:11.5px}
        .v164-to{font-size:12px;margin:0}.v164-to input{width:100%;font-size:12.5px;padding:5px 7px}
        .v164-status{grid-column:1/-1;font-size:12px}.v164-status:empty{display:none}.v164-status.ok{color:#047857}.v164-status.warn{color:#b45309}
        .v164-warn{color:#b91c1c}
        .v164-box footer{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}
        .v164-notify{grid-column:1/-1;border:1px solid #d6e0e8;border-radius:10px;padding:8px}
        .v164-notify input[type=search]{width:100%;margin:6px 0}
        .v164-people{max-height:220px;overflow:auto;display:grid;gap:2px}
        .v164-person{display:flex;gap:6px;align-items:center;font-size:13px;margin:0}
        @media(max-width:760px){.v164-row{grid-template-columns:1fr}.v164-notify-btn{padding:8px}}`;
      document.head.appendChild(css);
    }
    try { new MutationObserver(() => { try { enhanceMasterDialog(); enhanceRecipientDialog(); } catch (_) {} }).observe(document.body, { childList: true, subtree: true }); } catch (_) {}
  }

  global.v164GroupsFor = groupsFor;
  global.v164OpenNotify = openDialog;
  global.v164BuildGroupMail = buildGroupMail;
  global.v164IntroHtml = introHtml;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  }
})(typeof window !== 'undefined' ? window : globalThis);
