// ---------- Collar + Survey + Profundidade: tela de tratamento, importação e exportação padronizada ----------
// Collar: Leste, Norte, Cota, Azimute, Mergulho e profundidades (esperada/real) de cada furo.
// Survey: vários pontos por furo (profundidade, azimute, mergulho), tabela furo_survey.
const SURVEY_LOCAL_KEY = 'furo-survey-v1';
let furoSurvey = [];
try{ furoSurvey = JSON.parse(localStorage.getItem(SURVEY_LOCAL_KEY) || '[]') || []; }catch(e){ furoSurvey = []; }
let csRealceId = null, csAbertos = new Set(), csBusca = '';
const csSalvarSurvey = ()=>{ try{ localStorage.setItem(SURVEY_LOCAL_KEY, JSON.stringify(furoSurvey)); }catch(e){} };
const csNum = v => { if(v == null) return null; const s = String(v).trim().replace(/\s/g, '').replace(',', '.'); if(s === '' || isNaN(Number(s))) return null; return Number(s); };
const csFmt = (v, d) => v == null || v === '' ? '' : String(Math.round(Number(v) * Math.pow(10, d)) / Math.pow(10, d)).replace('.', ',');
const csChave = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function mapSurvey(r){ return { id: r.id, furoId: r.checklist_furo_id, prof: Number(r.profundidade), az: r.azimute != null ? Number(r.azimute) : null, mergulho: r.mergulho != null ? Number(r.mergulho) : null }; }

// ---- dados organizados por realce ----
function csGrupos(anelId){
  const anel = aneis.find(a=>a.id === anelId); if(!anel) return [];
  const lqs = checklistLeques.filter(c=>c.anelId === anelId).slice().sort((a,b)=> (a.ordem ?? 1e9) - (b.ordem ?? 1e9) || String(a.tipo).localeCompare(String(b.tipo)) || String(a.numero).localeCompare(String(b.numero), undefined, { numeric:true }));
  return lqs.map(c=>({ leque: c, codigo: codigoLequeCk(c), furos: checklistFuros.filter(f=>f.checklistLequeId === c.id).slice().sort((a,b)=> String(a.numero).localeCompare(String(b.numero), undefined, { numeric:true })) }));
}
const csIdFuro = (g, f) => (g.codigo ? g.codigo + '-' : '') + 'F' + String(f.numero).padStart(2, '0');
function csProfTotal(f){ return f.metragem != null ? f.metragem : (f.metragemEsperada != null ? f.metragemEsperada : null); }
function csSituacao(f){ return f.obstruido ? 'Obstruído' : f.perfilado ? 'Perfilado' : 'Pendente'; }
function csTodosOsFuros(anelIds){
  const out = [];
  anelIds.forEach(id=>{ const a = aneis.find(x=>x.id === id); csGrupos(id).forEach(g=> g.furos.forEach(f=> out.push({ anel: a, g, f, id: (anelIds.length > 1 && a ? a.nome + ' ' : '') + csIdFuro(g, f) }))); });
  return out;
}

