// Furo ainda sem nenhum dado lançado: a situação 'livre' é só o padrão do banco, não uma informação.
function semDados(f){ return f.situacao === 'livre' && !(Number(f.metragemReal) > 0); }
// ---------- Filtros + lista/histórico ----------
function render(){
  const anelAtivo = aneis.find(a=>a.id===anelAtivoId);
  const lequesDoAtivo = anelAtivo ? leques.filter(l=>l.anelId===anelAtivo.id) : [];
  const idsLequesAtivo = new Set(lequesDoAtivo.map(l=>l.id));
  const furosDoAtivo = furos.filter(f=>idsLequesAtivo.has(f.lequeId));

  const totalReal = furosDoAtivo.reduce((s,f)=>s+Number(f.metragemReal||0),0);
  const totalEsperada = furosDoAtivo.reduce((s,f)=>s+Number(f.metragemEsperada||0),0);
  const variacao = totalReal - totalEsperada;

  el('readout-label').textContent = anelAtivo ? `realce ativo: ${anelAtivo.nome}` : 'nenhum realce ativo';
  el('stat-leques').textContent = lequesDoAtivo.length;
  el('stat-furos').textContent = furosDoAtivo.length;
  el('stat-metros').textContent = fmt1(totalReal);
  el('stat-variacao').textContent = diffLabel(variacao);
  el('stat-var-wrap').className = variacao < 0 ? 'neg' : (variacao > 0 ? 'pos' : '');
  el('stat-alertas').textContent = furosDoAtivo.filter(f=>f.situacao!=='livre').length;

  const tipoFiltro = el('f-tipo').value;
  const situacaoFiltro = el('f-situacao').value;
  const busca = el('f-busca').value.trim().toUpperCase();

  const lista = el('lista');

  if(aneis.length === 0){
    lista.innerHTML = htmlEstadoVazio('Nenhum realce criado', 'Crie o primeiro realce para começar a registrar leques e furos.', 'Ir para Realce', "mostrarView('aneis')", 'realce');
    return;
  }

  if(!anelAtivo){
    lista.innerHTML = htmlEstadoVazio('Nenhum realce ativo', 'Escolha qual realce você está perfilando agora.', 'Escolher realce', "mostrarView('aneis')", 'realce');
    return;
  }

  const aneisParaMostrar = [anelAtivo];
  let algumConteudo = false;
  let html = '';

  aneisParaMostrar.forEach(a=>{
    let lequesDoAnel = leques.filter(l=>l.anelId===a.id);
    if(tipoFiltro) lequesDoAnel = lequesDoAnel.filter(l=>l.tipo===tipoFiltro);
    lequesDoAnel = [...lequesDoAnel].sort((x,y)=> lequeCode(x).localeCompare(lequeCode(y), undefined, {numeric:true}));

    const gruposHTML = lequesDoAnel.map(l=>{
      let furosDoLeque = furos.filter(f=>f.lequeId===l.id);
      furosDoLeque = [...furosDoLeque].sort((x,y)=> String(x.numero).localeCompare(String(y.numero), undefined, {numeric:true}));
      if(situacaoFiltro) furosDoLeque = furosDoLeque.filter(f=>f.situacao===situacaoFiltro);
      if(busca) furosDoLeque = furosDoLeque.filter(f=>furoCode(l,f).includes(busca) || lequeCode(l).includes(busca));

      const semFurosPorFiltro = furosDoLeque.length === 0 && (situacaoFiltro || busca);
      if(semFurosPorFiltro) return '';

      const totalRealL = furosDoLeque.reduce((s,f)=>s+Number(f.metragemReal||0),0);
      const totalEspL = furosDoLeque.reduce((s,f)=>s+Number(f.metragemEsperada||0),0);
      const varL = totalRealL - totalEspL;
      const alertasL = furosDoLeque.filter(f=>f.situacao!=='livre').length;

      const podeEditar = souDonoDoLeque(l);
      const todosFurosL = furos.filter(f=>f.lequeId===l.id);
      const nObsL = todosFurosL.filter(f=>f.situacao==='obstruido').length;
      // Sem metragem real lançada não é "fechado e ok": cinza se nenhum furo tem dados, amarelo se faltam alguns.
      const uteisL = todosFurosL.filter(f=>f.situacao!=='obstruido');
      const semRealL = uteisL.filter(f=>!(Number(f.metragemReal) > 0)).length;
      const estL = l.status === 'aberto' ? 'and' : (!todosFurosL.length ? 'ini'
        : (uteisL.length && semRealL === uteisL.length) ? 'ini'
        : semRealL > 0 ? 'and'
        : (obstrucaoAlta(nObsL, todosFurosL.length) ? 'obs' : 'ok'));
      const ROT_EST_P = { and:'aberto', ok:'fechado', obs:'fechado com obstruções', ini:todosFurosL.length ? 'sem metragens' : 'sem furos' };
      const ICO_EST_P = { and:'◐', ok:'✓', obs:'⚠', ini:'○' };
      const pctMetros = totalEspL > 0 ? Math.min(100, Math.round(totalRealL / totalEspL * 100)) : 0;

      const rows = furosDoLeque.map(f=>{
        const diff = Number(f.metragemReal||0) - Number(f.metragemEsperada||0);
        return `
        <tr>
          <td class="c-furo"><span class="status-dot ${semDados(f) ? 'pendente' : f.situacao}" onclick="ciclarSituacaoFuro('${f.id}')" title="clique pra mudar a situação"></span>${furoCode(l,f)}${f.precisaRefazer ? '<span class="badge-refazer" title="precisa ser refeito">refazer</span>' : ''}</td>
          <td class="c-esp" data-l="Esperada">${celulaMetragem(f, 'esp', podeEditar)}</td>
          <td class="c-real" data-l="Real">${celulaMetragem(f, 'real', podeEditar)}</td>
          <td class="diff c-var ${(Number(f.metragemEsperada) > 0 && Number(f.metragemReal) > 0) ? diffClass(diff) : ''}" data-l="Variação">${(Number(f.metragemEsperada) > 0 && Number(f.metragemReal) > 0) ? diffLabel(diff) : '—'}</td>
          <td class="c-sit">${semDados(f) ? '<span class="sit-chip sit-pendente"><i aria-hidden="true">○</i>Pendente</span>' : `<span class="sit-chip sit-${f.situacao}"><i aria-hidden="true">${{livre:'✓',obstruido:'⛔',varado:'◎'}[f.situacao]||'•'}</i>${situacaoLabel(f.situacao)}</span>`}</td>
          <td class="actions">
            <button class="icon icon-refazer ${f.precisaRefazer ? 'ativo' : ''}" onclick="toggleRefazerFuro('${f.id}')" title="${f.precisaRefazer ? 'desmarcar — já não precisa mais refazer' : 'marcar que precisa ser refeito'}"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg></button>
            <button class="icon icon-editar" onclick="editarFuro('${f.id}')" title="editar">✎</button>
            <button class="icon icon-remover so-gestor" onclick="removerFuro('${f.id}')" title="remover">✕</button>
          </td>
        </tr>
        ${f.observacao ? `
        <tr class="linha-obs">
          <td colspan="6">obs: ${escHtml(f.observacao)}</td>
        </tr>` : ''}`;
      }).join('');

      const colapsado = lequeColapsado(l);
      const selecionado = lequesSelecionados.has(l.id);

      return `
        <div class="leque-group ${l.status === 'aberto' ? 'aberto' : ''} ${selecionado ? 'selecionado' : ''}" data-leque-id="${l.id}" data-est="${estL}" title="Leque ${ROT_EST_P[estL]}">
          <div class="leque-head">
            <div class="leque-head-line1">
              <label class="leque-select-wrap" title="selecionar para exportação combinada">
                <input type="checkbox" class="leque-select" data-id="${l.id}" ${selecionado ? 'checked' : ''}>
              </label>
              <button class="icon toggle-leque" onclick="toggleLeque('${l.id}')" title="${colapsado ? 'expandir' : 'minimizar'}">${colapsado ? '▸' : '▾'}</button>
              <div class="fan">${fanSVG(furosDoLeque, l.orientacao)}</div>
              ${l.fotoUrl ? `<a href="${l.fotoUrl}" target="_blank" rel="noopener"><img class="foto-leque-mini" src="${l.fotoUrl}" alt="foto do leque ${lequeCode(l)}" title="ver foto em tamanho maior"></a>` : ''}
              <span class="code">${lequeCode(l)}</span>
              <span class="badge-tipo ${l.tipo}">${tipoLabel(l.tipo)}</span>
              <span class="badge-orientacao ${l.orientacao}" title="orientação do leque">${l.orientacao === 'descendente' ? '↓ Descendente' : '↑ Ascendente'}</span>
              <span class="status ${l.status}"><i class="lq-ico" data-est="${estL}" aria-hidden="true">${ICO_EST_P[estL]}</i>${l.status === 'aberto' ? 'aberto' : (estL === 'ini' && todosFurosL.length ? 'sem metragens' : estL === 'and' ? 'incompleto' : 'fechado')}</span>
              ${l.nome ? `<span class="hint">${escHtml(l.nome)}</span>` : ''}
            </div>
            <div class="leque-head-line2">
              <div class="stats">
                <div><b>${furosDoLeque.length}</b> furos</div>
                <div><b>${fmt1(totalEspL)}</b> m esp.</div>
                <div><b>${fmt1(totalRealL)}</b> m real</div>
                <div class="${varL < 0 ? 'neg' : (varL > 0 ? 'pos' : '')}"><b>${diffLabel(varL)}</b> var.</div>
                ${alertasL ? `<div><b>${alertasL}</b> alertas</div>` : ''}
                ${(()=>{ const sem = todosFurosL.filter(f=> f.situacao !== 'obstruido' && !(Number(f.metragemEsperada) > 0)).length; return sem ? `<div class="metr-falta"><b>${sem}</b> sem metragem</div>` : ''; })()}
              </div>
              ${totalEspL > 0 ? `<div class="lq-barra" title="${pctMetros}% da metragem esperada" role="img" aria-label="${pctMetros}% da metragem esperada"><i style="width:${pctMetros}%"></i></div>` : ''}
              <div class="leque-actions">
                <button class="icon icon-metragens" onclick="abrirPreencherMetragens('${l.id}')" title="preencher esperada e real de todos os furos">📏 Preencher metragens</button>
                ${podeEditar ? `<button class="icon icon-editar" onclick="editarLeque('${l.id}')" title="editar leque">✎ editar</button>` : ''}
                <button class="icon" onclick="exportarLequePDF('${l.id}')" title="exportar PDF deste leque sozinho">⬇ PDF</button>
                ${podeEditar ? `
                <div class="menu-mais-wrap">
                  <button class="icon" onclick="toggleMenuLeque(event, '${l.id}')" title="mais ações">⋮</button>
                  <div class="menu-mais" id="menu-mais-${l.id}">
                    <button onclick="selecionarFotoLeque('${l.id}')"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.5l2-3h7l2 3H21a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>${l.fotoUrl ? 'Trocar foto' : 'Adicionar foto'}</button>
                    ${l.fotoUrl ? `<button class="perigo" onclick="removerFotoLeque('${l.id}')"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>Remover foto</button>` : ''}
                    ${l.status === 'fechado' ? `<button onclick="reabrirLeque('${l.id}')"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>Reabrir leque</button>` : ''}
                    <button class="perigo so-gestor" onclick="removerLeque('${l.id}')">✕ Remover leque</button>
                  </div>
                </div>` : ''}
              </div>
            </div>
          </div>
          ${colapsado ? '' : (furosDoLeque.length ? `
<div class="tabela-wrap">
<table>
            <thead><tr><th>Furo</th><th>Esperada</th><th>Real</th><th>Variação</th><th>Situação</th><th></th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div> ` : `<div class="sem-furos">Nenhum furo registrado neste leque ainda.</div>`)}
        </div>
      `;
    }).join('');

    if(gruposHTML.trim()){
      algumConteudo = true;
      html += `
        <div class="anel-section">
          <div class="anel-section-head"><b>${escHtml(a.nome)}</b></div>
          <div class="ck-legenda" aria-label="legenda dos estados dos leques"><span><i class="and">◐</i>Aberto</span><span><i class="ok">✓</i>Fechado</span><span><i class="obs">⚠</i>Fechado c/ obstruções</span><span><i class="ini">○</i>Sem furos ou metragens</span></div>
          ${gruposHTML}
        </div>
      `;
    }
  });

  lista.innerHTML = algumConteudo ? html : htmlEstadoVazio('Nada com esses filtros', 'Nenhum registro bate com o filtro atual. Limpe os filtros para ver tudo.', '', '', 'busca');
  aplicarEntradaCards();
}

