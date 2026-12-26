// ---------- Comparar DM: planejado × real (teste) ----------
// Página independente: lê dois arquivos Datamine (.dm), casa os furos pelo ID e mostra profundidade e desvio 2D final.
// Não mexe em nenhuma tabela nem dado do sistema; tudo fica só na memória da tela.

var DMC = { plan: null, real: null, campoId: {}, ordem: 'furo', tol: '' };

// ---- leitor de .dm (Datamine, palavras de 8 bytes; páginas de 512 palavras) ----
// Cabeçalho (página 1): palavra 25 = nº de palavras por registro, 26 = nº de páginas, 27 = registros na última página;
// a tabela de campos começa na palavra 28 (7 palavras por entrada). Campo alfa ocupa uma entrada por palavra (4 letras cada).
function dmLer(buf){
  const dv = new DataView(buf), W = i=> dv.getFloat64(i * 8, true);
  const T = i=> { let s = ''; for(let k = 0; k < 4; k++){ const c = dv.getUint8(i * 8 + k); s += c ? String.fromCharCode(c) : ' '; } return s; };
  if(buf.byteLength < 4096) throw new Error('arquivo pequeno demais para ser um .dm');
  const nent = Math.round(W(25)), pags = Math.round(W(26)), ultima = Math.round(W(27));
  if(!(nent >= 1 && nent <= 69) || !(pags >= 2) || !(ultima >= 0)) throw new Error('não parece um arquivo Datamine .dm (cabeçalho inesperado)');
  const entradas = [];
  for(let k = 0; k < nent; k++){ const p = 28 + k * 7; entradas.push({ nome:(T(p) + T(p + 1)).trim(), tipo:T(p + 2).trim().charAt(0), pos:Math.round(W(p + 3)) }); }
  const nf = Math.max(...entradas.map(e=> e.pos)); const campos = [];
  entradas.filter(e=> e.pos > 0).forEach(e=>{ const u = campos[campos.length - 1]; if(u && e.tipo === 'A' && u.tipo === 'A' && u.nome === e.nome) u.pos.push(e.pos); else campos.push({ nome:e.nome, tipo:e.tipo, pos:[e.pos] }); });
  const vazio = (pg, r, per)=>{ const base = pg * 512 + r * nf; for(let i = 0; i < nf; i++){ if(dv.getFloat64((base + i) * 8, true) !== 0) return false; } return true; };
  // capacidade da página: 504 palavras úteis (padrão dos arquivos vistos); confere pelo fim dos dados e tenta 512 se não bater
  let per = Math.floor(504 / nf); const ult = pags - 1;
  const bate = p=> ultima === 0 || ((ultima <= p) && (ultima === p || vazio(ult, ultima, p)) && !vazio(ult, ultima - 1, p));
  if(!bate(per)){ const alt = Math.floor(512 / nf); if(bate(alt)) per = alt; }
  const total = (pags - 2) * per + ultima, regs = [];
  for(let r = 0; r < total; r++){
    const pg = 1 + Math.floor(r / per), base = pg * 512 + (r % per) * nf;
    if((base + nf) * 8 > buf.byteLength) break;
    const row = {};
    campos.forEach(c=>{
      if(c.tipo === 'A') row[c.nome] = c.pos.map(p=> T(base + p - 1)).join('').trim();
      else { const v = W(base + c.pos[0] - 1); row[c.nome] = (v < -1e29 || !isFinite(v)) ? null : v; }
    });
    regs.push(row);
  }
  return { campos, regs, nf, total };
}