// ---- edição ----
function csSetCollar(id, campo, texto){
  const f = checklistFuros.find(x=>x.id === id); if(!f) return;
  const v = csNum(texto);
  if(campo === 'azimute'){ f.azimute = v; f.azimuteOk = v != null; f.azimuteEm = v != null ? (f.azimuteEm || (typeof agoraLanc==='function' ? agoraLanc() : new Date().toISOString())) : null; enfileirar('checklist_furos', 'update', { id, azimute: v, azimute_ok: f.azimuteOk, azimute_em: f.azimuteEm }); }
  else if(campo === 'prof'){ f.metragem = v; enfileirar('checklist_furos', 'update', { id, metragem: v }); }
  else if(campo === 'profEsp'){ f.metragemEsperada = v; enfileirar('checklist_furos', 'update', { id, metragem_esperada: v }); }
  else { f[campo] = v; enfileirar('checklist_furos', 'update', { id, [campo]: v }); }
  salvarChecklistFurosLocal();
}
function csAddPonto(furoId){
  const m = id => csNum((document.getElementById(id) || {}).value);
  const prof = m('cs-p-' + furoId), az = m('cs-a-' + furoId), mg = m('cs-m-' + furoId);
  if(prof == null || prof < 0){ showToast('Informe a profundidade do ponto.', { tipo:'aviso' }); return; }
  if(az == null && mg == null){ showToast('Informe azimute e/ou mergulho.', { tipo:'aviso' }); return; }
  const reg = { id: (crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now() + Math.random().toString(36).slice(2)), furoId, prof, az, mergulho: mg };
  furoSurvey.push(reg); csSalvarSurvey();
  enfileirar('furo_survey', 'insert', { id: reg.id, checklist_furo_id: furoId, profundidade: prof, azimute: az, mergulho: mg });
  csAbertos.add(furoId); renderCollarSurvey();
}
function csApagarPonto(id){
  const i = furoSurvey.findIndex(p=>p.id === id); if(i < 0) return;
  const p = furoSurvey[i]; furoSurvey.splice(i, 1); csSalvarSurvey();
  enfileirar('furo_survey', 'delete', { id });
  renderCollarSurvey();
  showToast('Ponto removido.', { acaoLabel:'Desfazer', onAcao: ()=>{ furoSurvey.push(p); csSalvarSurvey(); enfileirar('furo_survey', 'insert', { id: p.id, checklist_furo_id: p.furoId, profundidade: p.prof, azimute: p.az, mergulho: p.mergulho }); renderCollarSurvey(); } });
}
function csAlternar(id){ if(csAbertos.has(id)) csAbertos.delete(id); else csAbertos.add(id); renderCollarSurvey(); }