function renderAll(){
  const r = renderAllBase();
  rodarGanchosRender(ganchosRender.tudo);
  return r;
}
function renderAllBase(){
  renderAneisMenu();
  renderBreadcrumb();
  renderPainelTrabalho();
  render();
  renderExportBar();
  renderChecklist();
  renderAvisoRefazer();
  preencherSelectsDeProjeto();
  renderInfografico();
  renderComunicados();
  renderEquipesConfig();
}

['f-tipo','f-situacao','f-busca'].forEach(id=> el(id).addEventListener('input', render));

// Filtros da lista: no celular ficam recolhidos atrás do botão "Filtros", que mostra quantos
// estão ativos; no computador ficam sempre à vista.
function atualizarContadorFiltros(){
  const n = ['f-tipo','f-situacao','f-busca'].filter(id=> el(id) && el(id).value.trim() !== '').length;
  const b = el('filtros-ativos'); if(!b) return;
  b.textContent = String(n); b.hidden = n === 0;
}
['f-tipo','f-situacao','f-busca'].forEach(id=>{ const c = el(id); if(c){ c.addEventListener('input', atualizarContadorFiltros); c.addEventListener('change', atualizarContadorFiltros); } });
el('btn-filtros').addEventListener('click', ()=>{
  const f = document.querySelector('.filters'); const aberto = f.classList.toggle('aberto');
  el('btn-filtros').setAttribute('aria-expanded', String(aberto));
});
atualizarContadorFiltros();

// PDF do realce ativo, a partir da mesma lista que a pessoa está vendo: respeita tipo de leque,
// situação do furo e busca. Cada leque entra inteiro, com os furos e os subtotais.
el('btn-pdf-lista').addEventListener('click', async ()=>{
  const anelAtivo = aneis.find(a=>a.id===anelAtivoId);
  if(!anelAtivo){ showToast('Selecione um realce ativo primeiro.'); return; }
  const tipoFiltro = el('f-tipo').value, situacaoFiltro = el('f-situacao').value, busca = el('f-busca').value.trim().toUpperCase();
  let doAnel = leques.filter(l=>l.anelId===anelAtivo.id);
  if(tipoFiltro) doAnel = doAnel.filter(l=>l.tipo===tipoFiltro);
  const ids = doAnel.filter(l=>{
    let fl = furos.filter(f=>f.lequeId===l.id);
    if(situacaoFiltro) fl = fl.filter(f=>f.situacao===situacaoFiltro);
    if(busca) fl = fl.filter(f=>furoCode(l,f).includes(busca) || lequeCode(l).includes(busca));
    return fl.length > 0;
  }).map(l=>l.id);
  if(ids.length === 0){ showToast('Nenhum leque pra exportar com esse filtro.'); return; }
  const btn = el('btn-pdf-lista'); const txt = btn.textContent;
  btn.disabled = true; btn.textContent = 'Gerando PDF...';
  try{ await exportarLequesPDF(ids, { baixar:true }); }
  catch(e){ showToast('Não foi possível gerar o PDF: ' + (e && e.message ? e.message : 'erro desconhecido')); }
  finally{ btn.disabled = false; btn.textContent = txt; }
});

