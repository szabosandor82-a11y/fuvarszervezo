/* ===== FUVARSZERVEZŐ V167 – KIMUTATÁS EXCEL EXPORT ========================
   A Kimutatás oldalon „⤓ Excel export” gomb. Időszak: hónap, teljes év vagy
   egyedi (tól–ig). A fájl fülei:
     - Összesítő: cégenként és fuvarosonként (km üresen – a GPS alapján kézzel
       töltendő; az összesen-sorok képlettel adnak össze), diagrammal;
     - Havi bontás (rövid, legfeljebb ~2 hónapos időszaknál: Napi bontás),
       diagrammal;
     - Projektek: lerakónként, a legtöbbet kiszolgált projekttel kezdve,
       diagrammal (első 10);
     - Fuvarok: az időszak minden fuvarja egy sorban.
   A diagramok valódi Excel-diagramok. A fájlt saját, függőség nélküli
   OOXML-író állítja elő (a beépített Excel-kezelő diagramot nem tud írni). */
(function (global) {
  'use strict';
  const st = () => (typeof state !== 'undefined' ? state : (global.state || {}));
  const nrm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hu = isoDate => { const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}.${m[2]}.${m[3]}.` : ''; };
  const todayIso = () => iso(new Date());

  /* ---------- adatok ---------- */
  function companyOf(order) {
    try { if (typeof global.orderCompanyV126 === 'function') return global.orderCompanyV126(order) || 'stand98'; } catch (_) {}
    return 'stand98';
  }
  function companyName(key) {
    const c = global.COMPANIES_V126 || {};
    return c[key]?.name || (key === 'future' ? 'Future' : 'Stand98');
  }
  function driverOf(order) {
    const v = (st().vehicles || []).find(x => String(x.id) === String(order.vehicleId));
    return v ? (v.driverName || v.name || 'Sofőr') : '—';
  }
  function statusOf(order) {
    if (order.completed) return 'Teljesítve';
    return String(order.scheduleDate || '') < todayIso() ? 'Meghiúsult' : 'Ütemezve';
  }
  function ordersIn(from, to) {
    return (st().orders || []).filter(o => { const d = String(o.scheduleDate || '').slice(0, 10); return d && d >= from && d <= to; })
      .slice().sort((a, b) => String(a.scheduleDate).localeCompare(String(b.scheduleDate)) || driverOf(a).localeCompare(driverOf(b), 'hu') || (+a.sequence || 0) - (+b.sequence || 0));
  }
  function stats(list) {
    const completed = list.filter(o => o.completed);
    const pick = new Set(completed.map(o => `${o.scheduleDate}|${nrm(o.pickupAddress || o.pickupName)}`).filter(x => x.split('|')[1]));
    const drop = new Set(completed.map(o => `${o.scheduleDate}|${nrm(o.dropAddress || o.projectName)}`).filter(x => x.split('|')[1]));
    return { completed: completed.length, pickups: pick.size, drops: drop.size, failed: list.filter(o => statusOf(o) === 'Meghiúsult').length };
  }
  function periodKey(order, monthly) { const d = String(order.scheduleDate).slice(0, 10); return monthly ? d.slice(0, 7) : d; }
  function periodLabel(key) { return key.length === 7 ? `${key.slice(0, 4)}.${key.slice(5, 7)}.` : hu(key); }
  function periodsBetween(from, to, monthly) {
    const out = [];
    if (monthly) {
      let y = +from.slice(0, 4), m = +from.slice(5, 7);
      const endY = +to.slice(0, 4), endM = +to.slice(5, 7);
      while (y < endY || (y === endY && m <= endM)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
    } else {
      const d = new Date(from + 'T12:00:00'), end = new Date(to + 'T12:00:00');
      while (d <= end) { if (d.getDay() !== 0 && d.getDay() !== 6) out.push(iso(d)); d.setDate(d.getDate() + 1); }
    }
    return out;
  }
  function projectKey(o) {
    const p = (st().projects || []).find(x => o.projectId && String(x.id) === String(o.projectId));
    const name = p?.name || o.projectName || '';
    return name ? 'p:' + nrm(name) : 'a:' + nrm(o.dropAddress || 'ismeretlen');
  }

  /* ---------- XLSX író (OOXML, tömörítés nélküli ZIP) ---------- */
  const enc = text => (typeof TextEncoder !== 'undefined') ? new TextEncoder().encode(text)
    : Uint8Array.from(unescape(encodeURIComponent(text)), c => c.charCodeAt(0));
  const xe = s => String(s ?? '').replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const col = i => { let s = ''; i += 1; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  const ref = (c, r) => `${col(c)}${r + 1}`;
  const absRange = (sheet, c1, r1, c2, r2) => `'${sheet.replace(/'/g, "''")}'!$${col(c1)}$${r1 + 1}:$${col(c2)}$${r2 + 1}`;
  const S = { normal: 2, header: 1, total: 3, km: 4, title: 5, company: 6, note: 7 };

  /* egy munkalap: cellák (r, c) → {v, f, s}, oszlopszélességek, diagramok */
  function newSheet(name) {
    return { name, rows: [], widths: [], charts: [],
      set(r, c, v, s = S.normal) { (this.rows[r] = this.rows[r] || [])[c] = { v, s }; },
      formula(r, c, f, s = S.total) { (this.rows[r] = this.rows[r] || [])[c] = { f, s }; } };
  }
  function sheetXml(sh, drawingRel) {
    const rows = sh.rows.map((cells, r) => {
      if (!cells) return '';
      const cs = cells.map((cell, c) => {
        if (!cell) return '';
        const a = ref(c, r);
        if (cell.f) return `<c r="${a}" s="${cell.s}"><f>${xe(cell.f)}</f></c>`;
        if (cell.v === '' || cell.v === null || cell.v === undefined) return `<c r="${a}" s="${cell.s}"/>`;
        if (typeof cell.v === 'number' && isFinite(cell.v)) return `<c r="${a}" s="${cell.s}"><v>${cell.v}</v></c>`;
        return `<c r="${a}" s="${cell.s}" t="inlineStr"><is><t xml:space="preserve">${xe(cell.v)}</t></is></c>`;
      }).join('');
      return `<row r="${r + 1}">${cs}</row>`;
    }).join('');
    const cols = sh.widths.length ? `<cols>${sh.widths.map((w, i) => w ? `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>` : '').join('')}</cols>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
      + `<sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rows}</sheetData>`
      + `<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>${drawingRel ? '<drawing r:id="rId1"/>' : ''}</worksheet>`;
  }
  const COLORS = ['1D6FD1', 'F3A43B', '10B981', '8B5CF6', 'E5484D', '0EA5E9', '64748B', 'D946EF'];
  function chartXml(ch) {
    const strCache = vals => `<c:strCache><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${xe(v)}</c:v></c:pt>`).join('')}</c:strCache>`;
    const numCache = vals => `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${+v || 0}</c:v></c:pt>`).join('')}</c:numCache>`;
    const sers = ch.series.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>`
      + `<c:tx><c:strRef><c:f>${xe(s.nameRef)}</c:f>${strCache([s.name])}</c:strRef></c:tx>`
      + `<c:spPr><a:solidFill><a:srgbClr val="${COLORS[i % COLORS.length]}"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>`
      + `<c:cat><c:strRef><c:f>${xe(ch.catRef)}</c:f>${strCache(ch.cats)}</c:strRef></c:cat>`
      + `<c:val><c:numRef><c:f>${xe(s.valRef)}</c:f>${numCache(s.vals)}</c:numRef></c:val></c:ser>`).join('');
    const horizontal = ch.dir === 'bar';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
      + `<c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr><a:defRPr sz="1300" b="1"/></a:pPr><a:r><a:rPr lang="hu-HU" sz="1300" b="1"/><a:t>${xe(ch.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`
      + `<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/><c:barChart><c:barDir val="${horizontal ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${sers}`
      + `<c:gapWidth val="70"/><c:axId val="50010"/><c:axId val="50020"/></c:barChart>`
      + `<c:catAx><c:axId val="50010"/><c:scaling><c:orientation val="${horizontal ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50020"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`
      + `<c:valAx><c:axId val="50020"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? 'b' : 'l'}"/><c:majorGridlines/><c:numFmt formatCode="0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50010"/><c:crosses val="${horizontal ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`
      + `</c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
  }
  function drawingXml(charts) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">`
      + charts.map((ch, i) => `<xdr:twoCellAnchor><xdr:from><xdr:col>${ch.at.c1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at.r1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>`
        + `<xdr:to><xdr:col>${ch.at.c2}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at.r2}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>`
        + `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Diagram ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>`
        + `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">`
        + `<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${i + 1}"/>`
        + `</a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('') + `</xdr:wsDr>`;
  }
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF5B6F82"/><name val="Calibri"/></font></fonts>`
    + `<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>`
    + `<fill><patternFill patternType="solid"><fgColor rgb="FF1D6FD1"/><bgColor indexed="64"/></patternFill></fill>`
    + `<fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF5"/><bgColor indexed="64"/></patternFill></fill>`
    + `<fill><patternFill patternType="solid"><fgColor rgb="FFFFF6D5"/><bgColor indexed="64"/></patternFill></fill>`
    + `<fill><patternFill patternType="solid"><fgColor rgb="FFDDE7F2"/><bgColor indexed="64"/></patternFill></fill></fills>`
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFC9D2DA"/></left><right style="thin"><color rgb="FFC9D2DA"/></right><top style="thin"><color rgb="FFC9D2DA"/></top><bottom style="thin"><color rgb="FFC9D2DA"/></bottom><diagonal/></border></borders>`
    + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>`
    + `<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>`
    + `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>`
    + `<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>`
    + `<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>`
    + `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>`
    + `<xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>`
    + `<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>`
    + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  function buildXlsx(sheets) {
    const files = [];
    const add = (name, text) => files.push({ name, data: enc(text) });
    let chartNo = 0, drawingNo = 0;
    const overrides = [];
    sheets.forEach((sh, i) => {
      const n = i + 1;
      let drawingRel = false;
      if (sh.charts.length) {
        drawingNo += 1; drawingRel = true;
        add(`xl/worksheets/_rels/sheet${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${drawingNo}.xml"/></Relationships>`);
        const rels = sh.charts.map((ch, k) => { chartNo += 1; add(`xl/charts/chart${chartNo}.xml`, chartXml(ch)); overrides.push(`<Override PartName="/xl/charts/chart${chartNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);
          return `<Relationship Id="rId${k + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${chartNo}.xml"/>`; }).join('');
        add(`xl/drawings/_rels/drawing${drawingNo}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`);
        add(`xl/drawings/drawing${drawingNo}.xml`, drawingXml(sh.charts));
        overrides.push(`<Override PartName="/xl/drawings/drawing${drawingNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
      }
      add(`xl/worksheets/sheet${n}.xml`, sheetXml(sh, drawingRel));
      overrides.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    });
    add('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets.map((sh, i) => `<sheet name="${xe(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
    add('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((sh, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    add('xl/styles.xml', STYLES);
    add('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    add('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${overrides.join('')}</Types>`);
    files.unshift(files.pop());   // [Content_Types].xml legyen az első
    return zip(files);
  }
  let CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) { CRC_TABLE = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    const parts = [], central = []; let offset = 0;
    const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    for (const f of files) {
      const name = enc(f.name), crc = crc32(f.data), size = f.data.length;
      const head = Uint8Array.from([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(size), ...u32(size), ...u16(name.length), ...u16(0)]);
      parts.push(head, name, f.data);
      central.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(size), ...u32(size), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), name);
      offset += head.length + name.length + size;
    }
    const centralSize = central.reduce((n, p) => n + p.length, 0);
    const end = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(centralSize), ...u32(offset), ...u16(0)]);
    const all = [...parts, ...central, end], total = all.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(total); let pos = 0; for (const p of all) { out.set(p, pos); pos += p.length; }
    return out;
  }

  /* ---------- a munkafüzet ---------- */
  function buildWorkbook(from, to) {
    const orders = ordersIn(from, to);
    const span = (new Date(to + 'T12:00:00') - new Date(from + 'T12:00:00')) / 86400000;
    const monthly = span > 62;
    const title = `${hu(from)} – ${hu(to)}`;
    const made = `Készült: ${hu(todayIso())} · A „Megtett km” oszlop üres: a GPS alapján töltendő ki, az összesen-sorok maguktól összeadják.`;
    const companies = ['stand98', 'future'];
    const drivers = [...new Set(orders.map(driverOf))].sort((a, b) => a.localeCompare(b, 'hu'));

    /* 1. Összesítő */
    const s1 = newSheet('Összesítő');
    s1.widths = [18, 16, 14, 14, 11, 11, 13, 3, 16, 16];
    s1.set(0, 0, `Kimutatás – ${title}`, S.title);
    s1.set(1, 0, made, S.note);
    const H = ['Cég', 'Fuvaros', 'Megtett km', 'Teljesített rendelések', 'Felrakók', 'Lerakók', 'Meghiúsult fuvarok'];
    H.forEach((h, c) => s1.set(3, c, h, S.header));
    let r = 4; const totalRows = [];
    for (const key of companies) {
      const own = orders.filter(o => companyOf(o) === key);
      const rows = drivers.map(d => ({ d, ...stats(own.filter(o => driverOf(o) === d)) })).filter(x => x.completed || x.failed);
      if (!rows.length) continue;
      const first = r;
      for (const x of rows) {
        s1.set(r, 0, companyName(key)); s1.set(r, 1, x.d); s1.set(r, 2, '', S.km);
        s1.set(r, 3, x.completed); s1.set(r, 4, x.pickups); s1.set(r, 5, x.drops); s1.set(r, 6, x.failed); r++;
      }
      s1.set(r, 0, companyName(key), S.total); s1.set(r, 1, 'összesen', S.total);
      for (let c = 2; c <= 6; c++) s1.formula(r, c, `SUM(${ref(c, first)}:${ref(c, r - 1)})`);
      totalRows.push(r); r++;
    }
    if (totalRows.length) {
      s1.set(r, 0, 'MINDÖSSZESEN', S.company); s1.set(r, 1, '', S.company);
      for (let c = 2; c <= 6; c++) s1.formula(r, c, totalRows.map(t => ref(c, t)).join('+'), S.company);
    } else s1.set(r, 0, 'Ebben az időszakban nincs fuvar.');
    // diagram-segédtábla: fuvarosonként, összes cég
    s1.set(3, 8, 'Fuvaros', S.header); s1.set(3, 9, 'Teljesített (összes cég)', S.header);
    const perDriver = drivers.map(d => ({ d, n: orders.filter(o => driverOf(o) === d && o.completed).length })).filter(x => x.n);
    perDriver.forEach((x, i) => { s1.set(4 + i, 8, x.d); s1.set(4 + i, 9, x.n); });
    if (perDriver.length) s1.charts.push({ title: 'Teljesített rendelések fuvarosonként', dir: 'col', at: { c1: 8, r1: 5 + perDriver.length, c2: 16, r2: 24 + perDriver.length },
      cats: perDriver.map(x => x.d), catRef: absRange(s1.name, 8, 4, 8, 3 + perDriver.length),
      series: [{ name: 'Teljesített (összes cég)', nameRef: absRange(s1.name, 9, 3, 9, 3), vals: perDriver.map(x => x.n), valRef: absRange(s1.name, 9, 4, 9, 3 + perDriver.length) }] });

    /* 2. Havi / Napi bontás */
    const s2 = newSheet(monthly ? 'Havi bontás' : 'Napi bontás');
    const periods = periodsBetween(from, to, monthly);
    s2.widths = [14, 16, 16, 14, 14, 11, 11, 13];
    s2.set(0, 0, `${monthly ? 'Havi' : 'Napi'} bontás – ${title}`, S.title);
    s2.set(1, 0, 'Teljesített rendelések fuvarosonként (a diagram ebből készül), alatta a részletes bontás.', S.note);
    s2.set(3, 0, monthly ? 'Hónap' : 'Nap', S.header);
    drivers.forEach((d, i) => s2.set(3, 1 + i, d, S.header));
    s2.set(3, 1 + drivers.length, 'Összesen', S.header);
    periods.forEach((p, i) => {
      const rr = 4 + i;
      s2.set(rr, 0, periodLabel(p));
      drivers.forEach((d, k) => s2.set(rr, 1 + k, orders.filter(o => periodKey(o, monthly) === p && driverOf(o) === d && o.completed).length));
      if (drivers.length) s2.formula(rr, 1 + drivers.length, `SUM(${ref(1, rr)}:${ref(drivers.length, rr)})`, S.normal);
      else s2.set(rr, 1, 0);
    });
    const wideEnd = 3 + periods.length;
    s2.set(wideEnd + 1, 0, 'Összesen', S.total);
    for (let c = 1; c <= drivers.length + 1; c++) s2.formula(wideEnd + 1, c, `SUM(${ref(c, 4)}:${ref(c, wideEnd)})`);
    if (drivers.length && periods.length) s2.charts.push({ title: `Teljesített rendelések ${monthly ? 'hónaponként' : 'naponként'}`, dir: 'col',
      at: { c1: drivers.length + 3, r1: 3, c2: drivers.length + 13, r2: 23 },
      cats: periods.map(periodLabel), catRef: absRange(s2.name, 0, 4, 0, wideEnd),
      series: drivers.map((d, k) => ({ name: d, nameRef: absRange(s2.name, 1 + k, 3, 1 + k, 3), vals: periods.map(p => orders.filter(o => periodKey(o, monthly) === p && driverOf(o) === d && o.completed).length), valRef: absRange(s2.name, 1 + k, 4, 1 + k, wideEnd) })) });
    let lr = Math.max(wideEnd + 4, 26);
    ['Időszak', 'Cég', 'Fuvaros', 'Megtett km', 'Teljesített', 'Felrakók', 'Lerakók', 'Meghiúsult'].forEach((h, c) => s2.set(lr, c, h, S.header));
    const longFirst = ++lr;
    for (const p of periods) for (const key of companies) for (const d of drivers) {
      const x = stats(orders.filter(o => periodKey(o, monthly) === p && companyOf(o) === key && driverOf(o) === d));
      if (!x.completed && !x.failed) continue;
      s2.set(lr, 0, periodLabel(p)); s2.set(lr, 1, companyName(key)); s2.set(lr, 2, d); s2.set(lr, 3, '', S.km);
      s2.set(lr, 4, x.completed); s2.set(lr, 5, x.pickups); s2.set(lr, 6, x.drops); s2.set(lr, 7, x.failed); lr++;
    }
    s2.set(lr, 0, 'Összesen', S.total); s2.set(lr, 1, '', S.total); s2.set(lr, 2, '', S.total);
    for (let c = 3; c <= 7; c++) s2.formula(lr, c, lr > longFirst ? `SUM(${ref(c, longFirst)}:${ref(c, lr - 1)})` : '0');

    /* 3. Projektek (lerakók) */
    const s3 = newSheet('Projektek');
    s3.widths = [9, 34, 34, 10, 12, 12, 9, 12, 28];
    s3.set(0, 0, `Projektek (lerakók) – ${title}`, S.title);
    s3.set(1, 0, 'A legtöbbet kiszolgált projekttel kezdve. „Fuvarok” = az időszakban ide ütemezett összes fuvar.', S.note);
    ['Helyezés', 'Projekt', 'Lerakó cím', 'Fuvarok', 'Teljesített', 'Meghiúsult', 'Tételek', 'Felrakók (különböző)', 'Fuvarosok'].forEach((h, c) => s3.set(3, c, h, S.header));
    const pmap = new Map();
    for (const o of orders) {
      const k = projectKey(o);
      if (!pmap.has(k)) pmap.set(k, { name: o.projectName || '(projekt nélkül)', addr: o.dropAddress || '', list: [] });
      const g = pmap.get(k); g.list.push(o); if (!g.addr && o.dropAddress) g.addr = o.dropAddress;
    }
    const projects = [...pmap.values()].map(g => ({ ...g, n: g.list.length, done: g.list.filter(o => o.completed).length, failed: g.list.filter(o => statusOf(o) === 'Meghiúsult').length,
      items: g.list.reduce((s, o) => s + (o.items || []).length, 0), pickups: new Set(g.list.map(o => nrm(o.pickupAddress || o.pickupName)).filter(Boolean)).size,
      drivers: [...new Set(g.list.map(driverOf))].join(', ') }))
      .sort((a, b) => b.n - a.n || b.done - a.done || a.name.localeCompare(b.name, 'hu'));
    projects.forEach((p, i) => {
      const rr = 4 + i;
      s3.set(rr, 0, i + 1); s3.set(rr, 1, p.name); s3.set(rr, 2, p.addr); s3.set(rr, 3, p.n); s3.set(rr, 4, p.done);
      s3.set(rr, 5, p.failed); s3.set(rr, 6, p.items); s3.set(rr, 7, p.pickups); s3.set(rr, 8, p.drivers);
    });
    const pEnd = 3 + projects.length;
    s3.set(pEnd + 1, 0, '', S.total); s3.set(pEnd + 1, 1, 'Összesen', S.total); s3.set(pEnd + 1, 2, '', S.total);
    for (let c = 3; c <= 6; c++) s3.formula(pEnd + 1, c, projects.length ? `SUM(${ref(c, 4)}:${ref(c, pEnd)})` : '0');
    const top = projects.slice(0, 10);
    if (top.length) s3.charts.push({ title: `A ${top.length} legtöbbet kiszolgált projekt (fuvarok száma)`, dir: 'bar',
      at: { c1: 10, r1: 3, c2: 20, r2: 25 }, cats: top.map(p => p.name), catRef: absRange(s3.name, 1, 4, 1, 3 + top.length),
      series: [{ name: 'Fuvarok', nameRef: absRange(s3.name, 3, 3, 3, 3), vals: top.map(p => p.n), valRef: absRange(s3.name, 3, 4, 3, 3 + top.length) }] });

    /* 4. Fuvarok */
    const s4 = newSheet('Fuvarok');
    s4.widths = [12, 10, 14, 16, 26, 30, 30, 30, 8, 12, 17, 9];
    ['Dátum', 'Cég', 'Fuvaros', 'Rendelésszám', 'Felrakó', 'Felrakó cím', 'Projekt', 'Lerakó cím', 'Tételek', 'Státusz', 'Teljesítés ideje', 'Visszáru'].forEach((h, c) => s4.set(0, c, h, S.header));
    orders.forEach((o, i) => {
      const rr = 1 + i, doneAt = o.completedAtV111 || o.completedAt || '';
      const d = doneAt ? new Date(doneAt) : null;
      const when = d && !isNaN(d) ? `${hu(iso(d))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
      [hu(o.scheduleDate), companyName(companyOf(o)), driverOf(o), (typeof global.orderLabelV145 === 'function' && global.orderLabelV145(o)) || o.orderNo || '',
        o.pickupName || '', o.pickupAddress || '', o.projectName || '', o.dropAddress || '', (o.items || []).length, statusOf(o), o.completed ? when : '', o.isReturn ? 'igen' : '']
        .forEach((v, c) => s4.set(rr, c, v));
    });
    return { bytes: buildXlsx([s1, s2, s3, s4]), orders: orders.length, monthly };
  }

  function download(bytes, name) {
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
  }

  /* ---------- időszak-választó ---------- */
  function rangeFor(kind, d) {
    if (kind === 'month') { const [y, m] = String(d.month || '').split('-').map(Number); if (!y || !m) return null; return { from: `${d.month}-01`, to: iso(new Date(y, m, 0)), name: d.month }; }
    if (kind === 'year') { const y = +d.year; if (!(y > 2000 && y < 2100)) return null; return { from: `${y}-01-01`, to: `${y}-12-31`, name: String(y) }; }
    if (!d.from || !d.to || d.from > d.to) return null;
    return { from: d.from, to: d.to, name: `${d.from}_${d.to}` };
  }
  function openDialog() {
    let dlg = document.getElementById('v167ExportDialog');
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'v167ExportDialog'; dlg.className = 'v167-dialog'; document.body.appendChild(dlg); }
    const now = new Date(), prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    dlg.innerHTML = `<form method="dialog" class="v167-box">
      <header><b>Kimutatás Excel export</b><button type="button" class="ghost" data-v167-close aria-label="Bezárás">×</button></header>
      <p class="v167-hint">Melyik időszakot exportáljam?</p>
      <label class="v167-opt"><input type="radio" name="v167kind" value="month" checked> Hónap <input type="month" name="month" value="${prevMonth}"></label>
      <label class="v167-opt"><input type="radio" name="v167kind" value="year"> Teljes év <input type="number" name="year" min="2020" max="2099" value="${now.getFullYear()}"></label>
      <div class="v167-opt"><label><input type="radio" name="v167kind" value="custom"> Egyedi időszak</label> <input type="date" name="from" value="${monthStart}" aria-label="Kezdő nap"> – <input type="date" name="to" value="${iso(now)}" aria-label="Utolsó nap"></div>
      <p class="v167-hint">Fülek: Összesítő, ${'Havi/Napi'} bontás, Projektek, Fuvarok – diagramokkal. A km oszlop üres, a GPS alapján töltendő ki.</p>
      <p class="v167-error" data-v167-error></p>
      <footer><button type="button" class="secondary" data-v167-close>Mégse</button><button type="button" class="primary" data-v167-go>⤓ Exportálás</button></footer>
    </form>`;
    const field = n => dlg.querySelector(`[name="${n}"]`);
    dlg.querySelectorAll('[data-v167-close]').forEach(b => b.addEventListener('click', () => dlg.close()));
    for (const n of ['month', 'year']) field(n).addEventListener('focus', () => { dlg.querySelector(`input[value="${n}"]`).checked = true; });
    for (const n of ['from', 'to']) field(n).addEventListener('focus', () => { dlg.querySelector('input[value="custom"]').checked = true; });
    dlg.querySelector('[data-v167-go]').addEventListener('click', () => {
      const kind = dlg.querySelector('input[name="v167kind"]:checked')?.value || 'month';
      const range = rangeFor(kind, { month: field('month').value, year: field('year').value, from: field('from').value, to: field('to').value });
      const err = dlg.querySelector('[data-v167-error]');
      if (!range) { err.textContent = kind === 'custom' ? 'Add meg a kezdő és az utolsó napot (a kezdő nem lehet későbbi).' : 'Adj meg érvényes időszakot.'; return; }
      err.textContent = '';
      try {
        const out = buildWorkbook(range.from, range.to);
        download(out.bytes, `Kimutatas_${range.name}.xlsx`);
        dlg.close();
        global.toastV147?.(`Excel kész: ${out.orders} fuvar (${range.name}).`);
      } catch (e) { console.error('[V167] export', e); err.textContent = 'Az exportálás nem sikerült: ' + (e?.message || e); }
    });
    if (!dlg.open) { try { dlg.showModal(); } catch (_) { dlg.setAttribute('open', ''); } }
    return dlg;
  }

  function install() {
    const refresh = document.getElementById('refreshReportBtn');
    if (refresh && !document.getElementById('v167ExportBtn')) {
      const btn = document.createElement('button');
      btn.id = 'v167ExportBtn'; btn.type = 'button'; btn.textContent = '⤓ Excel export';
      btn.addEventListener('click', openDialog);
      refresh.after(btn);
    }
    if (!document.getElementById('v167Css')) {
      const css = document.createElement('style'); css.id = 'v167Css';
      css.textContent = `#v167ExportBtn{margin-left:8px;background:#10b981;color:#fff;border:0;font-weight:700}
        .v167-dialog{max-width:520px;width:calc(100% - 32px);border:0;border-radius:14px;padding:0}
        .v167-box{padding:14px 16px;display:grid;gap:10px}.v167-box header{display:flex;justify-content:space-between;align-items:center}
        .v167-opt{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:14px;margin:0}.v167-opt label{display:flex;align-items:center;gap:6px;margin:0}
        .v167-opt input[type=month],.v167-opt input[type=number],.v167-opt input[type=date]{padding:5px 8px}
        .v167-hint{font-size:12px;color:#55697a;margin:0}.v167-error{color:#b91c1c;font-size:13px;margin:0}.v167-error:empty{display:none}
        .v167-box footer{display:flex;justify-content:flex-end;gap:8px}`;
      document.head.appendChild(css);
    }
  }

  global.v167BuildWorkbook = buildWorkbook;
  global.v167OpenExport = openDialog;
  global.v167RangeFor = rangeFor;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  }
})(typeof window !== 'undefined' ? window : globalThis);