// ---- tela ----
function renderCollarSurvey(){
  const view = document.getElementById('view-collar'); if(!view) return;
  if(view.dataset.congela === '1' && document.activeElement && view.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
  if(!csRealceId || !aneis.some(a=>a.id === csRealceId)) csRealceId = (aneis.find(a=>a.id === anelAtivoId) || aneis[0] || {}).id || null;
  const q = csChave(csBusca);
  const grupos = csRealceId ? csGrupos(csRealceId) : [];
  const nFuros = grupos.reduce((s,g)=> s + g.furos.length, 0);
  const comCollar = grupos.reduce((s,g)=> s + g.furos.filter(f=> f.leste != null && f.norte != null && f.cota != null).length, 0);
  const comSurvey = grupos.reduce((s,g)=> s + g.furos.filter(f=> furoSurvey.some(p=>p.furoId === f.id)).length, 0);
  const inp = (f, campo, val, d, ph) => `<input type="text" inputmode="decimal" class="cs-in" value="${csFmt(val, d)}" placeholder="${ph}" aria-label="${campo}" onchange="csSetCollar('${f.id}','${campo}',this.value)">`;
  const corpo = grupos.map(g=>{
    const fl = g.furos.filter(f=> !q || csChave(csIdFuro(g, f)).includes(q));
    if(!fl.length) return '';
    return `<div class="cs-grupo"><h3>${escHtml(g.codigo || 'Furos')}<small>${g.leque.localizacao ? escHtml(g.leque.localizacao) : ''}</small></h3>
      <table class="cs-tab"><thead><tr><th>Furo</th><th>Leste (E)</th><th>Norte (N)</th><th>Cota (Z)</th><th>Azimute °</th><th>Mergulho °</th><th>Prof. esperada</th><th>Prof. real</th><th>Survey</th></tr></thead><tbody>
      ${fl.map(f=>{
        const pts = furoSurvey.filter(p=>p.furoId === f.id).sort((a,b)=>a.prof - b.prof);
        const aberto = csAbertos.has(f.id);
        const linha = `<tr class="${f.obstruido ? 'obs' : ''}"><td class="cs-id">${escHtml(csIdFuro(g, f))}<small>${csSituacao(f)}</small></td>
          <td data-l="Leste (E)">${inp(f, 'leste', f.leste, 3, 'E')}</td><td data-l="Norte (N)">${inp(f, 'norte', f.norte, 3, 'N')}</td><td data-l="Cota (Z)">${inp(f, 'cota', f.cota, 3, 'Z')}</td>
          <td data-l="Azimute °">${inp(f, 'azimute', f.azimute, 1, '—')}</td><td data-l="Mergulho °">${inp(f, 'mergulho', f.mergulho, 1, '—')}</td>
          <td data-l="Prof. esperada">${inp(f, 'profEsp', f.metragemEsperada, 2, '—')}</td><td data-l="Prof. real">${inp(f, 'prof', f.metragem, 2, '—')}</td>
          <td class="cs-surv"><button type="button" class="cs-btn" onclick="csAlternar('${f.id}')">${aberto ? '▾' : '▸'} ${pts.length} ponto${pts.length === 1 ? '' : 's'}</button></td></tr>`;
        if(!aberto) return linha;
        return linha + `<tr class="cs-sub"><td colspan="9"><div class="cs-pts">
          ${pts.map(p=>`<span class="cs-pt"><b>${csFmt(p.prof, 2)} m</b> · az ${p.az != null ? csFmt(p.az, 1) + '°' : '—'} · mergulho ${p.mergulho != null ? csFmt(p.mergulho, 1) + '°' : '—'}<button type="button" aria-label="Remover ponto" onclick="csApagarPonto('${p.id}')">×</button></span>`).join('') || '<span class="cs-vazio">Nenhum ponto de survey ainda.</span>'}
          <span class="cs-novo"><input id="cs-p-${f.id}" class="cs-in" inputmode="decimal" placeholder="prof. m"><input id="cs-a-${f.id}" class="cs-in" inputmode="decimal" placeholder="azimute °"><input id="cs-m-${f.id}" class="cs-in" inputmode="decimal" placeholder="mergulho °"><button type="button" class="cs-btn on" onclick="csAddPonto('${f.id}')">+ Ponto</button></span></div></td></tr>`;
      }).join('')}</tbody></table></div>`;
  }).join('');
  view.innerHTML = `<div class="cs-root">
    <div class="cs-topo"><div><h2>Collar e Survey</h2><p>Tabela padrão de coordenadas, azimute, mergulho e profundidade por furo — alimenta o PDF e o Excel.</p></div></div>
    <div class="cs-barra">
      <label>Realce<select onchange="csRealceId=this.value;renderCollarSurvey()">${aneis.slice().sort((a,b)=>String(a.nome).localeCompare(String(b.nome), undefined, { numeric:true })).map(a=>`<option value="${a.id}" ${a.id === csRealceId ? 'selected' : ''}>${escHtml(a.nome)}</option>`).join('')}</select></label>
      <label>Buscar furo<input type="search" id="cs-busca" value="${escHtml(csBusca)}" placeholder="ex.: SL03 ou F05" oninput="csBusca=this.value;renderCollarSurvey();var e=document.getElementById('cs-busca');e.focus();e.setSelectionRange(e.value.length,e.value.length)"></label>
      <span class="cs-resumo">${nFuros} furos · collar ${comCollar}/${nFuros} · survey ${comSurvey}/${nFuros}</span>
    </div>
    <div class="cs-acoes">
      <button type="button" class="cs-btn" onclick="csEscolherArquivo('collar')">⬆ Importar collar (CSV/Excel)</button>
      <button type="button" class="cs-btn" onclick="csEscolherArquivo('survey')">⬆ Importar survey (CSV/Excel)</button>
      <button type="button" class="cs-btn on" onclick="csExportarPDF()">PDF</button>
      <button type="button" class="cs-btn on" onclick="csExportarExcel()">Excel (.xlsx)</button>
      <button type="button" class="cs-btn" onclick="csExportarExcel(true)">CSV</button>
      <input type="file" id="cs-arq" accept=".csv,.txt,.xlsx,.xls" style="display:none" onchange="csLerArquivo(this)">
    </div>
    <div id="cs-relato"></div>
    ${corpo || '<p class="cs-vazio">Nenhum furo neste realce. Adicione leques e furos no Checklist.</p>'}
  </div>`;
}

// ---- importação (CSV e Excel) ----
let csModoImport = 'collar';
function csEscolherArquivo(modo){ csModoImport = modo; const i = document.getElementById('cs-arq'); i.value = ''; i.click(); }
function csCarregarXlsx(){
  return new Promise((ok, no)=>{
    if(window.XLSX) return ok(window.XLSX);
    const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    s.onload = ()=> window.XLSX ? ok(window.XLSX) : no(new Error('xlsx')); s.onerror = ()=> no(new Error('Sem acesso à biblioteca de Excel (precisa de internet na primeira vez).')); document.head.appendChild(s);
  });
}
function csParseCSV(txt){
  const sep = (txt.split('\n')[0].match(/;/g) || []).length >= (txt.split('\n')[0].match(/,/g) || []).length && /;/.test(txt.split('\n')[0]) ? ';' : (/\t/.test(txt.split('\n')[0]) ? '\t' : ',');
  const rows = []; let r = [], c = '', asp = false;
  for(let i = 0; i < txt.length; i++){
    const ch = txt[i];
    if(asp){ if(ch === '"' && txt[i+1] === '"'){ c += '"'; i++; } else if(ch === '"') asp = false; else c += ch; }
    else if(ch === '"') asp = true;
    else if(ch === sep){ r.push(c); c = ''; }
    else if(ch === '\n' || ch === '\r'){ if(ch === '\r' && txt[i+1] === '\n') i++; r.push(c); c = ''; if(r.some(x=>x !== '')) rows.push(r); r = []; }
    else c += ch;
  }
  r.push(c); if(r.some(x=>x !== '')) rows.push(r);
  return rows;
}
async function csLerLinhas(file){
  if(/\.(xlsx|xls)$/i.test(file.name)){ const X = await csCarregarXlsx(); const wb = X.read(await file.arrayBuffer(), { type:'array' }); return X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header:1, raw:true, defval:'' }); }
  return csParseCSV((await file.text()).replace(/^﻿/, ''));
}
const CS_SINON = {
  id: ['idfuro', 'id', 'furo', 'holeid', 'hole', 'bhid', 'nome', 'idfuroperfilado'],
  leste: ['leste', 'e', 'x', 'east', 'easting', 'este'], norte: ['norte', 'n', 'y', 'north', 'northing'], cota: ['cota', 'z', 'rl', 'elevacao', 'elevation', 'altitude'],
  az: ['azimute', 'az', 'azimuth', 'azim'], mergulho: ['mergulho', 'dip', 'inclinacao', 'incl'], prof: ['profundidade', 'prof', 'depth', 'at', 'profundidadem', 'metragem', 'from'],
  profEsp: ['profundidadeesperada', 'profesperada', 'metragemesperada', 'esperada', 'planejada']
};
function csMapaColunas(cab){
  const m = {}; const norm = cab.map(csChave);
  Object.keys(CS_SINON).forEach(k=>{ const i = norm.findIndex(h=> CS_SINON[k].map(csChave).includes(h)); if(i >= 0) m[k] = i; });
  return m;
}
function csAcharFuro(texto){
  const k = csChave(texto); if(!k) return null;
  const todos = csTodosOsFuros(aneis.map(a=>a.id));
  const doRealce = todos.filter(x=> x.anel && x.anel.id === csRealceId);
  const casa = x => csChave(csIdFuro(x.g, x.f)) === k || csChave(x.g.codigo + 'F' + x.f.numero) === k || csChave(x.g.codigo + 'F' + String(x.f.numero).padStart(2, '0')) === k;
  const a = doRealce.filter(casa); if(a.length === 1) return a[0].f;
  if(a.length > 1) return null;
  const b = todos.filter(x=> casa(x) || csChave(x.anel.nome + x.g.codigo + 'F' + String(x.f.numero).padStart(2, '0')) === k);
  return b.length === 1 ? b[0].f : null;
}
function csRelato(html){ const e = document.getElementById('cs-relato'); if(e) e.innerHTML = html; }
async function csLerArquivo(input){
  const file = input.files && input.files[0]; if(!file) return;
  try{
    const linhas = await csLerLinhas(file);
    if(linhas.length < 2){ csRelato('<p class="cs-erro">Arquivo vazio ou sem linhas de dados.</p>'); return; }
    const cab = linhas[0], mc = csMapaColunas(cab), dados = linhas.slice(1);
    if(mc.id == null){ csRelato(`<p class="cs-erro">Não achei a coluna do furo. Use um destes nomes no cabeçalho: ID_Furo, Furo ou HoleID. Colunas lidas: ${escHtml(cab.join(', '))}.</p>`); return; }
    if(csModoImport === 'collar' && mc.az != null && typeof escolherEquipeProducao === 'function'){ const eqz = await escolherEquipeProducao('az', dados.length); if(!eqz){ csRelato('<p class="cs-erro">Importação cancelada: a equipe do azimute não foi escolhida.</p>'); return; } if(eqz !== 'sem'){ try{ localStorage.setItem(EQUIPE_MARCAR_KEY, eqz); }catch(e){} } }
    const naoAchou = new Set(), ambig = new Set(); let atualizados = 0, pontos = 0, ignorados = 0;
    const tocados = new Set();
    if(csModoImport === 'collar'){
      if(mc.leste == null && mc.norte == null && mc.cota == null){ csRelato(`<p class="cs-erro">Não achei Leste/Norte/Cota. Use cabeçalhos como Leste, Norte, Cota (ou X, Y, Z / East, North, RL). Colunas lidas: ${escHtml(cab.join(', '))}.</p>`); return; }
      dados.forEach(ln=>{
        const idT = String(ln[mc.id] == null ? '' : ln[mc.id]).trim(); if(!idT) return;
        const f = csAcharFuro(idT); if(!f){ naoAchou.add(idT); return; }
        ['leste', 'norte', 'cota', 'mergulho'].forEach(c=>{ if(mc[c] != null){ const v = csNum(ln[mc[c]]); if(v != null){ f[c] = v; enfileirar('checklist_furos', 'update', { id: f.id, [c]: v }); } } });
        if(mc.az != null){ const v = csNum(ln[mc.az]); if(v != null){ f.azimute = v; f.azimuteOk = true; f.azimuteEm = f.azimuteEm || (typeof agoraLanc==='function' ? agoraLanc() : new Date().toISOString()); enfileirar('checklist_furos', 'update', { id: f.id, azimute: v, azimute_ok: true, azimute_em: f.azimuteEm }); } }
        if(mc.profEsp != null){ const v = csNum(ln[mc.profEsp]); if(v != null){ f.metragemEsperada = v; enfileirar('checklist_furos', 'update', { id: f.id, metragem_esperada: v }); } }
        if(mc.prof != null){ const v = csNum(ln[mc.prof]); if(v != null){ f.metragem = v; enfileirar('checklist_furos', 'update', { id: f.id, metragem: v }); } }
        if(!tocados.has(f.id)){ tocados.add(f.id); atualizados++; }
      });
      salvarChecklistFurosLocal();
    }else{
      if(mc.prof == null || (mc.az == null && mc.mergulho == null)){ csRelato(`<p class="cs-erro">Para o survey preciso de Profundidade e de Azimute e/ou Mergulho no cabeçalho. Colunas lidas: ${escHtml(cab.join(', '))}.</p>`); return; }
      dados.forEach(ln=>{
        const idT = String(ln[mc.id] == null ? '' : ln[mc.id]).trim(); if(!idT) return;
        const f = csAcharFuro(idT); if(!f){ naoAchou.add(idT); return; }
        const prof = csNum(ln[mc.prof]), az = mc.az != null ? csNum(ln[mc.az]) : null, mg = mc.mergulho != null ? csNum(ln[mc.mergulho]) : null;
        if(prof == null || (az == null && mg == null)){ ignorados++; return; }
        if(furoSurvey.some(p=>p.furoId === f.id && p.prof === prof && p.az === az && p.mergulho === mg)){ ignorados++; return; }
        const reg = { id: crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now() + Math.random().toString(36).slice(2), furoId: f.id, prof, az, mergulho: mg };
        furoSurvey.push(reg); enfileirar('furo_survey', 'insert', { id: reg.id, checklist_furo_id: f.id, profundidade: prof, azimute: az, mergulho: mg });
        pontos++; tocados.add(f.id);
      });
      csSalvarSurvey();
    }
    const resumo = csModoImport === 'collar' ? `${atualizados} furo(s) atualizado(s)` : `${pontos} ponto(s) de survey em ${tocados.size} furo(s)` + (ignorados ? ` · ${ignorados} linha(s) ignorada(s) (repetidas ou sem valores)` : '');
    renderCollarSurvey();
    csRelato(`<p class="cs-ok">✓ ${resumo}.</p>` + (naoAchou.size ? `<p class="cs-erro">${naoAchou.size} ID(s) não encontrados neste sistema: ${escHtml(Array.from(naoAchou).slice(0, 30).join(', '))}${naoAchou.size > 30 ? '…' : ''}. Confira se o realce selecionado é o certo e se o ID está como SL01-F01.</p>` : ''));
  }catch(e){ csRelato(`<p class="cs-erro">Não consegui ler o arquivo: ${escHtml(e.message || e)}</p>`); }
}

