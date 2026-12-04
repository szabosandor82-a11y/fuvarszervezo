const KEY='fuvarszervezo_v11';const APP_VERSION=(()=>{const v=window.V130Planner?.version||window.V128Planner?.version||window.V123Planner?.version||window.V122Planner?.version||window.V121Planner?.version||window.V55Planner?.version||window.V54Planner?.version||window.V53Planner?.version||'';return v?('V'+v):'V55'})();const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
const VEHICLE_TYPES=['3.5 T dobozos autó','3.5 T plató autó','7.5 tonnás dobozos autó','7.5 tonnás platós autó','7.5 tonnás emelőhátfalas autó','7.5 tonnás KCR-es autó','12 tonnás dobozos autó','12 tonnás platós autó','12 tonnás emelőhátfalas autó','12 tonnás KCR-es autó','24 tonnás kamion'];

/* ===== V126 – KÉT CÉG: STAND 98 ÉS STAND FUTURE =====================

   A FÁJL ELEJÉN áll, mert a belépés korábban hívhatja, mint ahová a
   V126-ban eredetileg került – a const addig nem elérhető, és a belépés
   "Cannot access before initialization" hibával állt meg.

   A fuvarok két céghez tartozhatnak. Az alapértelmezés MINDIG a Stand 98 –
   így a meglévő több száz fuvar és minden új felvitel változatlan marad,
   amíg valaki kifejezetten át nem állítja.

   A cég a fuvar tulajdonsága, nem a sofőré: ugyanaz a sofőr viszi mindkettőt.
   A visszáru és a hátralék örökli az eredeti fuvar cégét. */
const COMPANIES_V126 = {
  stand98: { id: 'stand98', name: 'Stand 98', short: 'Stand 98' },
  future:  { id: 'future',  name: 'Stand Future', short: 'Future' }
};

/* Az űrlap cégválasztója. Két gomb, mert egy kattintás legyen. */
function setOrderCompanyV126(ertek){
  const mezo=$('#orderCompanyV126');
  const vegleges=COMPANIES_V126[ertek]?ertek:'stand98';
  if(mezo)mezo.value=vegleges;
  for(const gomb of $$('.v126-company-btn'))
    gomb.classList.toggle('active',gomb.dataset.company===vegleges);
}
function bindOrderCompanyV126(){
  for(const gomb of $$('.v126-company-btn')){
    if(gomb.dataset.v126==='1')continue;
    gomb.dataset.v126='1';
    gomb.onclick=()=>setOrderCompanyV126(gomb.dataset.company);
  }
}
window.setOrderCompanyV126=setOrderCompanyV126;
window.bindOrderCompanyV126=bindOrderCompanyV126;

function orderCompanyV126(order, melyseg = 0){
  const ertek = String(order?.companyV126 || '').trim();
  if (COMPANIES_V126[ertek]) return ertek;

  /* V128: ha a fuvar ÁTHOZOTT – hátralék vagy visszáru –, és nincs saját
     cég-értéke, az EREDETI fuvarból örököljük. Ez a már létrejött fuvarokat
     is rendbe teszi, nem csak az ezutániakat.

     A melyseg a láncot zárja le: ha valaki kört csinálna a hivatkozásokkal,
     ne akadjunk el benne. */
  if (melyseg < 3 && order) {
    const forrasId = order.movedFromOrderId || order.sourceOrderId || order.failedMovedFrom;
    if (forrasId && typeof state !== 'undefined') {
      const forras = (state.orders || []).find(x => String(x.id) === String(forrasId));
      if (forras) return orderCompanyV126(forras, melyseg + 1);
    }
  }
  return 'stand98';   // alapértelmezés
}
function companyLabelV126(order){ return COMPANIES_V126[orderCompanyV126(order)].name; }
function isFutureOrderV126(order){ return orderCompanyV126(order) === 'future'; }

/* Örökítés: a visszáru és a hátralék ugyanahhoz a céghez tartozik, mint az
   eredeti fuvar. Enélkül a másolatok csendben visszaesnének Stand 98-ra. */
function inheritCompanyV126(forras, cel){
  if (!forras || !cel) return cel;
  cel.companyV126 = orderCompanyV126(forras);
  return cel;
}

window.COMPANIES_V126 = COMPANIES_V126;
window.orderCompanyV126 = orderCompanyV126;
window.companyLabelV126 = companyLabelV126;
window.isFutureOrderV126 = isFutureOrderV126;
window.inheritCompanyV126 = inheritCompanyV126;
let state={projects:[],suppliers:[],recipients:[],vehicles:[],orders:[],backlog:[],settings:{baseAddress:'2310 Szigetszentmiklós, Kereskedő utca 2.'},aliases:{projects:{},suppliers:{}},geo:{}};
Object.defineProperty(window,'state',{configurable:true,get:()=>state,set:value=>{state=value}});
let maps={},masterType='projects',currentItemsOrderId='',mediaRecorder=null,audioChunks=[],audioBlob=null,importOrders=[],reviewQueue=[],reviewIndex=0,deferredPrompt=null;
const localISO=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function shiftWorkday(value,direction=1){
  const base=value instanceof Date?new Date(value):new Date(String(value)+'T12:00:00');
  if(isNaN(base))return'';
  const step=direction<0?-1:1;
  do{base.setDate(base.getDate()+step)}while(base.getDay()===0||base.getDay()===6);
  return localISO(base)
}
function normalizeWorkday(value){
  const d=value instanceof Date?new Date(value):new Date(String(value)+'T12:00:00');
  if(isNaN(d))return'';
  while(d.getDay()===0||d.getDay()===6)d.setDate(d.getDate()+1);
  return localISO(d)
}
const today=()=>localISO(new Date()),tomorrow=()=>shiftWorkday(today(),1),uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random();
function esc(v=''){return String(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
/* V70: a házszámot a keresés és a térkép szempontjából EGYBE olvassuk.
   A "14/B", a "14 B" és a "14B" ugyanaz a cím – enélkül a per-jeles alak
   nem talált a törzsadatra, és a térképen sem jelent meg a pont. */
function joinHouseNumber(value){
  return String(value||'').replace(/(\d+)\s*[\/\-]?\s*([a-zA-Z])(?![a-zA-Z0-9])/g,'$1$2');
}
function norm(s=''){return joinHouseNumber(String(s)).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[_.,;:()[\]{}\/\\-]+/g,' ').replace(/\s+/g,' ').trim()}
function last5(v=''){const d=String(v).replace(/\D/g,'');return d.slice(-5).padStart(5,'0')}
function dateVal(v){if(v===null||v===undefined||v==='')return'';if(v instanceof Date&&!isNaN(v))return localISO(v);if(typeof v==='number'){const d=XLSX.SSF.parse_date_code(v);return d?`${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`:''}const t=String(v).trim();let m=t.match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})(?:\D|$)/);if(m)return`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;m=t.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})(?:\D|$)/);if(m)return`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return''}
function setDateParts(prefix,value=''){const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);$('#'+prefix+'Year').value=m?.[1]||'';$('#'+prefix+'Month').value=m?.[2]||'';$('#'+prefix+'Day').value=m?.[3]||'';const hidden=$('#'+(prefix==='schedule'?'scheduleDate':'deadline'));if(hidden)hidden.value=m?value:''}
function syncDateParts(prefix,required=false){const y=$('#'+prefix+'Year').value.replace(/\D/g,'').slice(0,4),m=$('#'+prefix+'Month').value.replace(/\D/g,'').slice(0,2),d=$('#'+prefix+'Day').value.replace(/\D/g,'').slice(0,2);$('#'+prefix+'Year').value=y;$('#'+prefix+'Month').value=m;$('#'+prefix+'Day').value=d;const hidden=$('#'+(prefix==='schedule'?'scheduleDate':'deadline'));if(!y&&!m&&!d){if(hidden)hidden.value='';return !required}if(y.length!==4||!m||!d)return false;const value=`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`,dt=new Date(value+'T12:00:00');if(isNaN(dt)||localISO(dt)!==value)return false;if(hidden)hidden.value=value;return true}
function setScheduleParts(value=''){setDateParts('schedule',value)}
function syncScheduleDate(){
  if(!syncDateParts('schedule',true))return false;
  const normalized=normalizeWorkday($('#scheduleDate').value);
  if(normalized&&normalized!==$('#scheduleDate').value)setScheduleParts(normalized);
  return true
}
function bindDateParts(prefix){const y=$('#'+prefix+'Year'),m=$('#'+prefix+'Month'),d=$('#'+prefix+'Day');[[y,4,m],[m,2,d],[d,2,null]].forEach(([el,max,next])=>{if(!el)return;el.addEventListener('input',()=>{el.value=el.value.replace(/\D/g,'').slice(0,max);if(el.value.length===max&&next){next.focus();next.select()}});el.addEventListener('keydown',e=>{if(e.key==='Backspace'&&!el.value){const prev=el===d?m:el===m?y:null;if(prev){e.preventDefault();prev.focus();prev.setSelectionRange(prev.value.length,prev.value.length)}}})})}
function defaultVehicles(){return[{id:'v-mario',driverName:'Márió',name:'Dobozos 1',type:'3.5 T dobozos autó',homeCity:'Vác',active:true},{id:'v-patrik',driverName:'Patrik',name:'Dobozos 2',type:'3.5 T dobozos autó',homeCity:'Kispest',active:true},{id:'v-martin',driverName:'Martin',name:'Ponyvás',type:'3.5 T plató autó',homeCity:'Felcsút',active:true}]}
function refreshMasterData(){if(state.masterDataVersion)return;state.recipients=(state.recipients?.length?state.recipients:(SEED_DATA.recipients||[]).map((x,i)=>({...x,id:'r'+i})));state.projects=(SEED_DATA.projects||[]).map((x,i)=>({...x,id:'p'+i,defaultRecipientId:''}));state.suppliers=(SEED_DATA.suppliers||[]).map((x,i)=>({...x,id:'s'+i,isCentral:x.isCentral===true||(!!x.site&&norm(x.site)==='kozpont'),pickupNote:x.pickupNote||x.note||''}));state.projects.forEach(p=>{/* V145: a megjelölt átvevő az első */const r=(p.receiver&&(state.recipients.find(x=>norm(x.name)===norm(p.receiver)&&norm(x.project)===norm(p.name))||state.recipients.find(x=>norm(x.name)===norm(p.receiver))))||state.recipients.find(x=>norm(x.project)===norm(p.name));p.defaultRecipientId=r?.id||''});state.masterDataSeedV145=SEED_DATA.masterDataVersion||'';(state.orders||[]).forEach(o=>{const p=state.projects.find(x=>norm(x.name)===norm(o.projectName));if(p)o.projectId=p.id;const matches=state.suppliers.filter(x=>norm(x.name)===norm(o.pickupName));if(matches.length===1)o.supplierId=matches[0].id});state.aliases={projects:{},suppliers:{}};state.masterDataVersion='v14-20260717'}function load(){const raw=localStorage.getItem(KEY);if(raw){state=JSON.parse(raw);state.aliases=state.aliases||{projects:{},suppliers:{}};state.vehicles=state.vehicles||defaultVehicles();state.orders=state.orders||[];state.backlog=state.backlog||[];refreshMasterData();save(false);return}state.recipients=(SEED_DATA.recipients||[]).map((x,i)=>({...x,id:'r'+i}));state.vehicles=defaultVehicles();state.orders=[];refreshMasterData();save(false)}
/* V57 – KÖZPONTI INTEGRITÁSI RÉTEG

   A fuvarokra több gyűjtemény is hivatkozik: a hátralék (forrás- és
   célfuvar, tétel), az elintézett hátralék, az útvonalterv és a
   movedFromOrderId lánc. Korábban minden törlési út csak a saját listáját
   takarította, ezért árva hivatkozások maradtak – például egy törölt fuvar
   hátraléka bent maradt a Hátralék fülön.

   Ez a réteg minden mentés előtt egyszer lefut, és egy helyen tartja rendben
   az összefüggéseket. Ha új kapcsolat kerül a modellbe, ide kell felvenni.

   Kétféle takarítás:
   - a származtatott hivatkozás (útvonalterv, movedFromOrderId) némán javul
   - a hátralék NEM tűnik el csendben: ha a fuvara megszűnt, "árva" jelölést
     kap, és a Hátralék fülön külön látszik, mert ott adat veszne el
*/
/* V146: sofőri eszközön a telefon csak a SAJÁT fuvarjait látja. A
   „forrás nélküli” takarítás ott tévesen törölné azt a fuvart, amelynek a
   forrása másik sofőré, és a hátralékot is – ezért sofőri eszközön az
   állapot-rendező semmit nem töröl és nem ír át. Ezt csak az admin gépe
   végezheti, ahol minden fuvar látszik. */
function isDriverDeviceV146(){
  try{
    const role=(typeof window!=='undefined'&&window.V44Online?.getProfile?.()?.role)||(typeof localStorage!=='undefined'&&localStorage.getItem('fuvarszervezo_last_role_v146'))||'';
    return !!role&&role!=='admin';
  }catch(_){return false}
}
function reconcileState(reason = '') {
  const st = state || {};
  let driverDeviceV146 = false;
  try {
    const role = (typeof window !== 'undefined' && window.V44Online?.getProfile?.()?.role)
      || (typeof localStorage !== 'undefined' && localStorage.getItem('fuvarszervezo_last_role_v146')) || '';
    driverDeviceV146 = !!role && role !== 'admin';
  } catch (_) {}
  if (driverDeviceV146) {
    st.orders = st.orders || []; st.backlog = st.backlog || [];
    st.resolvedBacklog = st.resolvedBacklog || []; st.routePlans = st.routePlans || {};
    return { orphanBacklog: 0, clearedBacklog: 0, routeRefs: 0, movedFrom: 0, resolved: 0, derivedOrders: 0, emptyDerived: 0, skippedDriverDeviceV146: true };
  }
  st.orders = st.orders || []; st.backlog = st.backlog || [];
  st.resolvedBacklog = st.resolvedBacklog || []; st.routePlans = st.routePlans || {};
  const orderIds = new Set(st.orders.map(o => o.id));
  const itemIds = new Set();
  for (const o of st.orders) for (const it of o.items || []) if (it._id) itemIds.add(String(it._id));
  const report = { orphanBacklog: 0, clearedBacklog: 0, routeRefs: 0, movedFrom: 0, resolved: 0, derivedOrders: 0, emptyDerived: 0 };

  // 0. ha a FORRÁS fuvart törlik, az abból származtatott jövőbeli fuvar is
  //    tárgytalan – feltéve, hogy még érintetlen. Ha a sofőr már dolgozott
  //    rajta (átvett tétel vagy lezárt fuvar), NEM töröljük: megmarad, és a
  //    hátralék "árva" jelölést kap, hogy te dönthess róla.
  const derivedRemoved = new Set();
  for (const o of st.orders.slice()) {
    if (!o.movedFromOrderId || orderIds.has(o.movedFromOrderId)) continue;
    const untouched = !o.completed && (o.items || []).every(it => !it.received);
    if (!untouched) continue;
    derivedRemoved.add(o.id);
    st.orders = st.orders.filter(x => x.id !== o.id);
    orderIds.delete(o.id);
    for (const it of o.items || []) itemIds.delete(String(it._id));
    report.derivedOrders = (report.derivedOrders || 0) + 1;
  }

  // 0/b. az áthelyezésből született fuvar, ha kiürült (átütemezték vagy
  //      visszavonták a tételeit), feleslegessé válik
  for (const o of st.orders.slice()) {
    if (!o.movedFromOrderId || (o.items || []).length || o.completed) continue;
    st.orders = st.orders.filter(x => x.id !== o.id);
    orderIds.delete(o.id);
    report.emptyDerived = (report.emptyDerived || 0) + 1;
  }

  // 1. hátralék: ha a CÉL fuvar megszűnt, a hátralék tárgytalan -> törlés.
  //    ha csak a FORRÁS szűnt meg, a tétel még jön: megtartjuk, jelöljük.
  const keptBacklog = [];
  for (const b of st.backlog) {
    /* V139: a dátum nélküli hátraléknak még nincs célfuvarja – ez nem hiba,
       ütemezésre vár. Csak azt jelöljük, ha közben a forrásfuvart törölték. */
    if (b.undatedV139) {
      if (!orderIds.has(b.sourceOrderId)) { if (!b.orphanSource) { b.orphanSource = true; b.orphanAt = new Date().toISOString(); } }
      else if (b.orphanSource) { delete b.orphanSource; delete b.orphanAt; }
      keptBacklog.push(b);
      continue;
    }
    const targetAlive = orderIds.has(b.targetOrderId);
    const itemAlive = !b.itemId || itemIds.has(String(b.itemId));
    if (!targetAlive || !itemAlive) { report.clearedBacklog++; continue; }
    if (!orderIds.has(b.sourceOrderId)) {
      if (!b.orphanSource) { b.orphanSource = true; b.orphanAt = new Date().toISOString(); }
      report.orphanBacklog++;
    } else if (b.orphanSource) { delete b.orphanSource; delete b.orphanAt; }
    keptBacklog.push(b);
  }
  st.backlog = keptBacklog;

  // 2. elintézett hátralék: a megszűnt fuvarhoz tartozó bejegyzés törlődik
  const keptResolved = st.resolvedBacklog.filter(r => orderIds.has(r.targetOrderId));
  report.resolved = st.resolvedBacklog.length - keptResolved.length;
  st.resolvedBacklog = keptResolved;

  // 3. útvonalterv: a megszűnt fuvarra mutató hivatkozás kikerül,
  //    az üresen maradt megálló is
  for (const [date, plans] of Object.entries(st.routePlans)) {
    if (!plans || typeof plans !== 'object') continue;
    for (const [vehicleId, events] of Object.entries(plans)) {
      if (!Array.isArray(events)) continue;
      const cleaned = [];
      for (const ev of events) {
        const before = (ev.orders || []).length;
        ev.orders = (ev.orders || []).filter(id => orderIds.has(id));
        report.routeRefs += before - ev.orders.length;
        if (ev.orders.length || !before) cleaned.push(ev);
      }
      plans[vehicleId] = cleaned;
    }
  }

  // 4. movedFromOrderId lánc
  for (const o of st.orders) {
    if (o.movedFromOrderId && !orderIds.has(o.movedFromOrderId)) {
      o.movedFromOrderIdLost = o.movedFromOrderId;
      o.movedFromOrderId = '';
      report.movedFrom++;
    }
  }

  const touched = report.orphanBacklog + report.clearedBacklog + report.routeRefs + report.movedFrom + report.resolved + report.derivedOrders + report.emptyDerived;
  if (touched) console.info('[V57 integritás]', reason || 'mentés', report);
  return report;
}
window.reconcileState = reconcileState;

/* V132 – A SZÁLLÍTÓLEVÉL-SZÁM KÉT FORRÁSBÓL

   A fuvar saját jelölése (deliveryReports) mellett a feltöltött fájlok
   táblájából számolt értéket is figyeljük. A kettő közül a nagyobb
   számít, így a gomb akkor is bezöldül, ha a jelölés valahol elveszett,
   de a fájl megvan – és akkor is zöld marad, ha a fájlt archiválás után
   törölték, de a jelölés megvan. */
/* V133: a törölt szállítólevél-bejegyzés (deliveryReportsDeletedV133) nem
   számít, akkor sem, ha egy régi példány még tartalmazza. */
function liveDeliveryReportsV133(order){
  const torolt=new Set((order?.deliveryReportsDeletedV133||[]).map(String));
  return (order?.deliveryReports||[]).filter(r=>r&&!torolt.has(String(r.id||r.at||'')));
}
window.liveDeliveryReportsV133=liveDeliveryReportsV133;
/* V134 – A SZÁM CSAK A TÉNYLEGESEN MEGLÉVŐ FÁJLOKBÓL JÖN

   A gomb zöldje és a zárójeles szám a feltöltött fájlok táblájából
   (delivery_report_files) jön. Ha nincs fájl, a gomb alapállapotban van:
   szürke, szám nélkül – akkor is, ha a fuvaron egy régi jelölés maradt.
   Amíg a fájlszámok még nem töltődtek be, a fuvar saját (nem archivált)
   jelölése szolgál átmeneti becslésként. */
function deliveryPhotoCountV132(order){
  if(!order)return 0;
  const map=window.deliveryFileCountsV132;
  if(window.deliveryFileCountsLoadedV134&&map&&typeof map.get==='function')return +(map.get(String(order.id))||0);
  return liveDeliveryReportsV133(order).filter(r=>!r.archivedAtV133).reduce((n,r)=>n+(+r.photoCount||+r.fileCount||1),0);
}
window.deliveryPhotoCountV132=deliveryPhotoCountV132;
/* Archivált (a tárhelyről már törölt) szállítólevelek száma a jelölésből. */
function deliveryArchivedCountV134(order){
  return liveDeliveryReportsV133(order).filter(r=>r.archivedAtV133).reduce((n,r)=>n+(+r.photoCount||+r.fileCount||1),0);
}
window.deliveryArchivedCountV134=deliveryArchivedCountV134;
/* A Mentett fotók gomb állapota egy vagy több fuvarra:
     files     meglévő fájlok száma (ez kerül zárójelbe)
     archived  archivált szállítólevelek száma
     marked    zöld-e a gomb (van fájl, vagy archiválva volt)
     label     „Mentett fotók (2) · 3 archiválva” / „Mentett fotók · archiválva” */
function deliveryStateV134(orders){
  const lista=(Array.isArray(orders)?orders:[orders]).filter(Boolean);
  const files=lista.reduce((n,o)=>n+deliveryPhotoCountV132(o),0);
  const archived=lista.reduce((n,o)=>n+deliveryArchivedCountV134(o),0);
  const suffix=archived?(files?` · ${archived} archiválva`:' · archiválva'):'';
  return {files,archived,marked:files>0||archived>0,suffix,label:`Mentett fotók${files?` (${files})`:''}${suffix}`};
}
window.deliveryStateV134=deliveryStateV134;
function deliveryArchiveSuffixV133(orders){return deliveryStateV134(orders).suffix}
window.deliveryArchiveSuffixV133=deliveryArchiveSuffixV133;

/* V132: az Outlook-újraimport új azonosítóval hozza létre a fuvart. A
   fájlok átkötése mellett a sofőr szállítólevél-jelölése is átkerül a
   lecserélt fuvarról az újra (rendelésszám + felrakó egyezése alapján). */
function carryDeliveryMarksV132(oldOrders,newOrders){
  const key=o=>`${String(o?.orderNo||'').trim()}|${norm(o?.pickupName||'')}`;
  const marks=new Map();
  for(const o of oldOrders||[]){if(!(o.deliveryReports||[]).length)continue;marks.set(key(o),[...(marks.get(key(o))||[]),...o.deliveryReports])}
  let carried=0;
  for(const o of newOrders||[]){const m=marks.get(key(o));if(m?.length){o.deliveryReports=[...(o.deliveryReports||[]),...m];carried++}}
  return carried;
}
window.carryDeliveryMarksV132=carryDeliveryMarksV132;

/* V70: minden mentés bélyeget tesz a fuvarokra. Ebből derül ki betöltéskor,
   hogy a helyi vagy a szerveroldali változat frissebb. */
function stampLocalChanges(){
  const now=new Date().toISOString();
  const prev=window.__lastSavedSnapshotV70||{};
  const next={};
  for(const o of state.orders||[]){
    /* V114: a sofőri megjegyzés és az átvett tételek is számítanak. Enélkül
       a megjegyzés beírása nem frissítette az időbélyeget, ezért az
       összefésülésnél elveszhetett. */
    const atvett=(o.items||[]).filter(it=>it.received).length;
    const key=`${o.scheduleDate}|${o.vehicleId}|${o.sequence}|${o.completed?1:0}|${(o.items||[]).length}|${atvett}|${String(o.driverNoteV111||'').length}|${o.driverNoteAtV111||''}|${(o.threadV115||[]).length}|${(o.threadV115||[]).map(m=>m.id).join(',')}|${JSON.stringify(o.deliveryReports||[])}`;
    next[o.id]=key;
    if(prev[o.id]!==key)o.localUpdatedAt=now;
  }
  window.__lastSavedSnapshotV70=next;
}
/* V76 – A MENTÉS SOHA NEM AKADHAT EL A MELLÉKLETEK MIATT

   A V74-ben bevezetett helyi melléklet-tároló megtöltötte a böngésző
   tárhelyét, ezért a program SAJÁT adata már nem fért el:
   "Failed to execute 'setItem': ... exceeded the quota" – és a belépés
   elszállt.

   A fuvarok adata mindennél fontosabb. Ezért ha megtelt a tárhely, előbb
   ELDOBJUK a mellékleteket (azok kényelmi másolatok, a szerveren megvannak),
   és újrapróbáljuk. Csak ha úgy sem fér el, akkor szólunk. */
/* ===== V154 – A HELYI TÁRHELY NEM TELHET MEG ==========================

   A telefon böngészője (főleg iPhone-on a Safari) alkalmazásonként kb. 5 MB
   helyi tárhelyet ad. A program eddig a TELJES állapotot ide mentette – a
   sofőr/felhasználó telefonján ez az összes korábbi saját fuvarját jelenti
   (a szerver minden régi fuvart visszaad, hogy visszanézhesse), levéllel,
   tételekkel, üzenetszállal. Hónapok alatt ez kinőtte az 5 MB-ot: jött a
   „Megtelt a böngésző tárhelye” üzenet, és – ami rosszabb – a
   bejelentkezés megújított kulcsa sem fért el (ld. online-v44-2.js), ezért
   a csevegő és a frissítés kérései időnként elbuktak.

   Most:
     - a helyi mentés csak GYORSÍTÓTÁR: a sofőri/felhasználói telefonon csak
       az elmúlt 14 nap és a jövő fuvarjai kerülnek bele (a régebbieket a
       program minden betöltéskor a szerverről hozza, a visszanézés marad);
     - az admin gép a teljes állapotot menti; ha az nem fér el, 60, majd 14
       napra szűkít;
     - a még fel nem töltött (helyben frissebb vagy szerveren még nem lévő)
       fuvar MINDIG bekerül, bármilyen régi;
     - csak akkor szólunk, ha a szűkített mentés sem fér el. */
function saveStateToStorageV76(){
  /* ismeretlen szerepkörnél (pl. belépés előtt) a teljes mentéssel kezdünk */
  const role=storageRoleV154();
  const attempts=(role&&role!=='admin')?[14]:[null,60,14];
  let lastError=null,dropped=false;
  for(let i=0;i<attempts.length;i++){
    const days=attempts[i];
    try{writeStateV154(trimmedStateV154(days));window.__storageTrimmedV154=days;return true}
    catch(error){
      lastError=error;
      /* a mellékletek kényelmi másolatok (a szerveren megvannak): az első
         hibánál eldobjuk őket, és ugyanazzal a szinttel még egyszer próbálunk */
      if(!dropped){dropped=true;let n=0;try{n=dropAllOrderAttachmentsV76()}catch(_){}
        if(n){i--;continue}}
    }
  }
  console.error('[V154] a fuvarok helyi mentése nem sikerült',lastError,storageReportV154());
  /* a régi, elavult gyorsítótár ne maradjon ott – betöltéskor a szerver úgyis
     a friss adatot adja, és így a bejelentkezésnek is marad hely */
  try{localStorage.removeItem(KEY)}catch(_){}
  if(typeof alert==='function'&&!window.__storageWarnedV76){
    window.__storageWarnedV76=true;
    alert('A böngésző helyi tárhelye megtelt, ezért a fuvarok gyorsítótára ezen az eszközön nem mentődött el.\n'
      +'Az adat a szerveren megvan, a program működik tovább. Ha gyakran látod ezt, töröld a böngészőben ennek az oldalnak a tárolt adatait.');
  }
  return false;
}
function storageRoleV154(){
  try{const p=window.V44Online?.getProfile?.();if(p?.role)return p.role}catch(_){}
  try{return localStorage.getItem('fuvarszervezo_last_role_v146')||''}catch(_){return''}
}
function trimmedStateV154(days){
  /* V155: a „fel nem töltött” fuvart a szinkronizálás nyilvántartása adja
     (orderUnsyncedV155). A V154 időbélyeg-alapú vizsgálata nem működött: a
     betöltés utáni első mentés minden fuvart frissnek jelölt, így semmi nem
     maradt ki. A már feltöltött fuvarból a levél SZÖVEGE sem kerül a helyi
     mentésbe (a szerveren megvan, betöltéskor visszajön) – ez a fuvaradat
     fele volt. */
  const unsynced=typeof window.orderUnsyncedV155==='function'
    ?o=>window.orderUnsyncedV155(o)
    :o=>!o.onlineUpdatedAt||(o.localUpdatedAt&&Date.parse(o.localUpdatedAt)>Date.parse(o.onlineUpdatedAt))||!!o.placementV148?.pending;
  let limit='';
  if(days!=null){const d=new Date(Date.now()-days*86400000);limit=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
  const orders=[];
  for(const o of state.orders||[]){
    const dirty=unsynced(o);
    if(limit&&String(o.scheduleDate||'')<limit&&!dirty)continue;
    if(!dirty&&o.sourceMail&&o.sourceMail.body)orders.push({...o,sourceMail:{...o.sourceMail,body:''},sourceMailStrippedV155:true});
    else orders.push(o);
  }
  if(!limit)return {...state,orders};
  const ids=new Set(orders.map(o=>String(o.id)));
  const byDate=obj=>{if(!obj||typeof obj!=='object')return obj;const out={};for(const [k,v] of Object.entries(obj))if(!/^\d{4}-\d{2}-\d{2}$/.test(k)||k>=limit)out[k]=v;return out};
  return {...state,orders,
    backlog:(state.backlog||[]).filter(b=>b.undatedV139||ids.has(String(b.sourceOrderId))||ids.has(String(b.targetOrderId))||String(b.movedToDate||'')>=limit),
    resolvedBacklog:(state.resolvedBacklog||[]).filter(b=>String(b.movedToDate||b.resolvedAt||'').slice(0,10)>=limit),
    routePlans:byDate(state.routePlans),routeStats:byDate(state.routeStats),
    geo:days<=14?{}:state.geo};
}
/* V155: a régi verziók tárolt adatai (fuvarszervezo_v2, _v3 …) feleslegesek. */
function cleanupOldKeysV155(){
  try{
    const old=[];
    for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^fuvarszervezo_v\d+$/.test(k||'')&&k!==KEY)old.push(k)}
    old.forEach(k=>localStorage.removeItem(k));
    return old.length;
  }catch(_){return 0}
}
window.cleanupOldKeysV155=cleanupOldKeysV155;
cleanupOldKeysV155();
function writeStateV154(obj){localStorage.setItem(KEY,JSON.stringify(obj))}
/* Mekkora helyet foglalnak a kulcsok (karakter) – hibakereséshez. */
function storageReportV154(){
  const out=[];
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);out.push([k,(localStorage.getItem(k)||'').length])}}catch(_){}
  return out.sort((a,b)=>b[1]-a[1]).slice(0,12);
}
window.saveStateToStorageV76=saveStateToStorageV76;
window.storageReportV154=storageReportV154;
/* A bejelentkezés mentésének nincs hely? Előbb a gyorsítótárat engedjük el. */
window.freeStorageForSessionV154=function(){
  let freed=false;
  try{if(dropAllOrderAttachmentsV76())freed=true}catch(_){}
  try{writeStateV154(trimmedStateV154(7));freed=true}catch(_){try{localStorage.removeItem(KEY);freed=true}catch(__){}}
  return freed;
};
function dropAllOrderAttachmentsV76(){
  let removed=0;
  for(let i=localStorage.length-1;i>=0;i--){
    const key=localStorage.key(i);
    if(key&&key.startsWith(attachPrefixV73())){localStorage.removeItem(key);removed++}
  }
  return removed;
}
window.dropAllOrderAttachmentsV76=dropAllOrderAttachmentsV76;
function save(renderNow=true){stampLocalChanges();reconcileState('mentés');try{if(!window.__cleanedLearnedV77){window.__cleanedLearnedV77=true;cleanupLearnedSuppliersV77();mergeDuplicateSitesV79();syncSeedSitesV80();syncSeedProjectsV81();mergeDuplicateSitesV79()}}catch(error){console.warn('[V77] takarítás',error)}try{pruneOrderAttachmentsV73()}catch(error){console.warn('[V74] melléklet-takarítás',error)}saveStateToStorageV76();if(renderNow)render()}
/* V97 – NAPRA SZÓLÓ JÁRMŰ

   A három alapjármű ÁLLANDÓ: minden napon ott van. Egy alkalmi negyedik autó
   viszont csak arra az egy napra szúrható be, amelyikre felvetted – a
   következő napon már nem jelenik meg, és nem is zavar.

   A megkülönböztetés a dayOnly mezőn múlik: üres = állandó, dátum = csak
   azon a napon. */
function activeVehicles(date=null){
  const day=date||(typeof selectedDate==='function'?selectedDate():'');
  return state.vehicles.filter(v=>{
    if(!v.active)return false;
    /* V147: távollét (szabadság) idején a sofőr nem kap fuvart */
    if(day&&vehicleAbsenceV147(v,day))return false;
    const only=String(v.dayOnly||'').trim();
    return !only||!day||only===day;
  });
}
/* ===== V147 – SOFŐR TÁVOLLÉTE (SZABADSÁG) ===========================
   Járművenként több időszak: {id, from, to, note}. Azokon a napokon a
   sofőr nem jelenik meg a főoldalon és a Napi fuvarlistában, és az
   automatikus szétosztás sem oszt rá – KIVÉVE, ha mégis van fuvarja aznap:
   akkor az oszlopa látszik, figyelmeztetéssel, hogy semmi ne tűnjön el. */
function vehicleAbsenceV147(v,day){
  if(!v||!day)return null;
  return (v.absencesV147||[]).find(a=>a&&a.from&&day>=a.from&&day<=(a.to||a.from))||null;
}
window.vehicleAbsenceV147=vehicleAbsenceV147;
function visibleVehiclesV147(date=null){
  const day=date||(typeof selectedDate==='function'?selectedDate():'');
  const act=new Set(activeVehicles(day).map(v=>v.id));
  /* V148: ha egy autó aznap nem dolgozna (távollét VAGY „csak egy napra”
     beállítás), de mégis van fuvarja, az oszlopa figyelmeztetéssel látszik –
     láthatatlan fuvar nem maradhat. */
  const hasOrders=v=>state.orders.some(o=>o.vehicleId===v.id&&o.scheduleDate===day);
  const dayOnlyOther=v=>{const only=String(v.dayOnly||'').trim();return !!only&&!!day&&only!==day};
  return state.vehicles.filter(v=>act.has(v.id)||(v.active&&(vehicleAbsenceV147(v,day)||dayOnlyOther(v))&&hasOrders(v)));
}
window.visibleVehiclesV147=visibleVehiclesV147;
function absenceLabelV147(a){if(!a)return'';const f=d=>String(d||'').slice(5).replace('-','.')+'.';return `${f(a.from)}–${f(a.to||a.from)}${a.note?` · ${a.note}`:''}`}
window.absenceLabelV147=absenceLabelV147;
function toastV147(message,ms=4200){
  let box=document.getElementById('v147Toast');
  if(!box){box=document.createElement('div');box.id='v147Toast';box.className='v147-toast';box.setAttribute('role','status');document.body.appendChild(box)}
  box.textContent=message;box.classList.add('show');
  clearTimeout(box._t);box._t=setTimeout(()=>box.classList.remove('show'),ms);
}
window.toastV147=toastV147;
function absenceDialogV147(){
  let d=document.getElementById('v147AbsenceDialog');
  if(d)return d;
  d=document.createElement('dialog');d.id='v147AbsenceDialog';d.className='v147-dialog';
  document.body.appendChild(d);
  return d;
}
function openAbsenceDialogV147(vehicleId){
  const v=state.vehicles.find(x=>x.id===vehicleId);if(!v)return;
  const d=absenceDialogV147();
  const list=(v.absencesV147||[]).slice().sort((a,b)=>String(a.from).localeCompare(String(b.from)));
  const others=state.vehicles.filter(x=>x.active&&x.id!==v.id);
  /* V148: a célsofőr csak olyan lehet, aki az időszak minden napján dolgozik */
  const busyV148=(x,from,to)=>{if(!from)return '';for(let d=new Date(from+'T12:00:00');localISO(d)<=(to||from);d.setDate(d.getDate()+1)){const day=localISO(d);const a=vehicleAbsenceV147(x,day);if(a)return `távol ${absenceLabelV147(a)}`;const only=String(x.dayOnly||'').trim();if(only&&only!==day)return `csak ${only} napon`}return ''};
  d.innerHTML=`<form method="dialog" class="v147-abs">
    <h3>Távollét – ${esc(v.driverName||v.name)}</h3>
    <p class="v147-hint">Azokon a napokon a sofőr nem kap fuvart, és nem jelenik meg a főoldalon. Az időszak után magától visszakerül.</p>
    <div class="v147-abs-list">${list.length?list.map(a=>`<div class="v147-abs-row"><span>🏖 ${esc(absenceLabelV147(a))}</span><button type="button" data-del="${esc(a.id)}">Törlés</button></div>`).join(''):'<div class="v147-empty">Nincs rögzített távollét.</div>'}</div>
    <fieldset><legend>Új időszak</legend>
      <label>Mettől<input type="date" name="from" required></label>
      <label>Meddig<input type="date" name="to" required></label>
      <label class="wide">Megjegyzés<input name="note" placeholder="pl. szabadság"></label>
      <label class="wide">Ha ezekre a napokra már van fuvarja<select name="move"><option value="">Maradjanak nála (figyelmeztetéssel)</option>${others.map(x=>`<option value="${esc(x.id)}" data-v148-target="${esc(x.id)}">Áthelyezés: ${esc(x.driverName||x.name)}</option>`).join('')}</select></label>
    </fieldset>
    <div class="v147-actions"><button type="button" data-close>Bezárás</button><button type="button" data-save class="primary">Rögzítés</button></div>
  </form>`;
  d.querySelector('[data-close]').onclick=()=>d.close();
  const refreshTargets=()=>{const from=(d.querySelector('[name="from"]')||{}).value,to=(d.querySelector('[name="to"]')||{}).value||from;
    d.querySelectorAll('[data-v148-target]').forEach(opt=>{const x=state.vehicles.find(y=>y.id===opt.dataset.v148Target);const busy=busyV148(x,from,to);opt.disabled=!!busy;opt.textContent=`Áthelyezés: ${x.driverName||x.name}${busy?` (${busy})`:''}`;if(busy&&opt.selected)d.querySelector('[name="move"]').value=''})};
  d.querySelectorAll('[name="from"],[name="to"]').forEach(el=>el.addEventListener('change',refreshTargets));
  d.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{v.absencesV147=(v.absencesV147||[]).filter(a=>a.id!==b.dataset.del);save();render();openAbsenceDialogV147(vehicleId)});
  d.querySelector('[data-save]').onclick=()=>{
    const val=name=>(d.querySelector(`[name="${name}"]`)||{}).value||'';
    const from=val('from'),to=val('to')||from,note=val('note').trim(),move=val('move');
    if(!from||!to)return alert('Add meg a kezdő és a záró napot.');
    if(to<from)return alert('A záró nap nem lehet a kezdő nap előtt.');
    if(move){const x=state.vehicles.find(y=>y.id===move);const busy=busyV148(x,from,to);if(busy)return alert(`${x.driverName||x.name} ebben az időszakban nem dolgozik (${busy}) – válassz másik sofőrt.`)}
    const affected=state.orders.filter(o=>o.vehicleId===v.id&&o.scheduleDate>=from&&o.scheduleDate<=to);
    if(affected.length&&!move&&!confirm(`${affected.length} rendelése van erre az időszakra. Nála maradjanak? (Az oszlopa azokon a napokon figyelmeztetéssel látszik.)`))return;
    v.absencesV147=[...(v.absencesV147||[]),{id:uid(),from,to,note}];
    if(affected.length&&move){
      const days=[...new Set(affected.map(o=>o.scheduleDate))];
      for(const day of days){
        const base=state.orders.filter(o=>o.vehicleId===move&&o.scheduleDate===day).reduce((m,o)=>Math.max(m,+o.sequence||0),0);
        affected.filter(o=>o.scheduleDate===day).sort((a,b)=>(+a.sequence||999)-(+b.sequence||999)).forEach((o,i)=>{o.vehicleId=move;o.sequence=base+i+1;if(o.routePinned)o.pinnedVehicleId=move});
      }
      state.routePlans=state.routePlans||{};days.forEach(day=>{state.routePlans[day]={}});
    }
    save();render();d.close();
    toastV147(affected.length&&move?`Távollét rögzítve. ${affected.length} rendelés áthelyezve.`:'Távollét rögzítve.');
  };
  if(!d.open)d.showModal();
}
window.openAbsenceDialogV147=openAbsenceDialogV147;

/* ===== V147 – A GÖRGETÉS A HELYÉN MARAD ==============================
   Minden újrarajzolás (pipálás, szerkesztés, áthelyezés, háttérfrissítés)
   előtt megjegyezzük az oldal és a görgethető listák helyzetét, utána
   visszaállítjuk – és az éppen használt buborékhoz igazítunk, hogy akkor
   se csússzon el, ha a magassága megváltozott. */
function scrollTargetsV147(){
  const sel='.route-list[id],#v37FocusRoute,.driver-focus-content,.v93-list[id],#v93Board,#driverPortalContent,.driver-portal,.page.active,main,nav';
  return [...document.querySelectorAll(sel)];
}
function scrollKeyV147(el,i){return el.id?'#'+el.id:`${el.tagName}.${[...el.classList].join('.')}#${i}`}
function lastTouchV147(){return window.__lastTouchV147&&Date.now()-window.__lastTouchV147.at<15000?window.__lastTouchV147:null}
function captureScrollV147(){
  const se=document.scrollingElement||document.documentElement;
  const snap={top:se?se.scrollTop:0,left:se?se.scrollLeft:0,els:[],anchor:null};
  scrollTargetsV147().forEach((el,i)=>{if(el.scrollTop||el.scrollLeft)snap.els.push([scrollKeyV147(el,i),el.scrollTop,el.scrollLeft])});
  const t=lastTouchV147();
  if(t&&t.key){const el=document.querySelector(t.key);if(el)snap.anchor={key:t.key,top:el.getBoundingClientRect().top}}
  return snap;
}
function restoreScrollV147(snap){
  if(!snap)return;
  const apply=()=>{
    const se=document.scrollingElement||document.documentElement;
    if(se){se.scrollTop=snap.top;se.scrollLeft=snap.left}
    const els=scrollTargetsV147();
    for(const [key,top,left] of snap.els){const el=els.find((x,i)=>scrollKeyV147(x,i)===key);if(el){el.scrollTop=top;el.scrollLeft=left}}
    if(snap.anchor){
      const el=document.querySelector(snap.anchor.key);
      if(el){
        const diff=el.getBoundingClientRect().top-snap.anchor.top;
        if(Math.abs(diff)>1){
          let box=el.parentElement;
          while(box&&box!==document.body&&!(box.scrollHeight>box.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(box).overflowY)))box=box.parentElement;
          if(box&&box!==document.body)box.scrollTop+=diff;else if(se)se.scrollTop+=diff;
        }
      }
    }
  };
  apply();
  if(window.requestAnimationFrame)requestAnimationFrame(apply);
  setTimeout(apply,120);
}
window.captureScrollV147=captureScrollV147;window.restoreScrollV147=restoreScrollV147;
function keepScrollV147(fn){
  return function(...args){
    if(window.__keepScrollDepthV147)return fn.apply(this,args);
    window.__keepScrollDepthV147=true;
    const snap=captureScrollV147();
    try{
      const result=fn.apply(this,args);
      if(result&&typeof result.then==='function')return result.finally(()=>{window.__keepScrollDepthV147=false;restoreScrollV147(snap)});
      window.__keepScrollDepthV147=false;restoreScrollV147(snap);return result;
    }catch(error){window.__keepScrollDepthV147=false;throw error}
  };
}
window.keepScrollV147=keepScrollV147;
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('pointerdown',e=>{
    const el=e.target&&e.target.closest&&e.target.closest('[data-order-ids],[data-ids],[data-order-id]');
    if(!el)return;
    const attr=el.hasAttribute('data-order-ids')?'data-order-ids':el.hasAttribute('data-ids')?'data-ids':'data-order-id';
    const val=el.getAttribute(attr);
    window.__lastTouchV147={key:`[${attr}="${String(val).replace(/"/g,'\\"')}"]`,at:Date.now()};
  },{capture:true,passive:true});
  const install=()=>{
    if(typeof window.render==='function'&&!window.render.__v147){const w=keepScrollV147(window.render);w.__v147=true;window.render=w}
    if(typeof window.renderDailyListV93==='function'&&!window.renderDailyListV93.__v147){const w=keepScrollV147(window.renderDailyListV93);w.__v147=true;window.renderDailyListV93=w}
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(install,0),{once:true});else setTimeout(install,0);
}
function marioVehicle(){return activeVehicles().find(v=>norm(v.driverName).includes('mario'))||state.vehicles.find(v=>norm(v.driverName).includes('mario'))||null}
function selectedDate(){return $('#workDate').value||today()}
function dayOrders(vehicleId=null,date=selectedDate()){return state.orders.filter(o=>o.scheduleDate===date&&(!vehicleId||o.vehicleId===vehicleId))}
function option(v,t,sel=''){return`<option value="${esc(v)}" ${String(v)===String(sel)?'selected':''}>${esc(t)}</option>`}
function showPage(id){document.body.classList.toggle('calendar-active',id==='calendar');$$('.page').forEach(p=>p.classList.toggle('active',p.id===id));if(id==='calendar'&&typeof renderCalendarV121==='function'){bindCalendarV121();setTimeout(renderCalendarV121,10);}if(id==='transfers'&&typeof window.renderTransfersPageV121==='function')setTimeout(window.renderTransfersPageV121,10);if(id==='dailylist'&&typeof renderDailyListV93==='function'){const picker=$('#v94Picker');if(picker)picker.value=selectedDate();if(typeof bindDayControlsV94==='function')bindDayControlsV94();setTimeout(renderDailyListV93,10);}function restoreFile(file){const r=new FileReader();r.onload=()=>{try{const incoming=JSON.parse(r.result),mode=confirm('OK = összevonás, Mégse = teljes csere')?'merge':'replace';if(mode==='replace')state=incoming;else{state.orders=[...state.orders,...(incoming.orders||[]).filter(x=>!state.orders.some(y=>y.id===x.id))];state.projects=[...state.projects,...(incoming.projects||[]).filter(x=>!state.projects.some(y=>norm(y.name)===norm(x.name)))];state.suppliers=[...state.suppliers,...(incoming.suppliers||[]).filter(x=>!state.suppliers.some(y=>norm(y.name)===norm(x.name)&&norm(y.address)===norm(x.address)))];state.recipients=[...state.recipients,...(incoming.recipients||[]).filter(x=>!state.recipients.some(y=>norm(y.name)===norm(x.name)&&norm(y.project)===norm(x.project)))]}save();alert('Adatok betöltve.')}catch(e){alert('Hibás mentési fájl.')}};r.readAsText(file)}
$('#recordStart').onclick=async()=>{try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});audioChunks=[];mediaRecorder=new MediaRecorder(stream);mediaRecorder.ondataavailable=e=>e.data.size&&audioChunks.push(e.data);mediaRecorder.onstop=()=>{audioBlob=new Blob(audioChunks,{type:mediaRecorder.mimeType||'audio/webm'});$('#audioPreview').src=URL.createObjectURL(audioBlob);$('#audioPreview').classList.remove('hidden');$('#recordStatus').textContent='Felvétel elkészült.';stream.getTracks().forEach(t=>t.stop())};mediaRecorder.start();$('#recordStart').disabled=true;$('#recordStop').disabled=false;$('#recordStatus').textContent='Felvétel folyamatban…'}catch(e){alert(e.message)}};
$('#recordStop').onclick=()=>{if(mediaRecorder&&mediaRecorder.state!=='inactive')mediaRecorder.stop();$('#recordStart').disabled=false;$('#recordStop').disabled=true};
$$('.nav').forEach(n=>n.classList.toggle('active',n.dataset.page===id));scrollTo(0,0);render()}
function render(){applyAfterFourRule();renderRoutes();renderOrders();renderBacklog();renderMasters();renderVehicles();renderHomePointsV108();renderDriver();fillSelectors();$('#baseAddress').value=state.settings.baseAddress}
function longReason(name=''){const n=norm(name);let m=n.match(/(?:^|[^0-9])([456])\s*(?:m|meter)(?:es|eres)?\b/);if(m)return`${m[1]} méteres szálanyag`;m=n.match(/\b(4000|5000|6000)\s*mm\b/);if(m&&/(szal|cso|acel|rud|profil)/.test(n))return`${+m[1]/1000} méteres szálanyag`;return''}
function canCarryLong(v){return/(plato|kcr|kamion)/.test(norm(v.type))}
function centralSupplier(name){const group=state.suppliers.filter(s=>norm(s.name)===norm(name));return group.find(s=>s.isCentral)||group[0]||null}
function renderRoutes(){const vehicles=activeVehicles();/* V97: a rács a járművek számához igazodik – negyedik autónál nem alá
   törik, hanem mellé kerül, keskenyebb oszlopokban. */
$('#routes').style.setProperty('--route-cols',Math.max(1,vehicles.length));$('#routes').innerHTML=vehicles.map(v=>{const list=dayOrders(v.id).sort((a,b)=>(+a.sequence||999)-(+b.sequence||999));return`<section class="route"><header class="route-head"><h2><input value="${esc(v.driverName)}" onchange="renameDriver('${v.id}',this.value)"></h2><small>${esc(v.name)} · ${esc(v.type)} · ${list.length} fuvar</small><div class="route-summary" id="summary-${v.id}"></div></header><div id="map-${v.id}" class="map"></div><div id="route-${v.id}" class="route-list">${bubbles(list)}</div></section>`}).join('')||'<div class="notice">Nincs aktív jármű.</div>';setTimeout(initMaps,30);setTimeout(initSortables,40);setTimeout(updateSummaries,60)}
function itemNoteValue(it={}){return String(it.itemNote??it.itemRemark??it.tetelMegjegyzes??'')}
/* V145 – A RENDELÉSSZÁM ÚGY, AHOGY A BIZONYLATON ÁLL ("2026-PRI/000070").
   A fuvar a bizonylat teljes számát (fullOrderRefs) már eddig is tárolta,
   csak a számjegyeket mutattuk. Ha a számot később kézzel átírták, az
   átírt szám látszik. A belső egyeztetés továbbra is a számjegyekkel megy. */
function orderLabelV145(o){
  if(!o)return '';
  const refs=[...new Set((o.fullOrderRefs||[]).map(x=>String(x||'').trim()).filter(Boolean))];
  const byNo=new Map(refs.map(ref=>[String(ref).split('/').pop().replace(/\D/g,''),ref]));
  const parts=String(o.orderNo||'').split(/[,;]+/).map(x=>x.trim()).filter(Boolean);
  if(!parts.length)return refs.join(', ');
  return parts.map(part=>byNo.get(part.replace(/\D/g,''))||part).join(', ');
}
window.orderLabelV145=orderLabelV145;
/* A user által küldött tétel- és szállítólevél-megjegyzések külön jelölést
   kapnak. A megnyitás profilhelyi olvasottnak számít, ezért az admin és a
   sofőr saját nézetében egymástól függetlenül tűnik el a jelölés. */
function isUserCommentSession(){
  return !!((typeof document!=='undefined' && document.body?.classList.contains('mode-driver')) || (typeof window!=='undefined' && window.V44_2Auth?.isRestrictedUser?.()));
}
function userCommentViewerKey(){
  const auth=typeof window!=='undefined'?window.V44_2Auth:null;
  const mode=typeof document!=='undefined' && document.body?.classList.contains('mode-admin')?'admin':typeof document!=='undefined' && document.body?.classList.contains('mode-driver')?'driver':'local';
  const key=auth?.currentUserKey?.() || mode;
  return `fuvarszervezo_user_comment_seen_v1:${String(key||'local').toLowerCase()}`;
}
function readUserCommentSeen(){
  try{return JSON.parse(localStorage.getItem(userCommentViewerKey())||'{}')||{}}catch(_){return{}}
}
function writeUserCommentSeen(seen){try{localStorage.setItem(userCommentViewerKey(),JSON.stringify(seen||{}))}catch(_){} }
function userCommentStamp(order={}){
  const stamps=[];
  for(const item of order.items||[]){
    if(itemNoteValue(item).trim() && /^(driver|user|test)$/i.test(String(item.itemNoteAuthorRole||item.itemNoteUpdatedByRole||'')))
      stamps.push(item.itemNoteUpdatedAt||item.itemNoteCommentAt||'');
  }
  for(const report of order.deliveryReports||[]){
    const sender=String(report.createdBy||'').toLowerCase();
    const driverReport=report.userComment===true || /^(driver|user|test)$/i.test(String(report.createdRole||report.authorRole||'')) || /(?:schmidt\.martin|polgar\.patrik|berki\.mario)@/.test(sender);
    if(String(report.note||'').trim() && driverReport)
      stamps.push(report.commentAt||report.at||'');
  }
  return stamps.filter(Boolean).sort().pop()||'';
}
function userCommentIsUnread(order){
  const stamp=userCommentStamp(order); if(!stamp)return false;
  const seen=readUserCommentSeen(); return String(seen[String(order.id)]||'')<String(stamp);
}
function userCommentClass(order){return userCommentIsUnread(order)?' user-comment-unread':''}
function markUserCommentRead(orderId){
  const order=(state.orders||[]).find(item=>String(item.id)===String(orderId));
  const stamp=userCommentStamp(order||{}); if(!order||!stamp)return;
  const seen=readUserCommentSeen();
  if(String(seen[String(orderId)]||'')>=String(stamp))return;
  seen[String(orderId)]=stamp; writeUserCommentSeen(seen);
  if(typeof document!=='undefined') document.querySelectorAll('[data-id],[data-order-ids]').forEach(node=>{
    const ids=String(node.dataset.orderIds||'').split(',').map(value=>value.trim());
    if(String(node.dataset.id)===String(orderId) || ids.includes(String(orderId))) node.classList.remove('user-comment-unread');
  });
}
window.userCommentClass=userCommentClass;window.markUserCommentRead=markUserCommentRead;
function itemNoteSummary(o){return(o.items||[]).map((it,i)=>itemNoteValue(it)?`<p class="item-note-preview"><b>${i+1}. tétel megjegyzés:</b> ${esc(itemNoteValue(it))}</p>`:'').join('')}
function bubbles(list){if(!list.length)return'<div class="notice">Nincs fuvar.</div>';return list.map((o,i)=>`<article class="bubble ${o.completed?'done':''}${userCommentClass(o)}" data-id="${o.id}"><span class="drag">☷</span><h3>${i+1}. ${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))} · ${esc(o.projectName||'Egyedi úticél')}</h3><p><b>Felrakó:</b> ${esc(o.pickupName||'Nincs megadva')} · ${esc(o.pickupAddress||'')}</p><p><b>Lerakó:</b> ${esc(o.dropAddress||'Nincs megadva')}</p>${o.pickupNote?`<p><b>Felrakói megj.:</b> ${esc(o.pickupNote)}</p>`:''}${o.note?`<p><b>Fuvar megjegyzés:</b> ${esc(o.note)}</p>`:''}${itemNoteSummary(o)}<div class="tags"><span class="tag">${o.items?.length||0} tétel</span>${movedBubbleDateV124(o)}${o.longMaterialReason?`<span class="tag long">${esc(o.longMaterialReason)}</span>`:''}${o.requestedDeadline?`<span class="tag ${o.scheduleDate>o.requestedDeadline?'warn':''}">${o.requestedDeadline}</span>`:''}</div><div class="bubble-actions"><button onclick="editOrder('${o.id}')">Szerkesztés</button><button onclick="openItems('${o.id}')">Tételek</button><button onclick="openCamera('${o.id}')">📷 Kamera</button></div><button class="complete-button ${o.completed?'done':''}" onclick="toggleComplete('${o.id}')">${o.completed?'✓':'○'}</button><button class="trash" onclick="deleteOne('${o.id}')">🗑</button></article>`).join('')}
window.renameDriver=(id,name)=>{const v=state.vehicles.find(x=>x.id===id);if(v){v.driverName=name.trim()||v.driverName;save()}};
function initSortables(){activeVehicles().forEach(v=>{const el=$('#route-'+v.id);if(!el)return;new Sortable(el,{group:'vehicles',animation:180,handle:'.drag',onEnd:e=>{const o=state.orders.find(x=>x.id===e.item.dataset.id);if(o)o.vehicleId=e.to.id.replace('route-','');activeVehicles().forEach(x=>{$$('#route-'+x.id+' .bubble').forEach((n,i)=>{const r=state.orders.find(o=>o.id===n.dataset.id);if(r)r.sequence=i+1})});save()}})})}
/* V61 – EGYSÉGES KERESŐS LENYÍLÓ AZ EGÉSZ OLDALON

   Minden hosszabb legördülő és törzsadat-mező ugyanúgy viselkedik: egyetlen
   beírómező, alatta élőben szűkülő lista. A "water" beírására csak a
   Waterfront projektek maradnak, és a kapcsolt címmező magától követi.

   Az eredeti <select> a háttérben megmarad és megkapja a kiválasztott
   értéket, majd egy change eseményt – így minden meglévő eseménykezelő
   változatlanul működik, nem kellett hozzájuk nyúlni.

   A keresés ékezet- és kisbetű-érzéketlen, több szóra is szűr ("water iv"),
   és a névben és a címben egyszerre keres. */
const COMBO_MIN_OPTIONS = 8;

function comboMatch(haystack, needle){
  const h = norm(haystack), tokens = norm(needle).split(' ').filter(Boolean);
  return tokens.every(token => h.includes(token));
}

function closeAllCombos(except){
  document.querySelectorAll('.combo-list').forEach(list => { if(list !== except) list.hidden = true; });
}

function buildCombo(select){
  if(!select || select.dataset.combo === '1' || select.multiple) return;
  if(select.options.length < COMBO_MIN_OPTIONS) return;
  const items = [...select.options].map(option => ({
    value: option.value,
    label: (option.textContent || '').trim(),
    attrs: [...option.attributes].filter(a => a.name.startsWith('data-'))
      .map(a => ` ${a.name}="${esc(a.value)}"`).join('')
  }));
  select.dataset.combo = '1';
  select.classList.add('combo-hidden-select');

  const wrap = document.createElement('div');
  wrap.className = 'combo';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'combo-input';
  input.autocomplete = 'off';
  input.placeholder = select.dataset.comboPlaceholder || 'Kezdj el gépelni a szűréshez…';
  const list = document.createElement('div');
  list.className = 'combo-list';
  list.hidden = true;

  select.parentNode.insertBefore(wrap, select);
  wrap.appendChild(input);
  wrap.appendChild(select);
  wrap.appendChild(list);

  const labelOf = value => items.find(item => item.value === value)?.label || '';
  input.value = labelOf(select.value);

  let active = -1;
  const render = term => {
    const hits = items.filter(item => item.value && (!term || comboMatch(`${item.label} ${item.value}`, term)));
    active = -1;
    list.innerHTML = hits.length
      ? hits.map((item, index) => `<button type="button" class="combo-option" data-value="${esc(item.value)}" data-index="${index}">${esc(item.label)}</button>`).join('')
      : '<div class="combo-empty">Nincs találat</div>';
    list.hidden = false;
    return hits;
  };
  const choose = value => {
    select.value = value;
    input.value = labelOf(value);
    list.hidden = true;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };

  input.addEventListener('focus', () => { closeAllCombos(list); render(''); });
  input.addEventListener('input', () => { closeAllCombos(list); render(input.value); });
  input.addEventListener('keydown', event => {
    const options = [...list.querySelectorAll('.combo-option')];
    if(event.key === 'ArrowDown' || event.key === 'ArrowUp'){
      event.preventDefault();
      if(list.hidden) render(input.value);
      active = Math.max(0, Math.min(options.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1)));
      options.forEach((option, index) => option.classList.toggle('active', index === active));
      options[active]?.scrollIntoView({ block: 'nearest' });
    } else if(event.key === 'Enter'){
      if(!list.hidden && options.length){ event.preventDefault(); choose((options[active] || options[0]).dataset.value); }
    } else if(event.key === 'Tab' && !list.hidden && options.length){
      /* V149: a Tab RÖGZÍTI a kijelölt sort, és továbblép a következő mezőre.
         Eddig csak továbblépett, a mező pedig visszaállt a régi értékre.
         Kijelölés nélkül: ha gépeltél, és egy találat maradt, azt veszi;
         ha nem gépeltél, a meglévő érték marad. */
      const typed = input.value.trim() && input.value !== labelOf(select.value);
      if(active >= 0) choose(options[active].dataset.value);
      else if(typed && options.length === 1) choose(options[0].dataset.value);
      else list.hidden = true;
    } else if(event.key === 'Escape'){ list.hidden = true; }
  });
  input.addEventListener('blur', () => setTimeout(() => { list.hidden = true; input.value = labelOf(select.value); }, 150));
  list.addEventListener('mousedown', event => {
    const option = event.target.closest('.combo-option');
    if(option){ event.preventDefault(); choose(option.dataset.value); }
  });
  select.addEventListener('change', () => { input.value = labelOf(select.value); });
}

/* A törzsadat-mezők (felrakó, lerakó) eddig datalist-tel működtek, ahol a
   böngésző dönti el, mit mutat, és a cím nem követte a választást. Ezeket is
   ugyanarra a kereső lenyílóra állítjuk, hogy az egész oldal egyforma legyen. */
function attachDataCombo(input, listId, itemsFn, onPick){
  if(!input || input.dataset.combo === '1') return;
  input.dataset.combo = '1';
  input.setAttribute('autocomplete','off');
  input.removeAttribute('list');
  document.getElementById(listId)?.remove();

  const wrap = document.createElement('div');
  wrap.className = 'combo';
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  const list = document.createElement('div');
  list.className = 'combo-list';
  list.hidden = true;
  wrap.appendChild(list);

  let active = -1;
  const render = term => {
    const hits = itemsFn().filter(item => !term || comboMatch(item.search || item.label, term)).slice(0, 200);
    active = -1;
    list.innerHTML = hits.length
      ? hits.map((item, index) => `<button type="button" class="combo-option" data-index="${index}"><span>${esc(item.label)}</span>${item.note ? `<small>${esc(item.note)}</small>` : ''}</button>`).join('')
      : '<div class="combo-empty">Nincs találat</div>';
    list.hidden = false;
    return hits;
  };
  let current = [];
  const pick = index => {
    const item = current[index];
    if(!item) return;
    input.value = item.label;
    list.hidden = true;
    onPick(item);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  input.addEventListener('focus', () => { closeAllCombos(list); current = render(''); });
  input.addEventListener('input', () => { closeAllCombos(list); current = render(input.value); });
  input.addEventListener('keydown', event => {
    const options = [...list.querySelectorAll('.combo-option')];
    if(event.key === 'ArrowDown' || event.key === 'ArrowUp'){
      event.preventDefault();
      if(list.hidden) current = render(input.value);
      active = Math.max(0, Math.min(options.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1)));
      options.forEach((option, index) => option.classList.toggle('active', index === active));
      options[active]?.scrollIntoView({ block: 'nearest' });
    } else if(event.key === 'Enter' && !list.hidden && options.length){
      /* V77: az Enter CSAK akkor választ a listából, ha nyíllal kijelöltél egy
         sort. Enélkül a kézzel beírt cím helyére mindig az első találat került,
         tehát saját címet nem lehetett megadni. */
      if(active >= 0){ event.preventDefault(); pick(active); }
      else { list.hidden = true; }
    } else if(event.key === 'Tab' && !list.hidden && options.length){
      /* V78: a Tab is kitölti a mezőt – kiegészítésként. Ha nyíllal kijelöltél
         egy sort, azt veszi. Ha nem, de a szűkítés után CSAK EGY találat
         maradt, azt írja be: ilyenkor nincs mit eltéveszteni.
         Több találatnál nem választ, nehogy felülírja, amit gépeltél –
         ilyenkor a Tab a szokásos módon a következő mezőre lép. */
      /* V149: rögzít ÉS továbblép (eddig a fókusz a mezőben maradt) */
      if(active >= 0){ pick(active); }
      else if(options.length === 1){ pick(0); }
      else { list.hidden = true; }
    } else if(event.key === 'Escape'){ list.hidden = true; }
  });
  input.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 150));
  list.addEventListener('mousedown', event => {
    const option = event.target.closest('.combo-option');
    if(option){ event.preventDefault(); pick(+option.dataset.index); }
  });
}

function setupMasterCombos(){
  /* V78 – A NÉVMEZŐBE CSAK A CÉGNÉV KERÜL

     Eddig a felrakó mezőbe a "Cég · Cím" alak került, ezért a cím két helyen
     szerepelt, és a telephely megváltoztatásához a nevet is át kellett írni.
     Mostantól a névmező a cég neve, a cím pedig kizárólag a cím mezőben áll –
     ott szabadon választható a cég ÖSSZES telephelye közül. */
  attachDataCombo($('#supplierSearch'), 'supplierList',
    () => pickupTargetOptions().map(target => ({ label: target.label, note: target.hint,
      search: `${target.label} ${target.address || ''}`, ref: target })),
    item => {
      const ref = item.ref || {};
      // a mezőben a cég neve marad, cím nélkül
      const plainName = ref.kind === 'supplier' ? (ref.ref?.name || ref.label) : ref.label;
      if($('#supplierSearch')) $('#supplierSearch').value = String(plainName || '').split(' · ')[0];
      if($('#pickupAddress')) $('#pickupAddress').value = ref.address || '';
      fillSupplierAddressList($('#supplierSearch')?.value || '');
    });

  // A felrakó címe: a kiválasztott cég telephelyei közül szűrünk. Ha még
  // nincs cég kiválasztva, minden hitelesített telephely látszik.
  /* V81 – A LERAKÓ CÍMJE UGYANÚGY MŰKÖDIK, MINT A FELRAKÓÉ

     Eddig a lerakó címe sima szövegmező volt: se lenyíló, se javaslat. Ha a
     projektnek nem volt címe a törzsadatban (a 60-ból 36 ilyen), kézzel
     kellett beírni, és semmi nem segített.

     Mostantól felkínálja a projekthez ismert címeket: elsőként a törzsadatit,
     utána a korábbi fuvarokból tanultakat, gyakoriság szerint. Gépelésre
     szűkül, és tetszőleges saját cím is beírható. */
  attachDataCombo($('#dropAddress'), 'projectAddressList',
    () => {
      const typed = norm($('#projectSearch')?.value || '');
      const project = (state.projects || []).find(item => norm(item.name) === typed)
        || (state.projects || []).find(item => typed && norm(item.name).includes(typed));
      const out = [];
      const seen = new Set();
      /* V81: VISSZÁRUNÁL a lerakó egy beszállító – ilyenkor a cég telephelyeit
         kínáljuk, ugyanúgy, mint a felrakó oldalon, központ elöl. */
      if (!project && typed) {
        const company = (state.suppliers || []).find(item => norm(item.name) === typed)
          || (state.suppliers || []).find(item => norm(item.name).includes(typed));
        if (company) {
          (state.suppliers || [])
            .filter(item => item.active !== false && norm(item.name) === norm(company.name) && item.address)
            .sort((a, b) => (b.isCentral ? 1 : 0) - (a.isCentral ? 1 : 0)
              || String(a.address || '').localeCompare(String(b.address || ''), 'hu'))
            .forEach(item => {
              const key = norm(item.address);
              if (seen.has(key)) return;
              seen.add(key);
              out.push({ label: item.address, note: item.isCentral ? 'központ' : (item.site || 'telephely'),
                search: `${item.address} ${item.site || ''} ${item.name}` });
            });
        }
      }
      const push = (address, note) => {
        const key = norm(address);
        if (!address || seen.has(key)) return;
        seen.add(key);
        out.push({ label: address, note, search: `${address} ${project?.name || ''}` });
      };
      if (project?.address) push(project.address, 'törzsadat');
      // a korábbi fuvarokból ismert címek, gyakoriság szerint
      const counts = new Map();
      for (const order of state.orders || []) {
        if (project && norm(order.projectName || '') !== norm(project.name)) continue;
        if (!project && typed && !norm(order.projectName || '').includes(typed)) continue;
        const address = String(order.dropAddress || '').trim();
        if (!address) continue;
        counts.set(address, (counts.get(address) || 0) + 1);
      }
      [...counts.entries()].sort((a, b) => b[1] - a[1])
        .forEach(([address, count]) => push(address, `korábbi fuvar · ${count}×`));
      return out;
    },
    () => {});

  attachDataCombo($('#pickupAddress'), 'supplierAddressList',
    () => {
      const name = norm($('#supplierSearch')?.value || '').split(' · ')[0];
      /* V87: a felrakó lehet PROJEKT is (visszáru forrása). Eddig ez a lista
         csak beszállítókban keresett, ezért projektnél üres maradt, és a cím
         sem volt választható. Most a projekt címét és a korábbi fuvarokból
         ismerteket is felkínálja – ugyanúgy, mint a lerakó oldalon. */
      const project = (state.projects || []).find(item => norm(item.name) === name);
      if (project) {
        const rows = [];
        const seen = new Set();
        const push = (address, note) => {
          const key = norm(address);
          if (!address || seen.has(key)) return;
          seen.add(key);
          rows.push({ label: address, note, search: `${address} ${project.name}` });
        };
        if (project.address) push(project.address, 'törzsadat');
        const counts = new Map();
        for (const order of state.orders || []) {
          if (norm(order.projectName || '') !== name && norm(order.pickupName || '') !== name) continue;
          for (const address of [order.dropAddress, order.pickupAddress]) {
            const value = String(address || '').trim();
            if (value) counts.set(value, (counts.get(value) || 0) + 1);
          }
        }
        [...counts.entries()].sort((a, b) => b[1] - a[1])
          .forEach(([address, count]) => push(address, `korábbi fuvar · ${count}×`));
        return rows;
      }
      const chosen = findSupplierByInput($('#supplierSearch')?.value || '');
      const base = chosen
        ? state.suppliers.filter(item => norm(item.name) === norm(chosen.name))
        : state.suppliers.filter(item => item.active !== false && item.address
            && (!name || comboMatch(`${item.name} ${item.address}`, name)));
      return base
        .sort((a,b)=>(b.isCentral?1:0)-(a.isCentral?1:0)||String(a.address||'').localeCompare(String(b.address||''),'hu'))
        .filter(item => item.address)
        .map(item => ({ label: item.address, search: `${item.address} ${item.site||''} ${item.name}`,
          note: [item.isCentral ? 'központ' : item.site, item.pickupNote].filter(Boolean).join(' · '), ref: item }));
    },
    () => {});

  /* V82: a lerakó mezőben CSAK a név áll (projekt vagy cégnév), a cím a
     cím mezőbe kerül – ugyanaz a szabály, mint a felrakónál. */
  attachDataCombo($('#projectSearch'), 'projectList',
    () => dropTargetOptions().map(target => ({ label: target.label, note: target.hint,
      search: `${target.label} ${target.address || ''}`, ref: target })),
    item => {
      const ref = item.ref || {};
      const plainName = ref.kind === 'supplier' ? (ref.ref?.name || ref.label) : ref.label;
      if($('#projectSearch')) $('#projectSearch').value = String(plainName || '').split(' · ')[0];
      if($('#dropAddress')) $('#dropAddress').value = ref.address || '';
    });
}
window.setupMasterCombos = setupMasterCombos;

/* V79 – AZ IMPORT CÍM MEZŐJE IS KERESŐS LENYÍLÓT KAP

   Az import előnézetén a felrakó címe natív datalist volt. A böngésző az
   ilyet a mezőben ÁLLÓ szövegre szűri, ezért ha már volt benne egy cím,
   a lenyitáskor csak az az egy látszott – a cég többi telephelye nem.

   Ugyanazt a keresős lenyílót adjuk neki, mint a fuvarűrlapon: lenyitáskor
   a cég ÖSSZES telephelye látszik, gépelésre pedig szűkül. */
function attachImportAddressCombos(root){
  const scope = root && root.querySelectorAll ? root : document;
  scope.querySelectorAll('input[data-kind="drop-address"]:not([data-combo])').forEach(input => {
    const card = input.closest('[data-entry-id]') || input.closest('article') || input.parentElement;
    const nameField = card?.querySelector('[data-kind="project-name"]');
    attachDataCombo(input, input.getAttribute('list') || '', () => {
      const target = nameField?.value || '';
      const key = norm(target);
      const rows = [], seen = new Set();
      const push = (address, note) => {
        const k = norm(address);
        if (!address || seen.has(k)) return;
        seen.add(k);
        rows.push({ label: address, note, search: `${address} ${target}` });
      };
      (state.suppliers || [])
        .filter(item => item.active !== false && norm(item.name) === key && item.address)
        .sort((a,b)=>(b.isCentral?1:0)-(a.isCentral?1:0)
          ||String(a.address||'').localeCompare(String(b.address||''),'hu'))
        .forEach(item => push(item.address, item.isCentral ? 'központ' : (item.site || 'telephely')));
      const project = (state.projects || []).find(item => norm(item.name) === key);
      if (project?.address) push(project.address, 'törzsadat');
      const counts = new Map();
      for (const order of state.orders || []) {
        if (norm(order.projectName || '') !== key) continue;
        const address = String(order.dropAddress || '').trim();
        if (address) counts.set(address, (counts.get(address) || 0) + 1);
      }
      [...counts.entries()].sort((a,b)=>b[1]-a[1])
        .forEach(([address, count]) => push(address, `korábbi fuvar · ${count}×`));
      return rows;
    }, () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  });
  scope.querySelectorAll('input[data-kind="supplier-address"]:not([data-combo])').forEach(input => {
    const card = input.closest('[data-entry-id]') || input.closest('article') || input.parentElement;
    const nameField = card?.querySelector('[data-kind="supplier-name"]');
    attachDataCombo(input, input.getAttribute('list') || '', () => {
      const company = nameField?.value || '';
      return (state.suppliers || [])
        .filter(item => norm(item.name) === norm(company) && item.address)
        .sort((a,b)=>(b.isCentral?1:0)-(a.isCentral?1:0)
          ||String(a.address||'').localeCompare(String(b.address||''),'hu'))
        .map(item => ({ label: item.address, search: `${item.address} ${item.site||''} ${item.name}`,
          note: [item.isCentral ? 'központ' : item.site, item.pickupNote].filter(Boolean).join(' · '),
          ref: item }));
    }, () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  });
}
window.attachImportAddressCombos = attachImportAddressCombos;

function makeSearchableSelects(root){
  const scope = root && root.querySelectorAll ? root : document;
  scope.querySelectorAll('select:not([data-combo])').forEach(buildCombo);
  attachImportAddressCombos(scope);
}
window.makeSearchableSelects = makeSearchableSelects;

if(typeof MutationObserver !== 'undefined'){
  const observer = new MutationObserver(records => {
    for(const record of records){
      for(const node of record.addedNodes){
        if(node.nodeType !== 1) continue;
        if(node.tagName === 'SELECT') buildCombo(node);
        else if(node.querySelectorAll) makeSearchableSelects(node);
      }
    }
  });
  document.addEventListener('DOMContentLoaded', () => {
    makeSearchableSelects(document);
    setupMasterCombos();
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('mousedown', event => { if(!event.target.closest('.combo')) closeAllCombos(); });
  });
}

/* V60 – OFFLINE TARTALÉK GEOKÓDOLÁS

   A lánc-optimalizáló csak azokat a felrakókat tudja sorba rakni, amiknek van
   koordinátájuk. Ha egy címre nem érkezik találat, a felrakó kimarad, és ha
   kettőnél kevesebb marad, a motor CSENDBEN visszaadja az eredeti sorrendet –
   ilyenkor úgy tűnik, hogy az optimalizálás nem működik.

   Ezért minden magyar címre adunk becsült koordinátát az irányítószámból, a
   római számmal írt kerületből vagy a településnévből. Ez utcára pontatlan,
   de a sorrendhez bőven elég, és mindig van eredmény. */
const BP_DISTRICT_POINTS={1:[47.497,19.038],2:[47.535,19.010],3:[47.567,19.040],4:[47.565,19.089],
 5:[47.500,19.052],6:[47.508,19.066],7:[47.500,19.073],8:[47.489,19.076],9:[47.477,19.083],
 10:[47.483,19.145],11:[47.462,19.032],12:[47.497,18.990],13:[47.530,19.066],14:[47.514,19.108],
 15:[47.560,19.130],16:[47.517,19.192],17:[47.480,19.250],18:[47.430,19.190],19:[47.457,19.140],
 20:[47.437,19.113],21:[47.427,19.071],22:[47.412,19.005],23:[47.402,19.114]};
const HU_TOWN_POINTS={szigetszentmiklos:[47.343,19.044],torokbalint:[47.431,18.913],budaors:[47.462,18.946],
 erd:[47.394,18.913],dunaharaszti:[47.352,19.093],biatorbagy:[47.472,18.817],maglod:[47.443,19.372],
 tokol:[47.322,18.966],tatabanya:[47.569,18.404],felcsut:[47.455,18.586],vac:[47.776,19.136],
 godollo:[47.600,19.360],dunakeszi:[47.632,19.138],vecses:[47.410,19.263],gyal:[47.385,19.222],
 ullo:[47.386,19.354],szigethalom:[47.322,18.968],halasztelek:[47.377,18.983],budakeszi:[47.510,18.928],
 diosd:[47.407,18.947],sooskut:[47.402,18.836],dunavarsany:[47.283,19.077],delegyhaza:[47.245,19.028],
 kistarcsa:[47.542,19.271],nagytarcsa:[47.520,19.278],pecel:[47.489,19.343],csomor:[47.552,19.235],
 fot:[47.615,19.187],veresegyhaz:[47.650,19.284],szada:[47.635,19.317],isaszeg:[47.529,19.400],
 kerepes:[47.564,19.281],mogyorod:[47.591,19.240],bicske:[47.489,18.637],etyek:[47.446,18.752],
 martonvasar:[47.315,18.789],szentendre:[47.667,19.075],debrecen:[47.531,21.625],szeged:[46.253,20.148],
 pecs:[46.073,18.233],gyor:[47.687,17.634],miskolc:[48.104,20.791],kecskemet:[46.897,19.690],
 szekesfehervar:[47.186,18.423],nyiregyhaza:[47.956,21.717],kaposvar:[46.359,17.796],
 szombathely:[47.235,16.622],szolnok:[47.174,20.196],veszprem:[47.093,17.911],sopron:[47.685,16.583],
 eger:[47.903,20.374],bekescsaba:[46.679,21.087],szekszard:[46.350,18.704],baja:[46.183,18.954],
 esztergom:[47.795,18.741],komarom:[47.743,18.124],hatvan:[47.667,19.680],cegled:[47.174,19.800],
 nagykanizsa:[46.453,16.990],dunaujvaros:[46.963,18.936],papa:[47.330,17.468],keszthely:[46.767,17.244],
 mosonmagyarovar:[47.868,17.271],gyongyos:[47.783,19.928],jaszbereny:[47.500,19.911],
 zalaegerszeg:[46.845,16.844],salgotarjan:[48.104,19.800],mohacs:[45.993,18.683],
 pilisvorosvar:[47.618,18.911],tata:[47.649,18.323],balassagyarmat:[48.076,19.295],
 racalmas:[47.028,18.937],szigetvar:[46.048,17.807],szecseny:[48.081,19.520]};
const ROMAN_DISTRICT={i:1,ii:2,iii:3,iv:4,v:5,vi:6,vii:7,viii:8,ix:9,x:10,xi:11,xii:12,xiii:13,
 xiv:14,xv:15,xvi:16,xvii:17,xviii:18,xix:19,xx:20,xxi:21,xxii:22,xxiii:23};
// A két új X. kerületi telephely korábbi seed-pontja csak a kerület
// közepét jelölte. Ezért a térképen egymásra kerültek, illetve egy új fuvar
// felvételekor úgy tűnhetett, mintha nem frissült volna a marker.
function preciseStreetAddress(addr){
  const t=norm(addr).replace(/[–—]/g,' ');
  if(/\b1106\s+budapest\b.*\bkada\s+utca\s+149\b/.test(t))return 'ezer-kada';
  if(/\b1106\s+budapest\b.*\bporcelan\s+(?:u|utca)\s+3\s+9\b/.test(t))return 'proconsul-porcelan';
  return '';
}
function offlineGeo(addr){
  const raw=String(addr||'');if(!raw.trim())return null;
  // Korábbi útvonaltesztből származó utcai becslés, nem hitelesített
  // házszámpont. Hálózati találat hiányában is csak becslésként kezeljük.
  if(preciseStreetAddress(raw)==='ezer-kada')return [47.474,19.169];
  const code=raw.match(/\b(1\d{3})\b/);
  if(code){const c=code[1];const d=c.startsWith('10')?+c[2]:+c.slice(1,3);
    if(BP_DISTRICT_POINTS[d])return BP_DISTRICT_POINTS[d].slice()}
  const t=norm(raw);
  if(/\bbudapest\b|\bbp\b/.test(t)){
    const r=t.match(/\b([ivx]{1,6})\s*ker/);
    if(r&&ROMAN_DISTRICT[r[1]])return BP_DISTRICT_POINTS[ROMAN_DISTRICT[r[1]]].slice();
    const a=t.match(/\b(\d{1,2})\s*ker/);
    if(a&&BP_DISTRICT_POINTS[+a[1]])return BP_DISTRICT_POINTS[+a[1]].slice();
  }
  for(const town in HU_TOWN_POINTS){
    if(new RegExp('\\b'+town+'\\b').test(t))return HU_TOWN_POINTS[town].slice();
  }
  return null;
}
window.offlineGeo=offlineGeo;

function seedPoint(addr){
  if(!addr)return null;
  // Ennél a két címnél a régi, csak kerületi seed-pontot nem használjuk;
  // előbb a pontos cím geokódolása fusson le.
  if(preciseStreetAddress(addr))return null;
  const want=norm(addr);
  const seed=window.SEED_DATA||{};
  for(const list of [seed.suppliers||[],seed.projects||[]]){
    for(const row of list){ if(row.point&&row.address&&norm(row.address)===want) return row.point.slice(); }
  }
  return null;
}
const streetGeoPendingV69=new Map(),streetGeoRetryV69=new Map();
/* V92 – TÖBBFÉLE ALAKKAL KERESSÜK A CÍMET

   A geokódoló eddig EGYETLEN kérdést küldött, a nyers címmel. Ha az nem
   talált, a program a kerület közepére rakta a pontot – ezért osztozott 22
   cím ugyanazon a koordinátán, és ezért nem volt a Maglódi út 14B a helyén.

   Most több alakot próbálunk, a legpontosabbtól a leglazábbig:
     1. strukturált keresés (utca+házszám, város, irányítószám külön mezőben)
     2. a nyers cím
     3. a házszám egybeírva (14/B -> 14B) és per-jellel (14B -> 14/B)
     4. a házszám betűjele nélkül (14B -> 14)
     5. házszám nélkül, csak az utca – ez legalább az utcát eltalálja

   Az első találat nyer. A találat forrását eltesszük, hogy később látszódjon,
   melyik pont mennyire megbízható. */
/* V92 – A BECSÜLT PONTOK ÚJRAPRÓBÁLÁSA

   A korábbi kudarcok beragadtak a törzsadatba: 410 cím osztozik kerületi
   becsléseken. Ez a takarítás megjelöli őket újrakereshetőnek, hogy a
   pontosabb keresés érvényesülni tudjon.

   Csak a BECSÜLT pontokat érinti; a pontos találatokhoz és a kézzel megadott
   koordinátákhoz nem nyúl. Egyszerre legfeljebb 40-et enged el, mert a
   Nominatim másodpercenként egy kérést fogad – így egy nap alatt fokozatosan
   pontosodik minden. */
function retryApproxGeoV92(limit=40){
  if(!state.geo)return 0;
  const approx=state.geoApprox||{};
  const shared=new Map();
  for(const [address,point] of Object.entries(state.geo)){
    if(!Array.isArray(point))continue;
    const key=point.join(',');
    if(!shared.has(key))shared.set(key,[]);
    shared.get(key).push(address);
  }
  let released=0;
  for(const [address,point] of Object.entries(state.geo)){
    if(released>=limit)break;
    if(!Array.isArray(point))continue;
    const source=state.geoSources?.[address]||'';
    if(source==='nominatim'||source==='nominatim-strukturalt'||source==='manual')continue;
    const osztott=(shared.get(point.join(','))||[]).length>1;
    if(!approx[address]&&!osztott)continue;      // valoszinuleg pontos, marad
    delete state.geo[address];
    if(state.geoSources)delete state.geoSources[address];
    if(state.geoApprox)delete state.geoApprox[address];
    released++;
  }
  if(released)console.info('[V92] újrakereshető cím:',released);
  return released;
}
window.retryApproxGeoV92=retryApproxGeoV92;

function addressVariantsV92(addr){
  const raw=String(addr||'').trim();
  if(!raw)return [];
  const out=[];
  const add=v=>{const t=String(v||'').trim();if(t&&!out.some(x=>x.toLowerCase()===t.toLowerCase()))out.push(t)};
  add(raw);
  // 14/B <-> 14B
  add(raw.replace(/(\d+)\s*\/\s*([a-zA-Z])\b/g,'$1$2'));
  add(raw.replace(/(\d+)([a-zA-Z])\b/g,'$1/$2'));
  // a hazszam betujele nelkul: 14B -> 14
  add(raw.replace(/(\d+)\s*\/?\s*[a-zA-Z]\b/g,'$1'));
  // tartomany elso tagja: 2-4 -> 2 ; 156-158 -> 156
  add(raw.replace(/(\d+)\s*-\s*\d+/g,'$1'));
  // hazszam nelkul, csak az utca
  add(raw.replace(/[, ]+\d+[a-zA-Z]?(\s*[-\/]\s*\d*[a-zA-Z]?)?\.?\s*$/,''));
  return out;
}

/* A strukturált keresés pontosabb, mint a szabad szöveg: a Nominatim így
   nem keveri össze a házszámot az irányítószámmal. */
function structuredQueryV92(addr){
  const text=String(addr||'');
  const zip=(text.match(/\b(\d{4})\b/)||[])[1]||'';
  let rest=text.replace(/\b\d{4}\b/,' ').replace(/magyarorszag|magyarország/ig,' ');
  const parts=rest.split(',').map(x=>x.trim()).filter(Boolean);
  let city='',street='';
  if(parts.length>=2){ city=parts[0]; street=parts.slice(1).join(' '); }
  else {
    const m=rest.trim().match(/^([A-Za-zÁÉÍÓÖŐÚÜŰáéíóöőúüű.\- ]+?)\s+(.*\d.*)$/);
    if(m){ city=m[1]; street=m[2]; } else { street=rest.trim(); }
  }
  if(!street&&!city)return null;
  return { zip, city:city.replace(/^[-\s]+|[-\s]+$/g,''), street:street.replace(/\s+/g,' ').trim() };
}

async function geo(addr){if(!addr)return null;
  const precise=preciseStreetAddress(addr);
  state.geo=state.geo||{};
  state.geoSources=state.geoSources||{};
  const cached=state.geo?.[addr];
  // A korábbi v66/v68 mentésben ezekhez a címekhez a közös X. kerületi pont
  // kerülhetett a gyorsítótárba. Ezt csak ennél a két címnél érvénytelenítjük;
  // A hálózati hibából származó becslés nem zárhatja ki végleg a pontosítást.
  const source=state.geoSources[addr];
  const legacyDistrict=cached&&+cached[0]===47.483&&+cached[1]===19.145;
  if(cached&&precise&&!source&&!legacyDistrict)return cached;
  if(cached&&(!precise||source==='nominatim'||(source==='target-fallback'&&Date.now()<(streetGeoRetryV69.get(precise)||0))))return cached;
  if(precise&&streetGeoPendingV69.has(addr))return streetGeoPendingV69.get(addr);
  const seeded=precise?null:seedPoint(addr);
  if(seeded){state.geo[addr]=seeded;return seeded;}
  // Előbb a pontos, hálózati feloldás; ha nem sikerül, a becsült pont jön.
  // Így soha nem marad koordináta nélkül egy magyar cím.
  const resolve=async()=>{
    const offline=offlineGeo(addr);
    const controller=typeof AbortController==='function'?new AbortController():null;
    const timeout=controller?setTimeout(()=>controller.abort(),6000):null;
    try{
      const query=precise==='ezer-kada'?'1106 Budapest, Kada utca 149':precise==='proconsul-porcelan'?'1106 Budapest, Porcelán utca 3-9':addr;
      /* V92: előbb a STRUKTURÁLT keresés, aztán a cím többféle alakja.
         Az első értelmes találat nyer. */
      const tryFetch=async url=>{
        const r=await fetch(url,controller?{signal:controller.signal}:{});
        if(r.ok===false)return null;
        const j=await r.json();
        const hit=j&&j[0]&&[+j[0].lat,+j[0].lon];
        return hit&&hit.every(Number.isFinite)?hit:null;
      };
      const base='https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=hu';
      const attempts=[];
      const structured=structuredQueryV92(query);
      if(structured&&structured.street){
        attempts.push({url:`${base}&street=${encodeURIComponent(structured.street)}`
          +(structured.city?`&city=${encodeURIComponent(structured.city)}`:'')
          +(structured.zip?`&postalcode=${encodeURIComponent(structured.zip)}`:''),source:'nominatim-strukturalt'});
      }
      for(const variant of addressVariantsV92(query)){
        attempts.push({url:`${base}&q=${encodeURIComponent(variant)}`,source:'nominatim'});
      }
      for(const attempt of attempts){
        const point=await tryFetch(attempt.url).catch(()=>null);
        if(point){
          state.geo[addr]=point;state.geoSources[addr]=attempt.source;
          if(state.geoApprox)delete state.geoApprox[addr];
          save(false);await new Promise(res=>setTimeout(res,1050));return point;
        }
        await new Promise(res=>setTimeout(res,1050));   // a Nominatim másodpercenként egy kérést enged
      }
      const r=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=hu&q='+encodeURIComponent(query),controller?{signal:controller.signal}:{});
      if(r.ok===false)throw new Error('Geokódolás nem elérhető');
      const j=await r.json(),point=j[0]&&[+j[0].lat,+j[0].lon];
      if(point&&point.every(Number.isFinite)){
        state.geo[addr]=point;state.geoSources[addr]='nominatim';
        if(state.geoApprox)delete state.geoApprox[addr];
        save(false);await new Promise(res=>setTimeout(res,1050));return point;
      }
    }catch{}finally{if(timeout!==null)clearTimeout(timeout)}
    if(precise)streetGeoRetryV69.set(precise,Date.now()+60000);
    if(offline){state.geo[addr]=offline;state.geoApprox=state.geoApprox||{};state.geoApprox[addr]=true;if(precise)state.geoSources[addr]='target-fallback';save(false);return offline}
    return null;
  };
  const pending=resolve();
  if(precise)streetGeoPendingV69.set(addr,pending);
  try{return await pending}finally{if(precise)streetGeoPendingV69.delete(addr)}
}
function initMaps(){activeVehicles().forEach(v=>{if(maps[v.id])maps[v.id].remove();maps[v.id]=L.map('map-'+v.id).setView([47.45,19.04],9);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(maps[v.id]);drawMap(v.id)})}
async function roadRoute(pts){if(pts.length<2)return null;try{const c=pts.map(p=>`${p[1]},${p[0]}`).join(';');const r=await fetch(`https://router.project-osrm.org/route/v1/driving/${c}?overview=full&geometries=geojson`);const j=await r.json();return j.routes?.[0]||null}catch{return null}}
async function drawMap(id){
  /* V55: a térkép a FELRAKÓKAT mutatja, abban a sorrendben, ahogy az
     optimalizálás kiszámolta. A lakhely csak rejtett viszonyítási pont a
     sorrendhez, nem kerül a térképre, és a vonal az első felrakótól indul.
     Korábban a lerakókat rajzolta a felrakók sorrendjében, ezért nem stimmelt. */
  const map=maps[id];if(!map)return;
  const pts=[],seen=new Set();
  const list=dayOrders(id).sort((a,b)=>(+a.sequence||999)-(+b.sequence||999));
  for(const o of list){
    const addr=o.pickupAddress||'';
    if(!addr)continue;
    const key=norm(addr);
    if(seen.has(key))continue;
    const p=await geo(addr);
    if(!p)continue;
    seen.add(key);
    pts.push(p);
    const n=pts.length;
    const icon=L.divIcon({className:'pickup-pin',html:`<span>${n}</span>`,iconSize:[26,26],iconAnchor:[13,13]});
    L.marker(p,{icon}).addTo(map).bindPopup(
      `<b>${n}. ${esc(o.pickupName||'Felrakó')}</b><br>${esc(addr)}`+
      (o.pickupNote?`<br>${esc(o.pickupNote)}`:'')+
      `<br><small>${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||''))||'')} · ${esc(o.projectName||'')}</small>`);
  }
  if(!pts.length)return;
  if(pts.length===1){map.setView(pts[0],13);return}
  const rr=await roadRoute(pts);
  const coords=rr?rr.geometry.coordinates.map(c=>[c[1],c[0]]):pts;
  const line=L.polyline(coords,{weight:4}).addTo(map);
  map.fitBounds(line.getBounds(),{padding:[24,24]});
}
async function vehicleHome(v){const known={vac:'Vác',kispest:'1191 Budapest, Kispest',felcsut:'Felcsút'};return await geo(known[norm(v.homeCity)]||v.homeCity||state.settings.baseAddress)||await geo(state.settings.baseAddress)}
function dist(a,b){if(!a||!b)return 999;const R=6371,r=Math.PI/180,d1=(b[0]-a[0])*r,d2=(b[1]-a[1])*r,x=Math.sin(d1/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(d2/2)**2;return R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x))}
async function balance(){const active=activeVehicles();if(!active.length)return alert('Nincs aktív jármű.');const orders=state.orders.filter(o=>o.scheduleDate===selectedDate()),longCars=active.filter(canCarryLong);for(const o of orders){if(o.longMaterialReason){const target=longCars.find(v=>norm(v.driverName).includes('martin'))||longCars[0];if(target)o.vehicleId=target.id}}
const homes={};for(const v of active)homes[v.id]=await vehicleHome(v);const loads=Object.fromEntries(active.map(v=>[v.id,orders.filter(o=>o.vehicleId===v.id&&o.longMaterialReason).length*2]));for(const o of orders.filter(o=>!o.longMaterialReason)){const p=await geo(o.pickupAddress||o.dropAddress);const ranked=active.map(v=>({v,score:(loads[v.id]||0)*12+dist(homes[v.id],p)})).sort((a,b)=>a.score-b.score);o.vehicleId=ranked[0].v.id;loads[o.vehicleId]=(loads[o.vehicleId]||0)+2}active.forEach(v=>dayOrders(v.id).forEach((o,i)=>o.sequence=i+1));save();alert('A fuvarokat az aktív autók, a sofőrök indulási helye és a terhelés alapján szétosztottam.')}
async function optimizeAll(){for(const v of activeVehicles()){const orders=dayOrders(v.id);let current=await geo(state.settings.baseAddress),left=[];for(const o of orders)left.push({o,p:await geo(o.dropAddress)});const ordered=[];while(left.length){left.sort((a,b)=>dist(current,a.p)-dist(current,b.p));const n=left.shift();ordered.push(n.o);if(n.p)current=n.p}ordered.forEach((o,i)=>o.sequence=i+1)}save()}
async function updateSummaries(){for(const v of activeVehicles()){const orders=dayOrders(v.id),pick=new Set(orders.map(o=>norm(o.pickupAddress)).filter(Boolean)),drop=new Set(orders.map(o=>norm(o.dropAddress)).filter(Boolean));const el=$('#summary-'+v.id);if(el)el.textContent=`${pick.size} felrakó · ${drop.size} lerakó · kb. ${Math.max(0,orders.length*35)} perc rakodás`}}
/* V155: a kézi levétel a tételek pipáihoz nem nyúl, és megjegyzi, hogy kézzel
   vették le – az automatikus számítás (újrarajzolás, szerver) nem teszi vissza. */
function toggleComplete(id){const o=state.orders.find(x=>x.id===id);if(!o)return;o.completed=!o.completed;o.completedAt=o.completed?new Date().toISOString():'';if(o.completed){delete o.manualOffV155;(o.items||[]).forEach(i=>i.received=true)}else o.manualOffV155=new Date().toISOString();save()}
/* ===== V107 – A 16 ÓRÁS ÁTVITEL TÖRÖLVE =============================

   EZ OKOZTA, HOGY ELŐZŐ NAPI FUVAROK JELENTEK MEG AZ AKTUÁLIS NAPON.

   A régi szabály MINDEN képernyőfrissítéskor lefutott, és 16:00 után a mai
   nap összes be nem fejezett fuvarját átírta a következő munkanapra. Nem
   kérdezett, csak utólag jelzett. Aki 16:00 után nyitotta meg a programot,
   annak a másnapi terve közé beúsztak az aznapi maradékok – és mivel a
   "befejezett" jelölés a sofőrtől függ, olyan is átkerült, ami teljesült.

   A szabály TÖRÖLVE. A fuvar napját mostantól kizárólag ember változtatja:
   a fuvar szerkesztésével, húzással, vagy a hátralék-kezeléssel.

   A függvény neve megmarad, mert több helyről hívódik, de már nem csinál
   semmit – így egyetlen hívás sem mozdíthat el fuvart. */
function applyAfterFourRule(){ /* szándékosan üres – lásd a fenti magyarázatot */ }
function searchableOrderText(o){return norm(JSON.stringify(o)+' '+(o.items||[]).map(i=>Object.values(i).join(' ')).join(' '))}function renderOrders(){const q=norm($('#orderSearch').value),vf=$('#orderVehicleFilter').value;const talalt=state.orders.filter(o=>(!q||searchableOrderText(o).includes(q))&&(!vf||o.vehicleId===vf)).sort((a,b)=>a.scheduleDate.localeCompare(b.scheduleDate));
  /* V104 – EGY SOR RENDELÉSSZÁMONKÉNT

     Ha egy rendelés több napon át mozog – például hátralék miatt –, eddig
     minden napja külön sorként jelent meg a keresésben. Utólagos
     visszakereséskor viszont a RENDELÉS az érdekes, nem a napjai.

     Valódi rendelésszámnál ezért egy sort adunk, a legutóbbi nappal és az
     összes hozzá tartozó szállítólevéllel. A 000000 gyűjtőkód és a kötőjel
     NEM azonosít: minden ilyen fuvar önálló, mindig más rendelés, ezért
     azok külön sorban maradnak. */
  const gyujtoKodV104=no=>{const t=String(no||'').trim();return !t||t==='-'||/^[0\s-]+$/.test(t)};
  const osszevont=new Map(); const rows=[];
  for(const o of talalt){
    const no=String(o.orderNo||'').trim();
    if(gyujtoKodV104(no)){rows.push({...o,_fuvarok:[o]});continue}
    const meglevo=osszevont.get(no);
    if(meglevo){
      meglevo._fuvarok.push(o);
      if(String(o.scheduleDate||'')>String(meglevo.scheduleDate||'')){
        meglevo.scheduleDate=o.scheduleDate;meglevo.vehicleId=o.vehicleId;
      }
      continue;
    }
    const uj={...o,_fuvarok:[o]};osszevont.set(no,uj);rows.push(uj);
  }
  const foto=sor=>(sor._fuvarok||[]).reduce((sum,x)=>sum+deliveryPhotoCountV132(x),0);
  const napok=sor=>[...new Set((sor._fuvarok||[]).map(x=>x.scheduleDate).filter(Boolean))].sort();$('#orderList').innerHTML=rows.map(o=>`<article class="card search-result" onclick="openSearchResult('${o.id}')"><h3>${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))} · ${esc(o.projectName||'Egyedi úticél')}</h3><p>${o.scheduleDate} · ${esc(state.vehicles.find(v=>v.id===o.vehicleId)?.driverName||'Nincs kiosztva')}${napok(o).length>1?` · ${napok(o).length} napon át`:''}${foto(o)?` · ${foto(o)} szállítólevél`:''}</p><p>${esc(o.pickupName||'')} → ${esc(o.dropAddress||'')}</p><div class="card-actions"><button onclick="event.stopPropagation();openSearchResult('${o.id}')">Megnyitás</button><button onclick="event.stopPropagation();editOrder('${o.id}')">Szerkesztés</button><button onclick="event.stopPropagation();openItems('${o.id}')">Tételek</button><button class="secondary" onclick="event.stopPropagation();openMediaGallery('${o.id}')">📎 Mentett fotók</button><button onclick="event.stopPropagation();deleteOne('${o.id}')">Törlés</button></div></article>`).join('')||'<div class="notice">Nincs találat.</div>'}window.openSearchResult=id=>{const o=state.orders.find(x=>x.id===id);if(!o)return;$('#workDate').value=o.scheduleDate;showPage('planner');render();setTimeout(()=>{const el=document.querySelector(`.bubble[data-id="${id}"]`);if(el){el.classList.add('search-highlight');el.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>el.classList.remove('search-highlight'),7000)}},180)}
/* V102 – EGY KATTINTÁSSAL ÁLLÍTHATÓ, HOGY A JÁRMŰ ÁLLANDÓ-E

   A napra szólás jelölése eddig csak a szerkesztő űrlapon volt elérhető, és
   a korábban felvett járművekbe nem került bele – azok állandóként
   viselkedtek. A járműlapon mostantól egy gombbal váltható, a kiválasztott
   napra állítva. */
function setVehicleDayOnlyV102(id){
  const vehicle=state.vehicles.find(x=>x.id===id);if(!vehicle)return;
  /* V148: ez NEM szabadságra való – arra a „Távollét…” gomb szolgál */
  const day=selectedDate();
  const mas=(state.orders||[]).filter(o=>o.vehicleId===id&&o.scheduleDate&&o.scheduleDate!==day&&o.scheduleDate>=today()).length;
  if(!confirm(`${vehicle.driverName||'A jármű'} ezután CSAK a(z) ${day} napon jelenik meg a főoldalon.${mas?`\n\nFigyelem: ${mas} fuvarja van más napokon – azok figyelmeztetéssel továbbra is látszanak.`:''}\n\nSzabadsághoz a „Távollét…” gombot használd. Folytatod?`))return;
  vehicle.dayOnly=day;
  save();
  alert(`${vehicle.driverName||'A jármű'} mostantól csak ezen a napon jelenik meg: ${vehicle.dayOnly}`);
}
function setVehicleAlwaysV102(id){
  const vehicle=state.vehicles.find(x=>x.id===id);if(!vehicle)return;
  vehicle.dayOnly='';
  save();
  alert(`${vehicle.driverName||'A jármű'} mostantól minden napon megjelenik.`);
}
window.setVehicleDayOnlyV102=setVehicleDayOnlyV102;
window.setVehicleAlwaysV102=setVehicleAlwaysV102;

/* ===== V108 – INDULÁSI PONTOK ÉS KÖZPONTI RAKTÁR EGY HELYEN ==========

   Eddig a sofőr indulási pontja csak a jármű szerkesztő ablakában volt
   elérhető, a központi raktár címe pedig a kódba volt égetve. Ha a raktár
   elköltözik, vagy új sofőr jön, mindkettőt máshol kellett keresni.

   Itt egy helyen látszik mind: a raktár címe, és soronként minden sofőr
   indulási pontja. Ami innen mentődik, azt a program az útvonaltervezéshez
   és a sávos szétosztáshoz is használja – ugyanaz a logika, mint eddig
   Máriónál Vác, Martinnál Felcsút.

   Új sofőrnél választható, hogy a központi raktár legyen az alapértelmezés. */
function renderHomePointsV108(){
  const host=$('#v108Homes'); if(!host)return;
  state.settings=state.settings||{};
  const base=$('#v108Base'); if(base)base.value=state.settings.baseAddress||'';
  const ujAlap=$('#v108NewDefault'); if(ujAlap)ujAlap.checked=!!state.settings.newDriverUsesBaseV108;
  const jarmuvek=(state.vehicles||[]).filter(v=>v.active!==false);
  host.innerHTML=jarmuvek.length?jarmuvek.map(v=>`
    <label class="v108-row"><span>${esc(v.driverName||'Sofőr')}<small>${esc(v.name||'')}</small></span>
      <input data-v108="${esc(v.id)}" value="${esc(v.homeAddress||v.homeCity||'')}"
        placeholder="Irányítószám, település, utca, házszám"></label>`).join('')
    :'<div class="v108-empty">Nincs aktív jármű.</div>';
}
function saveHomePointsV108(){
  state.settings=state.settings||{};
  const base=$('#v108Base');
  if(base)state.settings.baseAddress=String(base.value||'').trim();
  const ujAlap=$('#v108NewDefault');
  if(ujAlap)state.settings.newDriverUsesBaseV108=!!ujAlap.checked;
  let valtozott=0;
  for(const mezo of $$('[data-v108]')){
    const jarmu=(state.vehicles||[]).find(v=>String(v.id)===mezo.dataset.v108);
    if(!jarmu)continue;
    const uj=String(mezo.value||'').trim();
    if(String(jarmu.homeAddress||jarmu.homeCity||'')!==uj){
      jarmu.homeAddress=uj; jarmu.homeCity=uj;
      jarmu.homeManualV108=!!uj;   // kézzel állított: a régi javító szabály ne írja felül
      delete jarmu.homePoint;      // a koordinátát újra kell keresni az új címhez
      valtozott++;
    }
  }
  save();
  /* a jármű a törzsadat része: a szerverre is fel kell jutnia, különben a
     következő belépés visszaírja a régi címeket */
  try{ window.V44Online?.syncMasterData?.(state, window.V44Online?.getProfile?.()||null); }
  catch(error){ console.warn('[V108] törzsadat feltöltése', error); }
  alert(valtozott?`${valtozott} sofőr indulási pontja frissült. Az útvonalterv a következő számításnál már ezzel dolgozik.`
    :'A központi raktár címe mentve.');
  renderHomePointsV108();
}
window.renderHomePointsV108=renderHomePointsV108;
window.saveHomePointsV108=saveHomePointsV108;

function renderVehicles(){$('#vehicleList').innerHTML=state.vehicles.map(v=>`<article class="card vehicle-card ${v.active?'':'inactive'}"><div><h3>${esc(v.driverName)} · ${esc(v.name)}</h3><p>${esc(v.type)} · ${esc(v.homeCity||'')}</p>${(v.absencesV147||[]).filter(a=>(a.to||a.from)>=today()).map(a=>`<p class="v147-abs-chip">🏖 ${esc(absenceLabelV147(a))}</p>`).join('')}<button type="button" class="v147-abs-btn" onclick="openAbsenceDialogV147('${esc(v.id)}')">Távollét…</button><label class="v149-driver-bind">Sofőr-fiók (ki látja a telefonján)<select onchange="setVehicleDriverV149('${esc(v.id)}',this.value)">${driverAccountOptionsV149(v)}</select></label>${String(v.dayOnly||'').trim()?`<p class="v100-dayonly">Csak erre a napra: ${esc(v.dayOnly)}</p>`:'<p class="v100-always">Állandó jármű · minden napon</p>'}<div class="card-actions"><button onclick="editVehicle('${v.id}')">Szerkesztés</button>${String(v.dayOnly||'').trim()?`<button class="secondary" onclick="setVehicleAlwaysV102('${v.id}')">Legyen állandó</button>`:`<button class="secondary" onclick="setVehicleDayOnlyV102('${v.id}')">Csak a(z) ${esc(selectedDate())} napon jelenjen meg</button>`}</div></div><label class="switch"><input type="checkbox" ${v.active?'checked':''} onchange="toggleVehicle('${v.id}',this.checked)"> Aktív</label></article>`).join('')}
window.toggleVehicle=(id,val)=>{const v=state.vehicles.find(x=>x.id===id);if(v){v.active=val;if(!val){const active=state.vehicles.filter(x=>x.active);state.orders.filter(o=>o.vehicleId===id).forEach(o=>o.vehicleId=active[0]?.id||'')}save()}};
function renderDriver(){const vid=$('#driverVehicleSelect').value||activeVehicles()[0]?.id,date=$('#driverDate').value||selectedDate();const rows=dayOrders(vid,date).sort((a,b)=>(+a.sequence||999)-(+b.sequence||999));$('#driverTasks').innerHTML=rows.map((o,i)=>`<article class="driver-task ${o.completed?'done':''}"><h3>${i+1}. ${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))} · ${esc(o.projectName||o.dropAddress)}</h3><p><b>Felrakó:</b> ${esc(o.pickupName)} · ${esc(o.pickupAddress)}</p><p><b>Lerakó:</b> ${esc(o.dropAddress)}</p>${o.note?`<p><b>Megjegyzés:</b> ${esc(o.note)}</p>`:''}<button onclick="toggleComplete('${o.id}')">${o.completed?'✓ Minden tétel rendben':'○ Átvétel rendben'}</button><button class="secondary" onclick="openItems('${o.id}')">Tételek külön pipálása</button><button class="secondary" onclick="openCamera('${o.id}')">📷 Szállítólevél fotózása</button></article>`).join('')||'<div class="notice">Nincs feladat.</div>'}
function fillSelectors(){const vehicleOpts='<option value="">Nincs kiosztva</option>'+state.vehicles.map(v=>option(v.id,`${v.driverName} · ${v.name}${v.active?'':' (kikapcsolva)'}`)).join('');$('#vehicleId').innerHTML=vehicleOpts;$('#orderVehicleFilter').innerHTML='<option value="">Minden autó</option>'+state.vehicles.map(v=>option(v.id,v.driverName)).join('');$('#driverVehicleSelect').innerHTML=activeVehicles().map(v=>option(v.id,`${v.driverName} · ${v.name}`,$('#driverVehicleSelect').value)).join('');if(!$('#driverDate').value)$('#driverDate').value=selectedDate()}
function renderMasters(){const q=norm($('#masterSearch').value),arr=state[masterType].filter(x=>!q||norm(Object.values(x).join(' ')).includes(q));$('#masterList').innerHTML=arr.map(x=>`<article class="card"><h3>${esc(x.name)}</h3><p>${esc(x.address||x.project||'')} ${esc(x.phone||'')}</p>${masterType==='suppliers'?`<p>${x.isCentral?'★ Központi telephely':''}</p>`:''}<div class="card-actions"><button onclick="editMaster('${x.id}')">Szerkesztés</button><button onclick="deleteMaster('${x.id}')">Törlés</button></div></article>`).join('')||'<div class="notice">Nincs találat.</div>'}
function supplierOptions(sel=''){return'<option value="">Egyedi / nincs kiválasztva</option>'+state.suppliers.sort((a,b)=>a.name.localeCompare(b.name,'hu')).map(s=>option(s.id,`${s.name}${s.isCentral?' ★ központ':''} · ${s.address}`,sel)).join('')}
function projectOptions(sel=''){return'<option value="">Egyedi úticél</option>'+state.projects.sort((a,b)=>a.name.localeCompare(b.name,'hu')).map(p=>option(p.id,p.name,sel)).join('')}
/* ===== V111 – AZ ÁTVEVŐ EMBER, NEM PROJEKTHEZ KÖTÖTT SOR ============

   Eddig minden átvevő EGY projekthez tartozott, és a lenyíló csak az adott
   projekt átvevőit mutatta. Ha egy másik projekten beírtad ugyanazt a nevet,
   a program nem megtalálta, hanem ÚJ SORT gyártott – Hostyánszki Tamás így
   háromszor, Hergyó Balázs hatszor szerepelt. A felhalmozódott sorok pedig
   mind megjelentek a lenyílóban: innen a tizenöt átvevő egy projektnél.

   Mostantól az átvevő EMBER: név, telefon, e-mail, egyszer. A projekthez
   csak egy MUTATÓ tartozik (defaultRecipientId), hogy ki az alapértelmezett
   átvevője.

   A lenyíló MINDENKIT kínál: elöl a projekt alapértelmezettje, alatta
   elválasztóval a teljes névsor. Így bárki kiválasztható kézzel. */
function projectDefaultRecipientV111(project){
  if(!project)return null;
  const rekord=typeof project==='string'
    ? (state.projects||[]).find(item=>norm(item.name)===norm(project))
    : project;
  if(!rekord?.defaultRecipientId)return null;
  return (state.recipients||[]).find(item=>item.id===rekord.defaultRecipientId)||null;
}

function recipientOptions(project,sel=''){
  const mind=(state.recipients||[]).slice()
    .sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'hu'));
  const alap=projectDefaultRecipientV111(project);
  const cimke=r=>`${r.name}${r.phone?' · '+r.phone:''}`;
  let html='<option value="">Nincs átvevő</option>';
  if(alap){
    html+=`<optgroup label="A projekt átvevője">${option(alap.id,cimke(alap),sel||alap.id)}</optgroup>`;
    html+=`<optgroup label="Minden átvevő">`
      +mind.filter(r=>r.id!==alap.id).map(r=>option(r.id,cimke(r),sel)).join('')+'</optgroup>';
    return html;
  }
  return html+mind.map(r=>option(r.id,cimke(r),sel)).join('');
}
function supplierDisplay(s){return s?`${s.name} · ${s.address}`:''}/* V71: ha csak a CÉGNEVET adjuk meg, a KÖZPONTI telephely nyer.
   Korábban a lista első eleme jött, ezért a Lambda az Akna utcát kapta a
   Hengermalom helyett, a Szatmári pedig Baját. A cím megadása változatlanul
   erősebb: ha a "cégnév · cím" alak egyezik, az a telephely jön. */
function centralFirst(list){
  return list.slice().sort((a,b)=>(b.isCentral?1:0)-(a.isCentral?1:0))[0]||null;
}
function findSupplierByInput(v){
  const n=norm(v);
  const exact=state.suppliers.find(s=>norm(supplierDisplay(s))===n);
  if(exact)return exact;
  const byName=state.suppliers.filter(s=>norm(s.name)===n);
  if(byName.length)return centralFirst(byName);
  return uniquePartial(state.suppliers,v,s=>supplierDisplay(s))||null;
}/* V60 – a lerakó nem csak projekt lehet.

   Visszáru és bérelt eszköz visszaszállítása esetén a cél egy BESZÁLLÍTÓ
   telephelye (pl. Székely Szerszám). Ezért a lerakó legördülőjében a
   projektek mellett a beszállítói telephelyek is választhatók.

   A beszállítói tételek "cégnév · cím" alakban jelennek meg, hogy ugyanannak
   a cégnek a több telephelye megkülönböztethető legyen. */
function dropTargetOptions(){
  const out=[];
  for(const p of state.projects.slice().sort((a,b)=>a.name.localeCompare(b.name,'hu'))){
    if(p.active===false)continue;
    out.push({kind:'project',ref:p,label:p.name,address:projectAddressFallback(p),hint:'Projekt'});
  }
  /* V82: a beszállítók CÉGNEVENKÉNT egyszer szerepelnek, cím nélkül – pontosan
     úgy, mint a felrakó oldalon. A telephelyet a cím mezőben lehet kiválasztani.
     Az alapértelmezett a központ. */
  const companies=new Map();
  for(const su of state.suppliers){
    if(su.active===false||!su.address||!su.name)continue;
    const key=norm(su.name);
    const current=companies.get(key);
    if(!current||(su.isCentral&&!current.isCentral))companies.set(key,su);
  }
  for(const su of [...companies.values()].sort((a,b)=>a.name.localeCompare(b.name,'hu'))){
    out.push({kind:'supplier',ref:su,label:su.name,address:su.address,hint:'Visszáru · beszállító'});
  }
  return out;
}
window.dropTargetOptions=dropTargetOptions;
/* V62 – a felrakó is lehet PROJEKT.

   Visszárunál és bérelt eszköznél a fuvar egy építkezésről indul, nem
   beszállítótól. Eddig a felrakó mezőben csak beszállítók szerepeltek, a
   lerakóban pedig már ott voltak a beszállítói telephelyek is – így a
   visszárunak csak a fele volt beállítható.

   Mostantól mindkét mező mindkét fajtát kínálja, "Visszáru" jelöléssel. */
/* V77: ha a projekthez nincs cím a törzsadatban, a korábbi fuvarokból vesszük
   a leggyakrabban használt lerakási címet. Enélkül a felrakó-választáskor a
   cím mező üresen maradt, és kézzel kellett kitölteni. */
/* V77 – EGYSZERI TAKARÍTÁS A KORÁBBAN TANULT SZEMÉTRE

   A tanulás régebben minden új név-cím párra felvett egy beszállítót, ezért a
   felrakó-lenyíló megtelt: félbehagyott gépelések ("metrodo"), projektnevek,
   és ugyanannak a cégnek a variánsai.

   Ez a takarítás CSAK a tanult sorokat nézi (learnedFromOrder). A törzsadatból
   származó beszállítókhoz nem nyúl. A rájuk hivatkozó fuvarokat átkötjük a
   helyes cégre, hogy semmi ne maradjon árván. */
/* V79 – AZONOS TELEPHELY TÖBBSZÖR: ÖSSZEVONÁS FUTÁS KÖZBEN

   Ugyanaz a cím kétféle írásmóddal külön sorként élt ("Akna u. 2-4." és
   "Akna utca 2-4"), ezért a lenyílóban kétszer jelent meg. A törzsadatban
   ezt már összevontuk, de a böngészőben tárolt korábbi állapotban még
   megvan – ezért induláskor itt is elvégezzük.

   A megtartott sor: az AKTÍV, azon belül a központ, végül a teljesebb
   írásmódú. A jelölések (központ, aktív) átöröklődnek, a rá hivatkozó
   fuvarok pedig átkötődnek. */
/* V80 – A TÖRZSADAT JAVÍTÁSAI ELJUTNAK A MÁR HASZNÁLATBAN LÉVŐ GÉPEKRE

   A refreshMasterData() azonnal kilép, ha a törzsadat egyszer már betöltődött.
   Ez védi a kézi módosításokat, de azt is jelenti, hogy a kiadott javítások –
   új központ-jelölés, hiányzó telephely – soha nem jutnak el a meglévő
   telepítésekre. Emiatt maradt a Lambdánál az Akna utca akkor is, amikor a
   törzsadatban már a Hengermalom volt a központ.

   Ezért induláskor átvesszük a törzsadatból azt a KÉT dolgot, ami nem
   felhasználói adat: a központ-jelölést és a hiányzó telephelyeket. A kézzel
   felvitt sorokhoz és a saját címekhez nem nyúlunk. */
function syncSeedSitesV80(){
  const seed=(window.SEED_DATA||{}).suppliers||[];
  if(!seed.length||!state.suppliers)return { flags:0, added:0 };
  /* V81: a cím kulcsát LAZÁN képezzük – az "Akna u. 2-4." és az "Akna utca
     2-4" ugyanaz. Enélkül az igazítás a másképp írt sor MELLÉ tette volna a
     törzsadatit, és újra két Akna utca lett volna a listában. */
  const addressKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/\b(utca|u|ut|krt|korut)\b/g,'')
    .replace(/(\d+)\s*[\/-]?\s*([a-z])(?![a-z0-9])/g,'$1$2')
    .replace(/[^a-z0-9]/g,'');
  const keyOf=row=>`${norm(row.name)}|${addressKey(row.address)}`;
  const byKey=new Map();
  for(const su of state.suppliers)byKey.set(keyOf(su),su);

  let flags=0, added=0;
  for(const row of seed){
    const seedCentral=row.isCentral===true||(!!row.site&&norm(row.site)==='kozpont');
    const existing=byKey.get(keyOf(row));
    if(existing){
      if(!!existing.isCentral!==seedCentral){ existing.isCentral=seedCentral; flags++; }
      if(!existing.address&&row.address)existing.address=row.address;
      if(!existing.point&&row.point)existing.point=row.point.slice();
      continue;
    }
    // a torzsadatban van, nalunk nincs: felvesszuk telephelykent
    const sameName=state.suppliers.filter(su=>norm(su.name)===norm(row.name));
    if(!sameName.length)continue;                 // egeszen uj ceg: nem eroltetjuk
    const fresh={...row,id:uid(),isCentral:seedCentral};
    state.suppliers.push(fresh);
    byKey.set(keyOf(fresh),fresh);
    added++;
  }
  // egy cegnel csak EGY kozpont maradhat
  const groups=new Map();
  for(const su of state.suppliers){
    const k=norm(su.name);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(su);
  }
  for(const rows of groups.values()){
    const central=rows.filter(su=>su.isCentral);
    for(const su of central.slice(1))su.isCentral=false;
  }
  if(flags||added)console.info('[V80] törzsadat-igazítás – jelölés:',flags,'új telephely:',added);
  return { flags, added };
}

/* V81 – UGYANEZ A LERAKÓ OLDALON

   A projektek címét is a törzsadat tartja karban, és ugyanúgy nem jutott el a
   már használatban lévő gépekre. Itt a hiányzó CÍM a gyakoribb gond: a 60
   projektből 36-nak nem volt címe.

   Átvesszük a törzsadatból a hiányzó címeket és a hiányzó projekteket. A
   kézzel megadott címet NEM írjuk felül – ha te beírtál egyet, az marad. */
function syncSeedProjectsV81(){
  const seed=(window.SEED_DATA||{}).projects||[];
  if(!seed.length||!state.projects)return { filled:0, added:0 };
  const byName=new Map();
  for(const project of state.projects)byName.set(norm(project.name),project);

  let filled=0, added=0;
  for(const row of seed){
    const existing=byName.get(norm(row.name));
    if(existing){
      // csak a HIÁNYZÓ mezőket pótoljuk, a meglévőhöz nem nyúlunk
      if(!existing.address&&row.address){ existing.address=row.address; filled++; }
      if(!existing.point&&row.point)existing.point=row.point.slice();
      continue;
    }
    const fresh={...row,id:uid(),defaultRecipientId:''};
    state.projects.push(fresh);
    byName.set(norm(fresh.name),fresh);
    added++;
  }
  if(filled||added)console.info('[V81] projekt-igazítás – pótolt cím:',filled,'új projekt:',added);
  return { filled, added };
}
window.syncSeedProjectsV81=syncSeedProjectsV81;
window.syncSeedSitesV80=syncSeedSitesV80;

function mergeDuplicateSitesV79(){
  const addressKey=value=>String(value||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()
    .replace(/\b(utca|u|ut|krt|korut)\b/g,'')
    .replace(/(\d+)\s*[\/-]?\s*([a-z])(?![a-z0-9])/g,'$1$2')
    .replace(/[^a-z0-9]/g,'');
  const groups=new Map();
  for(const su of state.suppliers||[]){
    if(!su.address)continue;
    const key=`${norm(su.name)}|${addressKey(su.address)}`;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(su);
  }
  const merged=[];
  for(const rows of groups.values()){
    if(rows.length<2)continue;
    rows.sort((a,b)=>
      (a.active===false?1:0)-(b.active===false?1:0)
      ||(b.isCentral?1:0)-(a.isCentral?1:0)
      ||String(b.address||'').length-String(a.address||'').length);
    const keep=rows[0];
    for(const row of rows.slice(1)){
      for(const field of ['pickupNote','site','point','phone','email','verified']){
        if(!keep[field]&&row[field])keep[field]=row[field];
      }
      if(row.isCentral)keep.isCentral=true;
      if(row.active!==false)keep.active=true;
      for(const order of state.orders||[]){
        if(String(order.supplierId||'')===String(row.id))order.supplierId=keep.id;
      }
      merged.push(`${row.name} · ${row.address}`);
    }
    const dropIds=new Set(rows.slice(1).map(row=>row.id));
    state.suppliers=(state.suppliers||[]).filter(su=>!dropIds.has(su.id));
  }
  if(merged.length)console.info('[V79] összevont telephely:',merged.length,merged.slice(0,5));
  return merged;
}
window.mergeDuplicateSitesV79=mergeDuplicateSitesV79;

function cleanupLearnedSuppliersV77(){
  const suppliers=state.suppliers||[];
  const seeded=suppliers.filter(su=>!su.learnedFromOrder);
  const projectNames=new Set((state.projects||[]).map(p=>norm(p.name)));
  const removed=[];

  for(const su of suppliers.slice()){
    if(!su.learnedFromOrder)continue;                 // törzsadatot nem bántunk
    const name=norm(su.name);
    if(!name)continue;
    const isProject=/_/.test(String(su.name||''))||projectNames.has(name);
    const seedMatch=seeded.find(other=>norm(other.name)===name);
    const partialOf=seeded.find(other=>{
      const full=norm(other.name);
      return full!==name&&full.startsWith(name);
    });
    if(!isProject&&!seedMatch&&!partialOf)continue;   // valódi, megtartjuk

    // a rá hivatkozó fuvarokat átkötjük a helyes cégre
    const target=seedMatch||partialOf||null;
    for(const order of state.orders||[]){
      if(String(order.supplierId||'')!==String(su.id))continue;
      if(target){ order.supplierId=target.id; order.pickupName=target.name;
        if(!order.pickupAddress)order.pickupAddress=target.address||''; }
      else order.supplierId='';
    }
    state.suppliers=(state.suppliers||[]).filter(item=>item.id!==su.id);
    removed.push(su.name+(su.address?' · '+su.address:''));
  }
  if(removed.length)console.info('[V77] tanult szemét eltávolítva:',removed.length,removed.slice(0,6));
  return removed;
}
window.cleanupLearnedSuppliersV77=cleanupLearnedSuppliersV77;

function projectAddressFallback(project){
  const direct=String(project?.address||'').trim();
  if(direct)return direct;
  const counts=new Map();
  for(const order of state.orders||[]){
    if(norm(order.projectName||'')!==norm(project?.name||''))continue;
    const address=String(order.dropAddress||'').trim();
    if(!address)continue;
    counts.set(address,(counts.get(address)||0)+1);
  }
  let best='',bestCount=0;
  for(const [address,count] of counts){ if(count>bestCount){best=address;bestCount=count} }
  return best;
}

function pickupTargetOptions(){
  const out=[];
  // V71: egy cégen belül a központ áll elöl, hogy az legyen a kézenfekvő.
  for(const su of state.suppliers.slice().sort((a,b)=>
      a.name.localeCompare(b.name,'hu')
      ||(b.isCentral?1:0)-(a.isCentral?1:0)
      ||String(a.address||'').localeCompare(String(b.address||''),'hu'))){
    if(su.active===false||!su.name)continue;
    out.push({kind:'supplier',ref:su,label:supplierDisplay(su),address:su.address||'',
      hint:su.isCentral?'központ':(su.site||'telephely')});
  }
  for(const p of state.projects.slice().sort((a,b)=>a.name.localeCompare(b.name,'hu'))){
    if(p.active===false)continue;
    out.push({kind:'project',ref:p,label:p.name,address:projectAddressFallback(p),hint:'Visszáru · projektről'});
  }
  return out;
}
window.pickupTargetOptions=pickupTargetOptions;

function findPickupTargetByInput(v){
  const n=norm(v);if(!n)return null;
  const supplier=state.suppliers.find(su=>norm(supplierDisplay(su))===n)
    ||centralFirst(state.suppliers.filter(su=>norm(su.name)===n));
  if(supplier)return{kind:'supplier',ref:supplier,address:supplier.address||''};
  const project=state.projects.find(p=>norm(p.name)===n);
  if(project)return{kind:'project',ref:project,address:projectAddressFallback(project)};
  const partialSupplier=uniquePartial(state.suppliers,v,su=>supplierDisplay(su));
  if(partialSupplier)return{kind:'supplier',ref:partialSupplier,address:partialSupplier.address||''};
  const partialProject=uniquePartial(state.projects,v,p=>`${p.name} ${p.address||''}`);
  if(partialProject)return{kind:'project',ref:partialProject,address:projectAddressFallback(partialProject)};
  return null;
}
window.findPickupTargetByInput=findPickupTargetByInput;

function findDropTargetByInput(v){
  const n=norm(v);if(!n)return null;
  const project=state.projects.find(p=>norm(p.name)===n);
  if(project)return{kind:'project',ref:project,address:projectAddressFallback(project)};
  const supplier=state.suppliers.find(su=>norm(supplierDisplay(su))===n)
    ||state.suppliers.find(su=>norm(su.name)===n&&su.address);
  if(supplier)return{kind:'supplier',ref:supplier,address:supplier.address||''};
  const partialProject=uniquePartial(state.projects,v,p=>`${p.name} ${p.address||''}`);
  if(partialProject)return{kind:'project',ref:partialProject,address:projectAddressFallback(partialProject)};
  const partialSupplier=uniquePartial(state.suppliers.filter(su=>su.address),v,su=>supplierDisplay(su));
  if(partialSupplier)return{kind:'supplier',ref:partialSupplier,address:partialSupplier.address||''};
  return null;
}
window.findDropTargetByInput=findDropTargetByInput;
/* A beírt szövegrészlet is azonosítson, ha egyértelmű. A "waterfront"
   így megtalálja a "Budapest_Waterfront_City_V.ütem" projektet. Ha több
   találat van, nem tippelünk. */
function uniquePartial(list, value, labelOf){
  const n = norm(value); if(n.length < 3) return null;
  const hits = list.filter(item => comboMatch(labelOf(item), value));
  return hits.length === 1 ? hits[0] : null;
}
function findProjectByInput(v){
  const n=norm(v);
  return state.projects.find(p=>norm(p.name)===n)
    || uniquePartial(state.projects, v, p=>`${p.name} ${p.address||''}`)
    || null;
}
/* A datalisteket a keresős lenyíló váltotta le, ezért futásidőben eltűnnek.
   A régi feltöltő hívások megmaradtak, de már nem szabad elhasalniuk. */
function fillSearchableMasters(){const sv=$('#supplierSearch')?.value||'',pv=$('#projectSearch')?.value||'';
  if(!$('#supplierList')||!$('#projectList')){if($('#supplierSearch'))$('#supplierSearch').value=sv;if($('#projectSearch'))$('#projectSearch').value=pv;return}
  // V78: a javaslatlista cégneveket kínál, nem "cég · cím" párokat
  const uniqueSupplierNames=[...new Set(state.suppliers.filter(s=>s.active!==false&&s.name).map(s=>s.name))]
    .sort((a,b)=>a.localeCompare(b,'hu'));
  $('#supplierList').innerHTML=uniqueSupplierNames.map(name=>`<option value="${esc(name)}"></option>`).join('');$('#projectList').innerHTML=dropTargetOptions().map(t=>`<option value="${esc(t.label)}">${esc(t.hint)}</option>`).join('');if($('#supplierSearch'))$('#supplierSearch').value=sv;if($('#projectSearch'))$('#projectSearch').value=pv}
function fillSupplierAddressList(name=''){
  const list=$('#supplierAddressList');if(!list)return;
  const locations=state.suppliers.filter(s=>norm(s.name)===norm(name)).sort((a,b)=>(b.isCentral?1:0)-(a.isCentral?1:0)||String(a.address||'').localeCompare(String(b.address||''),'hu'));
  list.innerHTML=locations.map(s=>`<option value="${esc(s.address||'')}">${esc(`${s.isCentral?'Központ · ':''}${s.site||''}${s.pickupNote?`${s.site?' · ':''}${s.pickupNote}`:''}`)}</option>`).join('');
}
function setCustomProjectMode(custom){$('#recipientSelectWrap').classList.toggle('hidden',custom)}
/* V86 – VISSZASZÁLLÍTÁS: A FUVAR MEGFORDÍTÁSA

   Ha egy kiszállított anyagot vissza kell vinni, a fuvar iránya fordul:
   a projekt lesz a FELRAKÓ, a beszállító a LERAKÓ. Eddig ezt kézzel kellett
   újra felvinni, mind a négy mezőt átírva.

   Ez a gomb megnyitja az új fuvar űrlapját a megfordított adatokkal. A
   lerakó címe a beszállító KÖZPONTJÁRA áll, de a cím mezőben szabadon
   választható a cég bármelyik telephelye – gyakran nem oda megy vissza,
   ahonnan jött. */
function returnOrder(id){
  const source=state.orders.find(x=>x.id===id);
  if(!source)return;
  const company=(state.suppliers||[]).filter(su=>norm(su.name)===norm(source.pickupName));
  const central=company.find(su=>su.isCentral)||company[0]||null;
  const draft={
    scheduleDate:selectedDate(),
    vehicleId:source.vehicleId||'',
    companyV126:(typeof orderCompanyV126==='function'?orderCompanyV126(source):'stand98'),      // V126: a visszáru ugyanahhoz a céghez tartozik
    orderNo:'000000',                                   // visszárunál nincs valódi rendelésszám
    // az irány megfordul
    pickupName:source.projectName||'',
    pickupAddress:source.dropAddress||'',
    supplierId:'',
    projectName:source.pickupName||'',
    dropAddress:central?.address||source.pickupAddress||'',
    projectId:'',
    isReturn:true,
    returnOfOrderId:source.id,
    note:`Visszáru · ${source.orderNo||''} ${source.pickupName||''}`.trim(),
    items:(source.items||[]).map(item=>({...item,_id:uid(),received:false,missingQty:''}))
  };
  openOrder(draft);
  if(company.length>1&&typeof alert==='function'){
    setTimeout(()=>alert(`A(z) ${source.pickupName} ${company.length} telephellyel szerepel.\n`
      +`A lerakó címe a központra állt – a "Lerakó címe" mezőben válaszd ki, hova viszed vissza.`),0);
  }
}
window.returnOrder=returnOrder;

function openOrder(o={}){
  /* V110: a csatolmány-mező bekötése és a meglévő fájlok kiírása. */
  orderAttachPendingV110=[];
  /* V126: a cég beállítása az űrlapon. Új fuvarnál Stand 98. */
  setTimeout(()=>{ bindOrderCompanyV126(); setOrderCompanyV126(orderCompanyV126(o)); },0);
  setTimeout(()=>{ bindOrderAttachV110(); renderOrderAttachListV110(o.id||''); },0);
  /* V87: a cél-követő kulcsokat minden űrlapnyitáskor nullázzuk. Enélkül az
     ELŐZŐ fuvarnál választott cél megmaradt, a program változatlannak látta a
     célt, és nem töltötte ki a címet – például a Moxy bérleménynél. */
  lastPickupTargetKeyV83='';lastDropTargetKeyV83='';
  $('#orderId').value=o.id||'';$('#orderTitle').textContent=o.id?'Fuvar szerkesztése':'Új fuvar';setScheduleParts(o.scheduleDate||selectedDate());setDateParts('deadline',o.requestedDeadline||'');fillSelectors();fillSearchableMasters();$('#vehicleId').value=o.vehicleId||'';$('#orderNo').value=o.orderNo||'';const s=state.suppliers.find(x=>x.id===o.supplierId);$('#supplierId').value=o.supplierId||'';$('#supplierSearch').value=s?s.name:(o.pickupName||'');fillSupplierAddressList(s?.name||o.pickupName||'');$('#pickupAddress').value=o.pickupAddress||'';$('#pickupNote').value=o.pickupNote||'';const p=state.projects.find(x=>x.id===o.projectId);$('#projectId').value=o.projectId||'';$('#projectSearch').value=p?.name||o.projectName||'';$('#dropAddress').value=o.dropAddress||'';$('#recipientId').innerHTML=recipientOptions(o.projectName,o.recipientId);$('#recipientName').value=o.recipientName||'';$('#recipientPhone').value=o.recipientPhone||'';$('#recipientEmail').value=o.recipientEmail||'';setCustomProjectMode(!p);$('#pickupFrom').value=o.pickupFrom||'';$('#pickupTo').value=o.pickupTo||'';$('#dropFrom').value=o.dropFrom||'';$('#dropTo').value=o.dropTo||'';$('#orderNote').value=cleanOrderNoteV73(o);$('#orderDialog').showModal();setTimeout(()=>$('#scheduleYear').focus(),30)}
window.editOrder=id=>{
  openOrder(state.orders.find(x=>x.id===id));
  /* V148: áthelyezési előzmények a szerkesztőből (csak adminnak) */
  const head=document.querySelector('#orderDialog .dialog-head');
  if(head&&!head.querySelector('.v148-history-btn')&&document.body.classList.contains('mode-admin')){
    const b=document.createElement('button');b.type='button';b.className='v148-history-btn';b.textContent='Áthelyezési előzmények';
    b.onclick=()=>window.showOrderHistoryV148?.($('#orderId').value);head.insertBefore(b,head.lastElementChild);
  }
  document.querySelector('#orderDialog .v148-history-btn')?.classList.toggle('hidden',!id);
};
$('#orderForm').onsubmit=e=>{e.preventDefault();if(!syncScheduleDate())return alert('Adj meg érvényes szállítási dátumot.');if(!syncDateParts('deadline',false))return alert('Adj meg érvényes kért szállítási határidőt, vagy hagyd üresen.');const old=state.orders.find(x=>x.id===$('#orderId').value),s=findSupplierByInput($('#supplierSearch').value),p=findProjectByInput($('#projectSearch').value),r=state.recipients.find(x=>x.id===$('#recipientId').value);const o={...old,...(old?{}:{linkFromV155:new Date().toISOString()}),id:old?.id||uid(),scheduleDate:$('#scheduleDate').value,vehicleId:$('#vehicleId').value||marioVehicle()?.id||'',orderNo:last5($('#orderNo').value),requestedDeadline:$('#deadline').value,supplierId:s?.id||'',pickupName:s?.name||$('#supplierSearch').value.trim()||old?.pickupName||'',pickupAddress:$('#pickupAddress').value,pickupNote:$('#pickupNote').value,projectId:p?.id||'',projectName:p?.name||$('#projectSearch').value.trim()||'Egyedi úticél',dropAddress:$('#dropAddress').value,recipientId:p?(r?.id||''):'',recipientName:$('#recipientName').value.trim()||r?.name||'',recipientPhone:$('#recipientPhone').value,recipientEmail:$('#recipientEmail').value,pickupFrom:$('#pickupFrom').value,pickupTo:$('#pickupTo').value,dropFrom:$('#dropFrom').value,dropTo:$('#dropTo').value,note:$('#orderNote').value,
  /* V73: a megjegyzés szerkesztésekor a RÉGI importált szöveget is
     felülírjuk, különben a buborékban a két érték egymás mellett maradna
     ("ÁTÍRT szöveg · régi importált szöveg"), és úgy tűnne, mintha nem
     lehetne szerkeszteni. */
  manualItems:$('#orderNote').value.trim(),
  /* V126: a cég – alapértelmezés Stand 98. */
  companyV126:($('#orderCompanyV126')?.value)||orderCompanyV126(old||{}),
  items:old?.items||[],completed:old?.completed||false,sequence:old?.sequence||999};const i=state.orders.findIndex(x=>x.id===o.id);if(i>=0)state.orders[i]=o;else state.orders.push(o);$('#orderDialog').close();save()}
/* V83: a felrakó oldalon UGYANEZ a szabály – a cím csak akkor frissül, ha
   MÁSIK céget vagy projektet választasz, nem minden billentyűleütésnél. */
let lastPickupTargetKeyV83='';
$('#supplierSearch').oninput=()=>{
  // V62: a felrakó lehet projekt is (visszáru forrása).
  const target=findPickupTargetByInput($('#supplierSearch').value);
  const pickupKey=target?`${target.kind}:${norm(target.ref?.name||target.name||'')}`:'';
  const pickupChanged=pickupKey!==lastPickupTargetKeyV83;
  lastPickupTargetKeyV83=pickupKey;
  if(target?.kind==='project'){
    $('#supplierId').value='';
    if(pickupChanged||!$('#pickupAddress').value)$('#pickupAddress').value=target.address||'';
    $('#pickupNote').value='';
    return;
  }
  const s=findSupplierByInput($('#supplierSearch').value);$('#supplierId').value=s?.id||'';fillSupplierAddressList(s?.name||$('#supplierSearch').value);if(s){if(pickupChanged||!$('#pickupAddress').value)$('#pickupAddress').value=s.address||'';$('#pickupNote').value=s.pickupNote||''}else{$('#pickupAddress').value='';$('#pickupNote').value=''}};
$('#pickupAddress').onchange=()=>{const current=findSupplierByInput($('#supplierSearch').value),name=current?.name||$('#supplierSearch').value;const match=state.suppliers.find(s=>norm(s.name)===norm(name)&&norm(s.address)===norm($('#pickupAddress').value));if(match){$('#supplierId').value=match.id;$('#supplierSearch').value=match.name;$('#pickupNote').value=match.pickupNote||match.note||''}};
/* V83 – A LERAKÓ CÍMÉT NEM ÍRJUK FELÜL MINDEN BILLENTYŰLEÜTÉSNÉL

   Ez a kezelő minden gépelésnél újraszámolta a lerakó címét, ezért amit a
   cím mezőben kiválasztottál, azonnal visszaíródott a törzsadatira. Így a
   telephelyet nem lehetett megváltoztatni.

   A felrakó oldalon nincs ilyen kezelő – ott a cím csak akkor változik, ha
   MÁSIK céget vagy projektet választasz. Most a lerakó is így működik:
   megjegyezzük, melyik célhoz tartozik a mostani cím, és csak akkor írjuk
   felül, ha a cél tényleg megváltozott. */
let lastDropTargetKeyV83='';
$('#projectSearch').oninput=()=>{
  // V60: a lerakó lehet beszállítói telephely is (visszáru, bérelt eszköz).
  const target=findDropTargetByInput($('#projectSearch').value);
  const targetKey=target?`${target.kind}:${norm(target.ref?.name||target.name||'')}`:'';
  const targetChanged=targetKey!==lastDropTargetKeyV83;
  lastDropTargetKeyV83=targetKey;
  if(target?.kind==='supplier'){
    $('#projectId').value='';
    setCustomProjectMode(true);
    if(targetChanged||!$('#dropAddress').value)$('#dropAddress').value=target.address||'';
    $('#recipientId').innerHTML='<option value="">Egyedi átvevő</option>';
    $('#recipientName').value=target.ref.name||'';
    $('#recipientPhone').value='';$('#recipientEmail').value='';
    return;
  }
  const p=findProjectByInput($('#projectSearch').value);$('#projectId').value=p?.id||'';setCustomProjectMode(!p);if(p){if(targetChanged||!$('#dropAddress').value)$('#dropAddress').value=p.address||'';$('#recipientId').innerHTML=recipientOptions(p.name,p.defaultRecipientId);const r=state.recipients.find(x=>x.id===p.defaultRecipientId);$('#recipientName').value=r?.name||'';$('#recipientPhone').value=r?.phone||p.phone||'';$('#recipientEmail').value=r?.email||''}else{$('#recipientId').innerHTML='<option value="">Egyedi átvevő</option>'}};
$('#recipientId').onchange=()=>{const r=state.recipients.find(x=>x.id===$('#recipientId').value);$('#recipientName').value=r?.name||$('#recipientName').value||'';$('#recipientPhone').value=r?.phone||'';$('#recipientEmail').value=r?.email||''};
function deleteOne(id){const o=state.orders.find(x=>x.id===id);if(o&&confirm(`Törlöd ezt a fuvart?\n${o.orderNo} · ${o.projectName||o.dropAddress}`)){state.orders=state.orders.filter(x=>x.id!==id);save()}}
function deleteAll(){const date=selectedDate(),count=state.orders.filter(o=>o.scheduleDate===date).length;if(!count)return alert('Az aktuális napon nincs törölhető fuvar.');if(confirm(`Biztosan törölni szeretnéd a(z) ${date} nap összes (${count}) fuvarját?`)&&prompt('Írd be: TÖRLÉS')?.toUpperCase()==='TÖRLÉS'){state.orders=state.orders.filter(o=>o.scheduleDate!==date);save()}}
function ensureItemId(it){if(!it._id)it._id=uid();return it._id}
function openItems(id){const o=state.orders.find(x=>x.id===id);if(!o)return;currentItemsOrderId=id;(o.items||[]).forEach(ensureItemId);$('#itemsTitle').textContent=`${(typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||''))} · Tételek`;$('#itemMovePanel').innerHTML=`<p><b>Nem kipipált tételek áthelyezése másik napra</b><br>A teljes dátum megadása után a program megerősítést kér, majd automatikusan áthelyezi a tételeket.</p><div class="date-parts"><input id="moveYear" inputmode="numeric" maxlength="4" placeholder="ÉÉÉÉ" aria-label="Áthelyezés éve"><span>–</span><input id="moveMonth" inputmode="numeric" maxlength="2" placeholder="HH" aria-label="Áthelyezés hónapja"><span>–</span><input id="moveDay" inputmode="numeric" maxlength="2" placeholder="NN" aria-label="Áthelyezés napja"></div>`;$('#itemsBody').innerHTML=(o.items||[]).map((it,i)=>`<div class="item-row ${it.received?'done':''}"><input type="checkbox" ${it.received?'checked':''} onchange="toggleItem('${id}',${i},this.checked)"><div><b class="item-name">${esc(it.name)}</b><br>${esc(it.code)} · ${esc(it.qty)} ${esc(it.unit)} ${it.longMaterial?'· hosszú szál':''}<label class="item-note-edit">Tétel megjegyzés<textarea placeholder="Nincs megjegyzés" oninput="updateItemNote('${id}',${i},this.value)">${esc(itemNoteValue(it))}</textarea></label></div></div>`).join('')||'<div class="notice">Nincs tétel.</div>';bindMoveDateParts();if(!$('#itemsDialog').open)$('#itemsDialog').showModal()}
function bindMoveDateParts(){const y=$('#moveYear'),m=$('#moveMonth'),d=$('#moveDay');[[y,4,m],[m,2,d],[d,2,null]].forEach(([el,max,next])=>{el.addEventListener('input',()=>{el.value=el.value.replace(/\D/g,'').slice(0,max);if(el.value.length===max&&next){next.focus();next.select()}if(y.value.length===4&&m.value.length===2&&d.value.length===2)setTimeout(moveUncheckedItemsFromDialog,0)});el.addEventListener('change',()=>{if(y.value&&m.value&&d.value)moveUncheckedItemsFromDialog()})})}
function moveUncheckedItemsFromDialog(){const o=state.orders.find(x=>x.id===currentItemsOrderId);if(!o)return;const y=$('#moveYear')?.value,m=$('#moveMonth')?.value,d=$('#moveDay')?.value;if(!y||!m||!d)return;const target=`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`,dt=new Date(target+'T12:00:00');if(isNaN(dt)||localISO(dt)!==target)return alert('Érvénytelen dátum.');if(target===o.scheduleDate)return alert('Az új dátum nem lehet az eredeti nappal azonos.');const moving=(o.items||[]).filter(i=>!i.received);if(!moving.length)return alert('Nincs áthelyezhető, kipipálatlan tétel.');if(!confirm(`${moving.length} kipipálatlan tétel áthelyezése erre a napra: ${target}?`))return;let targetOrder=state.orders.find(x=>x.scheduleDate===target&&x.orderNo===o.orderNo&&x.vehicleId===o.vehicleId&&x.projectName===o.projectName&&x.pickupName===o.pickupName);if(!targetOrder){targetOrder={...o,id:uid(),scheduleDate:target,items:[],completed:false,completedAt:'',sequence:999,movedFromOrderId:o.id,companyV126:(typeof orderCompanyV126==='function'?orderCompanyV126(o):'stand98')};state.orders.push(targetOrder)}moving.forEach(it=>{ensureItemId(it);it.received=false;targetOrder.items.push(it);state.backlog.push({id:uid(),sourceOrderId:o.id,targetOrderId:targetOrder.id,itemId:it._id,orderNo:o.orderNo,supplier:o.pickupName,projectName:o.projectName,code:it.code,name:it.name,itemNote:itemNoteValue(it),movedToDate:target,movedAt:new Date().toISOString()})});o.items=(o.items||[]).filter(i=>i.received);o.completed=o.items.length>0&&o.items.every(i=>i.received);$('#itemsDialog').close();save();alert(`Az áthelyezés elkészült: ${moving.length} tétel → ${target}.`)}
window.openItems=openItems;window.toggleItem=(id,i,val)=>{const o=state.orders.find(x=>x.id===id);if(!o||!o.items?.[i])return;o.items[i].received=val;o.completed=(o.items||[]).length>0&&o.items.every(x=>x.received);save(false);openItems(id);renderRoutes();renderDriver()};window.updateItemNote=(id,i,val)=>{const o=state.orders.find(x=>x.id===id);if(!o||!o.items?.[i])return;const note=String(val??'');const item=o.items[i];item.itemNote=note;const fromUser=isUserCommentSession();if(note.trim()){item.itemNoteAuthorRole=fromUser?'driver':'admin';item.itemNoteUpdatedByRole=item.itemNoteAuthorRole;item.itemNoteUpdatedAt=new Date().toISOString();item.itemNoteCommentAt=item.itemNoteUpdatedAt}else{delete item.itemNoteAuthorRole;delete item.itemNoteUpdatedByRole;delete item.itemNoteUpdatedAt;delete item.itemNoteCommentAt}const itemId=ensureItemId(item);state.backlog.filter(b=>b.itemId===itemId).forEach(b=>b.itemNote=note);save(false);renderRoutes();renderOrders();renderBacklog()};
function backlogRecordData(b){const o=state.orders.find(x=>x.id===b.targetOrderId),it=o?.items?.find(i=>i._id===b.itemId);return{...b,orderNo:o?.orderNo||b.orderNo,orderLabel:(o?(typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')):'')||b.orderLabel||b.orderNo,supplier:o?.pickupName||b.supplier,projectName:o?.projectName||b.projectName,code:it?.code||b.code,name:it?.name||b.name,itemNote:it?itemNoteValue(it):b.itemNote,movedToDate:o?.scheduleDate||b.movedToDate,targetOrderId:o?.id||b.targetOrderId}}
function renderBacklog(){const q=norm($('#backlogSearch')?.value||''),rows=(state.backlog||[]).map(backlogRecordData).filter(b=>!q||norm(Object.values(b).join(' ')).includes(q));if($('#backlogBody'))$('#backlogBody').innerHTML=rows.map(b=>`<tr class="backlog-row" onclick="openBacklogResult('${b.targetOrderId}','${b.movedToDate}')"><td>${esc(b.orderLabel||b.orderNo)}</td><td>${esc(b.supplier)}</td><td>${esc(b.projectName)}</td><td>${esc(b.code)}</td><td>${esc(b.name)}</td><td>${esc(b.itemNote)}</td><td>${esc(b.movedToDate)}</td></tr>`).join('')||'<tr><td colspan="7">Nincs találat.</td></tr>'}
window.openBacklogResult=(id,date)=>{const o=state.orders.find(x=>x.id===id);$('#workDate').value=o?.scheduleDate||date;showPage('planner');render();setTimeout(()=>{const el=document.querySelector(`.bubble[data-id="${id}"]`);if(el){el.classList.add('search-highlight');el.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>el.classList.remove('search-highlight'),7000)}},180)};
/* ===== V109 – ÁTHELYEZÉS A KÖVETKEZŐ MUNKANAPRA =====================

   A buborékon új gomb. A fuvar ugyanahhoz a sofőrhöz kerül át, csak a
   következő munkanapra – hétvégét átugorva, ugyanúgy, ahogy a nap léptetése
   működik máshol.

   Egy buborékban több rendelés is lehet (ugyanaz a felrakó, több
   rendelésszám). Ilyenkor nem találgatunk: megkérdezzük, melyiket vagy
   melyeket kell átvinni.

   A fuvar a célnapon a sofőr listájának VÉGÉRE kerül, hogy a meglévő
   sorrendet ne borítsa fel. */
/* ===== V115 – ÜZENETSZÁL A FUVARNÁL =================================

   A sofőr és az admin ugyanannál a fuvarnál beszélget. Minden bejegyzésnél
   látszik, ki írta és mikor.

   SZABÁLYOK
     - a sofőr CSAK a mai napi fuvarhoz ír és töröl (ugyanaz az engedély,
       mint a tételek pipálásánál); ha van még teendő, a fuvar úgyis átkerül
       a következő napra, és ott újra nyílik
     - az admin bármikor ír és töröl
     - mindenki csak a SAJÁT üzenetét törölheti
     - a törlés nyomtalan: ha a gond megoldódott, a szál legyen tiszta

   A V111-es megjegyzéseket első üzenetként átemeljük, hogy ne vesszenek el. */
/* V118 – AZ OLVASÁS NEM ÍRHAT

   A korábbi változat üres tömböt TETT a fuvarra, ha még nem volt rajta szál.
   Elég volt kirajzolni a buborékot, és a fuvar máris kapott egy
   threadV115: [] mezőt – az admin mentése pedig ezt küldte fel, FELÜLÍRVA
   azt, amit a sofőr írt. A Supabase-ben ezért látszott a kulcs üresen.

   Mostantól az olvasás csak OLVAS. A mező akkor keletkezik, amikor tényleg
   üzenet születik. */
function orderThreadV115(order){
  if(!order)return [];
  if(Array.isArray(order.threadV115))return order.threadV115;

  // a V111-es megjegyzés átemelése – másolatként, a fuvar érintése nélkül
  const regi=String(order.driverNoteV111||'').trim();
  if(!regi)return [];
  return [{
    id:'m-'+(order.driverNoteAtV111||'regi'),
    text:regi,
    at:order.driverNoteAtV111||'',
    by:order.driverNoteByV111||'sofőr',
    role:'driver'
  }];
}

/* Íráshoz viszont kell a valódi tömb – ezt csak itt hozzuk létre. */
function ensureThreadV115(order){
  if(!Array.isArray(order.threadV115))order.threadV115=orderThreadV115(order).slice();
  return order.threadV115;
}

function threadDriverCountV115(order){
  return orderThreadV115(order).filter(m=>m.role==='driver').length;
}

function addThreadMessageV115(order, text, role, by){
  const szoveg=String(text||'').trim();
  if(!order||!szoveg)return null;
  const uzenet={
    id:'m-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),
    text:szoveg, at:new Date().toISOString(),
    by:String(by||'').trim()||(role==='driver'?'sofőr':'diszpécser'),
    role:role==='driver'?'driver':'admin'
  };
  ensureThreadV115(order).push(uzenet);
  order.localUpdatedAt=uzenet.at;
  return uzenet;
}

function removeThreadMessageV115(order, messageId){
  const szal=ensureThreadV115(order);
  const i=szal.findIndex(m=>String(m.id)===String(messageId));
  if(i<0)return false;
  szal.splice(i,1);
  order.localUpdatedAt=new Date().toISOString();
  return true;
}

/* Két változat összefésülése: minden üzenet megmarad, azonosító szerint
   egyszer, időrendben. A TÖRLÉS viszont nem jöhet vissza, ezért a törölt
   azonosítókat külön tartjuk nyilván. */
function mergeThreadsV115(a, b){
  const torolt=new Set([...(a?.threadDeletedV115||[]),...(b?.threadDeletedV115||[])].map(String));
  const minden=new Map();
  for(const forras of [b,a]){
    for(const m of (forras?.threadV115||[])){
      if(torolt.has(String(m.id)))continue;
      minden.set(String(m.id), m);
    }
  }
  return {
    thread:[...minden.values()].sort((x,y)=>String(x.at||'').localeCompare(String(y.at||''))),
    deleted:[...torolt]
  };
}

window.orderThreadV115=orderThreadV115;
window.ensureThreadV115=ensureThreadV115;
window.threadDriverCountV115=threadDriverCountV115;
window.addThreadMessageV115=addThreadMessageV115;
window.removeThreadMessageV115=removeThreadMessageV115;
window.mergeThreadsV115=mergeThreadsV115;

/* V115 – OLVASOTTSÁG

   A gomb addig piros, amíg van olvasatlan sofőri üzenet. Elolvasás után
   elhalványul; ha új üzenet érkezik, újra piros lesz.

   Az olvasottságot a SAJÁT eszközön tartjuk nyilván (az admin és a sofőr
   külön), mert a jelzés arról szól, hogy ÉN láttam-e már. */
function threadReadKeyV115(){ return 'threadReadV115'; }
function threadReadMapV115(){
  try { return JSON.parse(localStorage.getItem(threadReadKeyV115()) || '{}') || {}; }
  catch(error){ return {}; }
}
/* Az utolsó sofőri üzenet AZONOSÍTÓJÁT jegyezzük meg, nem az idejét: két
   üzenet ugyanabban az ezredmásodpercben is születhet, és akkor az időbélyeg
   nem különböztetné meg őket. */
function lastDriverMessageIdV115(order){
  const sofori=(orderThreadV115(order)||[]).filter(m=>m.role==='driver');
  return sofori.length?String(sofori[sofori.length-1].id||''):'';
}
function threadHasUnreadV115(order){
  if(!order)return false;
  const utolso=lastDriverMessageIdV115(order);
  if(!utolso)return false;
  return threadReadMapV115()[String(order.id)]!==utolso;
}
function markThreadReadV115(order){
  if(!order)return;
  const utolso=lastDriverMessageIdV115(order);
  const terkep=threadReadMapV115();
  terkep[String(order.id)]=utolso;
  try { localStorage.setItem(threadReadKeyV115(), JSON.stringify(terkep)); }
  catch(error){ console.warn('[V115] olvasottság mentése', error); }
}
window.threadHasUnreadV115=threadHasUnreadV115;
window.markThreadReadV115=markThreadReadV115;

/* ===== V119 – ARCHIVÁLÁS ÉS TÁRHELY-TAKARÍTÁS =======================

   Két külön gomb, szándékosan. Ha egy gomb mentene ÉS törölne, egyetlen
   megszakadt letöltés véglegesen elvinné a szállítóleveleket. Így előbb
   megkapod a zip-et, megnézed, és csak utána törölsz.

   Az archiválás minden olyan fájlt visz, amely még nem került be korábbi
   zip-be – az új feltöltések is azonnal aktiválják a gombot. A törlés külön
   lépés: csak a régebbi, már archivált fájlokat érinti.

   A mai és tegnapi fájlok bekerülhetnek a zip-be, de a tárhelyről még nem
   törölhetők. Így a friss szállítólevél megőrzése és mentése nem akad el. */
const ARCHIVE_KEY_V119 = 'archivedFilesV119';

function archivedMapV119(){
  try { return JSON.parse(localStorage.getItem(ARCHIVE_KEY_V119) || '{}') || {}; }
  catch(error){ return {}; }
}
function markArchivedV119(files){
  const terkep = archivedMapV119();
  const mikor = new Date().toISOString();
  for (const file of files) terkep[String(file.id)] = mikor;
  try { localStorage.setItem(ARCHIVE_KEY_V119, JSON.stringify(terkep)); }
  catch(error){ console.warn('[V119] az archiválás jelölése', error); }
  return mikor;
}

/* Törléshez a mai és tegnapi fájlok még várakoznak. */
function purgeEligibleV122(file){
  const nap = String(file.created_at || '').slice(0, 10);
  if (!nap) return false;
  const ma = typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10);
  const tegnap = new Date(ma + 'T12:00:00'); tegnap.setDate(tegnap.getDate() - 1);
  return nap < tegnap.toISOString().slice(0, 10);
}

function humanSizeV119(bytes){
  const mb = (+bytes || 0) / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round((+bytes || 0) / 1024))} kB`;
}

/* V123 – a ZIP-ben minden szállítólevél közvetlenül a gyökérbe kerül.
   Az azonos rendelés/nap/kiterjesztés ütközéseit sorszámmal oldjuk fel,
   hogy egyetlen feltöltés se írja felül a másikat. */
function archiveFileNameV123(file, order, usedNames){
  const orderNo = String(order?.orderNo || '').trim();
  const orderPart = orderNo.replace(/[^\w.-]+/g, '_') ||
    `rendeles_${String(file?.order_id || 'ismeretlen').replace(/[^\w.-]+/g, '_')}`;
  const uploadDate = String(file?.created_at || '').slice(0, 10).replace(/-/g, '') || 'datum_nelkul';
  const originalName = String(file?.file_name || '');
  const extensionMatch = originalName.match(/(\.[A-Za-z0-9]{1,10})$/);
  const mimeExtensions = {
    'image/jpeg': '.jpeg', 'image/jpg': '.jpg', 'image/png': '.png',
    'image/webp': '.webp', 'application/pdf': '.pdf'
  };
  const extension = (extensionMatch?.[1] || mimeExtensions[String(file?.mime_type || '').toLowerCase()] || '.bin').toLowerCase();
  const base = `${orderPart}_${uploadDate}`;
  let name = `${base}${extension}`;
  let suffix = 2;
  const taken = usedNames || new Set();
  while (taken.has(name.toLowerCase())) name = `${base}_${suffix++}${extension}`;
  taken.add(name.toLowerCase());
  return name;
}

function bindArchiveButtonsV119(){
  const arch=$('#v119Archive'), purge=$('#v119Purge'), refresh=$('#v119ArchiveRefresh');
  if(arch&&arch.dataset.v119!=='1'){ arch.dataset.v119='1'; arch.onclick=runArchiveV119; }
  if(purge&&purge.dataset.v119!=='1'){ purge.dataset.v119='1'; purge.onclick=runPurgeV119; }
  if(refresh&&refresh.dataset.v122!=='1'){
    refresh.dataset.v122='1';
    refresh.onclick=async()=>{
      refresh.disabled=true;refresh.textContent='Frissítés…';
      try{await renderArchiveSummaryV119();}
      finally{refresh.disabled=false;refresh.textContent='Összesítés frissítése';}
    };
  }
}
window.bindArchiveButtonsV119=bindArchiveButtonsV119;

/* ===== V144 – AZ ARCHIVÁLÁS CSAK A SZÁLLÍTÓLEVELEKRE VONATKOZIK =========

   A delivery_report_files táblában két különböző dolog van: a sofőrök által
   feltöltött szállítólevelek (ezek a Mentett fotókban látszanak), és az
   Outlook-importból származó levélmellékletek (a sofőr Csatolmány gombja
   mögött). Az archiválás eddig MINDKETTŐT kezelte – a „Archiváltak törlése”
   a levélmellékleteket is törölte a tárhelyről, és a sofőr utána nem tudta
   megnyitni a megrendelést. Most ugyanaz a szabály érvényes, mint a Mentett
   fotók ablakban: kimarad, aminek a bejegyzése „Outlook forrás”, és amit a
   fuvar levélmellékletként tart nyilván. Ha a levélmellékletek nem
   azonosíthatók (hálózati hiba), az archiválás NEM indul el. */
async function deliveryNoteFilesV144(){
  const mind=(await window.V44Online.listAllDeliveryFiles())||[];
  if(typeof window.V44Online.fetchSourceReportIdsV144!=='function')throw new Error('a levélmellékletek nem azonosíthatók');
  const forras=await window.V44Online.fetchSourceReportIdsV144();
  for(const o of state.orders||[])for(const id of o.sourceMailReportIdsV135||[])forras.add(String(id));
  const levelMelleklet=f=>forras.has(String(f.report_id||''));
  return{notes:mind.filter(f=>!levelMelleklet(f)),sources:mind.filter(levelMelleklet)};
}
window.deliveryNoteFilesV144=deliveryNoteFilesV144;
/* A szállítólevél szöveges megjegyzése a tartalomjegyzékbe. */
function csvCellV144(v){return `"${String(v??'').replace(/[\r\n]+/g,' ').replace(/"/g,'""')}"`}
async function reportNotesForV144(files){
  const ids=[...new Set(files.map(f=>String(f.report_id||'')).filter(Boolean))];
  const map=new Map();
  for(const o of state.orders||[])for(const r of o.deliveryReports||[])if(r?.id&&r.note)map.set(String(r.id),String(r.note));
  const hianyzik=ids.filter(id=>!map.has(id));
  if(hianyzik.length&&window.V44Online?.fetchReportNotesV133){
    try{for(const [id,row] of await window.V44Online.fetchReportNotesV133(hianyzik))if(row?.note)map.set(String(id),String(row.note))}
    catch(error){console.warn('[V144] megjegyzések',error)}
  }
  return map;
}

async function renderArchiveSummaryV119(){
  bindArchiveButtonsV119();
  const host = $('#v119Summary'); if (!host) return;
  if (!window.V44Online?.listAllDeliveryFiles) { host.textContent = 'Nincs online kapcsolat.'; return; }
  try {
    const { notes: mind, sources } = await deliveryNoteFilesV144();
    const terkep = archivedMapV119();
    const archivalhato = mind.filter(f => !terkep[String(f.id)]);
    const archivalt = mind.filter(f => terkep[String(f.id)]);
    const varakozik = archivalt.filter(f => !purgeEligibleV122(f));
    const torolheto = archivalt.filter(purgeEligibleV122);
    const meret = lista => lista.reduce((sum, f) => sum + (+f.file_size || 0), 0);
    host.innerHTML = `
      <div class="v119-row"><span>Összes szállítólevél</span><b>${mind.length} fájl · ${humanSizeV119(meret(mind))}</b></div>
      <div class="v119-row"><span>Archiválásra vár</span><b>${archivalhato.length} fájl · ${humanSizeV119(meret(archivalhato))}</b></div>
      <div class="v119-row"><span>Archiválva, várakozik törlésre</span><b>${varakozik.length} fájl · ${humanSizeV119(meret(varakozik))}</b></div>
      <div class="v119-row"><span>Archiválva, törölhető</span><b>${torolheto.length} fájl · ${humanSizeV119(meret(torolheto))}</b></div>
      <div class="v119-row v144-info"><span>Levélmellékletek (nem archiválódnak, a sofőr Csatolmány gombjához kellenek)</span><b>${sources.length} fájl · ${humanSizeV119(meret(sources))}</b></div>`;
    const archGomb = $('#v119Archive'), purgeGomb = $('#v119Purge');
    if (archGomb) { archGomb.disabled = !archivalhato.length; archGomb.textContent = archivalhato.length ? `Archiválás (${archivalhato.length})` : 'Nincs mit archiválni'; }
    if (purgeGomb) { purgeGomb.disabled = !torolheto.length; purgeGomb.textContent = torolheto.length ? `Archiváltak törlése (${torolheto.length})` : 'Nincs archivált fájl'; }
  } catch (error) {
    host.textContent = `Az összesítés nem tölthető be: ${error.message}`;
  }
}

async function runArchiveV119(){
  const host = $('#v119Progress'); if (!host) return;
  if (typeof JSZip === 'undefined') return alert('A zip-készítő nem töltődött be. Frissítsd az oldalt internetkapcsolattal.');
  host.classList.remove('hidden');
  host.textContent = 'Fájlok összegyűjtése…';
  try {
    const { notes: mind } = await deliveryNoteFilesV144();
    const terkep = archivedMapV119();
    const lista = mind.filter(f => !terkep[String(f.id)]);
    if (!lista.length) { host.textContent = 'Nincs archiválandó fájl.'; return; }

    const zip = new JSZip();
    const megjegyzesek = await reportNotesForV144(lista);
    const sorok = ['rendelés;archív fájlnév;eredeti fájlnév;feltöltve;méret;sofőr megjegyzése'];
    const hasznaltFajlnevek = new Set();
    let kesz = 0, sikertelen = 0;

    /* V120 – GYORSABB ARCHIVÁLÁS

       A korábbi változat fájlonként KÉT lekérdezést indított a szerverhez
       (az elsőt el is dobta), majd egyesével töltött le. 285 fájlnál ez 855
       kérés egymás után – több perc.

       Most fuvaronként EGY lekérdezés fut (az úgyis az adott fuvar összes
       fájljának hivatkozását visszaadja), a letöltések pedig hatosával,
       párhuzamosan. Ugyanaz az eredmény, töredék idő alatt. */
    const fuvarSzerint = new Map();
    for (const file of lista) {
      const kulcs = String(file.order_id);
      if (!fuvarSzerint.has(kulcs)) fuvarSzerint.set(kulcs, []);
      fuvarSzerint.get(kulcs).push(file);
    }

    host.textContent = `Hivatkozások lekérése: 0 / ${fuvarSzerint.size} fuvar…`;
    const hivatkozas = new Map();
    let fuvarKesz = 0;
    for (const [orderId] of fuvarSzerint) {
      try {
        for (const sor of (await window.V44Online.listDeliveryFiles(orderId)) || []) {
          if (sor?.url) hivatkozas.set(String(sor.id), sor.url);
        }
      } catch (error) {
        console.warn('[V120] a fuvar hivatkozásai nem jöttek le', orderId, error);
      }
      host.textContent = `Hivatkozások lekérése: ${++fuvarKesz} / ${fuvarSzerint.size} fuvar…`;
    }

    const egyFajl = async file => {
      const url = hivatkozas.get(String(file.id));
      if (!url) throw new Error('nincs letöltési hivatkozás');
      const valasz = await fetch(url);
      if (!valasz.ok) throw new Error('letöltési hiba');
      const adat = await valasz.arrayBuffer();
      const fuvar = (state.orders || []).find(o => String(o.id) === String(file.order_id));
      const nev = archiveFileNameV123(file, fuvar, hasznaltFajlnevek);
      zip.file(nev, adat);
      sorok.push([fuvar?.orderNo || '', nev, file.file_name || '', String(file.created_at || '').slice(0, 16), file.file_size || 0, megjegyzesek.get(String(file.report_id || '')) || ''].map(csvCellV144).join(';'));
      file.__archived = true;
    };

    const ADAG = 6;
    for (let i = 0; i < lista.length; i += ADAG) {
      const adag = lista.slice(i, i + ADAG);
      await Promise.all(adag.map(async file => {
        try { await egyFajl(file); kesz++; }
        catch (error) { sikertelen++; console.warn('[V120] a fájl nem került a zip-be', file.file_name, error); }
      }));
      host.textContent = `Archiválás: ${kesz + sikertelen} / ${lista.length}` + (sikertelen ? ` · ${sikertelen} sikertelen` : '');
    }

    if (!kesz) { host.textContent = 'Egyetlen fájlt sem sikerült letölteni. A törlés nem indul el.'; return; }

    zip.file('tartalom.csv', sorok.join('\n'));
    host.textContent = 'Zip összeállítása…';
    const blob = await zip.generateAsync({ type: 'blob' });
    const nap = (typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `szallitolevelek_${nap}.zip`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);

    /* CSAK azt jelöljük archiváltnak, ami tényleg bekerült a zip-be. */
    markArchivedV119(lista.filter(f => f.__archived));
    host.textContent = `Kész: ${kesz} fájl a zip-ben${sikertelen ? `, ${sikertelen} kimaradt` : ''}. Nézd meg a letöltött fájlt, mielőtt törölsz.`;
    renderArchiveSummaryV119();
  } catch (error) {
    host.textContent = `Az archiválás megszakadt: ${error.message}`;
  }
}

async function runPurgeV119(){
  const host = $('#v119Progress'); if (!host) return;
  try {
    /* V144: csak szállítólevél törölhető – levélmelléklet akkor sem, ha egy
       korábbi archiválás „archiváltnak” jelölte. */
    const { notes: mind } = await deliveryNoteFilesV144();
    const terkep = archivedMapV119();
    const lista = mind.filter(f => terkep[String(f.id)] && purgeEligibleV122(f));
    if (!lista.length) return alert('Nincs archivált fájl, amit törölni lehetne.');

    const meret = lista.reduce((sum, f) => sum + (+f.file_size || 0), 0);
    const valasz = prompt(`${lista.length} archivált fájl törlése a tárhelyről (${humanSizeV119(meret)}).\n\n` +
      'Ez végleges. Megerősítésül írd be a fájlok számát:');
    if (String(valasz || '').trim() !== String(lista.length)) return alert('A törlés nem indult el.');

    host.classList.remove('hidden');
    const eredmeny = await window.V44Online.deleteDeliveryFiles(lista, allapot => {
      host.textContent = `Törlés: ${allapot.kesz} / ${allapot.osszes} · felszabadítva ${humanSizeV119(allapot.felszabadult)}`;
    });
    /* A sikeresen töröltek kikerülnek a nyilvántartásból is. */
    const maradt = archivedMapV119();
    const toroltek = lista.filter(file => !eredmeny.hibas.some(h => h.file === (file.file_name || file.storage_path)));
    for (const file of toroltek) delete maradt[String(file.id)];
    localStorage.setItem(ARCHIVE_KEY_V119, JSON.stringify(maradt));
    /* V133: a fuvarok jelölése megmarad, „archiválva” felirattal. */
    try { await window.markArchivedReportsV133?.(toroltek); }
    catch (error) { console.warn('[V133] az archivált jelölés', error); }

    host.textContent = `Kész: ${eredmeny.kesz} fájl törölve, ${humanSizeV119(eredmeny.felszabadult)} szabadult fel` +
      (eredmeny.hibas.length ? `, ${eredmeny.hibas.length} sikertelen` : '') + '.';
    renderArchiveSummaryV119();
  } catch (error) {
    host.textContent = `A törlés megszakadt: ${error.message}`;
  }
}

window.renderArchiveSummaryV119 = renderArchiveSummaryV119;
window.runArchiveV119 = runArchiveV119;
window.runPurgeV119 = runPurgeV119;

/* ===== V117 – AZ ÜZENET A RENDELÉSHEZ TARTOZIK, NEM A BUBORÉKHOZ ====

   Egy buborékban több rendelés is lehet ugyanattól a felrakótól, ugyanarra
   a lerakóra. A sofőri felületen minden rendelés KÜLÖN sor, saját gombbal –
   ő tehát arra a rendelésre ír. Az admin buborékon viszont egyetlen gomb
   volt, és az a csoport ELSŐ rendelésének szálát nyitotta meg. Ha a sofőr a
   másodikhoz írt, az admin üres szálat látott.

   Mostantól: egy rendelésnél egyből nyílik a szál, többnél választóablak
   jön, ahol látszik, melyik rendelésre hány üzenet érkezett, és hol van
   olvasatlan. */
function openThreadGroupV117(idsCsv){
  const ids=String(idsCsv||'').split(',').map(id=>id.trim()).filter(Boolean);
  const orders=ids.map(id=>(state.orders||[]).find(o=>String(o.id)===id)).filter(Boolean);
  if(!orders.length)return;
  if(orders.length===1)return openThreadV115(orders[0].id);

  const dialog=$('#threadPickDialog');
  if(!dialog||typeof dialog.showModal!=='function')return openThreadV115(orders[0].id);

  /* Elöl az olvasatlan üzenetes rendelések – azokat keresed. */
  const rendezett=orders.slice().sort((a,b)=>
    (threadHasUnreadV115(b)?1:0)-(threadHasUnreadV115(a)?1:0));

  $('#threadPickLead').textContent=
    `${orders[0].pickupName||'A felrakó'} · ${orders.length} rendelés. Válaszd ki, melyikhez írsz vagy melyiket nézed meg.`;
  $('#threadPickList').innerHTML=rendezett.map(order=>{
    const db=(orderThreadV115(order)||[]).length;
    const uj=threadHasUnreadV115(order);
    return `<button type="button" class="v117-pick-row${uj?' has-unread':''}"
      onclick="pickThreadOrderV117('${esc(order.id)}')">
      <span class="v117-pick-main"><b>${esc((typeof orderLabelV145==='function'?orderLabelV145(order):(order?.orderNo||''))||'Rendelésszám nélkül')}</b>
        <small>${esc(order.projectName||order.dropAddress||'Egyedi úticél')} · ${(order.items||[]).length} tétel</small></span>
      <span class="v117-pick-badge">${db?`${db} üzenet`:'nincs üzenet'}${uj?' · <b>új</b>':''}</span></button>`;
  }).join('');
  dialog.showModal();
}

function pickThreadOrderV117(orderId){
  $('#threadPickDialog')?.close();
  openThreadV115(orderId);
}

/* A buborék gombjához: a csoport összes üzenete, és van-e olvasatlan. */
function groupThreadCountV117(orders){
  return (orders||[]).reduce((sum,order)=>sum+(orderThreadV115(order)||[]).length,0);
}
function groupThreadUnreadV117(orders){
  return (orders||[]).some(order=>threadHasUnreadV115(order));
}

window.openThreadGroupV117=openThreadGroupV117;
window.pickThreadOrderV117=pickThreadOrderV117;
window.groupThreadCountV117=groupThreadCountV117;
window.groupThreadUnreadV117=groupThreadUnreadV117;

/* V116 – AZ ÜZENET A SOFŐRTŐL IS FELJUT

   A sofőr mentése egy szerveroldali eljáráson megy át (sync_own_orders),
   ami biztonsági okból CSAK bizonyos mezőket enged át: a tételeket, a
   hátralékot és a fotókat. Az üzenetszál új mező, ezért a szerver eldobta –
   az adminhoz sosem ért el. Fordítva működött, mert az admin a teljes
   fuvart írja.

   Ezért az üzenet küldése és törlése után a fuvar TELJES tartalmát is
   felküldjük az erre való eljárással. Ha az nem érhető el, a helyi mentés
   akkor is megmarad, és a következő teljes szinkronnal próbálkozik újra. */
async function pushOrderPayloadV116(order){
  /* V117: a feltöltést a mentés utáni szinkron intézi, mert a korábbi
     azonnali feltöltést a 900 ezredmásodperces késleltetett mentés
     felülírta. Itt már csak visszajelzünk, ha baj van. */
  if(!order)return;
  const profil=window.V44Online?.getProfile?.();
  if(!profil||String(profil.role||'')==='admin')return;
  setTimeout(async()=>{
    try{ if(window.directOrderWriteV132) await window.directOrderWriteV132(order); else await window.V44Online?.updateOwnOrder?.(order); }
    catch(error){
      try{ await window.V44Online?.syncOrderThread?.(order); }
      catch(masodik){
        console.warn('[V117] az üzenet feltöltése nem sikerült', masodik);
        alert('Az üzenet a telefonon elmentődött, de a szerverre még nem jutott fel. Ellenőrizd a kapcsolatot.');
      }
    }
  }, 1500);
}
window.pushOrderPayloadV116=pushOrderPayloadV116;

/* A beszélgetés ablaka. Ugyanaz az admin és a sofőri felületen – a
   különbség csak annyi, hogy ki írhat bele. */
let threadOrderIdV115 = '';

function threadCanWriteV115(order){
  if(!order)return false;
  const profil=window.V44Online?.getProfile?.();
  if(String(profil?.role||'')==='admin')return true;
  if(!profil)return true;            // belépés nélküli (helyi) használat: admin
  // sofőrnél a mai nap szabálya dönt, ugyanaz, mint a tételeknél
  if(typeof window.canEditOrder==='function')return window.canEditOrder(order.id);
  return true;
}

function threadWhoAmIV115(){
  const profil=window.V44Online?.getProfile?.();
  if(!profil)return { role:'admin', by:'diszpécser' };
  const admin=String(profil.role||'')==='admin';
  return { role:admin?'admin':'driver',
           by:profil.full_name||profil.driver_key||profil.email||(admin?'diszpécser':'sofőr') };
}

function renderThreadV115(){
  const order=(state.orders||[]).find(x=>String(x.id)===String(threadOrderIdV115));
  const lista=$('#threadList'); if(!order||!lista)return;
  const en=threadWhoAmIV115();
  const irhat=threadCanWriteV115(order);
  const szal=orderThreadV115(order);

  lista.innerHTML=szal.length?szal.map(m=>{
    const sajat=m.role===en.role;
    const torolheto=sajat&&irhat;
    const mikor=String(m.at||'').slice(0,16).replace('T',' ');
    return `<article class="v115-msg ${m.role==='driver'?'from-driver':'from-admin'}">
      <header><b>${esc(m.by||'')}</b><small>${esc(mikor)}</small>
        ${torolheto?`<button type="button" class="v115-del" title="Törlés" onclick="deleteThreadMessageV115('${esc(m.id)}')">×</button>`:''}
      </header><p>${esc(m.text)}</p></article>`;
  }).join(''):'<div class="v115-empty">Még nincs üzenet ennél a fuvarnál.</div>';

  $('#threadComposer').classList.toggle('hidden',!irhat);
  const zar=$('#threadLocked');
  zar.classList.toggle('hidden',irhat);
  if(!irhat)zar.textContent='Ehhez a fuvarhoz már nem írhatsz – csak az aktuális munkanap szerkeszthető.';
  lista.scrollTop=lista.scrollHeight;
}

function openThreadV115(orderId){
  const order=(state.orders||[]).find(x=>String(x.id)===String(orderId));
  if(!order)return;
  threadOrderIdV115=String(order.id);
  $('#threadTitle').textContent=`${(typeof orderLabelV145==='function'?orderLabelV145(order):(order?.orderNo||''))||'Fuvar'} · üzenetek`;
  $('#threadInput').value='';
  $('#threadSend').onclick=sendThreadMessageV115;
  renderThreadV115();
  markThreadReadV115(order);        // megnyitás = elolvastam
  $('#threadDialog').showModal();
  if(typeof render==='function')setTimeout(render,0);
}

function sendThreadMessageV115(){
  const order=(state.orders||[]).find(x=>String(x.id)===String(threadOrderIdV115));
  const mezo=$('#threadInput');
  if(!order||!mezo)return;
  if(!threadCanWriteV115(order))return alert('Ehhez a fuvarhoz már nem írhatsz.');
  const en=threadWhoAmIV115();
  if(!addThreadMessageV115(order,mezo.value,en.role,en.by))return;
  mezo.value='';
  save();
  pushOrderPayloadV116(order);
  renderThreadV115();
  if(typeof render==='function')render();
}

function deleteThreadMessageV115(messageId){
  const order=(state.orders||[]).find(x=>String(x.id)===String(threadOrderIdV115));
  if(!order)return;
  if(!threadCanWriteV115(order))return alert('Ezt az üzenetet már nem törölheted.');
  const uzenet=orderThreadV115(order).find(m=>String(m.id)===String(messageId));
  const en=threadWhoAmIV115();
  if(!uzenet||uzenet.role!==en.role)return alert('Csak a saját üzenetedet törölheted.');
  if(!confirm('Törlöd ezt az üzenetet?'))return;
  order.threadDeletedV115=[...new Set([...(order.threadDeletedV115||[]),String(messageId)])];
  removeThreadMessageV115(order,messageId);
  save();
  pushOrderPayloadV116(order);
  renderThreadV115();
  if(typeof render==='function')render();
}

window.openThreadV115=openThreadV115;
window.deleteThreadMessageV115=deleteThreadMessageV115;

/* ===== V110 – CSATOLMÁNY A FUVAR ŰRLAPJÁN ===========================

   Eddig csak az Outlook importon át kerülhetett melléklet a fuvarhoz. Ha
   kézzel vettél fel egy fuvart – például egy feladatot, amihez nincs
   rendelés –, a kérést csak a megjegyzésbe lehetett beírni.

   Mostantól a fuvar űrlapján behúzható a levél (.msg) vagy maga a bizonylat
   (PDF, Word, Excel). A fájl a fuvarhoz mentődik, és a sofőr ugyanazzal a
   Csatolmány gombbal nyitja meg, mint az importáltaknál – kapcsolat nélkül
   is, mert a bájtok a készüléken vannak.

   Új fuvarnál a fájl a mentésig várakozik, mert addig nincs azonosító. */
let orderAttachPendingV110 = [];

function orderAttachTypeV110(nev){
  const n = String(nev || '').toLowerCase();
  if (n.endsWith('.pdf')) return 'application/pdf';
  if (n.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (n.endsWith('.doc')) return 'application/msword';
  if (n.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (n.endsWith('.xls') || n.endsWith('.xlsm')) return 'application/vnd.ms-excel';
  if (n.endsWith('.csv')) return 'text/csv';
  if (n.endsWith('.msg')) return 'application/vnd.ms-outlook';
  return 'application/octet-stream';
}

async function renderOrderAttachListV110(orderId){
  const host = $('#orderAttachList'); if (!host) return;
  const mentett = orderId && window.mailAttachmentsV108 ? await window.mailAttachmentsV108(String(orderId)) : [];
  const sorok = [
    ...mentett.map(rekord => ({ nev: rekord.name, jel: 'mentve' })),
    ...orderAttachPendingV110.map(file => ({ nev: file.name, jel: 'mentés után kerül fel' }))
  ];
  host.innerHTML = sorok.length
    ? sorok.map(sor => `<div class="v110-attach-row"><span>📎 ${esc(sor.nev)}</span><small>${esc(sor.jel)}</small></div>`).join('')
    : '<div class="v110-attach-empty">Nincs csatolmány.</div>';
}

async function addOrderAttachmentsV110(fileList, orderId){
  const fajlok = [...(fileList || [])].filter(file => file && file.size);
  if (!fajlok.length) return;
  const tulNagy = fajlok.filter(file => file.size > 12 * 1024 * 1024);
  if (tulNagy.length) alert(`Ez a fájl túl nagy (12 MB a határ): ${tulNagy.map(f => f.name).join(', ')}`);
  const jok = fajlok.filter(file => file.size <= 12 * 1024 * 1024);
  if (!jok.length) return;

  if (!orderId) { orderAttachPendingV110.push(...jok); return renderOrderAttachListV110(''); }
  await saveOrderAttachmentFilesV110(orderId, jok);
  await renderOrderAttachListV110(orderId);
}

async function saveOrderAttachmentFilesV110(orderId, fajlok){
  const csomag = [];
  for (const file of fajlok) {
    try {
      csomag.push({ name: file.name, type: file.type || orderAttachTypeV110(file.name),
        bytes: new Uint8Array(await file.arrayBuffer()) });
    } catch (error) { console.warn('[V110] a fájl nem olvasható', file.name, error); }
  }
  if (!csomag.length) return;
  /* A fuvaron jelöljük, hogy van csatolmánya – a Csatolmány gomb eddig csak
     az Outlook importból érkezett fuvaroknál jelent meg. */
  const fuvar = (state.orders || []).find(order => String(order.id) === String(orderId));
  if (fuvar) {
    fuvar.hasManualAttachV110 = true;
    fuvar.manualAttachNamesV110 = [...new Set([...(fuvar.manualAttachNamesV110 || []), ...csomag.map(f => f.name)])];
    if (typeof save === 'function') save(false);
  }
  try { await window.saveMailAttachmentsV108?.(String(orderId), csomag); }
  catch (error) { console.warn('[V110] a csatolmány mentése', error); alert('A csatolmány mentése nem sikerült.'); }
}

/* A mentés után kapott azonosítóhoz tesszük a várakozó fájlokat. */
async function flushOrderAttachmentsV110(orderId){
  if (!orderId || !orderAttachPendingV110.length) return;
  const varakozo = orderAttachPendingV110.slice();
  orderAttachPendingV110 = [];
  await saveOrderAttachmentFilesV110(orderId, varakozo);
}

function bindOrderAttachV110(){
  const drop = $('#orderAttachDrop'), input = $('#orderAttachInput');
  if (!drop || !input || drop.dataset.v110 === '1') return;
  drop.dataset.v110 = '1';
  const aktualisId = () => $('#orderId')?.value || '';
  drop.onclick = () => input.click();
  drop.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); } };
  input.onchange = () => { addOrderAttachmentsV110(input.files, aktualisId()); input.value = ''; };
  drop.ondragover = event => { event.preventDefault(); drop.classList.add('dragover'); };
  drop.ondragleave = () => drop.classList.remove('dragover');
  drop.ondrop = event => {
    event.preventDefault(); drop.classList.remove('dragover');
    addOrderAttachmentsV110(event.dataTransfer?.files, aktualisId());
  };
}
window.bindOrderAttachV110 = bindOrderAttachV110;
window.renderOrderAttachListV110 = renderOrderAttachListV110;
window.flushOrderAttachmentsV110 = flushOrderAttachmentsV110;

function nextWorkdayOrdersV109(ids){
  return String(ids||'').split(',').map(id=>id.trim()).filter(Boolean)
    .map(id=>(state.orders||[]).find(order=>String(order.id)===id)).filter(Boolean);
}

function performNextDayMoveV109(orders){
  if(!orders.length)return;
  let mozgatott=0;
  for(const order of orders){
    const celnap=shiftWorkday(order.scheduleDate||selectedDate(),1);
    const utolso=(state.orders||[])
      .filter(item=>item.scheduleDate===celnap&&item.vehicleId===order.vehicleId)
      .reduce((max,item)=>Math.max(max,+item.sequence||0),0);
    order.scheduleDate=celnap;
    order.sequence=utolso+1;
    mozgatott++;
  }
  save();
  const celnap=orders[0].scheduleDate;
  alert(mozgatott===1
    ? `A fuvar átkerült a(z) ${celnap} napra, ugyanahhoz a sofőrhöz.`
    : `${mozgatott} fuvar átkerült a(z) ${celnap} napra, ugyanahhoz a sofőrhöz.`);
}

function moveToNextWorkdayV109(ids){
  const orders=nextWorkdayOrdersV109(ids);
  if(!orders.length)return alert('A fuvar nem található.');

  // egyetlen rendelés: nincs mit választani
  if(orders.length===1){
    const celnap=shiftWorkday(orders[0].scheduleDate||selectedDate(),1);
    if(!confirm(`${orders[0].orderNo||'A fuvar'} áthelyezése erre a napra: ${celnap}?`))return;
    return performNextDayMoveV109(orders);
  }

  // több rendelés egy buborékban: kérdezzük meg, melyiket
  const dialog=$('#nextDayDialog');
  /* V110: ha a választóablak bármiért nem érhető el, NE történjen semmi
     némán – ilyenkor is megkérdezzük, csak egyszerűbb formában. Korábban a
     gomb ilyenkor hatástalan volt, és úgy tűnt, mintha nem is működne. */
  if(!dialog||typeof dialog.showModal!=='function'){
    const celnapR=shiftWorkday(orders[0].scheduleDate||selectedDate(),1);
    const lista=orders.map(order=>order.orderNo||'(szám nélkül)').join(', ');
    if(!confirm(`${orders.length} rendelés tartozik ehhez a felrakóhoz:\n${lista}\n\nMindet áthelyezzük erre a napra: ${celnapR}?`))return;
    return performNextDayMoveV109(orders);
  }
  const celnap=shiftWorkday(orders[0].scheduleDate||selectedDate(),1);
  $('#nextDayLead').textContent=`${orders[0].pickupName||'A felrakó'} · ${orders.length} rendelés. Jelöld ki, melyik kerüljön át ${celnap} napra.`;
  $('#nextDayList').innerHTML=orders.map(order=>`<label class="v109-row">
    <input type="checkbox" value="${esc(order.id)}" checked>
    <span><b>${esc((typeof orderLabelV145==='function'?orderLabelV145(order):(order?.orderNo||''))||'Rendelésszám nélkül')}</b>
      <small>${esc(order.projectName||'Egyedi úticél')} · ${(order.items||[]).length} tétel</small></span></label>`).join('');
  /* V110: kijelölő gombok – ha mindet át kell vinni, egy kattintás. A
     számláló mindig mutatja, hány rendelés van kijelölve. */
  const szamlalo=()=>{
    const db=$$('#nextDayList input:checked').length;
    const cimke=$('#nextDayCount');
    if(cimke)cimke.textContent=`${db} / ${orders.length} kijelölve`;
    const gomb=$('#nextDayConfirm');
    if(gomb)gomb.disabled=!db;
  };
  const mind=jelolt=>{ for(const mezo of $$('#nextDayList input'))mezo.checked=jelolt; szamlalo(); };
  if($('#nextDayAll'))$('#nextDayAll').onclick=()=>mind(true);
  if($('#nextDayNone'))$('#nextDayNone').onclick=()=>mind(false);
  for(const mezo of $$('#nextDayList input'))mezo.onchange=szamlalo;
  szamlalo();
  $('#nextDayConfirm').onclick=()=>{
    const jelolt=[...$$('#nextDayList input:checked')].map(mezo=>mezo.value);
    if(!jelolt.length)return alert('Jelölj ki legalább egy rendelést.');
    dialog.close();
    performNextDayMoveV109(orders.filter(order=>jelolt.includes(String(order.id))));
  };
  dialog.showModal();
}
window.moveToNextWorkdayV109=moveToNextWorkdayV109;

function openCamera(id){const o=state.orders.find(x=>x.id===id);if(!o)return;window.V69DeliveryCamera?.reset();window.markUserCommentRead?.(id);$('#cameraOrderId').value=id;$('#cameraTitle').textContent=`${(typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||''))} · Szállítólevél`;$('#cameraPreview').innerHTML='';$('#cameraNote').value='';$('#cameraInput').value='';$('#cameraDialog').showModal()}
window.openCamera=openCamera;$('#chooseCameraFile').onclick=()=>$('#cameraInput').click();$('#cameraInput').onchange=e=>{$('#cameraPreview').innerHTML=[...e.target.files].map(f=>`<img src="${URL.createObjectURL(f)}">`).join('')};$('#cameraForm').onsubmit=e=>{e.preventDefault();const o=state.orders.find(x=>x.id===$('#cameraOrderId').value);o.deliveryReports=o.deliveryReports||[];o.deliveryReports.push({at:new Date().toISOString(),note:$('#cameraNote').value,photoCount:(window.V69DeliveryCamera?.files()||[...$('#cameraInput').files]).length,hasAudio:!!audioBlob});$('#cameraDialog').close();save();alert('A fotó és megjegyzés helyben rögzítve.')};
function editVehicle(id){const v=state.vehicles.find(x=>x.id===id)||{};
  /* V99: ÚJ járműnél a napra szólás az alapértelmezés – a három alapautó
     állandó, minden újabb pedig jellemzően alkalmi. Meglévő jármű
     szerkesztésekor a saját beállítása marad. */
  if($('#vehicleDayOnly')){$('#vehicleDayOnly').checked=v.id?!!String(v.dayOnly||'').trim():true;}
  if($('#vehicleDayOnlyDate')){$('#vehicleDayOnlyDate').textContent=String(v.dayOnly||'').trim()||selectedDate();}
$('#vehicleTitle').textContent=v.id?'Jármű szerkesztése':'Új jármű';$('#editVehicleId').value=v.id||'';$('#driverName').value=v.driverName||'';$('#vehicleName').value=v.name||'';$('#vehicleType').innerHTML=VEHICLE_TYPES.map(t=>option(t,t,v.type)).join('');$('#homeCity').value=v.homeCity||'';$('#vehicleActive').checked=v.active!==false;$('#vehicleDialog').showModal()}
window.editVehicle=editVehicle;$('#vehicleForm').onsubmit=e=>{e.preventDefault();const id=$('#editVehicleId').value,v={id:id||uid(),driverName:$('#driverName').value,name:$('#vehicleName').value,type:$('#vehicleType').value,homeCity:$('#homeCity').value,active:$('#vehicleActive').checked,dayOnly:$('#vehicleDayOnly')?.checked?selectedDate():''};const i=state.vehicles.findIndex(x=>x.id===id);if(i>=0)state.vehicles[i]=v;else state.vehicles.push(v);$('#vehicleDialog').close();save()}
function masterFields(){if(masterType==='projects')return[['name','Projekt neve'],['address','Cím'],['defaultRecipientId','Alap átvevő'],['notifyRecipientIds','Értesítendők']];if(masterType==='suppliers')return[['name','Cégnév'],['site','Telephely'],['address','Cím'],['pickupNote','Felrakói megjegyzés'],['isCentral','Központi telephely']];return[['project','Projekt'],['name','Átvevő neve'],['phone','Telefon'],['email','E-mail']]}
function openMaster(x={}){$('#masterTitle').textContent=x.id?'Szerkesztés':'Új adat';$('#editMasterId').value=x.id||'';$('#masterFields').innerHTML=masterFields().map(([k,l])=>{if(masterType==='recipients'&&k==='project'&&typeof window.v164RecipientProjectsHtml==='function')return window.v164RecipientProjectsHtml(x);if(k==='notifyRecipientIds')return typeof window.v164NotifyFieldHtml==='function'?window.v164NotifyFieldHtml(x[k],l,x):'';if(k==='defaultRecipientId')return`<label>${l}<select data-mf="${k}"><option value="">Nincs</option>${state.recipients.map(r=>option(r.id,`${r.name} · ${r.project}`,x[k])).join('')}</select></label>`;if(k==='isCentral')return`<label class="check"><input data-mf="${k}" type="checkbox" ${x[k]?'checked':''}> ${l}</label>`;return`<label>${l}<input data-mf="${k}" value="${esc(x[k]||'')}"></label>`}).join('');$('#masterDialog').showModal()}
window.editMaster=id=>openMaster(state[masterType].find(x=>x.id===id));window.deleteMaster=id=>{if(confirm('Törlöd?')){state[masterType]=state[masterType].filter(x=>x.id!==id);save()}};
$('#masterForm').onsubmit=e=>{e.preventDefault();const id=$('#editMasterId').value,obj={id:id||uid(),active:true};$$('[data-mf]').forEach(x=>obj[x.dataset.mf]=x.type==='checkbox'?x.checked:x.value.trim());if(masterType==='suppliers'&&obj.isCentral)state.suppliers.filter(s=>norm(s.name)===norm(obj.name)).forEach(s=>s.isCentral=false);const i=state[masterType].findIndex(x=>x.id===id);if(i>=0)state[masterType][i]={...state[masterType][i],...obj};else state[masterType].push(obj);$('#masterDialog').close();save()}
function headerMap(headers){const normalized=headers.map(norm),find=names=>normalized.findIndex(h=>names.map(norm).includes(h)),findExact=name=>normalized.findIndex(h=>h===norm(name));const supplierName=findExact('Ügyfél/raktár név');const map={doc:find(['Bizonylatszám']),topic:findExact('Témaszám név'),code:find(['Termék kód','Termékkód']),product:find(['Termék név','Terméknév']),supplier:supplierName,qty:find(['Tétel mennyiség']),unit:find(['M.e.']),deadline:find(['Kért szállítási határidő']),note:find(['Megjegyzés']),itemNote:(()=>{let i=normalized.findIndex(h=>h.includes('tetel')&&h.includes('megjegy'));if(i<0)i=normalized.findIndex(h=>h.includes('termek')&&h.includes('megjegy'));return i})(),date:findExact('Dátum'),driver:find(['Sofőr','Gépkocsivezető','Járművezető'])};if(map.date<0&&headers.length>=2)map.date=headers.length-2;if(map.driver<0&&headers.length>=1)map.driver=headers.length-1;return map}
function similarity(a,b){a=norm(a);b=norm(b);if(a===b)return 1;const aw=a.split(' '),bw=b.split(' '),common=aw.filter(x=>bw.includes(x)).length;return common/Math.max(aw.length,bw.length)}
function projectMatch(topic){const alias=state.aliases.projects[norm(topic)];if(alias)return state.projects.find(p=>p.id===alias);const scores=state.projects.map(p=>({p,s:similarity(topic,p.name)})).sort((a,b)=>b.s-a.s);return scores[0]?.s>=.75&&(!scores[1]||scores[0].s-scores[1].s>.15)?scores[0].p:null}
function supplierMatch(name){const alias=state.aliases.suppliers[norm(name)];if(alias)return state.suppliers.find(s=>s.id===alias);const exact=state.suppliers.filter(s=>norm(s.name)===norm(name));if(exact.length===1)return exact[0];if(exact.length>1){const central=exact.filter(s=>s.isCentral);return central.length===1?central[0]:null}const companies=[...new Set(state.suppliers.map(s=>s.name))].filter(n=>norm(name).includes(norm(n))||norm(n).includes(norm(name)));if(companies.length!==1)return null;const matches=state.suppliers.filter(s=>norm(s.name)===norm(companies[0]));if(matches.length===1)return matches[0];const central=matches.filter(s=>s.isCentral);return central.length===1?central[0]:null}
async function readExcel(file){const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true}),ws=wb.Sheets[wb.SheetNames[0]],rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:''}),h=headerMap(rows[0].map(String));if(h.topic<0||h.supplier<0)return alert('Hiányzó kötelező SERPA oszlop: Témaszám név vagy Ügyfél/raktár név.');if(h.date<0||norm(rows[0][h.date])!=='datum')return alert('Nem található a SERPA Dátum oszlopa.');const g={};for(const r of rows.slice(1)){const date=dateVal(r[h.date]);if(!date)continue;const no=last5(r[h.doc]),topic=String(r[h.topic]||''),sup=String(r[h.supplier]||''),key=[date,no,topic,sup].join('|'),lr=longReason(r[h.product]);if(!g[key])g[key]={id:uid(),scheduleDate:date,vehicleId:'',sequence:999,orderNo:no,topicName:topic,pickupName:sup,pickupAddress:'',pickupNote:'',projectName:'',dropAddress:'',recipientName:'',recipientPhone:'',recipientEmail:'',requestedDeadline:dateVal(r[h.deadline]),note:h.note>=0?String(r[h.note]||''):'',items:[],longMaterialReason:''};if(lr)g[key].longMaterialReason=lr;g[key].items.push({code:String(r[h.code]||''),name:String(r[h.product]||''),qty:r[h.qty],unit:String(r[h.unit]||''),itemNote:h.itemNote>=0?String(r[h.itemNote]||''):'',longMaterial:!!lr,received:false});if(h.driver>=0&&norm(r[h.driver]).includes('martin'))g[key].markedMartin=true}importOrders=Object.values(g);importOrders.forEach(o=>{const p=projectMatch(o.topicName),s=supplierMatch(o.pickupName);if(p){o.projectId=p.id;o.projectName=p.name;o.dropAddress=p.address;const rec=state.recipients.find(r=>r.id===p.defaultRecipientId);if(rec){o.recipientId=rec.id;o.recipientName=rec.name;o.recipientPhone=rec.phone;o.recipientEmail=rec.email}}if(s){o.supplierId=s.id;o.pickupAddress=s.address||'';o.pickupNote=s.pickupNote||''}const dropSupplier=exactSupplierMaster(o.topicName);if(!p&&dropSupplier){o.projectName=o.topicName;o.dropAddress=dropSupplier.address||''}});const longCars=activeVehicles().filter(canCarryLong),martin=longCars.find(v=>norm(v.driverName).includes('martin'))||longCars[0];importOrders.forEach(o=>{if(o.markedMartin||o.longMaterialReason)o.vehicleId=martin?.id||''});$('#importPreview').textContent=`${importOrders.length} összesített rendelés. Bizonytalan/hiányos: ${importOrders.filter(needsReview).length}.`;$('#startReviewBtn').disabled=false}
function needsReview(o){return!o.projectId||!o.supplierId||!o.pickupAddress||!o.dropAddress||!o.vehicleId}
function startReview(){reviewQueue=importOrders.filter(needsReview);reviewIndex=0;if(!reviewQueue.length){finalizeImport();return}showReview()}
function showReview(){const o=reviewQueue[reviewIndex];$('#reviewTitle').textContent=`${o.orderNo} · ${o.topicName||'Egyedi'}`;$('#reviewCounter').textContent=`${reviewIndex+1} / ${reviewQueue.length}`;$('#reviewFields').innerHTML=`<label>Projekt<select id="rvProject" onchange="reviewProjectChanged()" class="${o.projectId?'':'review-error'}">${projectOptions(o.projectId)}</select></label><label>Lerakó cím<input id="rvDrop" class="${o.dropAddress?'':'review-error'}" value="${esc(o.dropAddress||'')}"></label><label>Beszállító<select id="rvSupplier" onchange="reviewSupplierChanged()" class="${o.supplierId?'':'review-error'}">${supplierOptions(o.supplierId)}</select></label><label>Felrakó cím<input id="rvPickup" class="${o.pickupAddress?'':'review-error'}" value="${esc(o.pickupAddress||'')}"></label><label>Jármű<select id="rvVehicle" class="${o.vehicleId?'':'review-error'}"><option value="">Később osztom ki</option>${activeVehicles().map(v=>option(v.id,`${v.driverName} · ${v.name}`,o.vehicleId)).join('')}</select></label><label>Fuvar megjegyzés<textarea id="rvNote">${esc(o.note||'')}</textarea></label>`;$('#reviewDialog').showModal()}
function reviewProjectChanged(){const p=state.projects.find(x=>x.id===$('#rvProject').value);if(!p)return;$('#rvDrop').value=p.address||'';const rec=state.recipients.find(r=>r.id===p.defaultRecipientId);if(rec){if($('#rvRecipient'))$('#rvRecipient').value=rec.id;if($('#rvPhone'))$('#rvPhone').value=rec.phone||''}}
function reviewSupplierChanged(){const s=state.suppliers.find(x=>x.id===$('#rvSupplier').value);if(!s)return;const c=centralSupplier(s.name)||s;$('#rvPickup').value=c.address||''}
function saveReview(){const o=reviewQueue[reviewIndex],p=state.projects.find(x=>x.id===$('#rvProject').value),s=state.suppliers.find(x=>x.id===$('#rvSupplier').value);o.projectId=p?.id||'';o.projectName=p?.name||o.topicName||'';o.dropAddress=$('#rvDrop').value;o.supplierId=s?.id||'';o.pickupName=s?.name||o.pickupName;o.pickupAddress=$('#rvPickup').value;o.vehicleId=$('#rvVehicle').value||marioVehicle()?.id||'';o.note=$('#rvNote').value;if(p)state.aliases.projects[norm(o.topicName)]=p.id;if(s)state.aliases.suppliers[norm(o.pickupName)]=s.id;reviewIndex++;if(reviewIndex>=reviewQueue.length){$('#reviewDialog').close();finalizeImport()}else showReview()}
function finalizeImport(){state.orders.push(...importOrders);const unassigned=importOrders.filter(o=>!o.vehicleId).length;importOrders=[];$('#importDialog').close();save();alert(`Import beillesztve. ${unassigned} fuvar kiosztatlan maradt. A „Fuvar szétosztása” gombbal automatikusan, földrajzi és terhelési szempontok szerint szétosztható.`)}
function safeFilePart(v=''){return String(v).trim().replace(/[\\/:*?"<>|]/g,'_')}
function buildDriverWorkbook(rows){const wb=XLSX.utils.book_new(),main=[['Jármű','Sorrend','Rendelésszám','Felrakó','Felrakó cím','Projekt','Lerakó cím','Átvevő','Telefon','Időablak','Megjegyzés','Tétel megjegyzések']];rows.forEach(o=>main.push([state.vehicles.find(v=>v.id===o.vehicleId)?.driverName||'',o.sequence,(typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')),o.pickupName,o.pickupAddress,o.projectName,o.dropAddress,o.recipientName,o.recipientPhone,[o.pickupFrom&&`F ${o.pickupFrom}-${o.pickupTo}`,o.dropFrom&&`L ${o.dropFrom}-${o.dropTo}`].filter(Boolean).join('; '),o.note,(o.items||[]).map((i,n)=>itemNoteValue(i)?`${n+1}. ${itemNoteValue(i)}`:'').filter(Boolean).join(' | ')]));const items=[['Rendelésszám','Termékkód','Termék név','Mennyiség','M.e.','Tétel megjegyzés','Átvéve']];rows.forEach(o=>(o.items||[]).forEach(i=>items.push([(typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')),i.code,i.name,i.qty,i.unit,itemNoteValue(i),i.received?'Igen':'Nem'])));XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(main),'Fuvarok');XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(items),'Tételek');return wb}
/* V63 – EGYETLEN EXPORT A NAPRA, A SAJÁT SABLON SZERINT

   Korábban sofőrönként külön fájl készült, 350 ms késleltetéssel: három
   sofőrnél három letöltés, mindegyik más oszlopszerkezettel, mint a
   "Sablon - szállítások.xlsx" Fuvarok munkalapja.

   Mostantól egy fájl, egy munkalap, pontosan a sablon oszlopaival:

     A Dátum   B Sorrend   C sofőr   D Felrakó   E Felrakó címe
     F Rendelésszám   G "Projekt:"   H Projekt neve   I "Cím:"
     J Projekt címe   K "Megjegyzés:"   L Megjegyzés   M Átvevő

   A G, I és K oszlop állandó felirat, ahogy a sablonban.
   V69: a Sorrend az alkalmazás felrakóblokkjának sorszáma. Egy felrakó
   minden rendelése ugyanazt a számot kapja, sofőrönként 1-től indulva.
   A sorok a felületen látható sofőr- és felrakósorrendet követik. */
const EXPORT_HEADERS_V63 = ['Dátum','Sorrend',' ','Felrakó','Felrakó címe','Rendelésszám',
  'mj1','Projekt neve','mj2','Projekt címe','mj3','Megjegyzés','Átvevő','Cég'];

function exportNumberedOrdersV69(date){
  // Az Excel a megnyitott naptól indul, és az összes későbbre ütemezett
  // fuvarral együtt készül. A sorszámozás sofőrönként és naponként indul újra.
  const orders = state.orders.filter(order => order.scheduleDate && order.scheduleDate >= date);
  const dates = [...new Set(orders.map(order => order.scheduleDate))].sort();
  const numbered = [];
  for(const day of dates){
    const dayOrders = orders.filter(order => order.scheduleDate === day);
    const vehicles = activeVehicles(day);
    const activeIds = new Set(vehicles.map(vehicle => vehicle.id));
    for(const vehicle of vehicles){
      const list = dayOrders.filter(order => order.vehicleId === vehicle.id)
        .sort((a,b) => (+a.sequence || 999) - (+b.sequence || 999));
      // Ugyanaz a csoportosítás adja a főoldal és a Nézet sorszámait is.
      const units = window.V37Planner.focusPickupUnits(list);
      units.forEach((unit,index) => unit.allPickupOrders.forEach(order => {
        numbered.push({ order, driver: vehicle.driverName, sequence: index + 1 });
      }));
    }
    // A kiosztatlan / inaktív járműhöz tartozó fuvarok is megmaradnak az
    // exportban; alkalmazásbeli felrakósorszámuk még nincs.
    for(const order of dayOrders.filter(order => !activeIds.has(order.vehicleId))){
      numbered.push({ order, driver: '', sequence: '' });
    }
  }
  return numbered;
}

function exportRowsV63(date){
  return exportNumberedOrdersV69(date)
    .map(({order:o,driver,sequence}) => ({
      date: o.scheduleDate || date,
      driver,
      sequence,
      pickup: o.pickupName || '',
      pickupAddress: o.pickupAddress || '',
      orderNo: o.orderNo || '',
      project: o.projectName || '',
      dropAddress: o.dropAddress || '',
      note: o.note || '',
      recipient: [o.recipientName, o.recipientPhone].filter(Boolean).join(' '),
      company: companyLabelV126(o)
    }));
}

function exportExcel(){
  const date = selectedDate();
  const rows = exportRowsV63(date);
  if(!rows.length) return alert('A megnyitott naptól nincs exportálható fuvar.');
  const dateValue = new Date(`${date}T00:00:00`);
  const aoa = [
    [dateValue, '', '', '', '', '', '', '', '', '', '', '', '', ''],
    [], [],
    EXPORT_HEADERS_V63,
    ...rows.map(r => [new Date(`${r.date}T00:00:00`), r.sequence, r.driver, r.pickup, r.pickupAddress, r.orderNo,
      'Projekt:', r.project, 'Cím:', r.dropAddress, 'Megjegyzés:', r.note, r.recipient, r.company])
  ];
  const sheet = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
  sheet['!cols'] = [{wch:11},{wch:8},{wch:9},{wch:20},{wch:32},{wch:13},{wch:9},{wch:22},{wch:6},{wch:32},{wch:12},{wch:34},{wch:26},{wch:18}];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Fuvarok');
  XLSX.writeFile(book, `Szallitasok_${date}.xlsx`);
}
function exportPdf(){const date=selectedDate(),numbered=exportNumberedOrdersV69(date),groups=activeVehicles().map(v=>({v,rows:numbered.filter(row=>row.order.vehicleId===v.id)})).filter(g=>g.rows.length);if(!groups.length)return alert('Az aktuális napon nincs exportálható fuvar.');groups.forEach((g,i)=>setTimeout(()=>{const{jsPDF}=window.jspdf,doc=new jsPDF({orientation:'landscape'});doc.text(`${g.v.driverName} fuvarjai - ${date}`,14,14);doc.autoTable({startY:20,head:[['#','Rendelés','Felrakó','Lerakó','Átvevő','Megjegyzés','Tétel megjegyzések']],body:g.rows.map(({order:o,sequence})=>[sequence,(typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')),`${o.pickupName}\n${o.pickupAddress}`,`${o.projectName}\n${o.dropAddress}`,`${o.recipientName||''}\n${o.recipientPhone||''}`,o.note||'',(o.items||[]).map((it,n)=>itemNoteValue(it)?`${n+1}. ${itemNoteValue(it)}`:'').filter(Boolean).join('\n')]),styles:{fontSize:6.5}});doc.save(`${date}_${safeFilePart(g.v.driverName)}.pdf`)},i*350))}
function exportMenu(){const t=prompt('Export: excel vagy pdf','excel');if(norm(t).startsWith('p'))exportPdf();else exportExcel()}
function backup(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='fuvarszervezo-v11-telefonra.json';a.click()}
function restoreFile(file){const r=new FileReader();r.onload=()=>{try{const incoming=JSON.parse(r.result),mode=confirm('OK = összevonás, Mégse = teljes csere')?'merge':'replace';if(mode==='replace')state=incoming;else{state.orders=[...state.orders,...(incoming.orders||[]).filter(x=>!state.orders.some(y=>y.id===x.id))];state.projects=[...state.projects,...(incoming.projects||[]).filter(x=>!state.projects.some(y=>norm(y.name)===norm(x.name)))];state.suppliers=[...state.suppliers,...(incoming.suppliers||[]).filter(x=>!state.suppliers.some(y=>norm(y.name)===norm(x.name)&&norm(y.address)===norm(x.address)))];state.recipients=[...state.recipients,...(incoming.recipients||[]).filter(x=>!state.recipients.some(y=>norm(y.name)===norm(x.name)&&norm(y.project)===norm(x.project)))]}save();alert('Adatok betöltve.')}catch(e){alert('Hibás mentési fájl.')}};r.readAsText(file)}
function resetToStartPage(){const d=tomorrow();$('#workDate').value=d;$('#orderSearch').value='';$('#globalSearch').value='';$('#clearGlobalSearch').classList.add('hidden');showPage('planner');render()}
function handleGlobalSearch(){const q=$('#globalSearch').value;$('#clearGlobalSearch').classList.toggle('hidden',!q);if(!q){resetToStartPage();return}$('#orderSearch').value=q;showPage('orders');renderOrders()}
$('#recordStart').onclick=async()=>{try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});audioChunks=[];mediaRecorder=new MediaRecorder(stream);mediaRecorder.ondataavailable=e=>e.data.size&&audioChunks.push(e.data);mediaRecorder.onstop=()=>{audioBlob=new Blob(audioChunks,{type:mediaRecorder.mimeType||'audio/webm'});$('#audioPreview').src=URL.createObjectURL(audioBlob);$('#audioPreview').classList.remove('hidden');$('#recordStatus').textContent='Felvétel elkészült.';stream.getTracks().forEach(t=>t.stop())};mediaRecorder.start();$('#recordStart').disabled=true;$('#recordStop').disabled=false;$('#recordStatus').textContent='Felvétel folyamatban…'}catch(e){alert(e.message)}};
$('#recordStop').onclick=()=>{if(mediaRecorder&&mediaRecorder.state!=='inactive')mediaRecorder.stop();$('#recordStart').disabled=false;$('#recordStop').disabled=true};
$$('.nav').forEach(n=>n.onclick=()=>showPage(n.dataset.page));$$('[data-close]').forEach(b=>b.onclick=()=>$('#'+b.dataset.close).close());$$('[data-master]').forEach(b=>b.onclick=()=>{$$('[data-master]').forEach(x=>x.classList.toggle('active',x===b));masterType=b.dataset.master;renderMasters()});
$('#prevDay').onclick=()=>{$('#workDate').value=shiftWorkday(selectedDate(),-1);render()};$('#nextDay').onclick=()=>{$('#workDate').value=shiftWorkday(selectedDate(),1);render()};$('#workDate').onchange=()=>{$('#workDate').value=normalizeWorkday($('#workDate').value)||tomorrow();render()};
$('#importBtn').onclick=()=>$('#importDialog').showModal();$('#excelInput').onchange=e=>readExcel(e.target.files[0]).catch(err=>alert(err.message));$('#startReviewBtn').onclick=startReview;$('#reviewForm').onsubmit=e=>{e.preventDefault();saveReview()};$('#reviewSkipBtn').onclick=saveReview;
$('#quickAddBtn').onclick=()=>openOrder({scheduleDate:selectedDate(),items:[]});$('#addOrderBtn').onclick=()=>openOrder({scheduleDate:selectedDate(),items:[]});$('#balanceBtn').onclick=()=>balance();$('#optimizeBtn').onclick=()=>optimizeAll();$('#exportBtn').onclick=exportMenu;$('#deleteAllBtn').onclick=deleteAll;
$('#orderSearch').oninput=renderOrders;$('#globalSearch').oninput=handleGlobalSearch;$('#clearGlobalSearch').onclick=resetToStartPage;$('#globalSearch').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();resetToStartPage()}};$('#orderVehicleFilter').onchange=renderOrders;if($('#v108Save'))$('#v108Save').onclick=saveHomePointsV108;
if($('#v119Archive'))$('#v119Archive').onclick=runArchiveV119;
if($('#v119Purge'))$('#v119Purge').onclick=runPurgeV119;
$('#addVehicleBtn').onclick=()=>editVehicle();$('#saveBaseBtn').onclick=()=>{state.settings.baseAddress=$('#baseAddress').value;save()};$('#driverVehicleSelect').onchange=renderDriver;$('#driverDate').onchange=renderDriver;
$('#backlogSearch').oninput=()=>{$('#clearBacklogSearch').classList.toggle('hidden',!$('#backlogSearch').value);renderBacklog()};$('#clearBacklogSearch').onclick=()=>{$('#backlogSearch').value='';$('#clearBacklogSearch').classList.add('hidden');renderBacklog()};$('#addMasterBtn').onclick=()=>openMaster();$('#masterSearch').oninput=renderMasters;$('#backupBtn').onclick=backup;$('#restoreInput').onchange=e=>e.target.files[0]&&restoreFile(e.target.files[0]);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;$('#installBtn').classList.remove('hidden')});$('#installBtn').onclick=async()=>{deferredPrompt?.prompt();deferredPrompt=null};
bindDateParts('schedule');bindDateParts('deadline');if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').then(r=>r.update());load();$('#workDate').value=tomorrow();$('#driverDate').value=tomorrow();render();
/* ==================== V20 PATCH ==================== */
const V20_VERSION='V20';
function load(){
  const raw=localStorage.getItem(KEY);
  if(raw){
    state=JSON.parse(raw);
    state.aliases=state.aliases||{projects:{},suppliers:{}};
    state.vehicles=state.vehicles||defaultVehicles();
    state.orders=state.orders||[];
    state.backlog=state.backlog||[];
    state.failedTrips=state.failedTrips||[];
    state.routeStats=state.routeStats||{};
    state.geo=state.geo||{};
    state.orders.forEach(o=>(o.items||[]).forEach(it=>{ensureItemId(it);if(it.missingQty===undefined)it.missingQty=''}));
    refreshMasterData();save(false);return;
  }
  state.recipients=(SEED_DATA.recipients||[]).map((x,i)=>({...x,id:'r'+i}));
  state.vehicles=defaultVehicles();state.orders=[];state.backlog=[];state.failedTrips=[];state.routeStats={};
  refreshMasterData();save(false)
}

function render(){applyAfterFourRule();renderRoutes();renderOrders();renderBacklog();renderReports();renderMasters();renderVehicles();renderDriver();fillSelectors();$('#baseAddress').value=state.settings.baseAddress}

function bubbles(list){
  if(!list.length)return'<div class="notice">Nincs fuvar.</div>';
  return list.map((o,i)=>`<article class="bubble ${o.completed?'done':''}${userCommentClass(o)}" data-id="${o.id}"><span class="drag">☷</span><h3>${i+1}. ${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))} · ${esc(o.projectName||'Egyedi úticél')}</h3><p><b>Felrakó:</b> ${esc(o.pickupName||'Nincs megadva')} · ${esc(o.pickupAddress||'')}</p><p><b>Lerakó:</b> ${esc(o.dropAddress||'Nincs megadva')}</p>${o.pickupNote?`<p><b>Felrakói megj.:</b> ${esc(o.pickupNote)}</p>`:''}${o.note?`<p><b>Fuvar megjegyzés:</b> ${esc(o.note)}</p>`:''}${itemNoteSummary(o)}<div class="tags"><span class="tag">${o.items?.length||0} tétel</span>${movedBubbleDateV124(o)}${o.longMaterialReason?`<span class="tag long">${esc(o.longMaterialReason)}</span>`:''}${o.requestedDeadline?`<span class="tag ${o.scheduleDate>o.requestedDeadline?'warn':''}">${o.requestedDeadline}</span>`:''}</div><div class="bubble-actions"><button onclick="editOrder('${o.id}')">Szerkesztés</button><button onclick="openItems('${o.id}')">Tételek</button><button onclick="openCamera('${o.id}')">📷 Kamera</button><button class="secondary" onclick="openMediaGallery('${o.id}')">📎 Mentett fotók</button><button class="failed-button" onclick="failOrderToTomorrow('${o.id}')">Nem teljesült – következő munkanapra</button></div><button class="complete-button ${o.completed?'done':''}" onclick="toggleComplete('${o.id}')">${o.completed?'✓':'○'}</button><button class="trash" onclick="deleteOne('${o.id}')">🗑</button></article>`).join('')
}

async function drawMap(id){
  const map=maps[id],pts=[],date=selectedDate();
  if(!map)return;
  const base=await geo(state.settings.baseAddress);if(base)pts.push(base);
  for(const o of dayOrders(id).sort((a,b)=>(+a.sequence||999)-(+b.sequence||999))){
    const pickup=await geo(o.pickupAddress);
    if(pickup){pts.push(pickup);L.marker(pickup).addTo(map).bindPopup(`<b>Felrakó · ${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))}</b><br>${esc(o.pickupName||'')}<br>${esc(o.pickupAddress||'')}`)}
    const drop=await geo(o.dropAddress);
    if(drop){pts.push(drop);L.marker(drop).addTo(map).bindPopup(`<b>Lerakó · ${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))} · ${esc(o.projectName||'Egyedi úticél')}</b><br>${esc(o.dropAddress||'')}${o.recipientName?`<br>Átvevő: ${esc(o.recipientName)}`:''}${o.note?`<br>Megjegyzés: ${esc(o.note)}`:''}${itemNoteSummary(o).replaceAll('<p class="item-note-preview">','<br>').replaceAll('</p>','')}`)}
  }
  if(pts.length){
    const rr=await roadRoute(pts),coords=rr?rr.geometry.coordinates.map(c=>[c[1],c[0]]):pts;
    const line=L.polyline(coords,{weight:4}).addTo(map);map.fitBounds(line.getBounds(),{padding:[20,20]});
    state.routeStats=state.routeStats||{};state.routeStats[date]=state.routeStats[date]||{};
    state.routeStats[date][id]={km:rr?Math.round(rr.distance/100)/10:0,updatedAt:new Date().toISOString()};
    saveStateToStorageV76();
    const el=$('#summary-'+id);if(el&&rr)el.textContent=(el.textContent?el.textContent+' · ':'')+`${Math.round(rr.distance/100)/10} km`;
  }
}

function numericQty(v){const n=parseFloat(String(v??'').replace(',','.').replace(/[^0-9.-]/g,''));return Number.isFinite(n)?n:0}
function formatQty(v){return Number.isInteger(v)?String(v):String(Math.round(v*1000)/1000).replace('.',',')}
function openItems(id){
  const o=state.orders.find(x=>x.id===id);if(!o)return;window.markUserCommentRead?.(id);currentItemsOrderId=id;(o.items||[]).forEach(ensureItemId);
  $('#itemsTitle').textContent=`${(typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||''))} · Tételek`;

  $('#itemMovePanel').innerHTML=`<p><b>Nem kipipált tételek áthelyezése másik napra</b><br>Írd be a következő felvétel dátumát. A hiányzó darabszám kerül át; üres mező esetén a teljes rendelt mennyiség.</p><div class="date-parts"><input id="moveYear" inputmode="numeric" maxlength="4" placeholder="ÉÉÉÉ"><span>–</span><input id="moveMonth" inputmode="numeric" maxlength="2" placeholder="HH"><span>–</span><input id="moveDay" inputmode="numeric" maxlength="2" placeholder="NN"></div>`;
  $('#itemsBody').innerHTML=(o.items||[]).map((it,i)=>`<div class="item-row ${it.received?'done':''}"><input type="checkbox" ${it.received?'checked':''} onchange="toggleItem('${id}',${i},this.checked)"><div><b class="item-name">${esc(it.name)}</b><br>${esc(it.code)} · ${esc(it.qty)} ${esc(it.unit)} ${it.longMaterial?'· hosszú szál':''}<div class="missing-qty-wrap ${it.received?'hidden':''}"><label>Nem kaptam meg – mennyiség<input type="number" min="0" step="any" placeholder="Üres = teljes mennyiség" value="${esc(it.missingQty||'')}" oninput="updateMissingQty('${id}',${i},this.value)"></label><small>Áthelyezéskor ez a mennyiség kerül a következő napra és a Hátralékba.</small></div><label class="item-note-edit">Tétel megjegyzés<textarea placeholder="Nincs megjegyzés" oninput="updateItemNote('${id}',${i},this.value)">${esc(itemNoteValue(it))}</textarea></label></div></div>`).join('')||'<div class="notice">Nincs tétel.</div>';
  bindMoveDateParts();if(!$('#itemsDialog').open)$('#itemsDialog').showModal()
}
window.updateMissingQty=(id,i,val)=>{const o=state.orders.find(x=>x.id===id);if(!o?.items?.[i])return;o.items[i].missingQty=val;save(false)};
window.toggleItem=(id,i,val)=>{const o=state.orders.find(x=>x.id===id);if(!o||!o.items?.[i])return;o.items[i].received=val;if(val)o.items[i].missingQty='';o.completed=(o.items||[]).length>0&&o.items.every(x=>x.received);save(false);openItems(id);renderRoutes();renderDriver()};

function moveUncheckedItemsFromDialog(){
  const o=state.orders.find(x=>x.id===currentItemsOrderId);if(!o)return;
  const y=$('#moveYear')?.value,m=$('#moveMonth')?.value,d=$('#moveDay')?.value;if(!y||!m||!d)return;
  const target=`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`,dt=new Date(target+'T12:00:00');
  if(isNaN(dt)||localISO(dt)!==target)return alert('Érvénytelen dátum.');if(target===o.scheduleDate)return alert('Az új dátum nem lehet az eredeti nappal azonos.');
  const moving=(o.items||[]).filter(i=>!i.received);if(!moving.length)return alert('Nincs áthelyezhető, kipipálatlan tétel.');
  for(const it of moving){const total=numericQty(it.qty),missing=it.missingQty===''||it.missingQty==null?total:numericQty(it.missingQty);if(missing<=0)return alert(`A(z) ${it.name} hiányzó mennyisége legyen nagyobb nullánál.`);if(total>0&&missing>total)return alert(`A(z) ${it.name} hiányzó mennyisége nem lehet több a rendelt mennyiségnél (${it.qty}).`)}
  if(!confirm(`${moving.length} kipipálatlan tétel hiányzó mennyiségének áthelyezése erre a napra: ${target}?`))return;
  let targetOrder=state.orders.find(x=>x.scheduleDate===target&&x.orderNo===o.orderNo&&x.vehicleId===o.vehicleId&&x.projectName===o.projectName&&x.pickupName===o.pickupName);
  if(!targetOrder){targetOrder={...o,id:uid(),scheduleDate:target,items:[],completed:false,completedAt:'',sequence:999,movedFromOrderId:o.id,companyV126:(typeof orderCompanyV126==='function'?orderCompanyV126(o):'stand98')};state.orders.push(targetOrder)}
  const keep=[];
  (o.items||[]).forEach(it=>{
    if(it.received){keep.push(it);return}
    ensureItemId(it);const total=numericQty(it.qty),moveQty=it.missingQty===''||it.missingQty==null?total:numericQty(it.missingQty);
    const moved={...it,_id:uid(),qty:formatQty(moveQty),received:false,missingQty:''};targetOrder.items.push(moved);
    state.backlog.push({id:uid(),sourceOrderId:o.id,targetOrderId:targetOrder.id,itemId:moved._id,orderNo:o.orderNo,supplier:o.pickupName,projectName:o.projectName,code:it.code,name:it.name,itemNote:itemNoteValue(it),quantity:formatQty(moveQty),unit:it.unit,movedToDate:target,movedAt:new Date().toISOString()});
    if(total>0&&moveQty<total){it.qty=formatQty(total-moveQty);it.received=true;it.missingQty='';keep.push(it)}
  });
  o.items=keep;o.completed=o.items.length>0&&o.items.every(i=>i.received);$('#itemsDialog').close();save();alert(`A hiányzó mennyiségek átkerültek erre a napra: ${target}.`)
}
function backlogRecordData(b){const o=state.orders.find(x=>x.id===b.targetOrderId),it=o?.items?.find(i=>i._id===b.itemId);return{...b,orderNo:o?.orderNo||b.orderNo,orderLabel:(o?(typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')):'')||b.orderLabel||b.orderNo,supplier:o?.pickupName||b.supplier,projectName:o?.projectName||b.projectName,code:it?.code||b.code,name:it?.name||b.name,itemNote:it?itemNoteValue(it):b.itemNote,quantity:it?.qty||b.quantity||'',unit:it?.unit||b.unit||'',movedToDate:o?.scheduleDate||b.movedToDate,targetOrderId:o?.id||b.targetOrderId}}
function renderBacklog(){const q=norm($('#backlogSearch')?.value||''),rows=(state.backlog||[]).map(backlogRecordData).filter(b=>!q||norm(Object.values(b).join(' ')).includes(q));if($('#backlogBody'))$('#backlogBody').innerHTML=rows.map(b=>`<tr class="backlog-row" onclick="openBacklogResult('${b.targetOrderId}','${b.movedToDate}')"><td>${esc(b.orderLabel||b.orderNo)}</td><td>${esc(b.supplier)}</td><td>${esc(b.projectName)}</td><td>${esc(b.code)}</td><td>${esc(b.name)}</td><td>${esc(b.itemNote)}</td><td>${esc(b.quantity)} ${esc(b.unit)}</td><td>${esc(b.movedToDate)}</td></tr>`).join('')||'<tr><td colspan="8">Nincs találat.</td></tr>'}

window.failOrderToTomorrow=id=>{
  const o=state.orders.find(x=>x.id===id);if(!o)return;
  const target=shiftWorkday(o.scheduleDate,1);
  if(!confirm(`Biztosan meghiúsultként rögzíted a ${o.orderNo} rendelést, és a teljes fuvart áthelyezed erre a napra: ${target}?`))return;
  state.failedTrips=state.failedTrips||[];
  state.failedTrips.push({id:uid(),sourceOrderId:o.id,orderNo:o.orderNo,vehicleId:o.vehicleId,driverName:state.vehicles.find(v=>v.id===o.vehicleId)?.driverName||'',originalDate:o.scheduleDate,movedToDate:target,createdAt:new Date().toISOString()});
  const moved={...o,id:uid(),scheduleDate:target,completed:false,completedAt:'',sequence:999,failedMovedFrom:o.id,items:(o.items||[]).map(it=>({...it,_id:uid(),received:false}))};
  state.orders=state.orders.filter(x=>x.id!==id);state.orders.push(moved);save();alert(`A fuvar meghiúsultként rögzítve és áthelyezve: ${target}.`)
};

function reportMonthDefault(){return today().slice(0,7)}
function renderReports(){
  if(!$('#reportBody'))return;const month=$('#reportMonth')?.value||reportMonthDefault();if($('#reportMonth')&&!$('#reportMonth').value)$('#reportMonth').value=month;
  const vehicles=state.vehicles.filter(v=>['mario','patrik','martin'].some(n=>norm(v.driverName).includes(n))||v.active);
  const rows=vehicles.map(v=>{
    const completed=state.orders.filter(o=>o.vehicleId===v.id&&o.scheduleDate.startsWith(month)&&o.completed);
    const pickupKeys=new Set(completed.map(o=>`${o.scheduleDate}|${norm(o.pickupAddress||o.pickupName)}`).filter(x=>x.split('|')[1]));
    const km=Object.entries(state.routeStats||{}).filter(([date])=>date.startsWith(month)).reduce((sum,[,byVehicle])=>sum+(+byVehicle?.[v.id]?.km||0),0);
    const failed=(state.failedTrips||[]).filter(f=>f.vehicleId===v.id&&f.originalDate?.startsWith(month)).length;
    return{driver:v.driverName,km:Math.round(km*10)/10,completed:completed.length,pickups:pickupKeys.size,failed}
  });
  const total=rows.reduce((a,r)=>({driver:'Havi összesen',km:a.km+r.km,completed:a.completed+r.completed,pickups:a.pickups+r.pickups,failed:a.failed+r.failed}),{km:0,completed:0,pickups:0,failed:0});
  $('#reportBody').innerHTML=[...rows,total].map((r,i)=>`<tr ${i===rows.length?'class="report-total"':''}><td><b>${esc(r.driver)}</b></td><td>${formatQty(Math.round(r.km*10)/10)} km</td><td>${r.completed}</td><td>${r.pickups}</td><td>${r.failed}</td></tr>`).join('')
}

(function installV20Handlers(){
  const oldSubmit=$('#orderForm').onsubmit;
  $('#orderForm').onsubmit=e=>{
    const id=$('#orderId').value,old=state.orders.find(x=>x.id===id),oldPickup=old?.pickupAddress||'',oldDrop=old?.dropAddress||'';
    oldSubmit(e);
    const saved=state.orders.find(x=>x.id===(id||state.orders[state.orders.length-1]?.id));
    if(oldPickup&&saved&&oldPickup!==saved.pickupAddress)delete state.geo[oldPickup];
    if(oldDrop&&saved&&oldDrop!==saved.dropAddress)delete state.geo[oldDrop];
    if(saved){delete state.geo[saved.pickupAddress];delete state.geo[saved.dropAddress]}
    saveStateToStorageV76();setTimeout(()=>{initMaps();renderReports()},50)
  };
  $('#brandHome').onclick=resetToStartPage;
  $('#reportMonth').onchange=renderReports;$('#refreshReportBtn').onclick=renderReports;
})();

/* Következő verzió – a buborékból tanult törzsadat csak a módosítás napjától előre él. */
(function installForwardMasterLearning(){
  const stamp=()=>new Date().toISOString();
  const sameProject=(a,b)=>{
    if(a?.projectId&&b?.projectId)return a.projectId===b.projectId;
    if(a?.projectName&&b?.projectName)return norm(a.projectName)===norm(b.projectName);
    return !!(a?.dropAddress&&b?.dropAddress&&norm(a.dropAddress)===norm(b.dropAddress));
  };
  const fromDate=(order,startDate)=>!!order?.scheduleDate&&order.scheduleDate>=startDate;
  const ensureProject=order=>{
    if(!order?.projectName)return null;
    /* V158: bizonylat-szövegdarab nem kerülhet projektként a törzsbe */
    if(window.V41OutlookImport?.isJunkProjectNameV158?.(order.projectName))return null;
    let project=(order.projectId&&state.projects.find(item=>item.id===order.projectId))||state.projects.find(item=>norm(item.name)===norm(order.projectName));
    if(!project){
      project={id:uid(),name:order.projectName,address:order.dropAddress||'',defaultRecipientId:'',active:true,manualOverride:true,learnedFromOrder:true,createdAt:stamp()};
      state.projects.push(project);
    }
    if(order.dropAddress&&norm(project.address)!==norm(order.dropAddress)){
      project.address=order.dropAddress;project.manualOverride=true;project.manualEditedAt=stamp();project.learnedFromOrder=true;
    }
    order.projectId=project.id;
    return project;
  };
  /* V77: mikor NEM szabad új beszállítót gyártani.
     A tanulás eddig minden új név-cím párra felvett egy sort, ezért a
     felrakó-lenyíló megtelt szeméttel: félbehagyott gépelésekből ("metrodo"),
     projektnevekből, és ugyanannak a cégnek a variánsaiból. */
  const looksLikeProjectName=name=>{
    const text=String(name||'');
    if(/_/.test(text))return true;                       // Budapest_Metrodom_Beat_Társasház
    return (state.projects||[]).some(p=>norm(p.name)===norm(text));
  };
  const isPartialOfExisting=name=>{
    const n=norm(name);
    if(n.length<3)return true;
    return (state.suppliers||[]).some(su=>{
      const full=norm(su.name);
      return full!==n&&full.startsWith(n);               // "metrodo" a "Metrodome" eleje
    });
  };
  const ensureSupplierLocation=order=>{
    if(!order?.pickupName||!order?.pickupAddress)return null;
    let supplier=state.suppliers.find(item=>norm(item.name)===norm(order.pickupName)&&norm(item.address)===norm(order.pickupAddress));
    if(!supplier){
      // azonos nevű, meglévő cég: ahhoz kötjük, nem gyártunk újat
      const sameName=(state.suppliers||[]).filter(item=>norm(item.name)===norm(order.pickupName));
      if(sameName.length){
        const central=sameName.find(item=>item.isCentral)||sameName[0];
        order.supplierId=central.id;
        return central;
      }
      if(looksLikeProjectName(order.pickupName)||isPartialOfExisting(order.pickupName)){
        return null;                                     // nem visszük be a törzsadatba
      }
      supplier={id:uid(),name:order.pickupName,site:'',address:order.pickupAddress,pickupNote:order.pickupNote||'',note:order.pickupNote||'',isCentral:false,active:true,manualOverride:true,learnedFromOrder:true,createdAt:stamp()};
      state.suppliers.push(supplier);
    }
    order.supplierId=supplier.id;
    order.pickupNote=supplier.pickupNote||supplier.note||order.pickupNote||'';
    return supplier;
  };
  const ensureRecipient=(order,project,draft={})=>{
    const selected=draft.recipientId?state.recipients.find(item=>item.id===draft.recipientId):null;
    const typedName=String(draft.recipientName??order.recipientName??'').trim();
    const selectedMatches=!typedName||!selected||norm(selected.name)===norm(typedName);
    let recipient=selectedMatches?selected:null;
    /* V111: PROJEKTTŐL FÜGGETLENÜL keresünk. Eddig a projekt is feltétel
       volt, ezért ugyanaz az ember minden projekten új sort kapott. */
    if(!recipient&&typedName)recipient=state.recipients.find(item=>norm(item.name)===norm(typedName));
    if(!recipient&&typedName){
      recipient={id:uid(),name:typedName,phone:String(draft.recipientPhone??order.recipientPhone??'').trim(),email:String(draft.recipientEmail??order.recipientEmail??'').trim(),active:true,manualOverride:true,learnedFromOrder:true,createdAt:stamp()};
      state.recipients.push(recipient);
    }
    if(!recipient)return null;
    order.recipientId=recipient.id;order.recipientName=recipient.name||'';order.recipientPhone=recipient.phone||'';order.recipientEmail=recipient.email||'';
    if(project){project.defaultRecipientId=recipient.id;project.manualOverride=true;project.manualEditedAt=stamp()}
    return recipient;
  };

  function learnFromOrder(order,before=null,draft={}){
    if(!order)return{changed:0};
    const startDate=order.scheduleDate||today();
    const project=ensureProject(order);
    const supplier=ensureSupplierLocation(order);
    const recipient=ensureRecipient(order,project,draft);
    if(project)project.effectiveFrom=startDate;
    if(supplier&&supplier.learnedFromOrder)supplier.effectiveFrom=supplier.effectiveFrom||startDate;
    if(recipient){recipient.effectiveFrom=startDate;if(project)project.defaultRecipientEffectiveFrom=startDate}
    const changedAddresses=[];
    let changed=0;
    for(const candidate of state.orders||[]){
      if(candidate.id===order.id||!fromDate(candidate,startDate))continue;
      if(project&&sameProject(candidate,order)){
        if(order.dropAddress&&candidate.dropAddress!==order.dropAddress){changedAddresses.push(candidate.dropAddress);candidate.dropAddress=order.dropAddress;changedAddresses.push(candidate.dropAddress);changed++}
        candidate.projectId=project.id;candidate.projectName=project.name;
        if(recipient){candidate.recipientId=recipient.id;candidate.recipientName=recipient.name||'';candidate.recipientPhone=recipient.phone||'';candidate.recipientEmail=recipient.email||'';changed++}
      }
      const sameSupplier=norm(candidate.pickupName)===norm(order.pickupName);
      const sameOldPickup=before?.pickupAddress?norm(candidate.pickupAddress)===norm(before.pickupAddress):!candidate.pickupAddress;
      /* V77: TÖBB TELEPHELYES cégnél nem írjuk át a többi fuvar címét.
         A Lambdának két telephelye van; ha az egyik fuvarnál az Aknát
         választod, az egy tudatos döntés arra az EGY fuvarra – nem jelenti
         azt, hogy a többi Lambda-fuvar is oda megy. Egytelephelyes cégnél
         viszont a javítás valódi törzsadat-javítás, azt továbbvisszük. */
      const multiSite=(state.suppliers||[]).filter(item=>
        item.active!==false&&norm(item.name)===norm(order.pickupName)).length>1;
      if(supplier&&sameSupplier&&sameOldPickup&&!multiSite){
        if(candidate.pickupAddress!==supplier.address){changedAddresses.push(candidate.pickupAddress);candidate.pickupAddress=supplier.address;changedAddresses.push(candidate.pickupAddress);changed++}
        candidate.supplierId=supplier.id;candidate.pickupNote=supplier.pickupNote||supplier.note||candidate.pickupNote||'';
      }
    }
    if(changedAddresses.length&&typeof v28InvalidateRoutes==='function')v28InvalidateRoutes(changedAddresses);
    state.masterDataVersion='forward-learning';
    return{changed,project,supplier,recipient};
  }

  const orderForm=document.getElementById('orderForm');
  if(orderForm){
    const previous=orderForm.onsubmit;
    orderForm.onsubmit=event=>{
      const id=document.getElementById('orderId')?.value||'';
      const before=id?{...(state.orders.find(item=>item.id===id)||{})}:null;
      const draft={recipientId:document.getElementById('recipientId')?.value||'',recipientName:document.getElementById('recipientName')?.value||'',recipientPhone:document.getElementById('recipientPhone')?.value||'',recipientEmail:document.getElementById('recipientEmail')?.value||''};
      previous?.(event);
      const saved=id?state.orders.find(item=>item.id===id):state.orders[state.orders.length-1];
      if(!saved)return;
      /* V101 – NAPVÁLTÁSNÁL NINCS CSOPORTOS HATÁS

         A mentés utáni tanulás a módosításokat átviszi ugyanannak a
         beszállítónak vagy projektnek a TÖBBI fuvarjára is, az adott naptól
         kezdve. Ez akkor hasznos, ha a törzsadatot javítod.

         Ha viszont csak ÁTÜTEMEZED a fuvart egy másik napra, az kizárólag
         erre az egy rendelésre vonatkozik – a beszállító többi fuvarjához
         semmi köze. Ilyenkor a tanulást kihagyjuk. */
      /* V101: CSAK akkor hagyjuk ki a tanulást, ha kizárólag a nap változott.
         Ha a cím vagy a projekt is módosult, az valódi javítás – az a többi
         fuvarra is átterjed, a napváltástól függetlenül. */
      const napValtozott = before && before.scheduleDate && saved.scheduleDate !== before.scheduleDate;
      const egyebValtozott = before && [
        'pickupName', 'pickupAddress', 'projectName', 'dropAddress',
        'recipientName', 'recipientPhone', 'pickupNote'
      ].some(mezo => String(before[mezo] || '') !== String(saved[mezo] || ''));
      const csakNapValtozott = napValtozott && !egyebValtozott;
      if (csakNapValtozott) {
        saveStateToStorageV76();
        render();
        return;
      }
      /* V110: a mentés után kapott azonosítóhoz tesszük a behúzott fájlokat. */
      flushOrderAttachmentsV110(String(saved.id)).catch(error=>console.warn('[V110] csatolmány',error));
      learnFromOrder(saved,before,draft);
      saveStateToStorageV76();
      render();
    };
  }

  function placePlannerControls(){
    const controls=document.getElementById('plannerControls'),nav=document.querySelector('nav'),mobileHost=document.getElementById('plannerMobileControlHost');
    if(!controls||!nav||!mobileHost)return;
    const target=window.matchMedia('(min-width:1024px)').matches?nav:mobileHost;
    if(controls.parentElement!==target)target.appendChild(controls);
  }
  placePlannerControls();
  window.addEventListener('resize',placePlannerControls,{passive:true});
  window.V50MasterLearning={learnFromOrder,placePlannerControls};
  window.V49MasterLearning=window.V50MasterLearning;
  window.V48MasterLearning=window.V50MasterLearning;
  window.V47MasterLearning=window.V50MasterLearning;
})();

/* ==================== V21 PATCH ==================== */
const V21_VERSION='V21';

function validMoveTargetFromInputs(prefix='move'){
  const y=$(`#${prefix}Year`)?.value||'',m=$(`#${prefix}Month`)?.value||'',d=$(`#${prefix}Day`)?.value||'';
  if(y.length!==4||m.length<1||d.length<1)return '';
  const target=`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`,dt=new Date(target+'T12:00:00');
  return !isNaN(dt)&&localISO(dt)===target?target:'';
}
/* V73 – A MEGJEGYZÉS MEZŐ SZERKESZTHETŐ ÉS TISZTA

   Az import korábban technikai szöveget írt a megjegyzésbe
   ("Outlook import · SR0 · level.msg"). Ez elfoglalta a megjegyzés helyét,
   és a buborékban is az látszott a valódi szöveg helyett.

   Az űrlap mostantól a TE megjegyzésedet mutatja. A régi, technikai
   szöveget nem írjuk ki – ha csak az volt a mezőben, üresen indul, és
   szabadon írhatod felül. Ha van kézzel felvitt szöveg a régi mezőben
   (manualItems), azt hozzuk elő. */
function cleanOrderNoteV73(order){
  const note=String(order?.note||'').trim();
  if(note&&!/^outlook import/i.test(note))return note;
  const manual=String(order?.manualItems||'').trim();
  return manual||'';
}
window.cleanOrderNoteV73=cleanOrderNoteV73;

/* V73 – A LEVÉL MELLÉKLETE HELYBEN IS ELÉRHETŐ

   Eddig a Csatolmány CSAK a Supabase-tárolóból tudta megnyitni a PDF-et.
   Ha a feltöltés nem ment át – nem volt kapcsolat, jogosultsági hiba, vagy
   a levelet a beolvasó nem tudta kibontani –, csak a fájl NEVE látszott,
   megnyitni nem lehetett.

   Ezért az importkor a PDF-et helyben is eltesszük. Nem a fuvar adatai közé,
   mert azt minden mentés felküldi a szerverre, és egy napi adag PDF több
   megabájt volna. Külön tárolóba kerül, ami csak ezen a gépen él.

   A hely véges, ezért két korlát van: fájlonként 600 kB, és a 10 napnál
   régebbi bejegyzések takarítódnak. */
/* V74 JAVÍTÁS: ezek korábban const-ok voltak a fájl alján, a save() viszont
   jóval feljebb van, és a betöltés alatt már meghívódik. Ilyenkor a konstans
   még nem létezik ("Cannot access ... before initialization"), és az egész
   alkalmazás elszállt a belépésnél. Függvényként adjuk vissza őket, mert a
   függvénydeklaráció a fájl elejére emelődik. */
function attachPrefixV73() { return 'fuvarAttach:'; }
function attachMaxBytesV73() { return 220 * 1024; }
function attachKeepDaysV73() { return 5; }

function attachKeyV73(orderId) { return attachPrefixV73() + String(orderId || ''); }
/* Összesített korlát: a mellékletek együtt sem foglalhatnak többet, mint
   1 MB. A böngésző kerete jellemzően 5 MB, és abból a fuvaroknak kell a hely. */
function attachTotalLimitV76() { return 1024 * 1024; }
function attachUsedBytesV76(){
  let total=0;
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(key&&key.startsWith(attachPrefixV73()))total+=(localStorage.getItem(key)||'').length;
  }
  return total;
}
/* A legrégebbi bejegyzéseket dobjuk el, amíg a keret alá nem kerülünk. */
function attachEvictOldestV76(){
  const rows=[];
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(!key||!key.startsWith(attachPrefixV73()))continue;
    const raw=localStorage.getItem(key)||'';
    let at=0; try{ at=Date.parse(JSON.parse(raw).at)||0 }catch(error){ at=0 }
    rows.push({key,at,size:raw.length});
  }
  rows.sort((a,b)=>a.at-b.at);
  let used=rows.reduce((sum,row)=>sum+row.size,0);
  let removed=0;
  while(used>attachTotalLimitV76()&&rows.length){
    const row=rows.shift();
    localStorage.removeItem(row.key); used-=row.size; removed++;
  }
  return removed;
}

function saveOrderAttachmentsV73(orderId, files) {
  if (!orderId || !files?.length) return 0;
  const kept = files.filter(file => file?.dataUrl && file.dataUrl.length <= attachMaxBytesV73() * 1.4);
  if (!kept.length) return 0;
  try {
    localStorage.setItem(attachKeyV73(orderId), JSON.stringify({ at: new Date().toISOString(), files: kept }));
    attachEvictOldestV76();          // a keret felett a legrégebbit dobjuk
    return kept.length;
  } catch (error) {
    // ha megtelt a tárhely, előbb takarítunk, aztán egyszer újrapróbáljuk
    pruneOrderAttachmentsV73(true);
    try { localStorage.setItem(attachKeyV73(orderId), JSON.stringify({ at: new Date().toISOString(), files: kept })); return kept.length; }
    catch (retryError) { console.warn('[V73] a melléklet helyben nem fért el', retryError); return 0; }
  }
}

/* ===== V108 – A MELLÉKLET MAGÁBÓL A LEVÉLBŐL ========================

   Eddig a melléklet helyi másolata a böngésző 5 MB-os localStorage
   rekeszébe került. Ez olyan szűk, hogy szigorú korlátok kellettek hozzá:
   220 kB fájlonként, 1 MB összesen, 5 nap megőrzés. Emiatt a legtöbb
   bizonylat vagy fel sem került ide, vagy pár nap múlva eltűnt – és ha a
   szerveri másolat sem volt elérhető, a Csatolmány üresen maradt.

   Mostantól IndexedDB tárolja őket. Ott nagyságrendekkel több fér el, nincs
   napos lejárat, és a fájl a LEVÉLBŐL érkező eredeti bájtokkal nyílik meg –
   akkor is, ha nincs internet, és akkor is, ha a szerverre nem jutott fel.

   A régi localStorage-os másolatokat továbbra is olvassuk, hogy a korábban
   importált fuvarok mellékletei se vesszenek el. */
const ATTACH_DB_V108 = 'fuvarAttachV108', ATTACH_STORE_V108 = 'files';
const ATTACH_MAX_V108 = 12 * 1024 * 1024;   // fájlonként 12 MB

function openAttachDbV108() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('Nincs IndexedDB.'));
    const keres = indexedDB.open(ATTACH_DB_V108, 1);
    keres.onupgradeneeded = () => {
      const db = keres.result;
      if (!db.objectStoreNames.contains(ATTACH_STORE_V108)) {
        db.createObjectStore(ATTACH_STORE_V108, { keyPath: 'id' }).createIndex('orderId', 'orderId');
      }
    };
    keres.onsuccess = () => resolve(keres.result);
    keres.onerror = () => reject(keres.error || new Error('Az IndexedDB nem nyitható meg.'));
  });
}

async function saveMailAttachmentsV108(orderId, files) {
  const lista = (files || []).filter(file => file && file.bytes && file.bytes.length <= ATTACH_MAX_V108);
  if (!orderId || !lista.length) return 0;
  const db = await openAttachDbV108();
  return new Promise((resolve, reject) => {
    const tr = db.transaction(ATTACH_STORE_V108, 'readwrite');
    const bolt = tr.objectStore(ATTACH_STORE_V108);
    for (const file of lista) {
      bolt.put({
        id: `${orderId}::${file.name}`, orderId: String(orderId),
        name: file.name, type: file.type || 'application/octet-stream',
        bytes: file.bytes, savedAt: new Date().toISOString()
      });
    }
    tr.oncomplete = () => { db.close(); resolve(lista.length); };
    tr.onerror = () => { db.close(); reject(tr.error); };
  });
}

async function mailAttachmentsV108(orderId) {
  if (!orderId) return [];
  try {
    const db = await openAttachDbV108();
    return await new Promise((resolve, reject) => {
      const tr = db.transaction(ATTACH_STORE_V108, 'readonly');
      const kereses = tr.objectStore(ATTACH_STORE_V108).index('orderId').getAll(String(orderId));
      kereses.onsuccess = () => { db.close(); resolve(kereses.result || []); };
      kereses.onerror = () => { db.close(); reject(kereses.error); };
    });
  } catch (error) { console.warn('[V108] helyi mellékletek olvasása', error); return []; }
}

/* A tárolt bájtokból megnyitható hivatkozás. A böngésző addig tartja, amíg
   a lap nyitva van – ezért minden megnyitáskor újra előállítjuk. */
function attachmentUrlV108(record) {
  try {
    const blob = new Blob([record.bytes], { type: record.type || 'application/octet-stream' });
    return URL.createObjectURL(blob);
  } catch (error) { return ''; }
}

window.saveMailAttachmentsV108 = saveMailAttachmentsV108;
window.mailAttachmentsV108 = mailAttachmentsV108;
window.attachmentUrlV108 = attachmentUrlV108;

function loadOrderAttachmentsV73(orderId) {
  try {
    const raw = localStorage.getItem(attachKeyV73(orderId));
    if (!raw) return [];
    return JSON.parse(raw).files || [];
  } catch (error) { return []; }
}
window.loadOrderAttachmentsV73 = loadOrderAttachmentsV73;
window.saveOrderAttachmentsV73 = saveOrderAttachmentsV73;

function pruneOrderAttachmentsV73(aggressive = false) {
  const limit = Date.now() - attachKeepDaysV73() * 86400000;
  const liveIds = new Set((state?.orders || []).map(order => String(order.id)));
  let removed = 0;
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(attachPrefixV73())) continue;
    const orderId = key.slice(attachPrefixV73().length);
    let stamp = 0;
    try { stamp = Date.parse(JSON.parse(localStorage.getItem(key)).at) || 0; } catch (error) { stamp = 0; }
    const orphan = !liveIds.has(orderId);
    if (orphan || stamp < limit || (aggressive && stamp < Date.now() - 2 * 86400000)) {
      localStorage.removeItem(key); removed++;
    }
  }
  return removed;
}
window.pruneOrderAttachmentsV73 = pruneOrderAttachmentsV73;

/* V72 – EGY KATTINTÁS = TELJES TARTALOM KIJELÖLVE

   Az egész oldalon érvényes, az admin és a sofőri felületen egyaránt: ha egy
   írható mezőbe kattintasz, a benne lévő szöveg kijelölődik, tehát gépeléssel
   azonnal felülírható. Nem kell törölgetni.

   Két dolog szándékosan kimarad:
     - a TÖBBSOROS megjegyzésmezők (textarea), mert ott egy véletlen gépelés
       az egész szöveget eldobná
     - a már fókuszban lévő mező, hogy a második kattintással a kurzort
       oda tudd tenni, ahova akarod

   A mouseup alapértelmezését elnyomjuk, különben a böngésző az egér
   felengedésekor visszavenné a kijelölést. */
const SELECT_ON_FOCUS_TYPES = new Set(['text', 'search', 'number', 'tel', 'email', 'url', 'password']);

function shouldSelectOnFocusV72(el) {
  if (!el || el.tagName !== 'INPUT' || el.readOnly || el.disabled) return false;
  return SELECT_ON_FOCUS_TYPES.has((el.type || 'text').toLowerCase());
}

function installSelectOnFocusV72(root = document) {
  if (root.__selectOnFocusV72) return;
  root.__selectOnFocusV72 = true;
  let justFocused = null;
  root.addEventListener('focusin', event => {
    const el = event.target;
    if (!shouldSelectOnFocusV72(el)) return;
    justFocused = el;
    // a kijelölés a következő képkockában marad meg megbízhatóan
    requestAnimationFrame(() => { try { el.select(); } catch (error) { /* nem kritikus */ } });
  });
  root.addEventListener('mouseup', event => {
    if (event.target === justFocused) { event.preventDefault(); justFocused = null; }
  });
  root.addEventListener('focusout', event => { if (event.target === justFocused) justFocused = null; });
}
window.installSelectOnFocusV72 = installSelectOnFocusV72;
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => installSelectOnFocusV72());
  else installSelectOnFocusV72();
}

/* V71 – EGYSÉGES DÁTUMBEVITEL A TÉTELSOROKBAN

   Ugyanaz a viselkedés, mint az űrlapokon: négy számjegy után a kurzor a
   hónapra ugrik, kettő után a napra, és üres mezőben a Backspace visszalép.
   Az áthelyezés csak akkor indul, ha mind a három mező ki van töltve, és a
   hármas valódi dátumot ad. */
function bindItemDatePartsV71(){
  document.querySelectorAll('.item-date-parts').forEach(group=>{
    if(group.dataset.bound==='1')return;
    group.dataset.bound='1';
    const [orderId,itemId]=String(group.dataset.itemDate||'').split('::');
    const inputs=[...group.querySelectorAll('input')];
    if(inputs.length!==3)return;
    const [y,m,d]=inputs;
    const commit=()=>{
      const year=y.value.padStart(4,'0'),month=m.value.padStart(2,'0'),day=d.value.padStart(2,'0');
      if(y.value.length!==4||!m.value||!d.value)return;
      const value=`${year}-${month}-${day}`;
      const parsed=new Date(value+'T12:00:00');
      if(isNaN(parsed)||localISO(parsed)!==value)return;   // 02-31 és társai
      const rec=backlogRecordForItem(orderId,itemId);
      if(rec)rescheduleMovedItem(orderId,itemId,value);
      else setItemMoveDate(orderId,itemId,value);
    };
    [[y,4,m],[m,2,d],[d,2,null]].forEach(([el,max,next],index)=>{
      el.addEventListener('input',()=>{
        el.value=el.value.replace(/\D/g,'').slice(0,max);
        if(el.value.length===max&&next){next.focus();next.select()}
        if(el.value.length===max&&!next)commit();
      });
      el.addEventListener('keydown',event=>{
        if(event.key==='Backspace'&&!el.value&&index>0){inputs[index-1].focus();event.preventDefault()}
        if(event.key==='Enter'){event.preventDefault();commit()}
      });
      el.addEventListener('blur',()=>setTimeout(commit,0));
    });
  });
}
window.bindItemDatePartsV71=bindItemDatePartsV71;

function bindV21MoveDateParts(){
  const y=$('#moveYear'),m=$('#moveMonth'),d=$('#moveDay');
  const btn=$('#applyMoveDateAll');
  if(!y||!m||!d||!btn)return;
  // Az Áthelyezés akkor is elérhető, ha a fejléc üres, de a tételek mellett
  // van saját dátum – a hátralék tételenként ütemezhető.
  const anyItemDate=()=>{
    const o=state.orders.find(x=>x.id===currentItemsOrderId);
    return !!o&&(o.items||[]).some(it=>!it.received&&(it.moveTargetDate||'').trim());
  };
  const update=()=>{btn.disabled=!validMoveTargetFromInputs('move')};
  // V71: ugyanaz a viselkedés, mint a többi dátummezőnél – ugrás előre, és
  // üres mezőben a Backspace visszalép az előzőre.
  const parts=[y,m,d];
  [[y,4,m],[m,2,d],[d,2,null]].forEach(([el,max,next],index)=>{
    el.addEventListener('input',()=>{el.value=el.value.replace(/\D/g,'').slice(0,max);if(el.value.length===max&&next){next.focus();next.select()}update()});
    el.addEventListener('keydown',event=>{
      if(event.key==='Backspace'&&!el.value&&index>0){
        event.preventDefault();
        const prev=parts[index-1];
        prev.focus();
        if(prev.setSelectionRange)prev.setSelectionRange(prev.value.length,prev.value.length);
      }
    });
    el.addEventListener('change',update);
  });
  btn.onclick=applyMoveDateToAllItems;
  update();
}
function openItems(id){
  const o=state.orders.find(x=>x.id===id);if(!o)return;window.markUserCommentRead?.(id);currentItemsOrderId=id;(o.items||[]).forEach(ensureItemId);
  $('#itemsTitle').textContent=`${(typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||''))} · Tételek`;
  $('#itemMovePanel').innerHTML=`<div class="move-controls"><div class="date-parts"><input id="moveYear" inputmode="numeric" maxlength="4" placeholder="ÉÉÉÉ" aria-label="Alapértelmezett áthelyezési év"><span>–</span><input id="moveMonth" inputmode="numeric" maxlength="2" placeholder="HH" aria-label="Áthelyezés hónapja"><span>–</span><input id="moveDay" inputmode="numeric" maxlength="2" placeholder="NN" aria-label="Áthelyezés napja"></div><button id="applyMoveDateAll" class="move-items-btn" type="button" title="Minden kipipálatlan tétel áthelyezése a fenti napra">Mindet erre a napra</button><button type="button" class="move-items-btn v139-undated-btn" onclick="moveUncheckedToUndatedV139('${o.id}')" title="A kipipálatlan tételek a Hátralékba kerülnek dátum nélkül – később ütemezhetők">Hátralékba dátum nélkül</button></div>`;
  const itemRowsHtml=((o.items||[]).length?`<div class="item-grid-head"><span></span><span>Tétel</span><span>Hiányzik</span><span>Hátralék napja</span></div>`:'')+(o.items||[]).map((it,i)=>{
    /* V58: az alapállapot a letisztult sor. A pipa azt jelenti, hogy a tételt
       HIÁNYTALANUL megkapta – nem kell minden sort végigpipálni ahhoz, hogy
       használható legyen a nézet. A hiányt külön kell jelezni: a "Hiányzik"
       gombbal nyílnak meg a mennyiség- és dátummezők. Ha egy tétel már
       áthelyezésre került, a mezők maguktól látszanak. */
    const rec=backlogRecordForItem(o.id,it._id);
    const shortage=!!rec||it.shortageOpen===true||(it.missingQty!==''&&it.missingQty!=null);
    const open=!it.received&&shortage;
    /* V60: a mennyiségmező kap saját cellát, mellette a mértékegység és a
       rendelt darabszám, hogy egyértelmű legyen, mit kell beírni. */
    const qtyCell=open
      ? `<div class="item-qty-cell"><input class="missing-qty-input" type="number" min="0" step="any" placeholder="mind" aria-label="Nem kapott mennyiség" value="${esc(it.missingQty||'')}" oninput="updateMissingQty('${o.id}',${i},this.value)"><span class="item-qty-unit">${esc(it.unit||'')} · rendelt: ${esc(it.qty)}</span></div>`
      : (it.received?'<span class="item-dash">—</span>':`<button type="button" class="item-shortage-btn" onclick="openShortage('${o.id}','${esc(it._id)}')">Hiányzik</button>`);
    const dateCell=open
      ? (() => {
          /* V71: a natív <input type="date"> mar az elso beirt szamjegynel
             change esemenyt kuld, ezert a tetel azonnal atkerult a honap
             ELSEJERE. Helyette harom kulon mezo all: ev, honap, nap.
             A kurzor magatol ugrik tovabb, es az athelyezes CSAK akkor indul,
             amikor mind a harom ki van toltve es ervenyes datumot ad. */
          const current = String(it.moveTargetDate || rec?.movedToDate || '');
          const [cy, cm, cd] = current ? current.split('-') : ['', '', ''];
          const fn = rec ? 'rescheduleMovedItem' : 'setItemMoveDate';
          const key = `${o.id}::${esc(it._id)}`;
          return `<div class="item-date-cell">
            <div class="date-parts item-date-parts" data-item-date="${key}">
              <input inputmode="numeric" maxlength="4" placeholder="ÉÉÉÉ" aria-label="Hátralék éve" value="${esc(cy)}">
              <span>–</span>
              <input inputmode="numeric" maxlength="2" placeholder="HH" aria-label="Hátralék hónapja" value="${esc(cm)}">
              <span>–</span>
              <input inputmode="numeric" maxlength="2" placeholder="NN" aria-label="Hátralék napja" value="${esc(cd)}">
            </div>
            ${rec ? `<button type="button" class="item-undo" title="Áthelyezés visszavonása" onclick="undoBacklogMove('${o.id}','${esc(it._id)}')">Vissza</button>`
                  : `<button type="button" class="item-undo" title="Mégsem hiányzik" onclick="closeShortage('${o.id}','${esc(it._id)}')">Mégsem</button>`}
          </div>`;
        })()
      : '<span class="item-dash">—</span>';
    /* ===== V99 – EGY TÉTEL EGY KÁRTYA ==============================

       A korábbi négyoszlopos rács (jelölőnégyzet | név | hiányzik | dátum)
       telefonon összetorlódott: a név ráfutott a jelölőnégyzetre, a mezők
       9-11 pixelesek lettek, és a hiányzás megnyitásakor a sor szerkezete
       megváltozott – ezért nézett ki másképp a nyitott és a zárt sor.

       Helyette kártyák: a név teljes szélességben, a hiányzás pedig a
       kártyán BELÜL nyílik ki, két mezővel. A mennyiség egy cella, a dátum
       egy cella (három résszel, ahogy az adminon – a kurzor magától lép). */
    const nev=esc(it.description||it.productName||it.name||'Tétel');
    const alcim=`${esc(it.code||'Cikkszám nélkül')} · ${esc(it.qty)} ${esc(it.unit)}${it.longMaterial?' · hosszú szál':''}${it.viaV153?' · <b class="v153-via">✓ máshol megjött</b>':(it.deductedV153?` · <span class="v153-ded">${esc(it.deductedV153)} ${esc(it.unit||'')} máshol megjött (rendelt: ${esc(it.baseQtyV153||'')})</span>`:'')}`;
    const megjegyzes=esc(itemNoteValue(it));
    const allapot=it.received?'v99-ok':(open?'v99-hiany':'');
    return `<article class="v99-item ${allapot}">
      <div class="v99-head">
        <button type="button" class="v99-tick" aria-pressed="${it.received?'true':'false'}"
          title="Hiánytalanul megkapta" onclick="toggleItem('${o.id}',${i},${it.received?'false':'true'})">
          ${it.received?'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>':''}
        </button>
        <span class="v99-main">
          <span class="v99-name">${nev}</span>
          <span class="v99-sub">${alcim}${it.received?' · megvan':''}</span>
        </span>
        ${it.received||open?'':`<button type="button" class="v99-miss" onclick="openShortage('${o.id}','${esc(it._id)}')">Hiányzik</button>`}
      </div>
      ${open?`<div class="v99-panel">
        <label class="v99-field"><span>Mennyi hiányzik?</span>
          <input class="missing-qty-input" type="number" min="0" step="any" placeholder="mind"
            aria-label="Hiányzó mennyiség" value="${esc(it.missingQty??'')}"
            oninput="updateMissingQty('${o.id}',${i},this.value)"></label>
        <label class="v99-field"><span>Mikor jön meg?</span>
          <span class="v99-date item-date-parts" data-item-date="${o.id}::${esc(it._id)}">
            <input inputmode="numeric" maxlength="4" placeholder="ÉÉÉÉ" aria-label="Év"
              data-part="year" value="${esc(String(rec?.targetDate||'').slice(0,4))}">
            <span aria-hidden="true">–</span>
            <input inputmode="numeric" maxlength="2" placeholder="HH" aria-label="Hónap"
              data-part="month" value="${esc(String(rec?.targetDate||'').slice(5,7))}">
            <span aria-hidden="true">–</span>
            <input inputmode="numeric" maxlength="2" placeholder="NN" aria-label="Nap"
              data-part="day" value="${esc(String(rec?.targetDate||'').slice(8,10))}">
          </span></label>
        <button type="button" class="v99-cancel" onclick="closeShortage('${o.id}','${esc(it._id)}')">Mégsem</button>
      </div>`:''}
      ${megjegyzes||open?`<label class="v99-note"><textarea placeholder="Tétel megjegyzés"
        oninput="updateItemNote('${o.id}',${i},this.value)">${megjegyzes}</textarea></label>`:''}
    </article>`;
  }).join('');
  /* V65: van olyan fuvar, ahol nincs konkrét tétel, csak egy elvégzendő
     feladat. A megjegyzés ezért a Tételek ablak tetején is megjelenik, és ha
     nincs egyetlen tétel sem, az áll a lista helyén. */
  const manualNote=String(o.manualItems||'').trim();
  const noteBlock=manualNote?`<div class="v65-manual-note"><b>Megjegyzés:</b> ${esc(manualNote)}</div>`:'';
  const emptyBlock=((o.items||[]).length||manualNote)?'':'<div class="notice">Nincs tétel.</div>';
  $('#itemsBody').innerHTML=noteBlock+`<div class="item-attachments-toolbar"><button type="button" class="secondary item-pdf-button" onclick="openOrderPdfAttachments('${o.id}')">📎 Mellékletek megnyitása</button><div id="itemAttachments" class="item-attachments"><small>Mellékletek betöltése…</small></div></div>`+itemRowsHtml+emptyBlock;
  bindV21MoveDateParts();bindItemDatePartsV71();if(!$('#itemsDialog').open)$('#itemsDialog').showModal(); if(window.renderOrderPdfAttachments) window.renderOrderPdfAttachments([o.id],'itemAttachments')
}
window.openItems=openItems;

/* V57 – az automatikus áthelyezés VISSZAVONHATÓ és ÁTÜTEMEZHETŐ.

   A dátum beírása azonnal mozgat, ezért kell hozzá javítási lehetőség.
   Mindkét felületen (admin és sofőr) ugyanabban a tételablakban:
     - az áthelyezett tétel dátuma átírható -> átkerül a másik napra
     - a "Vissza" gomb visszateszi az eredeti napra és törli a hátralékot
   A Hátralék fülön ugyanez a két művelet elérhető.
*/
/* V58 – a hiány jelzésének nyitása és visszavonása egy tételen. */
window.openShortage = (orderId, itemId) => {
  const o = state.orders.find(x => x.id === orderId); if (!o) return;
  const it = (o.items || []).find(x => String(x._id) === String(itemId)); if (!it) return;
  it.shortageOpen = true; it.received = false;
  save(false); openItems(orderId);
};
window.closeShortage = (orderId, itemId) => {
  const o = state.orders.find(x => x.id === orderId); if (!o) return;
  const it = (o.items || []).find(x => String(x._id) === String(itemId)); if (!it) return;
  it.shortageOpen = false; it.missingQty = ''; it.moveTargetDate = '';
  save(false); openItems(orderId);
};

function backlogRecordForItem(orderId, itemId) {
  return (state.backlog || []).find(b => b.targetOrderId === orderId && String(b.itemId) === String(itemId)) || null;
}
window.backlogRecordForItem = backlogRecordForItem;

/* Áthelyezett tétel átütemezése másik napra. */
/* ===== V122 – HAVI NAPTÁR ===========================================

   A teljes hónap egyetlen képernyőn marad. Telefonon a cellák csak a
   legfontosabb jelölőket mutatják; a napra koppintva a részletes fuvar- és
   megjegyzéslista nyílik meg. */
let calMonthV121 = '';

function calMonthStartV121(){
  const alap = calMonthV121 || (typeof selectedDate === 'function' ? selectedDate() : '') || new Date().toISOString().slice(0,10);
  return alap.slice(0,7) + '-01';
}

/* ===== V126 – KÉT CÉG: STAND 98 ÉS STAND FUTURE =====================

   A fuvarok két céghez tartozhatnak. Az alapértelmezés MINDIG a Stand 98 –
   így a meglévő több száz fuvar és minden új felvitel változatlan marad,
   amíg valaki kifejezetten át nem állítja.

   A cég a fuvar tulajdonsága, nem a sofőré: ugyanaz a sofőr viszi mindkettőt.
   A visszáru és a hátralék örökli az eredeti fuvar cégét. */


/* ===== V125 – A NAPTÁR A NAPOKAT SZÍNEZI =============================

   A havi nézetben nem a fuvarok felsorolása a lényeg – az olvashatatlan egy
   képernyőn. Ami egy pillantásból kell: HOL lesz dolgunk aznap.

   zöld  – minden fuvar budapesti, oda-vissza
   piros – van vidéki felrakó vagy lerakó (több idő, több km)
   vegyes – mindkettő előfordul aznap

   A budapesti cím felismerése az irányítószámból megy: 1011-től 1239-ig
   minden budapesti kerület. Ha nincs irányítószám, a város nevét nézzük. */
/* V159: a „zöld” terület Budapest ÉS a környéke: a Deák tértől számított kb.
   40 km-es körön belüli települések (pl. Szentendre, Budaörs, Törökbálint,
   Biatorbágy, Szigetszentmiklós, Dunaharaszti, Maglód, Monor). A címekhez
   ritkán van koordináta, ezért a település nevéből (vagy a budapesti
   irányítószámból) döntünk. Ami ezen kívül esik: piros. */
function budapestiCimV125(cim){
  const szoveg = String(cim || '').trim();
  if (!szoveg) return null;                      // nem tudjuk eldönteni
  const irsz = szoveg.match(/\b(\d{4})(?!\d)/) || szoveg.match(/^(\d{4})/);
  if (irsz && +irsz[1] >= 1011 && +irsz[1] <= 1239) return true;
  if (/\bbp\b/i.test(szoveg)) return true;
  const KORON_BELUL = ('alcsutdoboz alsonemedi aporka bag baracska biatorbagy bicske budajeno budakalasz budakeszi budaors ' +
  'bugyi csevharaszt csobanka csomad csomor delegyhaza diosd domony dunabogdany dunaharaszti dunakeszi dunavarsany ' +
  'ecser ercsi erd etyek felsopakony fot galgamacsa god godollo gomba gyal gyermely gyomro gyuro halasztelek ' +
  'herceghalom inarcs isaszeg ivancsa kajaszo kerepes kisoroszi kistarcsa kiskunlachaza leanyfalu maglod ' +
  'majoshaza many martonvasar mende mogyorod monor nagykovacsi nagytarcsa ocsa orbottyan paty pecel perbal peteri ' +
  'pilisborosjeno piliscsaba pilisjaszfalu pilisszanto pilisszentivan pilisszentkereszt pilisvorosvar pocsmegyer ' +
  'pomaz pusztazamor rackeresztur remeteszolos solymar soskut sulysap szada szentendre szigetbecse szigetcsep ' +
  'szigethalom szigetmonostor szigetszentmarton szigetszentmiklos szigetujfalu szod tahitotfalu tahi taksony ' +
  'tarnok telki tinnye tok tokol tordas torokbalint ullo urom vac vacratot vackisujfalu vasad vecses veresegyhaz ' +
  'visegrad zsambek budapest').split(/\s+/).filter(Boolean);
  const t = ' ' + szoveg.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/(\d)([a-z])/g, '$1 $2').replace(/[^a-z0-9]+/g, ' ') + ' ';
  if (KORON_BELUL.some(nev => t.includes(' ' + nev + ' '))) return true;
  if (irsz) return false;                        // ismert, de a körön kívüli település
  /* irányítószám nélkül: ha a cím egy településnévvel kezdődik („Siófok,
     Vitorlás utca 16.”, „Felcsút”), az a körön kívül van */
  const elso = szoveg.split(',')[0].trim();
  const UTCA = ['utca', 'u', 'út', 'ut', 'tér', 'ter', 'körút', 'krt', 'köz', 'sor', 'fasor', 'sétány', 'park', 'telep', 'raktár', 'projekt'];
  if (elso && /^[A-Za-zÀ-ÿŐőŰű\s-]{2,40}$/.test(elso)
      && !elso.toLowerCase().split(/[\s.-]+/).some(szo => UTCA.includes(szo))) return false;
  return null;
}

/* Egy fuvar akkor budapesti, ha a FELRAKÓ és a LERAKÓ is az. */
function fuvarBudapestiV125(order){
  const fel = budapestiCimV125(order.pickupAddress || order.pickupName);
  const le = budapestiCimV125(order.dropAddress || order.projectAddress || order.projectName);
  if (fel === null || le === null) return null;  // hiányos cím: nem színezünk
  return fel && le;
}

/* A nap színe a rajta lévő fuvarokból. */
function napSzineV125(fuvarok){
  const allapotok = (fuvarok || []).map(fuvarBudapestiV125).filter(x => x !== null);
  if (!allapotok.length) return fuvarok?.length ? 'ismeretlen' : '';
  const budapesti = allapotok.filter(Boolean).length;
  if (budapesti === allapotok.length) return 'bp';
  if (budapesti === 0) return 'videk';
  return 'vegyes';
}

window.budapestiCimV125 = budapestiCimV125;
window.fuvarBudapestiV125 = fuvarBudapestiV125;
window.napSzineV125 = napSzineV125;

function renderCalendarV121(){
  const grid = $('#calGrid'); if (!grid) return;
  const elso = new Date(calMonthStartV121() + 'T12:00:00');
  const ev = elso.getFullYear(), ho = elso.getMonth();
  const cim = $('#calTitle');
  if (cim) cim.textContent = elso.toLocaleDateString('hu-HU', { year: 'numeric', month: 'short' });

  /* A hét hétfővel kezdődik, ahogy itthon szokás. */
  const elsoNap = (elso.getDay() + 6) % 7;
  const napokSzama = new Date(ev, ho + 1, 0).getDate();
  const ma = typeof today === 'function' ? today() : new Date().toISOString().slice(0,10);

  const hetSzam = Math.ceil((elsoNap + napokSzama) / 7);
  grid.style.setProperty('--weeks', hetSzam);
  const fejlec = [['H','hétfő'],['K','kedd'],['Sze','szerda'],['Cs','csütörtök'],['P','péntek'],['Szo','szombat'],['V','vasárnap']]
    .map(([rovid, nev]) => `<div class="v122-cal-head" aria-label="${nev}"><span>${rovid}</span><b>${nev}</b></div>`).join('');

  const cellak = [];
  for (let i = 0; i < elsoNap; i++) cellak.push('<div class="v122-cal-empty" aria-hidden="true"></div>');

  for (let nap = 1; nap <= napokSzama; nap++) {
    const datum = `${ev}-${String(ho + 1).padStart(2, '0')}-${String(nap).padStart(2, '0')}`;
    const hetvege = [0, 6].includes(new Date(datum + 'T12:00:00').getDay());
    const fuvarok = calendarOrdersForDateV122(datum);
    const megjegyzeses = fuvarok.filter(calendarOrderHasNoteV122).length;

    /* V125: a nap SZÍNE mondja meg, hol lesz dolgunk – a fuvarok felsorolása
       egy havi nézetben úgyis olvashatatlan. A részletek a napra kattintva
       jönnek elő, ugyanabban a felugró ablakban, mint eddig. */
    const szin = napSzineV125(fuvarok);

    /* A sofőrök pontjai megmaradnak: egy pillantásra látszik, ki dolgozik. */
    const soforKulcsok = [...new Set(fuvarok.map(order => {
      const sofor = (state.vehicles || []).find(v => v.id === order.vehicleId);
      return typeof v24DriverKey === 'function' ? v24DriverKey(sofor || {}) : (sofor?.driverName || '');
    }).filter(Boolean))];
    const pontok = soforKulcsok.slice(0, 4).map(kulcs => {
      const sofor = (state.vehicles || []).find(v => {
        const dk = typeof v24DriverKey === 'function' ? v24DriverKey(v || {}) : '';
        return (dk || v.driverName) === kulcs;
      });
      return `<i class="v122-cal-dot" data-driver="${esc(kulcs)}" title="${esc(sofor?.driverName || kulcs)}"></i>`;
    }).join('');

    cellak.push(`<div class="v121-cal-cell${hetvege ? ' v121-cal-weekend' : ''}${datum === ma ? ' v121-cal-today' : ''}"
      data-szin="${esc(szin)}" onclick="openCalendarDayV121('${datum}')" role="button" tabindex="0"
      title="${fuvarok.length ? `${fuvarok.length} fuvar · ${szin === 'bp' ? 'budapesti' : szin === 'videk' ? 'vidéki' : szin === 'vegyes' ? 'budapesti és vidéki' : 'hiányos cím'}` : 'Nincs fuvar'}">
      <div class="v121-cal-date">${nap}${fuvarok.length ? `<em>${fuvarok.length}</em>` : ''}</div>
      ${fuvarok.length ? `<div class="v125-cal-marks">${pontok}${fuvarok.some(o => isFutureOrderV126(o)) ? '<i class="v126-cal-dot" title="Stand Future fuvar is van ezen a napon"></i>' : ''}${megjegyzeses ? `<i class="v125-cal-note" title="${megjegyzeses} megjegyzés">✎</i>` : ''}</div>` : ''}
    </div>`);
  }

  grid.innerHTML = fejlec + cellak.join('');
}

function calendarOrdersForDateV122(datum){
  return (state.orders || []).filter(order => order.scheduleDate === datum)
    .sort((a, b) => (+a.sequence || 999) - (+b.sequence || 999));
}

function calendarOrderNotesV122(order){
  const notes=[];
  if(String(order?.note||'').trim())notes.push({label:'Fuvar',text:String(order.note).trim()});
  if(String(order?.pickupNote||'').trim())notes.push({label:'Felrakó',text:String(order.pickupNote).trim()});
  if(String(order?.driverNoteV111||'').trim())notes.push({label:'Sofőr',text:String(order.driverNoteV111).trim()});
  (order?.items||[]).forEach((item,index)=>{
    const note=typeof itemNoteValue==='function'?itemNoteValue(item):String(item?.itemNote||'');
    if(String(note||'').trim())notes.push({label:`${index+1}. tétel`,text:String(note).trim()});
  });
  (order?.deliveryReports||[]).forEach(report=>{
    if(String(report?.note||'').trim())notes.push({label:'Szállítólevél',text:String(report.note).trim()});
  });
  return notes;
}

function calendarOrderHasNoteV122(order){return calendarOrderNotesV122(order).length>0}

function stepCalendarV121(irany){
  const alap = new Date(calMonthStartV121() + 'T12:00:00');
  alap.setMonth(alap.getMonth() + irany);
  calMonthV121 = alap.toISOString().slice(0, 10);
  renderCalendarV121();
}

function openCalendarDayV121(datum){
  const dialog=$('#calendarDayDialog'),host=$('#calendarDayDetail');
  const elso=new Date(datum+'T12:00:00');
  const cim=$('#calendarDayTitle');
  if(cim)cim.textContent=elso.toLocaleDateString('hu-HU',{year:'numeric',month:'long',day:'numeric'});
  if(!dialog||!host)return openCalendarPlannerV122(datum);
  const fuvarok=calendarOrdersForDateV122(datum);
  host.innerHTML=fuvarok.length?fuvarok.map((order,index)=>{
    const sofor=(state.vehicles||[]).find(v=>v.id===order.vehicleId);
    const kulcs=typeof v24DriverKey==='function'?v24DriverKey(sofor||{}):'';
    const notes=calendarOrderNotesV122(order);
    return `<article class="v122-cal-detail" data-driver="${esc(kulcs)}"><header><span>${index+1}. fuvar</span><b class="v159-cal-link" role="link" tabindex="0" title="Megnyitás a főoldalon" onclick="v159OpenOrderOnPlanner('${esc(order.id)}','${datum}')" onkeydown="if(event.key==='Enter')v159OpenOrderOnPlanner('${esc(order.id)}','${datum}')">${esc((typeof orderLabelV145==='function'?orderLabelV145(order):(order?.orderNo||''))||'—')}</b><small>${esc(sofor?.driverName||'Nincs sofőr')}</small></header>
      <p><b>Felrakó:</b> ${esc(order.pickupName||'Nincs megadva')} · ${esc(order.pickupAddress||'')}</p>
      <p><b>Lerakó:</b> ${esc(order.projectName||'Egyedi úticél')} · ${esc(order.dropAddress||'')}</p>
      ${order.pickupFrom||order.dropFrom?`<p><b>Időablak:</b> ${esc([order.pickupFrom&&`felrakó ${order.pickupFrom}${order.pickupTo?`–${order.pickupTo}`:''}`,order.dropFrom&&`lerakó ${order.dropFrom}${order.dropTo?`–${order.dropTo}`:''}`].filter(Boolean).join(' · ') )}</p>`:''}
      ${notes.length?`<div class="v122-cal-notes"><b>Megjegyzések</b>${notes.map(note=>`<p><strong>${esc(note.label)}:</strong> ${esc(note.text)}</p>`).join('')}</div>`:'<p class="v122-cal-no-note">Nincs megjegyzés.</p>'}</article>`;
  }).join(''):'<div class="v122-cal-empty-day">Erre a napra nincs fuvar.</div>';
  const planner=$('#calendarOpenPlanner');if(planner)planner.onclick=()=>openCalendarPlannerV122(datum);
  if(typeof dialog.showModal==='function')dialog.showModal();
}

/* V159: a naptár felugró ablakában a rendelésszámra kattintva a főoldal nyílik
   arra a napra, és a fuvar buborékja odagörgetve, pár másodpercig kiemelve
   látszik. */
function v159OpenOrderOnPlanner(orderId,datum){
  openCalendarPlannerV122(datum);
  let tries=0;
  const find=()=>{
    const id=String(orderId);
    const el=[...document.querySelectorAll('#planner article.bubble[data-id], article.bubble[data-id]')]
      .find(x=>x.dataset.id===id||String(x.dataset.ids||x.dataset.orderIds||'').split(',').includes(id));
    if(!el){if(++tries<15)setTimeout(find,120);return}
    try{el.scrollIntoView({block:'center',behavior:'smooth'})}catch(_){el.scrollIntoView()}
    el.classList.remove('v159-flash');void el.offsetWidth;el.classList.add('v159-flash');
    setTimeout(()=>el.classList.remove('v159-flash'),3500);
  };
  setTimeout(find,60);
}
window.v159OpenOrderOnPlanner=v159OpenOrderOnPlanner;

function openCalendarPlannerV122(datum){
  const dialog=$('#calendarDayDialog');if(dialog?.open)dialog.close();
  if($('#workDate'))$('#workDate').value=datum;
  if(typeof render==='function')render();
  if(typeof showPage==='function')showPage('planner');
}

function bindCalendarV121(){
  if ($('#calPrev')) $('#calPrev').onclick = () => stepCalendarV121(-1);
  if ($('#calNext')) $('#calNext').onclick = () => stepCalendarV121(1);
  if ($('#calToday')) $('#calToday').onclick = () => { const ma=typeof today==='function'?today():new Date().toISOString().slice(0,10); calMonthV121 = ma.slice(0,7)+'-01'; renderCalendarV121(); };
}

window.renderCalendarV121 = renderCalendarV121;
window.openCalendarDayV121 = openCalendarDayV121;
window.bindCalendarV121 = bindCalendarV121;

/* ===== V121 – AMIT A SOFŐR MOZGATOTT, AZ LÁTSZIK ===================

   Ha a sofőr tesz át egy fuvart vagy egy hátralékos tételt másik napra, az
   adminnak tudnia kell róla – különben csak annyit lát, hogy a fuvar máshol
   van, és nem érti, miért.

   A jelölés megjegyzi, KI és MIKOR mozgatta, és a buborék zászlósorában
   jelenik meg. Az admin saját mozgatása NEM kap jelölést: arról tudsz. */
function markMovedByDriverV121(order, mit, targetDate, fromDate){
  if(!order)return;
  const profil=window.V44Online?.getProfile?.();
  if(!profil||String(profil.role||'')==='admin')return;   // az admin mozgatása nem jelölendő
  const movedAt=new Date().toISOString();
  order.movedByDriverV121={
    by: profil.display_name||profil.driver_key||profil.email||'sofőr',
    at: movedAt,
    what: mit||'fuvar',
    targetDate: targetDate||order.scheduleDate||'',
    /* V125: a buborékon az a nap érdekes, AHONNAN áthozták – azt keresed,
       amikor rájössz, hogy egy fuvar nem ott van, ahol vártad. A célnapot
       úgyis látod: az a nap, amit épp nézel. */
    fromDate: fromDate||''
  };
  order.localUpdatedAt=movedAt;
}
window.markMovedByDriverV121=markMovedByDriverV121;

/* V124 – az áthelyezett célfuvar buborékában mindkét felületen látszik a nap. */
function movedBubbleDateV124(order){
  if(!order)return '';
  const marker=order.movedByDriverV121;
  const linked=!!(order.movedFromOrderId||order.failedMovedFrom||marker?.targetDate||
    (typeof state!=='undefined'&&Array.isArray(state.backlog)&&state.backlog.some(b=>String(b.targetOrderId)===String(order.id))));
  const date=String(order.scheduleDate||marker?.targetDate||'').trim();
  if(!linked||!date)return '';
  return `<span class="tag moved-date-tag" title="Az áthelyezett fuvar dátuma">Áthelyezve: ${esc(date)}</span>`;
}
window.movedBubbleDateV124=movedBubbleDateV124;

function rescheduleMovedItem(orderId, itemId, newDate) {
  const target = (newDate || '').trim(); if (!target) return;
  const rec = backlogRecordForItem(orderId, itemId); if (!rec) return;
  const current = state.orders.find(o => o.id === orderId); if (!current) return;
  if (target === current.scheduleDate) return;
  const source = state.orders.find(o => o.id === rec.sourceOrderId);
  if (source && target === source.scheduleDate) return alert('Az új dátum nem lehet az eredeti nappal azonos. Használd a Vissza gombot.');
  const it = (current.items || []).find(x => String(x._id) === String(itemId)); if (!it) return;
  let dest = state.orders.find(o => o.scheduleDate === target && o.orderNo === current.orderNo
    && o.vehicleId === current.vehicleId && o.projectName === current.projectName
    && o.pickupName === current.pickupName && o.id !== current.id);
  if (!dest) { dest = { ...current, id: uid(), scheduleDate: target, items: [], completed: false, completedAt: '', sequence: 999, movedFromOrderId: rec.sourceOrderId }; state.orders.push(dest); }
  current.items = (current.items || []).filter(x => String(x._id) !== String(itemId));
  dest.items.push({ ...it, moveTargetDate: '' });
  rec.targetOrderId = dest.id;
  rec.movedToDate = target;
  rec.rescheduledAt = new Date().toISOString();
  if(typeof markMovedByDriverV121==='function')markMovedByDriverV121(dest,'hátralék',target,current.scheduleDate);
  save();
  if (document.getElementById('itemsDialog')?.open) {
    if (state.orders.some(o => o.id === orderId)) openItems(orderId); else openItems(dest.id);
  }
  alert(`${it.name} átütemezve erre a napra: ${target}.`);
}
window.rescheduleMovedItem = rescheduleMovedItem;

/* Téves áthelyezés visszavonása: a mennyiség visszakerül az eredeti napra. */
function undoBacklogMove(orderId, itemId) {
  const rec = backlogRecordForItem(orderId, itemId);
  if (!rec) return alert('Ehhez a tételhez nincs áthelyezési bejegyzés.');
  const current = state.orders.find(o => o.id === orderId);
  const source = state.orders.find(o => o.id === rec.sourceOrderId);
  if (!source) return alert('Az eredeti fuvar már nincs meg, ezért nem lehet visszavonni.');
  const it = (current?.items || []).find(x => String(x._id) === String(itemId));
  if (!it) return alert('A tétel már nincs meg ebben a fuvarban.');
  if (!confirm(`Visszavonod? ${it.name} ${it.qty} ${it.unit || ''} visszakerül erre a napra: ${source.scheduleDate}.`)) return;
  const twin = (source.items || []).find(x => x.code && x.code === it.code && x.name === it.name);
  if (twin) {
    twin.qty = formatQty(numericQty(twin.qty) + numericQty(it.qty));
    twin.received = false; twin.missingQty = ''; twin.moveTargetDate = '';
  } else {
    source.items = source.items || [];
    source.items.push({ ...it, _id: uid(), received: false, missingQty: '', moveTargetDate: '' });
  }
  source.completed = false;
  current.items = (current.items || []).filter(x => String(x._id) !== String(itemId));
  current.completed = (current.items || []).length > 0 && (current.items || []).every(x => x.received);
  state.backlog = (state.backlog || []).filter(b => b.id !== rec.id);
  save();
  if (document.getElementById('itemsDialog')?.open) {
    if (state.orders.some(o => o.id === orderId)) openItems(orderId); else openItems(source.id);
  }
  alert(`Visszavonva. ${it.name} újra a(z) ${source.scheduleDate} napon van.`);
}
window.undoBacklogMove = undoBacklogMove;

/* V57 – a hátralék ütemezése egy lépés.

   A sofőr a beszállítótól kapott információ alapján beírja a tétel mellé a
   dátumot, és a tétel AZONNAL átkerül arra a napra: létrejön (vagy
   kiegészül) az aznapi fuvar, és bekerül a Hátralék fülre. Nem kell külön
   Áthelyezés gombot nyomni.

   Ami átkerül: a hiányzó mennyiség. Ha nincs megadva, a teljes tétel.
   A megkapott rész az eredeti napon marad, kipipálva. */
function setItemMoveDate(orderId,itemId,value){
  const o=state.orders.find(x=>x.id===orderId);if(!o)return;
  const it=(o.items||[]).find(x=>String(x._id)===String(itemId));if(!it)return;
  const target=(value||'').trim();
  it.moveTargetDate=target;
  if(!target||it.received){save(false);return}
  if(target===o.scheduleDate){it.moveTargetDate='';save(false);return alert('Az új dátum nem lehet az eredeti nappal azonos.')}
  const result=moveSingleItemToDate(o,it,target);
  if(result.error){it.moveTargetDate='';save(false);return alert(result.error)}
  save();
  if(document.getElementById('itemsDialog')?.open&&state.orders.some(x=>x.id===orderId))openItems(orderId);
  alert(`${it.name}: ${result.qty} ${it.unit||''} áthelyezve erre a napra: ${target}.`);
}
/* Egyetlen tétel áthelyezése. Ugyanaz a logika, mint a tömeges
   áthelyezésnél, hogy a kétféle út ne tudjon szétcsúszni. */
function moveSingleItemToDate(o,it,target){
  ensureItemId(it);
  const total=numericQty(it.qty);
  const moveQty=it.missingQty===''||it.missingQty==null?total:numericQty(it.missingQty);
  if(moveQty<=0)return{error:`A(z) ${it.name} hiányzó mennyisége legyen nagyobb nullánál.`};
  if(total>0&&moveQty>total)return{error:`A(z) ${it.name} hiányzó mennyisége nem lehet több a rendelt mennyiségnél (${it.qty}).`};
  let targetOrder=state.orders.find(x=>x.scheduleDate===target&&x.orderNo===o.orderNo&&x.vehicleId===o.vehicleId&&x.projectName===o.projectName&&x.pickupName===o.pickupName&&x.movedFromOrderId===o.id);
  if(!targetOrder){targetOrder={...o,id:uid(),scheduleDate:target,items:[],completed:false,completedAt:'',sequence:999,movedFromOrderId:o.id,companyV126:(typeof orderCompanyV126==='function'?orderCompanyV126(o):'stand98')};state.orders.push(targetOrder)}
  const moved={...it,_id:uid(),qty:formatQty(moveQty),received:false,missingQty:'',moveTargetDate:''};
  targetOrder.items.push(moved);
  state.backlog=state.backlog||[];
  state.backlog.push({id:uid(),sourceOrderId:o.id,targetOrderId:targetOrder.id,itemId:moved._id,orderNo:o.orderNo,supplier:o.pickupName,projectName:o.projectName,code:it.code,name:it.name,itemNote:itemNoteValue(it),quantity:formatQty(moveQty),unit:it.unit,movedToDate:target,movedAt:new Date().toISOString()});
  if(typeof markMovedByDriverV121==='function')markMovedByDriverV121(targetOrder,'hátralék',target,o.scheduleDate);
  if(total>0&&moveQty<total){it.qty=formatQty(total-moveQty);it.received=true;it.missingQty='';it.moveTargetDate=''}
  else{o.items=(o.items||[]).filter(x=>String(x._id)!==String(it._id))}
  o.completed=(o.items||[]).length>0&&(o.items||[]).every(x=>x.received);
  return{qty:formatQty(moveQty)};
}
function applyMoveDateToAllItems(){
  const o=state.orders.find(x=>x.id===currentItemsOrderId);if(!o)return;
  const target=validMoveTargetFromInputs('move');
  if(!target)return alert('Előbb adj meg érvényes dátumot a fejlécben.');
  // A fő dátum csak azokra vonatkozik, ahol MÉG NINCS saját dátum, hogy egy
  // véletlen kattintás ne borítsa fel a már beállított egyedi napokat.
  const pending=(o.items||[]).filter(it=>!it.received&&!backlogRecordForItem(o.id,it._id));
  if(!pending.length)return alert('Nincs olyan kipipálatlan tétel, aminek még nincs dátuma.');
  if(target===o.scheduleDate)return alert('Az új dátum nem lehet az eredeti nappal azonos.');
  if(!confirm(`${pending.length} tétel áthelyezése erre a napra: ${target}?`))return;
  for(const it of pending.slice()){const r=moveSingleItemToDate(o,it,target);if(r.error){save();return alert(r.error)}}
  save();
  if(state.orders.some(x=>x.id===o.id))openItems(o.id);else $('#itemsDialog').close();
}
/* V56: a hátralék tételenként ütemezhető.
   Ha egy tételnek van saját dátuma, az az érvényes; ha nincs, a fejlécben
   megadott dátum. Így egy rendelés hiányzó tételei több napra is szétoszthatók,
   mert a hátralékot nem mindig egyszerre kapjuk meg. */
function moveUncheckedItemsFromDialog(){
  const o=state.orders.find(x=>x.id===currentItemsOrderId);if(!o)return;
  const fallback=validMoveTargetFromInputs('move');
  const moving=(o.items||[]).filter(i=>!i.received);
  if(!moving.length)return alert('Nincs áthelyezhető, kipipálatlan tétel.');
  const plan=[];
  for(const it of moving){
    ensureItemId(it);
    const target=(it.moveTargetDate||'').trim()||fallback;
    if(!target)return alert(`A(z) ${it.name} tételhez nincs dátum. Add meg a tétel mellett, vagy írj be egyet a fejlécbe és nyomd meg a Mindre gombot.`);
    if(target===o.scheduleDate)return alert(`A(z) ${it.name} tételnél az új dátum nem lehet az eredeti nappal azonos.`);
    const total=numericQty(it.qty),missing=it.missingQty===''||it.missingQty==null?total:numericQty(it.missingQty);
    if(missing<=0)return alert(`A(z) ${it.name} hiányzó mennyisége legyen nagyobb nullánál.`);
    if(total>0&&missing>total)return alert(`A(z) ${it.name} hiányzó mennyisége nem lehet több a rendelt mennyiségnél (${it.qty}).`);
    plan.push({it,target,total,moveQty:missing});
  }
  const dates=[...new Set(plan.map(p=>p.target))].sort();
  const summary=dates.map(d=>`${d}: ${plan.filter(p=>p.target===d).length} tétel`).join('\n');
  if(!confirm(`${plan.length} tétel hiányzó mennyiségének áthelyezése:\n${summary}`))return;
  const keep=[],movedIds=new Set();
  for(const target of dates){
    let targetOrder=state.orders.find(x=>x.scheduleDate===target&&x.orderNo===o.orderNo&&x.vehicleId===o.vehicleId&&x.projectName===o.projectName&&x.pickupName===o.pickupName&&x.movedFromOrderId===o.id);
    if(!targetOrder){targetOrder={...o,id:uid(),scheduleDate:target,items:[],completed:false,completedAt:'',sequence:999,movedFromOrderId:o.id,companyV126:(typeof orderCompanyV126==='function'?orderCompanyV126(o):'stand98')};state.orders.push(targetOrder)}
    if(typeof markMovedByDriverV121==='function')markMovedByDriverV121(targetOrder,'hátralék',target,o.scheduleDate);
    for(const p of plan.filter(x=>x.target===target)){
      const it=p.it;
      const moved={...it,_id:uid(),qty:formatQty(p.moveQty),received:false,missingQty:'',moveTargetDate:''};
      targetOrder.items.push(moved);
      state.backlog.push({id:uid(),sourceOrderId:o.id,targetOrderId:targetOrder.id,itemId:moved._id,orderNo:o.orderNo,supplier:o.pickupName,projectName:o.projectName,code:it.code,name:it.name,itemNote:itemNoteValue(it),quantity:formatQty(p.moveQty),unit:it.unit,movedToDate:target,movedAt:new Date().toISOString()});
      movedIds.add(String(it._id));
      if(p.total>0&&p.moveQty<p.total){it.qty=formatQty(p.total-p.moveQty);it.received=true;it.missingQty='';it.moveTargetDate='';keep.push(it)}
    }
  }
  (o.items||[]).forEach(it=>{if(it.received&&!movedIds.has(String(it._id))&&!keep.includes(it))keep.push(it)});
  o.items=keep;o.completed=o.items.length>0&&o.items.every(i=>i.received);
  $('#itemsDialog').close();save();
  alert(`A hiányzó mennyiségek átkerültek a Hátralék menübe:\n${summary}`);
}

function backlogDateEditor(b){
  const [y,m,d]=(b.movedToDate||'---').split('-');
  return `<div class="backlog-date-editor" onclick="event.stopPropagation()"><input id="by-${b.id}" inputmode="numeric" maxlength="4" value="${esc(y||'')}" placeholder="ÉÉÉÉ"><input id="bm-${b.id}" inputmode="numeric" maxlength="2" value="${esc(m||'')}" placeholder="HH"><input id="bd-${b.id}" inputmode="numeric" maxlength="2" value="${esc(d||'')}" placeholder="NN"><button type="button" onclick="rescheduleBacklog('${b.id}')">Ütemezés</button></div>`;
}
/* V57 – ÚJRATERVEZETT HÁTRALÉK NÉZET

   A régi nézet tételsoros tábla volt: ha egy fuvarból négy tétel csúszott,
   négy különálló sor lett, és nem látszott, hogy összetartoznak.

   Az új nézet a döntéshez szükséges kérdésre válaszol: MI CSÚSZOTT MEG, és
   MELYIK NAPON MI JÖN. Ezért:
     - felül külön szekció a LEJÁRT tételeknek (a dátum elmúlt, nem érkezett)
     - alatta napokra bontva, azon belül beszállítónként csoportosítva
     - soronként egy "Megérkezett" gomb: kipipálja a tételt a célfuvarban
       és lezárja a hátralékot, navigálás nélkül
     - az árva tételek (a forrásfuvart törölték) külön jelölést kapnak
*/
function backlogStatus(b, today) {
  if (b.orphanSource) return 'orphan';
  if (!b.movedToDate) return 'undated';
  if (b.movedToDate < today) return 'overdue';
  if (b.movedToDate === today) return 'today';
  return 'upcoming';
}
function backlogReceived(b) {
  const o = state.orders.find(x => x.id === b.targetOrderId);
  return !!o?.items?.find(i => String(i._id) === String(b.itemId))?.received;
}
window.markBacklogArrived = id => {
  const b = (state.backlog || []).find(x => x.id === id); if (!b) return;
  const o = state.orders.find(x => x.id === b.targetOrderId);
  const it = o?.items?.find(x => String(x._id) === String(b.itemId));
  if (!it) return alert('A tétel már nincs meg a célfuvarban.');
  it.received = true;
  o.completed = (o.items || []).length > 0 && (o.items || []).every(x => x.received);
  state.resolvedBacklog = state.resolvedBacklog || [];
  state.resolvedBacklog.push({ ...b, resolvedAt: new Date().toISOString() });
  state.backlog = state.backlog.filter(x => x.id !== id);
  save();
};
function backlogGroupHtml(rows, today) {
  const bySupplier = {};
  for (const b of rows) (bySupplier[b.supplier || 'Ismeretlen beszállító'] ||= []).push(b);
  return Object.entries(bySupplier).map(([supplier, list]) => `
    <div class="bl-supplier">
      <div class="bl-supplier-head"><b>${esc(supplier)}</b><span>${list.length} tétel</span></div>
      ${list.map(b => `<div class="bl-item ${backlogStatus(b, today)}">
        <div class="bl-item-main">
          <div class="bl-item-name">${esc(b.name)}${b.code ? ` <span class="bl-code">${esc(b.code)}</span>` : ''}</div>
          <div class="bl-item-sub">${esc(b.quantity)} ${esc(b.unit)} · ${esc(b.orderLabel||b.orderNo)} · ${esc(b.projectName)}${b.orphanSource ? ' · <span class="bl-orphan">a forrásfuvart törölték</span>' : ''}${b.itemNote ? ` · ${esc(b.itemNote)}` : ''}</div>
        </div>
        ${backlogDateEditor(b)}
        <button type="button" class="bl-arrived" onclick="event.stopPropagation();markBacklogArrived('${esc(b.id)}')">Megérkezett</button>
        <button type="button" class="bl-undo" title="Áthelyezés visszavonása – a tétel visszakerül az eredeti napra" onclick="event.stopPropagation();undoBacklogMove('${esc(b.targetOrderId)}','${esc(b.itemId)}')">Vissza</button>
        <button type="button" class="bl-open" title="Ugrás a fuvarra" onclick="event.stopPropagation();openBacklogResult('${esc(b.targetOrderId)}','${esc(b.movedToDate)}')">↗</button>
      </div>`).join('')}
      ${backlogOrderButtonsV158(list)}
    </div>`).join('');
}
/* V158: rendelésenként egy „Mind megvan” gomb – mint a buborékon a zöld
   pipa: a rendelés összes itt lévő tétele egyszerre megérkezettnek jelölhető. */
function backlogOrderButtonsV158(list){
  const byOrder=new Map();
  for(const b of list){const k=String(b.orderLabel||b.orderNo||'—');if(!byOrder.has(k))byOrder.set(k,[]);byOrder.get(k).push(b.id)}
  return `<div class="v158-order-all">${[...byOrder.entries()].map(([label,ids])=>`<span class="v158-order-row"><b>${esc(label)}</b> · ${ids.length} tétel <button type="button" class="bl-arrived v158-all" onclick="event.stopPropagation();markBacklogOrderArrivedV158('${esc(ids.join(','))}')">✓ Mind megvan</button></span>`).join('')}</div>`;
}
window.markBacklogOrderArrivedV158=idsCsv=>{
  const ids=String(idsCsv||'').split(',').filter(Boolean);
  const list=(state.backlog||[]).filter(b=>ids.includes(String(b.id)));
  if(!list.length)return;
  const label=backlogRecordData(list[0]).orderLabel||list[0].orderNo||'';
  if(!confirm(`Megvan mind a ${list.length} tétel${label?` (${label})`:''}?`))return;
  let missing=0;
  state.resolvedBacklog=state.resolvedBacklog||[];
  for(const b of list){
    const o=state.orders.find(x=>x.id===b.targetOrderId);
    const it=o?.items?.find(x=>String(x._id)===String(b.itemId));
    if(!it){missing++;continue}
    it.received=true;it.missingQty='';
    o.completed=(o.items||[]).length>0&&o.items.every(x=>x.received);
    if(o.completed)delete o.manualOffV155;
    state.resolvedBacklog.push({...b,resolvedAt:new Date().toISOString()});
    state.backlog=state.backlog.filter(x=>x.id!==b.id);
  }
  save();renderBacklog();
  if(missing)alert(`${missing} tétel már nincs meg a célfuvarban, azokat nem lehetett megjelölni.`);
};
window.markUndatedGroupArrivedV158=gkey=>{
  const key=String(gkey||'').replace(/^g:/,'');
  const list=undatedEntriesV139('').filter(b=>`${b.orderNo||'—'}|${b.sourceOrderId}`===key);
  if(!list.length)return;
  if(!confirm(`Megvan mind a ${list.length} tétel (${list[0].orderNo||'—'})?`))return;
  state.resolvedBacklog=state.resolvedBacklog||[];
  const touched=new Set();
  for(const b of list){
    const source=state.orders.find(x=>x.id===b.sourceOrderId);
    if(b.virtualV139){
      const it=source?.items?.find(x=>String(x._id)===String(b.itemId));
      if(it){it.received=true;it.missingQty='';it.shortageOpen=false;touched.add(source)}
      continue;
    }
    /* a dátum nélküli bejegyzés: a tétel kipipálva visszakerül az eredeti
       fuvarba (ott teljesül), a hátralékból kikerül */
    if(source){
      const snap=b.itemSnapshotV139||{name:b.name,code:b.code,qty:b.quantity,unit:b.unit};
      const twin=(source.items||[]).find(x=>x.received&&x.code&&x.code===snap.code&&x.name===snap.name);
      if(twin)twin.qty=formatQty(numericQty(twin.qty)+numericQty(snap.qty));
      else{source.items=source.items||[];source.items.push({...snap,_id:uid(),received:true,missingQty:'',moveTargetDate:'',shortageOpen:false})}
      touched.add(source);
    }
    state.resolvedBacklog.push({...b,resolvedAt:new Date().toISOString()});
    state.backlog=state.backlog.filter(x=>x.id!==b.id);
  }
  for(const o of touched){o.completed=(o.items||[]).length>0&&o.items.every(x=>x.received);if(o.completed)delete o.manualOffV155}
  save();renderBacklog();
};
function renderBacklog() {
  const host = $('#backlogBody'); if (!host) return;
  const today = localISO(new Date());
  const q = norm($('#backlogSearch')?.value || '');
  const rows = (state.backlog || []).map(backlogRecordData)
    .filter(b => !backlogReceived(b))
    .filter(b => !q || norm(Object.values(b).join(' ')).includes(q));
  /* V139: a dátum nélküli hátralék és az elmúlt 30 nap ottfelejtett,
     kipipálatlan tételei külön, a lista tetején. */
  const undatedHtml = renderUndatedSectionV139(q);
  const dated = rows.filter(b => !b.undatedV139);
  if (!dated.length && !undatedHtml) { host.innerHTML = '<div class="notice">Nincs nyitott hátralék.</div>'; return; }
  rows.length = 0; rows.push(...dated);

  const overdue = rows.filter(b => ['overdue', 'orphan', 'undated'].includes(backlogStatus(b, today)));
  const rest = rows.filter(b => !overdue.includes(b));
  const byDate = {};
  for (const b of rest) (byDate[b.movedToDate] ||= []).push(b);

  const sections = [];
  if (overdue.length) {
    sections.push(`<section class="bl-day bl-overdue">
      <header class="bl-day-head"><b>Megcsúszott · ${overdue.length} tétel</b><span>dátum lejárt, hiányzik vagy árva</span></header>
      ${backlogGroupHtml(overdue, today)}</section>`);
  }
  for (const date of Object.keys(byDate).sort()) {
    const label = date === today ? `${date} · ma` : date;
    sections.push(`<section class="bl-day">
      <header class="bl-day-head"><b>${esc(label)}</b><span>${byDate[date].length} tétel</span></header>
      ${backlogGroupHtml(byDate[date], today)}</section>`);
  }
  host.innerHTML = undatedHtml + sections.join('');
  rows.forEach(b => bindBacklogDateInputs(b.id));
  host.querySelectorAll('[data-v139-date]').forEach(bindV139DateParts);
}

/* ===== V139 – DÁTUM NÉLKÜLI HÁTRALÉK ================================

   Eddig a Hátralékba csak dátummal lehetett tételt tenni; ha a dátum nem
   volt ismert, a tétel kipipálatlanul az elmúlt napi fuvaron maradt, és
   elveszett a szem elől. Most:
     - a Tételek ablakban „Hátralékba dátum nélkül”: a kipipálatlan tételek a
       hiányzó mennyiséggel a Hátralékba kerülnek, egyik napra sem;
     - a Hátralék menü tetején „Dátum nélkül – infóra vár” szakasz: üres
       dátummező, Ütemezés és Mára gomb, rendelésenként „Mindet erre a napra”;
     - ugyanitt az utolsó 30 nap nem teljesített fuvarjain ottfelejtett,
       kipipálatlan tételek („Elmúlt napon kipipálatlan”).

   A dátum nélküli bejegyzésnek nincs célfuvarja: a tétel adatait és a
   forrásfuvar fejlécét magában hordozza, és ütemezéskor jön létre (vagy
   bővül) a célnapi fuvar – ugyanúgy, mint a dátummal áthelyezett tételnél. */
/* V140: az állandók a függvényeken BELÜL vannak. A Hátralék rajzolása már
   az app.js betöltése közben lefut – egy itt, fájlszinten deklarált const
   ekkor még nem létezne („Cannot access … before initialization”), és a
   belépés elakadna. */
function undatedLookbackDaysV139(){return 30}
function orderHeaderV139(o){
  const h={...o};
  for(const k of ['items','deliveryReports','deliveryReportsDeletedV133','sourceMailReportIdsV135','sourceUploadFailedV135','sourceUploadPartialV136','completedAtV111','completedUndoneAtV132','threadV115','threadDeletedV115','sourceMail','sourceMailStrippedV155','movedByDriverV121','localUpdatedAt','onlineUpdatedAt'])delete h[k];
  return h;
}
function currentWorkdayV139(){return typeof normalizeWorkday==='function'?normalizeWorkday(today()):today()}

function moveUncheckedToUndatedV139(orderId){
  const o=state.orders.find(x=>x.id===(orderId||currentItemsOrderId));if(!o)return;
  const moving=(o.items||[]).filter(it=>!it.received);
  if(!moving.length)return alert('Nincs kipipálatlan tétel.');
  const plan=[];
  for(const it of moving){
    ensureItemId(it);
    const total=numericQty(it.qty),missing=it.missingQty===''||it.missingQty==null?total:numericQty(it.missingQty);
    if(missing<=0)return alert(`A(z) ${it.name} hiányzó mennyisége legyen nagyobb nullánál.`);
    if(total>0&&missing>total)return alert(`A(z) ${it.name} hiányzó mennyisége nem lehet több a rendelt mennyiségnél (${it.qty}).`);
    plan.push({it,total,moveQty:missing});
  }
  if(!confirm(`${plan.length} tétel hiányzó mennyisége a Hátralékba kerül DÁTUM NÉLKÜL.\nA Hátralék menüben adhatsz neki dátumot, amikor kiderül, mikor jön.`))return;
  state.backlog=state.backlog||[];
  const header=orderHeaderV139(o),now=new Date().toISOString(),keep=[],moved=new Set();
  for(const p of plan){
    const it=p.it;
    const snapshot={...it,_id:uid(),qty:formatQty(p.moveQty),received:false,missingQty:'',moveTargetDate:'',shortageOpen:false};
    state.backlog.push({id:uid(),undatedV139:true,sourceOrderId:o.id,targetOrderId:'',itemId:'',orderNo:o.orderNo,supplier:o.pickupName,projectName:o.projectName,
      code:it.code,name:it.name,itemNote:itemNoteValue(it),quantity:formatQty(p.moveQty),unit:it.unit,movedToDate:'',movedAt:now,
      sourceDateV139:o.scheduleDate||'',itemSnapshotV139:snapshot,orderHeaderV139:header});
    moved.add(String(it._id));
    if(p.total>0&&p.moveQty<p.total){it.qty=formatQty(p.total-p.moveQty);it.received=true;it.missingQty='';it.moveTargetDate='';it.shortageOpen=false;keep.push(it)}
  }
  (o.items||[]).forEach(it=>{if(it.received&&!moved.has(String(it._id))&&!keep.includes(it))keep.push(it)});
  o.items=keep;o.completed=o.items.length>0&&o.items.every(i=>i.received);
  $('#itemsDialog')?.close();save();
  alert(`${plan.length} tétel a Hátralékba került dátum nélkül.\nA Hátralék menü tetején, a „Dátum nélkül – infóra vár” részben ütemezheted.`);
}
window.moveUncheckedToUndatedV139=moveUncheckedToUndatedV139;

/* Az elmúlt 30 nap nem teljesített fuvarjain ottfelejtett tételek. */
function forgottenItemsV139(){
  const ma=today(),hatar=shiftDaysV139(ma,-undatedLookbackDaysV139()),out=[];
  for(const o of state.orders||[]){
    const d=String(o.scheduleDate||'');
    if(!d||d>=ma||d<hatar||o.completed)continue;
    for(const it of o.items||[]){
      if(it.received)continue;
      ensureItemId(it);
      /* a már áthelyezett (dátumos hátralék) tétel a saját szakaszában látszik */
      if(backlogRecordForItem(o.id,it._id))continue;
      out.push({virtualV139:true,id:`v-${o.id}-${it._id}`,sourceOrderId:o.id,itemId:it._id,orderNo:o.orderNo,supplier:o.pickupName,projectName:o.projectName,
        code:it.code,name:it.name,itemNote:itemNoteValue(it),quantity:(it.missingQty!==''&&it.missingQty!=null)?formatQty(numericQty(it.missingQty)):it.qty,unit:it.unit,sourceDateV139:d});
    }
  }
  return out;
}
function shiftDaysV139(iso,days){const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+days);return localISO(d)}
window.forgottenItemsV139=forgottenItemsV139;

function undatedEntriesV139(q=''){
  const saved=(state.backlog||[]).filter(b=>b.undatedV139);
  const all=[...saved,...forgottenItemsV139()];
  return q?all.filter(b=>norm([b.orderNo,b.supplier,b.projectName,b.code,b.name,b.itemNote,b.sourceDateV139].join(' ')).includes(q)):all;
}
window.undatedEntriesV139=undatedEntriesV139;

function driverNameV139(orderId,b){
  const o=state.orders.find(x=>x.id===orderId);
  const vid=o?.vehicleId||b?.orderHeaderV139?.vehicleId;
  const v=(state.vehicles||[]).find(x=>x.id===vid);
  return v?.driverName||v?.name||'';
}
function v139DateParts(key){
  return `<span class="v139-date" data-v139-date="${esc(key)}"><input inputmode="numeric" maxlength="4" placeholder="ÉÉÉÉ" aria-label="Év"><span>–</span><input inputmode="numeric" maxlength="2" placeholder="HH" aria-label="Hónap"><span>–</span><input inputmode="numeric" maxlength="2" placeholder="NN" aria-label="Nap"></span>`;
}
function bindV139DateParts(box){
  const parts=[...box.querySelectorAll('input')];
  parts.forEach((el,i)=>el.addEventListener('input',()=>{const max=i?2:4;el.value=el.value.replace(/\D/g,'').slice(0,max);if(el.value.length===max&&parts[i+1]){parts[i+1].focus();parts[i+1].select()}}));
}
function readV139Date(key){
  const box=document.querySelector(`[data-v139-date="${CSS.escape(key)}"]`);if(!box)return'';
  const [y,m,d]=[...box.querySelectorAll('input')].map(x=>x.value.trim());
  const target=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`,dt=new Date(target+'T12:00:00');
  if(y.length!==4||!m||!d||isNaN(dt)||localISO(dt)!==target)return'';
  return target;
}

function renderUndatedSectionV139(q){
  const entries=undatedEntriesV139(q);
  if(!entries.length)return'';
  const groups=new Map();
  for(const b of entries){const k=`${b.orderNo||'—'}|${b.sourceOrderId}`;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(b)}
  const html=[...groups.entries()].map(([k,list])=>{
    const first=list[0],driver=driverNameV139(first.sourceOrderId,first);
    const gkey=`g:${k}`;
    return `<div class="bl-supplier v139-group">
      <div class="bl-supplier-head"><b>${esc((typeof orderLabelV145==='function'?orderLabelV145(state.orders.find(x=>x.id===first.sourceOrderId)):'')||first.orderNo||'—')} · ${esc(first.supplier||'Ismeretlen beszállító')}</b><span>${esc(first.projectName||'')}${driver?` · ${esc(driver)}`:''}${first.sourceDateV139?` · eredetileg: ${esc(first.sourceDateV139)}`:''}</span><button type="button" class="bl-arrived v158-all" title="A rendelés összes itt lévő tétele megvan" onclick="markUndatedGroupArrivedV158('${esc(gkey)}')">✓ Mind megvan</button></div>
      ${list.map(b=>`<div class="bl-item v139-item ${b.virtualV139?'v139-forgotten':'v139-undated'}">
        <div class="bl-item-main">
          <div class="bl-item-name">${esc(b.name)}${b.code?` <span class="bl-code">${esc(b.code)}</span>`:''}</div>
          <div class="bl-item-sub">${esc(b.quantity)} ${esc(b.unit||'')}${b.itemNote?` · ${esc(b.itemNote)}`:''} · <span class="v139-tag">${b.virtualV139?`Elmúlt napon kipipálatlan · ${esc(b.sourceDateV139)}`:(b.midnightV153?'Éjfélkor került ide, dátum nélkül':'Hátralékban, dátum nélkül')}</span>${b.coveredV153?' · <span class="v153-tag">✓ máshol megjött – törölheted</span>':''}${b.orphanSource?' · <span class="bl-orphan">a forrásfuvart törölték</span>':''}</div>
        </div>
        <div class="backlog-date-editor v139-editor">${v139DateParts(b.id)}<button type="button" onclick="scheduleUndatedV139('${esc(b.id)}')">Ütemezés</button><button type="button" class="v139-today" onclick="scheduleUndatedV139('${esc(b.id)}',true)">Mára</button></div>
        ${b.virtualV139
          ?`<button type="button" class="bl-arrived" title="A tétel megvan – kipipálja az eredeti fuvarban" onclick="markForgottenReceivedV139('${esc(b.sourceOrderId)}','${esc(b.itemId)}')">Megvan</button>`
          :`<button type="button" class="bl-undo" title="Visszakerül az eredeti fuvarba kipipálatlanul" onclick="undoUndatedV139('${esc(b.id)}')">Vissza</button>`}
      </div>`).join('')}
      ${list.length>1?`<div class="v139-group-all"><span>Mind a ${list.length} tétel:</span>${v139DateParts(gkey)}<button type="button" onclick="scheduleUndatedGroupV139('${esc(gkey)}')">Mindet erre a napra</button><button type="button" class="v139-today" onclick="scheduleUndatedGroupV139('${esc(gkey)}',true)">Mindet mára</button></div>`:''}
    </div>`;
  }).join('');
  return `<section class="bl-day v139-section">
    <header class="bl-day-head"><b>Dátum nélkül – infóra vár · ${entries.length} tétel</b><span>adj meg dátumot, amikor kiderül, mikor jön</span></header>
    ${html}</section>`;
}

/* Egy tétel ütemezése. A virtuális (ottfelejtett) tétel a meglévő, dátumos
   áthelyezéssel megy; a mentett dátum nélküli bejegyzésből a célnapi fuvar
   most jön létre. */
function scheduleUndatedEntryV139(entry,target){
  if(entry.virtualV139){
    const o=state.orders.find(x=>x.id===entry.sourceOrderId);
    const it=o?.items?.find(x=>String(x._id)===String(entry.itemId));
    if(!o||!it)return{error:'A tétel már nincs meg az eredeti fuvarban.'};
    if(target===o.scheduleDate)return{error:'A tétel már ezen a napon szerepel – pipáld ki, ha megvan.'};
    return moveSingleItemToDate(o,it,target);
  }
  const b=(state.backlog||[]).find(x=>x.id===entry.id);if(!b)return{error:'A hátralék-bejegyzés már nincs meg.'};
  const source=state.orders.find(x=>x.id===b.sourceOrderId);
  const header=source?orderHeaderV139(source):(b.orderHeaderV139||null);
  if(!header)return{error:'A tételhez tartozó fuvar adatai nem találhatók.'};
  let dest=state.orders.find(x=>x.scheduleDate===target&&x.orderNo===header.orderNo&&x.vehicleId===header.vehicleId&&x.projectName===header.projectName&&x.pickupName===header.pickupName&&x.movedFromOrderId===b.sourceOrderId);
  if(!dest){dest={...header,id:uid(),scheduleDate:target,items:[],completed:false,completedAt:'',sequence:999,movedFromOrderId:b.sourceOrderId,companyV126:(typeof orderCompanyV126==='function'?orderCompanyV126(header):'stand98')};state.orders.push(dest)}
  const item={...(b.itemSnapshotV139||{name:b.name,code:b.code,qty:b.quantity,unit:b.unit}),_id:uid(),received:false,missingQty:'',moveTargetDate:''};
  dest.items=dest.items||[];dest.items.push(item);dest.completed=false;
  b.targetOrderId=dest.id;b.itemId=item._id;b.movedToDate=target;b.scheduledAtV139=new Date().toISOString();
  delete b.undatedV139;
  const forras={scheduleDate:source?.scheduleDate||b.sourceDateV139||''};
  if(typeof markMovedByDriverV121==='function')markMovedByDriverV121(dest,'hátralék',target,forras.scheduleDate);
  return{qty:b.quantity};
}
window.scheduleUndatedV139=(id,toToday=false)=>{
  const entry=undatedEntriesV139().find(x=>x.id===id);if(!entry)return;
  const target=toToday?currentWorkdayV139():readV139Date(id);
  if(!target)return alert('Adj meg érvényes dátumot ÉÉÉÉ–HH–NN formában.');
  const r=scheduleUndatedEntryV139(entry,target);
  if(r.error)return alert(r.error);
  save();renderBacklog();
  alert(`${entry.name}: ${r.qty||entry.quantity} ${entry.unit||''} ütemezve erre a napra: ${target}.`);
};
window.scheduleUndatedGroupV139=(gkey,toToday=false)=>{
  const k=gkey.replace(/^g:/,'');
  const list=undatedEntriesV139().filter(b=>`${b.orderNo||'—'}|${b.sourceOrderId}`===k);
  if(!list.length)return;
  const target=toToday?currentWorkdayV139():readV139Date(gkey);
  if(!target)return alert('Adj meg érvényes dátumot ÉÉÉÉ–HH–NN formában.');
  if(!confirm(`${list.length} tétel ütemezése erre a napra: ${target}?`))return;
  const hibak=[];
  for(const entry of list){const r=scheduleUndatedEntryV139(entry,target);if(r.error)hibak.push(`${entry.name}: ${r.error}`)}
  save();renderBacklog();
  alert(hibak.length?`Ütemezve, kivéve:\n${hibak.join('\n')}`:`${list.length} tétel ütemezve erre a napra: ${target}.`);
};
window.markForgottenReceivedV139=(orderId,itemId)=>{
  const o=state.orders.find(x=>x.id===orderId);const it=o?.items?.find(x=>String(x._id)===String(itemId));if(!it)return;
  it.received=true;it.missingQty='';it.shortageOpen=false;
  o.completed=(o.items||[]).length>0&&o.items.every(x=>x.received);
  save();renderBacklog();
};
window.undoUndatedV139=id=>{
  const b=(state.backlog||[]).find(x=>x.id===id&&x.undatedV139);if(!b)return;
  const source=state.orders.find(x=>x.id===b.sourceOrderId);
  if(!source)return alert('Az eredeti fuvar már nincs meg, ezért nem lehet visszatenni. Ütemezd egy napra.');
  if(!confirm(`Visszakerül az eredeti fuvarba (${source.scheduleDate}) kipipálatlanul: ${b.name} ${b.quantity} ${b.unit||''}?`))return;
  const snap=b.itemSnapshotV139||{name:b.name,code:b.code,qty:b.quantity,unit:b.unit};
  const twin=(source.items||[]).find(x=>x.code&&x.code===snap.code&&x.name===snap.name);
  if(twin){twin.qty=formatQty(numericQty(twin.qty)+numericQty(snap.qty));twin.received=false;twin.missingQty='';twin.moveTargetDate=''}
  else{source.items=source.items||[];source.items.push({...snap,_id:uid(),received:false,missingQty:'',moveTargetDate:''})}
  source.completed=false;
  state.backlog=state.backlog.filter(x=>x.id!==id);
  save();renderBacklog();
};

function bindBacklogDateInputs(id){
  const y=$(`#by-${id}`),m=$(`#bm-${id}`),d=$(`#bd-${id}`);if(!y||!m||!d)return;
  [[y,4,m],[m,2,d],[d,2,null]].forEach(([el,max,next])=>el.addEventListener('input',()=>{el.value=el.value.replace(/\D/g,'').slice(0,max);if(el.value.length===max&&next){next.focus();next.select()}}));
}
window.rescheduleBacklog=id=>{
  const b=state.backlog.find(x=>x.id===id);if(!b)return;
  const y=$(`#by-${id}`)?.value||'',m=$(`#bm-${id}`)?.value||'',d=$(`#bd-${id}`)?.value||'';
  const target=`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`,dt=new Date(target+'T12:00:00');
  if(y.length!==4||!m||!d||isNaN(dt)||localISO(dt)!==target)return alert('Adj meg érvényes dátumot ÉÉÉÉ–HH–NN formában.');
  const o=state.orders.find(x=>x.id===b.targetOrderId);if(!o)return alert('A hátralékhoz tartozó fuvar nem található.');
  if(o.scheduleDate===target)return alert('A fuvar már ezen a napon szerepel.');
  if(!confirm(`A teljes kapcsolódó fuvar áthelyezése erre a napra: ${target}?`))return;
  o.scheduleDate=target;
  (state.backlog||[]).filter(x=>x.targetOrderId===o.id).forEach(x=>x.movedToDate=target);
  save();renderBacklog();alert(`A hátralék és a hozzá tartozó fuvarbuborék átkerült a(z) ${target} napra.`)
};

function deleteEveryOrder(){
  const count=(state.orders||[]).length;if(!count)return alert('Nincs törölhető fuvar.');
  if(!confirm(`Biztosan törölni szeretnéd az összes, minden napon szereplő ${count} fuvart?`))return;
  if(prompt('Ez nem vonható vissza. Írd be pontosan: TÖRLÉS')?.trim().toUpperCase()!=='TÖRLÉS')return alert('A törlés megszakadt.');
  state.orders=[];state.backlog=[];state.failedTrips=[];state.routeStats={};state.geo={};
  save();alert('Minden fuvar, hátralék és meghiúsult fuvar törölve. A törzsadatok megmaradtak.')
}
(function installV21Handlers(){
  const btn=$('#deleteEveryOrderBtn');if(btn)btn.onclick=deleteEveryOrder;
  renderBacklog();
})();

/* ==================== V22 PATCH ==================== */
const V22_VERSION='V22';

function masterHeaderKey(v=''){return norm(v).replace(/\s+/g,' ')}
function sheetRowsByNames(wb,names){
  const target=wb.SheetNames.find(n=>names.some(x=>norm(n)===norm(x)))||wb.SheetNames.find(n=>names.some(x=>norm(n).includes(norm(x))));
  return target?XLSX.utils.sheet_to_json(wb.Sheets[target],{defval:''}):[];
}
function valueByHeaders(row,names){
  const entries=Object.entries(row);for(const name of names){const hit=entries.find(([k])=>masterHeaderKey(k)===masterHeaderKey(name));if(hit)return String(hit[1]??'').trim()}
  return '';
}
function exportMasterDataExcel(){
  const wb=XLSX.utils.book_new();
  const projects=[['Projekt neve','Cím','Alapértelmezett átvevő']];
  (state.projects||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'hu')).forEach(p=>projects.push([p.name||'',p.address||'',state.recipients.find(r=>r.id===p.defaultRecipientId)?.name||p.receiver||'']));
  const suppliers=[['Cégnév','Cím','Felrakói megjegyzés','Központi telephely']];
  (state.suppliers||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'hu')).forEach(s=>suppliers.push([s.name||'',s.address||'',s.pickupNote||'',s.isCentral?'Igen':'Nem']));
  const recipients=[['Név','Projekt','Telefon','E-mail']];
  (state.recipients||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'hu')).forEach(r=>recipients.push([r.name||'',r.project||'',r.phone||'',r.email||'']));
  const vehicles=[['Sofőr neve','Jármű neve / rendszám','Járműtípus','Indulási település','Aktív']];
  (state.vehicles||[]).forEach(v=>vehicles.push([v.driverName||'',v.name||'',v.type||'',v.homeCity||'',v.active!==false?'Igen':'Nem']));
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(projects),'Projektek');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(suppliers),'Beszállítók');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(recipients),'Átvevők');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(vehicles),'Autók');
  XLSX.writeFile(wb,`torzsadatok_${today()}.xlsx`);
}
function upsertByName(list,name,create,update){
  const existing=list.find(x=>norm(x.name)===norm(name));
  if(existing){update(existing);return 'updated'}list.push(create());return 'created';
}
async function importMasterDataExcel(file){
  try{
    const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true});
    const counts={created:0,updated:0,skipped:0};
    const suppliers=sheetRowsByNames(wb,['Beszállítók','Beszállítók törzs','Suppliers']);
    for(const row of suppliers){
      const name=valueByHeaders(row,['Cégnév','Cég neve','Beszállító','Név']);const address=valueByHeaders(row,['Cím','Telephely címe','Szállítási cím']);
      if(!name){counts.skipped++;continue}
      const result=upsertByName(state.suppliers,name,()=>({id:uid(),name,address,pickupNote:valueByHeaders(row,['Felrakói megjegyzés','Megjegyzés']),isCentral:/^(igen|i|true|1)$/i.test(valueByHeaders(row,['Központi telephely','Központi']))}),s=>{if(!s.manualOverride){s.address=address;s.pickupNote=valueByHeaders(row,['Felrakói megjegyzés','Megjegyzés'])||s.pickupNote||'';const c=valueByHeaders(row,['Központi telephely','Központi']);if(c)s.isCentral=/^(igen|i|true|1)$/i.test(c)}});counts[result]++;
    }
    const projects=sheetRowsByNames(wb,['Projektek','Projects']);
    for(const row of projects){
      const name=valueByHeaders(row,['Projekt neve','Projekt','Név']);if(!name){counts.skipped++;continue}const address=valueByHeaders(row,['Cím','Projekt címe']);const receiver=valueByHeaders(row,['Alapértelmezett átvevő','Átvevő']);
      const result=upsertByName(state.projects,name,()=>({id:uid(),name,address,defaultRecipientId:state.recipients.find(r=>norm(r.name)===norm(receiver))?.id||''}),p=>{p.address=address;if(receiver)p.defaultRecipientId=state.recipients.find(r=>norm(r.name)===norm(receiver))?.id||p.defaultRecipientId||''});counts[result]++;
    }
    const recipients=sheetRowsByNames(wb,['Átvevők','Recipients']);
    for(const row of recipients){
      const name=valueByHeaders(row,['Név','Átvevő neve']);const project=valueByHeaders(row,['Projekt','Projekt neve']);if(!name){counts.skipped++;continue}
      let r=state.recipients.find(x=>norm(x.name)===norm(name)&&norm(x.project||'')===norm(project||''));
      if(r){r.phone=valueByHeaders(row,['Telefon','Telefonszám']);r.email=valueByHeaders(row,['E-mail','Email']);counts.updated++}else{state.recipients.push({id:uid(),name,project,phone:valueByHeaders(row,['Telefon','Telefonszám']),email:valueByHeaders(row,['E-mail','Email'])});counts.created++}
    }
    const vehicles=sheetRowsByNames(wb,['Autók','Járművek','Vehicles']);
    for(const row of vehicles){
      const driverName=valueByHeaders(row,['Sofőr neve','Fuvaros neve','Sofőr']);const vehicleName=valueByHeaders(row,['Jármű neve / rendszám','Jármű neve','Rendszám']);if(!driverName&&!vehicleName){counts.skipped++;continue}
      let v=state.vehicles.find(x=>(vehicleName&&norm(x.name)===norm(vehicleName))||(!vehicleName&&norm(x.driverName)===norm(driverName)));
      const activeText=valueByHeaders(row,['Aktív']);const active=activeText?/^(igen|i|true|1)$/i.test(activeText):true;
      if(v){v.driverName=driverName||v.driverName;v.name=vehicleName||v.name;v.type=valueByHeaders(row,['Járműtípus','Típus'])||v.type;v.homeCity=valueByHeaders(row,['Indulási település','Település'])||v.homeCity;v.active=active;counts.updated++}else{state.vehicles.push({id:uid(),driverName,name:vehicleName||driverName,type:valueByHeaders(row,['Járműtípus','Típus'])||VEHICLE_TYPES[0],homeCity:valueByHeaders(row,['Indulási település','Település']),active});counts.created++}
    }
    state.masterDataVersion='v22-excel';state.aliases=state.aliases||{projects:{},suppliers:{}};
    save();alert(`Törzsadat import kész. Új: ${counts.created}, frissítve: ${counts.updated}, kihagyva: ${counts.skipped}.`)
  }catch(e){console.error(e);alert('A törzsadat Excel nem olvasható. Ellenőrizd a munkalapok és oszlopok nevét.')}
}

/* A SERPA cégnévhez kizárólag a törzsben tárolt címet rendeljük hozzá; a SERPA név változatlan marad. */
function exactSupplierMaster(name){
  const matches=(state.suppliers||[]).filter(s=>norm(s.name)===norm(name));
  if(matches.length===1)return matches[0];
  return matches.find(s=>s.isCentral)||matches.find(s=>s.address)||null;
}
supplierMatch=exactSupplierMaster;

(function installV22Handlers(){
  const exportBtn=$('#exportMastersBtn'),input=$('#masterExcelInput');
  if(exportBtn)exportBtn.onclick=exportMasterDataExcel;
  if(input)input.onchange=async()=>{const file=input.files?.[0];if(file)await importMasterDataExcel(file);input.value=''};
})();

/* ==================== V23 PATCH ==================== */
const V23_VERSION='V23';

function supplierLocations(name=''){
  return (state.suppliers||[]).filter(s=>norm(s.name)===norm(name)).sort((a,b)=>(b.isCentral?1:0)-(a.isCentral?1:0)||String(a.address||'').localeCompare(String(b.address||''),'hu'));
}
function preferredSupplierLocation(name=''){
  const list=supplierLocations(name);
  return list.find(s=>s.isCentral)||list.find(s=>norm(s.pickupNote).includes('kozpont'))||list[0]||null;
}
function exactProjectMaster(name=''){
  return (state.projects||[]).find(p=>norm(p.name)===norm(name))||null;
}
function syncOrderFromMasters(o,{forceSupplier=false,forceProject=false}={}){
  if(!o)return {supplier:false,project:false};
  const supplierName=o.pickupName||'';
  const supplierList=supplierLocations(supplierName);
  let supplier=supplierList.find(s=>s.id===o.supplierId)||null;
  if(!supplier||forceSupplier){
    const currentStillExists=supplierList.find(s=>norm(s.address)===norm(o.pickupAddress));
    supplier=currentStillExists||preferredSupplierLocation(supplierName);
  }
  if(supplier){
    o.supplierId=supplier.id;
    o.pickupAddress=supplier.address||'';
    o.pickupNote=supplier.pickupNote||'';
    o.missingSupplierMaster=false;
  }else{
    o.missingSupplierMaster=true;
    if(forceSupplier)o.pickupAddress='';
  }
  const projectName=o.projectName&&o.projectName!=='Egyedi úticél'?o.projectName:(o.topicName||'');
  const project=exactProjectMaster(projectName);
  if(project){
    o.projectId=project.id;
    o.projectName=project.name;
    o.dropAddress=project.address||'';
    o.missingProjectMaster=false;
  }else{
    o.missingProjectMaster=true;
    if(forceProject&&o.projectName!=='Egyedi úticél')o.dropAddress='';
  }
  return {supplier:!!supplier,project:!!project};
}
async function resyncAllMasterData(showMessage=true){
  let supplierMissing=0,projectMissing=0,changed=0;
  for(const o of state.orders||[]){
    const before=[o.supplierId,o.pickupAddress,o.projectId,o.dropAddress].join('|');
    const result=syncOrderFromMasters(o,{forceSupplier:true,forceProject:true});
    if(!result.supplier)supplierMissing++;
    if(!result.project)projectMissing++;
    const after=[o.supplierId,o.pickupAddress,o.projectId,o.dropAddress].join('|');
    if(before!==after)changed++;
  }
  state.geo={};
  saveStateToStorageV76();
  render();
  if(showMessage)alert(`Újraszinkronizálás kész. Frissített fuvarok: ${changed}. Hiányzó beszállítói cím: ${supplierMissing}. Hiányzó projektcím: ${projectMissing}.`);
}
window.resyncAllMasterData=resyncAllMasterData;

function supplierAddressSelect(o){
  const list=supplierLocations(o.pickupName);
  if(list.length<=1)return `<span class="master-address-value">${esc(o.pickupAddress||'Nincs megadva')}</span>`;
  const opts=list.map(s=>option(s.id,`${s.isCentral||norm(s.pickupNote).includes('kozpont')?'★ Központ · ':''}${s.address||'Cím nélkül'}${s.pickupNote?` · ${s.pickupNote}`:''}`,o.supplierId)).join('');
  return `<select class="supplier-location-select" onchange="changeSupplierLocation('${o.id}',this.value)">${opts}</select>`;
}
window.changeSupplierLocation=(orderId,supplierId)=>{
  const o=state.orders.find(x=>x.id===orderId),s=state.suppliers.find(x=>x.id===supplierId);if(!o||!s)return;
  const old=o.pickupAddress;o.supplierId=s.id;o.pickupName=s.name;o.pickupAddress=s.address||'';o.pickupNote=s.pickupNote||'';o.missingSupplierMaster=false;
  if(old)delete state.geo[old];delete state.geo[o.pickupAddress];save();setTimeout(initMaps,50);
};
function masterWarnings(o){
  const w=[];
  if(o.missingSupplierMaster||!o.pickupAddress)w.push('<div class="master-warning">⚠ Hiányzó beszállítói törzsadat – állítsd be manuálisan.</div>');
  if(o.missingProjectMaster||!o.dropAddress)w.push('<div class="master-warning">⚠ Hiányzó projektcím – állítsd be manuálisan.</div>');
  return w.join('');
}
function bubbles(list){
  if(!list.length)return'<div class="notice">Nincs fuvar.</div>';
  return list.map((o,i)=>`<article class="bubble ${o.completed?'done':''}${userCommentClass(o)}" data-id="${o.id}"><span class="drag">☷</span><h3>${i+1}. ${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))} · ${esc(o.projectName||'Egyedi úticél')}</h3>${masterWarnings(o)}<div class="master-highlight"><b>Felrakó:</b> ${esc(o.pickupName||'Nincs megadva')}<br>${supplierAddressSelect(o)}</div><div class="master-highlight drop-highlight"><b>Lerakó:</b> ${esc(o.projectName||'Egyedi úticél')}<br><span class="master-address-value">${esc(o.dropAddress||'Nincs megadva')}</span></div>${o.pickupNote?`<p><b>Felrakói megj.:</b> ${esc(o.pickupNote)}</p>`:''}${o.note?`<p><b>Fuvar megjegyzés:</b> ${esc(o.note)}</p>`:''}${itemNoteSummary(o)}<div class="tags"><span class="tag">${o.items?.length||0} tétel</span>${movedBubbleDateV124(o)}${o.longMaterialReason?`<span class="tag long">${esc(o.longMaterialReason)}</span>`:''}${o.requestedDeadline?`<span class="tag ${o.scheduleDate>o.requestedDeadline?'warn':''}">${o.requestedDeadline}</span>`:''}</div><div class="bubble-actions"><button onclick="editOrder('${o.id}')">Szerkesztés</button><button onclick="openItems('${o.id}')">Tételek</button><button onclick="openCamera('${o.id}')">📷 Kamera</button><button class="secondary" onclick="openMediaGallery('${o.id}')">📎 Mentett fotók</button><button class="failed-button" onclick="failOrderToTomorrow('${o.id}')">Nem teljesült – következő munkanapra</button></div><button class="complete-button ${o.completed?'done':''}" onclick="toggleComplete('${o.id}')">${o.completed?'✓':'○'}</button><button class="trash" onclick="deleteOne('${o.id}')">🗑</button></article>`).join('');
}

async function drawMap(id){
  const map=maps[id],pts=[],date=selectedDate();if(!map)return;
  const v=state.vehicles.find(x=>x.id===id),home=await vehicleHome(v||{});if(home)pts.push(home);
  for(const o of dayOrders(id).sort((a,b)=>(+a.sequence||999)-(+b.sequence||999))){
    const pickup=await geo(o.pickupAddress),drop=await geo(o.dropAddress);
    if(pickup){pts.push(pickup);L.marker(pickup,{title:`Felrakó: ${o.pickupName||''}`}).addTo(map).bindPopup(`<b>Felrakó · ${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))}</b><br>${esc(o.pickupName||'')}<br>${esc(o.pickupAddress||'')}`)}
    if(drop){pts.push(drop);L.marker(drop,{title:`Lerakó: ${o.projectName||''}`}).addTo(map).bindPopup(`<b>Lerakó · ${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))} · ${esc(o.projectName||'Egyedi úticél')}</b><br>${esc(o.dropAddress||'')}${o.recipientName?`<br>Átvevő: ${esc(o.recipientName)}`:''}`)}
  }
  if(home)pts.push(home);
  if(pts.length){const rr=await roadRoute(pts),coords=rr?rr.geometry.coordinates.map(c=>[c[1],c[0]]):pts;const line=L.polyline(coords,{weight:4}).addTo(map);map.fitBounds(line.getBounds(),{padding:[20,20]});state.routeStats=state.routeStats||{};state.routeStats[date]=state.routeStats[date]||{};state.routeStats[date][id]={km:rr?rr.distance/1000:coords.slice(1).reduce((s,p,i)=>s+dist(coords[i],p),0),minutes:rr?rr.duration/60:0};saveStateToStorageV76()}
}

async function orderGeoProfile(o){return{pickup:await geo(o.pickupAddress),drop:await geo(o.dropAddress)}}
async function balance(){
  const active=activeVehicles();if(!active.length)return alert('Nincs aktív jármű.');
  const orders=state.orders.filter(o=>o.scheduleDate===selectedDate()),longCars=active.filter(canCarryLong),profiles={};
  for(const o of orders){syncOrderFromMasters(o);profiles[o.id]=await orderGeoProfile(o);if(o.longMaterialReason){const target=longCars.find(v=>norm(v.driverName).includes('martin'))||longCars[0];if(target)o.vehicleId=target.id}}
  const homes={};for(const v of active)homes[v.id]=await vehicleHome(v);
  const load=Object.fromEntries(active.map(v=>[v.id,{orders:0,pickups:new Set(),drops:new Set(),km:0}]));
  for(const o of orders.filter(o=>o.longMaterialReason&&o.vehicleId)){const l=load[o.vehicleId];l.orders++;l.pickups.add(norm(o.pickupAddress));l.drops.add(norm(o.dropAddress))}
  for(const o of orders.filter(o=>!o.longMaterialReason)){
    const p=profiles[o.id];
    const ranked=active.map(v=>{const l=load[v.id],travel=dist(homes[v.id],p.pickup)+dist(p.pickup,p.drop);const score=l.orders*18+l.pickups.size*7+l.drops.size*8+l.km*.35+travel;return{v,score,travel}}).sort((a,b)=>a.score-b.score);
    const best=ranked[0];o.vehicleId=best.v.id;const l=load[o.vehicleId];l.orders++;l.pickups.add(norm(o.pickupAddress));l.drops.add(norm(o.dropAddress));l.km+=best.travel;
  }
  active.forEach(v=>dayOrders(v.id).forEach((o,i)=>o.sequence=i+1));save();alert('A fuvarokat a felrakók, lerakók, várható kilométer és a kiegyensúlyozott terhelés alapján szétosztottam.');
}
async function optimizeAll(){
  for(const v of activeVehicles()){
    const orders=dayOrders(v.id),home=await vehicleHome(v);let current=home,left=[];
    for(const o of orders)left.push({o,pickup:await geo(o.pickupAddress),drop:await geo(o.dropAddress)});
    const ordered=[];while(left.length){left.sort((a,b)=>(dist(current,a.pickup)+dist(a.pickup,a.drop))-(dist(current,b.pickup)+dist(b.pickup,b.drop)));const n=left.shift();ordered.push(n.o);current=n.drop||n.pickup||current}ordered.forEach((o,i)=>o.sequence=i+1)
  }save();
}

function renderReports(){
  /* ===== V126 – A KIMUTATÁS CÉGENKÉNT BONTVA =======================

     Ugyanazok az oszlopok, mint eddig – kilométer, teljesült fuvar,
     felrakók, lerakók, meghiúsultak –, csak cégenként külön, és a végén
     mindösszesen.

     A KILOMÉTER külön gondolat: a napi útvonalstatisztika sofőrönként áll
     rendelkezésre, nem fuvaronként, ezért a két cég között a teljesült
     fuvarok ARÁNYÁBAN osztjuk szét. Ez becslés, és a fejlécben jelezzük is,
     hogy ne tűnjön pontosabbnak, mint amilyen. */
  const month=$('#reportMonth')?.value||today().slice(0,7),vehicles=state.vehicles;
  const havi=(state.orders||[]).filter(o=>o.scheduleDate?.startsWith(month));

  const cegSor=(v,cegKulcs)=>{
    const sajat=havi.filter(o=>o.vehicleId===v.id&&orderCompanyV126(o)===cegKulcs);
    const completed=sajat.filter(o=>o.completed);
    const pickupKeys=new Set(completed.map(o=>`${o.scheduleDate}|${norm(o.pickupAddress||o.pickupName)}`).filter(x=>x.split('|')[1]));
    const dropKeys=new Set(completed.map(o=>`${o.scheduleDate}|${norm(o.dropAddress||o.projectName)}`).filter(x=>x.split('|')[1]));
    const failed=sajat.filter(o=>!o.completed&&o.scheduleDate<today()).length;

    // a sofőr havi kilométere, a teljesült fuvarok arányában megosztva
    const osszKm=Object.entries(state.routeStats||{})
      .filter(([date])=>date.startsWith(month))
      .reduce((sum,[,byVehicle])=>sum+(+byVehicle?.[v.id]?.km||0),0);
    const mindenTeljesult=havi.filter(o=>o.vehicleId===v.id&&o.completed).length;
    const km=mindenTeljesult?osszKm*(completed.length/mindenTeljesult):0;

    return {driver:v.driverName||v.name||'Sofőr',km,completed:completed.length,
            pickups:pickupKeys.size,drops:dropKeys.size,failed};
  };

  const osszeg=(sorok,cimke)=>sorok.reduce((a,r)=>({driver:cimke,km:a.km+r.km,
    completed:a.completed+r.completed,pickups:a.pickups+r.pickups,
    drops:a.drops+r.drops,failed:a.failed+r.failed}),
    {driver:cimke,km:0,completed:0,pickups:0,drops:0,failed:0});

  const sorHtml=(r,osztaly='')=>`<tr${osztaly?` class="${osztaly}"`:''}><td><b>${esc(r.driver)}</b></td>`
    +`<td>${formatQty(Math.round(r.km*10)/10)} km</td><td>${r.completed}</td>`
    +`<td>${r.pickups}</td><td>${r.drops}</td><td>${r.failed}</td></tr>`;

  const blokkok=[];
  const mindenSor=[];
  for (const cegKulcs of ['stand98','future']) {
    const sorok=vehicles.map(v=>cegSor(v,cegKulcs)).filter(r=>r.completed||r.failed||r.km>0);
    if (!sorok.length) continue;
    mindenSor.push(...sorok);
    blokkok.push(`<tr class="v126-report-head"><td colspan="6">${esc(COMPANIES_V126[cegKulcs].name)}</td></tr>`);
    blokkok.push(...sorok.map(r=>sorHtml(r)));
    blokkok.push(sorHtml(osszeg(sorok,'összesen'),'report-total'));
  }
  if (!blokkok.length) blokkok.push('<tr><td colspan="6">Ebben a hónapban nincs adat.</td></tr>');
  else blokkok.push(sorHtml(osszeg(mindenSor,'MINDÖSSZESEN'),'report-total v126-report-grand'));
  $('#reportBody').innerHTML=blokkok.join('');
}

async function importMasterDataExcelV23(file){
  try{
    const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true}),counts={created:0,updated:0,skipped:0};
    const suppliers=sheetRowsByNames(wb,['Beszállítók','Beszállítók törzs','Suppliers']);
    for(const row of suppliers){const name=valueByHeaders(row,['Cégnév','Cég neve','Beszállító','Név']),address=valueByHeaders(row,['Cím','Telephely címe','Szállítási cím']);if(!name){counts.skipped++;continue}let s=state.suppliers.find(x=>norm(x.name)===norm(name)&&norm(x.address)===norm(address));if(!s){s={id:uid(),name,address};state.suppliers.push(s);counts.created++}else counts.updated++;if(!s.manualOverride){s.address=address;s.pickupNote=valueByHeaders(row,['Felrakói megjegyzés','Megjegyzés'])||'';const c=valueByHeaders(row,['Központi telephely','Központi']);s.isCentral=/^(igen|i|true|1)$/i.test(c)||norm(s.pickupNote).includes('kozpont')}}
    const projects=sheetRowsByNames(wb,['Projektek','Projects']);for(const row of projects){const name=valueByHeaders(row,['Projekt neve','Projekt','Név']);if(!name){counts.skipped++;continue}const address=valueByHeaders(row,['Cím','Projekt címe']),receiver=valueByHeaders(row,['Alapértelmezett átvevő','Átvevő']);let p=state.projects.find(x=>norm(x.name)===norm(name));if(!p){p={id:uid(),name,address,defaultRecipientId:''};state.projects.push(p);counts.created++}else counts.updated++;p.address=address;if(receiver)p.defaultRecipientId=state.recipients.find(r=>norm(r.name)===norm(receiver))?.id||p.defaultRecipientId||''}
    const recipients=sheetRowsByNames(wb,['Átvevők','Recipients']);for(const row of recipients){const name=valueByHeaders(row,['Név','Átvevő neve']),project=valueByHeaders(row,['Projekt','Projekt neve']);if(!name){counts.skipped++;continue}let r=state.recipients.find(x=>norm(x.name)===norm(name)&&norm(x.project||'')===norm(project||''));if(!r){r={id:uid(),name,project};state.recipients.push(r);counts.created++}else counts.updated++;r.phone=valueByHeaders(row,['Telefon','Telefonszám']);r.email=valueByHeaders(row,['E-mail','Email'])}
    const vehicles=sheetRowsByNames(wb,['Autók','Járművek','Vehicles']);for(const row of vehicles){const driverName=valueByHeaders(row,['Sofőr neve','Fuvaros neve','Sofőr']),vehicleName=valueByHeaders(row,['Jármű neve / rendszám','Jármű neve','Rendszám']);if(!driverName&&!vehicleName){counts.skipped++;continue}let v=state.vehicles.find(x=>(vehicleName&&norm(x.name)===norm(vehicleName))||(!vehicleName&&norm(x.driverName)===norm(driverName)));if(!v){v={id:uid(),driverName,name:vehicleName||driverName,type:VEHICLE_TYPES[0],active:true};state.vehicles.push(v);counts.created++}else counts.updated++;v.driverName=driverName||v.driverName;v.name=vehicleName||v.name;v.type=valueByHeaders(row,['Járműtípus','Típus'])||v.type;v.homeAddress=valueByHeaders(row,['Indulási / lakóhely címe','Lakóhely címe','Indulási cím','Indulási település','Település'])||v.homeAddress||v.homeCity||'';v.homeCity=v.homeAddress;const activeText=valueByHeaders(row,['Aktív']);if(activeText)v.active=/^(igen|i|true|1)$/i.test(activeText)}
    state.masterDataVersion='v23-excel';await resyncAllMasterData(false);alert(`Törzsadat import és visszamenőleges újraszinkronizálás kész. Új: ${counts.created}, frissítve: ${counts.updated}, kihagyva: ${counts.skipped}.`)
  }catch(e){console.error(e);alert('A törzsadat Excel nem olvasható. Ellenőrizd a munkalapok és oszlopok nevét.')}
}
function exportMasterDataExcel(){
  const wb=XLSX.utils.book_new(),projects=[['Projekt neve','Cím','Alapértelmezett átvevő']],suppliers=[['Cégnév','Cím','Felrakói megjegyzés','Központi telephely']],recipients=[['Név','Projekt','Telefon','E-mail']],vehicles=[['Sofőr neve','Jármű neve / rendszám','Járműtípus','Indulási / lakóhely címe','Aktív']];
  (state.projects||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'hu')).forEach(p=>projects.push([p.name||'',p.address||'',state.recipients.find(r=>r.id===p.defaultRecipientId)?.name||p.receiver||'']));
  (state.suppliers||[]).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'hu')||String(a.address).localeCompare(String(b.address),'hu')).forEach(s=>suppliers.push([s.name||'',s.address||'',s.pickupNote||'',s.isCentral?'Igen':'Nem']));
  (state.recipients||[]).forEach(r=>recipients.push([r.name||'',r.project||'',r.phone||'',r.email||'']));(state.vehicles||[]).forEach(v=>vehicles.push([v.driverName||'',v.name||'',v.type||'',v.homeAddress||v.homeCity||'',v.active!==false?'Igen':'Nem']));
  [['Projektek',projects],['Beszállítók',suppliers],['Átvevők',recipients],['Autók',vehicles]].forEach(([n,d])=>XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(d),n));XLSX.writeFile(wb,`torzsadatok_${today()}.xlsx`);
}
async function vehicleHome(v){return await geo(v?.homeAddress||v?.homeCity||state.settings.baseAddress)||await geo(state.settings.baseAddress)}

(function installV23Handlers(){
  const input=$('#masterExcelInput'),exportBtn=$('#exportMastersBtn'),syncBtn=$('#resyncMastersBtn');if(input)input.onchange=async()=>{const file=input.files?.[0];if(file)await importMasterDataExcelV23(file);input.value=''};if(exportBtn)exportBtn.onclick=exportMasterDataExcel;if(syncBtn)syncBtn.onclick=()=>resyncAllMasterData(true);
  const oldEdit=window.editVehicle||editVehicle;window.editVehicle=id=>{oldEdit(id);const v=state.vehicles.find(x=>x.id===id)||{};if($('#homeCity'))$('#homeCity').value=v.homeAddress||v.homeCity||'';/* V101: ÚJ járműnél a napra szólás az alapértelmezés; meglévőnél a saját beállítása. */if($('#vehicleDayOnly'))$('#vehicleDayOnly').checked=v.id?!!String(v.dayOnly||'').trim():true;/* V108: új sofőrnél a beállítás szerint a központi raktár az indulás */if(!v.id&&state.settings?.newDriverUsesBaseV108&&$('#homeCity')&&!$('#homeCity').value)$('#homeCity').value=state.settings.baseAddress||'';if($('#vehicleDayOnlyDate'))$('#vehicleDayOnlyDate').textContent=String(v.dayOnly||'').trim()||selectedDate();};
  const vf=$('#vehicleForm');if(vf)vf.onsubmit=e=>{e.preventDefault();const id=$('#editVehicleId').value,v={...(state.vehicles.find(x=>x.id===id)||{}),id:id||uid(),driverName:$('#driverName').value,name:$('#vehicleName').value,type:$('#vehicleType').value,homeAddress:$('#homeCity').value,homeCity:$('#homeCity').value,active:$('#vehicleActive').checked,/* V101: a napra szoló jelölés ebben a kezelőben is elmentődik. A
   korábbi javítás egy azonos nevű, FELÜLÍRT kezelőbe került. */dayOnly:$('#vehicleDayOnly')?.checked?selectedDate():''};const i=state.vehicles.findIndex(x=>x.id===id);if(i>=0)state.vehicles[i]=v;else state.vehicles.push(v);$('#vehicleDialog').close();save();
    /* V103 – A JÁRMŰ VÁLTOZÁSA AZONNAL FELMEGY A SZERVERRE

       A járműlista a törzsadat része, és belépéskor a SZERVER példánya
       felülírja a helyit. Eddig a jármű mentése csak a böngészőbe került, a
       szerverre nem – ezért a napra szóló jelölés a következő belépésnél
       eltűnt, és az autó újra minden napon megjelent.

       Ezért a mentés után azonnal feltöltjük a törzsadatot. Ha nincs
       kapcsolat, a helyi mentés akkor is megmarad. */
    try { window.V44Online?.syncMasterData?.(state, window.V44Online?.getProfile?.() || null); }
    catch(error){ console.warn('[V103] törzsadat feltöltése', error); }
  };
  state.orders.forEach(o=>syncOrderFromMasters(o));saveStateToStorageV76();
})();

/* ==================== V24 ==================== */
function v24DriverKey(v){const n=norm(v?.driverName||'');return n.includes('martin')?'martin':n.includes('mario')?'mario':n.includes('patrik')?'patrik':'other'}
function v24FinitePoint(p){return Array.isArray(p)&&Number.isFinite(+p[0])&&Number.isFinite(+p[1])}
function v24BudapestSide(point){
  if(!v24FinitePoint(point))return 'unknown';
  const lat=+point[0],lng=+point[1];
  // Budapest és közvetlen agglomeráció: a Duna közelítő választóvonala.
  if(lat>=47.30&&lat<=47.70&&lng>=18.75&&lng<=19.35)return lng<19.045?'buda':'pest';
  return 'outside';
}
function v24DropoffSummary(list){
  if(!list.length)return '<aside class="dropoff-summary"><h3>Lerakók</h3><div class="dropoff-empty">Nincs lerakó az adott napon.</div></aside>';
  const groups=[];
  for(const o of list.slice().sort((a,b)=>(+a.sequence||999)-(+b.sequence||999))){
    const key=norm(o.projectName||o.dropAddress||'Egyedi úticél');
    let g=groups.find(x=>x.key===key);
    if(!g){g={key,name:o.projectName||o.dropAddress||'Egyedi úticél',address:o.dropAddress||'',orders:[]};groups.push(g)}
    if(o.orderNo&&!g.orders.includes(o.orderNo))g.orders.push(o.orderNo);
  }
  return `<aside class="dropoff-summary"><h3>Lerakók · optimalizált sorrend</h3><div class="dropoff-summary-list">${groups.map((g,i)=>`<div class="dropoff-stop"><b>${i+1}. ${esc(g.name)}</b><span>${esc(g.orders.join(', '))}</span>${g.address?`<span>${esc(g.address)}</span>`:''}</div>`).join('')}</div></aside>`;
}
function renderRoutes(){
  const vehicles=activeVehicles();
  /* V98: a rács a járművek számához igazodik. A javítás korábban a fájlban
     FELJEBB álló, azonos nevű függvénybe került – az viszont soha nem fut,
     mert ez a későbbi definíció írja felül. */
  $('#routes').style.setProperty('--route-cols',Math.max(1,vehicles.length));
  $('#routes').innerHTML=vehicles.map(v=>{const list=dayOrders(v.id).sort((a,b)=>(+a.sequence||999)-(+b.sequence||999));return`<section class="route" data-driver="${v24DriverKey(v)}"><header class="route-head"><h2><input value="${esc(v.driverName)}" onchange="renameDriver('${v.id}',this.value)"></h2><small>${esc(v.name)} · ${esc(v.type)} · ${list.length} fuvar</small><div class="route-summary" id="summary-${v.id}"></div></header><div id="map-${v.id}" class="map"></div><div id="route-${v.id}" class="route-list">${bubbles(list)}</div>${v24DropoffSummary(list)}</section>`}).join('')||'<div class="notice">Nincs aktív jármű.</div>';
  setTimeout(initMaps,30);setTimeout(initSortables,40);setTimeout(updateSummaries,60);
  // V93: ha a napi lista van nyitva, az is kövesse a változást
  if(document.getElementById('dailylist')?.classList.contains('active')&&typeof renderDailyListV93==='function')setTimeout(renderDailyListV93,50);
}
async function drawMap(id){
  const map=maps[id],pts=[],date=selectedDate();if(!map)return;
  const v=state.vehicles.find(x=>x.id===id),home=await vehicleHome(v||{});if(home)pts.push(home);
  for(const o of dayOrders(id).sort((a,b)=>(+a.sequence||999)-(+b.sequence||999))){
    const pickup=await geo(o.pickupAddress),drop=await geo(o.dropAddress);
    if(pickup){pts.push(pickup);L.marker(pickup,{title:`Felrakó: ${o.pickupName||''}`}).addTo(map).bindPopup(`<b>Felrakó · ${esc((typeof orderLabelV145==='function'?orderLabelV145(o):(o?.orderNo||'')))}</b><br>${esc(o.pickupName||'')}<br>${esc(o.pickupAddress||'')}`)}
    // A lerakó az útvonalban szerepel, de külön térképi marker nélkül.
    if(drop)pts.push(drop);
  }
  if(home)pts.push(home);
  if(pts.length){const rr=await roadRoute(pts),coords=rr?rr.geometry.coordinates.map(c=>[c[1],c[0]]):pts;const line=L.polyline(coords,{weight:4}).addTo(map);map.fitBounds(line.getBounds(),{padding:[20,20]});state.routeStats=state.routeStats||{};state.routeStats[date]=state.routeStats[date]||{};state.routeStats[date][id]={km:rr?rr.distance/1000:coords.slice(1).reduce((s,p,i)=>s+dist(coords[i],p),0),minutes:rr?rr.duration/60:0};saveStateToStorageV76()}
}
async function v25InsertionCost(order, targetOrders, profiles, home){
  const p=profiles[order.id]||{},pickup=p.pickup,drop=p.drop;
  if(!pickup&&!drop)return 999;
  const start=pickup||drop,end=drop||pickup;
  const anchors=[home];
  for(const x of targetOrders){const xp=profiles[x.id]||{};if(xp.pickup)anchors.push(xp.pickup);if(xp.drop)anchors.push(xp.drop)}
  let nearest=999;
  for(const a of anchors)nearest=Math.min(nearest,dist(a,start));
  return nearest+dist(start,end);
}
async function v25MergeLonelyProjects(mario,patrik,orders,profiles,homes){
  if(!mario||!patrik)return 0;
  let moved=0,changed=true,guard=0;
  while(changed&&guard++<8){
    changed=false;
    for(const source of [mario,patrik]){
      const target=source.id===mario.id?patrik:mario;
      const sourceOrders=orders.filter(o=>o.vehicleId===source.id&&!o.longMaterialReason);
      const targetOrders=orders.filter(o=>o.vehicleId===target.id&&!o.longMaterialReason);
      const groups=new Map();
      for(const o of sourceOrders){const k=norm(o.projectName||o.dropAddress||'');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o)}
      const lonely=[...groups.values()].filter(g=>g.length===1).map(g=>g[0]);
      for(const o of lonely){
        const key=norm(o.projectName||o.dropAddress||'');
        const targetAlreadyGoes=targetOrders.some(x=>norm(x.projectName||x.dropAddress||'')===key);
        const sourceWithout=sourceOrders.filter(x=>x.id!==o.id);
        const sourceCost=await v25InsertionCost(o,sourceWithout,profiles,homes[source.id]);
        const targetCost=await v25InsertionCost(o,targetOrders,profiles,homes[target.id]);
        // Azonos projekt esetén szinte mindig összevonjuk. Egyébként csak kis kerülőnél,
        // és akkor, ha ténylegesen csökkenti az egyetlen rendelés miatti külön kitérőt.
        const acceptable=targetAlreadyGoes || (targetCost<=10 && targetCost+2<sourceCost);
        if(!acceptable)continue;
        // Ne borítsa fel durván az igazságos elosztást; Márió legfeljebb kettővel kaphat többet.
        const afterTarget=targetOrders.length+1,afterSource=sourceOrders.length-1;
        if(target.id===mario.id && afterTarget-afterSource>2 && !targetAlreadyGoes)continue;
        if(target.id===patrik.id && afterTarget-afterSource>1 && !targetAlreadyGoes)continue;
        o.vehicleId=target.id;moved++;changed=true;break;
      }
      if(changed)break;
    }
  }
  return moved;
}
async function balance(){
  const active=activeVehicles();if(!active.length)return alert('Nincs aktív jármű.');
  const orders=state.orders.filter(o=>o.scheduleDate===selectedDate());
  const martin=active.find(v=>v24DriverKey(v)==='martin');
  const mario=active.find(v=>v24DriverKey(v)==='mario');
  const patrik=active.find(v=>v24DriverKey(v)==='patrik');
  const profiles={};
  for(const o of orders){syncOrderFromMasters(o);profiles[o.id]=await orderGeoProfile(o)}
  for(const o of orders.filter(x=>x.longMaterialReason)){
    const target=(martin&&canCarryLong(martin))?martin:active.filter(canCarryLong)[0];
    if(target)o.vehicleId=target.id;
  }
  const remaining=orders.filter(o=>!o.longMaterialReason);
  let merged=0;
  if(!mario||!patrik){
    const candidates=[mario,patrik].filter(Boolean);
    remaining.forEach((o,i)=>o.vehicleId=(candidates[i%candidates.length]||active[i%active.length]).id);
  }else{
    const targetMario=Math.ceil(remaining.length/2),targetPatrik=Math.floor(remaining.length/2);
    const quota={[mario.id]:targetMario,[patrik.id]:targetPatrik},assigned={[mario.id]:0,[patrik.id]:0};
    const homes={[mario.id]:await vehicleHome(mario),[patrik.id]:await vehicleHome(patrik)};
    const load={[mario.id]:{pickups:new Set(),drops:new Set(),km:0},[patrik.id]:{pickups:new Set(),drops:new Set(),km:0}};
    const sorted=remaining.slice().sort((a,b)=>{const sa=v24BudapestSide(profiles[a.id]?.drop),sb=v24BudapestSide(profiles[b.id]?.drop);return (sa==='unknown'||sa==='outside'?1:0)-(sb==='unknown'||sb==='outside'?1:0)});
    for(const o of sorted){
      const p=profiles[o.id]||{},side=v24BudapestSide(p.drop),choices=[mario,patrik].filter(v=>assigned[v.id]<quota[v.id]);
      const available=choices.length?choices:[mario,patrik];
      const ranked=available.map(v=>{
        const key=v24DriverKey(v),l=load[v.id],travel=dist(homes[v.id],p.pickup)+dist(p.pickup,p.drop);
        let territoryPenalty=0;if(side==='pest'&&key==='patrik')territoryPenalty=45;if(side==='buda'&&key==='mario')territoryPenalty=45;
        const duplicateBonus=(l.pickups.has(norm(o.pickupAddress))?9:0)+(l.drops.has(norm(o.dropAddress))?12:0);
        const workload=l.km*.45+l.pickups.size*4+l.drops.size*5;
        return{v,score:travel+territoryPenalty+workload-duplicateBonus,travel};
      }).sort((a,b)=>a.score-b.score);
      const best=ranked[0];o.vehicleId=best.v.id;assigned[best.v.id]++;
      const l=load[best.v.id];l.km+=best.travel;l.pickups.add(norm(o.pickupAddress));l.drops.add(norm(o.dropAddress));
    }
    // V25: az egyetlen rendeléses, „magányos” projekteket kis kerülő esetén
    // átvisszük ahhoz a sofőrhöz, akinek az útvonalába jobban illeszkednek.
    merged=await v25MergeLonelyProjects(mario,patrik,remaining,profiles,homes);
  }
  await optimizeAll(false);save();
  alert(`Elosztás kész. Szálanyagok: Martin; Pest: elsősorban Márió; Buda: elsősorban Patrik. Magányos projektből ${merged} fuvar került kedvezőbb útvonalra.`);
}
async function optimizeAll(doSave=true){
  for(const v of activeVehicles()){
    const orders=dayOrders(v.id),home=await vehicleHome(v),left=[];let current=home;
    for(const o of orders)left.push({o,pickup:await geo(o.pickupAddress),drop:await geo(o.dropAddress)});
    const ordered=[];
    while(left.length){
      left.sort((a,b)=>{
        const ac=dist(current,a.pickup)+dist(a.pickup,a.drop),bc=dist(current,b.pickup)+dist(b.pickup,b.drop);
        const aNext=left.length>1?Math.min(...left.filter(x=>x!==a).map(x=>dist(a.drop||a.pickup,x.pickup))):dist(a.drop||a.pickup,home);
        const bNext=left.length>1?Math.min(...left.filter(x=>x!==b).map(x=>dist(b.drop||b.pickup,x.pickup))):dist(b.drop||b.pickup,home);
        return (ac+aNext*.35)-(bc+bNext*.35);
      });
      const n=left.shift();ordered.push(n.o);current=n.drop||n.pickup||current;
    }
    ordered.forEach((o,i)=>o.sequence=i+1);
  }
  if(doSave)save();
}


// V25 – húzás közbeni automatikus képernyőgörgetés
let v25DragActive=false,v25PointerY=0,v25ScrollFrame=0;
function v25AutoScrollLoop(){
  if(!v25DragActive){v25ScrollFrame=0;return}
  const edge=Math.min(140,Math.max(80,window.innerHeight*.16));
  let speed=0;
  if(v25PointerY<edge)speed=-Math.ceil((edge-v25PointerY)/edge*24);
  else if(v25PointerY>window.innerHeight-edge)speed=Math.ceil((v25PointerY-(window.innerHeight-edge))/edge*24);
  if(speed)window.scrollBy(0,speed);
  v25ScrollFrame=requestAnimationFrame(v25AutoScrollLoop);
}
function v25TrackPointer(e){
  const t=e.touches?.[0]||e.changedTouches?.[0]||e;
  if(Number.isFinite(t.clientY))v25PointerY=t.clientY;
}
if(!window.__v25DragScrollBound){
  window.__v25DragScrollBound=true;
  document.addEventListener('pointermove',v25TrackPointer,{passive:true});
  document.addEventListener('touchmove',v25TrackPointer,{passive:true});
}
function initSortables(){
  activeVehicles().forEach(v=>{
    const el=$('#route-'+v.id);if(!el)return;
    new Sortable(el,{
      group:'vehicles',animation:180,handle:'.drag',
      scroll:true,bubbleScroll:true,scrollSensitivity:120,scrollSpeed:20,
      fallbackOnBody:true,forceFallback:false,delayOnTouchOnly:true,delay:120,touchStartThreshold:4,
      onStart:e=>{v25DragActive=true;const r=e.originalEvent||{};v25TrackPointer(r);if(!v25ScrollFrame)v25ScrollFrame=requestAnimationFrame(v25AutoScrollLoop)},
      onMove:e=>{v25TrackPointer(e.originalEvent||{});return true},
      onEnd:e=>{
        v25DragActive=false;if(v25ScrollFrame){cancelAnimationFrame(v25ScrollFrame);v25ScrollFrame=0}
        const o=state.orders.find(x=>x.id===e.item.dataset.id);if(o)o.vehicleId=e.to.id.replace('route-','');
        activeVehicles().forEach(x=>{$$('#route-'+x.id+' .bubble').forEach((n,i)=>{const r=state.orders.find(o=>o.id===n.dataset.id);if(r)r.sequence=i+1})});save();
      }
    })
  })
}


// V26 – háromsofőrös, földrajzi és terhelésalapú fuvarszétosztás
function v26Region(point){
  if(!v24FinitePoint(point))return 'unknown';
  const lat=+point[0],lng=+point[1];
  if(lat>=47.25&&lat<=47.75&&lng>=18.70&&lng<=19.45){
    if(lng<19.045)return 'buda';
    if(lat<47.47)return 'south-pest';
    return 'pest';
  }
  return 'outside';
}
function v26OrderDistance(profile){
  const p=profile?.pickup,d=profile?.drop;
  if(p&&d)return dist(p,d);
  return 0;
}
function v26UniqueCount(list,field){return new Set(list.map(o=>norm(o[field]||'')).filter(Boolean)).size}
function v26LoadMetric(list,profiles){
  const routeKm=list.reduce((sum,o)=>sum+v26OrderDistance(profiles[o.id]),0);
  return list.length*10+v26UniqueCount(list,'pickupAddress')*4+v26UniqueCount(list,'dropAddress')*5+routeKm*.35;
}
function v26TerritoryPenalty(driverKey,profile){
  const regions=[v26Region(profile?.pickup),v26Region(profile?.drop)];
  let penalty=0;
  for(const region of regions){
    if(driverKey==='mario'&&region==='buda')penalty+=18;
    if(driverKey==='patrik'&&(region==='pest'||region==='south-pest'))penalty+=18;
    // Martin joker: Buda és Dél-Pest csak enyhe előny, kizárólag közel azonos megoldásnál.
    if(driverKey==='martin'&&(region==='buda'||region==='south-pest'))penalty-=3;
  }
  return penalty;
}
function v26ApproxInsertion(order,list,profiles,home){
  const p=profiles[order.id]?.pickup,d=profiles[order.id]?.drop;
  if(!p&&!d)return 80;
  const start=p||d,end=d||p;
  const anchors=[home];
  for(const x of list){const xp=profiles[x.id]||{};if(xp.pickup)anchors.push(xp.pickup);if(xp.drop)anchors.push(xp.drop)}
  let nearest=60;
  for(const a of anchors)if(a)nearest=Math.min(nearest,dist(a,start));
  const duplicatePickup=list.some(x=>norm(x.pickupAddress)===norm(order.pickupAddress));
  const duplicateDrop=list.some(x=>norm(x.dropAddress)===norm(order.dropAddress));
  return nearest+dist(start,end)-(duplicatePickup?8:0)-(duplicateDrop?11:0);
}
function v26Targets(total,drivers,mandatory){
  const targets={};drivers.forEach(v=>targets[v.id]=Math.floor(total/drivers.length));
  let extra=total%drivers.length;
  // Páratlan/maradék esetben Márió kapjon először plusz egyet, majd Martin, majd Patrik.
  const order=drivers.slice().sort((a,b)=>({mario:0,martin:1,patrik:2}[v24DriverKey(a)]??9)-({mario:0,martin:1,patrik:2}[v24DriverKey(b)]??9));
  for(let i=0;i<extra;i++)targets[order[i%order.length].id]++;
  // Kötelező szálanyag esetén Martin célja legalább a kötelező darabszám.
  for(const v of drivers)targets[v.id]=Math.max(targets[v.id],mandatory[v.id]||0);
  // Ha emiatt a célösszeg túllépné az összes fuvart, a többiek célját arányosan csökkentjük.
  let over=Object.values(targets).reduce((a,b)=>a+b,0)-total;
  while(over>0){
    const reducible=drivers.filter(v=>targets[v.id]>(mandatory[v.id]||0)).sort((a,b)=>targets[b.id]-targets[a.id]);
    if(!reducible.length)break;
    targets[reducible[0].id]--;over--;
  }
  return targets;
}
async function v26MergeLonelyProjects(drivers,orders,profiles,homes,targets){
  let moved=0;
  for(let pass=0;pass<5;pass++){
    let changed=false;
    for(const source of drivers){
      const src=orders.filter(o=>o.vehicleId===source.id&&!o.longMaterialReason);
      const groups=new Map();
      src.forEach(o=>{const k=norm(o.projectName||o.dropAddress||'');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o)});
      for(const lone of [...groups.values()].filter(g=>g.length===1).map(g=>g[0])){
        const key=norm(lone.projectName||lone.dropAddress||'');
        let best=null;
        for(const target of drivers.filter(v=>v.id!==source.id)){
          const dst=orders.filter(o=>o.vehicleId===target.id&&!o.longMaterialReason);
          const sameProject=dst.some(o=>norm(o.projectName||o.dropAddress||'')===key);
          const add=v26ApproxInsertion(lone,dst,profiles,homes[target.id]);
          const stay=v26ApproxInsertion(lone,src.filter(o=>o.id!==lone.id),profiles,homes[source.id]);
          const imbalanceAfter=Math.abs((dst.length+1)-(targets[target.id]||0))+Math.abs((src.length-1)-(targets[source.id]||0));
          const acceptable=sameProject||(add<=9&&add+2<stay);
          if(acceptable&&(!best||add+imbalanceAfter*2<best.score))best={target,score:add+imbalanceAfter*2};
        }
        if(best){lone.vehicleId=best.target.id;moved++;changed=true;break}
      }
      if(changed)break;
    }
    if(!changed)break;
  }
  return moved;
}
async function balance(){
  try{
    const drivers=activeVehicles();if(!drivers.length)return alert('Nincs aktív jármű.');
    const orders=state.orders.filter(o=>o.scheduleDate===selectedDate());
    if(!orders.length)return alert('Nincs szétosztható fuvar az adott napon.');
    const martin=drivers.find(v=>v24DriverKey(v)==='martin');
    const profiles={},homes={},assigned={};
    for(const v of drivers){homes[v.id]=await vehicleHome(v);assigned[v.id]=[]}
    for(const o of orders){syncOrderFromMasters(o);profiles[o.id]=await orderGeoProfile(o);o.vehicleId='';o.sequence=999}
    const mandatory={};drivers.forEach(v=>mandatory[v.id]=0);
    // Csak a megfelelő hosszúanyag-szállító kaphat 4–6 m-es anyagot; Martin az elsődleges.
    for(const o of orders.filter(x=>x.longMaterialReason)){
      const target=(martin&&canCarryLong(martin))?martin:drivers.find(canCarryLong);
      if(target){o.vehicleId=target.id;assigned[target.id].push(o);mandatory[target.id]++}
    }
    const targets=v26Targets(orders.length,drivers,mandatory);
    const remaining=orders.filter(o=>!o.vehicleId).sort((a,b)=>v26OrderDistance(profiles[b.id])-v26OrderDistance(profiles[a.id]));
    for(const o of remaining){
      const eligible=drivers.filter(v=>!o.longMaterialReason||canCarryLong(v));
      const underTarget=eligible.filter(v=>assigned[v.id].length<(targets[v.id]??999));
      const candidates=underTarget.length?underTarget:eligible;
      const ranked=candidates.map(v=>{
        const key=v24DriverKey(v),list=assigned[v.id];
        const insertion=v26ApproxInsertion(o,list,profiles,homes[v.id]);
        const territory=v26TerritoryPenalty(key,profiles[o.id]);
        const load=v26LoadMetric(list,profiles)*.22;
        const targetPenalty=Math.max(0,list.length-(targets[v.id]||0))*25;
        return{v,score:insertion+territory+load+targetPenalty};
      }).sort((a,b)=>a.score-b.score);
      const best=ranked[0].v;o.vehicleId=best.id;assigned[best.id].push(o);
    }
    const merged=await v26MergeLonelyProjects(drivers,orders,profiles,homes,targets);
    await optimizeAll(false);save();
    alert(`Fuvarok szétosztva.\n\nMagányos projektből ${merged} fuvar került kedvezőbb útvonalra.`);
  }catch(err){console.error(err);alert('A fuvarok szétosztása közben hiba történt: '+(err?.message||err))}
}
async function optimizeAll(doSave=true){
  try{
    for(const v of activeVehicles()){
      const orders=dayOrders(v.id),home=await vehicleHome(v),left=[];let current=home;
      for(const o of orders)left.push({o,pickup:await geo(o.pickupAddress),drop:await geo(o.dropAddress)});
      const ordered=[];
      while(left.length){
        left.sort((a,b)=>{
          const ac=dist(current,a.pickup)+dist(a.pickup,a.drop),bc=dist(current,b.pickup)+dist(b.pickup,b.drop);
          const aEnd=a.drop||a.pickup,bEnd=b.drop||b.pickup;
          const aNext=left.length>1?Math.min(...left.filter(x=>x!==a).map(x=>dist(aEnd,x.pickup||x.drop))):dist(aEnd,home);
          const bNext=left.length>1?Math.min(...left.filter(x=>x!==b).map(x=>dist(bEnd,x.pickup||x.drop))):dist(bEnd,home);
          const aSame=ordered.length&&norm(ordered[ordered.length-1].pickupAddress)===norm(a.o.pickupAddress)?-7:0;
          const bSame=ordered.length&&norm(ordered[ordered.length-1].pickupAddress)===norm(b.o.pickupAddress)?-7:0;
          return (ac+aNext*.4+aSame)-(bc+bNext*.4+bSame);
        });
        const n=left.shift();ordered.push(n.o);current=n.drop||n.pickup||current;
      }
      ordered.forEach((o,i)=>o.sequence=i+1);
    }
    if(doSave){save();alert('Optimalizálás befejezve.');}
  }catch(err){console.error(err);alert('Az optimalizálás közben hiba történt: '+(err?.message||err))}
}

/* ==================== V27 ====================
   Szabályalapú fuvarszervezés:
   - beszállítói felrakási blokkok
   - ugyanahhoz a beszállítóhoz lehetőleg egyszer
   - útba eső, teljesen felvehető projekt lerakása
   - nincs pontozásos optimalizálás
*/
function v27SupplierKey(o){return norm(o.pickupAddress||o.pickupName||'ismeretlen-felrako')}
function v27ProjectKey(o){return norm(o.dropAddress||o.projectName||'ismeretlen-lerako')}
function v27GroupBy(list,keyFn){const m=new Map();for(const x of list){const k=keyFn(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m}
function v27GroupPoint(group,profiles,type){for(const o of group){const p=profiles[o.id]?.[type];if(v24FinitePoint(p))return p}return null}
function v27GroupDistance(group,profiles){return group.reduce((s,o)=>s+v26OrderDistance(profiles[o.id]),0)}
function v27GroupRegions(group,profiles){return group.flatMap(o=>[v26Region(profiles[o.id]?.pickup),v26Region(profiles[o.id]?.drop)])}
function v27TerritoryFit(driver,group,profiles){
  const key=v24DriverKey(driver),regions=v27GroupRegions(group,profiles);
  if(key==='mario'&&regions.includes('buda'))return 14;
  if(key==='patrik'&&(regions.includes('pest')||regions.includes('south-pest')))return 14;
  if(key==='martin'&&(regions.includes('buda')||regions.includes('south-pest')))return -2;
  return 0;
}
function v27ProjectUnityBonus(driverId,group,assigned){
  const existing=new Set((assigned[driverId]||[]).map(v27ProjectKey));
  return group.reduce((s,o)=>s+(existing.has(v27ProjectKey(o))?7:0),0);
}
function v27SupplierInsertion(driverId,group,assigned,profiles,home){
  const pickup=v27GroupPoint(group,profiles,'pickup');
  if(!pickup)return 70;
  const anchors=[home];
  for(const o of assigned[driverId]||[]){const p=profiles[o.id];if(p?.pickup)anchors.push(p.pickup);if(p?.drop)anchors.push(p.drop)}
  let nearest=70;for(const a of anchors)if(a)nearest=Math.min(nearest,dist(a,pickup));
  const drops=group.map(o=>profiles[o.id]?.drop).filter(v24FinitePoint);
  const avgDrop=drops.length?drops.reduce((a,p)=>[a[0]+p[0]/drops.length,a[1]+p[1]/drops.length],[0,0]):pickup;
  return nearest+dist(pickup,avgDrop)*.45;
}
async function v27Distribute(){
  const drivers=activeVehicles();if(!drivers.length)throw new Error('Nincs aktív jármű.');
  const orders=state.orders.filter(o=>o.scheduleDate===selectedDate());if(!orders.length)throw new Error('Nincs szétosztható fuvar az adott napon.');
  const martin=drivers.find(v=>v24DriverKey(v)==='martin');
  const profiles={},homes={},assigned={};
  for(const v of drivers){homes[v.id]=await vehicleHome(v);assigned[v.id]=[]}
  for(const o of orders){syncOrderFromMasters(o);profiles[o.id]=await orderGeoProfile(o);o.vehicleId='';o.sequence=999}

  // Kötelező szálas rendelések Martin (vagy más hosszúanyag-képes jármű).
  for(const o of orders.filter(x=>x.longMaterialReason)){
    const target=(martin&&canCarryLong(martin))?martin:drivers.find(canCarryLong);
    if(target){o.vehicleId=target.id;assigned[target.id].push(o)}
  }

  // A maradékot beszállítói blokkokban osztjuk, így egy sofőr egy beszállítóhoz egyszer megy.
  const remaining=orders.filter(o=>!o.vehicleId);
  const supplierGroups=[...v27GroupBy(remaining,v27SupplierKey).values()]
    .sort((a,b)=>b.length-a.length||v27GroupDistance(b,profiles)-v27GroupDistance(a,profiles));
  const totalTarget=Math.ceil(orders.length/drivers.length);
  for(const group of supplierGroups){
    const ranked=drivers.map(v=>{
      const insertion=v27SupplierInsertion(v.id,group,assigned,profiles,homes[v.id]);
      const territory=v27TerritoryFit(v,group,profiles);
      const unity=v27ProjectUnityBonus(v.id,group,assigned);
      const loadOrders=assigned[v.id].length;
      const loadStops=v26UniqueCount(assigned[v.id],'pickupAddress')+v26UniqueCount(assigned[v.id],'dropAddress');
      const overload=Math.max(0,loadOrders-totalTarget)*16;
      return{v,value:insertion+territory+loadOrders*4+loadStops*2+overload-unity};
    }).sort((a,b)=>a.value-b.value);
    const best=ranked[0].v;
    for(const o of group){o.vehicleId=best.id;assigned[best.id].push(o)}
  }

  // Projekt-egységesítés: ha ugyanaz a projekt több sofőrnél van, és nincs szálas kényszer,
  // lehetőleg ahhoz kerül minden, akinél a legtöbb rendelése van és útvonalilag is reális.
  const projectGroups=v27GroupBy(orders,v27ProjectKey);
  for(const group of projectGroups.values()){
    const nonLong=group.filter(o=>!o.longMaterialReason);if(nonLong.length<2)continue;
    const counts=new Map();for(const o of group)counts.set(o.vehicleId,(counts.get(o.vehicleId)||0)+1);
    if(counts.size<=1)continue;
    const candidates=drivers.map(v=>({v,count:counts.get(v.id)||0,add:nonLong.reduce((s,o)=>s+v26ApproxInsertion(o,assigned[v.id],profiles,homes[v.id]),0)}))
      .sort((a,b)=>b.count-a.count||a.add-b.add);
    const target=candidates[0].v;
    for(const o of nonLong){if(o.vehicleId===target.id)continue;const old=o.vehicleId;assigned[old]=assigned[old].filter(x=>x.id!==o.id);o.vehicleId=target.id;assigned[target.id].push(o)}
  }
  return{orders,profiles,homes,assigned};
}

async function v27BuildRoutePlan(vehicleId,profiles=null){
  const vehicle=state.vehicles.find(v=>v.id===vehicleId),home=await vehicleHome(vehicle||{});
  const orders=dayOrders(vehicleId).slice();
  if(!profiles){profiles={};for(const o of orders)profiles[o.id]=await orderGeoProfile(o)}
  const supplierGroups=v27GroupBy(orders,v27SupplierKey),projectGroups=v27GroupBy(orders,v27ProjectKey);
  const unvisitedSuppliers=new Set(supplierGroups.keys()),picked=new Set(),delivered=new Set(),events=[];
  let current=home;
  const pointOfSupplier=k=>v27GroupPoint(supplierGroups.get(k)||[],profiles,'pickup');
  const pointOfProject=k=>v27GroupPoint(projectGroups.get(k)||[],profiles,'drop');
  const projectReady=k=>(projectGroups.get(k)||[]).every(o=>picked.has(o.id))&&!delivered.has(k);
  const readyProjects=()=>[...projectGroups.keys()].filter(projectReady);
  const nearestKey=(keys,pointFn)=>keys.slice().sort((a,b)=>dist(current,pointFn(a))-dist(current,pointFn(b)))[0];
  while(unvisitedSuppliers.size){
    const supplierKey=nearestKey([...unvisitedSuppliers],pointOfSupplier),supplierOrders=supplierGroups.get(supplierKey)||[],p=pointOfSupplier(supplierKey);
    events.push({type:'pickup',key:supplierKey,name:supplierOrders[0]?.pickupName||'Felrakó',address:supplierOrders[0]?.pickupAddress||'',orders:supplierOrders.map(o=>o.id),point:p});
    supplierOrders.forEach(o=>picked.add(o.id));unvisitedSuppliers.delete(supplierKey);if(p)current=p;

    // Csak olyan projektet rakunk le közben, amelynek az összes, ehhez a sofőrhöz tartozó
    // aznapi rendelése már az autón van, és kis kerülővel a következő felrakó útjába esik.
    let changed=true;
    while(changed){
      changed=false;const ready=readyProjects();if(!ready.length)break;
      const nextSupplier=unvisitedSuppliers.size?nearestKey([...unvisitedSuppliers],pointOfSupplier):null;
      const nextPoint=nextSupplier?pointOfSupplier(nextSupplier):home;
      const feasible=ready.map(k=>{const dp=pointOfProject(k);const direct=dist(current,nextPoint),via=dist(current,dp)+dist(dp,nextPoint);return{k,detour:via-direct,d:dist(current,dp)}})
        .filter(x=>!unvisitedSuppliers.size||x.detour<=5.5).sort((a,b)=>a.detour-b.detour||a.d-b.d);
      if(!feasible.length)break;
      const k=feasible[0].k,g=projectGroups.get(k)||[],dp=pointOfProject(k);
      events.push({type:'drop',key:k,name:g[0]?.projectName||'Lerakó',address:g[0]?.dropAddress||'',orders:g.map(o=>o.id),point:dp});
      delivered.add(k);if(dp)current=dp;changed=true;
    }
  }
  // Az összes felrakás után a még nyitott projekteket logikus, legközelebbi sorrendben zárjuk.
  while(readyProjects().length){
    const k=nearestKey(readyProjects(),pointOfProject),g=projectGroups.get(k)||[],dp=pointOfProject(k);
    events.push({type:'drop',key:k,name:g[0]?.projectName||'Lerakó',address:g[0]?.dropAddress||'',orders:g.map(o=>o.id),point:dp});
    delivered.add(k);if(dp)current=dp;
  }
  state.routePlans=state.routePlans||{};state.routePlans[selectedDate()]=state.routePlans[selectedDate()]||{};state.routePlans[selectedDate()][vehicleId]=events;
  // Buboréksorrend: felrakási blokk szerint, azon belül a lerakási sorrend alapján.
  const dropIndex=new Map(events.filter(e=>e.type==='drop').map((e,i)=>[e.key,i]));
  const pickupIndex=new Map(events.filter(e=>e.type==='pickup').map((e,i)=>[e.key,i]));
  orders.sort((a,b)=>(pickupIndex.get(v27SupplierKey(a))??999)-(pickupIndex.get(v27SupplierKey(b))??999)||(dropIndex.get(v27ProjectKey(a))??999)-(dropIndex.get(v27ProjectKey(b))??999));
  orders.forEach((o,i)=>o.sequence=i+1);
  return events;
}

balance=async function(){
  try{
    const result=await v27Distribute();
    for(const v of activeVehicles())await v27BuildRoutePlan(v.id,result.profiles);
    save();alert('Fuvarok szétosztva.');
  }catch(err){console.error(err);alert('A fuvarok szétosztása közben hiba történt: '+(err?.message||err))}
};
optimizeAll=async function(doSave=true){
  try{
    for(const v of activeVehicles())await v27BuildRoutePlan(v.id);
    if(doSave){save();alert('Optimalizálás befejezve.');}
  }catch(err){console.error(err);alert('Az optimalizálás közben hiba történt: '+(err?.message||err))}
};
v24DropoffSummary=function(list){
  const vehicleId=list[0]?.vehicleId,date=selectedDate(),events=state.routePlans?.[date]?.[vehicleId]||[];
  const drops=events.filter(e=>e.type==='drop');
  if(!drops.length)return '<aside class="dropoff-summary"><h3>Lerakók</h3><div class="dropoff-empty">Nincs lerakó az adott napon.</div></aside>';
  return `<aside class="dropoff-summary"><h3>Lerakók · útvonal szerinti sorrend</h3><div class="dropoff-summary-list">${drops.map((e,i)=>{const nos=e.orders.map(id=>state.orders.find(o=>o.id===id)?.orderNo).filter(Boolean);return`<div class="dropoff-stop"><b>${i+1}. ${esc(e.name)}</b><span>${esc([...new Set(nos)].join(', '))}</span>${e.address?`<span>${esc(e.address)}</span>`:''}</div>`}).join('')}</div></aside>`;
};
drawMap=async function(id){
  const map=maps[id],date=selectedDate();if(!map)return;
  const v=state.vehicles.find(x=>x.id===id),home=await vehicleHome(v||{}),events=(state.routePlans?.[date]?.[id]||await v27BuildRoutePlan(id));
  const pts=[];if(home)pts.push(home);
  for(const e of events){
    if(!e.point)continue;pts.push(e.point);
    if(e.type==='pickup')L.marker(e.point,{title:`Felrakó: ${e.name}`}).addTo(map).bindPopup(`<b>Felrakó</b><br>${esc(e.name)}<br>${esc(e.address||'')}`);
  }
  if(home)pts.push(home);
  if(pts.length>1){const rr=await roadRoute(pts),coords=rr?rr.geometry.coordinates.map(c=>[c[1],c[0]]):pts;const line=L.polyline(coords,{weight:4}).addTo(map);map.fitBounds(line.getBounds(),{padding:[20,20]});state.routeStats=state.routeStats||{};state.routeStats[date]=state.routeStats[date]||{};state.routeStats[date][id]={km:rr?rr.distance/1000:coords.slice(1).reduce((s,p,i)=>s+dist(coords[i],p),0),minutes:rr?rr.duration/60:0};saveStateToStorageV76()}
};


/* ==================== V28 ====================
   Kötelező szabályok:
   - egy sofőr egy beszállítóhoz egy napon belül pontosan egyszer megy
   - címváltozáskor a fuvar, térkép és útvonalterv azonnal frissül
   - kézzel módosított törzsadatot import/szinkron nem ír felül
*/
function v28SupplierKey(o){return norm(o.pickupName||o.pickupAddress||'ismeretlen-felrako')}
v27SupplierKey=v28SupplierKey;

function v28InvalidateRoutes(addresses=[]){
  state.routePlans={};state.routeStats={};
  for(const a of addresses.filter(Boolean))delete state.geo[a];
}
function v28ResyncMasterRecord(type,record,oldRecord={}){
  const changed=[];
  if(type==='suppliers'){
    for(const o of state.orders){
      const match=(record.id&&o.supplierId===record.id)||(!o.supplierId&&norm(o.pickupName)===norm(record.name))||norm(o.pickupName)===norm(oldRecord.name||record.name);
      if(!match)continue;
      changed.push(o.pickupAddress);
      o.supplierId=record.id;o.pickupName=record.name;o.pickupAddress=record.address||'';o.pickupNote=record.pickupNote||'';o.missingSupplierMaster=false;
      changed.push(o.pickupAddress);
    }
  }else if(type==='projects'){
    for(const o of state.orders){
      const match=(record.id&&o.projectId===record.id)||(!o.projectId&&norm(o.projectName)===norm(record.name))||norm(o.projectName)===norm(oldRecord.name||record.name);
      if(!match)continue;
      changed.push(o.dropAddress);
      o.projectId=record.id;o.projectName=record.name;o.dropAddress=record.address||'';o.missingProjectMaster=false;
      changed.push(o.dropAddress);
    }
  }
  v28InvalidateRoutes(changed);
}

// Törzsadat-szerkesztés: kézi felülírás jelölése és az összes kapcsolódó fuvar azonnali frissítése.
(function installV28MasterPersistence(){
  const previous=$('#masterForm').onsubmit;
  $('#masterForm').onsubmit=e=>{
    const type=masterType,id=$('#editMasterId').value;
    const old=id?{...(state[type].find(x=>x.id===id)||{})}:{};
    previous(e);
    const record=id?state[type].find(x=>x.id===id):state[type][state[type].length-1];
    if(!record)return;
    record.manualOverride=true;record.manualEditedAt=new Date().toISOString();
    v28ResyncMasterRecord(type,record,old);
    saveStateToStorageV76();render();
    setTimeout(()=>{initMaps();renderReports()},50);
  };
})();

// Fuvarbuborék/cím szerkesztése után ne maradhasson régi, gyorsítótárazott útvonal.
(function installV28OrderRouteRefresh(){
  const previous=$('#orderForm').onsubmit;
  $('#orderForm').onsubmit=e=>{
    const id=$('#orderId').value,old=state.orders.find(x=>x.id===id),before=[old?.pickupAddress,old?.dropAddress];
    previous(e);
    const saved=id?state.orders.find(x=>x.id===id):state.orders[state.orders.length-1];
    v28InvalidateRoutes([...before,saved?.pickupAddress,saved?.dropAddress]);
    saveStateToStorageV76();render();
    setTimeout(()=>{initMaps();renderReports()},50);
  };
})();

// Telephely-választó módosítása is teljes útvonalfrissítést indít.
const v28OldChangeSupplierLocation=window.changeSupplierLocation;
window.changeSupplierLocation=(orderId,supplierId)=>{
  const o=state.orders.find(x=>x.id===orderId),old=o?.pickupAddress;
  v28OldChangeSupplierLocation(orderId,supplierId);
  v28InvalidateRoutes([old,o?.pickupAddress]);saveStateToStorageV76();render();setTimeout(initMaps,50);
};

// Szigorú beszállítói blokkok: egy sofőr ugyanazon a napon ugyanahhoz a cégnévhez csak egyszer térhet be.
async function v28BuildRoutePlan(vehicleId,profiles=null){
  const vehicle=state.vehicles.find(v=>v.id===vehicleId),home=await vehicleHome(vehicle||{}),orders=dayOrders(vehicleId).slice();
  if(!profiles){profiles={};for(const o of orders)profiles[o.id]=await orderGeoProfile(o)}
  const supplierGroups=v27GroupBy(orders,v28SupplierKey),projectGroups=v27GroupBy(orders,v27ProjectKey);
  const unvisitedSuppliers=new Set(supplierGroups.keys()),picked=new Set(),delivered=new Set(),events=[];let current=home;
  const pointOfSupplier=k=>v27GroupPoint(supplierGroups.get(k)||[],profiles,'pickup');
  const pointOfProject=k=>v27GroupPoint(projectGroups.get(k)||[],profiles,'drop');
  const projectReady=k=>(projectGroups.get(k)||[]).every(o=>picked.has(o.id))&&!delivered.has(k);
  const readyProjects=()=>[...projectGroups.keys()].filter(projectReady);
  const nearestKey=(keys,pointFn)=>keys.slice().sort((a,b)=>dist(current,pointFn(a))-dist(current,pointFn(b)))[0];
  while(unvisitedSuppliers.size){
    const supplierKey=nearestKey([...unvisitedSuppliers],pointOfSupplier),supplierOrders=supplierGroups.get(supplierKey)||[],p=pointOfSupplier(supplierKey);
    // EGYETLEN felrakási esemény a beszállító összes, ennél a sofőrnél lévő rendelésére.
    events.push({type:'pickup',key:supplierKey,name:supplierOrders[0]?.pickupName||'Felrakó',address:supplierOrders[0]?.pickupAddress||'',orders:supplierOrders.map(o=>o.id),point:p});
    supplierOrders.forEach(o=>picked.add(o.id));unvisitedSuppliers.delete(supplierKey);if(p)current=p;
    let changed=true;
    while(changed){
      changed=false;const ready=readyProjects();if(!ready.length)break;
      const nextSupplier=unvisitedSuppliers.size?nearestKey([...unvisitedSuppliers],pointOfSupplier):null,nextPoint=nextSupplier?pointOfSupplier(nextSupplier):home;
      const feasible=ready.map(k=>{const dp=pointOfProject(k),direct=dist(current,nextPoint),via=dist(current,dp)+dist(dp,nextPoint);return{k,detour:via-direct,d:dist(current,dp)}})
        .filter(x=>!unvisitedSuppliers.size||x.detour<=5.5).sort((a,b)=>a.detour-b.detour||a.d-b.d);
      if(!feasible.length)break;
      const k=feasible[0].k,g=projectGroups.get(k)||[],dp=pointOfProject(k);
      events.push({type:'drop',key:k,name:g[0]?.projectName||'Lerakó',address:g[0]?.dropAddress||'',orders:g.map(o=>o.id),point:dp});delivered.add(k);if(dp)current=dp;changed=true;
    }
  }
  while(readyProjects().length){const k=nearestKey(readyProjects(),pointOfProject),g=projectGroups.get(k)||[],dp=pointOfProject(k);events.push({type:'drop',key:k,name:g[0]?.projectName||'Lerakó',address:g[0]?.dropAddress||'',orders:g.map(o=>o.id),point:dp});delivered.add(k);if(dp)current=dp}
  state.routePlans=state.routePlans||{};state.routePlans[selectedDate()]=state.routePlans[selectedDate()]||{};state.routePlans[selectedDate()][vehicleId]=events;
  const dropIndex=new Map(events.filter(e=>e.type==='drop').map((e,i)=>[e.key,i])),pickupIndex=new Map(events.filter(e=>e.type==='pickup').map((e,i)=>[e.key,i]));
  orders.sort((a,b)=>(pickupIndex.get(v28SupplierKey(a))??999)-(pickupIndex.get(v28SupplierKey(b))??999)||(dropIndex.get(v27ProjectKey(a))??999)-(dropIndex.get(v27ProjectKey(b))??999));orders.forEach((o,i)=>o.sequence=i+1);return events;
}
v27BuildRoutePlan=v28BuildRoutePlan;

balance=async function(){try{const result=await v27Distribute();for(const v of activeVehicles())await v28BuildRoutePlan(v.id,result.profiles);save();alert('Fuvarok szétosztva.')}catch(err){console.error(err);alert('A fuvarok szétosztása közben hiba történt: '+(err?.message||err))}};
optimizeAll=async function(doSave=true){try{for(const v of activeVehicles())await v28BuildRoutePlan(v.id);if(doSave){save();alert('Optimalizálás befejezve.')}}catch(err){console.error(err);alert('Az optimalizálás közben hiba történt: '+(err?.message||err))}};

/* ==================== V29 ====================
   Útvonal-optimalizálás javítása:
   - azonos beszállító egyetlen napi megálló
   - egymáshoz közeli beszállítók összefüggő felrakási blokkot alkotnak
   - távoli beszállító nem kerülhet két közeli telephely közé
   - lerakás csak teljesíthető projektként és csak ésszerű útvonali kitérővel kerül közbe
*/
function v29FinitePoint(p){return Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])}
function v29Km(a,b){return v29FinitePoint(a)&&v29FinitePoint(b)?dist(a,b):9999}

// Közeli telephelyekből összefüggő csoportokat képez. A lánckapcsolat is számít:
// ha A közel van B-hez és B közel van C-hez, akkor egy blokk maradnak.
function v29SupplierClusters(keys,pointFn,thresholdKm=4){
  const left=new Set(keys),clusters=[];
  while(left.size){
    const seed=left.values().next().value;
    left.delete(seed);
    const cluster=[seed],queue=[seed];
    while(queue.length){
      const a=queue.shift(),ap=pointFn(a);
      for(const b of [...left]){
        if(v29Km(ap,pointFn(b))<=thresholdKm){
          left.delete(b);cluster.push(b);queue.push(b);
        }
      }
    }
    clusters.push(cluster);
  }
  return clusters;
}

function v29ClusterPoint(cluster,pointFn){
  const pts=cluster.map(pointFn).filter(v29FinitePoint);
  if(!pts.length)return null;
  return [pts.reduce((s,p)=>s+p[0],0)/pts.length,pts.reduce((s,p)=>s+p[1],0)/pts.length];
}

// A blokk belső sorrendjét legközelebbi szomszéddal rendezi, majd egy egyszerű
// 2-opt javítással kiküszöböli a fölösleges keresztezéseket/cikázást.
function v29OrderCluster(cluster,start,pointFn){
  const left=new Set(cluster),ordered=[];let cur=start;
  while(left.size){
    const next=[...left].sort((a,b)=>v29Km(cur,pointFn(a))-v29Km(cur,pointFn(b)))[0];
    ordered.push(next);left.delete(next);cur=pointFn(next)||cur;
  }
  if(ordered.length<4)return ordered;
  let improved=true,guard=0;
  while(improved&&guard++<20){
    improved=false;
    for(let i=0;i<ordered.length-2;i++)for(let j=i+1;j<ordered.length-1;j++){
      const a=i===0?start:pointFn(ordered[i-1]),b=pointFn(ordered[i]),c=pointFn(ordered[j]),d=pointFn(ordered[j+1]);
      const before=v29Km(a,b)+v29Km(c,d),after=v29Km(a,c)+v29Km(b,d);
      if(after+0.15<before){ordered.splice(i,j-i+1,...ordered.slice(i,j+1).reverse());improved=true}
    }
  }
  return ordered;
}

async function v29BuildRoutePlan(vehicleId,profiles=null){
  const vehicle=state.vehicles.find(v=>v.id===vehicleId),home=await vehicleHome(vehicle||{}),orders=dayOrders(vehicleId).slice();
  if(!profiles){profiles={};for(const o of orders)profiles[o.id]=await orderGeoProfile(o)}
  const supplierGroups=v27GroupBy(orders,v28SupplierKey),projectGroups=v27GroupBy(orders,v27ProjectKey);
  const picked=new Set(),delivered=new Set(),events=[];let current=home;
  const pointOfSupplier=k=>v27GroupPoint(supplierGroups.get(k)||[],profiles,'pickup');
  const pointOfProject=k=>v27GroupPoint(projectGroups.get(k)||[],profiles,'drop');
  const projectReady=k=>(projectGroups.get(k)||[]).every(o=>picked.has(o.id))&&!delivered.has(k);
  const readyProjects=()=>[...projectGroups.keys()].filter(projectReady);
  const addDrop=k=>{const g=projectGroups.get(k)||[],p=pointOfProject(k);events.push({type:'drop',key:k,name:g[0]?.projectName||'Lerakó',address:g[0]?.dropAddress||'',orders:g.map(o=>o.id),point:p});delivered.add(k);if(p)current=p};

  // 1) Fizikai közelség alapján beszállítói blokkokat képezünk.
  const pendingClusters=v29SupplierClusters([...supplierGroups.keys()],pointOfSupplier,4);

  while(pendingClusters.length){
    // 2) A teljes következő blokkot választjuk ki, nem egyetlen pontot. Így egy távoli
    // Gienger nem kerülhet a közeli Merkapt és Larex közé.
    pendingClusters.sort((a,b)=>v29Km(current,v29ClusterPoint(a,pointOfSupplier))-v29Km(current,v29ClusterPoint(b,pointOfSupplier)));
    const cluster=pendingClusters.shift();
    const orderedSuppliers=v29OrderCluster(cluster,current,pointOfSupplier);

    // 3) A blokk összes felrakója megszakítás nélkül következik egymás után.
    for(const supplierKey of orderedSuppliers){
      const supplierOrders=supplierGroups.get(supplierKey)||[],p=pointOfSupplier(supplierKey);
      events.push({type:'pickup',key:supplierKey,name:supplierOrders[0]?.pickupName||'Felrakó',address:supplierOrders[0]?.pickupAddress||'',orders:supplierOrders.map(o=>o.id),point:p});
      supplierOrders.forEach(o=>picked.add(o.id));if(p)current=p;
    }

    // 4) A felrakási blokk után útba eső, már teljes egészében az autón lévő projekt
    // lerakható. A következő blokkhoz képest csak kis kerülő engedett.
    let keepDropping=true;
    while(keepDropping){
      keepDropping=false;
      const ready=readyProjects();if(!ready.length)break;
      const nextCluster=pendingClusters.length?pendingClusters.slice().sort((a,b)=>v29Km(current,v29ClusterPoint(a,pointOfSupplier))-v29Km(current,v29ClusterPoint(b,pointOfSupplier)))[0]:null;
      const nextPoint=nextCluster?v29ClusterPoint(nextCluster,pointOfSupplier):home;
      const options=ready.map(k=>{const p=pointOfProject(k),direct=v29Km(current,nextPoint),via=v29Km(current,p)+v29Km(p,nextPoint);return{k,p,detour:via-direct,near:v29Km(current,p)}})
        .filter(x=>!nextCluster||x.detour<=4)
        .sort((a,b)=>a.detour-b.detour||a.near-b.near);
      if(options.length){addDrop(options[0].k);keepDropping=true}
    }
  }

  // 5) A nap végén megmaradt teljes projektek optimális, közeli sorrendben kerülnek lerakásra.
  while(readyProjects().length){
    const k=readyProjects().sort((a,b)=>v29Km(current,pointOfProject(a))-v29Km(current,pointOfProject(b)))[0];addDrop(k)
  }

  state.routePlans=state.routePlans||{};state.routePlans[selectedDate()]=state.routePlans[selectedDate()]||{};state.routePlans[selectedDate()][vehicleId]=events;
  const dropIndex=new Map(events.filter(e=>e.type==='drop').map((e,i)=>[e.key,i])),pickupIndex=new Map(events.filter(e=>e.type==='pickup').map((e,i)=>[e.key,i]));
  orders.sort((a,b)=>(pickupIndex.get(v28SupplierKey(a))??999)-(pickupIndex.get(v28SupplierKey(b))??999)||(dropIndex.get(v27ProjectKey(a))??999)-(dropIndex.get(v27ProjectKey(b))??999));
  orders.forEach((o,i)=>o.sequence=i+1);return events;
}

v27BuildRoutePlan=v29BuildRoutePlan;
balance=async function(){try{const result=await v27Distribute();for(const v of activeVehicles())await v29BuildRoutePlan(v.id,result.profiles);save();alert('Fuvarok szétosztva.')}catch(err){console.error(err);alert('A fuvarok szétosztása közben hiba történt: '+(err?.message||err))}};
optimizeAll=async function(doSave=true){try{for(const v of activeVehicles())await v29BuildRoutePlan(v.id);if(doSave){save();alert('Optimalizálás befejezve.')}}catch(err){console.error(err);alert('Az optimalizálás közben hiba történt: '+(err?.message||err))}};


/* ==================== V30 ====================
   Kétlépcsős, szabályalapú napi szervezés:
   1. igazságos fuvarszétosztás a három sofőr között;
   2. sofőrönkénti útvonal-optimalizálás a valós indulási címtől.
   A feltöltött mintatáblák logikája szerint a beszállítói tételek blokkokban maradnak,
   ugyanaz a sofőr ugyanahhoz a beszállítóhoz csak egyszer megy, és a reggel útba eső
   felrakók nem kerülhetnek a nap végére.
*/
function v30UnitKey(o){return `${v28SupplierKey(o)}||${v27ProjectKey(o)}`}
function v30GroupByKey(list,keyFn){const m=new Map();for(const x of list){const k=keyFn(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m}
function v30TargetLoads(total,n){const base=Math.floor(total/n),extra=total%n;return Array.from({length:n},(_,i)=>base+(i<extra?1:0))}
function v30DriverTerritoryPenalty(v,unit,profiles){
  const key=v24DriverKey(v),regions=v27GroupRegions(unit,profiles);
  if(key==='mario'&&regions.includes('buda'))return 8;
  if(key==='patrik'&&(regions.includes('pest')||regions.includes('south-pest')))return 8;
  if(key==='martin'&&(regions.includes('buda')||regions.includes('south-pest')))return -1.5;
  return 0;
}
function v30UnitPoint(unit,profiles,kind){return v27GroupPoint(unit,profiles,kind)}
function v30AssignmentCost(v,unit,assigned,profiles,home,target){
  const pickup=v30UnitPoint(unit,profiles,'pickup'),drop=v30UnitPoint(unit,profiles,'drop');
  const load=assigned[v.id].length,nextLoad=load+unit.length;
  const capacityPenalty=Math.max(0,nextLoad-target)*120;
  const balancePenalty=Math.abs(nextLoad-target)*7;
  const route=v29Km(home,pickup)+v29Km(pickup,drop)*.65;
  const territory=v30DriverTerritoryPenalty(v,unit,profiles);
  const existingProjects=new Set(assigned[v.id].map(v27ProjectKey));
  const unity=unit.some(o=>existingProjects.has(v27ProjectKey(o)))?-12:0;
  return route+territory+capacityPenalty+balancePenalty+unity;
}
async function v30Distribute(){
  const drivers=activeVehicles();if(!drivers.length)throw new Error('Nincs aktív jármű.');
  const orders=state.orders.filter(o=>o.scheduleDate===selectedDate());if(!orders.length)throw new Error('Nincs szétosztható fuvar az adott napon.');
  const profiles={},homes={},assigned={};
  for(const v of drivers){homes[v.id]=await vehicleHome(v);assigned[v.id]=[]}
  for(const o of orders){syncOrderFromMasters(o);profiles[o.id]=await orderGeoProfile(o);o.vehicleId='';o.sequence=999}
  const martin=drivers.find(v=>v24DriverKey(v)==='martin');
  const longTarget=(martin&&canCarryLong(martin))?martin:drivers.find(canCarryLong);
  for(const o of orders.filter(o=>o.longMaterialReason))if(longTarget){o.vehicleId=longTarget.id;assigned[longTarget.id].push(o)}

  const remaining=orders.filter(o=>!o.vehicleId);
  // Beszállító+projekt egység: a projekt egyben marad, de egy nagy beszállító terhe több sofőr között is
  // igazságosan osztható. Sofőrönként ettől még csak egyetlen látogatás lesz ugyanahhoz a beszállítóhoz.
  const units=[...v30GroupByKey(remaining,v30UnitKey).values()].sort((a,b)=>b.length-a.length);
  const targets=v30TargetLoads(orders.length,drivers.length);
  const targetById={};drivers.slice().sort((a,b)=>assigned[b.id].length-assigned[a.id].length).forEach((v,i)=>targetById[v.id]=targets[i]);
  for(const unit of units){
    const ranked=drivers.map(v=>({v,cost:v30AssignmentCost(v,unit,assigned,profiles,homes[v.id],targetById[v.id])}))
      .sort((a,b)=>a.cost-b.cost||assigned[a.v.id].length-assigned[b.v.id].length);
    const target=ranked[0].v;for(const o of unit){o.vehicleId=target.id;assigned[target.id].push(o)}
  }

  // Utókiegyenlítés: nem hosszú, teljes projekt-egységeket mozgatunk, amíg a darabszámkülönbség
  // legfeljebb kettő, vagy nincs további ésszerűen mozgatható egység.
  for(let guard=0;guard<100;guard++){
    const sorted=drivers.slice().sort((a,b)=>assigned[a.id].length-assigned[b.id].length),low=sorted[0],high=sorted[sorted.length-1];
    if(assigned[high.id].length-assigned[low.id].length<=2)break;
    const movable=[...v30GroupByKey(assigned[high.id].filter(o=>!o.longMaterialReason),v30UnitKey).values()]
      .filter(g=>assigned[high.id].length-g.length>=assigned[low.id].length)
      .map(g=>({g,score:v30AssignmentCost(low,g,assigned,profiles,homes[low.id],targetById[low.id])}))
      .sort((a,b)=>a.score-b.score||a.g.length-b.g.length);
    if(!movable.length)break;const g=movable[0].g;
    for(const o of g){assigned[high.id]=assigned[high.id].filter(x=>x.id!==o.id);o.vehicleId=low.id;assigned[low.id].push(o)}
  }
  return{orders,profiles,homes,assigned};
}
function v30Centroid(points){const p=points.filter(v29FinitePoint);return p.length?[p.reduce((s,x)=>s+x[0],0)/p.length,p.reduce((s,x)=>s+x[1],0)/p.length]:null}
function v30ClusterTraversal(cluster,start,pointFn,target){
  const left=new Set(cluster),order=[];let cur=start;
  while(left.size){
    const next=[...left].map(k=>{const p=pointFn(k);return{k,score:v29Km(cur,p)+(target?v29Km(p,target)*.35:0)}}).sort((a,b)=>a.score-b.score)[0].k;
    order.push(next);left.delete(next);cur=pointFn(next)||cur;
  }
  return order;
}
function v30ClusterChoice(clusters,current,pointFn,futureTarget){
  return clusters.map((cluster,i)=>{
    const ordered=v30ClusterTraversal(cluster,current,pointFn,futureTarget);let cur=current,path=0;
    for(const k of ordered){const p=pointFn(k);path+=v29Km(cur,p);cur=p||cur}
    // A közvetlen útvonalhoz képesti kitérő kapja a legnagyobb súlyt. Ettől a város felé
    // vezető úton fekvő felrakó reggelre kerül, nem a nap végére.
    const direct=futureTarget?v29Km(current,futureTarget):0;
    const detour=futureTarget?path+v29Km(cur,futureTarget)-direct:path;
    return{i,cluster,ordered,score:detour*5+path};
  }).sort((a,b)=>a.score-b.score)[0];
}
async function v30BuildRoutePlan(vehicleId,profiles=null){
  const vehicle=state.vehicles.find(v=>v.id===vehicleId),home=await vehicleHome(vehicle||{}),orders=dayOrders(vehicleId).slice();
  if(!profiles){profiles={};for(const o of orders)profiles[o.id]=await orderGeoProfile(o)}
  const supplierGroups=v27GroupBy(orders,v28SupplierKey),projectGroups=v27GroupBy(orders,v27ProjectKey);
  const picked=new Set(),delivered=new Set(),events=[];let current=home;
  const pointOfSupplier=k=>v27GroupPoint(supplierGroups.get(k)||[],profiles,'pickup');
  const pointOfProject=k=>v27GroupPoint(projectGroups.get(k)||[],profiles,'drop');
  const projectReady=k=>(projectGroups.get(k)||[]).every(o=>picked.has(o.id))&&!delivered.has(k);
  const readyProjects=()=>[...projectGroups.keys()].filter(projectReady);
  const addDrop=k=>{const g=projectGroups.get(k)||[],p=pointOfProject(k);events.push({type:'drop',key:k,name:g[0]?.projectName||'Lerakó',address:g[0]?.dropAddress||'',orders:g.map(o=>o.id),point:p});delivered.add(k);if(p)current=p};
  const clusters=v29SupplierClusters([...supplierGroups.keys()],pointOfSupplier,4);
  while(clusters.length){
    const remainingSupplierPts=clusters.flat().map(pointOfSupplier),remainingDropPts=[...projectGroups.keys()].filter(k=>!delivered.has(k)).map(pointOfProject);
    const futureTarget=v30Centroid([...remainingSupplierPts,...remainingDropPts])||home;
    const choice=v30ClusterChoice(clusters,current,pointOfSupplier,futureTarget);clusters.splice(choice.i,1);
    for(const supplierKey of choice.ordered){
      const g=supplierGroups.get(supplierKey)||[],p=pointOfSupplier(supplierKey);
      events.push({type:'pickup',key:supplierKey,name:g[0]?.pickupName||'Felrakó',address:g[0]?.pickupAddress||'',orders:g.map(o=>o.id),point:p});
      g.forEach(o=>picked.add(o.id));if(p)current=p;
    }
    // A beszállítói blokkot nem szakítjuk meg. Utána csak valóban útba eső, teljes projekt rakható le.
    let again=true;while(again){again=false;const ready=readyProjects();if(!ready.length)break;
      const nextTarget=clusters.length?v30Centroid(clusters.flat().map(pointOfSupplier)):home;
      const best=ready.map(k=>{const p=pointOfProject(k),direct=v29Km(current,nextTarget),via=v29Km(current,p)+v29Km(p,nextTarget);return{k,detour:via-direct,near:v29Km(current,p)}})
        .filter(x=>!clusters.length||x.detour<=3.5).sort((a,b)=>a.detour-b.detour||a.near-b.near)[0];
      if(best){addDrop(best.k);again=true}
    }
  }
  while(readyProjects().length){
    const ready=readyProjects(),next=ready.map(k=>({k,score:v29Km(current,pointOfProject(k))+v29Km(pointOfProject(k),home)*.2})).sort((a,b)=>a.score-b.score)[0].k;addDrop(next)
  }
  state.routePlans=state.routePlans||{};state.routePlans[selectedDate()]=state.routePlans[selectedDate()]||{};state.routePlans[selectedDate()][vehicleId]=events;
  const dropIndex=new Map(events.filter(e=>e.type==='drop').map((e,i)=>[e.key,i])),pickupIndex=new Map(events.filter(e=>e.type==='pickup').map((e,i)=>[e.key,i]));
  orders.sort((a,b)=>(pickupIndex.get(v28SupplierKey(a))??999)-(pickupIndex.get(v28SupplierKey(b))??999)||(dropIndex.get(v27ProjectKey(a))??999)-(dropIndex.get(v27ProjectKey(b))??999));orders.forEach((o,i)=>o.sequence=i+1);return events;
}
v27BuildRoutePlan=v30BuildRoutePlan;
balance=async function(){try{const result=await v30Distribute();for(const v of activeVehicles())await v30BuildRoutePlan(v.id,result.profiles);save();const counts=activeVehicles().map(v=>`${v.driverName}: ${dayOrders(v.id).length}`).join(', ');alert(`Fuvarok igazságosan szétosztva. ${counts}`)}catch(err){console.error(err);alert('A fuvarok szétosztása közben hiba történt: '+(err?.message||err))}};
optimizeAll=async function(doSave=true){try{for(const v of activeVehicles())await v30BuildRoutePlan(v.id);if(doSave){save();alert('Útvonal-optimalizálás befejezve. Az indulási címek és az útba eső reggeli felrakók figyelembevételével újraszámolva.')}}catch(err){console.error(err);alert('Az optimalizálás közben hiba történt: '+(err?.message||err))}};


/* ==================== V31 ====================
   Kritikus javítás: a kezelőgombok mindig a legutoljára definiált
   balance és optimizeAll függvényeket hívják meg. A korábbi közvetlen
   függvényreferencia miatt a régi algoritmus maradt az onclick mezőben.
*/
(function v31BindLatestPlannerActions(){
  const bind=()=>{
    const balanceButton=document.getElementById('balanceBtn');
    const optimizeButton=document.getElementById('optimizeBtn');
    if(balanceButton){
      balanceButton.onclick=async event=>{
        event.preventDefault();
        console.info('[V31] Fuvar szétosztása: v30Distribute + v30BuildRoutePlan');
        return await balance();
      };
      balanceButton.dataset.algorithmVersion='31';
    }
    if(optimizeButton){
      optimizeButton.onclick=async event=>{
        event.preventDefault();
        console.info('[V31] Útvonal optimalizálása: v30BuildRoutePlan');
        return await optimizeAll();
      };
      optimizeButton.dataset.algorithmVersion='31';
    }
    window.FUVARSZERVEZO_VERSION='31';
    window.getFuvarszervezoDiagnostics=()=>({
      version:window.FUVARSZERVEZO_VERSION,
      balanceHandler:balanceButton?.dataset.algorithmVersion||null,
      optimizeHandler:optimizeButton?.dataset.algorithmVersion||null,
      activeDrivers:typeof activeVehicles==='function'?activeVehicles().map(v=>v.driverName):[]
    });
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});
  else bind();
})();

/* ===== V149 – MINDEN FELUGRÓ ABLAK FEJLÉCE RÖGZÍTVE ======================
   Telefonon (főképernyős módban is) a hosszú ablakokban a fejléc a
   tartalommal együtt felgördült, és a bezáró gomb kicsúszott a képből.
   Most MINDEN megnyíló ablaknál – a mostaniaknál és a később készülőknél is:
     - a fejléc (cím + ✕) a görgető terület tetején rögzítve marad;
     - telefonon az ablak teljes képernyős, az állapotsor alatt kezdődik;
     - ha az ablaknak nincs felül bezáró gombja, a program felrak egy ✕-et. */
function dialogCloseV149(d){
  const cancel=d.querySelector('[data-cancel]');
  if(cancel&&cancel.offsetParent!==null){cancel.click();return}
  try{d.close()}catch(_){}
}
function prepareDialogV149(d){
  if(!d||d.tagName!=='DIALOG')return;
  d.classList.add('v149-dlg');
  const head=d.querySelector('.dialog-head, .driver-focus-head, .cv-panel-head, .v149-dlg-bar');
  const closeSel='[data-close], .close, .driver-focus-close, .cv-close, .v149-x, [data-close-transfer]';
  if(head){
    head.classList.add('v149-sticky');
    if(!head.querySelector(closeSel)){const x=document.createElement('button');x.type='button';x.className='v149-x';x.setAttribute('aria-label','Bezárás');x.textContent='✕';x.onclick=()=>dialogCloseV149(d);head.appendChild(x)}
    return;
  }
  /* fejléc nélküli ablak (pl. választó, távollét, előzmények): rögzített sáv */
  const host=d.querySelector(':scope > form')||d;
  const title=host.querySelector(':scope > h3, :scope > h2');
  const bar=document.createElement('div');bar.className='v149-dlg-bar v149-sticky';
  const t=document.createElement('b');t.textContent=title?title.textContent:'';bar.appendChild(t);
  const x=document.createElement('button');x.type='button';x.className='v149-x';x.setAttribute('aria-label','Bezárás');x.textContent='✕';x.onclick=()=>dialogCloseV149(d);bar.appendChild(x);
  if(title)title.remove();
  host.insertBefore(bar,host.firstChild);
}
window.prepareDialogV149=prepareDialogV149;
(function installDialogV149(){
  if(typeof HTMLDialogElement==='undefined')return;
  for(const name of ['showModal','show']){
    const orig=HTMLDialogElement.prototype[name];
    if(typeof orig!=='function'||orig.__v149)continue;
    const wrapped=function(...args){try{prepareDialogV149(this)}catch(_){}const r=orig.apply(this,args);
      /* V150: megnyitáskor ne a ✕ kapja a fókuszt (kék keret egérrel is) – az ablak kapja */
      try{const a=document.activeElement;if(a&&this.contains(a)&&a.matches('.close, .driver-focus-close, .v149-x, [data-close-transfer], [data-close]')){if(!this.hasAttribute('tabindex'))this.setAttribute('tabindex','-1');this.focus({preventScroll:true})}}catch(_){}
      return r};
    wrapped.__v149=true;HTMLDialogElement.prototype[name]=wrapped;
  }
  if(typeof MutationObserver!=='undefined'&&document.documentElement){
    new MutationObserver(records=>{for(const r of records){const el=r.target;if(el.tagName==='DIALOG'&&el.open)try{prepareDialogV149(el)}catch(_){}
      for(const n of r.addedNodes||[])if(n.nodeType===1&&n.closest&&n.closest('dialog[open]'))try{prepareDialogV149(n.closest('dialog[open]'))}catch(_){}}})
      .observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['open'],childList:true});
  }
})();

/* ===== V149 – AUTÓ ↔ SOFŐR-FIÓK =========================================
   Eddig csak Márió, Patrik és Martin volt beépítve (név szerint). Most minden
   autóhoz kiválasztható, melyik sofőr-fiókhoz tartozik – így bármennyi új
   autó és sofőr felvehető, a fuvarjaik a saját telefonjukon jelennek meg.
   A sofőr-fiókot (e-mail, szerep = driver, driver_key) a Supabase
   allowed_users táblájában kell felvenni. */
function driverAccountOptionsV149(v){
  const users=(window.__driverUsersV149||[]);
  const current=String(v.driverKeyV149||'');
  const auto=(window.V44Online?.driverKeyFromOrder?.({vehicleId:v.id})||'');
  const opts=[`<option value="">${auto&&!current?`Automatikus (${esc(auto)})`:'– nincs hozzárendelve –'}</option>`];
  for(const u of users){const key=String(u.driver_key||'');if(!key)continue;opts.push(`<option value="${esc(key)}" ${key===current?'selected':''}>${esc(u.display_name||u.email)} · ${esc(key)}</option>`)}
  if(current&&!users.some(u=>String(u.driver_key||'')===current))opts.push(`<option value="${esc(current)}" selected>${esc(current)}</option>`);
  return opts.join('');
}
async function loadDriverUsersV149(){
  try{const list=await window.V44Online?.listUsers?.();window.__driverUsersV149=(list||[]).filter(u=>u.active!==false&&(u.role==='driver'||u.role==='test'));if(document.querySelector('.v149-driver-bind'))renderVehicles()}catch(_){}
}
window.loadDriverUsersV149=loadDriverUsersV149;
function setVehicleDriverV149(vehicleId,key){
  const v=state.vehicles.find(x=>x.id===vehicleId);if(!v)return;
  const other=key?state.vehicles.find(x=>x.id!==vehicleId&&String(x.driverKeyV149||'')===key):null;
  if(other&&!confirm(`Ez a sofőr-fiók már ${other.driverName||other.name} autójához van rendelve. Áthelyezzem ide?`)){renderVehicles();return}
  if(other)delete other.driverKeyV149;
  if(key)v.driverKeyV149=key;else delete v.driverKeyV149;
  /* a jövőbeli fuvarjai újra feltöltődnek, hogy a szerveren is az új sofőrhöz tartozzanak */
  for(const o of state.orders||[])if(o.vehicleId===vehicleId&&String(o.scheduleDate||'')>=today())o.driverKeySyncV149=key||'auto';
  save();renderVehicles();
  window.toastV147?.(key?`${v.driverName||v.name} autója a(z) „${key}” sofőr-fiókhoz rendelve.`:'A hozzárendelés törölve.');
}
window.setVehicleDriverV149=setVehicleDriverV149;

/* ===== V150 – A RÖGZÍTETT FEJLÉC PONTOSAN AZ ABLAK SZÉLÉIG ÉR ===========
   A V149 rögzített fejléce az ablak belső margóján belül állt meg: felette
   és mellette sáv maradt, ahol a görgetett szöveg kilátszott. Megnyitáskor
   megmérjük a rést, és a fejlécet a görgető terület széléig nyújtjuk (a
   tartalma a helyén marad); ablakméret-változáskor újramérjük. */
function scrollerOfV150(el,dialog){
  let sc=el.parentElement;
  while(sc&&sc!==dialog){const cs=getComputedStyle(sc);if(/(auto|scroll)/.test(cs.overflowY))break;sc=sc.parentElement}
  return sc||dialog;
}
function fitStickyHeadV150(dialog){
  const head=dialog&&dialog.querySelector('.v149-sticky');if(!head||!dialog.open)return;
  head.style.marginLeft=head.style.marginRight=head.style.top='';head.style.paddingLeft=head.style.paddingRight='';
  const sc=scrollerOfV150(head,dialog);
  const keep=sc.scrollTop;sc.scrollTop=0;
  const cs=getComputedStyle(sc),s=sc.getBoundingClientRect(),h=head.getBoundingClientRect();
  const bl=parseFloat(cs.borderLeftWidth)||0,bt=parseFloat(cs.borderTopWidth)||0;
  const innerLeft=s.left+bl,innerRight=innerLeft+sc.clientWidth,innerTop=s.top+bt;
  const gapL=Math.max(0,Math.round(h.left-innerLeft)),gapR=Math.max(0,Math.round(innerRight-h.right)),gapT=Math.max(0,Math.round(h.top-innerTop));
  const hs=getComputedStyle(head);
  if(gapL){head.style.marginLeft=`${(parseFloat(hs.marginLeft)||0)-gapL}px`;head.style.paddingLeft=`${(parseFloat(hs.paddingLeft)||0)+gapL}px`}
  if(gapR){head.style.marginRight=`${(parseFloat(hs.marginRight)||0)-gapR}px`;head.style.paddingRight=`${(parseFloat(hs.paddingRight)||0)+gapR}px`}
  head.style.setProperty('top',`-${gapT}px`,'important');
  sc.scrollTop=keep;
}
window.fitStickyHeadV150=fitStickyHeadV150;
/* V152: az alsó (mentés) sáv is pontosan az ablak aljáig és széléig ér –
   alatta/mellette nem látszik ki a görgetett tartalom */
function fitActionBarV152(dialog){
  const bar=dialog&&dialog.querySelector('.v150-actionbar');if(!bar||!dialog.open)return;
  bar.style.marginLeft=bar.style.marginRight=bar.style.bottom='';bar.style.paddingLeft=bar.style.paddingRight='';
  const sc=scrollerOfV150(bar,dialog);
  const cs=getComputedStyle(sc),s=sc.getBoundingClientRect(),b=bar.getBoundingClientRect();
  const bl=parseFloat(cs.borderLeftWidth)||0;
  const innerLeft=s.left+bl,innerRight=innerLeft+sc.clientWidth;
  const gapL=Math.max(0,Math.round(b.left-innerLeft)),gapR=Math.max(0,Math.round(innerRight-b.right));
  const pb=parseFloat(cs.paddingBottom)||0;
  const bs=getComputedStyle(bar);
  if(gapL){bar.style.marginLeft=`${(parseFloat(bs.marginLeft)||0)-gapL}px`;bar.style.paddingLeft=`${(parseFloat(bs.paddingLeft)||0)+gapL}px`}
  if(gapR){bar.style.marginRight=`${(parseFloat(bs.marginRight)||0)-gapR}px`;bar.style.paddingRight=`${(parseFloat(bs.paddingRight)||0)+gapR}px`}
  bar.style.setProperty('bottom',`-${pb}px`,'important');
}
window.fitActionBarV152=fitActionBarV152;
(function installFitV150(){
  if(typeof window==='undefined'||typeof prepareDialogV149!=='function')return;
  const prep=window.prepareDialogV149;
  window.prepareDialogV149=function(d){prep(d);const run=()=>{try{fitStickyHeadV150(d)}catch(_){}try{window.fitActionBarV152?.(d)}catch(_){}};if(window.requestAnimationFrame)requestAnimationFrame(run);setTimeout(run,60);setTimeout(run,300)};
  window.addEventListener('resize',()=>document.querySelectorAll('dialog[open]').forEach(d=>{try{fitStickyHeadV150(d)}catch(_){}try{window.fitActionBarV152?.(d)}catch(_){}}));
})();

/* V150: görgetéskor halvány elválasztó a fejléc alatt; a hosszú űrlapok
   mentés gombja az ablak alján rögzítve. */
(function installSheetPolishV150(){
  if(typeof window==='undefined'||typeof window.prepareDialogV149!=='function')return;
  const prep=window.prepareDialogV149;
  window.prepareDialogV149=function(d){
    prep(d);
    if(!d||d.__v150polish)return;d.__v150polish=true;
    d.addEventListener('scroll',e=>{const t=e.target;if(t&&t.nodeType===1)d.classList.toggle('v150-scrolled',t.scrollTop>4)},true);
    const submit=d.querySelector('form > button[type="submit"]:last-child');
    if(submit&&!submit.parentElement.querySelector('.v150-actionbar')){const bar=document.createElement('div');bar.className='v150-actionbar';submit.parentElement.insertBefore(bar,submit);bar.appendChild(submit)}
    const acts=d.querySelector('.v147-actions');if(acts){acts.classList.add('v150-actionbar');acts.querySelector('.primary')?.classList.add('v150-primary')}
  };
})();