el('btn-csv').addEventListener('click', ()=>{
  const anelAtivo = aneis.find(a=>a.id===anelAtivoId);
  if(!anelAtivo){ showToast('Selecione um realce ativo primeiro.'); return; }

  // Replica exatamente o mesmo filtro que a tela usa (tipo de leque, situacao do
  // furo, busca) -- pra exportar sempre o que a pessoa esta vendo, nao o app inteiro.
  const tipoFiltro = el('f-tipo').value;
  const situacaoFiltro = el('f-situacao').value;
  const busca = el('f-busca').value.trim().toUpperCase();

  let lequesDoAnel = leques.filter(l=>l.anelId===anelAtivo.id);
  if(tipoFiltro) lequesDoAnel = lequesDoAnel.filter(l=>l.tipo===tipoFiltro);

  const furosParaExportar = [];
  lequesDoAnel.forEach(l=>{
    let furosDoLeque = furos.filter(f=>f.lequeId===l.id);
    if(situacaoFiltro) furosDoLeque = furosDoLeque.filter(f=>f.situacao===situacaoFiltro);
    if(busca) furosDoLeque = furosDoLeque.filter(f=>furoCode(l,f).includes(busca) || lequeCode(l).includes(busca));
    furosDoLeque.forEach(f=> furosParaExportar.push({ f, l }));
  });

  if(furosParaExportar.length === 0){ showToast('Nenhum furo pra exportar com esse filtro.'); return; }

  const header = 'realce,codigo_furo,tipo,metragem_esperada,metragem_real,diferenca,situacao,timestamp\n';
  const rows = furosParaExportar.map(({ f, l })=>{
    const diff = Number(f.metragemReal||0) - Number(f.metragemEsperada||0);
    return [anelAtivo.nome||'', furoCode(l,f), l.tipo||'', f.metragemEsperada, f.metragemReal, fmt1(diff), f.situacao, f.ts].join(',');
  }).join('\n');
  const blob = new Blob([header+rows], {type:'text/csv'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `perfilagem-furos-${anelAtivo.nome.replace(/[^a-zA-Z0-9_-]+/g,'_')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`${furosParaExportar.length} furo(s) exportado(s) para CSV.`);
});

el('lista').addEventListener('change', (e)=>{
  const chk = e.target.closest('.leque-select');
  if(!chk) return;
  toggleSelecaoLeque(chk.dataset.id, chk.checked);
});
el('btn-limpar-selecao').addEventListener('click', limparSelecaoLeques);
el('btn-exportar-selecionados').addEventListener('click', ()=>{
  exportarLequesPDF(Array.from(lequesSelecionados));
});
el('btn-baixar-selecionados').addEventListener('click', ()=>{
  exportarLequesPDF(Array.from(lequesSelecionados), { baixar:true });
});
// ---------- Barra de abas: troca entre as "páginas" do app ----------
const VIEWS_SECUNDARIAS = ['infografico','config','tecnico','notas','lembretes','bocas','dmcomp'];
const ORDEM_VIEWS = ['home','aneis','checklist','bocas','dmcomp','perfilagem','notas','lembretes','collar','infografico','tecnico','config'];
const posicaoRolagemView = {};
function mostrarView(viewId){
  const viewAnterior = document.body.dataset.view;
  if(viewAnterior && viewAnterior !== viewId) posicaoRolagemView[viewAnterior] = window.scrollY;
  document.body.dataset.view = viewId; // CSS usa isto pra mostrar contadores/trilha só onde fazem sentido
  if(typeof salvarUltimo === 'function') salvarUltimo({ view: viewId });
  document.querySelectorAll('.view').forEach(v=> v.classList.toggle('active', v.id === 'view-'+viewId));
  document.querySelectorAll('.tab-item').forEach(b=> b.classList.toggle('active', b.dataset.view === viewId));
  const abaMais = document.getElementById('tab-mais');
  if(abaMais) abaMais.classList.toggle('active', VIEWS_SECUNDARIAS.includes(viewId));
  document.querySelectorAll('#tab-mais-sheet .sheet-item').forEach(b=> b.classList.toggle('active', b.dataset.view === viewId));
  fecharSheetMais();
  // O infográfico não recalcula sozinho a cada marcação no checklist (só
  // renderChecklist roda nesse caso) — então garante dado fresco toda vez
  // que a aba é aberta de verdade.
  if(viewId === 'infografico') renderInfografico();
  if(viewId === 'perfilagem' && typeof puxarDoChecklist === 'function') setTimeout(()=>puxarDoChecklist(true), 200);
  if(viewId === 'tecnico' && typeof atualizarAvatarEMeuDia === 'function') atualizarAvatarEMeuDia();
  atualizarWakeLock();
  if(viewAnterior && viewAnterior !== viewId){
    const novo = document.getElementById('view-' + viewId);
    const dir = ORDEM_VIEWS.indexOf(viewId) >= ORDEM_VIEWS.indexOf(viewAnterior) ? 1 : -1;
    window.scrollTo(0, posicaoRolagemView[viewId] || 0);
    try{
      if(novo && novo.animate && !semMovimento()) novo.animate([{ opacity:0, transform:`translateX(${28*dir}px)` }, { opacity:1, transform:'none' }], { duration:230, easing:'cubic-bezier(.2,.7,.2,1)' });
    }catch(e){}
  }
  if(viewId === 'checklist' || viewId === 'infografico') requestAnimationFrame(()=> animarEntradaDaAba(viewId));
  if(viewId === 'aneis' && anelFxPendente.size){
    const ids = [...anelFxPendente]; anelFxPendente.clear();
    requestAnimationFrame(()=> ids.forEach(id=> brilharBorda(document.querySelector(`.anel-row[data-anel-id="${id}"]`), false)));
  }
}

document.querySelectorAll('.tab-item[data-view]').forEach(btn=>{
  btn.addEventListener('click', ()=> mostrarView(btn.dataset.view));
});

// "Mais": no celular a barra de baixo mostra só as abas principais; Histórico,
// Config e Técnico ficam num painel que abre acima da barra.
function fecharSheetMais(){
  const sheet = document.getElementById('tab-mais-sheet');
  const btn = document.getElementById('tab-mais');
  if(sheet) sheet.classList.remove('open');
  if(btn) btn.setAttribute('aria-expanded', 'false');
}
(function montarSheetMais(){
  const sheet = document.getElementById('tab-mais-sheet');
  const btn = document.getElementById('tab-mais');
  if(!sheet || !btn) return;
  document.querySelectorAll('.tab-item.tab-secundaria').forEach(orig=>{
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'sheet-item';
    item.dataset.view = orig.dataset.view;
    if(orig.classList.contains('so-gestor')) item.classList.add('so-gestor');
    item.setAttribute('role', 'menuitem');
    item.innerHTML = orig.querySelector('.tab-icon').innerHTML + '<span>' + orig.querySelector('.tab-label').textContent + '</span>';
    item.addEventListener('click', ()=> mostrarView(item.dataset.view));
    sheet.appendChild(item);
  });
  btn.addEventListener('click', (e)=>{
    e.stopPropagation();
    const abrir = !sheet.classList.contains('open');
    sheet.classList.toggle('open', abrir);
    btn.setAttribute('aria-expanded', abrir ? 'true' : 'false');
  });
  document.addEventListener('click', (e)=>{ if(!sheet.contains(e.target) && e.target !== btn && !btn.contains(e.target)) fecharSheetMais(); });
})();
document.body.dataset.view = 'perfilagem';

// O rótulo do usuário fica escondido no cabeçalho do celular; espelha no menu ⋮.
(function espelharUsuarioNoMenu(){
  const origem = document.getElementById('usuario-logado-label');
  const destino = document.getElementById('menu-usuario-info');
  if(!origem || !destino) return;
  const copiar = ()=>{ destino.textContent = origem.textContent; };
  new MutationObserver(copiar).observe(origem, { childList:true, characterData:true, subtree:true });
  copiar();
})();

// ---------- Infográfico ----------
// Data local (sem hora) no formato AAAA-MM-DD, usada pra agrupar por dia
// sem se preocupar com fuso — só compara a data "no relógio da pessoa".
function chaveDia(dataIso){
  const d = new Date(dataIso);
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
function inicioDaSemana(base){
  const d = new Date(base);
  const diaSemana = d.getDay(); // 0=domingo
  const deslocamento = diaSemana === 0 ? 6 : diaSemana - 1; // volta até a segunda-feira
  d.setDate(d.getDate() - deslocamento);
  d.setHours(0,0,0,0);
  return d;
}

function calcularEstatisticasInfografico(){
  const furos = checklistFurosNoEscopoAtual();
  const agora = new Date();
  const hojeChave = chaveDia(agora);
  const inicioSemana = inicioDaSemana(agora);
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);

  let metrosHoje = 0, metrosSemana = 0, metrosMes = 0, metrosSemanaAnt = 0;
  let furosTopoHoje = 0, furosTopoSemana = 0, furosTopoMes = 0, furosTopoSemanaAnt = 0;
  const porDia = {}; // chaveDia -> soma de metros perfilados
  const porDiaEq = {}; // chaveDia -> { equipeId: metros } (para o gráfico empilhado por equipe)
  const porDiaPerf = {}; // chaveDia -> furos perfilados no checklist
  const porDiaTopo = {}; // chaveDia -> contagem de furos topografados (não metros)
  const porDiaAz = {}; // chaveDia -> furos azimutados
  let perfHoje=0, perfSemana=0, perfSemanaAnt=0, perfMes=0, azHoje=0, azSemana=0, azSemanaAnt=0, azMes=0;

  const iniSemanaISO = dataISOLocal(inicioSemana), iniMesISO = dataISOLocal(inicioMes);
  const inicioSemanaAnt = new Date(inicioSemana); inicioSemanaAnt.setDate(inicioSemanaAnt.getDate() - 7);
  const iniSemanaAntISO = dataISOLocal(inicioSemanaAnt);
  const somaMetros = (chave, metros)=>{
    porDia[chave] = (porDia[chave] || 0) + metros;
    if(chave === hojeChave) metrosHoje += metros;
    if(chave >= iniSemanaISO) metrosSemana += metros;
    else if(chave >= iniSemanaAntISO) metrosSemanaAnt += metros;
    if(chave >= iniMesISO) metrosMes += metros;
  };
  // 1) Metros lançados pelas equipes (cada lançamento tem data) — é o que entra no gráfico diário.
  const idsEquipesEscopo = new Set((configApp.projetoAtivo ? equipes.filter(e=>e.projeto === configApp.projetoAtivo) : equipes).map(e=>e.id));
  lancamentosEfetivos().forEach(l=>{ if(idsEquipesEscopo.has(l.equipeId) && l.metros){ somaMetros(l.data, l.metros); const pe = (porDiaEq[l.data] = porDiaEq[l.data] || {}); pe[l.equipeId] = (pe[l.equipeId] || 0) + l.metros; } });
  // Topografia lançada pelas equipes (pontos por dia) entra junto com os furos marcados no checklist
  // — antes só o checklist contava, e o gráfico ficava parado quando a equipe lançava só o total do dia.
  // Topografia: a equipe lança "pontos do dia" e o checklist tem os furos marcados — são o MESMO trabalho
  // visto de dois lados. Somar os dois contava cada furo duas vezes. Por dia vale o MAIOR dos dois.
  const topoChecklist = {}; // pontos topografados: só as marcações do checklist
  furos.forEach(f=>{
    if(f.perfilado && f.perfiladoEm){ const cp = chaveDia(f.perfiladoEm); porDiaPerf[cp] = (porDiaPerf[cp] || 0) + 1;
      if(cp === hojeChave) perfHoje++; if(cp >= iniSemanaISO) perfSemana++; else if(cp >= iniSemanaAntISO) perfSemanaAnt++; if(cp >= iniMesISO) perfMes++; }
    if(typeof furoTemAzimute === 'function' && furoTemAzimute(f) && f.azimuteEm){ const ca = chaveDia(f.azimuteEm); porDiaAz[ca] = (porDiaAz[ca] || 0) + 1;
      if(ca === hojeChave) azHoje++; if(ca >= iniSemanaISO) azSemana++; else if(ca >= iniSemanaAntISO) azSemanaAnt++; if(ca >= iniMesISO) azMes++; }
    // Só conta o furo que continua topografado (marcação desfeita não entra).
    if(f.topografado && f.topografadoEm){ const ct = chaveDia(f.topografadoEm); topoChecklist[ct] = (topoChecklist[ct] || 0) + 1; }
  });
  Object.keys(topoChecklist).forEach(chave=>{
    const n = topoChecklist[chave];
    porDiaTopo[chave] = n;
    if(chave === hojeChave) furosTopoHoje += n;
    if(chave >= iniSemanaISO) furosTopoSemana += n;
    else if(chave >= iniSemanaAntISO) furosTopoSemanaAnt += n;
    if(chave >= iniMesISO) furosTopoMes += n;
  });

  // Últimos 14 dias, do mais antigo pro mais recente, pro gráfico.
  const serieDiaria = [];
  for(let i = 13; i >= 0; i--){
    const d = new Date(agora);
    d.setDate(d.getDate() - i);
    const chave = chaveDia(d);
    const dadosDia = { metros: porDia[chave] || 0, furosTopo: porDiaTopo[chave] || 0, furosPerf: porDiaPerf[chave] || 0, furosAz: porDiaAz[chave] || 0, porEq: porDiaEq[chave] || {} };
    serieDiaria.push(Object.assign({
      dia: String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0'),
      // Domingo é sempre folga (faixa listrada). Se mesmo assim houver produção, o ponto aparece por cima da faixa.
      folga: d.getDay() === 0,
      folgaVazia: d.getDay() === 0 && !dadosDia.metros && !dadosDia.furosTopo && !dadosDia.furosPerf
    }, dadosDia));
  }

  const totalFuros = furos.length;
  const totalPerfilados = furos.filter(f=>f.perfilado).length;
  const totalTopografados = furos.filter(f=>f.topografado).length;
  const totalAzimutados = furos.filter(f=>typeof furoTemAzimute === 'function' && furoTemAzimute(f)).length;

  return {
    metrosHoje, metrosSemana, metrosMes, metrosSemanaAnt,
    furosTopoHoje, furosTopoSemana, furosTopoMes, furosTopoSemanaAnt,
    perfHoje, perfSemana, perfSemanaAnt, perfMes, azHoje, azSemana, azSemanaAnt, azMes, totalAzimutados,
    serieDiaria, totalFuros, totalPerfilados, totalTopografados, geral: progressoGeralFuros(furos)
  };
}

// Desenha um gráfico de área+linha genérico dentro de um <svg> — reaproveitado
// pros dois gráficos do infográfico (metros perfilados e furos topografados),
// que têm unidades diferentes e por isso não podem dividir o mesmo eixo.
function desenharGraficoAreaInfografico(idSvg, idEixoX, serie, chaveValor, corVar, meta){
  const svg = el(idSvg);
  if(!svg) return;
  // Usa a largura real do gráfico na tela (sem esticar), pra textos e círculos não distorcerem.
  const w = Math.max(280, Math.round(svg.getBoundingClientRect().width) || 900), h = 170, pad = 18, topo = 22;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  // Domingo (folga) sem valor NESTE gráfico: fica fora da linha, que passa direto de sábado a segunda.
  const vazia = d => !!d.folga && !d[chaveValor];
  const maxSerie = Math.max(1, ...serie.map(d=>d[chaveValor]));
  const max = Math.max(maxSerie, meta || 0) * 1.1;
  const passoX = (w - pad*2) / (serie.length - 1);
  const yDe = v => h - pad - ((v / max) * (h - pad - topo));
  const pontos = serie.map((d,i)=> [pad + i * passoX, yDe(d[chaveValor])]);
  // Dias de folga ficam fora da linha: ela liga o último dia trabalhado ao próximo, sem cair a zero.
  const iTrab = serie.map((d,i)=> vazia(d) ? -1 : i).filter(i=> i >= 0);
  const pTrab = iTrab.map(i=> pontos[i]);
  const linhaPath = pTrab.length ? pTrab.map((p,i)=> (i===0?'M':'L') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') : '';
  const areaPath = pTrab.length ? linhaPath + ` L${pTrab[pTrab.length-1][0]},${h-pad} L${pTrab[0][0]},${h-pad} Z` : '';
  const idHach = 'hach-' + idSvg;
  const faixasFolga = serie.map((d,i)=> !d.folga ? '' :
    `<rect x="${(pontos[i][0] - passoX/2).toFixed(1)}" y="${topo - 8}" width="${passoX.toFixed(1)}" height="${h - pad - topo + 8}" class="info-folga" style="fill:url(#${idHach});"/>`
    + `<text x="${pontos[i][0].toFixed(1)}" y="${topo + 6}" text-anchor="middle" style="fill:#8a94a6; font-size:11px; font-weight:700; font-family:var(--mono);">folga</text>`).join('');
  const idGrad = 'grad-' + idSvg;
  const fmtV = v => chaveValor === 'metros' ? (Math.round(v*10)/10).toString().replace('.', ',') : String(v);

  let svgHTML = `
    <defs>
      <linearGradient id="${idGrad}" x1="0" y1="0" x2="0" y2="1">
        <stop data-exp="stop" offset="0%" style="stop-color:${corVar}; stop-opacity:0.35;"/>
        <stop data-exp="stop" offset="100%" style="stop-color:${corVar}; stop-opacity:0;"/>
      </linearGradient>
      <pattern id="${idHach}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" style="stroke:#8a94a6; stroke-opacity:.35; stroke-width:2px;"/></pattern>
    </defs>
    ${faixasFolga}
    <path class="info-area" d="${areaPath}" style="fill:url(#${idGrad});"/>
    <path data-exp="linha" d="${linhaPath}" style="fill:none; stroke:${corVar}; stroke-width:2.5px; stroke-linecap:round; stroke-linejoin:round;"/>
  `;
  // Linha de meta tracejada (só quando existe meta)
  if(meta && meta > 0){
    const ym = yDe(meta);
    svgHTML += `<line data-exp="meta" x1="${pad}" x2="${w-pad}" y1="${ym}" y2="${ym}" style="stroke:var(--muted); stroke-width:1.5px; stroke-dasharray:6 5;"/>`
      + `<text data-exp="meta" x="${pad+2}" y="${ym-5}" style="fill:var(--muted); font-size:12px; font-family:var(--mono);">meta/dia ${fmtV(meta)}</text>`;
  }
  // Folga no fim da série (ex.: hoje é domingo): traço tracejado do último dia trabalhado até o zero da folga.
  if(pTrab.length && iTrab[iTrab.length-1] < serie.length - 1){
    const ult = pTrab[pTrab.length-1];
    let d = `M${ult[0].toFixed(1)},${ult[1].toFixed(1)}`;
    for(let i = iTrab[iTrab.length-1] + 1; i < serie.length; i++) d += ` L${pontos[i][0].toFixed(1)},${(h-pad).toFixed(1)}`;
    svgHTML += `<path data-exp="meta" d="${d}" fill="none" style="stroke:${corVar}; stroke-width:2px; stroke-dasharray:4 4; opacity:.7;"/>`;
  }
  pontos.forEach((p,i)=>{
    if(vazia(serie[i])){
      // O dia de folga não some do gráfico: um anel tracejado marca o dia em cima da linha que passa por ele.
      let a = i - 1, b = i + 1;
      while(a >= 0 && vazia(serie[a])) a--;
      while(b < serie.length && vazia(serie[b])) b++;
      const ya = a >= 0 ? pontos[a][1] : (b < serie.length ? pontos[b][1] : p[1]);
      const yb = b < serie.length ? pontos[b][1] : ya;
      const y = (a >= 0 && b < serie.length) ? ya + (yb - ya) * ((i - a) / (b - a)) : (h - pad); // na ponta (ex.: hoje é domingo) o anel fica no zero
      svgHTML += `<circle cx="${p[0]}" cy="${y.toFixed(1)}" r="4.5" style="fill:var(--surface); stroke:#a9b3c6; stroke-width:2px; stroke-dasharray:2.5 2;"/>`;
      return;
    }
    const ultimo = i === pontos.length - 1;
    svgHTML += `<circle data-exp="${ultimo?'ponto-ultimo':'ponto'}"${i === iTrab[iTrab.length-1] ? ' class="info-ultimo"' : ''} cx="${p[0]}" cy="${p[1]}" r="${ultimo?5:3}" style="fill:${ultimo?corVar:'var(--surface)'}; stroke:${corVar}; stroke-width:2px;"/>`;
  });
  // Efeitos contínuos (só na tela; saem da imagem exportada): cometa correndo pela linha e anel pulsando no último ponto.
  if(linhaPath){
    svgHTML += `<path data-pulso class="info-cometa" pathLength="100" d="${linhaPath}" style="fill:none; stroke:#fff; stroke-width:3px; stroke-linecap:round; pointer-events:none;"/>`;
    const up = pTrab[pTrab.length-1];
    if(true) svgHTML += `<circle data-pulso class="info-pulso" cx="${up[0].toFixed(1)}" cy="${up[1].toFixed(1)}" r="10" style="fill:${corVar}; stroke:none; pointer-events:none;"/>`;
  }
  // Valores marcados: o maior e o último dia (quando maiores que zero)
  const iMax = serie.reduce((b,d,i)=> d[chaveValor] > serie[b][chaveValor] ? i : b, 0);
  const marcar = new Set([serie.length - 1]); if(serie[iMax][chaveValor] > 0) marcar.add(iMax);
  marcar.forEach(i=>{
    const v = serie[i][chaveValor]; if(!v || vazia(serie[i])) return;
    const x = Math.min(w - pad - 4, Math.max(pad + 4, pontos[i][0]));
    const ancora = x > w - 40 ? 'end' : (x < 40 ? 'start' : 'middle');
    svgHTML += `<text data-exp="valor" x="${ancora==='end' ? pontos[i][0]+4 : x}" y="${pontos[i][1]-9}" text-anchor="${ancora}" style="fill:var(--text); font-size:13px; font-weight:700; font-family:var(--mono);">${fmtV(v)}</text>`;
  });
  svg.innerHTML = svgHTML;
  svg.dataset.corExport = corVar === 'var(--amber)' ? '#ff431d' : '#2f6690'; // cor da série na imagem (tema claro)

  const eixoX = el(idEixoX);
  if(eixoX){
    // Um rótulo a cada 2 dias, contando de trás pra frente: o último dia (hoje)
    // sempre aparece. Cada rótulo mostra o valor do dia em cima da data.
    // Todos os dias aparecem. Para caber, o rótulo é só o dia (DD); a data completa (DD/MM) vai no primeiro
    // dia e na virada do mês. Os valores do eixo são arredondados (o valor exato está nos pontos marcados).
    const fmtEixo = v => chaveValor === 'metros' ? String(Math.round(v)) : String(v);
    eixoX.innerHTML = serie.map((d,i)=>{
      const [dd, mm] = d.dia.split('/');
      const completo = false;
      return `<span class="todos${d.folga ? ' folga' : ''}"><b>${vazia(d) ? '–' : (d[chaveValor] ? fmtEixo(d[chaveValor]) : '·')}</b>${completo ? dd + '/' + mm : dd}</span>`;
    }).join('');
  }
}

// ---------- Equipes por projeto ----------
// Cada projeto tem as suas equipes (nome + integrantes), cadastradas pelo próprio
// app. A produtividade é lançada por equipe, então fica separada por projeto.
// Escopo "sem projeto" (nenhum projeto ativo) = chave '' — vale como um grupo "Geral".
const EQUIPES_LOCAL_KEY = 'perfilagem-equipes-v1';
const PRODUTIVIDADE_LOCAL_KEY = 'perfilagem-lancamentos-produtividade-v3';
let equipes = [];               // { id, projeto, nome, integrantes, ordem }
let lancamentosProd = [];  // { id, equipeId, data (AAAA-MM-DD), metros, pontos } — cada lançamento do turno, com data
let infoSemanaOffset = 0;       // 0 = semana atual, -1 = semana passada...

function mapEquipe(row){ return { id: row.id, projeto: row.projeto || '', nome: row.nome, integrantes: row.integrantes || '', ordem: row.ordem != null ? Number(row.ordem) : 0, metaSemanal: row.meta_semanal_metros != null ? Number(row.meta_semanal_metros) : null, metaMensal: row.meta_mensal_metros != null ? Number(row.meta_mensal_metros) : null }; }
function mapLancamento(row){ return { id: row.id, equipeId: row.equipe_id, data: String(row.data).slice(0,10), metros: Number(row.metros || 0), pontos: Number(row.pontos || 0) }; }
function carregarEquipesLocal(){
  try{ equipes = JSON.parse(localStorage.getItem(EQUIPES_LOCAL_KEY) || '[]'); }catch(e){ equipes = []; }
  try{ lancamentosProd = JSON.parse(localStorage.getItem(PRODUTIVIDADE_LOCAL_KEY) || '[]'); }catch(e){ lancamentosProd = []; }
}
function salvarEquipesLocal(){
  try{ localStorage.setItem(EQUIPES_LOCAL_KEY, JSON.stringify(equipes)); }catch(e){}
}
function salvarProdutividadeLocal(){
  try{ localStorage.setItem(PRODUTIVIDADE_LOCAL_KEY, JSON.stringify(lancamentosProd)); }catch(e){}
}
carregarEquipesLocal();

function projetoDoEscopo(){ return configApp.projetoAtivo || ''; }
function equipesDoProjeto(projeto){
  const p = projeto == null ? projetoDoEscopo() : projeto;
  return equipes.filter(e=> e.projeto === p).sort((x,y)=> (x.ordem - y.ordem) || x.nome.localeCompare(y.nome, 'pt-BR'));
}
function nomeEscopoEquipes(){ return projetoDoEscopo() || 'Geral (sem projeto)'; }
// Estado vazio com ícone e botão de ação (em vez de só um texto cinza solto).
const ILUSTRA_VAZIO = {
  realce: '<svg class="ilustra-vazio" viewBox="0 0 120 80" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 72V34C8 16 30 6 60 6s52 10 52 28v38"/><path d="M24 72V38c0-11 15-18 36-18s36 7 36 18v34" stroke-opacity=".55"/><path d="M42 72V44c0-6 8-10 18-10s18 4 18 10v28" stroke-opacity=".35"/><path d="M4 72h112"/><circle cx="60" cy="58" r="4" class="ponto"/></svg>',
  leque: '<svg class="ilustra-vazio" viewBox="0 0 120 80" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M60 72 14 18M60 72 34 10M60 72 60 6M60 72 86 10M60 72 106 18" stroke-opacity=".6"/><circle cx="14" cy="18" r="3.5" class="ponto"/><circle cx="34" cy="10" r="3.5" class="ponto"/><circle cx="60" cy="6" r="3.5" class="ponto"/><circle cx="86" cy="10" r="3.5" class="ponto"/><circle cx="106" cy="18" r="3.5" class="ponto"/><path d="M44 74h32"/></svg>',
  lista: '<svg class="ilustra-vazio" viewBox="0 0 120 80" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="30" y="6" width="60" height="68" rx="6"/><path d="M42 24h8M58 24h22M42 40h8M58 40h22M42 56h8M58 56h14" stroke-opacity=".6"/><path d="m41 24 2 2 4-4" class="ponto"/></svg>',
  busca: '<svg class="ilustra-vazio" viewBox="0 0 120 80" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="54" cy="36" r="22"/><path d="m71 53 24 20"/><path d="M44 36h20" stroke-opacity=".6"/></svg>'
};
// Estado vazio ilustrado, com texto e botão de ação (em vez de só um texto cinza solto).
function htmlEstadoVazio(titulo, texto, rotuloBotao, acaoJs, ilustracao){
  return `<div class="estado-vazio">${ILUSTRA_VAZIO[ilustracao || 'realce']}
    <strong>${titulo}</strong><span>${texto}</span>${rotuloBotao ? `<button type="button" onclick="${acaoJs}">${rotuloBotao}</button>` : ''}</div>`;
}
function escHtml(t){ return String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

// Cartão "Equipes" na aba Config: lista as equipes do projeto ativo; gestor edita, cadastra ou copia as do Geral.
function renderEquipesConfig(){
  const box = el('equipes-config'); if(!box) return;
  const proj = projetoDoEscopo(), lista = equipesDoProjeto(proj), geral = proj ? equipesDoProjeto('') : [];
  const gestor = typeof ehGestor === 'function' && ehGestor();
  const nomeProj = escHtml(nomeEscopoEquipes());
  box.innerHTML = `<p class="hint" style="margin:0 0 8px">Equipes do projeto <b>${nomeProj}</b>. Ao marcar perfilado/topografado no checklist, a equipe escolhida fica registrada em cada furo (base da produção por equipe).</p>`
    + (lista.length ? `<ul class="eq-cfg-lista" style="list-style:none;padding:0;margin:0 0 10px">${lista.map(e=>`<li style="padding:8px 0;border-top:1px solid var(--line,#e0e0e7)"><b>${escHtml(e.nome)}</b>${e.integrantes ? ' · <span class="hint">' + escHtml(e.integrantes) + '</span>' : ''}${e.metaSemanal > 0 ? ' · <span class="hint">meta ' + String(e.metaSemanal).replace('.', ',') + ' m/sem</span>' : ''}</li>`).join('')}</ul>`
      : `<p class="hint" style="margin:0 0 10px">Nenhuma equipe cadastrada neste projeto ainda.</p>`)
    + (gestor ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="steel" onclick="abrirModalEquipes()">${lista.length ? 'Editar equipes' : '+ Cadastrar equipes'}</button>${!lista.length && geral.length ? `<button type="button" class="ghost" onclick="copiarEquipesDoGeral()">Copiar as ${geral.length} equipes do Geral</button>` : ''}</div>` : `<p class="hint">Só o gestor cadastra ou edita equipes.</p>`);
}
function copiarEquipesDoGeral(){
  if(!exigirGestor('copiar equipes')) return;
  const proj = projetoDoEscopo(); if(!proj || equipesDoProjeto(proj).length) return;
  const geral = equipesDoProjeto('');
  geral.forEach(g=>{ const e = criarEquipe(proj, g.nome, g.integrantes); });
  salvarEquipesLocal(); renderAll();
  showToast(`${geral.length} equipes copiadas para ${proj}.`, { tipo:'ok' });
}
function criarEquipe(projeto, nome, integrantes){
  const ordem = equipesDoProjeto(projeto).reduce((m,e)=> Math.max(m, e.ordem), 0) + 1;
  const e = { id: uuidv4(), projeto, nome, integrantes, ordem };
  equipes.push(e);
  enfileirar('equipes', 'insert', { id: e.id, projeto: e.projeto, nome: e.nome, integrantes: e.integrantes, ordem: e.ordem });
  return e;
}

function dataISOLocal(d){ return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
function intervaloSemanaInfografico(){
  const inicio = inicioDaSemana(new Date()); // segunda-feira
  inicio.setDate(inicio.getDate() + infoSemanaOffset * 7);
  const fim = new Date(inicio); fim.setDate(fim.getDate() + 6); // domingo
  return { inicio, fim, semana: dataISOLocal(inicio) };
}
const arred2 = n => Math.round(n * 100) / 100;
// BASE ÚNICA da produção: soma de uma equipe num intervalo de datas (ISO, inclusivo), a partir da lista
// de lancamentosEfetivos() (metros manuais + pontos das marcações do checklist). Painel, infográfico, resumo
// semanal e relatório mensal usam esta mesma conta, então os números nunca divergem entre telas.
// 'efet' pode ser passado para não recalcular a lista a cada equipe.
function producaoEquipe(equipeId, iniISO, fimISO, efet){
  let m = 0, p = 0, q = 0; const porDia = {};
  (efet || lancamentosEfetivos()).forEach(l=>{
    if(l.equipeId !== equipeId || l.data < iniISO || l.data > fimISO) return;
    m += l.metros; p += l.pontos; q++;
    const d = porDia[l.data] = porDia[l.data] || { metros: 0, pontos: 0 }; d.metros += l.metros; d.pontos += l.pontos;
  });
  const diasTrab = Object.keys(porDia).filter(k=> porDia[k].metros > 0 || porDia[k].pontos > 0);
  let melhor = null; diasTrab.forEach(k=>{ if(!melhor || porDia[k].metros > melhor.metros) melhor = { iso: k, metros: porDia[k].metros, pontos: porDia[k].pontos }; });
  return { metros: arred2(m), pontos: Math.round(p), pontosExatos: p, qtd: q, porDia, diasTrab, melhor };
}
// Metros de todas as equipes da lista 'efet' num intervalo.
function metrosNoIntervalo(efet, iniISO, fimISO){
  let m = 0; efet.forEach(l=>{ if(l.data >= iniISO && l.data <= fimISO) m += l.metros; });
  return arred2(m);
}
function somaLancamentos(equipeId, iniISO, fimISO){
  const r = producaoEquipe(equipeId, iniISO, fimISO);
  return { metros: r.metros, pontos: r.pontos, qtd: r.qtd };
}
function somaDaSemanaSelecionada(equipeId){
  const { inicio, fim } = intervaloSemanaInfografico();
  return somaLancamentos(equipeId, dataISOLocal(inicio), dataISOLocal(fim));
}
// Dia escolhido no seletor "Lançar no dia" ('' = automático: hoje, ou o último dia da semana se ela já passou).
let infoDiaLancamento = '';
const NOMES_DIAS_CURTOS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
function diasLancaveisSemana(){
  const { inicio } = intervaloSemanaInfografico();
  const hoje = dataISOLocal(new Date()), dias = [];
  for(let i = 0; i < 7; i++){
    const d = new Date(inicio); d.setDate(d.getDate() + i);
    const iso = dataISOLocal(d);
    if(iso <= hoje) dias.push({ iso, rot: `${NOMES_DIAS_CURTOS[d.getDay()]} ${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}${iso === hoje ? ' (hoje)' : ''}` });
  }
  return dias;
}
// Data em que um novo lançamento é gravado: o dia escolhido; sem escolha, hoje (semana atual)
// ou o último dia (domingo) da semana que está na tela.
function dataLancamentoAtual(){
  const { inicio, fim } = intervaloSemanaInfografico();
  const hoje = dataISOLocal(new Date());
  if(infoDiaLancamento && diasLancaveisSemana().some(d=>d.iso === infoDiaLancamento)) return infoDiaLancamento;
  return (hoje >= dataISOLocal(inicio) && hoje <= dataISOLocal(fim)) ? hoje : dataISOLocal(fim);
}
function renderSeletorDiaLancamento(){
  const sel = el('infografico-dia-lanc'); if(!sel) return;
  const dias = diasLancaveisSemana();
  if(!dias.length){ sel.innerHTML = ''; return; }
  const atual = dataLancamentoAtual();
  const hoje = dataISOLocal(new Date());
  // semana passada sem escolha: o padrão antigo (último dia) pode ser domingo; garante que exista na lista
  sel.innerHTML = dias.map(d=>`<option value="${d.iso}" ${d.iso === atual ? 'selected' : ''}>${d.rot}</option>`).join('');
  sel.classList.toggle('outro-dia', atual !== hoje);
}
// Cada lançamento fica com a DATA — é isso que alimenta o gráfico diário do infográfico.
function registrarLancamento(equipeId, metros, pontos){
  const l = { id: uuidv4(), equipeId, data: dataLancamentoAtual(), metros: arred2(metros), pontos: Math.round(pontos) };
  lancamentosProd.push(l);
  salvarProdutividadeLocal();
  enfileirar('produtividade_lancamentos', 'insert', { id: l.id, equipe_id: l.equipeId, data: l.data, metros: l.metros, pontos: l.pontos });
  return l;
}
function desfazerLancamento(id){
  const l = lancamentosProd.find(x=>x.id === id);
  if(!l) return;
  lancamentosProd = lancamentosProd.filter(x=>x.id !== id);
  salvarProdutividadeLocal();
  enfileirar('produtividade_lancamentos', 'delete', { id });
}
// Quem digita o TOTAL da semana: grava a diferença como um lançamento (pode ser negativo, p/ corrigir).
function lancarProdutividade(equipeId, campo, valorTexto){
  const limpo = String(valorTexto).trim().replace(',', '.');
  let num = limpo === '' ? 0 : parseFloat(limpo);
  if(isNaN(num) || num < 0){ showToast('Digite um número válido (0 ou mais).'); renderProdutividadeEquipes(); return; }
  if(campo === 'pontos') num = Math.round(num);
  const atual = somaDaSemanaSelecionada(equipeId)[campo];
  const delta = arred2(num - atual);
  if(Math.abs(delta) < 0.005){ atualizarBarrasEResumoProdutividade(); return; }
  registrarLancamento(equipeId, campo === 'metros' ? delta : 0, campo === 'pontos' ? delta : 0);
  atualizarBarrasEResumoProdutividade();
}
// Soma um valor ao total (ex.: +45 m no fim do turno). Entra no gráfico diário na hora.
function somarProdutividade(equipeId, campo, valorTexto){
  const limpo = String(valorTexto).trim().replace(',', '.');
  let add = parseFloat(limpo);
  if(limpo === '' || isNaN(add) || add <= 0){ showToast('Digite quanto somar (maior que 0).'); return; }
  if(campo === 'pontos') add = Math.round(add);
  const l = registrarLancamento(equipeId, campo === 'metros' ? add : 0, campo === 'pontos' ? add : 0);
  renderProdutividadeEquipes();
  const total = somaDaSemanaSelecionada(equipeId)[campo];
  const eq = equipes.find(e=>e.id===equipeId);
  const unidade = campo === 'metros' ? 'm' : (add === 1 ? 'ponto' : 'pontos');
  const fmtV = v => String(v).replace('.', ',');
  const dd = l.data.split('-'); const diaTxt = l.data === dataISOLocal(new Date()) ? '' : ` no dia ${dd[2]}/${dd[1]}`;
  showToast(`+${fmtV(add)} ${unidade} em ${eq ? eq.nome : 'equipe'}${diaTxt} (total da semana ${fmtV(total)})`, {
    acaoLabel: 'Desfazer',
    onAcao: ()=>{ desfazerLancamento(l.id); renderProdutividadeEquipes(); }
  });
}
function somarDoCampo(botao){
  const wrap = botao.closest('.equipe-soma');
  somarProdutividade(wrap.dataset.equipe, wrap.dataset.campo, wrap.querySelector('.inp-somar').value);
}
function mudarSemanaInfografico(delta){
  infoSemanaOffset = Math.min(0, infoSemanaOffset + delta); // não deixa ir pro futuro
  infoDiaLancamento = ''; // o dia escolhido vale só para a semana em que foi escolhido
  renderInfografico();
}
const fmtPontos = n => n + (n === 1 ? ' ponto' : ' pontos');

// Atualiza só barras/total (sem recriar os campos — não tira o foco de quem está digitando).
const META_BATIDA_ANTES = new Map();
function atualizarBarrasEResumoProdutividade(){
  const dados = equipesDoProjeto().map(e=>{ const r = somaDaSemanaSelecionada(e.id); return { id: e.id, m: r.metros, p: r.pontos, meta: e.metaSemanal > 0 ? e.metaSemanal : 0 }; });
  const maxM = Math.max(1, ...dados.map(d=>d.m)), maxP = Math.max(1, ...dados.map(d=>d.p));
  const lider = dados.reduce((best,d)=> d.m > (best ? best.m : 0) ? d : best, null);
  dados.forEach(d=>{
    const bm = document.getElementById('barra-metros-' + d.id), bp = document.getElementById('barra-pontos-' + d.id), tag = document.getElementById('lider-' + d.id);
    // Com meta semanal cadastrada, a barra é "realizado ÷ meta"; sem meta, compara com a melhor equipe.
    if(bm){
      const chaveMeta = d.id + '|' + dataISOLocal(intervaloSemanaInfografico().inicio);
      const bateuAgora = !!d.meta && d.m >= d.meta;
      if(META_BATIDA_ANTES.has(chaveMeta) && !META_BATIDA_ANTES.get(chaveMeta) && bateuAgora) brilharBorda(bm.closest('.equipe-linha'), true);
      META_BATIDA_ANTES.set(chaveMeta, bateuAgora);
      bm.style.width = (d.meta ? Math.min(100, Math.max(0, d.m) / d.meta * 100) : Math.max(0, d.m) / maxM * 100) + '%';
      bm.classList.toggle('meta-batida', !!d.meta && d.m >= d.meta);
    }
    const mt = document.getElementById('meta-txt-' + d.id);
    if(mt){
      if(d.meta){
        const pct = Math.round(d.m / d.meta * 100);
        mt.innerHTML = `<b>${fmt1(d.m).replace('.', ',')}</b> / ${String(d.meta).replace('.', ',')} m · ${d.m >= d.meta ? '✓ ' : ''}${pct}%`;
      }else{
        mt.innerHTML = `<b>${fmt1(d.m).replace('.', ',')}</b> m <span class="sem-meta">· sem meta</span>`;
      }
    }
    if(bp) bp.style.width = (Math.max(0, d.p) / maxP * 100) + '%';
    if(tag) tag.style.display = lider && lider.id === d.id && d.m > 0 ? 'inline' : 'none';
  });
  const totM = dados.reduce((a,d)=>a+d.m,0), totP = dados.reduce((a,d)=>a+d.p,0);
  el('infografico-equipes-total').innerHTML = dados.length ? `Total da semana: <b>${fmt1(totM).replace('.', ',')} m</b> perfilados · <b>${fmtPontos(totP)}</b> topografados` : '';
  renderProdutividadeMensal();
  renderInfograficoResumo(); // KPIs e gráficos diários acompanham o lançamento
}

// Mensagem quando o projeto ainda não tem equipes.
// Cada equipe ganha uma cor fixa pela posição dela no projeto (1ª, 2ª, 3ª...), pra bater o olho
// e saber quem é quem sem ler o nome. As cores são da paleta do sistema e mudam com o tema.
function corDaEquipe(e){
  const irmas = equipes.filter(x=> x.projeto === e.projeto).sort((a,b)=> (a.ordem||0) - (b.ordem||0));
  const i = Math.max(0, irmas.findIndex(x=> x.id === e.id));
  return `var(--eq-${(i % 6) + 1})`;
}
function marcaDaEquipe(e){ return `<span class="eq-ponto" aria-hidden="true"></span>`; }

function htmlSemEquipes(){
  return `<div class="equipe-vazio-box">
    <div>O escopo <b>${escHtml(nomeEscopoEquipes())}</b> ainda não tem equipes cadastradas.</div>
    <div class="equipe-vazio-acoes">
      <button type="button" class="steel so-gestor" onclick="abrirModalEquipes()">+ Cadastrar equipes</button>
    </div></div>`;
}
// Furos do checklist atribuídos a uma equipe (perfilados / topografados) dentro de um período.
function furosChecklistDaEquipe(equipeId, iniISO, fimISO){
  let p = 0, t = 0;
  const dentro = v=>{ if(!v) return false; const d = dataISOLocal(new Date(v)); return d >= iniISO && d <= fimISO; };
  checklistFuros.forEach(f=>{
    if(f.perfilado && dentro(f.perfiladoEm) && equipePerfEfetivaId(f) === equipeId) p++;
    if(f.topografado && dentro(f.topografadoEm) && equipeTopoEfetivaId(f) === equipeId) t++;
  });
  return { p, t };
}
function htmlLinhaChecklistEquipe(equipeId, iniISO, fimISO){
  const { p, t } = furosChecklistDaEquipe(equipeId, iniISO, fimISO);
  if(!p && !t) return '';
  return `<div class="equipe-checklist" data-exp="1">Checklist: <b>${p}</b> furo${p===1?'':'s'} perfilado${p===1?'':'s'} · <b>${t}</b> topografado${t===1?'':'s'}</div>`;
}
function renderProdutividadeEquipes(){
  const box = el('infografico-equipes');
  if(!box) return;
  const escopoTag = el('infografico-equipes-escopo');
  if(escopoTag) escopoTag.textContent = nomeEscopoEquipes();
  const { inicio, fim, semana } = intervaloSemanaInfografico();
  const f2 = d => String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0');
  el('infografico-semana-label').textContent = (infoSemanaOffset === 0 ? 'Esta semana' : infoSemanaOffset === -1 ? 'Semana passada' : `${-infoSemanaOffset} semanas atrás`) + ` · ${f2(inicio)} a ${f2(fim)}`;
  el('infografico-semana-prox').disabled = infoSemanaOffset >= 0;
  renderSeletorDiaLancamento();
  const lista = equipesDoProjeto();
  if(lista.length === 0){ box.innerHTML = htmlSemEquipes(); atualizarBarrasEResumoProdutividade(); return; }
  const valorInput = v => (v == null || v === 0) ? '' : String(v).replace('.', ',');
  box.innerHTML = lista.map(e=>{
    const r = somaDaSemanaSelecionada(e.id);
    const _iv = intervaloSemanaInfografico();
    const linhaCk = htmlLinhaChecklistEquipe(e.id, dataISOLocal(_iv.inicio), dataISOLocal(_iv.fim));
    return `
      <div class="equipe-linha" style="--eq-cor:${corDaEquipe(e)}">
        <div class="equipe-topo">
          <span class="equipe-nome">${marcaDaEquipe(e)}${escHtml(e.nome)} <span class="equipe-lider" id="lider-${e.id}" style="display:none;">▲ mais metros</span></span>
          <span class="equipe-tecnicos">${escHtml(e.integrantes)}</span>
        </div>
        <div class="equipe-bloco">
          <div class="equipe-bloco-topo"><span class="equipe-rotulo">Perfilado</span><span class="equipe-meta-txt" id="meta-txt-${e.id}"></span></div>
          <div class="equipe-trilho"><div class="equipe-barra equipe-barra-amber" id="barra-metros-${e.id}"></div></div>
          <div class="equipe-soma" data-equipe="${e.id}" data-campo="metros">
            <span class="equipe-campo"><input type="text" inputmode="decimal" placeholder="0" value="${valorInput(r.metros)}" aria-label="Total de metros perfilados de ${escHtml(e.nome)} na semana" onchange="lancarProdutividade('${e.id}','metros',this.value)"><small>m</small></span>
            <input type="text" class="inp-somar" inputmode="decimal" placeholder="+ m" aria-label="Somar metros em ${escHtml(e.nome)}" onkeydown="if(event.key==='Enter'){event.preventDefault();somarDoCampo(this)}">
            <button type="button" class="steel btn-somar" onclick="somarDoCampo(this)" aria-label="Somar metros em ${escHtml(e.nome)}">＋</button>
          </div>
        </div>
        <div class="equipe-bloco">
          <div class="equipe-bloco-topo"><span class="equipe-rotulo">Topografado</span></div>
          <div class="equipe-trilho"><div class="equipe-barra equipe-barra-steel" id="barra-pontos-${e.id}"></div></div>
          <div class="equipe-soma" data-equipe="${e.id}" data-campo="pontos">
            <span class="equipe-campo"><input type="text" inputmode="numeric" value="${valorInput(r.pontos)}" readonly title="vem das marcações de topografia do checklist" aria-label="Pontos topografados de ${escHtml(e.nome)} na semana (do checklist)"><small>pts</small></span>
            <span class="hint" style="margin-left:6px;">do checklist</span>
          </div>
        </div>
        ${linhaCk}
      </div>`;
  }).join('');
  atualizarBarrasEResumoProdutividade();
}

// ---------- Produtividade mensal por equipe ----------
// Soma das semanas lançadas. Uma semana (segunda a domingo) pode ficar entre dois
// meses; ela conta no mês em que cai a MAIORIA dos dias — o mês da quinta-feira.
let infoMesOffset = 0; // 0 = mês atual, -1 = mês passado...
const NOMES_MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
function chaveMesDaSemana(semanaISO){
  const [a,m,d] = semanaISO.split('-').map(Number);
  const quinta = new Date(a, m-1, d + 3);
  return quinta.getFullYear() + '-' + String(quinta.getMonth()+1).padStart(2,'0');
}
function chaveMesComOffset(offset){
  const hoje = new Date();
  const d = new Date(hoje.getFullYear(), hoje.getMonth() + offset, 1);
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
}
function nomeMesDaChave(chave){
  const [a,m] = chave.split('-').map(Number);
  return NOMES_MESES[m-1] + '/' + a;
}
function calcularProdutividadeMensal(chaveMes){
  const lista = equipesDoProjeto();
  const porEquipe = {}; lista.forEach(e=> porEquipe[e.id] = { metros: 0, pontos: 0 });
  const dias = new Set();
  lancamentosEfetivos().forEach(l=>{
    if(!porEquipe[l.equipeId] || l.data.slice(0,7) !== chaveMes) return;
    porEquipe[l.equipeId].metros += l.metros;
    porEquipe[l.equipeId].pontos += l.pontos;
    dias.add(l.data);
  });
  lista.forEach(e=>{ porEquipe[e.id].metros = arred2(porEquipe[e.id].metros); porEquipe[e.id].pontos = Math.round(porEquipe[e.id].pontos); });
  return { lista, porEquipe, semanas: Array.from(dias).sort() }; // "semanas" agora = dias com lançamento
}
function mudarMesInfografico(delta){
  infoMesOffset = Math.min(0, infoMesOffset + delta);
  renderProdutividadeMensal();
}
function renderProdutividadeMensal(){
  const box = el('infografico-equipes-mes');
  if(!box) return;
  const chave = chaveMesComOffset(infoMesOffset);
  el('infografico-mes-label').textContent = nomeMesDaChave(chave) + (infoMesOffset === 0 ? ' · mês atual' : '');
  el('infografico-mes-prox').disabled = infoMesOffset >= 0;
  const { lista, porEquipe, semanas } = calcularProdutividadeMensal(chave);
  if(lista.length === 0){ box.innerHTML = ''; el('infografico-equipes-mes-total').innerHTML = ''; return; }
  const maxM = Math.max(1, ...lista.map(e=>porEquipe[e.id].metros)), maxP = Math.max(1, ...lista.map(e=>porEquipe[e.id].pontos));
  const lider = lista.reduce((best,e)=> porEquipe[e.id].metros > (best ? porEquipe[best.id].metros : 0) ? e : best, null);
  const fm = n => fmt1(n).replace('.', ',');
  box.innerHTML = lista.map(e=>{
    const d = porEquipe[e.id];
    const linhaCk = htmlLinhaChecklistEquipe(e.id, chave + '-01', chave + '-31');
    return `
      <div class="equipe-linha${d.metros === 0 && d.pontos === 0 ? ' equipe-vazia' : ''}" style="--eq-cor:${corDaEquipe(e)}">
        <div class="equipe-topo">
          <span class="equipe-nome">${marcaDaEquipe(e)}${escHtml(e.nome)}${lider && e.id === lider.id && d.metros > 0 ? ' <span class="equipe-lider">▲ mais metros</span>' : ''}</span>
          <span class="equipe-tecnicos">${escHtml(e.integrantes)}</span>
        </div>
        <div class="equipe-metrica">
          <span class="equipe-rotulo">Perfilado</span>
          <div class="equipe-trilho"><div class="equipe-barra equipe-barra-amber" style="width:${d.metros / maxM * 100}%"></div></div>
          <span class="equipe-valor">${fm(d.metros)} m</span>
        </div>
        <div class="equipe-metrica">
          <span class="equipe-rotulo">Topografado</span>
          <div class="equipe-trilho"><div class="equipe-barra equipe-barra-steel" style="width:${d.pontos / maxP * 100}%"></div></div>
          <span class="equipe-valor">${fmtPontos(d.pontos)}</span>
        </div>
        ${linhaCk}
      </div>`;
  }).join('');
  const totM = lista.reduce((a,e)=>a+porEquipe[e.id].metros,0), totP = lista.reduce((a,e)=>a+porEquipe[e.id].pontos,0);
  const ddmm = iso => iso.slice(8,10) + '/' + iso.slice(5,7);
  el('infografico-equipes-mes-total').innerHTML = `Total do mês: <b>${fm(totM)} m</b> perfilados · <b>${fmtPontos(totP)}</b> topografados`
    + `<br><span class="equipe-semanas-lista">${semanas.length ? 'Dias com lançamento: ' + semanas.map(ddmm).join(', ') : 'Nenhum lançamento neste mês.'}</span>`;
}

// ---------- Gerenciar equipes (adicionar / editar / apagar) ----------
// Opções do seletor de projeto da equipe: Geral (sem projeto) + os projetos cadastrados.
function opcoesProjetoEquipe(atual){
  const nomes = (typeof projetos !== 'undefined' ? projetos : []).map(p=> p.nome).filter(Boolean);
  if(atual && !nomes.includes(atual)) nomes.push(atual);
  return `<option value="" ${!atual ? 'selected' : ''}>Geral (sem projeto)</option>` + nomes.map(n=> `<option value="${escHtml(n)}" ${n === atual ? 'selected' : ''}>${escHtml(n)}</option>`).join('');
}
function abrirModalEquipes(){
  if(!exigirGestor('gerenciar equipes')) return;
  const root = el('modal-root');
  const projeto = projetoDoEscopo();
  const lista = equipesDoProjeto(projeto);
  const linhas = lista.map(e=>`
    <div class="equipe-edit-item" data-id="${e.id}">
      <div class="field"><label>Nome da equipe</label><input type="text" class="eq-nome" value="${escHtml(e.nome)}" maxlength="40"></div>
      <div class="field"><label>Integrantes</label><input type="text" class="eq-integrantes" value="${escHtml(e.integrantes)}" maxlength="120" placeholder="ex.: João / Maria"></div>
      <div class="field"><label>Projeto</label><select class="eq-proj">${opcoesProjetoEquipe(e.projeto)}</select></div>
      <div class="field"><label>Meta semanal de metros (opcional)</label><input type="text" inputmode="decimal" class="eq-meta" value="${e.metaSemanal > 0 ? String(e.metaSemanal).replace('.', ',') : ''}" maxlength="8" placeholder="ex.: 120"></div>
      <div class="field"><label>Meta mensal de metros (opcional)</label><input type="text" inputmode="decimal" class="eq-meta-mes" value="${e.metaMensal > 0 ? String(e.metaMensal).replace('.', ',') : ''}" maxlength="8" placeholder="vazio = calcula pela semanal"></div>
      <button type="button" class="ghost perigo eq-apagar" data-id="${e.id}">Apagar equipe</button>
    </div>`).join('');
  root.innerHTML = `
    <div class="modal-overlay" id="modal-overlay">
      <div class="modal-box modal-box-larga">
        <p style="font-weight:700;">Equipes do projeto: ${escHtml(nomeEscopoEquipes())}</p>
        <p class="hint">Cada projeto tem as suas equipes. Alterar o nome ou os integrantes vale para a produtividade já lançada.</p>
        <div class="equipe-edit-lista">${linhas || '<div class="hint">Nenhuma equipe ainda — adicione abaixo.</div>'}</div>
        <div class="equipe-edit-item equipe-edit-nova">
          <div class="field"><label>Nova equipe — nome</label><input type="text" id="eq-novo-nome" maxlength="40" placeholder="ex.: Equipe F"></div>
          <div class="field"><label>Integrantes</label><input type="text" id="eq-novo-integrantes" maxlength="120" placeholder="ex.: João / Maria"></div>
          <div class="field"><label>Meta semanal de metros (opcional)</label><input type="text" inputmode="decimal" id="eq-novo-meta" maxlength="8" placeholder="ex.: 120"></div>
          <div class="field"><label>Meta mensal de metros (opcional)</label><input type="text" inputmode="decimal" id="eq-novo-meta-mes" maxlength="8" placeholder="vazio = calcula pela semanal"></div>
          <button type="button" class="steel" id="eq-adicionar">+ Adicionar equipe</button>
        </div>
        <div id="eq-usuarios"></div>
        <div class="modal-actions">
          <button class="ghost" id="modal-cancelar">Cancelar</button>
          <button class="steel" id="modal-salvar-equipes">Salvar</button>
        </div>
      </div>
    </div>`;
  if(typeof renderUsuariosEquipes === 'function') renderUsuariosEquipes();
  const fechar = ()=>{ root.innerHTML = ''; renderInfografico(); renderEquipesConfig(); if(typeof renderChecklist === 'function') renderChecklist(); };
  el('modal-cancelar').addEventListener('click', fechar);
  el('modal-overlay').addEventListener('click', (ev)=>{ if(ev.target.id === 'modal-overlay') fechar(); });

  // Salva nome/integrantes editados de todas as equipes listadas.
  let conflitoMover = '';
  const salvarEdicoes = ()=>{
    let alterou = false; conflitoMover = '';
    root.querySelectorAll('.equipe-edit-lista .equipe-edit-item').forEach(item=>{
      const e = equipes.find(x=>x.id === item.dataset.id);
      if(!e) return;
      const nome = item.querySelector('.eq-nome').value.trim();
      const integrantes = item.querySelector('.eq-integrantes').value.trim();
      if(!nome) return; // nome vazio: mantém o anterior
      const metaTxt = item.querySelector('.eq-meta').value.trim().replace(',', '.');
      const metaNum = parseFloat(metaTxt);
      const meta = metaTxt !== '' && !isNaN(metaNum) && metaNum > 0 ? metaNum : null;
      const mesTxt = (item.querySelector('.eq-meta-mes') ? item.querySelector('.eq-meta-mes').value : '').trim().replace(',', '.');
      const mesNum = parseFloat(mesTxt);
      const metaMes = mesTxt !== '' && !isNaN(mesNum) && mesNum > 0 ? mesNum : null;
      const projNovo = item.querySelector('.eq-proj') ? item.querySelector('.eq-proj').value : e.projeto;
      if(projNovo !== e.projeto){
        if(equipes.some(x=> x.id !== e.id && x.projeto === projNovo && x.nome.toLowerCase() === nome.toLowerCase())){ conflitoMover = `Não movi "${nome}": o projeto ${projNovo || 'Geral'} já tem uma equipe com esse nome (com a produção dela). Renomeie esta equipe ou apague-a.`; return; }
        e.projeto = projNovo; alterou = true;
        enfileirar('equipes', 'update', { id: e.id, projeto: projNovo });
      }
      if(nome !== e.nome || integrantes !== e.integrantes || meta !== (e.metaSemanal > 0 ? e.metaSemanal : null) || metaMes !== (e.metaMensal > 0 ? e.metaMensal : null)){
        e.nome = nome; e.integrantes = integrantes; e.metaSemanal = meta; e.metaMensal = metaMes; alterou = true;
        enfileirar('equipes', 'update', { id: e.id, nome: e.nome, integrantes: e.integrantes, meta_semanal_metros: meta, meta_mensal_metros: metaMes });
      }
    });
    if(alterou) salvarEquipesLocal();
    return alterou;
  };
  const adicionarDaLinhaNova = ()=>{
    const nome = el('eq-novo-nome').value.trim();
    if(!nome) return false;
    if(equipesDoProjeto(projeto).some(e=> e.nome.toLowerCase() === nome.toLowerCase())){ showToast('Já existe uma equipe com esse nome neste projeto.'); return null; }
    const nova = criarEquipe(projeto, nome, el('eq-novo-integrantes').value.trim());
    const mTxt = el('eq-novo-meta').value.trim().replace(',', '.'), mNum = parseFloat(mTxt);
    if(mTxt !== '' && !isNaN(mNum) && mNum > 0){
      nova.metaSemanal = mNum;
      enfileirar('equipes', 'update', { id: nova.id, meta_semanal_metros: mNum });
    }
    const mmTxt = (el('eq-novo-meta-mes') ? el('eq-novo-meta-mes').value : '').trim().replace(',', '.'), mmNum = parseFloat(mmTxt);
    if(mmTxt !== '' && !isNaN(mmNum) && mmNum > 0){
      nova.metaMensal = mmNum;
      enfileirar('equipes', 'update', { id: nova.id, meta_mensal_metros: mmNum });
    }
    salvarEquipesLocal();
    return true;
  };
  el('eq-adicionar').addEventListener('click', ()=>{
    salvarEdicoes();
    if(!el('eq-novo-nome').value.trim()){ showToast('Digite o nome da nova equipe.'); return; }
    const r = adicionarDaLinhaNova();
    if(r){ showToast('Equipe adicionada.'); abrirModalEquipes(); }
  });
  el('modal-salvar-equipes').addEventListener('click', ()=>{
    salvarEdicoes();
    if(conflitoMover){ showToast(conflitoMover, { erro:true }); return; } // continua na tela: nada foi movido
    if(el('eq-novo-nome').value.trim()){ const r = adicionarDaLinhaNova(); if(r === null) return; }
    showToast('Equipes salvas.');
    fechar();
  });
  root.querySelectorAll('.eq-apagar').forEach(btn=> btn.addEventListener('click', async ()=>{
    salvarEdicoes();
    const e = equipes.find(x=>x.id === btn.dataset.id);
    if(!e) return;
    const qtd = lancamentosProd.filter(r=>r.equipeId === e.id).length;
    const msg = `Apagar "${e.nome}"?` + (qtd > 0 ? ` Os ${qtd} lançamento(s) dela também serão apagados.` : '');
    if(!(await confirmDialog(msg, 'Apagar'))){ abrirModalEquipes(); return; }
    const lancamentos = lancamentosProd.filter(r=>r.equipeId === e.id);
    equipes = equipes.filter(x=>x.id !== e.id);
    lancamentosProd = lancamentosProd.filter(r=>r.equipeId !== e.id);
    enfileirar('equipes', 'delete', { id: e.id }); // no servidor, os lançamentos saem em cascata
    salvarEquipesLocal(); salvarProdutividadeLocal();
    abrirModalEquipes();
    showToast('Equipe apagada.', { acaoLabel: 'Desfazer', onAcao: ()=>{
      if(equipes.some(x=>x.id === e.id)) return;
      equipes.push(e);
      enfileirar('equipes', 'insert', { id: e.id, projeto: e.projeto, nome: e.nome, integrantes: e.integrantes, ordem: e.ordem, meta_semanal_metros: e.metaSemanal > 0 ? e.metaSemanal : null, meta_mensal_metros: e.metaMensal > 0 ? e.metaMensal : null });
      lancamentos.forEach(r=>{
        lancamentosProd.push(r);
        enfileirar('produtividade_lancamentos', 'insert', { id: r.id, equipe_id: r.equipeId, data: r.data, metros: r.metros, pontos: r.pontos });
      });
      salvarEquipesLocal(); salvarProdutividadeLocal();
      renderInfografico();
      showToast('Equipe restaurada.');
    }});
  }));
}

function renderInfografico(){
  const svg = el('infografico-chart-perf-dia');
  if(!svg) return; // view ainda não foi montada na tela

  const tagEscopo = el('infografico-escopo-tag');
  if(tagEscopo) tagEscopo.textContent = configApp.projetoAtivo ? `projeto: ${configApp.projetoAtivo}` : 'todos os projetos';

  renderChipsProjetoInfo();
  renderInfograficoResumo();
}

// Troca rápida de projeto: um toque, sem ir até Config.
function renderChipsProjetoInfo(){
  const box = el('info-projetos'); if(!box) return;
  const nomes = (typeof projetos !== 'undefined' ? projetos : []).map(p=>p.nome);
  if(nomes.length < 1){ box.innerHTML = ''; return; }
  const atual = configApp.projetoAtivo || '';
  const chip = (v, txt)=> `<button type="button" class="chip info-chip${v===atual?' active':''}" data-projeto="${escHtml(v)}" aria-pressed="${v===atual}">${escHtml(txt)}</button>`;
  box.innerHTML = chip('', 'Todos') + nomes.map(n=>chip(n,n)).join('');
}
document.addEventListener('click', ev=>{
  const b = ev.target.closest && ev.target.closest('.info-chip'); if(!b) return;
  configApp.projetoAtivo = b.dataset.projeto || '';
  salvarConfigLocal();
  const sel = el('anel-projeto-ativo'); if(sel) sel.value = configApp.projetoAtivo;
  if(typeof renderAneisMenu === 'function') renderAneisMenu();
  if(typeof preencherSelectsDeProjeto === 'function') preencherSelectsDeProjeto();
  renderAll();
});

function periodoMetrosInfografico(){
  let n = 7; try{ n = Number(localStorage.getItem('info-metros-dias')) === 14 ? 14 : 7; }catch(e){}
  return n;
}
function definirPeriodoMetrosInfografico(n){
  try{ localStorage.setItem('info-metros-dias', String(n === 14 ? 14 : 7)); }catch(e){}
  renderInfograficoResumo();
}
function renderInfograficoResumo(){
  if(!el('infografico-chart-perf-dia')) return;
  const stats = calcularEstatisticasInfografico();

  const setK = (g, hoje, sem, ant, mes)=>{ const u = '<span class="unidade">furos</span>';
    el('infografico-'+g+'-hoje').innerHTML = hoje + u; el('infografico-'+g+'-semana').innerHTML = sem + u;
    el('infografico-'+g+'-ant').innerHTML = ant + u; el('infografico-'+g+'-mes').innerHTML = mes + u; };
  setK('perf', stats.perfHoje, stats.perfSemana, stats.perfSemanaAnt, stats.perfMes);
  setK('topo', stats.furosTopoHoje, stats.furosTopoSemana, stats.furosTopoSemanaAnt, stats.furosTopoMes);
  setK('az', stats.azHoje, stats.azSemana, stats.azSemanaAnt, stats.azMes);
  // Compara a semana atual (até agora) com a semana passada inteira.
  const setaVs = (idEl, atual, anterior)=>{
    const e = el(idEl); if(!e) return;
    if(!anterior && !atual){ e.className = 'kpi-vs igual'; e.textContent = ''; return; }
    if(!anterior){ e.className = 'kpi-vs subiu'; e.textContent = '▲ sem base ant.'; return; }
    const pct = Math.round(((atual - anterior) / anterior) * 100);
    if(pct === 0){ e.className = 'kpi-vs igual'; e.textContent = '= igual à semana passada'; return; }
    e.className = 'kpi-vs ' + (pct > 0 ? 'subiu' : 'desceu');
    e.textContent = (pct > 0 ? '▲ +' : '▼ ') + pct + '% vs semana passada';
  };
  setaVs('infografico-perf-semana-vs', stats.perfSemana, stats.perfSemanaAnt);
  setaVs('infografico-az-semana-vs', stats.azSemana, stats.azSemanaAnt);
  setaVs('infografico-topo-semana-vs', stats.furosTopoSemana, stats.furosTopoSemanaAnt);

  // Percentuais de perfilagem/topografia — mesma base do checklist.
  const pctPerfilado = stats.totalFuros > 0 ? Math.round((stats.totalPerfilados/stats.totalFuros)*100) : 0;
  const pctTopografado = stats.totalFuros > 0 ? Math.round((stats.totalTopografados/stats.totalFuros)*100) : 0;
  el('infografico-pct-perfilado-texto').textContent = `${stats.totalPerfilados}/${stats.totalFuros}`;
  el('infografico-pct-perfilado-barra').style.width = pctPerfilado + '%';
  el('infografico-pct-topografado-texto').textContent = `${stats.totalTopografados}/${stats.totalFuros}`;
  el('infografico-pct-topografado-barra').style.width = pctTopografado + '%';
  const pctAz = stats.totalFuros > 0 ? Math.round((stats.totalAzimutados/stats.totalFuros)*100) : 0;
  el('infografico-pct-azimutado-texto').textContent = `${stats.totalAzimutados}/${stats.totalFuros}`;
  el('infografico-pct-azimutado-barra').style.width = pctAz + '%';
  el('infografico-pct-geral-texto').textContent = `${stats.geral.texto} · ${stats.geral.pct}%`;
  el('infografico-pct-geral-barra').style.width = stats.geral.pct + '%';

  const vazio = el('infografico-vazio');
  if(vazio) vazio.style.display = (stats.totalFuros === 0) ? 'block' : 'none';

  desenharGraficoAreaInfografico('infografico-chart-perf-dia', 'infografico-eixo-x-perf', stats.serieDiaria, 'furosPerf', 'var(--est-ok)');
  desenharGraficoAreaInfografico('infografico-chart-topo-dia', 'infografico-eixo-x-topo', stats.serieDiaria, 'furosTopo', 'var(--steel)');
  desenharGraficoAreaInfografico('infografico-chart-az-dia', 'infografico-eixo-x-az', stats.serieDiaria, 'furosAz', 'var(--amber)');
}



// Metros por dia, empilhado por equipe: o topo da barra é o total do dia; cada trecho colorido é uma equipe.
// Com espaço, o nome da equipe aparece dentro do trecho; em telas estreitas, toque no trecho para ver quem é.
function desenharBarrasEquipesInfografico(serie, meta){
  const box = el('infografico-barras-eq'), svg = el('infografico-chart-dia');
  if(!box || !svg) return;
  const lista = equipesDoProjeto();
  const usa = lista.length > 0;
  svg.classList.toggle('oculto-barras', usa);
  box.style.display = usa ? 'block' : 'none';
  if(!usa) return;
  const largura = box.getBoundingClientRect().width || 600, colW = largura / serie.length;
  const nomeCurto = n => { const t = String(n || '').replace(/^\s*(equipe|eq\.?|turma)\s+/i, '').trim() || String(n || ''); return t.length > 10 ? t.slice(0, 9) + '…' : t; };
  const maxV = Math.max(1, meta || 0, ...serie.map(d => d.metros)) * 1.12, H = 150;
  const fmt = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
  const legenda = lista.map(e => `<span class="beq-leg"><i style="background:${corDaEquipe(e)}"></i>${escHtml(e.nome)}</span>`).join('');
  const cols = serie.map((d, i) => {
    const vazia = d.folga && !d.metros;
    const alt = Math.round(d.metros / maxV * H);
    const segs = lista.map(e => {
      const v = d.porEq[e.id] || 0; if(!v) return '';
      const hs = v / d.metros * alt;
      const txt = colW >= 52 && hs >= 30 ? `<small>${escHtml(nomeCurto(e.nome))}</small><b>${fmt(v)}</b>` : (colW >= 52 && hs >= 15 ? `<b>${escHtml(nomeCurto(e.nome).slice(0, 6))} ${fmt(v)}</b>` : (colW >= 22 && hs >= 14 ? `<b>${fmt(v)}</b>` : ''));
      return `<div class="beq-seg" data-eq="${e.id}" data-tip="${escHtml(e.nome)} · ${d.dia} · ${fmt(v)} m" title="${escHtml(e.nome)} · ${d.dia} · ${fmt(v)} m" style="height:${hs.toFixed(1)}px;background:${corDaEquipe(e)};">${txt}</div>`;
    }).join('');
    return `<div class="beq-col${vazia ? ' folga' : ''}"><div class="beq-topo">${vazia ? '' : (d.metros ? fmt(d.metros) : '')}</div><div class="beq-area">${vazia ? '<div class="beq-folga">folga</div>' : `<div class="beq-pilha" style="height:${Math.max(alt, d.metros ? 3 : 0)}px;">${segs}</div>`}</div></div>`;
  }).join('');
  const yMeta = meta > 0 ? Math.round(meta / maxV * H) : 0;
  box.innerHTML = `<div class="beq-legenda">${legenda}</div><div class="beq-grade" style="--h:${H}px;">${meta > 0 ? `<div class="beq-meta" style="bottom:${yMeta + 0}px;"><span>meta/dia ${fmt(meta)}</span></div>` : ''}${cols}</div>`;
  box.querySelectorAll('.beq-seg').forEach(sg => sg.addEventListener('click', () => showToast(sg.dataset.tip, { erro: false })));
}
// Ao girar o celular / redimensionar, as colunas mudam de largura: redesenha para ajustar nomes e valores.
let _redimBeq = null;
window.addEventListener('resize', ()=>{ clearTimeout(_redimBeq); _redimBeq = setTimeout(()=>{ try{ const v = el('view-infografico'); if(v && v.classList.contains('ativa') || (v && v.offsetParent)) renderInfograficoResumo(); }catch(e){} }, 250); });

// ---------- Metragem direto na linha do furo (Perfilagem) ----------
// Esperada e Real viram campos na própria linha: digita, Enter e já cai no próximo campo. Salva ao sair do campo.
function celulaMetragem(f, campo, podeEditar){
  const valor = Number(campo === 'esp' ? f.metragemEsperada : f.metragemReal);
  if(!podeEditar || f.situacao === 'obstruido')
    return valor > 0 ? fmt1(valor) + ' m' : '<span class="metr-pend" title="falta preencher">—</span>';
  const rot = `F${f.numero} ${campo === 'esp' ? 'esperada' : 'real'} (m)`;
  return `<input type="text" class="metr-inline" inputmode="decimal" enterkeyhint="next" maxlength="6" placeholder="—" data-id="${f.id}" data-campo="${campo}" value="${valor > 0 ? String(valor).replace('.', ',') : ''}" aria-label="${escHtml(rot)}" onfocus="this.select()" onkeydown="metragemInlineTecla(event, this)" onchange="salvarMetragemInline(this)" onblur="metragemInlineSaiu()">`;
}
function avaliarMetragemInline(inp){
  const linha = inp.closest('tr'); if(!linha) return;
  const lerN = x=>{ const n = parseFloat(String(x.value).trim().replace(',', '.')); return isNaN(n) ? 0 : n; };
  const esp = linha.querySelector('.metr-inline[data-campo="esp"]'), real = linha.querySelector('.metr-inline[data-campo="real"]');
  if(!esp || !real) return;
  const e = lerN(esp), r = lerN(real);
  if(!(e > 0) || !(r > 0)){ delete real.dataset.nivel; real.title = ''; return; }
  const pct = Math.abs(r - e) / e * 100;
  real.dataset.nivel = pct <= 5 ? 'ok' : pct <= 15 ? 'atencao' : 'fora';
  real.title = pct <= 5 ? '' : `${r > e ? 'Passou' : 'Faltou'} ${fmt1(Math.abs(r - e))} m (${Math.round(pct)}%) em relação à esperada. Confira se digitou certo.`;
}
function salvarMetragemInline(inp){
  const f = furos.find(x=>x.id === inp.dataset.id); if(!f) return;
  const l = leques.find(x=>x.id === f.lequeId);
  if(typeof souDonoDoLeque === 'function' && !souDonoDoLeque(l)){ showToast('Só quem criou este leque pode editar os furos dele.'); return; }
  const campo = inp.dataset.campo === 'esp' ? 'metragemEsperada' : 'metragemReal';
  const t = inp.value.trim().replace(',', '.');
  const n = t === '' ? 0 : parseFloat(t);
  if(isNaN(n) || n < 0 || n > 999){ showToast('Use só números (ex.: 12,5).', { tipo:'aviso' }); inp.value = Number(f[campo]) > 0 ? String(f[campo]).replace('.', ',') : ''; return; }
  avaliarMetragemInline(inp);
  if(Number(f[campo]) === n) return;
  f[campo] = n;
  enfileirar('furos', 'update', { id: f.id, [campo === 'metragemEsperada' ? 'metragem_esperada' : 'metragem_real']: n });
  salvarLocal();
  // Atualiza só a variação desta linha (sem redesenhar a tela, pra não tirar o cursor do campo).
  const linha = inp.closest('tr'), cel = linha && linha.querySelector('.c-var');
  if(cel){
    const ok = Number(f.metragemEsperada) > 0 && Number(f.metragemReal) > 0;
    const diff = Number(f.metragemReal || 0) - Number(f.metragemEsperada || 0);
    cel.className = 'diff c-var ' + (ok ? diffClass(diff) : '');
    cel.textContent = ok ? diffLabel(diff) : '—';
  }
}
let timerRedesenhoMetragem = null;
function metragemInlineSaiu(){
  // Quando o cursor sai de todos os campos de metragem, redesenha (totais, barra e estado do leque).
  clearTimeout(timerRedesenhoMetragem);
  timerRedesenhoMetragem = setTimeout(()=>{
    if(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('metr-inline')) return;
    renderAll();
  }, 250);
}
function metragemInlineTecla(ev, inp){
  if(ev.key !== 'Enter') return;
  ev.preventDefault();
  salvarMetragemInline(inp);
  const todos = [...document.querySelectorAll('.metr-inline')], i = todos.indexOf(inp);
  const prox = todos[i + 1];
  if(prox) prox.focus(); else inp.blur();
}
