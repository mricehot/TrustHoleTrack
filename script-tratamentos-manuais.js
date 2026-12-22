// ---------- Tratamentos manuais: leques tratados fora do sistema (sem registro no checklist) ----------
// Ficam na nuvem (tabela tratamentos_manuais) e entram na lista de Envios, no fechamento por mês/período e na apresentação semanal.
const MAN_KEY = 'perfilagem-tratamentos-manuais-v1';
let tratamentosManuais = []; // { id, projeto, realce, leque, qtd, data(YYYY-MM-DD), metragem, tratadoPor, observacao, criadoPor, ts }
let manForm = null;          // null = fechado; { id? } = aberto (id = editando)
let manTodos = false;
try{ tratamentosManuais = JSON.parse(localStorage.getItem(MAN_KEY) || '[]') || []; }catch(e){ tratamentosManuais = []; }
const salvarManLocal = ()=>{ try{ localStorage.setItem(MAN_KEY, JSON.stringify(tratamentosManuais)); }catch(e){} };
function mapMan(r){ return { id:r.id, projeto:r.projeto || '', realce:r.realce || '', leque:r.leque || '', qtd:Number(r.qtd) || 1, data:String(r.data || '').slice(0, 10), metragem:Number(r.metragem) || 0, tratadoPor:r.tratado_por || '', observacao:r.observacao || '', criadoPor:r.criado_por || '', ts:r.criado_em || '' }; }
const manReg = m => ({ id:m.id, projeto:m.projeto, realce:m.realce, leque:m.leque, qtd:m.qtd, data:m.data, metragem:m.metragem, tratado_por:m.tratadoPor, observacao:m.observacao, criado_por:m.criadoPor, criado_em:m.ts });
const fmtDiaMan = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4);
const fmtMetMan = n => (Math.round(Number(n) * 10) / 10).toLocaleString('pt-BR', { minimumFractionDigits:1, maximumFractionDigits:1 });

