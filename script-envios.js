// ---------- Envios do tratamento: data + metragem enviada, agrupado por mês (aba Tratamento) ----------
const ENVIOS_KEY = 'perfilagem-tratativa-envios-v1';
let tratativaEnvios = []; // { id, projeto, anelId, anelRotulo, data(YYYY-MM-DD), metragem, leques, observacao, criadoPor, ts }
let envioForm = null;     // null = fechado; { id?:string } = aberto (id = editando)
const enviosMesAberto = new Set();
try{ tratativaEnvios = JSON.parse(localStorage.getItem(ENVIOS_KEY) || '[]') || []; }catch(e){ tratativaEnvios = []; }
const salvarEnviosLocal = ()=>{ try{ localStorage.setItem(ENVIOS_KEY, JSON.stringify(tratativaEnvios)); }catch(e){} };
function mapEnvio(r){ return { id:r.id, projeto:r.projeto || '', anelId:r.anel_id || '', anelRotulo:r.anel_rotulo || '', data:String(r.data || '').slice(0,10), metragem:Number(r.metragem) || 0, leques:r.leques || '', lequeIds:Array.isArray(r.leque_ids) ? r.leque_ids : [], observacao:r.observacao || '', criadoPor:r.criado_por || '', ts:r.criado_em || '' }; }
// Os envios do tratamento aparecem sempre, de qualquer projeto (não dependem do projeto ativo).
const envioNoEscopo = e => true;
const MESES_PT = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const rotuloMesEnvio = ym => { const m = MESES_PT[parseInt(ym.slice(5,7),10)-1]; return m.charAt(0).toUpperCase() + m.slice(1) + ' de ' + ym.slice(0,4); };
const fmtDiaEnvio = iso => iso.slice(8,10) + '/' + iso.slice(5,7);
const fmtMetEnvio = n => (Math.round(Number(n)*10)/10).toLocaleString('pt-BR', { minimumFractionDigits:1, maximumFractionDigits:1 });