// ---- furos a partir dos registros ----
function dmTriplas(campos){
  const n = new Set(campos.map(c=> c.nome));
  for(const t of [['XP','YP','ZP'], ['XCOLLAR','YCOLLAR','ZCOLLAR'], ['XC','YC','ZC'], ['X','Y','Z'], ['EAST','NORTH','RL']]) if(t.every(k=> n.has(k))) return t;
  return null;
}
function dmCampoIdPadrao(campos){
  const n = campos.map(c=> c.nome);
  return ['BHID', 'HOLEID', 'ID', 'FURO', 'PVALUE'].find(k=> n.includes(k)) || (campos.find(c=> c.tipo === 'A') || campos[0] || {}).nome || '';
}
function dmFuros(arq, campoId){
  const tr = dmTriplas(arq.campos); if(!tr) throw new Error('não achei colunas de coordenada (XP/YP/ZP ou XCOLLAR/YCOLLAR/ZCOLLAR)');
  const nomes = new Set(arq.campos.map(c=> c.nome));
  if(['FROM', 'TO', 'A0', 'B0'].every(k=> nomes.has(k))) return dmFurosIntervalos(arq, campoId, tr);
  const [cx, cy, cz] = tr, temPtn = arq.campos.some(c=> c.nome === 'PTN'), temProf = arq.campos.some(c=> c.nome === 'PROF');
  const mapa = new Map();
  arq.regs.forEach((r, i)=>{
    if(r[cx] == null || r[cy] == null) return;
    const id = String(r[campoId] == null ? '' : r[campoId]).trim(); if(!id) return;
    if(!mapa.has(id)) mapa.set(id, []);
    mapa.get(id).push({ x:r[cx], y:r[cy], z:r[cz] == null ? 0 : r[cz], ptn:temPtn && r.PTN != null ? r.PTN : i, prof:temProf ? r.PROF : null });
  });
  const out = new Map();
  mapa.forEach((pts, id)=>{
    pts.sort((a, b)=> a.ptn - b.ptn);
    const a = pts[0], b = pts[pts.length - 1];
    let comp = 0; for(let i = 1; i < pts.length; i++) comp += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    const prof = pts.length > 1 ? comp : (a.prof != null ? a.prof : null);
    out.set(dmChave(id), { id, pts:pts.length, x0:a.x, y0:a.y, z0:a.z, x1:pts.length > 1 ? b.x : null, y1:pts.length > 1 ? b.y : null, z1:pts.length > 1 ? b.z : null, prof });
  });
  return out;
}

// Layout de intervalos (saída de desurvey: BHID, FROM, TO, X/Y/Z, A0=azimute, B0=mergulho). Um registro por intervalo
// (real) ou um só por furo (planejado). Collar = X/Y/Z do primeiro intervalo; final = início do último + trecho na direção A0/B0.
function dmFurosIntervalos(arq, campoId, tr){
  const [cx, cy, cz] = tr, mapa = new Map(), rad = Math.PI / 180;
  arq.regs.forEach(r=>{
    if(r[cx] == null || r[cy] == null || r.FROM == null || r.TO == null) return;
    const id = String(r[campoId] == null ? '' : r[campoId]).trim(); if(!id) return;
    if(!mapa.has(id)) mapa.set(id, []); mapa.get(id).push(r);
  });
  // X/Y/Z de cada registro é o PONTO MÉDIO do intervalo; início/fim = médio -/+ metade do trecho na direção azimute A0 / mergulho B0
  const ponta = (r, s)=>{ const l = (r.TO - r.FROM) / 2 * s, az = (r.A0 || 0) * rad, dip = (r.B0 || 0) * rad, h = l * Math.cos(dip);
    return [r[cx] + h * Math.sin(az), r[cy] + h * Math.cos(az), (r[cz] == null ? 0 : r[cz]) - l * Math.sin(dip)]; };
  const out = new Map();
  mapa.forEach((rs, id)=>{
    rs.sort((a, b)=> a.FROM - b.FROM);
    const a = ponta(rs[0], -1), u = rs[rs.length - 1], b = ponta(u, 1);
    out.set(dmChave(id), { id, pts:rs.length, x0:a[0], y0:a[1], z0:a[2], x1:b[0], y1:b[1], z1:b[2], prof:u.TO });
  });
  return out;
}
// SL01-F01 e SL1-F1 são o mesmo furo
function dmChave(id){ return String(id).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/([A-Z])0+(\d)/g, '$1$2').replace(/^0+(\d)/, '$1'); }

// ---- comparação ----
function dmComparar(){
  if(!DMC.plan || !DMC.real) return null;
  const fp = dmFuros(DMC.plan, DMC.campoId.plan), fr = dmFuros(DMC.real, DMC.campoId.real);
  const linhas = [], soPlan = [], soReal = [];
  fp.forEach((p, k)=>{
    const r = fr.get(k); if(!r){ soPlan.push(p.id); return; }
    const dprof = (p.prof != null && r.prof != null) ? r.prof - p.prof : null;
    const dfim = (p.x1 != null && r.x1 != null) ? Math.hypot(r.x1 - p.x1, r.y1 - p.y1) * 100 : null;
    const dcol = Math.hypot(r.x0 - p.x0, r.y0 - p.y0) * 100;
    linhas.push({ id:r.id || p.id, plan:p.prof, real:r.prof, dprof, dfim, dcol });
  });
  fr.forEach((r, k)=>{ if(!fp.has(k)) soReal.push(r.id); });
  return { linhas, soPlan, soReal };
}
function dmOrdenar(linhas){
  const l = linhas.slice();
  const nat = (a, b)=> String(a.id).localeCompare(String(b.id), 'pt-BR', { numeric:true });
  if(DMC.ordem === 'desvio') l.sort((a, b)=> (b.dfim == null ? -1 : b.dfim) - (a.dfim == null ? -1 : a.dfim));
  else l.sort(nat);
  return l;
}

