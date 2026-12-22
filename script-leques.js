// ---------- Anéis (menu separado) ----------
// Favoritos de realce: ficam salvos neste aparelho, por usuário.
const chaveFavoritosRealces = ()=> 'perfilagem-realce-fav-v1:' + ((typeof usuarioAtual !== 'undefined' && usuarioAtual && usuarioAtual.id) || 'anon');
let realcesFavoritos = new Set(), realcesFavoritosDe = null;
let realceFiltro = { status:'todos', busca:'' };
function carregarFavoritosRealces(){
  const k = chaveFavoritosRealces(); if(realcesFavoritosDe === k) return;
  realcesFavoritosDe = k;
  try{ realcesFavoritos = new Set(JSON.parse(localStorage.getItem(k) || '[]')); }catch(e){ realcesFavoritos = new Set(); }
}
function ehFavoritoRealce(id){ carregarFavoritosRealces(); return realcesFavoritos.has(id); }
function alternarFavoritoRealce(id){
  carregarFavoritosRealces();
  const a = aneis.find(x=>x.id===id); const nome = a ? a.nome : 'Realce';
  if(realcesFavoritos.has(id)){ realcesFavoritos.delete(id); showToast(`${nome} saiu dos fixados.`, { erro:false }); }
  else{ realcesFavoritos.add(id); showToast(`${nome} fixado no topo.`, { erro:false }); }
  try{ localStorage.setItem(chaveFavoritosRealces(), JSON.stringify([...realcesFavoritos])); }catch(e){}
  if(typeof vibrarCurto === 'function') vibrarCurto(10);
  renderAneisMenu();
}
function definirFiltroRealce(status){ realceFiltro.status = status; renderAneisMenu(); }
function definirBuscaRealce(txt){ realceFiltro.busca = txt; renderAneisMenu(); const i = el('anel-busca'); if(i){ i.focus(); try{ i.setSelectionRange(txt.length, txt.length); }catch(e){} } }
function estadoRealce(a){
  const itensA = checklistDoAnel(a.id);
  const idsA = new Set(itensA.map(c=>c.id));
  const furosA = checklistFuros.filter(f=>!f.oculto && idsA.has(f.checklistLequeId));
  const geralA = progressoGeralFuros(furosA), pctA = geralA.pct; // obstruído/detonado = 1; só perfilado ou só topografado = 0,5
  const est = !itensA.length ? 'ini' : geralA.completo ? 'ok' : (furosA.some(f=>f.perfilado||f.topografado||f.obstruido) ? 'and' : 'ini');
  return { itensA, furosA, pctA, est, obstruido: furosA.some(f=>f.obstruido) };
}

function renderAneisMenu(){
  const ckM = document.getElementById('anel-ver-metros'); if(ckM) ckM.checked = localStorage.getItem('perfilagem-realce-metros') === '1';
  const anelAtivo = aneis.find(a=>a.id===anelAtivoId);
  el('anel-menu-current').textContent = anelAtivo ? `ativo: ${anelAtivo.nome}` : 'nenhum realce ativo';

  const filtroProjeto = configApp.projetoAtivo;
  const aneisFiltrados = filtroProjeto ? aneis.filter(a=>a.projeto===filtroProjeto) : aneis;

  const avisoFiltro = el('anel-filtro-projeto-aviso');
  if(avisoFiltro){
    if(filtroProjeto){
      avisoFiltro.style.display = 'block';
      const ocultos = aneis.length - aneisFiltrados.length;
      avisoFiltro.textContent = ocultos > 0
        ? `${ocultos} realce(s) de outro(s) projeto(s) escondido(s) — troque o "Projeto ativo" acima pra ver todos.`
        : '';
      if(ocultos === 0) avisoFiltro.style.display = 'none';
    }else{
      avisoFiltro.style.display = 'none';
    }
  }

  const lista = el('anel-list');
  if(aneis.length === 0){
    lista.innerHTML = htmlEstadoVazio('Nenhum realce criado', 'Crie o primeiro realce no campo acima para começar.', '', '', 'realce');
    return;
  }
  if(aneisFiltrados.length === 0){
    lista.innerHTML = `<div class="hint">Nenhum realce do projeto "${escHtml(filtroProjeto)}" ainda. Troque o filtro em Config, ou crie um realce associado a esse projeto.</div>`;
    return;
  }
  // filtros: busca por nome, chips de situação e favoritos fixados no topo
  carregarFavoritosRealces();
  const infos = new Map(aneisFiltrados.map(a=>[a.id, estadoRealce(a)]));
  const cont = { todos: aneisFiltrados.length,
    favoritos: aneisFiltrados.filter(a=>realcesFavoritos.has(a.id)).length,
    and: aneisFiltrados.filter(a=>infos.get(a.id).est === 'and').length,
    obs: aneisFiltrados.filter(a=>infos.get(a.id).obstruido).length,
    ok: aneisFiltrados.filter(a=>infos.get(a.id).est === 'ok').length };
  const chips = [['todos','Todos'], ['favoritos','⭐ Favoritos'], ['and','Em andamento'], ['obs','Obstruídos'], ['ok','Concluídos']];
  let barra = el('anel-filtros');
  if(!barra){ barra = document.createElement('div'); barra.id = 'anel-filtros'; barra.className = 'anel-filtros'; lista.parentNode.insertBefore(barra, lista); }
  if(!barra.querySelector('input')){
    barra.innerHTML = '<input id="anel-busca" type="search" enterkeyhint="search" autocomplete="off" aria-label="Buscar realce por nome" placeholder="🔍 Buscar realce (ex.: N14, GAN-14)"><div class="anel-chips" id="anel-chips" role="group" aria-label="Filtrar realces"></div>';
    barra.querySelector('input').addEventListener('input', ev=> definirBuscaRealce(ev.target.value));
  }
  barra.style.display = aneisFiltrados.length > 3 ? '' : 'none';
  const campo = barra.querySelector('input'); if(campo.value !== realceFiltro.busca) campo.value = realceFiltro.busca;
  el('anel-chips').innerHTML = chips.map(([v, rot])=>`<button type="button" class="anel-chip" aria-pressed="${realceFiltro.status===v}" onclick="definirFiltroRealce('${v}')">${rot} (${cont[v]})</button>`).join('');
  const termo = realceFiltro.busca.trim().toLowerCase();
  let visiveis = aneisFiltrados.filter(a=>{
    const i = infos.get(a.id), s = realceFiltro.status;
    if(s === 'favoritos' && !realcesFavoritos.has(a.id)) return false;
    if(s === 'and' && i.est !== 'and') return false;
    if(s === 'obs' && !i.obstruido) return false;
    if(s === 'ok' && i.est !== 'ok') return false;
    if(termo && !String(a.nome||'').toLowerCase().includes(termo)) return false;
    return true;
  });
  // Detonados saem da lista e ficam numa seção própria embaixo (só a busca por nome vale para eles)
  const detonados = aneisFiltrados.filter(a=> a.detonado && (!termo || String(a.nome||'').toLowerCase().includes(termo)));
  visiveis = visiveis.filter(a=> !a.detonado);
  const htmlDet = detonados.length ? htmlSecaoDetonados(detonados, infos) : '';
  if(!visiveis.length){ lista.innerHTML = (detonados.length ? '' : '<div class="hint">Nenhum realce com esse filtro. Toque em "Todos" para ver a lista completa.</div>') + htmlDet; return; }
  const fixados = visiveis.filter(a=>realcesFavoritos.has(a.id));
  if(fixados.length) visiveis = visiveis.filter(a=>!realcesFavoritos.has(a.id));
  const htmlLinha = a=> htmlLinhaAnel(a, infos.get(a.id));
  lista.innerHTML = (fixados.length ? `<div class="anel-fixados"><div class="anel-fixados-cab"><span aria-hidden="true">⭐</span><span>Fixados</span><span class="resumo">${fixados.length} realce${fixados.length===1?'':'s'}</span></div>${fixados.map(htmlLinha).join('')}</div>` : '') + htmlColunasProjetos(visiveis, infos, htmlLinha) + htmlDet;
}

// Seção "Detonados": realces já detonados, fora da lista de trabalho.
function htmlSecaoDetonados(lista, infos){
  const aberta = !realcesDetonadosFechados;
  const faiscas = '<i></i><i></i><i></i><i></i><i></i><i></i>';
  return `<details class="anel-detonados" ${aberta ? 'open' : ''} ontoggle="realcesDetonadosFechados=!this.open"><summary><span class="fogos" aria-hidden="true"><b class="fg a">${faiscas}</b><b class="fg b">${faiscas}</b></span><span class="det-tit">💥 Detonados</span><span class="resumo">${lista.length} realce${lista.length === 1 ? '' : 's'}</span></summary><ul class="det-lista">${lista.slice().sort((x, y)=> String(y.detonadoEm || '').localeCompare(String(x.detonadoEm || ''))).map(a=>{ const i = infos.get(a.id) || {}, dt = a.detonadoEm ? new Date(a.detonadoEm).toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit' }) : '';
    return `<li><details class="det-item"><summary><span class="det-nome">${escHtml(a.nome)}</span><span class="det-meta">${escHtml(a.projeto || 'Sem projeto')}${(i.itensA || []).length ? ' · ' + i.itensA.length + ' leque' + (i.itensA.length === 1 ? '' : 's') : ''}</span><span class="det-data">💥 ${dt}${a.detonadoPor ? ' · ' + escHtml(a.detonadoPor) : ''}</span></summary><div class="det-card">${htmlLinhaAnel(a, i)}</div></details></li>`; }).join('')}</ul></details>`;
}
let realcesDetonadosFechados = false;