function renderEnvios(){
  const view = document.getElementById('view-perfilagem'); if(!view) return;
  let root = document.getElementById('envios-root');
  if(!root){
    root = document.createElement('div'); root.id = 'envios-root';
    const t = document.getElementById('tratativa-root');
    if(t && t.nextSibling) view.insertBefore(root, t.nextSibling); else view.appendChild(root);
  }
  const e2 = escHtml;
  const lista = tratativaEnvios.filter(envioNoEscopo).sort((a,b)=> b.data.localeCompare(a.data) || String(b.ts).localeCompare(String(a.ts)));
  const meses = new Map();
  lista.forEach(e=>{ const ym = e.data.slice(0,7); if(!meses.has(ym)) meses.set(ym, []); meses.get(ym).push(e); });
  const ymHoje = dataISOLocal(new Date()).slice(0,7);
  if(!enviosMesAberto.size && meses.size) enviosMesAberto.add([...meses.keys()][0]);
  // Leques marcados como tratados (por qualquer usuário) que ainda não entraram em nenhum envio registrado — últimos 30 dias
  const enviados = new Set(); tratativaEnvios.forEach(e=> (e.lequeIds || []).forEach(id=> enviados.add(id)));
  const corte = dataISOLocal(new Date(Date.now() - 30 * 86400000));
  const pendEnv = checklistLeques.filter(c=> c.tratado && c.tratadoEm && !enviados.has(c.id) && dataISOLocal(new Date(c.tratadoEm)) >= corte)
    .sort((x,y)=> String(y.tratadoEm).localeCompare(String(x.tratadoEm)));
  const blocoPend = pendEnv.length ? `<section class="env-mes aberto"><div class="env-mes-topo"><span class="env-mes-cab"><b>Tratados ainda sem envio registrado</b><span class="env-tot">${pendEnv.length} ${pendEnv.length === 1 ? 'leque' : 'leques'}</span></span></div>
    <ul class="env-lista">${pendEnv.map(c=>{ const an = aneis.find(x=>x.id === c.anelId), m = metragemExecutadaLeque(c.id);
      if(envioPendEdit === c.id){ const dIso = dataISOLocal(new Date(c.tratadoEm));
        return `<li class="env-linha" style="flex-wrap:wrap;gap:8px"><div class="env-info" style="cursor:default;flex:1 1 100%"><b>${e2(an ? an.nome : 'Sem realce')} · ${e2(codigoLequeCk(c))}</b></div>
          <label style="font-size:12px">Data do tratado<br><input type="date" id="pe-data" value="${dIso}" max="${dataISOLocal(new Date())}"></label>
          <label style="font-size:12px;flex:1 1 160px">Tratado por<br><input type="text" id="pe-por" value="${e2(c.tratadoPor || '')}" maxlength="60" style="width:100%"></label>
          <button type="button" class="steel" onclick="salvarPendEdit('${c.id}')">Salvar</button><button type="button" class="ghost" onclick="envioPendEdit = null; renderEnvios();">Cancelar</button></li>`; }
      return `<li class="env-linha"><div class="env-info" style="cursor:default"><b>${fmtDiaEnvio(dataISOLocal(new Date(c.tratadoEm)))}</b><span class="env-desc">${e2(an ? an.nome : 'Sem realce')} · ${e2(codigoLequeCk(c))}<small class="env-por">Tratado por ${e2(c.tratadoPor || '—')}</small></span><span class="env-m">${fmtMetEnvio(m)} m</span></div><button type="button" class="env-pdf" style="min-width:40px" onclick="envioPendEdit = '${c.id}'; renderEnvios();" aria-label="Editar tratado de ${e2(codigoLequeCk(c))}" title="Editar data e quem tratou">✎</button><button type="button" class="env-del" onclick="desfazerTratadoConfirmar('${c.id}'); renderEnvios();" aria-label="Desfazer tratado de ${e2(codigoLequeCk(c))}" title="Desfazer o tratado (o leque volta para pendente)">✕</button></li>`; }).join('')}</ul></section>` : '';
  const blocos = blocoPend + [...meses.entries()].map(([ym, es])=>{
    const tot = es.reduce((s,e)=> s + e.metragem, 0), aberto = enviosMesAberto.has(ym);
    const linhas = es.map(e=>`<li class="env-linha">
      <button type="button" class="env-info" onclick="abrirFormEnvio('${e.id}')" aria-label="Editar envio de ${fmtDiaEnvio(e.data)}">
        <b>${fmtDiaEnvio(e.data)}</b>
        <span class="env-desc">${e2(e.anelRotulo || 'Sem realce')}${e.leques ? ' · ' + e2(e.leques) : ''}${e.observacao ? '<small>' + e2(e.observacao) + '</small>' : ''}${e.criadoPor ? '<small class="env-por">Tratado por ' + e2(e.criadoPor) + '</small>' : ''}</span>
        <span class="env-m">${fmtMetEnvio(e.metragem)} m</span>
      </button>
      <button type="button" class="env-pdf" onclick="exportarEnvioPDF('${e.id}')" aria-label="Exportar PDF do envio de ${fmtDiaEnvio(e.data)}" title="PDF deste envio">PDF</button>
      <button type="button" class="env-del" onclick="removerEnvio('${e.id}')" aria-label="Apagar envio" title="Apagar">✕</button></li>`).join('');
    return `<section class="env-mes ${aberto ? 'aberto' : ''}">
      <div class="env-mes-topo">
      <button type="button" class="env-mes-cab" onclick="alternarMesEnvio('${ym}')" aria-expanded="${aberto}">
        <span class="env-seta">${aberto ? '▾' : '▸'}</span><b>${rotuloMesEnvio(ym)}${ym === ymHoje ? ' <i>(mês atual)</i>' : ''}</b>
        <span class="env-tot">${fmtMetEnvio(tot)} m <small>· ${es.length} ${es.length === 1 ? 'envio' : 'envios'}</small></span></button>
      <button type="button" class="env-exp" onclick="abrirExportarMes('${ym}')" title="exporta o fechamento de ${rotuloMesEnvio(ym)}: envios e leques tratados no mês" aria-label="Exportar ${rotuloMesEnvio(ym)}">⬇ Exportar</button>
      <button type="button" class="env-exp" onclick="exportarEnviosMesPDFs('${ym}')" title="baixa um PDF para cada envio de ${rotuloMesEnvio(ym)}" aria-label="PDF de cada envio de ${rotuloMesEnvio(ym)}">⬇ PDF de cada envio</button></div>
      ${aberto ? `<ul class="env-lista">${linhas}</ul>` : ''}</section>`;
  }).join('');
  const f = envioForm, ed = f && f.id ? tratativaEnvios.find(x=>x.id === f.id) : null;
  const { lista: favs } = (typeof realcesDaTratativa === 'function') ? realcesDaTratativa() : { lista: [] };
  const ids = new Set(favs.map(a=>a.id));
  // realce que já vem marcado: o que está em tratamento na tela (favorito; se houver vários, o ativo quando for um deles)
  const padraoId = favs.length ? (favs.some(a=>a.id === anelAtivoId) ? anelAtivoId : favs[0].id) : anelAtivoId;
  const realces = aneis.slice() // todos os realces, de qualquer projeto e tipo de área
    .sort((a,b)=> (ids.has(b.id) - ids.has(a.id)) || String(a.nome).localeCompare(String(b.nome), undefined, { numeric:true }));
  const projsEnv = (typeof projetos !== 'undefined' ? projetos : []).map(p=> p.nome); aneis.forEach(a=>{ if(a.projeto && !projsEnv.includes(a.projeto)) projsEnv.push(a.projeto); });
  const anelAtv = aneis.find(x=> x.id === anelAtivoId), projEdEnv = ed ? (ed.projeto || '') : ((anelAtv && anelAtv.projeto) || (typeof configApp !== 'undefined' && configApp.projetoAtivo) || '');
  const form = f ? `<form class="env-form" onsubmit="event.preventDefault();salvarEnvio()">
      <div class="grid-2"><div class="field"><label for="env-data">Data (feita e enviada)</label><input id="env-data" type="date" value="${e2(ed ? ed.data : dataISOLocal(new Date()))}" required></div>
        <div class="field"><label for="env-met">Metragem enviada (m)</label><input id="env-met" type="text" inputmode="decimal" placeholder="ex.: 1250,5" value="${ed ? e2(String(ed.metragem).replace('.', ',')) : ''}" autocomplete="off" required><small class="hint" id="env-met-dica"></small></div></div>
      <div class="field"><label for="env-anel">Realce</label><select id="env-anel" onchange="envioTrocouRealce()"><option value="">— nenhum —</option>${realces.map(a=>`<option value="${a.id}" ${ed && ed.anelId === a.id ? 'selected' : (!ed && a.id === padraoId ? 'selected' : '')}>${ids.has(a.id) ? '⭐ ' : ''}${e2(a.nome)}</option>`).join('')}</select></div>
      <div class="grid-2"><div class="field"><label for="env-realce-livre">Envio fora do sistema: nome do realce (se não está na lista)</label><input id="env-realce-livre" type="text" maxlength="80" placeholder="ex.: Realce Antigo 01" value="${ed && !ed.anelId ? e2(ed.anelRotulo) : ''}" autocomplete="off"></div>
        <div class="field"><label>Projeto</label><div id="env-proj-txt" class="hint" style="padding:10px 0;margin:0"></div><input type="hidden" id="env-proj" value="${e2(projEdEnv)}"></div></div>
      <div class="field"><label>Leques tratados</label><div id="env-chips" class="env-chips"></div></div>
      <div class="field"><label for="env-leques">Outros leques / texto livre (opcional)</label><input id="env-leques" type="text" maxlength="200" placeholder="ex.: complemento do LQ04" value="${ed ? e2((ed.lequeIds || []).length ? (ed.leques.split(' · ')[1] || '') : ed.leques) : ''}" autocomplete="off"></div>
      <div class="field"><label for="env-obs">Observação (opcional)</label><input id="env-obs" type="text" maxlength="400" value="${ed ? e2(ed.observacao) : ''}" autocomplete="off"></div>
      <div class="env-btns"><button type="submit" class="steel">${ed ? 'Salvar alterações' : 'Registrar envio'}</button><button type="button" class="ghost" onclick="envioForm=null;renderEnvios()">Cancelar</button></div></form>`
    : `<button type="button" class="env-add" onclick="abrirFormEnvio()">＋ Registrar envio</button>`;
  root.innerHTML = `<div class="env-topo"><h2>Envios do tratamento</h2><span class="hint">data e metragem enviada, por mês</span><button type="button" class="env-exp" style="margin-left:auto" onclick="abrirExportarPeriodo()" title="exporta os envios e leques tratados de um intervalo de dias que você escolher">⬇ Exportar período</button></div>${form}${blocos || (f ? '' : '<div class="trat-vazio">Nenhum envio registrado ainda.</div>')}`;
  if(f) envioRenderChips();
}
function lequesDoRealceEnvio(anelId){
  if(!anelId || typeof checklistLeques === 'undefined') return [];
  const ord = (a,b)=> codigoLequeCk(a).localeCompare(codigoLequeCk(b), undefined, { numeric:true });
  return checklistLeques.filter(c=>c.anelId === anelId).sort(ord);
}
function lequesJaEnviados(anelId, ignorarId){
  const m = new Set();
  tratativaEnvios.forEach(e=>{ if(e.anelId === anelId && e.id !== ignorarId) (e.lequeIds || []).forEach(id=>m.add(id)); });
  return m;
}
function enviosPorLeque(anelId, ignorarId){
  const m = new Map();
  tratativaEnvios.forEach(e=>{ if(e.anelId === anelId && e.id !== ignorarId) (e.lequeIds || []).forEach(id=>{ if(!m.has(id)) m.set(id, e); }); });
  return m;
}
const fmtMetCampo = v => String(Math.round(Number(v) * 100) / 100).replace('.', ',');
function metragemExecutadaLeque(id){ return checklistFuros.filter(f=>f.checklistLequeId === id).reduce((t, f)=> t + (Number(f.metragem) || 0), 0); }
function envioSomaSelecionados(){ let t = 0; if(!envioForm) return t; envioForm.sel.forEach(id=>{ t += metragemExecutadaLeque(id); }); return Math.round(t * 100) / 100; }
// Preenche a metragem com a soma do executado dos leques marcados — sem sobrescrever o que foi digitado à mão.
function envioAtualizarMetragem(){
  const campo = document.getElementById('env-met'); if(!campo || !envioForm) return;
  const soma = envioSomaSelecionados(), txt = soma > 0 ? fmtMetCampo(soma) : '';
  const atual = campo.value.trim();
  if(atual === '' || atual === (envioForm.metAuto || '')){ campo.value = txt; envioForm.metAuto = txt; }
  const dica = document.getElementById('env-met-dica');
  if(dica) dica.textContent = envioForm.sel.size ? `Soma do executado de ${envioForm.sel.size} leque(s): ${soma > 0 ? fmtMetCampo(soma) + ' m' : '0 m'}. Pode editar.` : 'Marque os leques tratados para somar o executado automaticamente.';
}
function envioRenderChips(){
  const box = document.getElementById('env-chips'); if(!box || !envioForm) return;
  const anelId = document.getElementById('env-anel').value;
  if(!anelId){ box.innerHTML = '<span class="hint">Escolha o realce para marcar os leques.</span>'; envioAtualizarMetragem(); return; }
  const sel = envioForm.sel, jaEnv = enviosPorLeque(anelId, envioForm.id);
  jaEnv.forEach((e, id)=> sel.delete(id));
  const ls = lequesDoRealceEnvio(anelId).filter(c=> c.tratado || sel.has(c.id) || jaEnv.has(c.id));
  if(!ls.length){ box.innerHTML = '<span class="hint">Nenhum leque tratado neste realce ainda.</span>'; envioAtualizarMetragem(); return; }
  const chips = ls.map(c=>{ const on = sel.has(c.id), m = metragemExecutadaLeque(c.id); const t = escHtml(codigoLequeCk(c));
    const env = jaEnv.get(c.id);
    if(env){ const d = String(env.data || '').slice(0,10).split('-').reverse().slice(0,2).join('/'); return `<button type="button" class="env-chip enviado" disabled aria-disabled="true" title="Já enviado em ${escHtml(d)} (registrado no histórico). Não pode ser alterado aqui.">🔒 ${t}<i>enviado ${escHtml(d)}${m > 0 ? ' · ' + fmtMetCampo(m) + ' m' : ''}</i></button>`; }
    return `<button type="button" class="env-chip ${on ? 'on' : ''}" aria-pressed="${on}" onclick="envioAlternarLeque('${c.id}')">${on ? '✓ ' : ''}${t}<i>${m > 0 ? fmtMetCampo(m) + ' m' : 'sem metragem'}</i></button>`; }).join('');
  box.innerHTML = `<div class="env-chips-acoes"><button type="button" class="ghost" onclick="envioSelecionarLeques('todos')">Marcar todos os tratados</button><button type="button" class="ghost" onclick="envioSelecionarLeques('nenhum')">Limpar</button></div><div class="env-chips-lista">${chips}</div>`;
  envioAtualizarMetragem();
}
function envioAlternarLeque(id){ if(!envioForm) return; const aid = document.getElementById('env-anel').value; if(enviosPorLeque(aid, envioForm.id).has(id)) return; if(envioForm.sel.has(id)) envioForm.sel.delete(id); else envioForm.sel.add(id); envioRenderChips(); }
function envioSelecionarLeques(modo){
  if(!envioForm) return; const anelId = document.getElementById('env-anel').value;
  if(modo === 'nenhum') envioForm.sel.clear();
  else { const jaEnv = enviosPorLeque(anelId, envioForm.id); lequesDoRealceEnvio(anelId).forEach(c=>{ if(c.tratado && !jaEnv.has(c.id)) envioForm.sel.add(c.id); }); }
  envioRenderChips();
}
function envioAtualizarProjeto(){
  const sel = document.getElementById('env-anel'), inp = document.getElementById('env-proj'), txt = document.getElementById('env-proj-txt'); if(!sel || !inp) return;
  const a = sel.value ? aneis.find(x=> x.id === sel.value) : null;
  if(a) inp.value = a.projeto || '';
  if(txt) txt.textContent = inp.value ? inp.value + (a ? ' (do realce)' : '') : '— sem projeto —';
}
function envioTrocouRealce(){ if(envioForm) envioForm.sel.clear(); envioRenderChips(); envioAtualizarProjeto(); }
function abrirFormEnvio(id){
  const ed = id ? tratativaEnvios.find(x=>x.id === id) : null;
  envioForm = { id: id || null, sel: new Set(ed ? (ed.lequeIds || []) : []), metAuto: ed ? String(ed.metragem).replace('.', ',') : '' }; renderEnvios(); envioRenderChips(); envioAtualizarProjeto();
  const m = document.getElementById('env-met'); if(m){ m.scrollIntoView({ block:'center', behavior:'smooth' }); if(!id) m.focus(); }
}
function alternarMesEnvio(ym){ if(enviosMesAberto.has(ym)) enviosMesAberto.delete(ym); else enviosMesAberto.add(ym); renderEnvios(); }
function salvarEnvio(){
  const data = (document.getElementById('env-data').value || '').slice(0,10);
  const met = parseFloat(String(document.getElementById('env-met').value).trim().replace(/\./g, '').replace(',', '.')) ;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(data)){ showToast('Informe a data.', { tipo:'aviso' }); return; }
  if(isNaN(met) || met < 0){ showToast('Informe a metragem enviada, ex.: 1250,5.', { tipo:'aviso' }); document.getElementById('env-met').focus(); return; }
  const anelId = document.getElementById('env-anel').value, a = anelId ? aneis.find(x=>x.id === anelId) : null;
  const livre = (document.getElementById('env-leques').value || '').trim().slice(0,100), obs = (document.getElementById('env-obs').value || '').trim().slice(0,400);
  const jaEnvSalvar = anelId ? enviosPorLeque(anelId, envioForm.id) : new Map();
  const lequeIds = anelId ? [...envioForm.sel].filter(id=> !jaEnvSalvar.has(id)) : [];
  const rotulos = lequesDoRealceEnvio(anelId).filter(c=>lequeIds.includes(c.id)).map(c=>codigoLequeCk(c));
  const leques = [rotulos.join(', '), livre].filter(Boolean).join(' · ').slice(0,200);
  const livreRealce = (document.getElementById('env-realce-livre').value || '').trim().slice(0,80), projSel = document.getElementById('env-proj').value || '';
  if(!anelId && !livreRealce){ showToast('Escolha um realce da lista ou digite o nome do realce fora do sistema.', { tipo:'aviso' }); return; }
  const campos = { data, metragem: Math.round(met*100)/100, leques, lequeIds, observacao: obs, anelId, anelRotulo: a ? a.nome : livreRealce };
  const regCampos = { data, metragem: campos.metragem, leques, leque_ids: lequeIds, observacao: obs, anel_rotulo: campos.anelRotulo, anel_id: anelId || null, projeto: a ? (a.projeto || '') : projSel };
  if(envioForm && envioForm.id){
    const e = tratativaEnvios.find(x=>x.id === envioForm.id); if(!e){ envioForm = null; renderEnvios(); return; }
    Object.assign(e, campos); e.projeto = regCampos.projeto; enfileirar('tratativa_envios', 'update', Object.assign({ id:e.id }, regCampos));
    showToast('Envio atualizado.', { tipo:'ok' });
  }else{
    const e = Object.assign({ id: uuidv4(), projeto: a ? (a.projeto || '') : projSel, criadoPor: nomeDoUsuario(), ts: new Date().toISOString() }, campos);
    tratativaEnvios.push(e);
    const reg = Object.assign({ id:e.id, projeto:e.projeto, criado_por:e.criadoPor, criado_em:e.ts }, regCampos); if(!anelId) delete reg.anel_id;
    enfileirar('tratativa_envios', 'insert', reg);
    enviosMesAberto.add(data.slice(0,7));
    showToast(`Envio de ${fmtMetEnvio(met)} m registrado.`, { tipo:'ok' });
  }
  salvarEnviosLocal(); envioForm = null; renderEnvios();
}
function removerEnvio(id){
  const e = tratativaEnvios.find(x=>x.id === id); if(!e) return;
  tratativaEnvios = tratativaEnvios.filter(x=>x.id !== id); salvarEnviosLocal();
  enfileirar('tratativa_envios', 'delete', { id });
  renderEnvios();
  showToast(`Envio de ${fmtDiaEnvio(e.data)} apagado.`, { acaoLabel:'Desfazer', onAcao: ()=>{
    tratativaEnvios.push(e); salvarEnviosLocal();
    enfileirar('tratativa_envios', 'insert', { id:e.id, projeto:e.projeto, anel_id:e.anelId || null, anel_rotulo:e.anelRotulo, data:e.data, metragem:e.metragem, leques:e.leques, leque_ids:e.lequeIds || [], observacao:e.observacao, criado_por:e.criadoPor, criado_em:e.ts });
    renderEnvios();
  } });
}

