// ---------- Lembretes manuais da página Início: compartilhados com a equipe (como as anotações) ----------
const LM_KEY = 'perfilagem-lembretes-manuais-v1';
let lembretesManuais = []; // { id, projeto, titulo, texto, prazo(YYYY-MM-DD|''), fixado, feito, feitoPor, feitoEm, criadoPor, ts, atualizadoEm }
let lmForm = null;         // null = fechado; { id } = editando (id vazio = novo)
let lmVerFeitos = false;
const lmAbertos = new Set();
try{ lembretesManuais = JSON.parse(localStorage.getItem(LM_KEY) || '[]') || []; }catch(e){ lembretesManuais = []; }
const salvarLmLocal = ()=>{ try{ localStorage.setItem(LM_KEY, JSON.stringify(lembretesManuais)); }catch(e){} };
const mapLm = r => ({ id:r.id, projeto:r.projeto || '', titulo:r.titulo || '', texto:r.texto || '', prazo:r.prazo ? String(r.prazo).slice(0, 10) : '', fixado:!!r.fixado, feito:!!r.feito, feitoPor:r.feito_por || '', feitoEm:r.feito_em || '', criadoPor:r.criado_por || '', ts:r.criado_em || '', atualizadoEm:r.atualizado_em || '' });
const lmReg = l => ({ id:l.id, projeto:l.projeto, titulo:l.titulo, texto:l.texto, prazo:l.prazo || null, fixado:l.fixado, feito:l.feito, feito_por:l.feitoPor || null, feito_em:l.feitoEm || null, criado_por:l.criadoPor, criado_em:l.ts, atualizado_em:l.atualizadoEm });
const lmHoje = ()=> { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
const lmFmt = p => p ? p.slice(8, 10) + '/' + p.slice(5, 7) : '';
const lmNoEscopo = l => { const pr = typeof configApp !== 'undefined' ? configApp.projetoAtivo : ''; return !pr || !l.projeto || l.projeto === pr; };

function renderLembManuais(){
  const view = document.getElementById('view-home'); if(!view) return;
  let root = document.getElementById('lm-root');
  if(!root){ root = document.createElement('section'); root.id = 'lm-root'; root.className = 'lm-root'; }
  if(root.parentNode !== view) view.insertBefore(root, view.firstChild);
  const e2 = escHtml, hoje = lmHoje();
  const todos = lembretesManuais.filter(lmNoEscopo);
  const pend = todos.filter(l=> !l.feito).sort((a, b)=> (b.fixado - a.fixado) || ((a.prazo || '9999') < (b.prazo || '9999') ? -1 : (a.prazo || '9999') > (b.prazo || '9999') ? 1 : 0) || String(b.ts).localeCompare(String(a.ts)));
  const feitos = todos.filter(l=> l.feito).sort((a, b)=> String(b.feitoEm).localeCompare(String(a.feitoEm)));
  const ed = lmForm && lmForm.id ? lembretesManuais.find(x=> x.id === lmForm.id) : null;
  const form = lmForm ? `<form class="nota-form" onsubmit="event.preventDefault();salvarLembManual()">
      <div class="field"><label for="lm-titulo">Lembrete</label><input id="lm-titulo" type="text" maxlength="120" placeholder="ex.: Pedir acesso ao N-233 com a infra" value="${ed ? e2(ed.titulo) : ''}" autocomplete="off" required></div>
      <div class="field"><label for="lm-texto">Detalhes (opcional)</label><textarea id="lm-texto" rows="3" maxlength="2000">${ed ? e2(ed.texto) : ''}</textarea></div>
      <div class="field"><label for="lm-prazo">Para quando (opcional)</label><input id="lm-prazo" type="date" value="${ed ? e2(ed.prazo) : ''}"></div>
      <div class="nota-btns"><button type="submit" class="steel">${ed ? 'Salvar alterações' : 'Salvar lembrete'}</button><button type="button" class="ghost" onclick="lmForm=null;renderLembManuais()">Cancelar</button></div></form>`
    : `<button type="button" class="nota-add" onclick="abrirFormLembManual()">＋ Novo lembrete</button>`;
  const cartao = l=>{
    const venc = !l.feito && l.prazo && l.prazo < hoje, hojeP = !l.feito && l.prazo === hoje, ab = lmAbertos.has(l.id);
    return `<article class="lm-item ${l.feito ? 'feito' : ''} ${l.fixado ? 'fixado' : ''}">
      <button type="button" class="lm-ck" onclick="alternarLembManual('${l.id}')" aria-label="${l.feito ? 'Reabrir lembrete' : 'Marcar como feito'}">${l.feito ? '✓' : ''}</button>
      <div class="lm-corpo" onclick="lmAbertos.has('${l.id}') ? lmAbertos.delete('${l.id}') : lmAbertos.add('${l.id}'); renderLembManuais()">
        <b>${l.fixado ? '📌 ' : ''}${e2(l.titulo)}</b>
        ${l.prazo && !l.feito ? `<span class="lm-prazo ${venc ? 'venc' : hojeP ? 'hoje' : ''}">${venc ? 'venceu ' : hojeP ? 'hoje · ' : 'até '}${lmFmt(l.prazo)}</span>` : ''}
        ${l.feito ? `<small>feito${l.feitoPor ? ' por ' + e2(l.feitoPor) : ''}${l.feitoEm ? ' · ' + new Date(l.feitoEm).toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit' }) : ''}</small>` : ''}
        ${ab ? `<div class="lm-det">${l.texto ? e2(l.texto) : '<i>Sem detalhes.</i>'}<small>${l.criadoPor ? e2(l.criadoPor) : ''}</small>
          <div class="nota-acoes" onclick="event.stopPropagation()"><button type="button" class="ghost" onclick="abrirFormLembManual('${l.id}')">Editar</button><button type="button" class="ghost" onclick="fixarLembManual('${l.id}')">${l.fixado ? 'Desafixar' : 'Fixar no topo'}</button><button type="button" class="ghost perigo" onclick="removerLembManual('${l.id}')">Apagar</button></div></div>` : ''}
      </div></article>`;
  };
  const vazio = !pend.length ? '<div class="trat-vazio" style="padding:10px 0">Nenhum lembrete pendente.</div>' : '';
  root.innerHTML = `<div class="nota-topo"><h2>Lembretes</h2><span class="hint">anotados à mão — a equipe toda vê${pend.length ? ' · ' + pend.length + ' pendente' + (pend.length > 1 ? 's' : '') : ''}</span></div>${form}
    <div class="lm-lista">${pend.map(cartao).join('')}${vazio}</div>
    ${feitos.length ? `<button type="button" class="ghost lm-feitos-btn" onclick="lmVerFeitos=!lmVerFeitos;renderLembManuais()">${lmVerFeitos ? 'Esconder feitos' : 'Ver feitos (' + feitos.length + ')'}</button>${lmVerFeitos ? '<div class="lm-lista">' + feitos.slice(0, 30).map(cartao).join('') + '</div>' : ''}` : ''}`;
}
function abrirFormLembManual(id){ lmForm = { id: id || '' }; renderLembManuais(); const t = document.getElementById('lm-titulo'); if(t){ t.scrollIntoView({ block:'center', behavior:'smooth' }); if(!id) t.focus(); } }
function salvarLembManual(){
  const titulo = (document.getElementById('lm-titulo').value || '').trim().slice(0, 120);
  const texto = (document.getElementById('lm-texto').value || '').trim().slice(0, 2000);
  const prazo = (document.getElementById('lm-prazo').value || '').slice(0, 10);
  if(!titulo){ showToast('Escreva o lembrete.', { tipo:'aviso' }); return; }
  const ed = lmForm && lmForm.id ? lembretesManuais.find(x=> x.id === lmForm.id) : null, agora = new Date().toISOString();
  if(ed){
    Object.assign(ed, { titulo, texto, prazo, atualizadoEm:agora });
    enfileirar('lembretes_manuais', 'update', { id:ed.id, titulo, texto, prazo:prazo || null, atualizado_em:agora });
    showToast('Lembrete atualizado.', { tipo:'ok' });
  }else{
    const l = { id:uuidv4(), projeto:(typeof configApp !== 'undefined' && configApp.projetoAtivo) || '', titulo, texto, prazo, fixado:false, feito:false, feitoPor:'', feitoEm:'', criadoPor:(typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : ''), ts:agora, atualizadoEm:agora };
    lembretesManuais.push(l); enfileirar('lembretes_manuais', 'insert', lmReg(l));
    showToast('Lembrete salvo.', { tipo:'ok' });
  }
  salvarLmLocal(); lmForm = null; renderLembManuais();
}
function alternarLembManual(id){
  const l = lembretesManuais.find(x=> x.id === id); if(!l) return;
  l.feito = !l.feito; l.feitoPor = l.feito ? (typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : '') : ''; l.feitoEm = l.feito ? new Date().toISOString() : ''; l.atualizadoEm = new Date().toISOString();
  enfileirar('lembretes_manuais', 'update', { id, feito:l.feito, feito_por:l.feitoPor || null, feito_em:l.feitoEm || null, atualizado_em:l.atualizadoEm });
  salvarLmLocal(); renderLembManuais();
}
function fixarLembManual(id){
  const l = lembretesManuais.find(x=> x.id === id); if(!l) return;
  l.fixado = !l.fixado; salvarLmLocal(); enfileirar('lembretes_manuais', 'update', { id, fixado:l.fixado }); renderLembManuais();
}
function removerLembManual(id){
  const l = lembretesManuais.find(x=> x.id === id); if(!l) return;
  lembretesManuais = lembretesManuais.filter(x=> x.id !== id); salvarLmLocal(); enfileirar('lembretes_manuais', 'delete', { id }); renderLembManuais();
  showToast(`Lembrete "${l.titulo.slice(0, 30)}" apagado.`, { acaoLabel:'Desfazer', onAcao:()=>{ lembretesManuais.push(l); salvarLmLocal(); enfileirar('lembretes_manuais', 'insert', lmReg(l)); renderLembManuais(); } });
}

// ---------- servidor ----------
async function carregarLembManuaisServidor(){
  if(!navigator.onLine || typeof buscarTudo !== 'function') return;
  if(falhasDeEnvio.size > 0 || debouncesPendentes.size > 0 || enviosEmAndamento > 0) return;
  try{
    const r = await buscarTudo('lembretes_manuais'); if(r.error) return;
    lembretesManuais = r.data.map(mapLm); salvarLmLocal();
    if(!lmForm) renderLembManuais();
  }catch(e){}
}
(function(){
  if(typeof atualizarDoServidor === 'function'){
    const orig = atualizarDoServidor;
    atualizarDoServidor = async function(){ const r = await orig.apply(this, arguments); carregarLembManuaisServidor(); return r; };
  }
  let t = null, canal = null;
  const agendar = ()=>{ clearTimeout(t); t = setTimeout(carregarLembManuaisServidor, 500); };
  setInterval(()=>{
    if(canal || typeof db.channel !== 'function' || typeof usuarioAtual === 'undefined' || !usuarioAtual) return;
    try{ canal = db.channel('lembretes_manuais').on('postgres_changes', { event:'*', schema:'public', table:'lembretes_manuais' }, agendar).subscribe(); }catch(e){ canal = null; }
  }, 4000);
  window.addEventListener('load', ()=>{ renderLembManuais(); carregarLembManuaisServidor(); });
  aoRenderizarTudo(()=>{ if(!lmForm) renderLembManuais(); });
  aoRenderizarChecklist(()=>{ if(!lmForm) renderLembManuais(); });
})();