function renderManuais(){
  const view = document.getElementById('view-perfilagem'); if(!view) return;
  let root = document.getElementById('manuais-root');
  if(!root){
    root = document.createElement('div'); root.id = 'manuais-root';
    const ref = document.getElementById('envios-root');
    if(ref && ref.nextSibling) view.insertBefore(root, ref.nextSibling); else view.appendChild(root);
  }
  manMontarAbas(view);
  const e2 = escHtml, f = manForm, ed = f && f.id ? tratamentosManuais.find(x=> x.id === f.id) : null;
  const lista = tratamentosManuais.slice().sort((a, b)=> b.data.localeCompare(a.data) || String(b.ts).localeCompare(String(a.ts)));
  const vis = manTodos ? lista : lista.slice(0, 8);
  const projs = (typeof projetos !== 'undefined' ? projetos : []).map(p=> p.nome);
  aneis.forEach(a=>{ if(a.projeto && !projs.includes(a.projeto)) projs.push(a.projeto); });
  const projPadrao = ed ? ed.projeto : ((typeof configApp !== 'undefined' && configApp.projetoAtivo) || '');
  const form = f ? `<form class="env-form" onsubmit="event.preventDefault();salvarManual()">
      <div class="grid-2"><div class="field"><label for="man-data">Data do tratamento</label><input id="man-data" type="date" value="${e2(ed ? ed.data : dataISOLocal(new Date()))}" required></div>
        <div class="field"><label for="man-met">Metragem (m)</label><input id="man-met" type="text" inputmode="decimal" placeholder="ex.: 380,5" value="${ed ? e2(String(ed.metragem).replace('.', ',')) : ''}" autocomplete="off"></div></div>
      <div class="grid-2"><div class="field"><label for="man-proj">Projeto</label><select id="man-proj"><option value="">— sem projeto —</option>${projs.map(p=> `<option value="${e2(p)}" ${p === projPadrao ? 'selected' : ''}>${e2(p)}</option>`).join('')}</select></div>
        <div class="field"><label for="man-realce">Realce</label><input id="man-realce" type="text" list="man-realces" maxlength="120" placeholder="escolha ou digite" value="${ed ? e2(ed.realce) : ''}" autocomplete="off"><datalist id="man-realces">${aneis.map(a=> `<option value="${e2(a.nome)}">`).join('')}</datalist></div></div>
      <div class="grid-2"><div class="field"><label for="man-leque">Leque(s)</label><input id="man-leque" type="text" maxlength="120" placeholder="ex.: SL05 a SL08" value="${ed ? e2(ed.leque) : ''}" autocomplete="off"></div>
        <div class="field"><label for="man-qtd">Quantos leques</label><input id="man-qtd" type="number" min="1" max="500" step="1" value="${ed ? ed.qtd : 1}"></div></div>
      <div class="field"><label for="man-por">Tratado por</label><input id="man-por" type="text" maxlength="60" value="${e2(ed ? ed.tratadoPor : (typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : ''))}" autocomplete="off"></div>
      <div class="field"><label for="man-obs">Observação (opcional)</label><input id="man-obs" type="text" maxlength="400" value="${ed ? e2(ed.observacao) : ''}" autocomplete="off"></div>
      <div class="env-btns"><button type="submit" class="steel">${ed ? 'Salvar alterações' : 'Registrar tratamento'}</button><button type="button" class="ghost" onclick="manForm=null;renderManuais()">Cancelar</button></div></form>`
    : `<button type="button" class="env-add" onclick="abrirFormManual()">＋ Registrar tratamento manual</button>`;
  const linhas = vis.map(m=> `<li class="env-linha"><div class="env-info" style="cursor:default"><b>${fmtDiaMan(m.data)}</b>
      <span class="env-desc">${e2(m.realce || 'Sem realce')}${m.leque ? ' · ' + e2(m.leque) : ''}${m.qtd > 1 ? ' (' + m.qtd + ' leques)' : ''}${m.observacao ? '<small>' + e2(m.observacao) + '</small>' : ''}<small class="env-por">Tratado por ${e2(m.tratadoPor || '—')}${m.projeto ? ' · ' + e2(m.projeto) : ''}</small></span>
      <span class="env-m">${fmtMetMan(m.metragem)} m</span></div>
      <button type="button" class="env-pdf" onclick="abrirFormManual('${m.id}')" aria-label="Editar tratamento manual" title="Editar">✎</button>
      <button type="button" class="env-del" onclick="removerManual('${m.id}')" aria-label="Apagar tratamento manual" title="Apagar">✕</button></li>`).join('');
  const mais = lista.length > 8 ? `<button type="button" class="ghost" style="margin-top:8px" onclick="manTodos=!manTodos;renderManuais()">${manTodos ? 'Mostrar só os últimos' : 'Ver todos (' + lista.length + ')'}</button>` : '';
  root.innerHTML = `<div class="env-topo" style="margin-top:18px"><h2>Tratamentos manuais</h2><span class="hint">tratamentos feitos fora do sistema — entram nos totais de tratados</span></div>${form}${lista.length ? `<ul class="env-lista" style="margin-top:8px">${linhas}</ul>${mais}` : (f ? '' : '<div class="trat-vazio">Nenhum tratamento manual registrado.</div>')}`;
}
// Envios e Tratamentos manuais dividem a mesma tela: abas em vez de duas listas empilhadas.
function manMontarAbas(view){
  let sub = 'envios'; try{ sub = localStorage.getItem('perfilagem-sub-envman') || 'envios'; }catch(e){}
  view.dataset.sub = sub;
  let bar = document.getElementById('envman-abas');
  if(!bar){
    bar = document.createElement('div'); bar.id = 'envman-abas'; bar.className = 'home-modo'; bar.setAttribute('role', 'group');
    bar.innerHTML = '<button type="button" data-sub="envios">Envios</button><button type="button" data-sub="manuais">Tratamentos manuais</button>';
    bar.onclick = ev=>{ const b = ev.target.closest('button[data-sub]'); if(!b) return; try{ localStorage.setItem('perfilagem-sub-envman', b.dataset.sub); }catch(e){} manMontarAbas(view); };
    const ref = document.getElementById('envios-root'); view.insertBefore(bar, ref || null);
  }
  bar.querySelectorAll('button').forEach(b=> b.className = b.dataset.sub === sub ? 'steel' : 'ghost');
}
function abrirFormManual(id){ manForm = { id: id || null }; renderManuais(); const r = document.getElementById('manuais-root'); if(r) r.scrollIntoView({ block:'nearest' }); }
function salvarManual(){
  const g = id => (document.getElementById(id).value || '').trim();
  const data = g('man-data').slice(0, 10), metTxt = g('man-met'), met = metTxt ? parseFloat(metTxt.replace(/\./g, '').replace(',', '.')) : 0;
  const realce = g('man-realce').slice(0, 120), leque = g('man-leque').slice(0, 120), qtd = Math.max(1, Math.min(500, parseInt(g('man-qtd'), 10) || 1));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(data)){ showToast('Informe a data do tratamento.', { tipo:'aviso' }); return; }
  if(isNaN(met) || met < 0){ showToast('Metragem inválida, ex.: 380,5.', { tipo:'aviso' }); return; }
  if(!realce && !leque){ showToast('Informe o realce ou o(s) leque(s) tratado(s).', { tipo:'aviso' }); return; }
  const campos = { data, metragem:Math.round(met * 100) / 100, projeto:g('man-proj'), realce, leque, qtd, tratadoPor:g('man-por').slice(0, 60), observacao:g('man-obs').slice(0, 400) };
  if(manForm && manForm.id){
    const m = tratamentosManuais.find(x=> x.id === manForm.id); if(!m){ manForm = null; renderManuais(); return; }
    Object.assign(m, campos);
    enfileirar('tratamentos_manuais', 'update', { id:m.id, data:m.data, metragem:m.metragem, projeto:m.projeto, realce:m.realce, leque:m.leque, qtd:m.qtd, tratado_por:m.tratadoPor, observacao:m.observacao });
    showToast('Tratamento atualizado.', { tipo:'ok' });
  }else{
    const m = Object.assign({ id:uuidv4(), criadoPor:(typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : ''), ts:new Date().toISOString() }, campos);
    tratamentosManuais.push(m); enfileirar('tratamentos_manuais', 'insert', manReg(m));
    showToast('Tratamento manual registrado.', { tipo:'ok' });
  }
  salvarManLocal(); manForm = null; renderManuais();
  if(typeof renderEnvios === 'function') try{ renderEnvios(); }catch(e){}
}
function removerManual(id){
  const m = tratamentosManuais.find(x=> x.id === id); if(!m) return;
  tratamentosManuais = tratamentosManuais.filter(x=> x.id !== id); salvarManLocal(); enfileirar('tratamentos_manuais', 'delete', { id }); renderManuais();
  showToast(`Tratamento de ${fmtDiaMan(m.data)} apagado.`, { acaoLabel:'Desfazer', onAcao:()=>{ tratamentosManuais.push(m); salvarManLocal(); enfileirar('tratamentos_manuais', 'insert', manReg(m)); renderManuais(); } });
}
// os que caem no intervalo/projeto (usado pelo fechamento e pela apresentação)
function manuaisNoPeriodo(ini, fim, proj){ return tratamentosManuais.filter(m=> m.data >= ini && m.data <= fim && (!proj || m.projeto === proj)); }