// ---- exportação padronizada ----
const CS_COLS_COLLAR = ['ID_Furo', 'Realce', 'Leque', 'Furo', 'Leste_E', 'Norte_N', 'Cota_Z', 'Azimute_graus', 'Mergulho_graus', 'Prof_Esperada_m', 'Prof_Real_m', 'Situacao'];
const CS_COLS_SURVEY = ['ID_Furo', 'Profundidade_m', 'Azimute_graus', 'Mergulho_graus'];
function csTabelas(){
  const itens = csTodosOsFuros([csRealceId]); const nomeRealce = (aneis.find(a=>a.id === csRealceId) || {}).nome || '';
  const collar = itens.map(({ g, f, id })=> [id, nomeRealce, g.codigo, 'F' + String(f.numero).padStart(2, '0'), f.leste, f.norte, f.cota, f.azimute, f.mergulho, f.metragemEsperada, f.metragem, csSituacao(f)]);
  const survey = []; itens.forEach(({ f, id })=> furoSurvey.filter(p=>p.furoId === f.id).sort((a,b)=>a.prof - b.prof).forEach(p=> survey.push([id, p.prof, p.az, p.mergulho])));
  return { collar, survey, nomeRealce };
}
const csNomeArq = (ext, sufixo) => `collar_survey_${csChave(csTabelas().nomeRealce || 'realce')}${sufixo ? '_' + sufixo : ''}_${new Date().toISOString().slice(0, 10)}.${ext}`;
function csBaixarBlob(blob, nome){ const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(()=>URL.revokeObjectURL(url), 1000); }
async function csExportarExcel(csv){
  const { collar, survey } = csTabelas();
  if(!collar.length){ showToast('Este realce não tem furos.', { tipo:'aviso' }); return; }
  if(csv){
    const q = v => { const s = v == null ? '' : (typeof v === 'number' ? String(v).replace('.', ',') : String(v)); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const mk = (cols, rows) => '﻿' + [cols].concat(rows).map(r=> r.map(q).join(';')).join('\r\n');
    csBaixarBlob(new Blob([mk(CS_COLS_COLLAR, collar)], { type:'text/csv;charset=utf-8' }), csNomeArq('csv', 'collar'));
    csBaixarBlob(new Blob([mk(CS_COLS_SURVEY, survey)], { type:'text/csv;charset=utf-8' }), csNomeArq('csv', 'survey'));
    showToast('CSV de collar e de survey gerados (padrão ; e vírgula decimal).', { tipo:'ok' }); return;
  }
  try{
    const X = await csCarregarXlsx(); const wb = X.utils.book_new();
    const s1 = X.utils.aoa_to_sheet([CS_COLS_COLLAR].concat(collar)); s1['!cols'] = CS_COLS_COLLAR.map((c, i)=>({ wch: i === 0 ? 14 : 13 }));
    const s2 = X.utils.aoa_to_sheet([CS_COLS_SURVEY].concat(survey)); s2['!cols'] = CS_COLS_SURVEY.map((c, i)=>({ wch: i === 0 ? 14 : 16 }));
    X.utils.book_append_sheet(wb, s1, 'Collar'); X.utils.book_append_sheet(wb, s2, 'Survey');
    const out = X.write(wb, { type:'array', bookType:'xlsx' });
    csBaixarBlob(new Blob([out], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), csNomeArq('xlsx'));
    showToast('Excel gerado com as abas Collar e Survey.', { tipo:'ok' });
  }catch(e){ showToast('Não foi possível gerar o Excel: ' + (e.message || e) + ' Use o CSV.', { tipo:'aviso' }); }
}
async function csExportarPDF(){
  const { collar, survey, nomeRealce } = csTabelas();
  if(!collar.length){ showToast('Este realce não tem furos.', { tipo:'aviso' }); return; }
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const W = 297, ML = 12, hoje = new Date().toLocaleDateString('pt-BR');
  try{ doc.addImage('data:image/png;base64,' + R2D_LOGO_B64, 'PNG', W - ML - 50, 8, 50, 50 * 216 / 943); }catch(e){}
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('COLLAR, SURVEY E PROFUNDIDADE', ML, 15);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(110);
  doc.text(`Realce: ${nomeRealce}${configApp.projetoAtivo ? '  ·  Projeto: ' + configApp.projetoAtivo : ''}  ·  Emitido em ${hoje}`, ML, 21); doc.setTextColor(0);
  doc.setDrawColor(180); doc.line(ML, 27, W - ML, 27);
  const f2 = (v, d) => v == null || v === '' ? '—' : (Math.round(Number(v) * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace('.', ',');
  const colW = [26, 34, 34, 22, 22, 22, 26, 26, 30]; const cab1 = ['Furo', 'Leste (E)', 'Norte (N)', 'Cota (Z)', 'Azimute °', 'Mergulho °', 'Prof. esp. (m)', 'Prof. real (m)', 'Situação'];
  let y = 33;
  const novaPag = ()=>{ doc.addPage(); y = 16; };
  const titulo = t => { if(y > 185) novaPag(); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(t, ML, y); y += 4; };
  const cabecalho = (cols, w)=>{ doc.setFillColor(35, 35, 45); doc.rect(ML, y, w.reduce((s, x)=>s + x, 0), 6.5, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); let x = ML; cols.forEach((c, i)=>{ doc.text(c, x + 2, y + 4.4); x += w[i]; }); doc.setTextColor(0); y += 6.5; };
  titulo('1. Collar'); cabecalho(cab1, colW);
  collar.forEach((r, n)=>{
    if(y > 190){ novaPag(); cabecalho(cab1, colW); }
    if(n % 2) { doc.setFillColor(244, 244, 247); doc.rect(ML, y, colW.reduce((s, x)=>s + x, 0), 5.6, 'F'); }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    const cel = [r[0], f2(r[4], 3), f2(r[5], 3), f2(r[6], 3), f2(r[7], 1), f2(r[8], 1), f2(r[9], 2), f2(r[10], 2), r[11]]; let x = ML;
    cel.forEach((c, i)=>{ if(i === 0) doc.setFont('helvetica', 'bold'); else doc.setFont('helvetica', 'normal'); if(i >= 1 && i <= 7) doc.text(String(c), x + colW[i] - 2, y + 3.9, { align:'right' }); else doc.text(String(c), x + 2, y + 3.9); x += colW[i]; });
    y += 5.6;
  });
  const totReal = collar.reduce((s, r)=> s + (Number(r[10]) || 0), 0);
  doc.setDrawColor(120); doc.line(ML, y + .5, ML + colW.reduce((s, x)=>s + x, 0), y + .5); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
  doc.text(`${collar.length} furos · profundidade real somada ${f2(totReal, 2)} m`, ML + 2, y + 5.5); y += 12;
  const colS = [30, 34, 30, 30]; const cab2 = ['Furo', 'Profundidade (m)', 'Azimute °', 'Mergulho °'];
  if(y > 170) novaPag(); titulo('2. Survey');
  if(!survey.length){ doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.setTextColor(110); doc.text('Nenhum ponto de survey lançado neste realce.', ML, y + 3); doc.setTextColor(0); }
  else{
    cabecalho(cab2, colS);
    survey.forEach((r, n)=>{
      if(y > 190){ novaPag(); cabecalho(cab2, colS); }
      if(n % 2) { doc.setFillColor(244, 244, 247); doc.rect(ML, y, colS.reduce((s, x)=>s + x, 0), 5.6, 'F'); }
      doc.setFontSize(8.5); let x = ML;
      [r[0], f2(r[1], 2), f2(r[2], 1), f2(r[3], 1)].forEach((c, i)=>{ doc.setFont('helvetica', i === 0 ? 'bold' : 'normal'); if(i === 0) doc.text(String(c), x + 2, y + 3.9); else doc.text(String(c), x + colS[i] - 2, y + 3.9, { align:'right' }); x += colS[i]; });
      y += 5.6;
    });
  }
  const np = doc.getNumberOfPages();
  for(let p = 1; p <= np; p++){ doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(110); doc.setDrawColor(180); doc.line(ML, 200, W - ML, 200); doc.text('Collar, Survey e Profundidade' + (configApp.projetoAtivo ? '  ·  ' + configApp.projetoAtivo : '') + '  ·  ' + nomeRealce, ML, 204); doc.text(`Página ${p} de ${np}`, W - ML, 204, { align:'right' }); doc.setTextColor(0); }
  await baixarOuCompartilharPDF(doc, csNomeArq('pdf'), true);
  showToast('PDF de collar e survey gerado.', { tipo:'ok' });
}

// ---- carregar do servidor e ligar à tela ----
async function carregarSurveyServidor(){
  if(!navigator.onLine || typeof buscarTudo !== 'function') return;
  if(typeof falhasDeEnvio !== 'undefined' && (falhasDeEnvio.size > 0 || debouncesPendentes.size > 0 || enviosEmAndamento > 0)) return;
  try{ const r = await buscarTudo('furo_survey'); if(r.error) return; furoSurvey = r.data.map(mapSurvey); csSalvarSurvey(); renderCollarSurvey(); }catch(e){}
}
(function(){
  if(typeof atualizarDoServidor === 'function'){ const orig = atualizarDoServidor; atualizarDoServidor = async function(){ const r = await orig.apply(this, arguments); carregarSurveyServidor(); return r; }; }
  window.addEventListener('load', ()=>{ renderCollarSurvey(); carregarSurveyServidor(); });
  aoRenderizarTudo(renderCollarSurvey);
  const omv = mostrarView; mostrarView = function(v){ const r = omv.apply(this, arguments); if(v === 'collar') renderCollarSurvey(); return r; };
})();