// Realces divididos por projeto, uma coluna para cada (estilo quadro). Quem não tem projeto vai para "Sem projeto", sempre por último.
function htmlColunasProjetos(lista, infos, htmlLinha){
  const grupos = new Map();
  lista.forEach(a=>{ const k = a.projeto || ''; if(!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(a); });
  const ordem = (typeof projetos !== 'undefined' ? projetos : []).map(p=>p.nome).filter(n=> grupos.has(n));
  [...grupos.keys()].filter(k=> k && !ordem.includes(k)).sort((a, b)=> a.localeCompare(b, undefined, { numeric:true })).forEach(k=> ordem.push(k));
  if(grupos.has('')) ordem.push('');
  const cols = ordem.map(k=>{
    const arr = grupos.get(k), ok = arr.filter(a=> infos.get(a.id).est === 'ok').length, ativo = configApp.projetoAtivo && configApp.projetoAtivo === k;
    const nome = k ? escHtml(k) : 'Sem projeto';
    return `<section class="anel-coluna${k ? '' : ' sem-projeto'}${ativo ? ' ativa' : ''}" aria-label="Projeto ${nome}"><header class="anel-coluna-cab"><span class="anel-coluna-nome" title="${nome}">${nome}</span><span class="anel-coluna-n">${arr.length}</span><span class="anel-coluna-sub">${ok} de ${arr.length} concluído${arr.length === 1 ? '' : 's'}</span></header><div class="anel-coluna-cards">${arr.map(htmlLinha).join('')}</div></section>`;
  }).join('');
  return `<div class="anel-colunas${ordem.length === 1 ? ' uma' : ''}" style="--nc:${ordem.length}">${cols}</div>`;
}

// Realces cujo bloco "Gerenciar" está aberto (sobrevive ao redesenho da lista).
const realcesMaisAbertos = new Set();
function alternarMaisRealce(id, aberto){ if(aberto) realcesMaisAbertos.add(id); else realcesMaisAbertos.delete(id); }
// Cartão de um realce na aba Realce: título e selos em cima, progresso, ações de envio em grade e o resto
// (plano, editar, remover…) recolhido em "Gerenciar", com texto em cada botão.
function htmlLinhaAnel(a, info){
  const ativo = a.id === anelAtivoId;
  const { itensA, pctA, est: estA } = info;
  const icoA = { ok:'✓', and:'◐', ini:'○' }[estA];
  const fav = ehFavoritoRealce(a.id), nome = escHtml(a.nome);
  const temFotos = checklistFuros.some(f=> (f.fotoUrl || (typeof fotosPendentes !== 'undefined' && fotosPendentes.has(f.id))) && itensA.some(c=>c.id===f.checklistLequeId));
  const sel = [
    a.tipoArea === 'ceu_aberto' ? '<span class="ar-nivel ar-cava" title="Área a céu aberto: só furos, sem leque">☀ Céu aberto</span>' : '',
    a.nivel ? `<span class="ar-nivel">${escHtml(a.nivel)}</span>` : '',
    `<span class="badge-orientacao ${a.orientacao || 'descendente'}" title="orientação do realce">${a.orientacao === 'ascendente' ? '↑ Ascendente' : '↓ Descendente'}</span>`,
    ativo ? '<span class="badge-ativo" title="o realce ativo é individual: só vale pra você">ativo p/ você</span>' : '',
    realceChecklistCompleto(a.id) ? '<span class="badge-completo" title="todos os leques do checklist estão completos">✓ 100%</span>' : '',
    a.detonado ? '<span class="badge-detonado">💥 Detonado</span>' : '',
    a.foraEstatisticas ? '<span class="badge-fora" title="este realce não entra em estatísticas, painel nem relatórios">📦 fora das estatísticas</span>' : ''
  ].filter(Boolean).join('');
  const b = (icone, rotulo, onclick, extra, titulo)=> `<button type="button" class="ar-btn ${extra || ''}" onclick="${onclick}"${titulo ? ` title="${escHtml(titulo)}"` : ''}><span class="ar-ico" aria-hidden="true">${icone}</span><span>${rotulo}</span></button>`;
  const envio = [
    b('💬', 'WhatsApp', `enviarRealceWhatsApp('${a.id}')`, '', 'enviar as informações deste realce pelo WhatsApp (sem PDF)'),
    b('📑', 'Relatórios', `abrirRelatoriosRealce('${a.id}')`, '', 'imagem, andamento e Relatório 2D deste realce, num só lugar'),
    temFotos ? b('📷', 'Fotos', `enviarFotosWhatsApp(checklistDoAnel('${a.id}').map(c=>c.id))`, '', 'enviar as fotos dos furos deste realce (como imagens)') : '',
    a.planoPath ? b('📄', 'Plano', `abrirPlano('${a.id}')`, '', 'abrir o PDF do plano de perfuração (fica guardado no aparelho)') : ''
  ].join('');
  const gerenciar = [
    b('💥', a.detonado ? 'Voltar para a lista' : 'Marcar como detonado', `alternarDetonado('${a.id}')`, a.detonado ? 'on' : '', a.detonado ? 'tira de detonado e volta para a lista de trabalho' : 'o realce já foi detonado: sai da lista e vai para a seção Detonados'),
    a.planoPath ? b('🧩', 'Criar leques do plano', `criarLequesDoPlano('${a.id}')`, 'so-gestor', 'lê o plano anexado e cria os leques e furos no checklist, com tela de conferência') : '',
    b('📎', a.planoPath ? 'Trocar / remover plano' : 'Anexar plano', `menuPlano('${a.id}')`, 'so-gestor', 'PDF do plano de perfuração deste realce'),
    b(a.ocultoWhatsapp ? '🙈' : '👁', a.ocultoWhatsapp ? 'Mostrar no WhatsApp' : 'Ocultar do WhatsApp', `toggleOcultoWhatsapp('${a.id}')`, a.ocultoWhatsapp ? 'on' : '', a.ocultoWhatsapp ? 'oculto na lista de WhatsApp — toque para mostrar' : 'visível na lista de WhatsApp — toque para ocultar'),
    b(a.foraEstatisticas ? '📦' : '📊', a.foraEstatisticas ? 'Voltar às estatísticas' : 'Tirar das estatísticas', `alternarForaEstatisticas('${a.id}')`, 'so-gestor' + (a.foraEstatisticas ? ' on' : ''), a.foraEstatisticas ? 'fora das estatísticas — toque para voltar a contar' : 'tirar das estatísticas (ex.: realce já detonado). Não apaga nada.'),
    b('✎', 'Editar', `editarAnel('${a.id}')`, 'so-gestor', 'editar nome, nível, projeto e orientação'),
    b('✕', 'Remover', `removerAnel('${a.id}')`, 'so-gestor perigo', 'remover realce')
  ].join('');
  const furosA = info.furosA || [];
  const nF = furosA.length, nPerf = furosA.filter(f=>f.perfilado).length, nTopo = furosA.filter(f=>f.topografado).length;
  const nAz = furosA.filter(f=> typeof furoTemAzimute === 'function' && furoTemAzimute(f)).length;
  const nums = nF ? `<span class="ar-n" title="furos perfilados">Perf <b>${nPerf}/${nF}</b></span><span class="ar-n" title="furos topografados">Topo <b>${nTopo}/${nF}</b></span><span class="ar-n" title="furos azimutados">Az <b>${nAz}/${nF}</b></span>` : '<span class="ar-n">sem furos no checklist</span>';
  const verMetros = localStorage.getItem('perfilagem-realce-metros') === '1';
  const metrosPerf = verMetros && nF ? furosA.filter(f=>f.perfilado).reduce((t,f)=> t + (typeof metrosPerfilFuro === 'function' ? metrosPerfilFuro(f) : (Number(f.metragem)||0)), 0) : 0;
  const metrosTxt = verMetros && nF ? `<span class="ar-n ar-met" title="metros perfilados neste realce (profundidade real; sem real, a planejada)">Perfilado <b>${metrosPerf.toLocaleString('pt-BR', { maximumFractionDigits:1 })} m</b></span>` : '';
  const aberto = realcesMaisAbertos.has(a.id);
  return `
    <div class="anel-row ar ar-c ${ativo ? 'ativo' : ''} ${a.foraEstatisticas ? 'fora-estat' : ''} ${a.detonado ? 'detonado' : ''} ${aberto ? 'mais-aberto' : ''}" data-anel-id="${a.id}" data-est="${estA}">
      <div class="ar-l1">
        <button type="button" class="fav-estrela ${fav ? 'on' : ''}" aria-pressed="${fav}" aria-label="${fav ? 'tirar ' + nome + ' dos fixados' : 'fixar ' + nome + ' no topo'}" title="${fav ? 'fixado no topo' : 'fixar no topo'}" onclick="alternarFavoritoRealce('${a.id}')">${fav ? '★' : '☆'}</button>
        <button type="button" class="ar-nome-btn" onclick="usarAnel('${a.id}')" title="${ativo ? 'abrir o Tratamento deste realce' : 'usar este realce e abrir o Tratamento'}">
          <span class="nome"><i class="lq-ico" data-est="${estA}" aria-hidden="true">${icoA}</i>${nome}</span>
        </button>
        ${ativo ? '<span class="badge-ativo" title="o realce ativo é individual: só vale pra você">ativo</span>' : ''}
        ${info.obstruido ? '<span class="badge-fora" title="tem furo obstruído">⚠ obstr.</span>' : ''}
        <button type="button" class="ar-mais-btn" aria-expanded="${aberto}" aria-label="mais opções de ${nome}" onclick="alternarMenuRealce('${a.id}', this)">⋯</button>
      </div>
      <div class="ar-l2">
        ${a.tipoArea === 'ceu_aberto' ? '<span class="ar-nivel ar-cava">☀ Céu aberto</span>' : ''}
        ${a.nivel ? `<span class="ar-nivel">${escHtml(a.nivel)}</span>` : ''}
        <span class="badge-orientacao ${a.orientacao || 'descendente'}" title="orientação do realce">${a.orientacao === 'ascendente' ? '↑ Asc.' : '↓ Desc.'}</span>
        ${itensA.length ? `<span class="ar-n">${itensA.length} leque${itensA.length===1?'':'s'}</span>` : ''}
        ${nums}${metrosTxt}
        ${realceChecklistCompleto(a.id) ? '<span class="badge-completo" title="todos os leques do checklist estão completos">✓ 100%</span>' : ''}
        ${a.detonado ? '<span class="badge-detonado" title="realce já detonado">💥 Detonado' + (a.detonadoEm ? ' ' + new Date(a.detonadoEm).toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit' }) : '') + '</span>' : ''}
        ${a.foraEstatisticas ? '<span class="badge-fora" title="não entra em estatísticas nem relatórios">📦 fora das estat.</span>' : ''}
      </div>
      ${itensA.length ? `<div class="lq-barra anel-barra" role="img" aria-label="${pctA}% concluído"><i style="width:${pctA}%"></i><span>${pctA}%</span></div>` : ''}
      <div class="ar-menu">
        <div class="ar-envio">${envio}</div>
        <div class="ar-grade">${gerenciar}</div>
      </div>
    </div>
  `;
}

// Um só lugar para os relatórios do realce (antes: Imagem no menu ⋯, Andamento e Relatório 2D no Tratamento).
function abrirRelatoriosRealce(id){
  const a = aneis.find(x=>x.id===id); if(!a) return;
  const root = el('modal-root'); if(!root) return;
  const op = (ico, tit, desc, fn)=> `<button type="button" class="ghost rr-op" data-rr="${fn}"><span class="rr-ico" aria-hidden="true">${ico}</span><span class="rr-tx"><b>${tit}</b><small>${desc}</small></span></button>`;
  root.innerHTML = `
    <div class="modal-overlay" id="modal-overlay">
      <div class="modal-box">
        <p style="font-weight:700;margin:0 0 10px;">Relatórios · ${escHtml(a.nome)}</p>
        <div class="rr-lista">
          ${op('🖼', 'Imagem do realce', 'situação dos leques e furos, para o WhatsApp', 'img')}
          ${op('📊', 'Andamento', 'resumo para a equipe: texto, WhatsApp ou PDF', 'and')}
          ${op('📐', 'Relatório 2D', 'PDF com imagem geral e tabela de furos por leque', '2d')}
        </div>
        <div class="modal-actions"><button class="ghost" id="rr-fechar">Fechar</button></div>
      </div>
    </div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  el('rr-fechar').onclick = fechar;
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  root.querySelectorAll('.rr-op').forEach(bt=> bt.onclick = ()=>{
    const k = bt.dataset.rr; fechar();
    if(k === 'img') enviarImagemRealce(id); else if(k === 'and') abrirAndamentoRealce(id); else abrirRelatorio2D(id);
  });
}

function alternarMenuRealce(id, btn){
  const row = btn.closest('.anel-row'); if(!row) return;
  const abre = !row.classList.contains('mais-aberto');
  row.classList.toggle('mais-aberto', abre);
  btn.setAttribute('aria-expanded', String(abre));
  alternarMaisRealce(id, abre);
}

function usarAnel(id){
  definirAnelAtivo(id);
  salvarLocal();
  renderAll();
  showToast('Realce ativo alterado.');
  mostrarView('perfilagem');
}

// Realce detonado: sai da lista de trabalho e vai para a seção "Detonados" (não apaga nada, nem mexe nas estatísticas).
function alternarDetonado(id){
  const a = aneis.find(x=>x.id===id); if(!a) return;
  const marcar = !a.detonado;
  const aplicar = (v)=>{
    a.detonado = v; a.detonadoEm = v ? new Date().toISOString() : null; a.detonadoPor = v ? nomeDoUsuario() : '';
    enfileirar('aneis', 'update', { id: a.id, detonado: a.detonado, detonado_em: a.detonadoEm, detonado_por: v ? a.detonadoPor : null });
    salvarLocal(); renderAll();
  };
  aplicar(marcar);
  if(marcar){ fogosDetonado(); showToast(`"${a.nome}" detonado. Foi para a seção Detonados.`, { tipo:'ok', acaoLabel:'Desfazer', onAcao:()=> aplicar(false) }); }
  else showToast(`"${a.nome}" voltou para a lista.`, { tipo:'ok' });
}
// Fogos discretos: algumas faíscas sobem e se abrem na parte de baixo da tela, por menos de 1,5 s.
function fogosDetonado(){
  if(typeof semMovimento === 'function' && semMovimento()) return;
  const cores = ['#f2a900', '#e8441a', '#ffd76a', '#7fd1ff'];
  [[.3, 0], [.7, 140]].forEach(([fx, atraso], k)=>{
    const cx = innerWidth * fx, cy = innerHeight * (k ? .42 : .5);
    for(let i = 0; i < 12; i++){
      const d = document.createElement('i'); d.setAttribute('aria-hidden', 'true');
      d.style.cssText = `position:fixed;left:${cx}px;top:${cy}px;width:5px;height:5px;border-radius:50%;background:${cores[i % cores.length]};pointer-events:none;z-index:3000;opacity:0`;
      document.body.appendChild(d);
      const ang = i / 12 * Math.PI * 2, dist = 46 + (i % 3) * 14;
      const an = d.animate([{ transform:'translate(0,0) scale(1)', opacity:1 }, { transform:`translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist + 18}px) scale(.3)`, opacity:0 }], { duration:900, delay:atraso, easing:'cubic-bezier(.15,.7,.3,1)', fill:'both' });
      an.onfinish = ()=> d.remove();
    }
  });
}

function alternarForaEstatisticas(id){
  if(!exigirGestor('tirar o realce das estatísticas')) return;
  const a = aneis.find(x=>x.id===id); if(!a) return;
  a.foraEstatisticas = !a.foraEstatisticas;
  enfileirar('aneis', 'update', { id: a.id, fora_estatisticas: a.foraEstatisticas });
  salvarLocal();
  renderAll();
  showToast(a.foraEstatisticas ? `"${a.nome}" saiu das estatísticas. Nada foi apagado; toque em 📦 para voltar.` : `"${a.nome}" voltou a entrar nas estatísticas.`, { tipo:'ok' });
}

function toggleOcultoWhatsapp(id){
  const a = aneis.find(x=>x.id===id);
  if(!a) return;
  a.ocultoWhatsapp = !a.ocultoWhatsapp;
  enfileirar('aneis', 'update', { id: a.id, oculto_whatsapp: a.ocultoWhatsapp });
  salvarLocal();
  renderAll();
  showToast(a.ocultoWhatsapp ? `"${a.nome}" agora fica oculto na lista de WhatsApp.` : `"${a.nome}" volta a aparecer na lista de WhatsApp.`);
}

async function removerAnel(id){
  if(!exigirGestor('remover realce')) return;
  const a = aneis.find(x=>x.id===id);
  if(!a) return;
  const lequesDoAnel = leques.filter(l=>l.anelId===id);
  const furosDoAnel = furos.filter(f=>lequesDoAnel.some(l=>l.id===f.lequeId));
  const msg = `Remover o realce "${a.nome}", ${lequesDoAnel.length} leque(s) e ${furosDoAnel.length} furo(s)?`;
  if(!(await confirmDialog(msg, 'Remover'))) return;

  const anelRemovido = { ...a };
  const lequesRemovidos = lequesDoAnel.map(l=>({ ...l }));
  const furosRemovidos = furosDoAnel.map(f=>({ ...f }));
  const eraAnelAtivo = anelAtivoId === id;

  aneis = aneis.filter(x=>x.id!==id);
  leques = leques.filter(l=>l.anelId!==id);
  furos = furos.filter(f=>!lequesDoAnel.some(l=>l.id===f.lequeId));

  lequesRemovidos.forEach(l=> removerDaFila('leques', l.id));
  furosRemovidos.forEach(f=> removerDaFila('furos', f.id));
  enfileirar('aneis', 'delete', { id });

  if(eraAnelAtivo){
    const restante = aneis[0];
    if(restante) definirAnelAtivo(restante.id);
    else anelAtivoId = null;
  }
  salvarLocal();
  renderAll();
  showToast(`Realce "${a.nome}" removido.`, {
    acaoLabel: 'Desfazer',
    onAcao: ()=> desfazerRemocaoAnel(anelRemovido, lequesRemovidos, furosRemovidos, eraAnelAtivo)
  });
}

function desfazerRemocaoAnel(anelRemovido, lequesRemovidos, furosRemovidos, eraAnelAtivo){
  if(aneis.some(a=>a.id===anelRemovido.id)) return; // já foi restaurado

  aneis.push(anelRemovido);
  restaurarNaFila('aneis', anelRemovido.id, { id: anelRemovido.id, nome: anelRemovido.nome, ativo: anelRemovido.ativo, nivel: anelRemovido.nivel, empresa_id: anelRemovido.empresaId });

  lequesRemovidos.forEach(l=>{
    leques.push(l);
    restaurarNaFila('leques', l.id, {
      id: l.id, anel_id: l.anelId, tipo: l.tipo, numero: l.numero, nome: l.nome,
      status: l.status, orientacao: l.orientacao, turno_numero: l.turnoNumero,
      turno_letra: l.turnoLetra, criado_por: l.criadoPor, foto_url: l.fotoUrl
    });
  });

  furosRemovidos.forEach(f=>{
    furos.push(f);
    restaurarNaFila('furos', f.id, {
      id: f.id, leque_id: f.lequeId, numero: f.numero, metragem_esperada: f.metragemEsperada,
      metragem_real: f.metragemReal, situacao: f.situacao, observacao: f.observacao, precisa_refazer: f.precisaRefazer
    });
  });

  if(eraAnelAtivo){ anelAtivoId = anelRemovido.id; gravarRealceAtivoDoUsuario(anelRemovido.id); }
  salvarLocal();
  renderAll();
  showToast(`Realce "${anelRemovido.nome}" restaurado.`);
}

function editAnelModal(anel){
  return new Promise(resolve=>{
    const root = el('modal-root');
    root.innerHTML = `
      <div class="modal-overlay" id="modal-overlay">
        <div class="modal-box">
          <p style="font-weight:700;">Editar realce</p>
          <div class="field" style="margin-bottom:14px;">
            <label for="edit-anel-nome">Nome</label>
            <input id="edit-anel-nome" type="text" value="${escHtml(anel.nome)}">
          </div>
          <div class="field" style="margin-bottom:16px;">
            <label for="edit-anel-nivel">Nível</label>
            <input id="edit-anel-nivel" type="text" value="${anel.nivel || ''}" placeholder="ex: N-125 TR6733">
          </div>
          <div class="field" style="margin-bottom:16px;">
            <label for="edit-anel-projeto">Projeto</label>
            <select id="edit-anel-projeto">
              <option value="">sem projeto</option>
              ${projetos.map(p=> `<option value="${escHtml(p.nome)}" ${anel.projeto===p.nome ? 'selected' : ''}>${escHtml(p.nome)}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="margin-bottom:16px;">
            <label for="edit-anel-orientacao">Orientação do realce</label>
            <select id="edit-anel-orientacao">
              <option value="descendente" ${anel.orientacao !== 'ascendente' ? 'selected' : ''}>↓ Descendente</option>
              <option value="ascendente" ${anel.orientacao === 'ascendente' ? 'selected' : ''}>↑ Ascendente</option>
            </select>
          </div>
          <label class="field pref-linha" style="margin-bottom:16px;">
            <input id="edit-anel-oculto-whatsapp" type="checkbox" ${anel.ocultoWhatsapp ? 'checked' : ''}>
            <span>Ocultar da lista de envio por WhatsApp (ex: realce já finalizado)</span>
          </label>
          <label class="field pref-linha" style="margin-bottom:16px;">
            <input id="edit-anel-fora-estatisticas" type="checkbox" ${anel.foraEstatisticas ? 'checked' : ''}>
            <span>Tirar das estatísticas, painel e relatórios (ex: realce já detonado). Não apaga nada.</span>
          </label>
          <div class="modal-actions">
            <button class="ghost" id="modal-cancelar">Cancelar</button>
            <button class="steel" id="modal-salvar">Salvar</button>
          </div>
        </div>
      </div>
    `;
    const fechar = (resultado)=>{ root.innerHTML = ''; resolve(resultado); };
    el('modal-cancelar').addEventListener('click', ()=> fechar(null));
    el('modal-overlay').addEventListener('click', (e)=>{ if(e.target.id === 'modal-overlay') fechar(null); });
    const salvar = ()=>{
      const nome = el('edit-anel-nome').value.trim();
      const nivel = el('edit-anel-nivel').value.trim();
      const projeto = el('edit-anel-projeto').value;
      const ocultoWhatsapp = el('edit-anel-oculto-whatsapp').checked;
      const foraEstatisticas = el('edit-anel-fora-estatisticas').checked;
      if(!nome){ showToast('Preencha o nome do realce.'); return; }
      fechar({ nome, nivel, projeto, ocultoWhatsapp, foraEstatisticas, orientacao: el('edit-anel-orientacao').value });
    };
    el('modal-salvar').addEventListener('click', salvar);
    el('edit-anel-nome').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); salvar(); } });
  });
}