// ---------- servidor ----------
async function carregarEnviosServidor(){
  if(!navigator.onLine || typeof buscarTudo !== 'function') return;
  if(falhasDeEnvio.size > 0 || debouncesPendentes.size > 0 || enviosEmAndamento > 0) return;
  try{
    const r = await buscarTudo('tratativa_envios'); if(r.error) return;
    tratativaEnvios = r.data.map(mapEnvio); salvarEnviosLocal();
    if(!envioForm) renderEnvios();
  }catch(e){}
}
(function(){
  if(typeof atualizarDoServidor === 'function'){
    const orig = atualizarDoServidor;
    atualizarDoServidor = async function(){ const r = await orig.apply(this, arguments); carregarEnviosServidor(); return r; };
  }
  let t = null, canal = null;
  const agendar = ()=>{ clearTimeout(t); t = setTimeout(carregarEnviosServidor, 500); };
  setInterval(()=>{
    if(canal || typeof db.channel !== 'function' || typeof usuarioAtual === 'undefined' || !usuarioAtual) return;
    try{ canal = db.channel('tratativa_envios').on('postgres_changes', { event:'*', schema:'public', table:'tratativa_envios' }, agendar).subscribe(); }catch(e){ canal = null; }
  }, 4000);
  window.addEventListener('load', ()=>{ renderEnvios(); carregarEnviosServidor(); });
  aoRenderizarTudo(()=>{ if(!envioForm) renderEnvios(); });
})();


