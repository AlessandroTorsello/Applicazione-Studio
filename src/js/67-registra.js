/* ================= REGISTRA NEL CIRCUITO (5.5) =================
   Chiesto da Alessandro il 26/12/2026: durante il circuito un tasto registra quello che suona e segna quale frammento sta
   suonando, per regolare l'ascolto del gira pagine sulle sue prove vere. Forse più avanti il tasto si toglie o si nasconde: si spegne
   da Impostazioni (D.impostazioni.no_registra).
   L'audio (MediaRecorder, Opus) si salva a pezzi di 10 s in IndexedDB «summum_registrazioni»: se l'app si chiude resta tutto tranne
   l'ultimo pezzo. Resta sul dispositivo: non entra nel backup né in Drive. Si esporta in un file .zip con audio e report.json.
   Il report segue lo stato della sessione 4 volte al secondo e scrive solo i cambiamenti. SPEC § 30. */
const REG = { ora: null, avvio: false, lista: null };
const REG_PEZZO = 10000, REG_BIT = 128000;
let regDbP = null;
function regDb() {
  if (!regDbP) regDbP = new Promise((res, rej) => {
    const r = indexedDB.open('summum_registrazioni', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('reg'); r.result.createObjectStore('pezzi'); };
    r.onsuccess = () => res(r.result); r.onerror = () => { regDbP = null; rej(r.error); };
  });
  return regDbP;
}
async function regOp(store, mode, fn) {
  const db = await regDb();
  return new Promise((res, rej) => { const tx = db.transaction(store, mode), r = fn(tx.objectStore(store)); let out; if (r) r.onsuccess = () => { out = r.result; }; tx.oncomplete = () => res(out); tx.onerror = tx.onabort = () => rej(tx.error || new Error('archivio')); });
}
const regPezzo = (id, k) => id + '/' + String(k).padStart(6, '0');
const regTutte = async () => (await regOp('reg', 'readonly', s => s.getAll())).sort((a, b) => a.inizio < b.inizio ? 1 : -1);
async function regElimina(id) { await regOp('pezzi', 'readwrite', s => { s.delete(IDBKeyRange.bound(id + '/', id + '/\uffff')); }); await regOp('reg', 'readwrite', s => { s.delete(id); }); }

/* ---------- report: che cosa stai suonando, istante per istante ---------- */
const regT = R => Math.round((performance.now() - R.t0) / 10) / 100;
/* Fotografia dello slot in corso. */
function regStato(S) {
  const P = slotOra(S); if (!P) return null;
  const { c, a, s, r } = S.pos, circ = S.circuiti[c];
  return { circuito: circ.n, andata: a, slot: circ.slot[s].etichetta, posto: s, rep: r, frammento: P.id || null, brano: P.brano, battute: P.battute, contesto: P.contesto,
    cronometro: !!S.timer.since, schermata: location.hash.slice(1).split('/')[0], voto: S.cur.stato || null };
}
function regSegna(R) {
  const S = D.sessione_aperta; if (!S || S.id !== R.m.sessione) return false;
  const x = regStato(S), k = JSON.stringify(x);
  if (x && k !== R.k) { R.k = k; R.m.eventi.push(Object.assign({ t: regT(R) }, x)); }
  while (R.nLog < S.log.length) { const { note, ...e } = S.log[R.nLog++]; R.m.eventi.push({ t: regT(R), chiuso: e }); }   // slot finito: Rep fatte, voto, secondi (le note scritte no)
  if (S.log.length < R.nLog) R.nLog = S.log.length;
  // quello che crede il gira pagine, una volta al secondo mentre ascolta: [t, pagina, modo, fotogramma del riferimento, battuta, fiducia, ripartenze, pausa]
  const L = typeof LG !== 'undefined' && LG, A = L && L.slot && L.A;
  if (A && A.ins && location.hash === '#spartito' && regT(R) - R.tA >= 1) { R.tA = regT(R); const f = A.ins.fiducia; R.m.ascolto.push([R.tA, L.p + 1, A.ins.modo, A.ins.pos, lgNumero(A), Math.round((f || 0) * 100) / 100, A.ins.riprese, A.muto ? 1 : 0]); }
  return true;
}