function editarAnel(id){
  if(!exigirGestor('editar realce')) return;
  const a = aneis.find(x=>x.id===id);
  if(!a) return;
  editAnelModal(a).then(async resultado=>{
    if(!resultado) return;
    if(aneis.some(x=>x.id!==id && x.nome.toLowerCase()===resultado.nome.toLowerCase())){
      showToast(`Já existe um realce chamado "${resultado.nome}".`);
      return;
    }
    a.nome = resultado.nome;
    a.nivel = resultado.nivel;
    a.projeto = resultado.projeto;
    a.ocultoWhatsapp = resultado.ocultoWhatsapp;
    a.foraEstatisticas = resultado.foraEstatisticas;
    const mudouOrientacao = (a.orientacao || 'descendente') !== resultado.orientacao;
    a.orientacao = resultado.orientacao;
    enfileirar('aneis', 'update', { id: a.id, nome: a.nome, nivel: a.nivel, projeto: a.projeto, oculto_whatsapp: a.ocultoWhatsapp, fora_estatisticas: a.foraEstatisticas, orientacao: a.orientacao });
    const lequesDoRealce = leques.filter(l=>l.anelId===a.id && l.orientacao !== a.orientacao);
    if(mudouOrientacao && lequesDoRealce.length && await confirmDialog(`Aplicar "${a.orientacao}" também aos ${lequesDoRealce.length} leque(s) já criados deste realce?`, 'Aplicar a todos')){
      lequesDoRealce.forEach(l=>{ l.orientacao = a.orientacao; enfileirar('leques', 'update', { id: l.id, orientacao: a.orientacao }); });
    }
    if(a.id === anelAtivoId) sincronizarLocalComNivelDoAnel();
    salvarLocal();
    renderAll();
    showToast(`Realce "${a.nome}" atualizado.`);
  });
}

function criarAnel(){
  if(!exigirGestor('criar realces')) return;
  const campoNome = el('anel-nome');
  const nome = campoNome.value.trim();
  const nivel = el('anel-nivel').value.trim();
  // Não pergunta o projeto de novo aqui — o realce nasce direto no projeto
  // ativo escolhido em Config (se nenhum estiver ativo, nasce sem projeto).
  const projeto = configApp.projetoAtivo || '';
  campoNome.style.borderColor = '';
  el('anel-erro').textContent = '';
  if(!nome) return;
  if(aneis.some(a=>a.nome.toLowerCase() === nome.toLowerCase())){
    campoNome.style.borderColor = 'var(--rust)';
    el('anel-erro').textContent = `Já existe um realce chamado "${nome}". Escolha outro nome ou use o existente na lista abaixo.`;
    showToast('Já existe um realce com esse nome.');
    return;
  }
  const orientacao = (el('anel-orientacao') && el('anel-orientacao').value) || 'descendente';
  const tipoArea = (el('anel-tipo-area') && el('anel-tipo-area').value === 'ceu_aberto') ? 'ceu_aberto' : 'subterranea';
  const novoId = uuidv4();
  aneis.push({ id: novoId, nome, ativo: false, nivel, orientacao, projeto, ocultoWhatsapp: false, tipoArea });
  anelAtivoId = novoId;
  if(el('f-tipo')) el('f-tipo').value = '';
  if(el('f-situacao')) el('f-situacao').value = '';
  if(el('f-busca')) el('f-busca').value = '';
  sincronizarLocalComNivelDoAnel();
  enfileirar('aneis', 'insert', { id: novoId, nome, ativo: false, nivel, projeto, orientacao, tipo_area: tipoArea });
  // o FK exige o realce já gravado; o upsert tem debounce, então chega depois do insert
  gravarRealceAtivoDoUsuario(novoId);
  campoNome.value = '';
  el('anel-nivel').value = '';
  let importados = 0, metrosImp = 0;
  if(tipoArea === 'ceu_aberto'){
    const g = garantirGrupoCava(aneis.find(x=>x.id === novoId));
    if(cavaPlanilhaPendente && g){ importados = cavaImportarFuros(g.id, cavaPlanilhaPendente.furos); metrosImp = cavaPlanilhaPendente.metros; }
  }
  if(typeof cavaLimparPlanilha === 'function') cavaLimparPlanilha();
  const arqPlano = el('anel-plano') && el('anel-plano').files && el('anel-plano').files[0];
  if(el('anel-plano')){ el('anel-plano').value = ''; if(el('anel-plano-nome')) el('anel-plano-nome').textContent = 'Anexar plano (PDF)'; }
  salvarLocal();
  renderAll();
  showToast(importados ? `Realce criado com ${importados} furos importados (${fmtM(metrosImp)} m).` : 'Realce criado e definido como seu realce ativo.');
  mostrarView('perfilagem');
  // com o PDF do plano escolhido: anexa e já abre a conferência dos leques/furos
  if(arqPlano){
    const novo = aneis.find(x=>x.id === novoId);
    enviarPlano(novo, arqPlano, true).then(ok=>{
      if(!ok) showToast('Realce criado, mas o plano não foi anexado. Use "Anexar plano" no realce quando tiver sinal.', { tipo:'aviso' });
      importarPdfArquivo(arqPlano, novoId); // a leitura do PDF é local: funciona mesmo se o envio falhou
    });
  }
}
el('btn-criar-anel').addEventListener('click', criarAnel);
el('anel-nome').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); criarAnel(); } });

// ---------- Breadcrumb + painel de trabalho ----------
function renderBreadcrumb(){
  const anelAtivo = aneis.find(a=>a.id===anelAtivoId);
  const bc = el('breadcrumb');
  if(!anelAtivo){
    bc.innerHTML = `<span class="warn">Nenhum realce ativo — clique na aba "Realce" e crie ou selecione um.</span>`;
    return;
  }
  const lequeAberto = lequeAbertoDoAnel(anelAtivo.id);
  bc.innerHTML = `Realce <b>${escHtml(anelAtivo.nome)}</b>` +
    (lequeAberto
      ? ` <span class="arrow">›</span> leque aberto <b>${lequeCode(lequeAberto)}</b> (${tipoLabel(lequeAberto.tipo)})`
      : ` <span class="arrow">›</span> <span class="warn">nenhum leque aberto</span>`);
}