// ---------- PDF de cada envio ----------
async function gerarPDFEnvioSimples(e){
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit:'mm', format:'a4' });
  const fn = (v, d) => (Math.round(Number(v) * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace('.', ',');
  const dataBR = e.data.slice(8, 10) + '/' + e.data.slice(5, 7) + '/' + e.data.slice(0, 4);
  try{ doc.addImage('data:image/png;base64,' + R2D_LOGO_B64, 'PNG', 15, 11, 54, 54 * 216 / 943); }catch(x){}
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('ENVIO DO TRATAMENTO', 195, 17, { align:'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(110); doc.text('Enviado em ' + dataBR, 195, 23, { align:'right' }); doc.setTextColor(0);
  doc.setDrawColor(180); doc.line(15, 32, 195, 32);
  let y = 41; const campo = (r, v)=>{ doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(r, 15, y); doc.setFont('helvetica', 'normal'); const ls = doc.splitTextToSize(String(v || '—'), 140); doc.text(ls, 50, y); y += Math.max(1, ls.length) * 5 + 2; };
  campo('Realce:', e.anelRotulo || 'Sem realce');
  if(e.projeto) campo('Projeto:', e.projeto);
  campo('Data do envio:', dataBR);
  campo('Metragem enviada:', fn(e.metragem, 2) + ' m');
  const livre = (e.lequeIds || []).length ? (e.leques.split(' · ')[1] || '') : e.leques;
  const ls = (e.lequeIds || []).map(id=> checklistLeques.find(c=>c.id === id)).filter(Boolean).sort((a,b)=> codigoLequeCk(a).localeCompare(codigoLequeCk(b), undefined, { numeric:true }));
  if(livre) campo('Descrição:', livre);
  if(e.observacao) campo('Observação:', e.observacao);
  y += 3;
  if(ls.length){
    const col = [34, 28, 48, 70], X = [15, 49, 77, 125]; const cab = ['Leque', 'Furos', 'Executado (m)', 'Tratado em'];
    doc.setFillColor(35, 35, 45); doc.rect(15, y, 180, 7, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
    cab.forEach((c, i)=> doc.text(c, i === 2 ? X[i] + col[i] - 3 : X[i] + 2, y + 4.8, i === 2 ? { align:'right' } : undefined)); doc.setTextColor(0); y += 7;
    let totM = 0, totF = 0;
    ls.forEach((c, n)=>{
      if(y > 262){ doc.addPage(); y = 20; }
      const fl = checklistFuros.filter(f=>f.checklistLequeId === c.id), m = fl.reduce((t, f)=> t + (Number(f.metragem) || 0), 0); totM += m; totF += fl.length;
      if(n % 2){ doc.setFillColor(244, 244, 247); doc.rect(15, y, 180, 6.2, 'F'); }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.text(codigoLequeCk(c), X[0] + 2, y + 4.4);
      doc.setFont('helvetica', 'normal'); doc.text(String(fl.length), X[1] + 2, y + 4.4); doc.text(fn(m, 2), X[2] + col[2] - 3, y + 4.4, { align:'right' });
      doc.text(c.tratadoEm ? new Date(c.tratadoEm).toLocaleDateString('pt-BR') : '—', X[3] + 2, y + 4.4); y += 6.2;
    });
    doc.setDrawColor(120); doc.line(15, y + .5, 195, y + .5); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
    doc.text(`${ls.length} leque(s)`, X[0] + 2, y + 5.8); doc.text(String(totF), X[1] + 2, y + 5.8); doc.text(fn(totM, 2), X[2] + col[2] - 3, y + 5.8, { align:'right' }); y += 10;
    if(Math.abs(totM - e.metragem) > 0.05){ doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(120); doc.text(`Metragem enviada (${fn(e.metragem, 2)} m) difere da soma do executado (${fn(totM, 2)} m).`, 15, y); doc.setTextColor(0); y += 6; }
  }
  y = Math.max(y + 18, 250); if(y > 270){ doc.addPage(); y = 40; }
  doc.setDrawColor(0); doc.line(15, y, 85, y); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); if(e.criadoPor) doc.text(e.criadoPor, 15, y + 4.5);
  doc.setFont('helvetica', 'normal'); doc.setTextColor(90); doc.text('Registrado por  ·  Emitido em ' + new Date().toLocaleDateString('pt-BR'), 15, y + (e.criadoPor ? 8.5 : 4.5)); doc.setTextColor(0);
  const np = doc.getNumberOfPages(); for(let i = 1; i <= np; i++){ doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(110); doc.setDrawColor(180); doc.line(15, 289, 195, 289); doc.text('Envio do tratamento  ·  ' + (e.anelRotulo || 'sem realce') + '  ·  ' + dataBR, 15, 293.5); if(np > 1) doc.text(`Página ${i} de ${np}`, 195, 293.5, { align:'right' }); doc.setTextColor(0); }
  const nome = `envio_${String(e.anelRotulo || 'sem_realce').replace(/[^\w-]+/g, '_')}_${e.data}_${String(Math.round(e.metragem * 10) / 10).replace('.', 'p')}m.pdf`;
  await baixarOuCompartilharPDF(doc, nome, true);
}
// PDF do envio no mesmo modelo oficial dos "Leques tratados" (identificação, resumo geral, tabela por leque e assinatura).
async function gerarPDFEnvio(e){
  let ids = e.lequeIds || [];
  if(!ids.length && e.anelId) ids = checklistLeques.filter(c=> c.anelId === e.anelId && c.tratado && c.tratadoEm && dataISOLocal(new Date(c.tratadoEm)) === e.data).map(c=>c.id);
  if(e.anelId && ids.length && typeof exportarRelatorioTratativaPDF === 'function'){
    const nome = `leques_tratados_${String(e.anelRotulo || 'realce').replace(/[^\w-]+/g, '_')}_${e.data}_${String(Math.round(e.metragem * 10) / 10).replace('.', 'p')}m.pdf`;
    if(await exportarRelatorioTratativaPDF([e.anelId], { lequeIds: ids, envio: e, projeto: e.projeto, nomeArquivo: nome, silencioso: true })) return;
  }
  await gerarPDFEnvioSimples(e); // envio sem realce/leques marcados: folha simples
}
async function exportarEnvioPDF(id){
  const e = tratativaEnvios.find(x=>x.id === id); if(!e) return;
  if(!window.jspdf){ showToast('A biblioteca de PDF não carregou. Verifique a internet e recarregue a página (Ctrl+F5).', { tipo:'aviso' }); return; }
  showToast('Gerando o PDF do envio de ' + fmtDiaEnvio(e.data) + '…');
  try{ await gerarPDFEnvio(e); showToast('PDF do envio de ' + fmtDiaEnvio(e.data) + ' gerado. Veja a pasta Downloads.', { tipo:'ok' }); }catch(x){ console.error(x); showToast('Não foi possível gerar o PDF: ' + (x.message || x), { tipo:'aviso' }); }
}
async function exportarEnviosMesPDFs(ym){ return exportarEnviosPeriodoPDFs(ym + '-01', ym + '-31', 'neste mês'); }
async function exportarEnviosPeriodoPDFs(ini, fim, onde, proj){
  const projDe = e => { const a = aneis.find(x=> x.id === e.anelId); return a ? (a.projeto || '') : (e.projeto || ''); };
  const es = tratativaEnvios.filter(e=> e.data >= ini && e.data <= fim && (!proj || projDe(e) === proj)).sort((a,b)=> a.data.localeCompare(b.data) || String(a.ts).localeCompare(String(b.ts)));
  if(!es.length){ showToast('Nenhum envio ' + (onde || 'neste período') + '.', { tipo:'aviso' }); return; }
  showToast(`Gerando ${es.length} PDF(s)… se o navegador perguntar, permita baixar vários arquivos.`);
  try{ for(const e of es){ await gerarPDFEnvio(e); await new Promise(r=> setTimeout(r, 700)); } showToast(`${es.length} PDF(s) gerado(s).`, { tipo:'ok' }); }
  catch(x){ showToast('Não foi possível gerar todos: ' + (x.message || x), { tipo:'aviso' }); }
}

// Quando o checklist atualiza (ex.: outro usuário tratou um leque), refaz a lista de tratados sem envio.
(function(){
  if(typeof atualizarDoServidor !== 'function') return;
  const orig = atualizarDoServidor;
  atualizarDoServidor = async function(){ const r = await orig.apply(this, arguments); try{ if(!envioForm && !envioPendEdit) renderEnvios(); }catch(e){} return r; };
})();

// Edição do registro de um leque tratado (data e quem tratou)
let envioPendEdit = null;
function salvarPendEdit(id){
  const c = checklistLeques.find(x=>x.id === id); if(!c) return;
  const d = document.getElementById('pe-data').value, por = document.getElementById('pe-por').value.trim().slice(0, 60);
  if(!d){ showToast('Informe a data.', { tipo:'aviso' }); return; }
  const hora = String(c.tratadoEm || '').length > 10 ? new Date(c.tratadoEm) : new Date(), nova = new Date(d + 'T00:00:00');
  nova.setHours(hora.getHours(), hora.getMinutes(), 0, 0);
  c.tratadoEm = nova.toISOString(); c.tratadoPor = por;
  enfileirar('checklist_leques', 'update', { id: c.id, tratado_em: c.tratadoEm, tratado_por: por || null });
  salvarChecklistLocal(); envioPendEdit = null;
  if(typeof renderAll === 'function') renderAll();
  renderEnvios(); showToast('Registro atualizado.', { tipo:'ok' });
}