// ---- tela ----
const dmN = (v, c = 2)=> v == null ? '—' : v.toFixed(c).replace('.', ',');

function dmMontar(){
  const root = document.getElementById('view-dmcomp'); if(!root) return;
  const lado = (k, tit)=> {
    const a = DMC[k];
    const sel = a ? `<label class="dmc-lab">Campo do ID do furo <select data-dmc-id="${k}">${a.campos.map(c=> `<option value="${escHtml(c.nome)}" ${c.nome === DMC.campoId[k] ? 'selected' : ''}>${escHtml(c.nome)}${c.tipo === 'A' ? ' (texto)' : ''}</option>`).join('')}</select></label>` : '';
    return `<div class="dmc-arq"><div class="dmc-tit">${tit}</div>
      <label class="dmc-up"><input type="file" accept=".dm" data-dmc-arq="${k}" hidden><span class="dmc-btn">${a ? 'Trocar arquivo' : 'Escolher arquivo .dm'}</span></label>
      <div class="dmc-info">${a ? `<b>${escHtml(a.nome)}</b><br>${a.total} registros · ${a.campos.map(c=> escHtml(c.nome)).join(', ')}` : 'nenhum arquivo ainda'}</div>${sel}</div>`;
  };
  let res = '', aviso = '';
  let cmp = null;
  if(DMC.plan && DMC.real){ try{ cmp = dmComparar(); }catch(e){ aviso = `<div class="hint dmc-erro">⚠ ${escHtml(e.message)}</div>`; } }
  if(cmp){
    const L = dmOrdenar(cmp.linhas), fims = cmp.linhas.map(x=> x.dfim).filter(v=> v != null);
    const media = fims.length ? fims.reduce((s, v)=> s + v, 0) / fims.length : null, max = fims.length ? Math.max(...fims) : null;
    const tol = parseFloat(String(DMC.tol).replace(',', '.')), acima = isFinite(tol) ? fims.filter(v=> v > tol).length : null;
    const kp = (v, t)=> `<div class="dmc-kpi"><b>${v}</b><span>${t}</span></div>`;
    res = `<div class="dmc-kpis">${kp(cmp.linhas.length, 'furos comparados')}${kp(dmN(media, 1) + ' cm', 'desvio 2D final médio')}${kp(dmN(max, 1) + ' cm', 'desvio 2D final máximo')}${acima != null ? kp(acima, 'acima de ' + tol + ' cm') : ''}</div>
      <div class="dmc-barra"><label>Tolerância (cm) <input type="text" inputmode="decimal" id="dmc-tol" value="${escHtml(DMC.tol)}" placeholder="opcional" style="width:90px"></label>
        <label>Ordem <select id="dmc-ordem"><option value="furo" ${DMC.ordem === 'furo' ? 'selected' : ''}>por furo</option><option value="desvio" ${DMC.ordem === 'desvio' ? 'selected' : ''}>maior desvio primeiro</option></select></label>
        <button type="button" class="ghost" id="dmc-csv">⬇ CSV</button><button type="button" class="ghost" id="dmc-pdf">⬇ PDF</button></div>
      <div class="dmc-tabwrap"><table class="dmc-tab"><colgroup><col><col><col><col><col><col></colgroup><thead><tr><th>Furo</th><th>Plan. (m)</th><th>Exec. (m)</th><th>Dif. prof. (m)</th><th>Desvio 2D final (cm)</th><th>Desvio collar 2D (cm)</th></tr></thead><tbody>
      ${L.map(x=> { const fora = isFinite(tol) && x.dfim != null && x.dfim > tol; return `<tr class="${fora ? 'dmc-fora' : ''}"><td><b>${escHtml(x.id)}</b></td><td>${dmN(x.plan)}</td><td>${dmN(x.real)}</td><td>${x.dprof == null ? '—' : (x.dprof > 0 ? '+' : '') + dmN(x.dprof)}</td><td class="dmc-dev">${dmN(x.dfim, 1)}</td><td>${dmN(x.dcol, 1)}</td></tr>`; }).join('')}</tbody></table></div>
      ${cmp.soPlan.length ? `<div class="hint">Só no planejado (${cmp.soPlan.length}): ${escHtml(cmp.soPlan.slice(0, 12).join(', '))}${cmp.soPlan.length > 12 ? '…' : ''}</div>` : ''}
      ${cmp.soReal.length ? `<div class="hint">Só no real (${cmp.soReal.length}): ${escHtml(cmp.soReal.slice(0, 12).join(', '))}${cmp.soReal.length > 12 ? '…' : ''}</div>` : ''}
      ${!cmp.linhas.length ? '<div class="hint dmc-erro">⚠ Nenhum furo em comum. Troque o "Campo do ID do furo" em cada arquivo (ex.: BHID ou PVALUE) para que os nomes se encontrem.</div>' : ''}`;
  }
  root.innerHTML = `<div class="home-card">
    <h3>Comparar DM <small>planejado × real · teste</small></h3>
    <p class="hint">Escolha os dois arquivos Datamine (.dm). O sistema casa os furos pelo ID e mostra profundidade (comprimento da linha) e o desvio 2D do ponto final. Nada é salvo e nenhuma tabela do sistema é alterada.</p>
    <div class="dmc-arqs">${lado('plan', 'Planejado')}${lado('real', 'Real')}</div>
    ${aviso}${res}
  </div>`;
}