function renderPainelTrabalho(){
  const anelAtivo = aneis.find(a=>a.id===anelAtivoId);
  const painel = el('painel-trabalho');

  if(!anelAtivo){
    painel.style.display = 'none';
    return;
  }
  painel.style.display = '';

  if(ehCeuAberto(anelAtivo.id)) garantirGrupoCava(anelAtivo);
  const cava = ehCeuAberto(anelAtivo.id);
  aplicarTipoAreaNaTela();
  const lequeAberto = lequeAbertoDoAnel(anelAtivo.id);

  // Formulários recolhidos: abrem sozinhos quando há medição em andamento (para lançar furos) e fecham ao terminar.
  const detForms = el('perf-forms');
  if(detForms){
    const chave = lequeAberto ? lequeAberto.id : '';
    if(detForms.dataset.ultimo !== chave){ detForms.dataset.ultimo = chave; detForms.open = !!lequeAberto; }
    const rs = el('perf-forms-resumo');
    if(rs) rs.textContent = cava ? '＋ Adicionar furo' : lequeAberto ? `＋ Adicionar furos em ${lequeCode(lequeAberto)} (medição em andamento)` : '＋ Criar medição / adicionar furo';
  }

  const formLeque = el('form-leque');
  const boxAtual = el('leque-atual-box');
  if(lequeAberto){
    formLeque.style.display = 'none';
    el('leque-panel-title').textContent = 'Medição em andamento';
    const furosDoLeque = furos.filter(f=>f.lequeId===lequeAberto.id);
    const podeFinalizar = souDonoDoLeque(lequeAberto);
    boxAtual.innerHTML = cava ? '' : `
      <div class="leque-atual">
        <span class="code">${lequeCode(lequeAberto)}</span>
        <span>${tipoLabel(lequeAberto.tipo)}${lequeAberto.nome ? ' · '+escHtml(lequeAberto.nome) : ''}</span>
        <span class="hint">${furosDoLeque.length} furo(s) registrados</span>
        <span class="spacer"></span>
        ${podeFinalizar
          ? `<button class="danger" onclick="finalizarLeque('${lequeAberto.id}')">Finalizar leque</button>`
          : ''}
      </div>
    `;
  }else{
    formLeque.style.display = '';
    el('leque-panel-title').textContent = 'Criar Medição';
    el('btn-add-leque').textContent = tipoBotaoLabel(el('leque-tipo').value);
    boxAtual.innerHTML = '';
  }

  atualizarFaixaLeque(cava ? null : lequeAberto);
  const semLeque = !lequeAberto;
  ['furo-numero','furo-esperada','furo-real','furo-situacao','furo-observacao','btn-add-furo'].forEach(id=> el(id).disabled = semLeque);
  document.querySelectorAll('#furo-situacao-botoes button').forEach(b=> b.disabled = semLeque);
  el('furo-hint').style.display = semLeque ? 'block' : 'none';
}

el('btn-escolher-foto-leque').addEventListener('click', ()=> el('leque-foto-input').click());
el('leque-foto-input').addEventListener('change', ()=>{
  const arquivo = el('leque-foto-input').files[0];
  el('leque-foto-nome-arquivo').textContent = arquivo ? `✓ ${arquivo.name}` : '';
});

function criarLeque(){
  if(!exigirGestor('criar leques')) return;
  const anelAtivo = aneis.find(a=>a.id===anelAtivoId);
  if(!anelAtivo) return;
  const tipo = el('leque-tipo').value;
  const numero = normalizarNumero(el('leque-numero').value.trim());
  if(!numero) return;
  const duplicado = leques.some(l=>l.anelId===anelAtivo.id && l.tipo===tipo && l.numero===numero);
  if(duplicado){
    showToast(`Já existe ${PREFIXO[tipo]}${numero} neste realce.`);
    return;
  }
  const chipOrientacao = document.querySelector('#leque-orientacao-group .chip.active');
  const orientacao = chipOrientacao ? chipOrientacao.dataset.val : 'ascendente';
  const novoId = uuidv4();
  const nome = el('leque-nome').value.trim() || null;
  const criadoPor = usuarioAtual ? usuarioAtual.id : null;
  const novoLeque = {
    id: novoId, anelId: anelAtivo.id, tipo, numero, nome, status: 'aberto', orientacao,
    turnoNumero: null, turnoLetra: null, criadoPor, fotoUrl: null
  };
  leques.push(novoLeque);
  CARDS_NOVOS.add(novoId);
  enfileirar('leques', 'insert', {
    id: novoId, anel_id: anelAtivo.id, tipo, numero, nome, status: 'aberto', orientacao,
    criado_por: criadoPor
  });

  const arquivoFoto = el('leque-foto-input').files[0];
  if(arquivoFoto) enviarFotoLeque(novoLeque, arquivoFoto);
  el('leque-foto-input').value = '';
  el('leque-foto-nome-arquivo').textContent = '';

  el('leque-numero').value = '';
  el('leque-nome').value = '';
  salvarLocal();
  renderAll();
  showToast(`Leque ${lequeCode(novoLeque)} criado e aberto.`);
}
el('btn-add-leque').addEventListener('click', criarLeque);
el('leque-tipo').addEventListener('change', ()=>{ el('btn-add-leque').textContent = tipoBotaoLabel(el('leque-tipo').value); });
document.querySelectorAll('#leque-orientacao-group .chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('#leque-orientacao-group .chip').forEach(c=> c.classList.remove('active'));
    chip.classList.add('active');
  });
});
['leque-numero','leque-nome'].forEach(id=>{
  el(id).addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); criarLeque(); } });
});

async function finalizarLeque(id){
  const l = leques.find(x=>x.id===id);
  if(!l) return;
  if(!souDonoDoLeque(l)){
    showToast('Só quem criou este leque pode finalizá-lo.');
    return;
  }
  const qtd = furos.filter(f=>f.lequeId===id).length;
  if(!(await confirmDialog(`Finalizar o leque ${lequeCode(l)}${qtd ? ' com '+qtd+' furo(s)' : ' sem nenhum furo'}? Você poderá reabri-lo depois se precisar.`, 'Finalizar'))) return;
  l.status = 'fechado';
  enfileirar('leques', 'update', { id: l.id, status: 'fechado' });
  salvarLocal();
  renderAll();
  brilharBorda(document.querySelector(`.leque-group[data-leque-id="${l.id}"]`), true);
  showToast(`Leque ${lequeCode(l)} finalizado.`);
}

async function reabrirLeque(id){
  const l = leques.find(x=>x.id===id);
  if(!l) return;
  if(!souDonoDoLeque(l)){
    showToast('Só quem criou este leque pode reabri-lo.');
    return;
  }
  const outroAberto = lequeAbertoDoAnel(l.anelId);
  if(outroAberto && outroAberto.id !== l.id){
    if(!(await confirmDialog(`O leque ${lequeCode(outroAberto)} está aberto neste realce. Finalizá-lo e reabrir ${lequeCode(l)}?`, 'Reabrir'))) return;
    outroAberto.status = 'fechado';
    enfileirar('leques', 'update', { id: outroAberto.id, status: 'fechado' });
  }
  l.status = 'aberto';
  enfileirar('leques', 'update', { id: l.id, status: 'aberto' });
  salvarLocal();
  renderAll();
  brilharBorda(document.querySelector(`.leque-group[data-leque-id="${l.id}"]`), false, '#e0a21b');
  showToast(`Leque ${lequeCode(l)} reaberto.`);
}

// Furos de produção raramente passam de uns 30-40m — acima disso é bem provável
// que seja erro de digitação (ex: "90" em vez de "9.0", ou um zero sobrando).
// Não bloqueia — só confirma antes de salvar, pra pegar o typo sem travar quem
// realmente tem um furo fora do padrão.
const LIMITE_METRAGEM_SUSPEITA = 50;
function metragemPareceEstranha(valor){
  return valor > LIMITE_METRAGEM_SUSPEITA;
}
async function confirmarMetragemSuspeita(metragemEsperada, metragemReal){
  if(!metragemPareceEstranha(metragemEsperada) && !metragemPareceEstranha(metragemReal)) return true;
  const maior = Math.max(metragemEsperada, metragemReal);
  return confirmDialog(
    `${fmt1(maior)}m é bem mais que o normal — confere se não faltou um ponto decimal (ex: "90" em vez de "9.0") antes de continuar.`,
    'Salvar assim mesmo'
  );
}

async function adicionarFuro(){
  const anelAtivo = aneis.find(a=>a.id===anelAtivoId);
  if(!anelAtivo) return;
  const lequeAberto = lequeAbertoDoAnel(anelAtivo.id);
  if(!lequeAberto) return;
  const numero = normalizarNumero(el('furo-numero').value.trim());
  if(!numero) return;
  const duplicado = furos.some(f=>f.lequeId===lequeAberto.id && f.numero===numero);
  if(duplicado){
    showToast(`Já existe o furo ${lequeCode(lequeAberto)}F${numero} neste leque.`);
    return;
  }
  const metragemEsperada = parseFloat(el('furo-esperada').value);
  const metragemReal = parseFloat(el('furo-real').value);
  if(isNaN(metragemEsperada) || isNaN(metragemReal)) return;
  if(!(await confirmarMetragemSuspeita(metragemEsperada, metragemReal))) return;
  const situacao = el('furo-situacao').value;
  const observacao = el('furo-observacao').value.trim();

  const novoId = uuidv4();
  const novoFuro = { id: novoId, lequeId: lequeAberto.id, numero, metragemEsperada, metragemReal, situacao, observacao, precisaRefazer: false, ts: new Date().toISOString() };
  furos.push(novoFuro);
  enfileirar('furos', 'insert', {
    id: novoId, leque_id: lequeAberto.id, numero, metragem_esperada: metragemEsperada, metragem_real: metragemReal, situacao, observacao
  });

  el('furo-numero').value = '';
  el('furo-esperada').value = '';
  el('furo-real').value = '';
  el('furo-observacao').value = '';
  el('furo-situacao').value = 'livre';
  sincronizarSituacaoBotoes(); atualizarDiferencaFuro();
  el('furo-numero').focus();
  salvarLocal();
  renderAll();
  showToast(`Furo ${furoCode(lequeAberto, novoFuro)} registrado.`);
}
el('btn-add-furo').addEventListener('click', adicionarFuro);
// Enter pula pro próximo campo (como Tab) em vez de tentar salvar toda hora —
// antes, apertar Enter em "Número" já tentava enviar o furo e falhava calado
// porque Esperada/Real ainda estavam vazios.
const ORDEM_CAMPOS_FURO = ['furo-numero','furo-esperada','furo-real'];
ORDEM_CAMPOS_FURO.forEach((id, i)=>{
  el(id).addEventListener('keydown', (e)=>{
    if(e.key !== 'Enter') return;
    e.preventDefault();
    const proximo = ORDEM_CAMPOS_FURO[i+1];
    if(proximo) el(proximo).focus();
    else adicionarFuro();
  });
});

// Restaura um furo removido. Se a exclusão ainda estava só na fila local (nunca
// chegou a sincronizar), simplesmente cancela ela — o furo no servidor nem chegou
// a ser tocado. Só faz um "insert" novo se realmente não tinha mais nada pendente
// pra cancelar (furo criado e removido na mesma sessão, por exemplo).
// Restaura algo apagado, do jeito seguro pra fila de sincronização: se a exclusão
// ainda estava só pendente localmente (nunca chegou a sincronizar), simplesmente
// cancela ela — o registro no servidor nem foi tocado. Só manda um "insert" novo
// se realmente não tinha mais nada pra cancelar (criado e removido na mesma sessão).
// Usada pelo "Desfazer" — como não há mais fila, a remoção já foi enviada
// (ou tentada) na hora em que aconteceu, então desfazer sempre significa
// recriar o registro no servidor, nunca "cancelar" algo que ainda não saiu.
function restaurarNaFila(tabela, id, payloadInsert){
  enfileirar(tabela, 'insert', payloadInsert);
}

function desfazerRemocaoFuro(furoRemovido){
  if(furos.some(f=>f.id===furoRemovido.id)) return; // já foi restaurado (ex: clique duplo)
  furos.push(furoRemovido);
  restaurarNaFila('furos', furoRemovido.id, {
    id: furoRemovido.id, leque_id: furoRemovido.lequeId, numero: furoRemovido.numero,
    metragem_esperada: furoRemovido.metragemEsperada, metragem_real: furoRemovido.metragemReal,
    situacao: furoRemovido.situacao, observacao: furoRemovido.observacao, precisa_refazer: furoRemovido.precisaRefazer
  });
  salvarLocal();
  renderAll();
  showToast('Remoção desfeita.');
}

async function removerFuro(id){
  if(!exigirGestor('remover furo')) return;
  const f = furos.find(x=>x.id===id);
  const l = f ? leques.find(x=>x.id===f.lequeId) : null;
  if(!souDonoDoLeque(l)){
    showToast('Só quem criou este leque pode remover os furos dele.');
    return;
  }
  if(!f) return;
  const codigo = l ? furoCode(l, f) : `furo nº ${f.numero}`;
  if(!(await confirmDialog(`Remover o furo ${codigo}?`, 'Remover'))) return;

  const furoRemovido = { ...f }; // cópia, pra dar pra restaurar se a pessoa clicar em "Desfazer"
  furos = furos.filter(f=>f.id!==id);
  enfileirar('furos', 'delete', { id });
  salvarLocal();
  renderAll();

  showToast(`Furo ${codigo} removido.`, {
    acaoLabel: 'Desfazer',
    onAcao: ()=> desfazerRemocaoFuro(furoRemovido)
  });
}