/* ---------- registrazione ---------- */
const regVisibile = () => !D.impostazioni.no_registra;
const regTempo = () => fmtClock(REG.ora ? regT(REG.ora) : 0);
const regBtn = S => regVisibile() && S && S.tipo === 'circuito' ? `<button class="ib regb ${REG.ora ? 'on' : ''}" data-act="registra" aria-label="${REG.ora ? 'Ferma la registrazione' : 'Registra quello che suoni'}"><i aria-hidden="true"></i><span>${REG.ora ? regTempo() : ''}</span></button>` : '';
function regTasti() {
  $$('.regb').forEach(b => { b.classList.toggle('on', !!REG.ora); b.lastElementChild.textContent = REG.ora ? regTempo() : ''; b.setAttribute('aria-label', REG.ora ? 'Ferma la registrazione' : 'Registra quello che suoni'); });
}
async function regAvvia() {
  const S = D.sessione_aperta; if (REG.ora || REG.avvio || !S || S.tipo !== 'circuito') return;
  if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Questo dispositivo non può registrare dall\'app.', 4000); return; }
  REG.avvio = true; let stream = null;
  try {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (e) { toast('Senza il permesso del microfono non posso registrare.', 4000); return; }
    if (D.sessione_aperta !== S) { stream.getTracks().forEach(t => t.stop()); return; }   // intanto la sessione è finita
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, Object.assign({ audioBitsPerSecond: REG_BIT }, mime ? { mimeType: mime } : {})), tr = stream.getAudioTracks()[0], q = tr.getSettings ? tr.getSettings() : {};
    const m = { id: 'r' + Date.now().toString(36), v: 1, app: APP_VERSION, inizio: new Date().toISOString(), sessione: S.id, modo: S.modo || null, dispositivo: AND && AND.dispositivo ? AND.dispositivo() : '', browser: navigator.userAgent,
      audio: { mime: rec.mimeType || mime, bit: REG_BIT, frequenza: q.sampleRate || null, eco: q.echoCancellation, rumore: q.noiseSuppression, guadagno: q.autoGainControl },
      circuiti: S.circuiti.map(c => ({ circuito: c.n, andate: c.andate_previste, slot: c.slot.map(x => ({ slot: x.etichetta, frammento: x.frammento || null, brano: x.frammento ? (fr(x.frammento) || {}).brano || null : x.brano || null, battute: x.frammento ? frLabel(x.frammento) : x.battute || '' })) })),
      eventi: [], ascolto: [], pezzi: [], byte: 0, durata: 0, finita: false };
    await regOp('reg', 'readwrite', s => { s.put(m, m.id); });
    const R = { m, rec, stream, S, t0: performance.now(), k: '', nLog: S.log.length, tA: -9, coda: Promise.resolve(), rotto: false };
    rec.ondataavailable = e => {
      if (!e.data || !e.data.size || R.rotto) return;
      const k = m.pezzi.length, t = regT(R); m.pezzi.push([t, e.data.size]); m.byte += e.data.size; m.durata = t;
      R.coda = R.coda.then(() => regOp('pezzi', 'readwrite', s => { s.put(e.data, regPezzo(m.id, k)); })).then(() => regOp('reg', 'readwrite', s => { s.put(m, m.id); }))
        .catch(err => { if (R.rotto) return; R.rotto = true; console.error(err); m.pezzi.length = k; regFerma('Spazio finito: la registrazione si ferma qui.'); });
    };
    rec.onerror = () => { if (REG.ora === R) regFerma('La registrazione si è interrotta.'); };
    tr.onended = () => { if (REG.ora === R) regFerma('Il microfono si è spento: registrazione finita.'); };
    rec.start(REG_PEZZO); R.t0 = performance.now(); REG.ora = R; regSegna(R);
    R.giro = setInterval(() => { if (REG.ora !== R) return; if (!regSegna(R)) regFerma(); else regTasti(); }, 250);
    regTasti(); toast('Registro. Il frammento lo segno io, slot per slot.', 3000);
  } catch (e) { console.error(e); if (stream) stream.getTracks().forEach(t => t.stop()); toast('La registrazione non parte.', 4000); }
  finally { REG.avvio = false; }
}
async function regFerma(msg) {
  const R = REG.ora; if (!R) return; REG.ora = null; clearInterval(R.giro);
  // la voce dell'ultimo slot arriva quando la sessione si chiude: si legge dalla sessione passata allo storico
  while (R.nLog < R.S.log.length) { const { note, ...e } = R.S.log[R.nLog++]; R.m.eventi.push({ t: regT(R), chiuso: e }); }
  const fine = new Promise(ok => { R.rec.onstop = ok; setTimeout(ok, 4000); });
  try { if (R.rec.state !== 'inactive') R.rec.stop(); else R.rec.onstop(); } catch (e) { }
  regTasti(); await fine; R.stream.getTracks().forEach(t => t.stop()); await R.coda;
  R.m.finita = true;
  try { await regOp('reg', 'readwrite', s => { s.put(R.m, R.m.id); }); } catch (e) { console.error(e); }
  regLista();
  if (!R.m.pezzi.length) { toast(msg || 'Registrazione vuota: non la tengo.', 4000); await regElimina(R.m.id); regLista(); return; }
  toastAzione(msg || `Registrazione finita: ${fmtClock(R.m.durata)}`, 'Salva il file', () => regSalva(R.m.id), 10000);
}
document.addEventListener('visibilitychange', () => { const R = REG.ora; if (R) R.m.eventi.push({ t: regT(R), app: document.visibilityState === 'hidden' ? 'nascosta' : 'visibile' }); });