async function dmCarregar(k, file){
  try{
    const buf = await file.arrayBuffer();
    const arq = dmLer(buf); arq.nome = file.name;
    dmGuardar(k, buf, file.name);
    DMC[k] = arq; DMC.campoId[k] = dmCampoIdPadrao(arq.campos);
    // se o outro arquivo já foi escolhido e o ID padrão não bate, tenta usar o mesmo nome de campo nos dois
    const o = k === 'plan' ? 'real' : 'plan';
    if(DMC[o] && DMC[o].campos.some(c=> c.nome === DMC.campoId[k])) DMC.campoId[o] = DMC.campoId[k];
  }catch(e){ DMC[k] = null; showToast('Não consegui ler ' + file.name + ': ' + e.message, { erro:true }); }
  dmSalvarCfg(); dmMontar();
}

function dmCsv(){
  const cmp = dmComparar(); if(!cmp) return;
  const f = v=> v == null ? '' : String(v.toFixed(3)).replace('.', ',');
  const lin = ['Furo;Planejado (m);Executado (m);Dif. prof. (m);Desvio 2D final (cm);Desvio collar 2D (cm)'].concat(dmOrdenar(cmp.linhas).map(x=> [x.id, f(x.plan), f(x.real), f(x.dprof), f(x.dfim), f(x.dcol)].join(';')));
  baixarBlob(new Blob(['\ufeff' + lin.join('\r\n')], { type:'text/csv;charset=utf-8' }), `comparar-dm_${dataISOLocal(new Date())}.csv`);
}

async function dmPdf(){
  const cmp = dmComparar(); if(!cmp) return;
  if(!window.jspdf){ showToast('Biblioteca de PDF ainda carregando, tente novamente em 1s.'); return; }
  const doc = new window.jspdf.jsPDF(), L = dmOrdenar(cmp.linhas), tol = parseFloat(String(DMC.tol).replace(',', '.'));
  const COL = [['FURO', 36], ['PLAN. (m)', 28], ['EXEC. (m)', 28], ['DIF. PROF. (m)', 28], ['DESVIO 2D FINAL (cm)', 32], ['COLLAR 2D (cm)', 28]];
  const cab = ()=>{
    pdfLogoTrust(doc, 15, 11, 54);
    doc.setFont(undefined, 'bold'); doc.setFontSize(13); doc.setTextColor(0); doc.text('COMPARATIVO PLANEJADO × REAL (DM)', 15, 34);
    doc.setFont(undefined, 'normal'); doc.setFontSize(8.5); doc.setTextColor(110);
    doc.text(`Planejado: ${DMC.plan.nome}   ·   Real: ${DMC.real.nome}   ·   Gerado em ${new Date().toLocaleDateString('pt-BR')}`, 15, 40, { maxWidth: 180 }); doc.setTextColor(0);
    let x = 15; const y = 45; doc.setFont(undefined, 'bold'); doc.setFontSize(7.5); doc.setLineWidth(0.2); doc.setDrawColor(0);
    COL.forEach(([t, w])=>{ doc.rect(x, y, w, 8); doc.text(t, x + w / 2, y + 4.8, { align:'center', maxWidth: w - 2 }); x += w; });
    return y + 8;
  };
  let y = cab();
  L.forEach(r=>{
    if(y + 6 > 285){ doc.addPage(); y = cab(); }
    const fora = isFinite(tol) && r.dfim != null && r.dfim > tol;
    if(fora){ doc.setFillColor(253, 236, 234); doc.rect(15, y, 180, 6, 'F'); }
    const cel = [r.id, dmN(r.plan), dmN(r.real), r.dprof == null ? '—' : (r.dprof > 0 ? '+' : '') + dmN(r.dprof), dmN(r.dfim, 1), dmN(r.dcol, 1)];
    let x = 15; doc.setFontSize(8.5);
    COL.forEach(([, w], i)=>{ doc.rect(x, y, w, 6); doc.setFont(undefined, i === 4 ? 'bold' : 'normal'); doc.text(String(cel[i]), x + w / 2, y + 4.2, { align:'center', maxWidth: w - 2 }); x += w; });
    y += 6;
  });
  if(typeof adicionarMarcaDaguaPDF === 'function') adicionarMarcaDaguaPDF(doc);
  if(typeof adicionarNumeracaoPaginas === 'function') adicionarNumeracaoPaginas(doc);
  await baixarOuCompartilharPDF(doc, `comparar-dm_${dataISOLocal(new Date())}.pdf`, true);
}