async function removerLeque(id){
  if(!exigirGestor('remover leque')) return;
  const l = leques.find(x=>x.id===id);
  if(!l) return;
  if(!souDonoDoLeque(l)){
    showToast('Só quem criou este leque pode removê-lo.');
    return;
  }
  const furosDoLeque = furos.filter(f=>f.lequeId===id);
  const qtd = furosDoLeque.length;
  if(!(await confirmDialog(`Remover o leque ${lequeCode(l)} e seus ${qtd} furo(s)?`, 'Remover'))) return;

  const lequeRemovido = { ...l };
  const furosRemovidos = furosDoLeque.map(f=>({ ...f }));

  leques = leques.filter(x=>x.id!==id);
  furos = furos.filter(f=>f.lequeId!==id);
  furosDoLeque.forEach(f=> removerDaFila('furos', f.id));
  enfileirar('leques', 'delete', { id });

  salvarLocal();
  renderAll();
  showToast(`Leque ${lequeCode(l)} removido.`, {
    acaoLabel: 'Desfazer',
    onAcao: ()=> desfazerRemocaoLeque(lequeRemovido, furosRemovidos)
  });
}

function desfazerRemocaoLeque(lequeRemovido, furosRemovidos){
  if(leques.some(l=>l.id===lequeRemovido.id)) return; // já foi restaurado
  leques.push(lequeRemovido);
  restaurarNaFila('leques', lequeRemovido.id, {
    id: lequeRemovido.id, anel_id: lequeRemovido.anelId, tipo: lequeRemovido.tipo,
    numero: lequeRemovido.numero, nome: lequeRemovido.nome, status: lequeRemovido.status,
    orientacao: lequeRemovido.orientacao, turno_numero: lequeRemovido.turnoNumero,
    turno_letra: lequeRemovido.turnoLetra, criado_por: lequeRemovido.criadoPor, foto_url: lequeRemovido.fotoUrl
  });

  furosRemovidos.forEach(f=>{
    furos.push(f);
    restaurarNaFila('furos', f.id, {
      id: f.id, leque_id: f.lequeId, numero: f.numero, metragem_esperada: f.metragemEsperada,
      metragem_real: f.metragemReal, situacao: f.situacao, observacao: f.observacao, precisa_refazer: f.precisaRefazer
    });
  });

  salvarLocal();
  renderAll();
  showToast(`Leque ${lequeCode(lequeRemovido)} e ${furosRemovidos.length} furo(s) restaurados.`);
}

function mapProjeto(row){ return { id: row.id, nome: row.nome, ts: row.criado_em }; }
function carregarProjetosLocal(){
  try{
    const raw = localStorage.getItem(PROJETOS_LOCAL_KEY);
    projetos = raw ? JSON.parse(raw) : [];
  }catch(e){ projetos = []; }
}
function salvarProjetosLocal(){
  try{ localStorage.setItem(PROJETOS_LOCAL_KEY, JSON.stringify(projetos)); }catch(e){}
}

// Preenche os dois seletores de projeto (criar realce + editar realce, esse
// segundo só quando o modal estiver aberto) com a lista atual.
function preencherSelectsDeProjeto(){
  // O seletor de projeto ativo já está logo acima, na mesma tela — esse
  // aviso só confirma qual projeto o novo realce vai herdar.
  const avisoAoCriar = el('anel-projeto-ativo-aviso');
  if(avisoAoCriar){
    avisoAoCriar.textContent = configApp.projetoAtivo
      ? `Vai ser criado no projeto ativo: "${configApp.projetoAtivo}".`
      : `Nenhum projeto ativo escolhido acima — vai ser criado sem projeto associado.`;
  }
  const selectAtivo = el('anel-projeto-ativo');
  if(selectAtivo){
    selectAtivo.innerHTML = `<option value="">Todos os projetos</option>` +
      projetos.map(p=> `<option value="${escHtml(p.nome)}" ${configApp.projetoAtivo===p.nome ? 'selected' : ''}>${escHtml(p.nome)}</option>`).join('');
  }
}

function renderProjetosConfig(){
  const lista = el('config-projetos-list');
  const vazio = el('config-projetos-vazio');
  if(!lista) return;
  if(projetos.length === 0){
    lista.innerHTML = '';
    if(vazio) vazio.style.display = 'block';
  }else{
    if(vazio) vazio.style.display = 'none';
    lista.innerHTML = projetos.map(p=>`
      <div class="obs-item">
        <span class="texto">${escHtml(p.nome)}</span>
        <button class="icon icon-remover so-gestor" onclick="removerProjeto('${p.id}')" title="remover">✕</button>
      </div>
    `).join('');
  }
  preencherSelectsDeProjeto();
}

function adicionarProjeto(){
  const campo = el('config-novo-projeto-input');
  const nome = campo.value.trim();
  if(!nome) return;
  if(projetos.some(p=>p.nome.toLowerCase()===nome.toLowerCase())){
    showToast('Já existe um projeto com esse nome.');
    return;
  }
  const novoId = uuidv4();
  projetos.push({ id: novoId, nome, ts: new Date().toISOString() });
  enfileirar('projetos', 'insert', { id: novoId, nome });
  campo.value = '';
  campo.focus();
  salvarProjetosLocal();
  renderProjetosConfig();
  showToast('Projeto adicionado.');
}
el('btn-add-projeto').addEventListener('click', adicionarProjeto);
el('config-novo-projeto-input').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); adicionarProjeto(); } });

async function removerProjeto(id){
  if(!exigirGestor('remover projeto')) return;
  const p = projetos.find(x=>x.id===id);
  if(!p) return;
  const emUso = aneis.some(a=>a.projeto===p.nome);
  const aviso = emUso
    ? `Remover o projeto "${p.nome}"? Ele ainda está associado a algum realce — remover aqui não muda os realces já criados, só deixa de aparecer como opção nova.`
    : `Remover o projeto "${p.nome}"?`;
  if(!(await confirmDialog(aviso, 'Remover'))) return;
  projetos = projetos.filter(x=>x.id!==id);
  // as equipes (e a produtividade lançada) do projeto saem junto
  const equipesDoProj = equipes.filter(e=>e.projeto===p.nome);
  if(equipesDoProj.length){
    const ids = new Set(equipesDoProj.map(e=>e.id));
    equipes = equipes.filter(e=>!ids.has(e.id));
    lancamentosProd = lancamentosProd.filter(r=>!ids.has(r.equipeId));
    equipesDoProj.forEach(e=> enfileirar('equipes', 'delete', { id: e.id }));
    salvarEquipesLocal(); salvarProdutividadeLocal();
  }
  enfileirar('projetos', 'delete', { id });
  salvarProjetosLocal();
  renderProjetosConfig();
  showToast('Projeto removido.', {
    acaoLabel: 'Desfazer',
    onAcao: ()=> desfazerRemocaoProjeto(p)
  });
}

function desfazerRemocaoProjeto(projetoRemovido){
  if(projetos.some(p=>p.id===projetoRemovido.id)) return; // já foi restaurado
  projetos.push(projetoRemovido);
  restaurarNaFila('projetos', projetoRemovido.id, { id: projetoRemovido.id, nome: projetoRemovido.nome });
  salvarProjetosLocal();
  renderProjetosConfig();
  showToast('Projeto restaurado.');
}

function mapAnel(row){ return { tipoArea: row.tipo_area === 'ceu_aberto' ? 'ceu_aberto' : 'subterranea', id: row.id, nome: row.nome, ativo: row.ativo, nivel: row.nivel || '', orientacao: row.orientacao || 'descendente', projeto: row.projeto || '', empresaId: row.empresa_id || null, ocultoWhatsapp: !!row.oculto_whatsapp, foraEstatisticas: !!row.fora_estatisticas, planoPath: row.plano_path || '', planoNome: row.plano_nome || '', planoEm: row.plano_atualizado_em || '', arquivosOk: !!row.arquivos_ok, arquivosOkEm: row.arquivos_ok_em || null, arquivosOkPor: row.arquivos_ok_por || '', detonado: !!row.detonado, detonadoEm: row.detonado_em || null, detonadoPor: row.detonado_por || '' }; }
function mapLeque(row){ return { id: row.id, anelId: row.anel_id, tipo: row.tipo, numero: row.numero, nome: row.nome, status: row.status, orientacao: row.orientacao || 'ascendente', turnoNumero: row.turno_numero, turnoLetra: row.turno_letra, criadoPor: row.criado_por || null, fotoUrl: row.foto_url || null }; }
// ---------- Realce a céu aberto (cava): não tem leque, só furos ----------
// Por baixo dos panos o realce ganha um único grupo interno (tipo 'cava', sem número) que guarda os furos;
// a interface esconde o leque e mostra só "Furos".
function ehCeuAberto(anelId){ const a = aneis.find(x=>x.id === anelId); return !!a && a.tipoArea === 'ceu_aberto'; }
function grupoCavaChecklist(anelId){ return checklistLeques.find(c=>c.anelId === anelId && c.tipo === 'cava') || null; }
function garantirGrupoCava(anel){
  if(!anel) return null;
  let c = grupoCavaChecklist(anel.id);
  if(!c){
    const id = uuidv4(), ts = new Date().toISOString();
    c = { id, anelId: anel.id, tipo: 'cava', numero: '', perfilado: false, observacao: '', localizacao: '', ts };
    checklistLeques.push(c);
    salvarChecklistLocal();
    inserirLequesEFuros([{ id, anel_id: anel.id, tipo: 'cava', numero: '', perfilado: false, localizacao: null, criado_em: ts }], []);
  }
  if(!leques.some(l=>l.anelId === anel.id && l.tipo === 'cava')){
    const lid = uuidv4(), criadoPor = usuarioAtual ? usuarioAtual.id : null;
    leques.push({ id: lid, anelId: anel.id, tipo: 'cava', numero: '', nome: null, status: 'aberto', orientacao: anel.orientacao || 'descendente', turnoNumero: null, turnoLetra: null, criadoPor, fotoUrl: null });
    enfileirar('leques', 'insert', { id: lid, anel_id: anel.id, tipo: 'cava', numero: '', nome: null, status: 'aberto', orientacao: anel.orientacao || 'descendente', criado_por: criadoPor });
    salvarLocal();
  }
  return c;
}
// Ajusta os formulários ao tipo do realce ativo (chamado a cada renderização).
function aoMudarTipoAreaAnel(){
  const cava = el('anel-tipo-area') && el('anel-tipo-area').value === 'ceu_aberto';
  const o = el('anel-orientacao'); if(o) o.style.display = cava ? 'none' : '';
  const p = document.querySelector('.anel-plano-lbl'); if(p) p.style.display = cava ? 'none' : '';
  const fl = document.querySelector('.anel-furos-lbl'); if(fl) fl.style.display = cava ? '' : 'none';
  if(!cava && typeof cavaLimparPlanilha === 'function') cavaLimparPlanilha(); else { const rs = el('anel-furos-resumo'); if(rs) rs.style.display = cava ? '' : 'none'; }
  const n = el('anel-nivel'); if(n) n.placeholder = cava ? 'bancada / cota, ex: Bancada 420' : 'nível, ex: N-125 TR6733';
}
function aplicarTipoAreaNaTela(){
  const cava = ehCeuAberto(anelAtivoId);
  document.body.classList.toggle('area-ceu-aberto', cava);
  const t = document.querySelector('#checklist-adicionar > summary'); if(t) t.textContent = cava ? '＋ Adicionar furos' : '＋ Adicionar leques ao checklist';
  const ft = document.querySelector('#checklist-adicionar .ck-form-titulo'); if(ft) ft.textContent = cava ? 'Novos furos' : 'Novo leque';
  const b = el('btn-add-checklist'); if(b) b.textContent = cava ? '+ Adicionar furos' : '+ Adicionar ao checklist';
  const bu = el('checklist-busca'); if(bu) bu.placeholder = cava ? 'Furo (12)' : 'Leque (12) ou leque.furo (12.5)';
  const tt = document.querySelector('#view-checklist .view-card-label'); if(tt && /CHECKLIST DE|Checklist de/i.test(tt.textContent) ) tt.textContent = cava ? 'Checklist de furos' : 'Checklist de leques';
}
function mapChecklistLeque(row){ return { id: row.id, anelId: row.anel_id, tipo: row.tipo, numero: row.numero, perfilado: !!row.perfilado, observacao: row.observacao || '', localizacao: row.localizacao || '', perfiladoPor: row.perfilado_por || '', liberado: !!row.liberado_tratamento, liberadoEm: row.liberado_em || null, liberadoPor: row.liberado_por || '', tratado: !!row.tratado, tratadoEm: row.tratado_em || null, tratadoPor: row.tratado_por || '', ordem: row.ordem != null ? Number(row.ordem) : null, equipePerfId: row.equipe_perfilagem_id || null, equipeTopoId: row.equipe_topografia_id || null, equipePerfManual: !!row.equipe_perfilagem_manual, equipeTopoManual: !!row.equipe_topografia_manual, observacao: row.observacao || '', ts: row.criado_em }; }
function mapChecklistFuro(row){ return { oculto: !!row.oculto, azimuteOk: !!row.azimute_ok, azimuteEm: row.azimute_em || null, obstruidoEm: row.obstruido_em || null, id: row.id, checklistLequeId: row.checklist_leque_id, numero: row.numero, perfilado: !!row.perfilado, topografado: !!row.topografado, metragem: row.metragem != null ? Number(row.metragem) : null, perfiladoEm: row.perfilado_em || null, topografadoEm: row.topografado_em || null, obstruido: row.obstruido || '', perfiladoPor: row.perfilado_por || '', topografadoPor: row.topografado_por || '', obstruidoPor: row.obstruido_por || '', equipePerfId: row.equipe_perfilagem_id || null, equipeTopoId: row.equipe_topografia_id || null, equipeObsId: row.equipe_obstrucao_id || null, equipeAzId: row.equipe_azimute_id || null, metragemEsperada: row.metragem_esperada != null ? Number(row.metragem_esperada) : null, obstruidoMotivo: row.obstruido_motivo || '', azimute: row.azimute != null ? Number(row.azimute) : null, observacao: row.observacao || '', desvioCm: row.desvio_cm != null ? Number(row.desvio_cm) : null, obsTratamento: row.obs_tratamento || '', fotoUrl: row.foto_url || '', leste: row.leste != null ? Number(row.leste) : null, norte: row.norte != null ? Number(row.norte) : null, cota: row.cota != null ? Number(row.cota) : null, mergulho: row.mergulho != null ? Number(row.mergulho) : null, bocaDx: row.boca_dx != null ? Number(row.boca_dx) : null, bocaDy: row.boca_dy != null ? Number(row.boca_dy) : null, bocaDz: row.boca_dz != null ? Number(row.boca_dz) : null, bocaEm: row.boca_em || null, ts: row.criado_em }; }