// ---------- servidor ----------
async function carregarManuaisServidor(){
  if(!navigator.onLine || typeof buscarTudo !== 'function') return;
  if(falhasDeEnvio.size > 0 || debouncesPendentes.size > 0 || enviosEmAndamento > 0) return;
  try{
    const r = await buscarTudo('tratamentos_manuais'); if(r.error) return;
    tratamentosManuais = r.data.map(mapMan); salvarManLocal();
    if(!manForm) renderManuais();
  }catch(e){}
}
(function(){
  if(typeof atualizarDoServidor === 'function'){
    const orig = atualizarDoServidor;
    atualizarDoServidor = async function(){ const r = await orig.apply(this, arguments); carregarManuaisServidor(); return r; };
  }
  let t = null, canal = null;
  const agendar = ()=>{ clearTimeout(t); t = setTimeout(carregarManuaisServidor, 500); };
  setInterval(()=>{
    if(canal || typeof db.channel !== 'function' || typeof usuarioAtual === 'undefined' || !usuarioAtual) return;
    try{ canal = db.channel('tratamentos_manuais').on('postgres_changes', { event:'*', schema:'public', table:'tratamentos_manuais' }, agendar).subscribe(); }catch(e){ canal = null; }
  }, 4000);
  window.addEventListener('load', ()=>{ renderManuais(); carregarManuaisServidor(); });
  aoRenderizarTudo(()=>{ if(!manForm) renderManuais(); });
})();