/* ---------- file .zip (senza compressione: l'audio lo è già) ---------- */
const REG_CRC = (() => { const T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[i] = c >>> 0; } return T; })();
function regCrc(c, x) { for (let i = 0; i < x.length; i++) c = REG_CRC[(c ^ x[i]) & 255] ^ (c >>> 8); return c >>> 0; }
function regTestata(nome, crc, n, dove) {   // dove = null: intestazione del file; se no voce dell'indice finale
  const N = new TextEncoder().encode(nome), idx = dove != null, h = new DataView(new ArrayBuffer((idx ? 46 : 30) + N.length)); let o = 0; const w2 = v => { h.setUint16(o, v, true); o += 2; }, w4 = v => { h.setUint32(o, v, true); o += 4; };
  w4(idx ? 0x02014b50 : 0x04034b50); if (idx) w2(20); w2(20); w2(0x800); w2(0); w2(0); w2(0x21); w4(crc); w4(n); w4(n); w2(N.length); w2(0);
  if (idx) { w2(0); w2(0); w2(0); w4(0); w4(dove); }
  const b = new Uint8Array(h.buffer); b.set(N, o); return b;
}
/* Scrive lo zip a pezzi, senza tenere in memoria tutta la registrazione. */
async function regZip(id, scrivi) {
  const m = await regOp('reg', 'readonly', s => s.get(id)); if (!m) throw new Error('registrazione assente');
  const leggi = async k => { const b = await regOp('pezzi', 'readonly', s => s.get(regPezzo(id, k))); return b ? new Uint8Array(await b.arrayBuffer()) : null; };
  const est = /mp4/.test(m.audio.mime) ? 'm4a' : /ogg/.test(m.audio.mime) ? 'ogg' : 'webm'; let crc = 0xFFFFFFFF, n = 0, np = 0;
  for (; np < m.pezzi.length; np++) { const x = await leggi(np); if (!x) break; crc = regCrc(crc, x); n += x.length; }   // un buco (app chiusa a metà): si tiene quello che viene prima
  const rep = new TextEncoder().encode(JSON.stringify(Object.assign({ tipo: 'summum-registrazione', file: 'audio.' + est, legenda_ascolto: ['t', 'pagina', 'modo', 'fotogramma', 'battuta', 'fiducia', 'ripartenze', 'pausa'] }, m), null, 1));
  const F = [['report.json', (regCrc(0xFFFFFFFF, rep) ^ 0xFFFFFFFF) >>> 0, rep.length], ['audio.' + est, (crc ^ 0xFFFFFFFF) >>> 0, n]], dove = []; let pos = 0;
  const out = async x => { await scrivi(x); pos += x.length; };
  dove.push(pos); await out(regTestata(...F[0], null)); await out(rep);
  dove.push(pos); await out(regTestata(...F[1], null)); for (let k = 0; k < np; k++) await out(await leggi(k));
  const ini = pos; for (let i = 0; i < 2; i++) await out(regTestata(...F[i], dove[i]));
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, 2, true); e.setUint16(10, 2, true); e.setUint32(12, pos - ini, true); e.setUint32(16, ini, true); await out(new Uint8Array(e.buffer));
}
const regB64 = x => { let s = ''; for (let i = 0; i < x.length; i += 0x8000) s += String.fromCharCode.apply(null, x.subarray(i, i + 0x8000)); return btoa(s); };
async function regSalva(id) {
  const m = await regOp('reg', 'readonly', s => s.get(id)); if (!m || REG.salva) return;
  const d = new Date(m.inizio), z = v => String(v).padStart(2, '0'), nome = `summum-registrazione-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.zip`;
  REG.salva = true;
  try {
    if (window.AndroidApp) {
      if (!AND.fileApri) { toast('Per salvare la registrazione serve l\'aggiornamento dell\'app (5.5).', 5000); return; }
      const ok = await new Promise(r => { window.onAndroidFile = r; AND.fileApri(nome, 'application/zip'); }); if (!ok) return;
      toast('Salvo la registrazione…', 60000); let bene = true;
      try { await regZip(id, async x => { for (let i = 0; i < x.length; i += 300000) if (!AND.fileScrivi(regB64(x.subarray(i, i + 300000)))) throw new Error('scrittura'); }); } catch (e) { bene = false; console.error(e); }
      if (!AND.fileChiudi()) bene = false;
      if (!bene) { toast('File non salvato: forse manca spazio. La registrazione resta nell\'app.', 5000); return; }
    } else {
      const P = []; await regZip(id, async x => { P.push(x); }); const blob = new Blob(P, { type: 'application/zip' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
    }
    m.salvata = new Date().toISOString(); await regOp('reg', 'readwrite', s => { s.put(m, id); }); regLista(); toast('Registrazione salvata: ' + nome, 4000);
  } catch (e) { console.error(e); toast('File non salvato. La registrazione resta nell\'app.', 5000); }
  finally { REG.salva = false; }
}

/* ---------- Impostazioni ---------- */
const regScheda = () => `<div class="optrow" style="border-top:0"><span>Tasto nel circuito<br><span class="small muted">Registra quello che suoni e segna il frammento.</span></span><div class="seg small"><button data-act="regmostra" data-v="1" class="${regVisibile() ? 'on' : ''}" aria-pressed="${regVisibile()}">Mostra</button><button data-act="regmostra" data-v="0" class="${regVisibile() ? '' : 'on'}" aria-pressed="${!regVisibile()}">Nascondi</button></div></div>
  <div id="reg-lista"></div><p class="small muted" style="margin:0">Le registrazioni restano su questo dispositivo, fuori dal backup e da Google Drive. Un'ora pesa circa 60 MB. Ogni file .zip contiene l'audio e il report con i frammenti.</p>`;
async function regLista() {
  if (!$('#reg-lista')) return;
  let L; try { L = await regTutte(); } catch (e) { return; } const el = $('#reg-lista'); if (!el) return;
  el.innerHTML = L.map(m => { const viva = REG.ora && REG.ora.m.id === m.id, n = new Set(m.eventi.filter(e => e.battute).map(e => e.brano + '|' + e.battute)).size;
    return `<div class="regv"><div class="grow"><b>${esc(new Date(m.inizio).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }))}</b><span class="small muted">${viva ? 'In corso' : `${fmtClock(m.durata)} · ${nPassaggi(n)} · ${(m.byte / 1e6).toFixed(1).replace('.', ',')} MB${m.finita ? '' : ' · interrotta'}${m.salvata ? ' · salvata in un file' : ''}`}</span></div>
      ${viva ? '' : `<button class="btn" data-act="regsalva" data-id="${esc(m.id)}">Salva il file</button><button class="btn danger" data-act="regelimina" data-id="${esc(m.id)}" data-s="${m.salvata ? 1 : ''}">Elimina</button>`}</div>`; }).join('') || '<p class="small muted">Nessuna registrazione.</p>';
}