function carregarChecklistLocal(){
  try{
    const raw = localStorage.getItem(CHECKLIST_LOCAL_KEY);
    checklistLeques = raw ? JSON.parse(raw) : [];
  }catch(e){ checklistLeques = []; }
}
function salvarChecklistLocal(){
  try{ localStorage.setItem(CHECKLIST_LOCAL_KEY, JSON.stringify(checklistLeques)); }catch(e){}
}
function carregarChecklistFurosLocal(){
  try{
    const raw = localStorage.getItem(CHECKLIST_FUROS_LOCAL_KEY);
    checklistFuros = raw ? JSON.parse(raw) : [];
  }catch(e){ checklistFuros = []; }
}
function salvarChecklistFurosLocal(){
  try{ localStorage.setItem(CHECKLIST_FUROS_LOCAL_KEY, JSON.stringify(checklistFuros)); }catch(e){}
}
// Furos que aparecem para tratar (os escondidos pela seleção da cava ficam de fora das listas e do progresso).
function checklistFurosDoLeque(checklistLequeId){
  return checklistFuros
    .filter(f=>f.checklistLequeId===checklistLequeId && !f.oculto)
    .sort((a,b)=> a.numero.localeCompare(b.numero, undefined, {numeric:true}));
}
function checklistFurosDoLequeTodos(checklistLequeId){
  return checklistFuros
    .filter(f=>f.checklistLequeId===checklistLequeId)
    .sort((a,b)=> a.numero.localeCompare(b.numero, undefined, {numeric:true}));
}

function mapObservacaoGeralChecklist(row){ return { id: row.id, anelId: row.anel_id, texto: row.texto, ts: row.criado_em }; }
function carregarChecklistObsGeralLocal(){
  try{
    const raw = localStorage.getItem(CHECKLIST_OBS_GERAL_LOCAL_KEY);
    checklistObservacoesGerais = raw ? JSON.parse(raw) : [];
  }catch(e){ checklistObservacoesGerais = []; }
}
function salvarChecklistObsGeralLocal(){
  try{ localStorage.setItem(CHECKLIST_OBS_GERAL_LOCAL_KEY, JSON.stringify(checklistObservacoesGerais)); }catch(e){}
}
function checklistObsGeraisDoAnel(anelId){
  return checklistObservacoesGerais
    .filter(o=>o.anelId===anelId)
    .sort((a,b)=> new Date(a.ts) - new Date(b.ts));
}

function renderObservacoesGeraisChecklist(){
  const lista = el('checklist-obs-geral-list');
  const vazio = el('checklist-obs-geral-vazio');
  if(!lista) return;
  const obs = anelAtivoId ? checklistObsGeraisDoAnel(anelAtivoId) : [];
  if(obs.length === 0){
    lista.innerHTML = '';
    if(vazio) vazio.style.display = 'block';
    return;
  }
  if(vazio) vazio.style.display = 'none';
  lista.innerHTML = obs.map(o=>`
    <div class="obs-item">
      <span class="texto">${escHtml(o.texto)}</span>
      <button class="icon icon-editar" onclick="editarObservacaoGeralChecklist('${o.id}')" title="editar">✎</button>
      <button class="icon icon-remover" onclick="removerObservacaoGeralChecklist('${o.id}')" title="remover">✕</button>
    </div>
  `).join('');
}

function adicionarObservacaoGeralChecklist(){
  if(!anelAtivoId){ showToast('Selecione um realce primeiro.'); return; }
  const campo = el('checklist-obs-geral-input');
  const texto = campo.value.trim();
  if(!texto) return;
  const novoId = uuidv4();
  const novaObs = { id: novoId, anelId: anelAtivoId, texto, ts: new Date().toISOString() };
  checklistObservacoesGerais.push(novaObs);
  enfileirar('checklist_observacoes_gerais', 'insert', { id: novoId, anel_id: anelAtivoId, texto });
  campo.value = '';
  campo.focus();
  salvarChecklistObsGeralLocal();
  renderObservacoesGeraisChecklist();
  showToast('Observação geral adicionada.');
}
el('btn-add-checklist-obs-geral').addEventListener('click', adicionarObservacaoGeralChecklist);
el('checklist-obs-geral-input').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); adicionarObservacaoGeralChecklist(); } });

async function editarObservacaoGeralChecklist(id){
  const o = checklistObservacoesGerais.find(x=>x.id===id);
  if(!o) return;
  const novoTexto = await editarObservacaoModal(o.texto);
  if(novoTexto === null || novoTexto === o.texto) return;
  o.texto = novoTexto;
  enfileirar('checklist_observacoes_gerais', 'update', { id: o.id, texto: novoTexto });
  salvarChecklistObsGeralLocal();
  renderObservacoesGeraisChecklist();
  showToast('Observação atualizada.');
}

async function removerObservacaoGeralChecklist(id){
  const o = checklistObservacoesGerais.find(x=>x.id===id);
  if(!o) return;
  if(!(await confirmDialog('Remover esta observação geral?', 'Remover'))) return;
  checklistObservacoesGerais = checklistObservacoesGerais.filter(x=>x.id!==id);
  enfileirar('checklist_observacoes_gerais', 'delete', { id });
  salvarChecklistObsGeralLocal();
  renderObservacoesGeraisChecklist();
  showToast('Observação removida.', {
    acaoLabel: 'Desfazer',
    onAcao: ()=> desfazerRemocaoObservacaoGeralChecklist(o)
  });
}

function desfazerRemocaoObservacaoGeralChecklist(obsRemovida){
  if(checklistObservacoesGerais.some(o=>o.id===obsRemovida.id)) return; // já foi restaurado
  checklistObservacoesGerais.push(obsRemovida);
  restaurarNaFila('checklist_observacoes_gerais', obsRemovida.id, {
    id: obsRemovida.id, anel_id: obsRemovida.anelId, texto: obsRemovida.texto
  });
  salvarChecklistObsGeralLocal();
  renderObservacoesGeraisChecklist();
  showToast('Observação restaurada.');
}

// Leques na ordem em que foram colocados no checklist (não em ordem alfabética).
// Leques criados juntos (mesma faixa, enviados em paralelo ao servidor) chegam com
// horários quase iguais e embaralhados; por isso, os que ficaram a menos de 0,4 s
// um do outro contam como um mesmo "lote" e dentro dele vão em ordem numérica.
function ordenarPorInsercao(lista){
  const comTempo = lista.map((c, i)=> ({ c, i, t: c.ts ? new Date(c.ts).getTime() : 0 }))
    .sort((a, b)=> (a.t - b.t) || (a.i - b.i));
  let lote = 0, anterior = null;
  comTempo.forEach(x=>{
    if(anterior !== null && x.t - anterior > 400) lote++;
    x.lote = lote;
    anterior = x.t;
  });
  comTempo.sort((a, b)=> (a.lote - b.lote)
    || (a.c.tipo + a.c.numero).localeCompare(b.c.tipo + b.c.numero, undefined, {numeric:true})
    || (a.t - b.t) || (a.i - b.i));
  return comTempo.map(x=>x.c);
}
// Ordem final: quem já foi posicionado à mão (campo "ordem") vem primeiro, na
// ordem escolhida; leques novos (sem ordem) entram depois, na ordem em que foram criados.
function checklistDoAnel(anelId){
  const base = ordenarPorInsercao(checklistLeques.filter(c=>c.anelId===anelId));
  const fixos = base.filter(c=>c.ordem != null).sort((a,b)=> a.ordem - b.ordem);
  if(!fixos.length) return base;
  return fixos.concat(base.filter(c=>c.ordem == null));
}

// ---------- Reorganizar a sequência dos leques (arrastar ou ▲▼) ----------
let arrastandoChecklist = false;
// ids = nova ordem dos leques de UMA lista (um grupo de localização, ou a lista toda).
// Os demais leques mantêm suas posições; só as vagas ocupadas por esses ids são reembaralhadas.
function aplicarNovaOrdemChecklist(ids){
  const todos = checklistDoAnelAtivo();
  const conjunto = new Set(ids);
  const posicoes = [];
  todos.forEach((c, i)=>{ if(conjunto.has(c.id)) posicoes.push(i); });
  if(posicoes.length !== ids.length) return false;
  const novo = todos.slice();
  posicoes.forEach((pos, k)=>{ novo[pos] = checklistLeques.find(c=>c.id===ids[k]); });
  let mudou = 0;
  novo.forEach((c, i)=>{
    if(c.ordem !== i){
      c.ordem = i; mudou++;
      enfileirar('checklist_leques', 'update', { id: c.id, ordem: i });
    }
  });
  if(mudou){ salvarChecklistLocal(); }
  return mudou > 0;
}
function moverLequeChecklist(id, delta){
  if(!exigirGestor('reordenar leques')) return;
  const c = checklistLeques.find(x=>x.id===id);
  if(!c) return;
  const local = (c.localizacao||'').trim();
  const lista = filtrarItensChecklist(checklistDoAnelAtivo()).filter(x=> (x.localizacao||'').trim() === local);
  const i = lista.findIndex(x=>x.id===id), j = i + delta;
  if(i < 0 || j < 0 || j >= lista.length){ showToast(delta < 0 ? 'Já é o primeiro desta lista.' : 'Já é o último desta lista.'); return; }
  const ids = lista.map(x=>x.id);
  ids.splice(j, 0, ids.splice(i, 1)[0]);
  const posAntes = posicoesCards();
  aplicarNovaOrdemChecklist(ids);
  renderChecklist();
  animarTrocaCards(posAntes);
  const cartao = document.getElementById('ck-card-' + id);
  if(cartao) cartao.scrollIntoView({ block:'nearest', behavior:'smooth' });
}
// Arrastar pela alça ⠿: funciona com dedo e mouse (pointer events), com rolagem automática.
function iniciarArrasteChecklist(ev, id){
  if(!ehGestor()) return;
  if(ev.button != null && ev.button !== 0) return;
  const alca = ev.currentTarget;
  const card = document.getElementById('ck-card-' + id);
  const lista = card && card.parentElement;
  if(!card || !lista) return;
  ev.preventDefault(); ev.stopPropagation();
  arrastandoChecklist = true;
  const idsAntes = [...lista.querySelectorAll(':scope > .checklist-leque-card')].map(x=>x.id.replace('ck-card-',''));
  const rect0 = card.getBoundingClientRect();
  const pegada = ev.clientY - rect0.top;
  let ultimoY = ev.clientY;
  card.classList.add('arrastando'); lista.classList.add('em-arraste');
  try{ alca.setPointerCapture(ev.pointerId); }catch(e){}
  vibrarCurto(15);

  const posicionar = ()=>{
    card.style.transform = 'none';
    const natural = card.getBoundingClientRect();
    card.style.transform = `translateY(${ultimoY - pegada - natural.top}px)`;
    const centro = ultimoY - pegada + natural.height / 2;
    const irmaos = [...lista.querySelectorAll(':scope > .checklist-leque-card')];
    const idx = irmaos.indexOf(card);
    const ant = irmaos[idx - 1], prox = irmaos[idx + 1];
    if(ant){ const r = ant.getBoundingClientRect(); if(centro < r.top + r.height/2){ lista.insertBefore(ant, card.nextSibling); return posicionar(); } }
    if(prox){ const r = prox.getBoundingClientRect(); if(centro > r.top + r.height/2){ lista.insertBefore(prox, card); return posicionar(); } }
  };
  let rolagem = null;
  const aoMover = e=>{
    ultimoY = e.clientY;
    posicionar();
    clearInterval(rolagem);
    if(e.clientY < 90) rolagem = setInterval(()=>{ window.scrollBy(0,-14); posicionar(); }, 16);
    else if(e.clientY > window.innerHeight - 130) rolagem = setInterval(()=>{ window.scrollBy(0,14); posicionar(); }, 16);
  };
  const terminar = ()=>{
    clearInterval(rolagem);
    window.removeEventListener('pointermove', aoMover);
    window.removeEventListener('pointerup', terminar);
    window.removeEventListener('pointercancel', terminar);
    card.classList.remove('arrastando'); lista.classList.remove('em-arraste'); card.style.transform = '';
    arrastandoChecklist = false;
    const idsDepois = [...lista.querySelectorAll(':scope > .checklist-leque-card')].map(x=>x.id.replace('ck-card-',''));
    if(idsDepois.join() !== idsAntes.join()){
      aplicarNovaOrdemChecklist(idsDepois);
      showToast('Sequência dos leques alterada.');
    }
    renderChecklist();
  };
  // O cartão arrastado nunca sai do DOM (só os vizinhos mudam de lugar) — assim o
  // dedo/mouse não perde a captura do ponteiro no meio do arraste.
  window.addEventListener('pointermove', aoMover);
  window.addEventListener('pointerup', terminar);
  window.addEventListener('pointercancel', terminar);
}
function checklistDoAnelAtivo(){
  return checklistDoAnel(anelAtivoId);
}

