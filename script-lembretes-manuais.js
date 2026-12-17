// ---------- Início: cartão de Lembretes ligado à aba Lembretes (mesma lista, mesmos dados) ----------
// Mostra os pendentes da aba Lembretes (prioridade e prazo incluídos). Marcar como feito aqui marca lá, e o que for criado aqui aparece lá.
let lmVerFeitos = false;
const lmFmt = p => p ? p.slice(8, 10) + '/' + p.slice(5, 7) : '';
const lmPrioN = p => p === 'alta' ? 0 : p === 'baixa' ? 2 : 1;

function renderLembManuais(){
  const view = document.getElementById('view-home'); if(!view || typeof lembretes === 'undefined') return;
  let root = document.getElementById('lm-root');
  if(!root){ root = document.createElement('section'); root.id = 'lm-root'; root.className = 'home-card lm-root'; }
  if(root.parentNode !== view) view.insertBefore(root, view.firstChild);
  const e2 = escHtml, hoje = (typeof lemHoje === 'function' ? lemHoje() : '');
  const pend = lembretes.filter(l=> !l.feito).sort((a, b)=> lmPrioN(a.prioridade) - lmPrioN(b.prioridade) || ((a.prazo || '9999') < (b.prazo || '9999') ? -1 : (a.prazo || '9999') > (b.prazo || '9999') ? 1 : 0) || String(b.ts).localeCompare(String(a.ts)));
  const feitos = lembretes.filter(l=> l.feito).sort((a, b)=> String(b.feitoEm).localeCompare(String(a.feitoEm)));
  const item = l=>{
    const venc = !l.feito && l.prazo && l.prazo < hoje, hojeP = !l.feito && l.prazo === hoje;
    const tit = l.titulo || String(l.texto || '').split('\n')[0].slice(0, 120);
    return `<article class="lm-item ${l.feito ? 'feito' : ''}">
      <button type="button" class="lm-ck" onclick="alternarLembrete('${l.id}');renderLembManuais()" aria-label="${l.feito ? 'Reabrir lembrete' : 'Marcar como feito'}">${l.feito ? '✓' : ''}</button>
      <div class="lm-corpo" onclick="abrirLembreteNaAba('${l.id}')" title="abrir na aba Lembretes">
        <b>${e2(tit)}</b>
        ${l.prioridade === 'alta' && !l.feito ? '<span class="lm-prazo venc">alta</span>' : ''}
        ${l.prazo && !l.feito ? `<span class="lm-prazo ${venc ? 'venc' : hojeP ? 'hoje' : ''}">${venc ? 'venceu ' : hojeP ? 'hoje · ' : 'até '}${lmFmt(l.prazo)}</span>` : ''}
        ${l.realceId && typeof lemNomeRealce === 'function' ? `<span class="lm-prazo">🏗 ${e2(lemNomeRealce(l.realceId))}</span>` : ''}${l.alvoRotulo ? `<small>${e2(l.alvoRotulo)}</small>` : ''}
      </div></article>`;
  };
  root.innerHTML = `<div class="lm-cab"><h3>Lembretes <small>${pend.length ? pend.length + ' pendente' + (pend.length > 1 ? 's' : '') : 'nada pendente'}</small></h3><button type="button" class="ghost lm-novo" onclick="mostrarView('lembretes')">Abrir lista</button></div>
    <form class="lm-rapido" onsubmit="event.preventDefault();lmAdicionarRapido()"><input id="lm-novo-txt" type="text" maxlength="200" placeholder="＋ Novo lembrete (digite e aperte Enter)" autocomplete="off" aria-label="novo lembrete"></form>
    <div class="lm-lista">${pend.map(item).join('') || '<div class="lm-vazio">Nenhum lembrete pendente.</div>'}</div>
    ${feitos.length ? `<button type="button" class="ghost lm-feitos-btn" onclick="lmVerFeitos=!lmVerFeitos;renderLembManuais()">${lmVerFeitos ? 'Esconder feitos' : 'Ver feitos (' + feitos.length + ')'}</button>${lmVerFeitos ? '<div class="lm-lista">' + feitos.slice(0, 20).map(item).join('') + '</div>' : ''}` : ''}`;
}
function lmAdicionarRapido(){
  const i = document.getElementById('lm-novo-txt'); const t = (i && i.value || '').trim(); if(!t) return;
  adicionarLembrete(t, null, { titulo:t.slice(0, 200), realceId:(typeof anelAtivoId !== 'undefined' && anelAtivoId) || '' });
  showToast('Lembrete salvo.', { tipo:'ok' });
  renderLembManuais();
  const n = document.getElementById('lm-novo-txt'); if(n) n.focus();
}
function abrirLembreteNaAba(id){ mostrarView('lembretes'); if(typeof lemEditar === 'function') setTimeout(()=> lemEditar(id), 60); }
(function(){
  if(typeof renderLembretes === 'function'){
    const o = renderLembretes;
    renderLembretes = function(){ const r = o.apply(this, arguments); try{ renderLembManuais(); }catch(e){} return r; };
  }
  window.addEventListener('load', ()=> renderLembManuais());
  // o Início se redesenha por conta própria (troca de semana, mês, sincronização): se o cartão sumir, volta
  const vigiar = ()=>{
    const v = document.getElementById('view-home'); if(!v) return setTimeout(vigiar, 500);
    new MutationObserver(()=>{ const r = document.getElementById('lm-root'); if(!r || r.parentNode !== v) renderLembManuais(); }).observe(v, { childList:true });
  };
  vigiar();
  aoRenderizarTudo(()=>{ if(document.activeElement && document.activeElement.id === 'lm-novo-txt') return; renderLembManuais(); });
  aoRenderizarChecklist(()=>{ if(document.activeElement && document.activeElement.id === 'lm-novo-txt') return; renderLembManuais(); });
})();