document.addEventListener('change', e=>{
  const t = e.target; if(!t || !t.closest || !t.closest('#view-dmcomp')) return;
  if(t.dataset.dmcArq){ const f = t.files && t.files[0]; if(f) dmCarregar(t.dataset.dmcArq, f); return; }
  if(t.dataset.dmcId){ DMC.campoId[t.dataset.dmcId] = t.value; dmSalvarCfg(); dmMontar(); return; }
  if(t.id === 'dmc-ordem'){ DMC.ordem = t.value; dmSalvarCfg(); dmMontar(); }
  if(t.id === 'dmc-tol'){ DMC.tol = t.value; dmSalvarCfg(); dmMontar(); }
});
document.addEventListener('click', e=>{
  const t = e.target.closest ? e.target.closest('#dmc-csv, #dmc-pdf') : null; if(!t) return;
  if(t.id === 'dmc-csv') dmCsv(); else dmPdf();
});
{ const omv = mostrarView; mostrarView = function(v){ const r = omv.apply(this, arguments); if(v === 'dmcomp') dmMontar(); return r; }; }

// ---- guarda os .dm neste aparelho (IndexedDB) para não precisar carregar de novo depois de recarregar a página ----
function dmBD(){ return new Promise((ok, no)=>{ try{ const r = indexedDB.open('bh-dm', 1); r.onupgradeneeded = ()=> r.result.createObjectStore('arq'); r.onsuccess = ()=> ok(r.result); r.onerror = ()=> no(r.error); }catch(e){ no(e); } }); }
async function dmGuardar(k, buf, nome){ try{ const db = await dmBD(); db.transaction('arq', 'readwrite').objectStore('arq').put({ buf, nome }, k); }catch(e){} }
function dmSalvarCfg(){ try{ localStorage.setItem('bh-dmc-cfg', JSON.stringify({ campoId:DMC.campoId, ordem:DMC.ordem, tol:DMC.tol })); }catch(e){} }
async function dmRestaurar(){
  try{
    const db = await dmBD(), st = db.transaction('arq').objectStore('arq');
    const ler = k=> new Promise(ok=>{ const r = st.get(k); r.onsuccess = ()=> ok(r.result); r.onerror = ()=> ok(null); });
    for(const k of ['plan', 'real']){ if(DMC[k]) continue; const x = await ler(k); if(!x) continue; try{ const a = dmLer(x.buf); a.nome = x.nome; DMC[k] = a; DMC.campoId[k] = dmCampoIdPadrao(a.campos); }catch(e){} }
    const c = JSON.parse(localStorage.getItem('bh-dmc-cfg') || 'null');
    if(c){ ['plan', 'real'].forEach(k=>{ if(DMC[k] && c.campoId && DMC[k].campos.some(f=> f.nome === c.campoId[k])) DMC.campoId[k] = c.campoId[k]; }); if(c.ordem) DMC.ordem = c.ordem; if(c.tol != null) DMC.tol = c.tol; }
    if(document.getElementById('view-dmcomp') && DMC.plan) dmMontar();
  }catch(e){}
}
dmRestaurar();