// Realces dentro do escopo atual — respeita o "Projeto ativo" já usado na
// aba Realce. Sem projeto escolhido, o escopo é todos os realces.
// Realce marcado como "fora das estatísticas" (ex.: já detonado) continua guardado, mas não entra em nenhuma conta.
// Metros de um furo perfilado: a metragem real, se houver; senão assume a planejada (vira a real quando for digitada no tratamento).
function metrosPerfilFuro(f){
  const r = Number(f.metragem); if(r > 0) return r;
  const e = Number(f.metragemEsperada); return f.perfilado && !f.obstruido && e > 0 ? e : 0;
}
function aneisNoEscopoAtual(){
  const lista = aneis.filter(a=>!a.foraEstatisticas);
  return configApp.projetoAtivo ? lista.filter(a=>a.projeto===configApp.projetoAtivo) : lista;
}

// Todos os furos do checklist dentro do escopo atual (realces do projeto
// ativo, ou todos os realces se nenhum projeto estiver escolhido) — é a
// base de dados usada pelo Infográfico.
function checklistFurosNoEscopoAtual(){
  const idsAneis = new Set(aneisNoEscopoAtual().map(a=>a.id));
  const idsLeques = new Set(checklistLeques.filter(c=>idsAneis.has(c.anelId)).map(c=>c.id));
  return checklistFuros.filter(f=>!f.oculto && idsLeques.has(f.checklistLequeId));
}

// Número na aba Checklist: quantos leques do realce ativo ainda têm furo (não obstruído) por
// perfilar ou topografar. Dá pra ver o que falta sem abrir a tela.
function atualizarContadorAbaChecklist(){
  const aba = document.querySelector('.tab-item[data-view="checklist"]'); if(!aba) return;
  let n = 0;
  try{
    checklistDoAnelAtivo().forEach(c=>{
      const fl = checklistFurosDoLeque(c.id).filter(f=>!f.obstruido);
      if(fl.some(f=>!f.perfilado || !f.topografado)) n++;
    });
  }catch(e){}
  let sel = aba.querySelector('.tab-badge');
  if(!sel){ sel = document.createElement('span'); sel.className = 'tab-badge'; aba.querySelector('.tab-icon').appendChild(sel); }
  sel.textContent = n > 99 ? '99+' : String(n);
  sel.hidden = n === 0;
  aba.setAttribute('aria-label', n ? `Checklist, ${n} leque(s) com pendência` : 'Checklist');
}

// Produção por equipe no realce aberto: furos perfilados/topografados (total e de hoje).
function renderChecklistPorEquipe(furosDoRealce){
  const box = el('checklist-por-equipe'); if(!box) return;
  const hoje = dataISOLocal(new Date());
  const ehHoje = v=> v && dataISOLocal(new Date(v)) === hoje;
  const mapa = new Map();
  const linha = id=>{ if(!mapa.has(id)) mapa.set(id, { p:0, ph:0, t:0, th:0 }); return mapa.get(id); };
  furosDoRealce.forEach(f=>{
    if(f.perfilado){ const id = equipePerfEfetivaId(f); if(id && nomeDaEquipeId(id)){ const l = linha(id); l.p++; if(ehHoje(f.perfiladoEm)) l.ph++; } }
    if(f.topografado){ const id = equipeTopoEfetivaId(f); if(id && nomeDaEquipeId(id)){ const l = linha(id); l.t++; if(ehHoje(f.topografadoEm)) l.th++; } }
  });
  if(!mapa.size){ box.hidden = true; box.innerHTML = ''; return; }
  const ordem = equipes.filter(e=>mapa.has(e.id));
  box.hidden = false;
  box.innerHTML = `<div class="ck-pe-titulo">Por equipe neste realce</div>` + ordem.map(e=>{
    const l = mapa.get(e.id);
    return `<div class="ck-pe-linha" style="--eq-cor:${corDaEquipe(e)}"><span class="ck-pe-nome">${marcaDaEquipe(e)}${escHtml(e.nome)}</span><span class="ck-pe-num">Perf. <b>${l.p}</b>${l.ph ? ` <small>(+${l.ph} hoje)</small>` : ''}</span><span class="ck-pe-num">Topo <b>${l.t}</b>${l.th ? ` <small>(+${l.th} hoje)</small>` : ''}</span></div>`;
  }).join('');
}
// Redesenhar o checklist refaz a lista inteira; o navegador pode mexer na rolagem durante isso (tremida).
// Guarda a posição antes e devolve logo depois, depois de rodar os ganchos registrados.
function renderChecklist(){
  const y = window.scrollY;
  const r = renderChecklistBase();
  rodarGanchosRender(ganchosRender.checklist);
  try{ if(Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); }catch(e){}
  return r;
}
function renderChecklistBase(){
  atualizarContadorAbaChecklist();
  const grid = el('checklist-grid');
  const vazio = el('checklist-vazio');
  const progresso = el('checklist-progresso');
  if(!grid) return;
  renderObservacoesGeraisChecklist();
  const itens = checklistDoAnelAtivo();
  if(progresso){
    const feitos = itens.filter(c=>c.perfilado).length;
    progresso.textContent = ehCeuAberto(anelAtivoId) ? `${checklistFuros.filter(f=>!f.oculto && itens.some(c=>c.id===f.checklistLequeId) && f.perfilado).length}/${checklistFuros.filter(f=>!f.oculto && itens.some(c=>c.id===f.checklistLequeId)).length} furos perfilados` : `${feitos}/${itens.length} perfilados`;
  }

  // Progresso geral de furos — soma os furos de TODOS os leques do checklist
  // nesse realce (não só dos que estão expandidos na tela).
  const idsLequesChecklist = new Set(itens.map(c=>c.id));
  const todosFurosDoRealce = checklistFuros.filter(f=>!f.oculto && idsLequesChecklist.has(f.checklistLequeId));

  const nomeRealceEl = el('checklist-realce-nome');
  if(nomeRealceEl){
    const a = aneis.find(x=>x.id===anelAtivoId);
    nomeRealceEl.textContent = a ? a.nome : 'Sem realce ativo';
    const lq = el('checklist-realce-leques');
    if(lq) lq.textContent = ehCeuAberto(anelAtivoId) ? '' : itens.length ? `${itens.filter(c=>c.perfilado).length}/${itens.length} leques` : '';
  }
  const textoFurosBarra = el('checklist-progresso-furos-texto');
  const barraFuros = el('checklist-progresso-furos-barra');
  if(textoFurosBarra && barraFuros){
    const furosFeitosNoRealce = todosFurosDoRealce.filter(f=>f.perfilado).length;
    const totalFurosNoRealce = todosFurosDoRealce.length;
    const percentual = totalFurosNoRealce > 0 ? Math.round((furosFeitosNoRealce / totalFurosNoRealce) * 100) : 0;
    textoFurosBarra.textContent = `${furosFeitosNoRealce}/${totalFurosNoRealce} · ${percentual}%`;
    barraFuros.style.width = percentual + '%';
  }

  const textoTopoBarra = el('checklist-progresso-topo-texto');
  const barraTopo = el('checklist-progresso-topo-barra');
  const textoGeral = el('checklist-progresso-geral-texto'), barraGeral = el('checklist-progresso-geral-barra');
  if(textoGeral && barraGeral){
    const g = progressoGeralFuros(todosFurosDoRealce);
    textoGeral.textContent = `${g.texto} · ${g.pct}%`;
    barraGeral.style.width = g.pct + '%';
  }
  if(textoTopoBarra && barraTopo){
    const topografadosNoRealce = todosFurosDoRealce.filter(f=>f.topografado).length;
    const totalFurosNoRealce = todosFurosDoRealce.length;
    const percentual = totalFurosNoRealce > 0 ? Math.round((topografadosNoRealce / totalFurosNoRealce) * 100) : 0;
    textoTopoBarra.textContent = `${topografadosNoRealce}/${totalFurosNoRealce} · ${percentual}%`;
    barraTopo.style.width = percentual + '%';
  }

  const textoAz = el('checklist-progresso-az-texto'), barraAz = el('checklist-progresso-az-barra');
  if(textoAz && barraAz){
    const totAz = todosFurosDoRealce.length, feitosAz = todosFurosDoRealce.filter(f=>typeof furoTemAzimute==='function' ? furoTemAzimute(f) : false).length;
    const pctAz = totAz > 0 ? Math.round((feitosAz / totAz) * 100) : 0;
    textoAz.textContent = `${feitosAz}/${totAz} · ${pctAz}%`;
    barraAz.style.width = pctAz + '%';
  }

  renderChecklistPorEquipe(todosFurosDoRealce);

  const detAdicionar = el('checklist-adicionar');
  const grupoFerr = el('ck-ferr-topo');
  if(grupoFerr && !grupoFerr.dataset.tocado && grupoFerr.open !== (itens.length === 0)){ grupoFerr.dataset.prog = '1'; grupoFerr.open = itens.length === 0; }
  if(detAdicionar && !detAdicionar.dataset.tocado && detAdicionar.open !== (itens.length === 0)){
    detAdicionar.dataset.prog = '1'; // abertura automática: não conta como escolha do usuário
    detAdicionar.open = itens.length === 0;
  }
  const contObs = el('checklist-obs-geral-contagem');
  if(contObs) contObs.textContent = checklistObsGeraisDoAnel(anelAtivoId).length || '';
  renderSugestoesLocalChecklist(itens);

  if(itens.length === 0){
    grid.innerHTML = '';
    if(vazio) vazio.style.display = 'block';
    el('checklist-filtros').style.display = 'none';
    renderBarraLoteChecklist([]);
    return;
  }
  if(vazio) vazio.style.display = 'none';
  el('checklist-filtros').style.display = '';

  const visiveis = filtrarItensChecklist(itens);
  renderFiltrosChecklist(itens);
  window.__ckVisiveisIds = visiveis.map(c=>c.id);

  if(visiveis.length === 0){
    grid.innerHTML = '<div class="hint" style="margin-top:12px;">Nenhum leque com esse filtro. Toque em "Todos" para ver a lista completa.</div>';
    renderBarraLoteChecklist(visiveis);
    return;
  }

  const temLocal = visiveis.some(c=>(c.localizacao||'').trim());
  if(!temLocal){
    grid.innerHTML = `<div class="ck-lista">${visiveis.map(c=>htmlCardChecklist(c, false)).join('')}</div>`;
  }else{
    const grupos = new Map();
    visiveis.forEach(c=>{
      const k = (c.localizacao||'').trim();
      if(!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(c);
    });
    const chaves = [...grupos.keys()]; // ordem em que cada localização apareceu pela primeira vez
    window.__ckGrupos = chaves;
    grid.innerHTML = chaves.map((k, idx)=>{
      const lista = grupos.get(k);
      const chave = anelAtivoId + '|' + k;
      const fechado = checklistGruposFechados.has(chave);
      const feitos = lista.filter(c=>c.perfilado).length;
      return `
        <div class="ck-grupo">
          <button type="button" class="ck-grupo-cab" onclick="alternarGrupoChecklist(${idx})" aria-expanded="${fechado ? 'false' : 'true'}">
            <span class="seta">${fechado ? '▸' : '▾'}</span>
            <span>${k ? escHtml(k) : 'Sem localização'}</span>
            <span class="resumo">${feitos}/${lista.length} perfilados</span>
          </button>
          ${fechado ? '' : `<div class="ck-lista">${lista.map(c=>htmlCardChecklist(c, !!k)).join('')}</div>`}
        </div>`;
    }).join('');
  }
  renderBarraLoteChecklist(visiveis);
  aplicarEntradaCards();
}



// ---------- Aba Perfilagem: situação em botões, diferença ao vivo, faixa fixa do leque aberto ----------
function sincronizarSituacaoBotoes(){
  const v = el('furo-situacao').value;
  document.querySelectorAll('#furo-situacao-botoes button').forEach(b=>{
    const on = b.dataset.val === v;
    b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
}
document.querySelectorAll('#furo-situacao-botoes button').forEach(b=> b.addEventListener('click', ()=>{
  el('furo-situacao').value = b.dataset.val; sincronizarSituacaoBotoes(); vibrarCurto(10);
}));
sincronizarSituacaoBotoes();

// Diferença entre real e esperada: até 5% da esperada = ok, até 15% = atenção, acima = fora.
function atualizarDiferencaFuro(){
  const box = el('furo-diferenca'); if(!box) return;
  const esp = parseFloat(el('furo-esperada').value), real = parseFloat(el('furo-real').value);
  if(isNaN(esp) || isNaN(real)){ box.hidden = true; return; }
  const dif = Math.round((real - esp) * 100) / 100;
  const pct = esp > 0 ? Math.abs(dif) / esp * 100 : 0;
  const nivel = pct <= 5 ? 'ok' : pct <= 15 ? 'atencao' : 'fora';
  const sinal = dif > 0 ? '+' : dif < 0 ? '−' : '';
  const txt = dif === 0 ? 'Real igual à esperada' : `${dif > 0 ? 'Passou' : 'Faltou'} ${fmt1(Math.abs(dif))} m (${sinal}${Math.round(pct)}%) em relação à esperada`;
  box.hidden = false; box.dataset.nivel = nivel;
  box.innerHTML = `<span class="dif-ico" aria-hidden="true">${nivel==='ok' ? '✓' : nivel==='atencao' ? '!' : '⚠'}</span><span>${txt}</span>`;
}
['furo-esperada','furo-real'].forEach(id=> el(id).addEventListener('input', atualizarDiferencaFuro));

function atualizarFaixaLeque(lequeAberto){
  const f = el('leque-faixa'); if(!f) return;
  if(!lequeAberto){ f.hidden = true; f.innerHTML = ''; return; }
  const fl = furos.filter(x=>x.lequeId === lequeAberto.id);
  const metros = fl.reduce((t,x)=> t + (x.metragemReal || 0), 0);
  const esperados = fl.reduce((t,x)=> t + (x.metragemEsperada || 0), 0);
  const vara = fl.filter(x=>x.situacao === 'varado').length;
  const obs = fl.filter(x=>x.situacao === 'obstruido').length;
  const dif = metros - esperados;
  f.hidden = false;
  f.innerHTML = `<b class="fx-cod">${lequeCode(lequeAberto)}</b>
    <span><b>${fl.length}</b> furo${fl.length===1?'':'s'}</span>
    <span><b>${fmt1(metros)}</b> m reais</span>
    ${fl.length ? `<span class="fx-dif" data-sinal="${dif>=0?'mais':'menos'}">${dif>=0?'+':'−'}${fmt1(Math.abs(dif))} m vs esperado</span>` : ''}
    ${vara ? `<span class="fx-sit varado">${vara} varado${vara===1?'':'s'}</span>` : ''}
    ${obs ? `<span class="fx-sit obstruido">${obs} obstruído${obs===1?'':'s'}</span>` : ''}`;
}


/* ================= Perfilagem alimentada pelo checklist ================= */
// O checklist é a lista de leques e furos do realce. Aqui eles são "puxados" para a aba
// Perfilagem, e a equipe só preenche as metragens (esperada e real).
// Esperada 0 = ainda não preenchida (o banco não aceita vazio).
const numSemZero = n => String(n == null ? '' : n).trim().replace(/^0+(?=\d)/, '');
let puxandoChecklist = false;
function pendenciasPuxarChecklist(anelId){
  const novosLeques = [], novosFuros = [], ajustes = [];
  checklistDoAnel(anelId).forEach(c=>{
    let l = leques.find(x=> x.anelId === anelId && x.tipo === c.tipo && numSemZero(x.numero) === numSemZero(c.numero));
    if(!l) l = novosLeques.find(x=> x.tipo === c.tipo && numSemZero(x.numero) === numSemZero(c.numero));
    if(!l){
      l = { id: uuidv4(), anelId, tipo: c.tipo, numero: normalizarNumero(c.numero), nome: null, status: 'fechado', orientacao: (aneis.find(a=>a.id===anelId) || {}).orientacao || 'descendente',
            turnoNumero: null, turnoLetra: null, criadoPor: usuarioAtual ? usuarioAtual.id : null, fotoUrl: null };
      novosLeques.push(l);
    }
    checklistFurosDoLeque(c.id).forEach(cf=>{
      const f = furos.find(x=> x.lequeId === l.id && numSemZero(x.numero) === numSemZero(cf.numero));
      const sit = cf.obstruido ? 'obstruido' : 'livre';
      const metr = cf.metragem != null && cf.metragem > 0 ? Number(cf.metragem) : 0;
      if(!f){
        novosFuros.push({ id: uuidv4(), lequeId: l.id, numero: normalizarNumero(cf.numero), metragemEsperada: cf.metragemEsperada > 0 ? Number(cf.metragemEsperada) : 0, metragemReal: metr, situacao: sit, observacao: '', precisaRefazer: false, ts: new Date().toISOString() });
      }else{
        const mud = {};
        if(cf.obstruido && f.situacao === 'livre') mud.situacao = 'obstruido';
        // Metragens de furos que já existem na perfilagem NÃO são refeitas a partir do checklist: quem apagou ou
        // corrigiu o valor na perfilagem não pode ver o número antigo do checklist voltar sozinho. Só furos novos copiam.
        if(Object.keys(mud).length) ajustes.push({ f, mud });
      }
    });
  });
  return { novosLeques, novosFuros, ajustes };
}
async function puxarDoChecklist(silencioso){
  if(puxandoChecklist) return;
  if(!silencioso && !exigirGestor('puxar o checklist para a perfilagem')) return;
  if(silencioso && !ehGestor()) return;
  const anel = aneis.find(a=>a.id===anelAtivoId); if(!anel) return;
  const { novosLeques, novosFuros, ajustes } = pendenciasPuxarChecklist(anel.id);
  if(!novosLeques.length && !novosFuros.length && !ajustes.length){
    if(!silencioso) showToast('A perfilagem já está igual ao checklist.');
    return;
  }
  puxandoChecklist = true;
  try{
    novosLeques.forEach(l=> leques.push(l));
    novosFuros.forEach(f=> furos.push(f));
    ajustes.forEach(({ f, mud })=>{
      if(mud.situacao) f.situacao = mud.situacao;
      if(mud.metragem_real != null) f.metragemReal = mud.metragem_real;
      if(mud.metragem_esperada != null) f.metragemEsperada = mud.metragem_esperada;
    });
    salvarLocal();
    renderAll();
    // Leques primeiro (os furos dependem deles no banco), depois furos e ajustes.
    await Promise.all(novosLeques.map(l=> executarEnvio('leques', 'insert', { id:l.id, anel_id:l.anelId, tipo:l.tipo, numero:l.numero, nome:null, status:l.status, orientacao:l.orientacao, turno_numero:l.turnoNumero, turno_letra:l.turnoLetra, criado_por:l.criadoPor }, true)));
    const lequeFalhou = novosLeques.some(l=> falhasDeEnvio.has('leques:insert:' + l.id));
    const regFuro = f=> ({ id:f.id, leque_id:f.lequeId, numero:f.numero, metragem_esperada:f.metragemEsperada, metragem_real:f.metragemReal, situacao:f.situacao, observacao:'' });
    if(lequeFalhou){
      // sem sinal: guarda os furos na fila logo atrás dos leques, para subirem na ordem certa
      novosFuros.forEach(f=> registrarFalhaNaFila('furos:insert:' + f.id, 'furos', 'insert', regFuro(f), 'sem conexão'));
      persistirFila(); atualizarIndicadorSalvamento();
    }else{
      for(let i = 0; i < novosFuros.length; i += 12){
        await Promise.all(novosFuros.slice(i, i + 12).map(f=> executarEnvio('furos', 'insert', regFuro(f), true)));
      }
    }
    ajustes.forEach(({ f, mud })=> enfileirar('furos', 'update', Object.assign({ id: f.id }, mud)));
    if(document.body.dataset.view !== "perfilagem") showToast(`Perfilagem atualizada pelo checklist: ${novosLeques.length} leque(s), ${novosFuros.length} furo(s) novos${ajustes.length ? ', ' + ajustes.length + ' ajuste(s)' : ''}. Falta só preencher as metragens.`);
  }finally{ puxandoChecklist = false; }
}

// Preencher as metragens de um leque de uma vez: uma linha por furo, só números.
function abrirPreencherMetragens(lequeId){
  const l = leques.find(x=>x.id===lequeId); if(!l) return;
  const fl = furos.filter(f=>f.lequeId===lequeId).sort((a,b)=> String(a.numero).localeCompare(String(b.numero), undefined, {numeric:true}));
  if(!fl.length){ showToast('Esse leque ainda não tem furos.'); return; }
  const v = n=> n > 0 ? String(n).replace('.', ',') : '';
  const root = el('modal-root');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box modal-box-larga">
    <p style="font-weight:700;">Metragens · ${escHtml(lequeCode(l))}</p>
    <div class="pm-grade"><span></span><b>Esperada (m)</b><b>Real (m)</b>
      ${fl.map(f=> f.situacao === 'obstruido'
        ? `<span class="pm-furo">F${escHtml(String(f.numero))} ⛔</span><span class="hint" style="grid-column:span 2">obstruído</span>`
        : `<span class="pm-furo">F${escHtml(String(f.numero))}</span>
           <input type="text" inputmode="decimal" enterkeyhint="next" maxlength="6" data-id="${f.id}" data-campo="esp" value="${v(f.metragemEsperada)}" aria-label="F${escHtml(String(f.numero))} esperada">
           <input type="text" inputmode="decimal" enterkeyhint="${f.id === fl[fl.length-1].id ? 'done' : 'next'}" maxlength="6" data-id="${f.id}" data-campo="real" value="${v(f.metragemReal)}" aria-label="F${escHtml(String(f.numero))} real">`).join('')}
    </div>
    <div class="modal-actions"><button class="ghost" id="modal-cancelar">Cancelar</button><button class="steel" id="modal-salvar">Salvar</button></div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  const inputs = [...root.querySelectorAll('.pm-grade input')];
  inputs.forEach((inp, i)=> inp.addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); (inputs[i+1] || el('modal-salvar')).focus(); } }));
  el('modal-cancelar').onclick = fechar;
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  el('modal-salvar').onclick = ()=>{
    const lido = x=>{ const t = x.value.trim().replace(',', '.'); if(t === '') return 0; const n = parseFloat(t); return isNaN(n) ? NaN : n; };
    const mudancas = new Map();
    for(const inp of inputs){
      const n = lido(inp);
      if(isNaN(n) || n < 0 || n > 999){ inp.focus(); showToast('Use só números (ex.: 12,5).', { tipo:'aviso' }); return; }
      const id = inp.dataset.id, f = furos.find(x=>x.id===id); if(!f) continue;
      const campo = inp.dataset.campo === 'esp' ? 'metragemEsperada' : 'metragemReal';
      if(Number(f[campo]) !== n){ if(!mudancas.has(id)) mudancas.set(id, {}); mudancas.get(id)[campo] = n; }
    }
    mudancas.forEach((m, id)=>{
      const f = furos.find(x=>x.id===id); const reg = { id };
      if('metragemEsperada' in m){ f.metragemEsperada = m.metragemEsperada; reg.metragem_esperada = m.metragemEsperada; }
      if('metragemReal' in m){ f.metragemReal = m.metragemReal; reg.metragem_real = m.metragemReal; }
      enfileirar('furos', 'update', reg);
    });
    fechar(); salvarLocal(); renderAll();
    showToast(mudancas.size ? `Metragens salvas (${mudancas.size} furo(s)).` : 'Nada mudou.');
  };
  // Aviso na hora: real muito diferente da esperada (até 5% ok; até 15% amarelo; acima vermelho) — pega erro de digitação.
  const lerN = x=>{ const n = parseFloat(String(x.value).trim().replace(',', '.')); return isNaN(n) ? 0 : n; };
  const avisar = realInp=>{
    const espInp = root.querySelector(`.pm-grade input[data-id="${realInp.dataset.id}"][data-campo="esp"]`);
    const esp = espInp ? lerN(espInp) : 0, real = lerN(realInp);
    if(!(esp > 0) || !(real > 0)){ delete realInp.dataset.nivel; realInp.title = ''; return; }
    const dif = real - esp, pct = Math.abs(dif) / esp * 100;
    realInp.dataset.nivel = pct <= 5 ? 'ok' : pct <= 15 ? 'atencao' : 'fora';
    realInp.title = pct <= 5 ? '' : `${dif > 0 ? 'Passou' : 'Faltou'} ${fmt1(Math.abs(dif))} m (${Math.round(pct)}%) em relação à esperada. Confira se digitou certo.`;
  };
  inputs.forEach(inp=> inp.addEventListener('input', ()=>{
    if(inp.dataset.campo === 'real') avisar(inp);
    else{ const r = root.querySelector(`.pm-grade input[data-id="${inp.dataset.id}"][data-campo="real"]`); if(r) avisar(r); }
  }));
  inputs.filter(i=>i.dataset.campo === 'real').forEach(avisar);
  const primeiro = inputs.find(i=>!i.value) || inputs[0]; if(primeiro) primeiro.focus();
}

function alternarMetrosRealces(on){
  try{ localStorage.setItem('perfilagem-realce-metros', on ? '1' : '0'); }catch(e){}
  renderAneisMenu();
}
