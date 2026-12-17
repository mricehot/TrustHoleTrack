// ---------- Checklist: filtros, grupos e seleção em lote ----------
const ckMaisAbertos = new Set();
function alternarMaisAcoes(id, aberto){ if(aberto) ckMaisAbertos.add(id); else ckMaisAbertos.delete(id); }
const NOTAS_RAPIDAS = ['Rocha solta', 'Tela danificada', 'Acesso bloqueado', 'Furo desviado', 'Equipamento parado'];
// Causa da obstrução. Rocha e Tela aparecem em vermelho; Detonado (furo que já foi detonado) aparece em preto.
const MOTIVOS_OBSTRUCAO = ['Rocha', 'Tela', 'Detonado'];
const furoDetonado = f => !!f && !!f.obstruido && /detonad/i.test(f.obstruidoMotivo || '');
let checklistFiltro = { status:'todos', local:'', busca:'' };
const checklistGruposFechados = new Set(); // "anelId|localização" — só na sessão
let checklistModoSelecao = false;
const checklistSelecionados = new Set();

function lequePendentePerfilagem(c){ return !c.perfilado; }
function lequePendenteTopografia(c){
  const fl = checklistFurosDoLeque(c.id);
  return !(fl.length > 0 && fl.every(f=>f.topografado || f.obstruido));
}
function lequeTemObstruido(c){ return checklistFurosDoLeque(c.id).some(f=>f.obstruido); }

// "LQ05 F03", "5 f3", "05" -> { tipo, numero, furo }
function lerBuscaFuro(txt){
  const m = String(txt||'').trim().match(/^(lq|sl|fl|cr|inv|aux)?\s*0*(\d+(?:[a-z](?!\d))?)\s*(?:[-,. ]*f?\s*0*(\d+))?$/i);
  if(!m) return null;
  const tipo = m[1] ? Object.keys(PREFIXO).find(t=>PREFIXO[t].toLowerCase() === m[1].toLowerCase()) : null;
  return { tipo, numero: m[2].toUpperCase(), furo: m[3] || null };
}
function filtrarItensChecklist(itens){
  const f = checklistFiltro;
  const lida = lerBuscaFuro(f.busca);
  const busca = (lida ? lida.numero : f.busca.trim().toUpperCase()).replace(/^0+/, '');
  return itens.filter(c=>{
    if(f.status === 'pend-perf' && !lequePendentePerfilagem(c)) return false;
    if(f.status === 'pend-topo' && !lequePendenteTopografia(c)) return false;
    if(f.status === 'obstruidos' && !lequeTemObstruido(c)) return false;
    const loc = (c.localizacao||'').trim();
    if(f.local === '__sem__' && loc) return false;
    if(f.local && f.local !== '__sem__' && loc !== f.local) return false;
    if(busca && !String(c.numero).toUpperCase().replace(/^0+/, '').includes(busca)) return false;
    return true;
  });
}

function renderFiltrosChecklist(itens){
  const cont = {
    todos: itens.length,
    'pend-perf': itens.filter(lequePendentePerfilagem).length,
    'pend-topo': itens.filter(lequePendenteTopografia).length,
    obstruidos: itens.filter(lequeTemObstruido).length
  };
  const chips = [
    ['todos','Todos',''], ['pend-perf','Perfilar',''], ['pend-topo','Topografar',''], ['obstruidos','Obstruídos','alerta']
  ];
  el('checklist-chips').innerHTML = `<label class="ck-filtro-status"><span class="sr-only">Mostrar</span><select onchange="definirFiltroChecklist(this.value)" aria-label="Mostrar leques">${chips.map(([v, rot])=>`<option value="${v}" ${checklistFiltro.status===v ? 'selected' : ''}>${rot} (${cont[v]})</option>`).join('')}</select></label>`;

  const locais = [...new Set(itens.map(c=>(c.localizacao||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}));
  const sel = el('checklist-filtro-local');
  const haSemLocal = itens.some(c=>!(c.localizacao||'').trim());
  if(locais.length === 0){ sel.style.display = 'none'; checklistFiltro.local = ''; }
  else{
    sel.style.display = '';
    sel.innerHTML = '<option value="">Todos os locais</option>' +
      locais.map(l=>`<option value="${escHtml(l)}">${escHtml(l)}</option>`).join('') +
      (haSemLocal ? '<option value="__sem__">Sem localização</option>' : '');
    if(![...sel.options].some(o=>o.value === checklistFiltro.local)) checklistFiltro.local = '';
    sel.value = checklistFiltro.local;
  }
  el('btn-checklist-selecionar').textContent = checklistModoSelecao ? 'Concluir seleção' : 'Selecionar';
}

function renderSugestoesLocalChecklist(itens){
  const dl = el('checklist-locais-sugeridos');
  if(!dl) return;
  const locais = [...new Set(itens.map(c=>(c.localizacao||'').trim()).filter(Boolean))];
  dl.innerHTML = locais.map(l=>`<option value="${escHtml(l)}"></option>`).join('');
}

function definirFiltroChecklist(status){
  checklistFiltro.status = status;
  renderChecklist();
}
function alternarGrupoChecklist(idx){
  const k = (window.__ckGrupos || [])[idx];
  if(k === undefined) return;
  const chave = anelAtivoId + '|' + k;
  if(checklistGruposFechados.has(chave)) checklistGruposFechados.delete(chave);
  else checklistGruposFechados.add(chave);
  renderChecklist();
}


// ---- Data do lançamento: nem sempre dá para lançar no dia; a data escolhida vale para novas marcações ----
let ckDataLanc = '';
const ckHojeYMD = ()=>{ const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
function isoNoDia(ymd, base){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || ''); if(!m) return new Date().toISOString();
  const b = base ? new Date(base) : new Date();
  return new Date(+m[1], +m[2]-1, +m[3], b.getHours(), b.getMinutes(), b.getSeconds()).toISOString();
}
const agoraLanc = ()=> (ckDataLanc && ckDataLanc !== ckHojeYMD()) ? isoNoDia(ckDataLanc) : new Date().toISOString();
function ckAtualizarDataLanc(v){
  ckDataLanc = (v && v < ckHojeYMD()) ? v : '';
  const el = document.getElementById('ck-data-lanc'), bar = document.getElementById('ck-data-lanc-bar');
  if(el) el.value = ckDataLanc || ckHojeYMD();
  if(bar) bar.classList.toggle('retro', !!ckDataLanc);
  const t = document.getElementById('ck-data-lanc-txt'); if(t) t.textContent = ckDataLanc ? 'Marcações novas serão lançadas em ' + ckDataLanc.split('-').reverse().join('/') : 'Marcações novas entram com a data de hoje';
}
function alterarDataMarca(id, campo, ymd, ev){
  const f = checklistFuros.find(x=>x.id===id); if(!f || !ymd) return;
  if(ymd > ckHojeYMD()){ showToast('A data não pode ser no futuro.', { tipo:'aviso' }); if(ev && ev.target){ const b = campo === 'perf' ? f.perfiladoEm : campo === 'topo' ? f.topografadoEm : f.azimuteEm; const d = new Date(b); ev.target.value = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); } return; }
  const reg = { id:f.id };
  if(campo === 'perf'){ f.perfiladoEm = isoNoDia(ymd, f.perfiladoEm); reg.perfilado_em = f.perfiladoEm; }
  else if(campo === 'topo'){ f.topografadoEm = isoNoDia(ymd, f.topografadoEm); reg.topografado_em = f.topografadoEm; }
  else { f.azimuteEm = isoNoDia(ymd, f.azimuteEm); reg.azimute_em = f.azimuteEm; }
  enfileirar('checklist_furos', 'update', reg);
  salvarChecklistFurosLocal(); showToast('Data atualizada.'); // sem renderChecklist: não perde a posição da página
}
const furoSemProfPlan = f => !(Number(f.metragemEsperada) > 0);
function avisoSemProf(lista){
  const sem = lista.filter(furoSemProfPlan);
  if(!sem.length) return;
  const root = el('modal-root'); if(!root) return;
  const nomes = sem.slice(0, 8).map(f=>'F' + escHtml(String(f.numero))).join(', ') + (sem.length > 8 ? '…' : '');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box">
    <p style="font-weight:700;margin:0 0 4px;">⚠ ${sem.length === 1 ? 'Furo perfilado sem profundidade planejada' : sem.length + ' furos perfilados sem profundidade planejada'}</p>
    <p class="hint" style="margin:0 0 10px;">${nomes}. Sem a profundidade planejada não dá para saber se o furo ficou curto. Informe agora (em metros)${sem.length > 1 ? ', o mesmo valor vale para todos estes furos' : ''} ou continue sem.</p>
    <input id="sp-val" type="text" inputmode="decimal" enterkeyhint="done" maxlength="6" placeholder="metros, ex.: 13,5" style="width:100%;min-height:52px;font-size:1.3rem;text-align:center;">
    <div class="modal-actions" style="margin-top:12px;flex-wrap:wrap;gap:8px;">
      <button type="button" class="steel" id="sp-ok">Salvar profundidade</button>
      <button type="button" class="ghost" id="sp-pular">Continuar sem profundidade</button>
    </div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  el('sp-ok').onclick = ()=>{
    const v = parseFloat(String(el('sp-val').value || '').trim().replace(',', '.'));
    if(isNaN(v) || v <= 0 || v > 500){ showToast('Profundidade inválida. Use só números, ex.: 13,5.', { tipo:'aviso' }); return; }
    fechar();
    sem.forEach(x=>{ x.metragemEsperada = v; enfileirar('checklist_furos', 'update', { id:x.id, metragem_esperada:v }); });
    salvarChecklistFurosLocal(); setTimeout(renderChecklist, 0);
    showToast(sem.length === 1 ? `F${sem[0].numero}: profundidade planejada ${fmtMetCk(v)} m.` : `Profundidade planejada ${fmtMetCk(v)} m aplicada a ${sem.length} furos.`, { tipo:'ok' });
  };
  el('sp-pular').onclick = fechar;
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  el('sp-val').addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); el('sp-ok').click(); } });
  setTimeout(()=>{ try{ el('sp-val').focus(); }catch(_){} }, 60);
}
function horaCurta(iso){
  if(!iso) return '';
  const d = new Date(iso);
  const hoje = new Date();
  const hh = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
  return d.toDateString() === hoje.toDateString() ? hh : String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0') + ' ' + hh;
}
// Etiqueta curta com a equipe que marcou o furo (perf · topo), para ver sem abrir o furo.
function siglaEquipe(id){
  const n = nomeDaEquipeId(id); if(!n) return '';
  const m = n.match(/^equipe\s+(.+)$/i); const t = (m ? m[1] : n).trim();
  return t.length <= 3 ? t.toUpperCase() : t.slice(0,3).toUpperCase();
}
function corEquipe(id){ let h = 0; for(const ch of String(id)) h = (h*31 + ch.charCodeAt(0)) % 360; return h; }
// Equipe de quem obstruiu: a gravada; nas marcas antigas, a equipe atual do autor (se vinculado).
function equipeObsEfetivaId(f){
  if(f.equipeObsId) return f.equipeObsId;
  if(!f.obstruido || !f.obstruidoPor || typeof usuariosEmpresa === 'undefined') return null;
  const a = String(f.obstruidoPor).toLowerCase();
  const u = usuariosEmpresa.find(x=> (x.nome||'').toLowerCase() === a || (x.email||'').split('@')[0].toLowerCase() === a);
  return u ? u.equipeId : null;
}
function htmlEtiquetaEquipeFuro(f){
  if(f.obstruido){
    const o = equipeObsEfetivaId(f);
    return o && siglaEquipe(o) ? `<span class="ck-eq-tags"><b class="ck-eq-tag" style="--h:${corEquipe(o)}" title="obstruiu: ${escHtml(nomeDaEquipeId(o))}">${escHtml(siglaEquipe(o))}</b></span>` : '';
  }
  const p = f.perfilado ? equipePerfEfetivaId(f) : null, t = f.topografado ? equipeTopoEfetivaId(f) : null;
  if(!p && !t) return '';
  const chip = (id, rot)=> id && siglaEquipe(id) ? `<b class="ck-eq-tag" style="--h:${corEquipe(id)}" title="${rot}: ${escHtml(nomeDaEquipeId(id))}">${escHtml(siglaEquipe(id))}</b>` : '';
  if(p && t && p === t) return `<span class="ck-eq-tags">${chip(p,'perfilou e topografou')}</span>`;
  const vazio = '<b class="ck-eq-tag vazio" title="sem equipe registrada">–</b>';
  return `<span class="ck-eq-tags">${chip(p,'perfilou') || (f.perfilado ? vazio : '')}${chip(t,'topografou') || (f.topografado ? vazio : '')}</span>`;
}
function textoQuemQuando(f){
  const partes = [];
  const eqP = nomeDaEquipeId(equipePerfEfetivaId(f)), eqT = nomeDaEquipeId(equipeTopoEfetivaId(f));
  if(f.perfilado && (f.perfiladoPor || f.perfiladoEm)) partes.push(`perfilado${f.perfiladoPor ? ' por ' + f.perfiladoPor : ''}${eqP ? ' (' + eqP + ')' : ''} ${horaCurta(f.perfiladoEm)}`.trim());
  if(f.topografado && (f.topografadoPor || f.topografadoEm)) partes.push(`topografado${f.topografadoPor ? ' por ' + f.topografadoPor : ''}${eqT ? ' (' + eqT + ')' : ''} ${horaCurta(f.topografadoEm)}`.trim());
  if(f.obstruido && f.obstruidoPor){ const eqO = nomeDaEquipeId(equipeObsEfetivaId(f)); partes.push(`obstruído por ${f.obstruidoPor}${eqO ? ' (' + eqO + ')' : ''}`); }
  return partes.join(' · ');
}
// Vários furos obstruídos no mesmo leque costumam indicar problema da região (queda de rocha,
// tela fechada), não do furo. Alerta a partir de 3 obstruídos, ou 2 se for metade do leque ou mais.
function obstrucaoAlta(obstr, total){
  return obstr >= 3 || (obstr >= 2 && total > 0 && obstr / total >= 0.5);
}
// Estado visual do leque: completo (verde), em andamento (amarelo), obstrução alta (vermelho) ou não iniciado (cinza).
function estadoDoLeque(furos){
  const obstr = furos.filter(f=>f.obstruido).length;
  // Concluído = todos os furos perfilados e topografados ou obstruídos (mesmo com muitos obstruídos; o selo ⚠ continua no card).
  if(furos.length && furos.every(f=> f.obstruido || (f.perfilado && f.topografado))) return 'ok';
  if(obstrucaoAlta(obstr, furos.length)) return 'obs';
  if(furos.some(f=> f.perfilado || f.topografado || f.obstruido)) return 'and';
  return 'ini';
}
// Leque detonado: todos os furos dele detonados. É um visual próprio do card (preto, com brasas); para
// contagens e "concluído" o leque continua valendo como completo.
// Progresso GERAL dos furos: cada furo vale de 0 a 1 ponto.
//   obstruído ou detonado = 1 (não há mais o que fazer nele) · perfilado + topografado = 1 · só um dos dois = 0,5 · nenhum = 0
const pontosFuro = f => f.obstruido ? 1 : (f.perfilado && f.topografado) ? 1 : (f.perfilado || f.topografado) ? 0.5 : 0;
function progressoGeralFuros(furos){
  const total = furos.length, pontos = furos.reduce((t, f)=> t + pontosFuro(f), 0);
  const fmt = n => String(Math.round(n * 10) / 10).replace('.', ',');
  return { pontos, total, completo: total > 0 && pontos >= total, pct: total ? Math.round(pontos / total * 100) : 0, texto: `${fmt(pontos)}/${total}` };
}
const lequeTodoDetonado = furos => furos.length > 0 && furos.every(furoDetonado);
const ICONE_ESTADO = { ok:'✓', and:'◐', obs:'⚠', ini:'○', det:'💥' };
const ROTULO_ESTADO = { ok:'completo', and:'em andamento', obs:'obstrução alta', ini:'não iniciado', det:'detonado' };
// Leque 100%: todos os furos perfilados e topografados, nenhum obstruído (ganha os raios discretos).
function leque100(furos){ return furos.length > 0 && furos.every(f=> f.perfilado && f.topografado && !f.obstruido); }
function htmlCardChecklist(c, agrupado){
  const codigo = PREFIXO[c.tipo] + c.numero;
  const expandido = c.tipo === 'cava' || checklistExpandido.has(c.id);
  const furos = checklistFurosDoLeque(c.id);
  const feitos = furos.filter(f=>f.perfilado).length;
  const topo = furos.filter(f=>f.topografado).length;
  const obstr = furos.filter(f=>f.obstruido).length;
  const pct = n=> furos.length ? Math.round((n / furos.length) * 100) : 0;
  const sel = checklistSelecionados.has(c.id);
  const detonado = lequeTodoDetonado(furos);
  const est = detonado ? 'det' : estadoDoLeque(furos);
  const caixa = checklistModoSelecao
    ? `<label class="ck-check" onclick="event.stopPropagation()"><input type="checkbox" class="ck-sel" ${sel ? 'checked' : ''} onchange="alternarSelecaoLeque('${c.id}')" aria-label="selecionar ${codigo}"></label>`
    : (furos.length
      ? `<label class="ck-check" onclick="event.stopPropagation()"><input type="checkbox" ${c.perfilado || c.liberado ? 'checked' : ''} onchange="alternarLiberarLeque('${c.id}')" aria-label="${codigo}: liberar para tratar" title="${c.tratado ? 'leque já tratado' : c.perfilado ? 'leque completo: já aparece em Prontos para tratar' : c.liberado ? 'liberado: aparece em Prontos para tratar (desmarque para tirar)' : 'marque para liberar este leque em Prontos para tratar, mesmo sem marcar todos os furos'}"></label>`
      : `<label class="ck-check" onclick="event.stopPropagation()"><input type="checkbox" ${c.perfilado ? 'checked' : ''} onchange="toggleChecklistLeque('${c.id}')" aria-label="marcar ${codigo} como perfilado" title="marcar leque como perfilado"></label>`);
  const azs = furos.filter(furoTemAzimute).length;
  const progresso = furos.length ? `
      <div class="ck-progresso">
        <div class="ck-prog-linha"><span class="rot ic ic-perf" title="perfilado" aria-label="perfilado">Per.</span><span class="ck-prog-bar"><i style="width:${pct(feitos)}%"></i></span><span class="num">${feitos===furos.length ? '✓' : ''}${feitos}/${furos.length}</span></div>
        <div class="ck-prog-linha topo"><span class="rot ic ic-topo" title="topografado" aria-label="topografado">Top.</span><span class="ck-prog-bar"><i style="width:${pct(topo)}%"></i></span><span class="num">${topo===furos.length ? '✓' : ''}${topo}/${furos.length}</span></div>
        <div class="ck-prog-linha az"><span class="rot ic ic-az" title="azimute" aria-label="azimute">Az.</span><span class="ck-prog-bar"><i style="width:${pct(azs)}%"></i></span><span class="num">${azs===furos.length ? '✓' : ''}${azs}/${furos.length}</span></div>
      </div>`
    : `<div class="ck-progresso"><span class="ck-sem-furos">sem furos ainda</span></div>`;
  const local = (c.localizacao||'').trim();
  const localNoResumo = local && !agrupado ? `<b>Local:</b> ${escHtml(local)}` : '';
  const eqTxt = textoEquipesLeque(c);
  const partesResumo = [localNoResumo, c.observacao ? `<b>Obs:</b> ${escHtml(c.observacao)}` : '', eqTxt].filter(Boolean);
  const resumo = partesResumo.length && !expandido
    ? `<div class="ck-resumo-texto">${partesResumo.join(' · ')}</div>` : (eqTxt ? `<div class="ck-resumo-texto">${eqTxt}</div>` : '');

  let corpo = '';
  if(expandido){
    const tabela = furos.length === 0 ? '<div class="hint">Nenhum furo nesse leque do checklist ainda.</div>' : `
          <table class="checklist-furos-tabela">
            <thead><tr><th>Furo</th><th title="perfilado"><span class="ic ic-perf" aria-hidden="true">Per.</span><span class="sr-only">Perfilado</span></th><th title="topografado"><span class="ic ic-topo" aria-hidden="true">Top.</span><span class="sr-only">Topografado</span></th><th title="azimute lançado"><span class="ic ic-az" aria-hidden="true">Az.</span><span class="sr-only">Azimute</span></th><th title="obstruído (rocha ou tela)"><span class="ic ic-obs" aria-hidden="true">Obs.</span><span class="sr-only">Obstruído</span></th><th></th></tr></thead>
            <tbody>
              ${furos.map(f=>`
                <tr class="${f.perfilado ? 'feito' : ''} ${f.obstruido ? 'obstruido' : ''}">
                  <td><button type="button" class="ck-furo-num ${((c.equipePerfId && f.equipePerfId && f.equipePerfId !== c.equipePerfId)||(c.equipeTopoId && f.equipeTopoId && f.equipeTopoId !== c.equipeTopoId)) ? 'excecao' : ''}" onclick="alternarEquipeFuro('${f.id}')" aria-expanded="${furosComEquipeAberta.has(f.id)}" title="equipe deste furo (toque para alterar)">F${f.numero}${((c.equipePerfId && f.equipePerfId && f.equipePerfId !== c.equipePerfId)||(c.equipeTopoId && f.equipeTopoId && f.equipeTopoId !== c.equipeTopoId)) ? '<i aria-label="equipe diferente do leque">●</i>' : ''}</button>${htmlEtiquetaEquipeFuro(f)}${f.obstruido && f.obstruidoMotivo ? `<small class="ck-motivo">${escHtml(f.obstruidoMotivo)}</small>` : ''}</td>
                  <td class="${f.obstruido ? 'bloq' : ''}"><input type="checkbox" ${f.perfilado ? 'checked' : ''} ${f.obstruido ? 'disabled' : ''} onchange="toggleChecklistFuro('${f.id}')" title="perfilado" aria-label="F${f.numero} perfilado"></td>
                  <td class="${f.obstruido ? 'bloq' : ''}"><input type="checkbox" ${f.topografado ? 'checked' : ''} ${f.obstruido ? 'disabled' : ''} onchange="toggleChecklistFuroTopografado('${f.id}')" title="topografado" aria-label="F${f.numero} topografado"></td>
                  <td class="${f.obstruido ? 'bloq' : ''}"><input type="checkbox" class="chk-az" ${furoTemAzimute(f) ? 'checked' : ''} ${f.obstruido ? 'disabled' : ''} onchange="toggleChecklistFuroAzimute('${f.id}')" title="azimute lançado" aria-label="F${f.numero} azimute"></td>
                  <td><input type="checkbox" class="chk-obstruido ${furoDetonado(f) ? 'det' : ''}" ${f.obstruido ? 'checked' : ''} onchange="definirObstrucaoChecklistFuro('${f.id}', this.checked ? '${OBSTRUIDO_VALOR}' : '')" title="${furoDetonado(f) ? 'furo detonado' : f.obstruido ? 'obstruído por ' + escHtml((f.obstruidoMotivo || 'causa não informada').toLowerCase()) : 'furo obstruído (rocha, tela ou detonado)'}" aria-label="F${f.numero} obstruído"></td>
                  <td class="ck-acoes-furo">${(f.fotoUrl || fotosPendentes.has(f.id)) ? `<button type="button" class="icon icon-foto ${(f.fotoUrl || fotosPendentes.has(f.id)) ? 'tem' : ''}" onclick="${(f.fotoUrl || fotosPendentes.has(f.id)) ? 'verFotoFuro' : 'tirarFotoFuro'}('${f.id}')" title="${fotosPendentes.has(f.id) ? 'foto guardada no aparelho, aguardando sinal' : f.fotoUrl ? 'ver foto do furo' : 'tirar foto do furo'}" aria-label="foto de F${f.numero}">${fotosPendentes.has(f.id) ? '⏳' : '📷'}</button>` : ''}<button type="button" class="icon icon-nota ${f.observacao ? 'tem' : ''}" onclick="editarObservacaoFuro('${f.id}')" title="${f.observacao ? 'editar anotação' : 'anotar neste furo'}" aria-label="anotação de F${f.numero}">✎</button><button type="button" class="icon icon-remover so-gestor" onclick="removerChecklistFuro('${f.id}')" title="remover furo" aria-label="remover F${f.numero}">✕</button></td>
                </tr>
                ${(()=>{ const m = htmlMetragemFuroChecklist(f); return m ? `<tr class="ck-furo-met"><td colspan="6">${m}</td></tr>` : ''; })()}
                ${(f.id === motivoPendenteId && f.obstruido) ? `<tr class="ck-furo-motivo"><td colspan="6"><span>Causa da obstrução de F${escHtml(String(f.numero))}:</span><div class="ck-motivos">${MOTIVOS_OBSTRUCAO.map(m=>`<button type="button" class="ck-chip" onclick="definirMotivoObstrucao('${f.id}','${m}')">${m}</button>`).join('')}<button type="button" class="ghost" onclick="definirMotivoObstrucao('${f.id}','')">Pular</button></div></td></tr>` : ''}
                ${f.observacao ? `<tr class="ck-furo-nota"><td colspan="6"><span>📝 ${escHtml(f.observacao)}</span></td></tr>` : ''}
                ${furosComEquipeAberta.has(f.id) ? `<tr class="ck-furo-eq"><td colspan="6">
                  <label class="so-gestor">Perfilagem<select onchange="definirEquipeFuro('${f.id}','perf',this.value)" aria-label="F${f.numero} equipe da perfilagem">${htmlOpcoesEquipe(f.equipePerfId,'Igual ao leque')}</select></label>
                  <label class="so-gestor">Topografia<select onchange="definirEquipeFuro('${f.id}','topo',this.value)" aria-label="F${f.numero} equipe da topografia">${htmlOpcoesEquipe(f.equipeTopoId,'Igual ao leque')}</select></label>
                </td></tr>` : ''}
              `).join('')}
            </tbody>
          </table>
          ${(()=>{ const num = v => Number(v) > 0 ? Number(v) : 0, t = furos.reduce((s,f)=> s + num(f.metragemEsperada), 0), r = furos.reduce((s,f)=> s + metrosPerfilFuro(f), 0), n = furos.filter(f=> num(f.metragem) > 0).length, ass = furos.filter(f=> !(num(f.metragem) > 0) && metrosPerfilFuro(f) > 0).length; return (t > 0 || r > 0) ? `<div class="ck-total-esp"><span>${c.tipo === 'cava' ? 'Total planejado' : 'Total esperado do leque'}</span><b>${fmtMetCk(t)} m</b></div><div class="ck-total-real"><span>Total real até agora <small>(${n} de ${furos.length} furos${ass ? ` · ${ass} perfilado${ass > 1 ? 's' : ''} sem real, contando o planejado` : ''})</small></span><b>${fmtMetCk(r)} m</b></div>` : ''; })()}
          ${furos.length ? `<div class="ck-csv-real" style="margin:8px 0"><button type="button" class="ghost" onclick="puxarRealCSV('${c.id}')" title="preenche a profundidade real dos furos deste leque a partir de um CSV (furo;metragem ou leque;furo;metragem)">⬆ Profundidade real (CSV)</button></div>` : ''}
          ${(()=>{
            const linhas = furos.map(f=>({ f, t: textoQuemQuando(f) })).filter(x=>x.t);
            return linhas.length ? `<details class="ck-quem"><summary>Quem marcou (${linhas.length})</summary>${linhas.map(x=>`<div><b>F${escHtml(x.f.numero)}</b> ${escHtml(x.t)}</div>`).join('')}</details>` : '';
          })()}
          ${(()=>{
            const ymd = iso => { if(!iso) return ''; const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
            const campo = (f, k, rot, ok, em)=> ok && em ? `<label class="ck-dt">${rot}<input type="date" max="${ckHojeYMD()}" value="${ymd(em)}" onchange="alterarDataMarca('${f.id}','${k}',this.value,event)"></label>` : '';
            const lin = furos.map(f=>({ f, h: campo(f,'perf','Perf.',f.perfilado,f.perfiladoEm) + campo(f,'topo','Topo.',f.topografado,f.topografadoEm) + campo(f,'az','Az.',furoTemAzimute(f),f.azimuteEm) })).filter(x=>x.h);
            return lin.length ? `<details class="ck-quem"><summary>📅 Datas dos lançamentos (${lin.length})</summary>${lin.map(x=>`<div class="ck-dt-lin"><b>F${escHtml(x.f.numero)}</b>${x.h}</div>`).join('')}</details>` : '';
          })()}`;
    corpo = `
      <div class="ck-corpo">
        ${htmlSeletoresEquipeLeque(c)}
        <div class="checklist-leque-meta">
          <div class="checklist-leque-local">
            ${c.localizacao ? `
              <span class="local-rotulo">Local:</span><span class="texto">${escHtml(c.localizacao)}</span>
              <button type="button" class="icon icon-editar" onclick="editarLocalizacaoChecklistLeque('${c.id}')" title="editar localização" aria-label="editar localização">✎</button>
            ` : `<button type="button" class="link-obs" onclick="editarLocalizacaoChecklistLeque('${c.id}')">+ localização</button>`}
          </div>
          <div class="checklist-leque-obs">
            ${c.observacao ? `
              <span class="texto">${escHtml(c.observacao)}</span>
              <button type="button" class="icon icon-editar" onclick="editarObservacaoChecklistLeque('${c.id}')" title="editar observação" aria-label="editar observação">✎</button>
              <button type="button" class="icon icon-remover" onclick="removerObservacaoChecklistLeque('${c.id}')" title="remover observação" aria-label="remover observação">✕</button>
            ` : `<button type="button" class="link-obs" onclick="editarObservacaoChecklistLeque('${c.id}')">+ observação</button>`}
          </div>
        </div>
        <div class="checklist-furos-body">
          ${tabela}
        </div>
        <div class="ck-ferramentas">
          ${furos.length > 1 ? `<button type="button" class="ghost" onclick="abrirMarcarFaixa('${c.id}')">Marcar faixa de furos</button>` : ''}
          ${c.tipo === 'cava' && checklistFurosDoLequeTodos(c.id).length ? `<button type="button" class="steel so-gestor" onclick="abrirSelecaoFurosCava('${c.id}')" title="escolher quais furos da cava aparecem para tratar">☑ Selecionar furos (${furos.length}/${checklistFurosDoLequeTodos(c.id).length})</button>` : ''}
          ${c.tipo === 'cava' && checklistFurosDoLequeTodos(c.id).length ? `<button type="button" class="ghost perigo so-gestor" onclick="apagarTodosFurosCava('${c.id}')">🗑 Apagar todos os furos</button>` : ''}
          <button type="button" class="ghost" onclick="enviarLequeWhatsApp('${c.id}')">Enviar no WhatsApp</button>
          ${furos.some(f=> f.fotoUrl || fotosPendentes.has(f.id)) ? `<button type="button" class="ghost" onclick="enviarFotosWhatsApp(['${c.id}'])">📷 Enviar fotos</button>` : ''}
        </div>
        <details class="ck-mais-acoes so-gestor" ${ckMaisAbertos.has(c.id) ? 'open' : ''} ontoggle="alternarMaisAcoes('${c.id}', this.open)">
          <summary>Mais ações do gestor</summary>
          <div class="ck-ferramentas">
            <button type="button" class="ghost" onclick="moverLequeChecklist('${c.id}', -1)" aria-label="mover ${codigo} para cima">▲ Subir</button>
            <button type="button" class="ghost" onclick="moverLequeChecklist('${c.id}', 1)" aria-label="mover ${codigo} para baixo">▼ Descer</button>
            ${furos.length ? `
              <button type="button" class="ghost" onclick="aplicarLoteChecklist('perfilado', ['${c.id}'])">Todos perfilados</button>
              <button type="button" class="ghost" onclick="aplicarLoteChecklist('topografado', ['${c.id}'])">Todos topografados</button>` : ''}
            ${c.tratado ? '' : c.liberado ? `<button type="button" class="ghost" onclick="liberarLequeTratamento('${c.id}', false)">↩ Tirar de prontos p/ tratar</button>` : `<button type="button" class="ghost" onclick="liberarLequeTratamento('${c.id}')" title="entra em Prontos para tratar mesmo sem completar as etapas">✓ Liberar para tratar</button>`}
            <button type="button" class="ghost" onclick="verHistoricoLeque('${c.id}')">🕘 Histórico</button>
            <button type="button" class="ghost perigo" onclick="removerChecklistLeque('${c.id}')">Remover leque</button>
          </div>
        </details>
      </div>`;
  }

  return `
    <div class="checklist-leque-card ${c.tipo === 'cava' ? 'ck-cava' : ''} ${c.perfilado ? 'feito' : ''} ${c.liberado && !c.tratado ? 'pronto-trat' : ''} ${sel ? 'selecionado' : ''} ${obstrucaoAlta(obstr, furos.length) ? 'obstr-alta' : ''}" id="ck-card-${c.id}" data-id="${c.id}" data-est="${est}" ${leque100(furos) ? 'data-raios="1"' : ''} title="Leque ${ROTULO_ESTADO[est]}">
      ${detonado ? '<span class="ck-brasas" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>' : ''}
      ${leque100(furos) ? '<span class="ck-raios" aria-hidden="true"><i></i><i></i><i></i></span>' : ''}
      ${c.liberado && !c.tratado && !expandido ? '<span class="ck-pronto-tag" title="liberado: pronto para tratar">⚡ Pronto p/ tratar</span>' : ''}
      <div class="ck-cab" role="button" tabindex="0" aria-expanded="${expandido}" onclick="toggleExpandirChecklist('${c.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleExpandirChecklist('${c.id}')}">
        ${checklistModoSelecao ? '' : `<button type="button" class="ck-arrastar so-gestor" aria-label="arrastar ${codigo} para reorganizar" title="segure e arraste para mudar a posição" onpointerdown="iniciarArrasteChecklist(event, '${c.id}')" onclick="event.stopPropagation()">⠿</button>`}
        ${caixa}
        <span class="ck-codigo">${codigo}<span class="seta">${expandido ? '▾' : '▸'}</span><span class="ck-est-ico" data-est="${est}" role="img" aria-label="${ROTULO_ESTADO[est]}">${ICONE_ESTADO[est]}</span></span>
        ${progresso}
        ${detonado ? `<span class="ck-obstr det" title="todos os furos deste leque foram detonados" aria-label="leque detonado: ${obstr} furos">💥 ${obstr}/${furos.length}<span class="txt"> detonados</span></span>` : obstr ? (obstrucaoAlta(obstr, furos.length)
          ? `<span class="ck-obstr alta" title="${obstr} de ${furos.length} furos obstruídos: possível problema na região deste leque" aria-label="atenção: ${obstr} de ${furos.length} furos obstruídos">⚠ ${obstr}/${furos.length}<span class="txt"> obstr.</span></span>`
          : `<span class="ck-obstr" title="furos obstruídos neste leque" aria-label="${obstr} furo(s) obstruído(s)">⛔ ${obstr}</span>`) : ''}
      </div>
      ${est === 'ok' ? '<span class="ck-selo-ok" aria-label="leque completo" title="leque completo">✓</span>' : ''}
      ${typeof htmlTratadoLeque === 'function' ? htmlTratadoLeque(c) : ''}
      ${resumo}
      ${corpo}
    </div>`;
}

// Seleção em lote: marca vários leques de uma vez (respeitando os filtros).
function alternarModoSelecaoChecklist(){
  checklistModoSelecao = !checklistModoSelecao;
  if(!checklistModoSelecao) checklistSelecionados.clear();
  renderChecklist();
}
function alternarSelecaoLeque(id){
  if(checklistSelecionados.has(id)) checklistSelecionados.delete(id);
  else checklistSelecionados.add(id);
  renderChecklist();
}
function selecionarVisiveisChecklist(){
  (window.__ckVisiveisIds || []).forEach(id=> checklistSelecionados.add(id));
  renderChecklist();
}
function renderBarraLoteChecklist(visiveis){
  const barra = el('checklist-acoes-lote');
  if(!barra) return;
  if(!checklistModoSelecao){ barra.style.display = 'none'; barra.innerHTML = ''; return; }
  barra.style.display = 'flex';
  const n = checklistSelecionados.size;
  barra.innerHTML = `
    <span class="qtd">${n} leque${n===1?'':'s'} selecionado${n===1?'':'s'}</span>
    <button type="button" class="ghost" onclick="selecionarVisiveisChecklist()">Selecionar visíveis (${visiveis.length})</button>
    <button type="button" class="steel so-gestor" onclick="aplicarLoteChecklist('perfilado')" ${n?'':'disabled'}>Marcar perfilados</button>
    <button type="button" class="steel so-gestor" onclick="aplicarLoteChecklist('topografado')" ${n?'':'disabled'}>Marcar topografados</button>
    <button type="button" class="ghost so-gestor" onclick="aplicarLoteChecklist('limpar')" ${n?'':'disabled'}>Limpar marcas</button>`;
}

// Aplica uma marcação a todos os furos dos leques informados (ou dos selecionados).
// Furos obstruídos (rocha/tela) ficam de fora: não dá pra perfilar/topografar.
async function aplicarLoteChecklist(acao, idsExplicitos){
  if(!exigirGestor('marcar ou limpar vários leques de uma vez')) return;
  const ids = idsExplicitos || [...checklistSelecionados];
  const leques = ids.map(id=> checklistLeques.find(c=>c.id===id)).filter(Boolean);
  if(!leques.length) return;
  if(acao === 'limpar' && !(await confirmDialog(`Limpar as marcas de perfilagem e topografia de ${leques.length} leque(s)?`, 'Limpar'))) return;
  if(acao !== 'limpar' && precisaEscolherEquipe('lote')){
    const nF = leques.reduce((t, c)=> t + checklistFurosDoLeque(c.id).filter(f=> !f.obstruido && !(acao === 'perfilado' ? f.perfilado : f.topografado)).length, 0);
    return comEquipeProducao(acao === 'perfilado' ? 'perf' : 'topo', nF, 'lote', ()=> aplicarLoteChecklist(acao, idsExplicitos));
  }

  const agora = agoraLanc();
  const snapLeques = [], snapFuros = [];
  let furosAlterados = 0, puladosObstruidos = 0, bloqueadosLimpar = 0;
  leques.forEach(c=>{
    snapLeques.push({ id:c.id, perfilado:c.perfilado });
    const furos = checklistFurosDoLeque(c.id);
    if(acao === 'perfilado' && !c.perfilado){
      c.perfilado = true; enfileirar('checklist_leques', 'update', { id:c.id, perfilado:true });
    }
    if(acao === 'limpar' && c.perfilado && podeDesmarcar(c.perfiladoPor, c.equipePerfId)){
      c.perfilado = false; enfileirar('checklist_leques', 'update', { id:c.id, perfilado:false });
    }
    furos.forEach(f=>{
      const antes = { id:f.id, perfilado:f.perfilado, perfiladoEm:f.perfiladoEm, topografado:f.topografado, topografadoEm:f.topografadoEm };
      let mudou = false;
      if(acao === 'limpar'){
        if((f.perfilado && !podeDesmarcarFuro(f,'perf')) || (f.topografado && !podeDesmarcarFuro(f,'topo'))){ bloqueadosLimpar++; }
        else if(f.perfilado || f.topografado){
          f.perfilado = false; f.perfiladoEm = null; f.topografado = false; f.topografadoEm = null; mudou = true;
        }
      }else if(f.obstruido){
        puladosObstruidos++;
      }else if(acao === 'perfilado' && !f.perfilado){
        f.perfilado = true; f.perfiladoEm = agora; mudou = true;
      }else if(acao === 'topografado' && !f.topografado){
        f.topografado = true; f.topografadoEm = agora; mudou = true;
      }
      if(mudou){
        snapFuros.push(antes); furosAlterados++;
        const reg = { id:f.id };
        if(acao !== 'topografado'){ reg.perfilado = f.perfilado; reg.perfilado_em = f.perfiladoEm; }
        if(acao !== 'perfilado'){ reg.topografado = f.topografado; reg.topografado_em = f.topografadoEm; }
        enfileirar('checklist_furos', 'update', reg);
      }
    });
  });
  salvarChecklistLocal();
  salvarChecklistFurosLocal();
  if(!idsExplicitos){ checklistSelecionados.clear(); checklistModoSelecao = false; }
  renderChecklist();

  const rot = acao === 'perfilado' ? 'perfilados' : acao === 'topografado' ? 'topografados' : 'limpos';
  showToast(`${furosAlterados} furo(s) de ${leques.length} leque(s) marcados como ${rot}.${puladosObstruidos ? ' ('+puladosObstruidos+' obstruído(s) ignorado(s))' : ''}${bloqueadosLimpar ? ' ('+bloqueadosLimpar+' de outra equipe mantido(s))' : ''}`, {
    acaoLabel: 'Desfazer',
    onAcao: ()=> desfazerLoteChecklist(snapLeques, snapFuros)
  });
}
function desfazerLoteChecklist(snapLeques, snapFuros){
  snapLeques.forEach(s=>{
    const c = checklistLeques.find(x=>x.id===s.id);
    if(c && c.perfilado !== s.perfilado){ c.perfilado = s.perfilado; enfileirar('checklist_leques', 'update', { id:c.id, perfilado:c.perfilado }); }
  });
  snapFuros.forEach(s=>{
    const f = checklistFuros.find(x=>x.id===s.id);
    if(!f) return;
    f.perfilado = s.perfilado; f.perfiladoEm = s.perfiladoEm; f.topografado = s.topografado; f.topografadoEm = s.topografadoEm;
    const reg = { id:f.id, perfilado:f.perfilado, perfilado_em:f.perfiladoEm, topografado:f.topografado, topografado_em:f.topografadoEm };
    if('azimuteOk' in s){ f.azimuteOk = !!s.azimuteOk; reg.azimute_ok = f.azimuteOk; if(f.azimuteOk && !f.azimuteEm) f.azimuteEm = agoraLanc(); if(!f.azimuteOk) f.azimuteEm = null; reg.azimute_em = f.azimuteEm || null; }
    enfileirar('checklist_furos', 'update', reg);
  });
  salvarChecklistLocal();
  salvarChecklistFurosLocal();
  renderChecklist();
  showToast('Desfeito.');
}

(function ligarFiltrosChecklist(){
  const busca = document.getElementById('checklist-busca');
  const local = document.getElementById('checklist-filtro-local');
  const sel = document.getElementById('btn-checklist-selecionar');
  const det = document.getElementById('checklist-adicionar');
  if(busca) busca.addEventListener('input', ()=>{ checklistFiltro.busca = busca.value; renderChecklist(); });
  if(busca) busca.addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); irParaFuroBuscado(busca.value); } });
  if(local) local.addEventListener('change', ()=>{ checklistFiltro.local = local.value; renderChecklist(); });
  if(sel) sel.addEventListener('click', alternarModoSelecaoChecklist);
  const grupoF = document.getElementById('ck-ferr-topo');
  if(grupoF) grupoF.addEventListener('toggle', ()=>{ if(grupoF.dataset.prog){ delete grupoF.dataset.prog; return; } grupoF.dataset.tocado = '1'; });
  if(det) det.addEventListener('toggle', ()=>{ if(det.dataset.prog){ delete det.dataset.prog; return; } det.dataset.tocado = '1'; });
})();

// Agrupa códigos consecutivos do mesmo tipo em intervalos (LQ01, LQ02, LQ03,
// LQ04, LQ05 vira "LQ01 ao LQ05") — reduz bastante a poluição visual de
// listas longas na mensagem do WhatsApp. Só vira intervalo a partir de 3
// seguidos; com 1 ou 2, listar direto já é igual de curto ou mais claro.
function compactarCodigosEmIntervalos(itens){
  const porTipo = {};
  itens.forEach(it=>{
    if(!porTipo[it.tipo]) porTipo[it.tipo] = [];
    porTipo[it.tipo].push(it.numero);
  });

  const blocos = [];
  Object.keys(porTipo).forEach(tipo=>{
    const prefixo = PREFIXO[tipo] || tipo;
    // Ordena numericamente mas guarda o texto original (com zero à esquerda,
    // tipo "01") pra exibir igual foi digitado.
    const comLetra = porTipo[tipo].filter(n=> !/^\d+$/.test(n)).sort(cmpNumero); // 08A, 08B: nunca viram intervalo
    comLetra.forEach(n=> blocos.push(`${prefixo}${n}`));
    const numeros = porTipo[tipo].filter(n=> /^\d+$/.test(n))
      .map(n=> ({ texto: n, valor: parseInt(n, 10) }))
      .sort((a,b)=> a.valor - b.valor);

    let inicio = 0;
    for(let i = 1; i <= numeros.length; i++){
      const fimDaSequencia = i === numeros.length || numeros[i].valor !== numeros[i-1].valor + 1;
      if(fimDaSequencia){
        const grupo = numeros.slice(inicio, i);
        if(grupo.length >= 3){
          blocos.push(`${prefixo}${grupo[0].texto} ao ${prefixo}${grupo[grupo.length-1].texto}`);
        }else{
          grupo.forEach(g=> blocos.push(`${prefixo}${g.texto}`));
        }
        inicio = i;
      }
    }
  });
  return blocos;
}

// Monta o bloco de resumo (leques + furos) de UM realce — reaproveitado tanto
// pra mandar um realce só quanto pra combinar vários no mesmo relatório.
// Furos obstruídos (rocha ou tela) dos leques informados, um leque por linha:
// "LQ01 (Galeria Norte): F02, F05". Vazio se não houver nenhum.
function blocoObstruidosWhatsApp(itens){
  const linhas = [];
  itens.forEach(c=>{
    const obs = checklistFurosDoLeque(c.id).filter(f=>f.obstruido);
    if(!obs.length) return;
    const furos = obs.map(f=>`F${f.numero}${f.obstruidoMotivo ? ' (' + semAcento(f.obstruidoMotivo).toLowerCase() + ')' : ''}`).join(', ');
    const total = checklistFurosDoLeque(c.id).length;
    const alerta = obstrucaoAlta(obs.length, total) ? ` ⚠️ ATENCAO: ${obs.length} de ${total} furos obstruidos` : '';
    linhas.push(`${PREFIXO[c.tipo]}${c.numero}${localSeAmbiguo(c, itens)}: ${furos}${alerta}`);
  });
  return linhas.length ? `⛔ *FUROS OBSTRUIDOS*\n${linhas.join('\n')}` : '';
}
function blocoNotasFurosWhatsApp(itens){
  const linhas = [];
  itens.forEach(c=> checklistFurosDoLeque(c.id).filter(f=>f.observacao).forEach(f=> linhas.push(`${PREFIXO[c.tipo]}${c.numero} F${f.numero}: ${semAcento(f.observacao)}`)));
  return linhas.length ? `📝 *NOTAS DOS FUROS*\n${linhas.join('\n')}` : '';
}

// Leque que já tem furo feito mas ainda falta algum (obstruídos não contam): não é "pendente", está em andamento.
function lequeEmAndamentoEtapa(c, campo){
  const uteis = checklistFurosDoLeque(c.id).filter(f=>!f.obstruido);
  return uteis.some(f=>f[campo]) && uteis.some(f=>!f[campo]);
}
// Leques que já começaram (algum furo perfilado ou topografado) mas ainda não terminaram:
// mostra, furo a furo, o que falta perfilar e o que falta topografar (obstruídos não contam).
function blocoEmAndamentoWhatsApp(itens){
  const linhas = [];
  itens.forEach(c=>{
    const fl = checklistFurosDoLeque(c.id);
    if(!fl.length || !fl.some(f=>f.perfilado || f.topografado)) return;
    const uteis = fl.filter(f=>!f.obstruido);
    const faltaPerf = uteis.filter(f=>!f.perfilado), faltaTopo = uteis.filter(f=>!f.topografado);
    if(!faltaPerf.length && !faltaTopo.length) return;
    const nomes = arr=> arr.map(f=>'F'+f.numero).join(', ');
    const linha = (rot, falta)=> falta.length
      ? `  ▸ ${rot}: ${uteis.length - falta.length}/${uteis.length} - FALTAM ${nomes(falta)}`
      : `  ▸ ${rot}: completa ✅`;
    linhas.push(`*${PREFIXO[c.tipo]}${c.numero}*${localSeAmbiguo(c, itens)}\n${linha('Perfilagem', faltaPerf)}\n${linha('Topografia', faltaTopo)}`);
  });
  return linhas.length ? `🔶 *EM ANDAMENTO (JA INICIADOS, FALTA TERMINAR)*\n${linhas.join('\n')}` : '';
}
// O local do leque não vai no relatório; só aparece (entre parênteses) quando há dois leques
// com o mesmo código no mesmo envio e o local é o que os distingue.
function localSeAmbiguo(c, itens){
  const local = (c.localizacao||'').trim(); if(!local) return '';
  const repetido = itens.some(o=> o.id !== c.id && o.tipo === c.tipo && o.numero === c.numero);
  return repetido ? ' (' + semAcento(local) + ')' : '';
}
// Linha com a área do realce (nível, ex: N-125 TR6733) logo abaixo do nome, quando cadastrada.
function linhaAreaRealceWa(anelId){
  const a = aneis.find(x=>x.id === anelId);
  return a && (a.nivel || '').trim() ? `Area: ${semAcento(a.nivel.trim())}\n` : '';
}
// No resumo (WhatsApp), furo obstruído/detonado sai das contagens de perfilados/topografados (o % é sobre os furos que podem ser feitos).
const feitoPerf = f => !!(f.perfilado || f.obstruido);
const feitoTopo = f => !!(f.topografado || f.obstruido);
function barraWa(pct){ const n = Math.round(Math.max(0,Math.min(100,pct))/10); return '▓'.repeat(n) + '░'.repeat(10-n); }
function semAcento(t){ return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

// Resumo (leques + furos + listas) de um conjunto de leques do checklist.
function resumoChecklistItens(itens){
  const feitos = itens.filter(c=>c.perfilado).length;
  const ids = new Set(itens.map(c=>c.id));
  const todosFuros = checklistFuros.filter(f=>ids.has(f.checklistLequeId));
  const uteis = todosFuros.filter(f=>!f.obstruido); // obstruído/detonado sai da conta: 100% = tudo que dava para fazer
  const fp = uteis.filter(f=>f.perfilado).length;
  const ft = uteis.filter(f=>f.topografado).length;
  const total = uteis.length;
  const pf = total > 0 ? Math.round((fp / total) * 100) : 0;
  const pt = total > 0 ? Math.round((ft / total) * 100) : 0;
  const topo = c=>{ const fl = checklistFurosDoLeque(c.id); return fl.length > 0 && fl.every(feitoTopo); };
  const lista = (rotulo, codigos)=> codigos.length ? `*${rotulo}*\n${codigos.join('\n')}\n` : '';
  let t = `Leques: ${feitos}/${itens.length} perfilados\n`;
  t += `Furos perfilados: ${fp}/${total} (${pf}%)\n${barraWa(pf)}\nFuros topografados: ${ft}/${total} (${pt}%)\n${barraWa(pt)}\n`;
  t += lista('✅ PERFILADOS', compactarCodigosEmIntervalos(itens.filter(c=>c.perfilado)));
  t += lista('🟡 PENDENTES (NAO INICIADOS)', compactarCodigosEmIntervalos(itens.filter(c=>!c.perfilado && !lequeEmAndamentoEtapa(c,'perfilado'))));
  t += `\n`;
  t += lista('✅ TOPOGRAFADOS', compactarCodigosEmIntervalos(itens.filter(topo)));
  t += lista('🟡 PENDENTES TOPOGRAFIA (NAO INICIADOS)', compactarCodigosEmIntervalos(itens.filter(c=>!topo(c) && !lequeEmAndamentoEtapa(c,'topografado'))));
  const andamento = blocoEmAndamentoWhatsApp(itens);
  if(andamento) t += `\n${andamento}\n`;
  return t.trim();
}

// Realce com leques em áreas diferentes: cada localização vira uma seção própria
// (o mesmo número de leque pode existir em mais de uma área).
function montarBlocoRealceComLocais(anelId, itens, nomeRealce){
  const grupos = new Map();
  itens.forEach(c=>{
    const chave = (c.localizacao || '').trim();
    if(!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(c);
  });
  const chaves = [...grupos.keys()]; // ordem em que cada localização apareceu pela primeira vez
  let bloco = `📍 *Realce ${semAcento(nomeRealce)}*\n` + linhaAreaRealceWa(anelId);
  const partes = chaves.map(k=>{
    const titulo = k ? `*Local: ${semAcento(k)}*` : `*Local nao informado*`;
    return `${titulo}\n${resumoChecklistItens(grupos.get(k))}`;
  });
  bloco += partes.join('\n\n');
  const obstruidos = blocoObstruidosWhatsApp(itens);
  if(obstruidos) bloco += `\n\n${obstruidos}`;
  const notasF = blocoNotasFurosWhatsApp(itens);
  if(notasF) bloco += `\n\n${notasF}`;
  const comObs = itens.filter(c=>c.observacao);
  if(comObs.length){
    bloco += `\n\n📝 *OBSERVACOES DOS LEQUES*\n`;
    bloco += comObs.map(c=> `${PREFIXO[c.tipo]}${c.numero}${localSeAmbiguo(c, itens)}: ${c.observacao}`).join('\n');
  }
  const obsGerais = checklistObsGeraisDoAnel(anelId);
  if(obsGerais.length){
    bloco += `\n\n📝 *OBSERVACOES GERAIS*\n`;
    bloco += obsGerais.map(o=> `- ${o.texto}`).join('\n');
  }
  return bloco.trim();
}

function montarBlocoRealceParaWhatsApp(anelId){
  const anel = aneis.find(a=>a.id===anelId);
  const nomeRealce = anel ? anel.nome : '-';
  const itens = checklistDoAnel(anelId);
  if(itens.some(c=>(c.localizacao||'').trim())) return montarBlocoRealceComLocais(anelId, itens, nomeRealce);
  const feitos = itens.filter(c=>c.perfilado).length;

  const idsLequesChecklist = new Set(itens.map(c=>c.id));
  const todosFuros = checklistFuros.filter(f=>idsLequesChecklist.has(f.checklistLequeId));
  const furosUteis = todosFuros.filter(f=>!f.obstruido); // obstruído/detonado fora da conta
  const furosPerfilados = furosUteis.filter(f=>f.perfilado).length;
  const furosTopografados = furosUteis.filter(f=>f.topografado).length;
  const totalFuros = furosUteis.length;
  const pctFuros = totalFuros > 0 ? Math.round((furosPerfilados / totalFuros) * 100) : 0;
  const pctTopo = totalFuros > 0 ? Math.round((furosTopografados / totalFuros) * 100) : 0;

  const codigosPerfilados = compactarCodigosEmIntervalos(itens.filter(c=>c.perfilado));
  const codigosPendentes = compactarCodigosEmIntervalos(itens.filter(c=>!c.perfilado && !lequeEmAndamentoEtapa(c,'perfilado')));

  // Topografia por leque — usa os furos já marcados no checklist (não é um
  // campo novo): um leque conta como topografado quando tem furo lançado e
  // TODOS os furos dele já estão marcados como topografados.
  const codigosTopografados = compactarCodigosEmIntervalos(itens.filter(c=>{
    const furosDoLeque = checklistFurosDoLeque(c.id);
    return furosDoLeque.length > 0 && furosDoLeque.every(feitoTopo);
  }));
  const codigosPendentesTopografia = compactarCodigosEmIntervalos(itens.filter(c=>{
    const furosDoLeque = checklistFurosDoLeque(c.id);
    return !(furosDoLeque.length > 0 && furosDoLeque.every(feitoTopo)) && !lequeEmAndamentoEtapa(c,'topografado');
  }));

  if(itens.length === 0 && checklistObsGeraisDoAnel(anelId).length === 0){
    return `📍 *Realce ${nomeRealce}*\nNada no checklist ainda.`;
  }

  let bloco = `📍 *Realce ${nomeRealce}*\n` + linhaAreaRealceWa(anelId);
  if(itens.length > 0){
    bloco += `Leques: ${feitos}/${itens.length} perfilados\n`;
    bloco += `Furos perfilados: ${furosPerfilados}/${totalFuros} (${pctFuros}%)\n${barraWa(pctFuros)}\nFuros topografados: ${furosTopografados}/${totalFuros} (${pctTopo}%)\n${barraWa(pctTopo)}\n`;
    // Cada intervalo (ou leque avulso) vai numa linha própria, pra ler de relance.
    const lista = (rotulo, codigos)=> codigos.length ? `*${rotulo}*\n${codigos.join('\n')}\n` : '';
    bloco += lista('✅ PERFILADOS', codigosPerfilados);
    bloco += lista('🟡 PENDENTES (NAO INICIADOS)', codigosPendentes);
    bloco += `\n`;
    bloco += lista('✅ TOPOGRAFADOS', codigosTopografados);
    bloco += lista('🟡 PENDENTES TOPOGRAFIA (NAO INICIADOS)', codigosPendentesTopografia);
    const andamento = blocoEmAndamentoWhatsApp(itens);
    if(andamento) bloco += `\n${andamento}\n`;
    bloco = bloco.trim();
  }

  // Observações lançadas em cada leque do checklist — ajuda quem lê a
  // entender o "porquê" por trás dos números, não só o placar.
  const obstruidosTxt = blocoObstruidosWhatsApp(itens);
  if(obstruidosTxt) bloco += `\n\n${obstruidosTxt}`;
  const notasFTxt = blocoNotasFurosWhatsApp(itens);
  if(notasFTxt) bloco += `\n\n${notasFTxt}`;
  const lequesComObs = itens.filter(c=>c.observacao);
  if(lequesComObs.length){
    bloco += `\n\n📝 *OBSERVACOES DOS LEQUES*\n`;
    bloco += lequesComObs.map(c=> `${PREFIXO[c.tipo]}${c.numero}: ${c.observacao}`).join('\n');
  }

  // Observações gerais do realce (não ligadas a nenhum leque específico).
  const obsGerais = checklistObsGeraisDoAnel(anelId);
  if(obsGerais.length){
    bloco += `\n\n📝 *OBSERVACOES GERAIS*\n`;
    bloco += obsGerais.map(o=> `- ${o.texto}`).join('\n');
  }

  return bloco.trim();
}

// Monta o relatório completo — um ou vários realces, cada um no seu bloco,
// pra equipe se orientar mesmo quando turnos diferentes perfilaram realces
// diferentes.
function montarRelatorioChecklistParaWhatsApp(idsRealces){
  let msg = `📋 *CHECKLIST DE PERFILAGEM*\n`;
  msg += `${new Date().toLocaleString('pt-BR')}\n`;
  msg += `${idsRealces.length} realce${idsRealces.length>1?'s':''}\n\n`;
  msg += idsRealces.map(id=> montarBlocoRealceParaWhatsApp(id)).join('\n\n----------\n\n');
  return msg.trim();
}

// Rodape do relatorio: produtividade da SEMANA ATUAL por equipe, com os nomes
// dos integrantes. Texto so em ASCII (sem acentos), como o resto da mensagem.
function montarBlocoProdutividadeSemanalWhatsApp(){
  const inicio = inicioDaSemana(new Date());
  const fim = new Date(inicio); fim.setDate(fim.getDate() + 6);
  const semana = dataISOLocal(inicio);
  const projeto = configApp.projetoAtivo || '';
  const dd = d => String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0');
  const num = n => (Math.round(n*10)/10).toFixed(1).replace('.', ',');
  const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  const semAcento = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '');
  const lista = equipesDoProjeto();
  let out = `📈 *PRODUTIVIDADE SEMANAL*\n${dd(inicio)} a ${dd(fim)}${projeto ? ' - Projeto ' + semAcento(projeto) : ''}\n\n`;
  if(lista.length === 0) return out + 'Nenhuma equipe cadastrada neste projeto.';
  let totM = 0, totP = 0;
  out += lista.map(e=>{
    const r = somaLancamentos(e.id, dataISOLocal(inicio), dataISOLocal(fim));
    const m = r.metros, p = r.pontos;
    totM += m; totP += p;
    const dados = (r.qtd === 0) ? 'sem lancamento' : `${num(m)} m perfilados | ${plural(p, 'ponto topografado', 'pontos topografados')}`;
    return `*${semAcento(e.nome)}*${e.integrantes ? ' (' + semAcento(e.integrantes) + ')' : ''}\n${dados}`;
  }).join('\n\n');
  out += `\n\n*Total da semana:* ${num(totM)} m perfilados | ${plural(totP, 'ponto topografado', 'pontos topografados')}`;
  return out;
}

function montarBlocoProdutividadeMensalWhatsApp(){
  const chave = chaveMesComOffset(0);
  const semAcento = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '');
  const num = n => (Math.round(n*10)/10).toFixed(1).replace('.', ',');
  const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  const { lista, porEquipe, semanas } = calcularProdutividadeMensal(chave);
  const projeto = configApp.projetoAtivo || '';
  let out = `📈 *PRODUTIVIDADE MENSAL*\n${semAcento(nomeMesDaChave(chave))}${projeto ? ' - Projeto ' + semAcento(projeto) : ''}\n\n`;
  if(lista.length === 0) return out + 'Nenhuma equipe cadastrada neste projeto.';
  let totM = 0, totP = 0;
  out += lista.map(e=>{
    const d = porEquipe[e.id]; totM += d.metros; totP += d.pontos;
    return `*${semAcento(e.nome)}*${e.integrantes ? ' (' + semAcento(e.integrantes) + ')' : ''}\n${num(d.metros)} m perfilados | ${plural(d.pontos, 'ponto topografado', 'pontos topografados')}`;
  }).join('\n\n');
  out += `\n\n*Total do mes:* ${num(totM)} m perfilados | ${plural(totP, 'ponto topografado', 'pontos topografados')}`;
  out += `\n(${semanas.length} ${semanas.length === 1 ? 'dia com lancamento' : 'dias com lancamento'})`;
  return out;
}

async function copiarTextoResumo(texto){
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){ await navigator.clipboard.writeText(texto); return true; }
  }catch(e){}
  try{
    const ta = document.createElement('textarea'); ta.value = texto; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
  }catch(e){ return false; }
}
// Abre o WhatsApp; se o navegador bloquear a janela (acontece depois de esperar upload), navega na mesma aba.
function abrirWhatsApp(url){ const w = window.open(url, '_blank'); if(!w) location.href = url; }
// Único jeito de montar o link do WhatsApp (com o número configurado, se houver) e de enviar texto.
function urlWhatsApp(texto){
  const base = configApp.whatsapp ? `https://wa.me/${configApp.whatsapp}` : 'https://wa.me/';
  return texto ? `${base}?text=${encodeURIComponent(texto)}` : base;
}
function enviarWhatsApp(texto){ abrirWhatsApp(urlWhatsApp(texto)); }
// Status só dos realces FAVORITOS (⭐ na aba Realce), direto, sem escolher e sem fotos
function enviarStatusTodosRealces(){
  const ids = aneisNoEscopoAtual().filter(a=> ehFavoritoRealce(a.id) && checklistDoAnel(a.id).length).map(a=>a.id);
  if(!ids.length){ showToast('Nenhum realce favorito com checklist. Toque na ⭐ do realce, na aba Realce, para favoritar.', { tipo:'aviso' }); return; }
  enviarRelatorioWhatsApp(ids);
}
async function enviarRelatorioWhatsApp(idsRealces){
  const mensagem = montarRelatorioChecklistParaWhatsApp(idsRealces);
  enviarWhatsApp(mensagem);
}

// Antes de enviar, deixa escolher quais realces entram no relatório — útil
// porque um turno pode ter perfilado um realce e outro turno, outro; a
// equipe se orienta melhor vendo tudo junto, não só o realce ativo agora.
// Manda uma imagem do infográfico pelo WhatsApp. Diferente do relatório de
// texto do checklist: não existe um jeito de anexar arquivo automaticamente
// num link "wa.me" (só texto pré-preenchido dá pra fazer assim). Então o
// caminho é: gerar a imagem na hora (html2canvas) e usar o compartilhamento
// nativo do aparelho — no celular, isso abre a folha de compartilhar com a
// imagem já pronta, só falta escolher o WhatsApp na lista. Em telas sem esse
// recurso (a maioria dos desktops), baixa a imagem e abre o WhatsApp Web,
// pra colar manualmente.
// Gera a imagem do infográfico: sempre em tema claro, largura fixa (igual em celular e
// computador), sem botões, campos de lançamento nem textos de ajuda — só o que é relatório.
async function gerarImagemInfografico(){
  const cardEl = document.querySelector('#view-infografico .view-card');
  if(!cardEl) throw new Error('infográfico não encontrado');
  if(typeof html2canvas !== 'function') throw new Error('biblioteca de imagem não carregou (precisa de internet na primeira vez)');
  const agora = new Date();
  const dataTxt = String(agora.getDate()).padStart(2,'0') + '/' + String(agora.getMonth()+1).padStart(2,'0') + '/' + agora.getFullYear()
    + ' ' + String(agora.getHours()).padStart(2,'0') + ':' + String(agora.getMinutes()).padStart(2,'0');
  const escopo = configApp.projetoAtivo ? 'Projeto ' + configApp.projetoAtivo : 'Todos os projetos';
  const quem = nomeDoUsuario();
  const canvas = await html2canvas(cardEl, {
    backgroundColor: '#ffffff',
    scale: 2,
    useCORS: true,
    windowWidth: 900,
    onclone: (doc)=>{
      doc.body.classList.remove('dark-mode');
      doc.body.style.background = '#ffffff';
      const card = doc.querySelector('#view-infografico .view-card');
      if(!card) return;
      card.style.width = '860px'; card.style.maxWidth = 'none'; card.style.margin = '0'; card.style.border = 'none'; card.style.boxShadow = 'none';
      // Tira tudo que é controle (botões, lançamento, ajuda, navegação) — fica só o relatório.
      card.querySelectorAll('button, .ajuda, .inp-somar, .equipe-soma, .ck-form-topo, .view-card-header .spacer, #infografico-vazio').forEach(n=> n.remove());
      card.querySelectorAll('.info-grafico, .infografico-kpi, .progress-fill, .equipe-barra').forEach(n=>{ n.classList.remove('info-grafico', 'fx-ativo', 'cheio'); n.style.animation = 'none'; }); // efeitos de tela não vão na imagem
      card.querySelectorAll('.equipe-semana-nav').forEach(n=>{ n.style.justifyContent = 'center'; });
      // Gráficos SVG: o html2canvas não resolve var(--cor) dentro do SVG nem respeita
      // preserveAspectRatio="none" (cortava a direita e deixava o gráfico vazio). Aqui
      // fixamos cores reais (tema claro) e um tamanho em pixels proporcional ao viewBox.
      card.querySelectorAll('svg.infografico-chart').forEach(s=>{
        const larg = 800; // card tem 860px de largura menos o padding interno
        const vb = (s.getAttribute('viewBox') || '0 0 900 170').split(/\s+/).map(Number);
        const alt = Math.round(larg * (vb[3] || 170) / (vb[2] || 900));
        s.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        s.setAttribute('width', String(larg)); s.setAttribute('height', String(alt));
        s.style.width = larg + 'px'; s.style.height = alt + 'px';
        // O html2canvas copia as cores já calculadas (do tema escuro, se for o caso) para dentro
        // do SVG; aqui cada parte volta para as cores do tema claro da imagem.
        const cor = s.dataset.corExport || '#ff431d';
        const pinta = (sel, props)=> s.querySelectorAll(sel).forEach(n=> Object.entries(props).forEach(([k,v])=> n.style.setProperty(k, v)));
        s.querySelectorAll('[data-pulso]').forEach(n=> n.remove()); // efeitos contínuos não vão na imagem
        pinta('[data-exp="stop"]', { 'stop-color': cor });
        pinta('[data-exp="linha"]', { stroke: cor });
        pinta('[data-exp="ponto"]', { fill: '#ffffff', stroke: cor });
        pinta('[data-exp="ponto-ultimo"]', { fill: cor, stroke: cor });
        pinta('[data-exp="valor"]', { fill: '#191231' });
        pinta('[data-exp="meta"]', { fill: '#565668', stroke: '#565668' });
        s.querySelectorAll('line[data-exp="meta"]').forEach(n=> n.style.setProperty('fill', 'none'));
      });
      // Campos de total viram texto simples (no PDF/imagem não se digita).
      card.querySelectorAll('.equipe-campo input').forEach(i=>{ i.style.border = 'none'; i.style.background = 'transparent'; });
      const topo = doc.createElement('div');
      topo.style.cssText = 'padding:18px 20px 12px; border-bottom:2px solid #ff431d; margin-bottom:6px; font-family:Segoe UI,system-ui,sans-serif; color:#191231;';
      topo.innerHTML = '<div style="font-size:22px;font-weight:800;letter-spacing:.3px;">BlastHole Manager &mdash; Infogr&aacute;fico</div>'
        + '<div style="font-size:13px;color:#565668;margin-top:4px;">' + escHtml(escopo) + ' &middot; gerado em ' + dataTxt + (quem ? ' &middot; por ' + escHtml(quem) : '') + '</div>';
      card.insertBefore(topo, card.firstChild);
    }
  });
  const blob = await new Promise(res=> canvas.toBlob(res, 'image/png'));
  if(!blob) throw new Error('não foi possível gerar a imagem');
  const nomeArquivo = `infografico-${agora.getFullYear()}-${String(agora.getMonth()+1).padStart(2,'0')}-${String(agora.getDate()).padStart(2,'0')}.png`;
  return { blob, nomeArquivo };
}

function baixarBlob(blob, nomeArquivo){
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = nomeArquivo;
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  setTimeout(()=> URL.revokeObjectURL(url), 4000);
}

// Baixa a imagem como arquivo PNG (computador ou celular), sem abrir WhatsApp.
async function baixarImagemInfografico(){
  const btn = el('btn-baixar-imagem-infografico');
  const original = btn ? btn.innerHTML : '';
  if(btn){ btn.disabled = true; btn.textContent = 'Gerando imagem...'; }
  try{
    const { blob, nomeArquivo } = await gerarImagemInfografico();
    baixarBlob(blob, nomeArquivo);
    showToast('Imagem baixada: ' + nomeArquivo, { erro:false });
  }catch(err){
    showToast('Erro ao gerar a imagem: ' + (err && err.message ? err.message : err));
  }finally{
    if(btn){ btn.disabled = false; btn.innerHTML = original; }
  }
}
el('btn-baixar-imagem-infografico').addEventListener('click', baixarImagemInfografico);

async function enviarFotoInfograficoWhatsApp(){
  if(!configApp.whatsapp){
    showToast('Cadastre um número de WhatsApp em Config antes de enviar.');
    return;
  }
  const btn = el('btn-enviar-foto-infografico-whatsapp');
  if(!btn) return;
  const htmlOriginal = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = 'Gerando imagem...';
  try{
    const { blob, nomeArquivo } = await gerarImagemInfografico();
    const arquivo = new File([blob], nomeArquivo, { type: 'image/png' });
    if(navigator.canShare && navigator.canShare({ files: [arquivo] })){
      try{
        await navigator.share({ files: [arquivo], title: 'Infográfico' });
      }catch(err){
        if(err.name !== 'AbortError') showToast('Não foi possível compartilhar a imagem.');
      }
    }else{
      baixarBlob(blob, nomeArquivo);
      enviarWhatsApp();
      showToast('Imagem baixada — anexe ela na conversa do WhatsApp que abriu.', { erro:false });
    }
  }catch(err){
    showToast('Erro ao gerar a imagem: ' + (err && err.message ? err.message : err));
  }finally{
    btn.disabled = false;
    btn.innerHTML = htmlOriginal;
  }
}
el('btn-enviar-foto-infografico-whatsapp').addEventListener('click', enviarFotoInfograficoWhatsApp);

function abrirModalEscolherRealcesWhatsApp(){
  // só os realces do projeto ativo (ou todos, se nenhum projeto estiver selecionado)
  const aneisDoEscopo = aneisNoEscopoAtual();
  const realcesVisiveis = aneisDoEscopo.filter(a=>!a.ocultoWhatsapp);
  if(realcesVisiveis.length === 0){
    showToast(aneisDoEscopo.length === 0
      ? (configApp.projetoAtivo ? `Nenhum realce no projeto "${configApp.projetoAtivo}".` : 'Nenhum realce cadastrado ainda.')
      : 'Todos os realces estão ocultos da lista de WhatsApp — libere algum em Realce › editar.');
    return;
  }
  if(!configApp.whatsapp){
    showToast('Cadastre um número de WhatsApp em Config antes de enviar.');
    return;
  }
  const root = el('modal-root');
  const linhas = realcesVisiveis.map(a=>{
    const qtd = checklistDoAnel(a.id).length;
    const qtdObsGerais = checklistObsGeraisDoAnel(a.id).length;
    const marcadoPorPadrao = qtd > 0 || qtdObsGerais > 0; // já vem marcado quem tem algo no checklist ou alguma observação geral
    return `
      <label class="realce-whatsapp-item">
        <input type="checkbox" value="${a.id}" ${marcadoPorPadrao ? 'checked' : ''}>
        <span>${escHtml(a.nome)}</span>
        <span class="hint">${qtd > 0 ? qtd + ' no checklist' : 'sem checklist'}${qtdObsGerais > 0 ? ' · ' + qtdObsGerais + ' obs.' : ''}</span>
      </label>
    `;
  }).join('');

  root.innerHTML = `
    <div class="modal-overlay" id="modal-overlay">
      <div class="modal-box">
        <p style="font-weight:700;">Escolher realces para o relatório</p>
        <p class="hint">Marque os realces que devem entrar na mensagem do WhatsApp.${configApp.projetoAtivo ? ' Projeto: <b>' + configApp.projetoAtivo + '</b>.' : ''}</p>
        <div class="realce-whatsapp-lista">${linhas}</div>
        <div class="modal-actions">
          <button class="ghost" id="modal-cancelar">Cancelar</button>
          <button class="steel" id="modal-confirmar-whatsapp">Gerar e enviar</button>
        </div>
      </div>
    </div>
  `;
  const fechar = ()=>{ root.innerHTML = ''; };
  el('modal-cancelar').addEventListener('click', fechar);
  el('modal-overlay').addEventListener('click', (e)=>{ if(e.target.id === 'modal-overlay') fechar(); });
  el('modal-confirmar-whatsapp').addEventListener('click', ()=>{
    const idsSelecionados = Array.from(root.querySelectorAll('.realce-whatsapp-item input:checked')).map(i=>i.value);
    if(idsSelecionados.length === 0){ showToast('Marque ao menos um realce.'); return; }
    fechar();
    enviarRelatorioWhatsApp(idsSelecionados);
  });
}
el('btn-enviar-whatsapp').addEventListener('click', abrirModalEscolherRealcesWhatsApp);

// ---------- Movimento de entrada ----------
// 1) Barras crescem do zero e os números contam até o valor ao abrir a aba.
function contarNumeros(el, ms){
  // Com unidade em <span> (ex.: "157,5<span>m</span>") anima só o número, sem perder o <span>.
  const tn = el.children.length ? [...el.childNodes].find(n=> n.nodeType === 3) : null;
  const final = el._finalTexto || (tn ? tn.data : el.textContent);
  if(!/\d/.test(final)) return;
  el._finalTexto = final;
  const token = (el._tokenContar = (el._tokenContar || 0) + 1);
  let ini = null;
  const passo = agora=>{
    if(token !== el._tokenContar) return; // outra contagem assumiu
    if(ini === null) ini = agora;
    const t = Math.max(0, Math.min(1, (agora - ini) / ms)), e = 1 - Math.pow(1 - t, 3);
    const txtAtual = final.replace(/\d+(?:[.,]\d+)?/g, m=>{
      const dec = (m.split(/[.,]/)[1] || '').length, sep = m.includes(',') ? ',' : '.';
      const v = parseFloat(m.replace(',', '.')) * e;
      return dec ? v.toFixed(dec).replace('.', sep) : String(Math.round(v));
    });
    if(tn) tn.data = txtAtual; else el.textContent = txtAtual;
    if(t < 1 && el.isConnected) requestAnimationFrame(passo); else { if(tn) tn.data = final; else el.textContent = final; el._finalTexto = null; }
  };
  requestAnimationFrame(passo);
}
function animarEntradaDaAba(viewId){
  try{
    if(semMovimento()) return;
    const raiz = document.getElementById('view-' + viewId); if(!raiz) return;
    let i = 0;
    raiz.querySelectorAll('.progress-fill, .ck-prog-bar i, .equipe-barra').forEach(b=>{
      const alvo = b.style.width; if(!alvo || alvo === '0%' || alvo === '0px') return;
      b.animate([{ width:'0%' }, { width:alvo }], { duration:b.matches('.ck-prog-bar i') ? 1100 : 650, delay: Math.min(i++, 14) * 25, easing:b.matches('.ck-prog-bar i') ? 'cubic-bezier(.4,0,.85,.55)' : 'cubic-bezier(.2,.7,.2,1)', fill:'backwards' });
    });
    raiz.querySelectorAll('#checklist-progresso-furos-texto, #checklist-progresso-topo-texto, #checklist-progresso-az-texto, .ck-prog-linha .num, .infografico-kpi .valor, .equipe-valor, .pt-kpi .valor').forEach(n=> contarNumeros(n, 650));
  }catch(e){}
}
// 2) Leque novo desliza para dentro; ao mover para cima/baixo os cards trocam de lugar suavemente (FLIP).
const CARDS_NOVOS = new Set();
function aplicarEntradaCards(){
  if(!CARDS_NOVOS.size) return;
  const ids = [...CARDS_NOVOS]; CARDS_NOVOS.clear();
  if(semMovimento()) return;
  ids.forEach(id=>{
    const c = document.getElementById('ck-card-' + id) || document.querySelector(`.leque-group[data-leque-id="${id}"]`);
    if(c) c.animate([{ opacity:0, transform:'translateY(-14px) scale(.98)' }, { opacity:1, transform:'none' }], { duration:320, easing:'cubic-bezier(.2,.8,.3,1.1)' });
  });
}
function posicoesCards(){
  const m = new Map();
  document.querySelectorAll('.checklist-leque-card').forEach(c=> m.set(c.id, c.getBoundingClientRect().top));
  return m;
}
function animarTrocaCards(antes){
  if(semMovimento()) return;
  document.querySelectorAll('.checklist-leque-card').forEach(c=>{
    const y0 = antes.get(c.id); if(y0 == null) return;
    const dy = y0 - c.getBoundingClientRect().top;
    if(Math.abs(dy) > 2) c.animate([{ transform:`translateY(${dy}px)` }, { transform:'none' }], { duration:280, easing:'cubic-bezier(.2,.7,.2,1)' });
  });
}
// 3) Furo obstruído: a linha treme uma vez e o risco se desenha da esquerda para a direita.
function animarObstrucao(furoId){
  try{
    if(semMovimento()) return;
    const inp = document.querySelector(`input[onchange*="definirObstrucaoChecklistFuro('${furoId}'"]`);
    const tr = inp && inp.closest('tr'); if(!tr) return;
    tr.classList.add('obstr-entra');
    setTimeout(()=> tr.classList.remove('obstr-entra'), 800);
  }catch(e){}
}
// Furo detonado: onda de choque que sai da caixa preta + a linha treme. Acontece uma vez, quando a causa vira "Detonado".
function animarDetonado(furoId){
  try{
    if(semMovimento()) return;
    const inp = document.querySelector(`input[onchange*="definirObstrucaoChecklistFuro('${furoId}'"]`); if(!inp) return;
    const tr = inp.closest('tr'), r = inp.getBoundingClientRect();
    const cx = r.left + r.width/2, cy = r.top + r.height/2;
    [0, 140].forEach(atraso=>{
      const o = document.createElement('div');
      o.style.cssText = `position:fixed;left:${cx - 14}px;top:${cy - 14}px;width:28px;height:28px;border-radius:50%;border:3px solid #ff6a2b;pointer-events:none;z-index:9999;opacity:0;`;
      document.body.appendChild(o);
      const a = o.animate([{ transform:'scale(.6)', opacity:.9, borderColor:'#ffb347' }, { transform:'scale(4.2)', opacity:0, borderColor:'#ff3d00' }], { duration:650, delay:atraso, easing:'cubic-bezier(.2,.7,.3,1)', fill:'both' });
      a.onfinish = ()=> o.remove();
    });
    if(tr) tr.animate([{ transform:'translateX(0)' }, { transform:'translateX(-5px)' }, { transform:'translateX(5px)' }, { transform:'translateX(-3px)' }, { transform:'translateX(2px)' }, { transform:'translateX(0)' }], { duration:380, easing:'ease-out' });
    try{ if(navigator.vibrate) navigator.vibrate([30, 40, 60]); }catch(e){}
  }catch(e){}
}
// Abrir/fechar com movimento curto: o conteúdo desliza e a seta gira. Respeita "reduzir movimento".
function semMovimento(){ return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || !document.body.animate; }
function animarAbrir(corpo, seta){
  try{
    if(semMovimento()) return;
    if(corpo){
      corpo.getAnimations().forEach(x=>x.cancel()); // limpa o 'fill: forwards' do fechamento anterior (deixava o corpo com altura 0)
      const h = corpo.getBoundingClientRect().height;
      corpo.style.overflow = 'hidden';
      const a = corpo.animate([{ height:'0px', opacity:0, transform:'translateY(-6px)' }, { height:h+'px', opacity:1, transform:'none' }], { duration:260, easing:'cubic-bezier(.2,.7,.2,1)' });
      a.onfinish = a.oncancel = ()=>{ corpo.style.overflow = ''; };
    }
    if(seta) seta.animate([{ transform:'rotate(-90deg)' }, { transform:'none' }], { duration:220, easing:'ease-out' });
  }catch(e){}
}
function animarFechar(corpo, seta, depois){
  try{
    if(semMovimento() || !corpo){ depois(); return; }
    const h = corpo.getBoundingClientRect().height;
    corpo.style.overflow = 'hidden';
    if(seta) seta.animate([{ transform:'none' }, { transform:'rotate(-90deg)' }], { duration:180, fill:'forwards' });
    const a = corpo.animate([{ height:h+'px', opacity:1 }, { height:'0px', opacity:0, transform:'translateY(-6px)' }], { duration:180, easing:'ease-in', fill:'forwards' });
    a.onfinish = ()=>{ depois(); try{ a.cancel(); }catch(e){} corpo.style.overflow = ''; if(seta) seta.getAnimations().forEach(x=>x.cancel()); };
    setTimeout(()=>{ if(corpo.isConnected && a.playState !== 'finished'){ try{ a.finish(); }catch(e){ depois(); } } }, 400);
  }catch(e){ depois(); }
}
document.addEventListener('click', ev=>{
  // Célula inteira é alvo de toque: quem usa luva não precisa acertar a caixa pequena.
  const td = ev.target.closest && ev.target.closest('table.checklist-furos-tabela td');
  if(!td || ev.target.closest('input, button')) return;
  const cx = td.querySelector('input[type="checkbox"]:not(:disabled)');
  if(cx) cx.click();
});
function toggleExpandirChecklist(id){
  const sel = '#ck-card-' + id;
  if(checklistExpandido.has(id)){
    animarFechar(document.querySelector(sel + ' .ck-corpo'), document.querySelector(sel + ' .ck-codigo .seta'), ()=>{ checklistExpandido.delete(id); renderChecklist(); });
    return;
  }
  checklistExpandido.add(id); salvarUltimo({});
  renderChecklist();
  animarAbrir(document.querySelector(sel + ' .ck-corpo'), document.querySelector(sel + ' .ck-codigo .seta'));
}


// Leques e furos criados juntos: o furo depende do leque já existir no servidor,
// então vão em duas etapas (leques, depois furos), em lotes. Se algo falhar, tudo
// que faltou entra na lista de pendências na mesma ordem pro "Tentar de novo".
async function inserirLequesEFuros(regsLeques, regsFuros){
  const registrarFalha = (tabela, regs, motivo)=> regs.forEach(r=>{
    const chave = tabela + ':insert:' + r.id;
    falhasDeEnvio.set(chave, { chave, tabela, acao:'insert', registro:r, motivo });
  });
  // Tudo entra na fila guardada antes de ir: se o app fechar no meio, o resto sobe depois.
  const todos = [['checklist_leques', regsLeques], ['checklist_furos', regsFuros]];
  todos.forEach(([t, regs])=> regs.forEach(r=> enviosEmVoo.set(t + ':insert:' + r.id, { chave: t + ':insert:' + r.id, tabela:t, acao:'insert', registro:r })));
  persistirFila();
  if(navigator.onLine === false){
    todos.forEach(([t, regs])=> registrarFalha(t, regs, 'sem conexão'));
    todos.forEach(([t, regs])=> regs.forEach(r=> enviosEmVoo.delete(t + ':insert:' + r.id)));
    persistirFila(); atualizarIndicadorSalvamento();
    return;
  }
  enviosEmAndamento++;
  atualizarIndicadorSalvamento();
  let motivo = '';
  try{
    for(let i = 0; i < regsLeques.length; i += 500){
      const { error } = await db.from('checklist_leques').insert(regsLeques.slice(i, i + 500));
      if(error){ motivo = error.message || 'erro'; registrarFalha('checklist_leques', regsLeques.slice(i), motivo); registrarFalha('checklist_furos', regsFuros, motivo); return; }
    }
    for(let i = 0; i < regsFuros.length; i += 500){
      const { error } = await db.from('checklist_furos').insert(regsFuros.slice(i, i + 500));
      if(error){ motivo = error.message || 'erro'; registrarFalha('checklist_furos', regsFuros.slice(i), motivo); return; }
    }
  }catch(err){
    motivo = err && err.message ? err.message : 'sem conexão';
    registrarFalha('checklist_leques', regsLeques, motivo);
    registrarFalha('checklist_furos', regsFuros, motivo);
  }finally{
    todos.forEach(([t, regs])=> regs.forEach(r=> enviosEmVoo.delete(t + ':insert:' + r.id)));
    enviosEmAndamento = Math.max(0, enviosEmAndamento - 1);
    persistirFila();
    atualizarIndicadorSalvamento();
    if(motivo){
      if(ehErroDeRede(motivo)){ if(Date.now() - ultimoToastFalha > 30000){ ultimoToastFalha = Date.now(); showToast('Sem sinal: o checklist fica guardado neste aparelho e sobe quando a conexão voltar.', { erro:false }); } }
      else showToast(`Não foi possível salvar o checklist: ${motivo}`);
    }
  }
}

function adicionarAoChecklist(){
  if(!exigirGestor('adicionar leques ao checklist')) return;
  const anelAtivo = aneis.find(a=>a.id===anelAtivoId);
  if(!anelAtivo){ showToast('Selecione um realce primeiro.'); return; }
  if(anelAtivo.tipoArea === 'ceu_aberto') return adicionarFurosCava(anelAtivo);
  const tipo = el('checklist-tipo').value;
  // Aceita número com letra: "8A" (um leque) ou faixa "1" até "5" / "1A" até "5A" (a letra vale para a faixa toda)
  const lerNum = t => { const m = String(t||'').trim().match(/^0*(\d+)([A-Za-z]{0,2})$/); return m ? { n: parseInt(m[1], 10), suf: m[2].toUpperCase() } : null; };
  const pDe = lerNum(el('checklist-numero-de').value);
  const ateTexto = el('checklist-numero-ate').value.trim();
  const pAte = ateTexto ? lerNum(ateTexto) : pDe;
  if(!pDe){ showToast('Preencha o número (ou a faixa) pra adicionar. Pode ter letra, ex.: 08A.'); return; }
  if(!pAte){ showToast('Confira o número do "até".'); return; }
  const de = pDe.n, ate = pAte.n, sufixo = pDe.suf || pAte.suf;
  if(ate < de){ showToast('O "até" precisa ser maior ou igual ao "de".'); return; }
  if(ate - de > 200){ showToast('Faixa grande demais pra adicionar de uma vez (máximo 200).'); return; }

  const localizacao = (el('checklist-localizacao').value || '').trim();
  const chaveLocal = localizacao.toLowerCase();

  // Furos criados junto com os leques (opcional)
  const furoDeTxt = el('checklist-furo-de').value.trim();
  const furoAteTxt = el('checklist-furo-ate').value.trim();
  let furoDe = null, furoAte = null;
  if(furoDeTxt || furoAteTxt){
    furoDe = parseInt(furoDeTxt || furoAteTxt, 10);
    furoAte = furoAteTxt ? parseInt(furoAteTxt, 10) : furoDe;
    if(isNaN(furoDe) || isNaN(furoAte) || furoAte < furoDe){ showToast('Confira os números dos furos ("de" menor ou igual a "até").'); return; }
    if(furoAte - furoDe > 200){ showToast('Furos demais por leque (máximo 200).'); return; }
  }
  const base = Date.now(); // carimbos crescentes: guardam a ordem em que os leques foram colocados
  const regsLeques = [], regsFuros = [];
  let ultimoCriado = null;
  let adicionados = 0, duplicados = 0;
  for(let n = de; n <= ate; n++){
    const numero = normalizarNumero(String(n) + sufixo);
    // O mesmo leque pode existir em áreas diferentes do realce: só é duplicado
    // se tipo, número E localização forem iguais.
    const jaExiste = checklistLeques.some(c=>c.anelId===anelAtivo.id && c.tipo===tipo && c.numero===numero && (c.localizacao||'').trim().toLowerCase()===chaveLocal);
    if(jaExiste){ duplicados++; continue; }
    const novoId = uuidv4();
    const tsLeque = new Date(base + adicionados).toISOString();
    const novoItem = { id: novoId, anelId: anelAtivo.id, tipo, numero, perfilado: false, observacao: '', localizacao, ts: tsLeque };
    checklistLeques.push(novoItem);
    CARDS_NOVOS.add(novoId);
    regsLeques.push({ id: novoId, anel_id: anelAtivo.id, tipo, numero, perfilado: false, localizacao: localizacao || null, criado_em: tsLeque });
    if(furoDe !== null){
      for(let fn = furoDe; fn <= furoAte; fn++){
        const fid = uuidv4();
        const numeroFuro = normalizarNumero(String(fn));
        const tsFuro = new Date(base + 100000 + regsFuros.length).toISOString();
        checklistFuros.push({ id: fid, checklistLequeId: novoId, numero: numeroFuro, perfilado: false, topografado: false, perfiladoEm: null, topografadoEm: null, obstruido: '', ts: tsFuro });
        regsFuros.push({ id: fid, checklist_leque_id: novoId, numero: numeroFuro, perfilado: false, topografado: false, criado_em: tsFuro });
      }
    }
    ultimoCriado = novoId;
    adicionados++;
  }
  if(regsLeques.length) inserirLequesEFuros(regsLeques, regsFuros);
  // Um leque só: já abre pra mexer nos furos, sem precisar procurar na lista.
  if(adicionados === 1) checklistExpandido.add(ultimoCriado);
  salvarChecklistLocal();
  salvarChecklistFurosLocal();
  // A tela fica onde está: quem cadastra vários leques seguidos continua no formulário.
  const rolX = window.scrollX, rolY = window.scrollY;
  renderChecklist();
  el('checklist-numero-de').value = '';
  el('checklist-numero-ate').value = '';
  window.scrollTo(rolX, rolY);
  try{ el('checklist-numero-de').focus({ preventScroll:true }); }catch(e){}
  requestAnimationFrame(()=>window.scrollTo(rolX, rolY));
  lembrarFormChecklist();
  const totalFuros = regsFuros.length;
  if(adicionados === 0) showToast('Nada adicionado — todos já estavam no checklist.');
  else showToast(`${adicionados} leque(s) adicionado(s)${totalFuros ? ' com '+totalFuros+' furo(s)' : ''}.${duplicados ? ' ('+duplicados+' já existiam)' : ''}`);
}
el('btn-add-checklist').addEventListener('click', adicionarAoChecklist);

// Lembra o último tipo e a última localização usados (por aparelho) — quem
// cadastra 30 leques da mesma galeria não precisa escolher tudo de novo.
const CK_FORM_KEY = 'perfilagem-checklist-form-v1';
function lembrarFormChecklist(){
  try{
    localStorage.setItem(CK_FORM_KEY, JSON.stringify({ tipo: el('checklist-tipo').value, localizacao: (el('checklist-localizacao').value || '').trim() }));
  }catch(e){}
}
function restaurarFormChecklist(){
  try{
    const m = JSON.parse(localStorage.getItem(CK_FORM_KEY) || 'null');
    if(!m) return;
    if(m.tipo && Array.from(el('checklist-tipo').options).some(o=>o.value===m.tipo)) el('checklist-tipo').value = m.tipo;
    if(m.localizacao && !el('checklist-localizacao').value) el('checklist-localizacao').value = m.localizacao;
  }catch(e){}
}
restaurarFormChecklist();

// Produção por equipe: TODA marcação de perfilagem, topografia ou azimute pergunta que equipe produziu (se o projeto tem equipes).
// A equipe escolhida fica gravada no furo e é a sugerida na próxima vez.
const equipePerguntada = new Set();
const ROT_PROD = { perf:'perfilagem', topo:'topografia', az:'azimute' };
function precisaEscolherEquipe(chave){
  if(typeof equipesDoProjeto !== 'function' || typeof equipeDeMarcacao !== 'function') return false;
  return equipesDoProjeto().length > 0 && !equipePerguntada.has(chave || '');
}
// Resolve com o id da equipe, null se cancelou, ou 'sem' quando o projeto não tem equipes (segue sem perguntar).
function escolherEquipeProducao(tipo, qtd){
  return new Promise(resolve=>{
    const lista = typeof equipesDoProjeto === 'function' ? equipesDoProjeto() : [];
    if(!lista.length){ resolve('sem'); return; }
    const root = document.getElementById('modal-root'), sugerida = (typeof equipeDeMarcacao === 'function') ? equipeDeMarcacao() : null;
    const o = ROT_PROD[tipo] || 'produção', qt = qtd > 1 ? ` (${qtd} furos)` : '';
    root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box" role="dialog" aria-modal="true" aria-label="Equipe da ${o}">
      <p style="font-weight:700;margin:0 0 4px">Qual equipe fez ${tipo === 'az' ? 'o' : 'a'} ${o}?${qt}</p>
      <p class="hint" style="margin:0 0 12px">A produção fica registrada nessa equipe. ${sugerida ? 'A última escolhida está destacada.' : ''}</p>
      <div class="eq-escolha">${lista.map(e=>`<button type="button" class="${e.id === sugerida ? 'steel' : 'ghost'}" data-id="${e.id}" style="width:100%;margin-bottom:8px;text-align:left;min-height:52px"><b>${escHtml(e.nome)}</b>${e.integrantes ? ' <small>' + escHtml(e.integrantes) + '</small>' : ''}${e.id === sugerida ? ' <small>· última escolhida</small>' : ''}</button>`).join('')}</div>
      <div class="modal-actions"><button class="ghost" id="modal-cancelar">Cancelar</button></div></div></div>`;
    const fechar = v=>{ root.innerHTML = ''; resolve(v); };
    root.querySelectorAll('.eq-escolha button').forEach(b=> b.addEventListener('click', ()=> fechar(b.dataset.id)));
    document.getElementById('modal-cancelar').addEventListener('click', ()=> fechar(null));
    document.getElementById('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(null); });
  });
}
// Pergunta a equipe e, se escolher, roda fn já com essa equipe valendo para a marcação.
async function comEquipeProducao(tipo, qtd, chave, fn){
  if(!precisaEscolherEquipe(chave)) return fn();
  renderChecklist(); // devolve o checkbox ao estado anterior enquanto pergunta
  const eq = await escolherEquipeProducao(tipo, qtd);
  if(!eq) return;
  if(eq !== 'sem'){ try{ localStorage.setItem(EQUIPE_MARCAR_KEY, eq); }catch(e){} }
  equipePerguntada.add(chave);
  try{ return fn(); } finally{ equipePerguntada.delete(chave); }
}
async function pedirEquipeEDepois(fn, id, tipo){ return comEquipeProducao(tipo || 'perf', 1, (tipo || 'perf') + ':' + id, ()=> fn(id)); }
// Aviso de equipe errada: marcar um leque que é de outra equipe pede confirmação.
function equipeDivergente(f, tipo){
  const minha = (typeof equipeDeMarcacao === 'function') ? equipeDeMarcacao() : null;
  if(!minha) return null;
  const c = checklistLeques.find(x=>x.id===f.checklistLequeId); if(!c) return null;
  const dona = tipo === 'perf' ? c.equipePerfId : c.equipeTopoId;
  return (dona && dona !== minha) ? dona : null;
}
const equipeConfirmada = new Set();
async function confirmarEquipeErrada(f, tipo, donaId, depois){
  renderChecklist(); // devolve o checkbox ao estado anterior enquanto pergunta
  const c = checklistLeques.find(x=>x.id===f.checklistLequeId);
  const msg = `${PREFIXO[c.tipo]}${c.numero} está com a ${nomeDaEquipeId(donaId)} (${tipo === 'perf' ? 'perfilagem' : 'topografia'}). Marcar F${f.numero} como ${nomeDaEquipeId(minhaEquipeId())} mesmo assim?`;
  if(!(await confirmDialog(msg, 'Marcar mesmo assim'))) return;
  const k = f.id + ':' + tipo; equipeConfirmada.add(k);
  try{ depois(); } finally{ equipeConfirmada.delete(k); }
}
// Só quem marcou (a mesma pessoa ou alguém da mesma equipe) pode desmarcar. Marcas sem autor registrado (antigas) ficam livres.
// Leque concluído (todos os furos perfilados e topografados ou obstruídos) fica travado: só o gestor reabre.
function lequeConcluidoTravado(lequeId){
  if(typeof ehGestor === 'function' && ehGestor()) return false;
  const furos = checklistFuros.filter(x=>x.checklistLequeId===lequeId);
  if(!furos.length) return false;
  return furos.every(f=> f.obstruido || (f.perfilado && f.topografado));
}
function avisarLequeTravado(){
  showToast('Leque concluído: só o gestor pode reabrir.', { tipo:'aviso' });
  renderChecklist();
}
// Leque perfilado = todos os furos (que não estão obstruídos) perfilados. Marca e desmarca sozinho
// quando um furo muda; leques antigos só são recalculados quando um furo deles mudar.
function sincronizarLequePerfilado(lequeId){
  const c = checklistLeques.find(x=>x.id===lequeId); if(!c) return;
  const util = checklistFuros.filter(f=> f.checklistLequeId === lequeId && !f.obstruido);
  if(!util.length) return;
  const todos = util.every(f=>f.perfilado);
  if(c.perfilado === todos) return;
  c.perfilado = todos;
  enfileirar('checklist_leques', 'update', { id: c.id, perfilado: todos });
  salvarChecklistLocal();
}
function podeDesmarcar(autor, equipeId){
  if(!autor) return true;
  const eu = (typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : '').toLowerCase();
  if(eu && String(autor).toLowerCase() === eu) return true;
  const minha = (typeof equipeDeMarcacao === 'function') ? equipeDeMarcacao() : null;
  return !!(minha && equipeId && minha === equipeId);
}
function avisarSoQuemMarcou(autor, equipeId){
  const eq = nomeDaEquipeId(equipeId);
  showToast(`Só ${autor ? autor : 'quem marcou'}${eq ? ' ou a ' + eq : ''} pode desmarcar.`, { tipo:'aviso' });
  renderChecklist();
}
function podeDesmarcarFuro(f, tipo){
  if(tipo === 'perf') return podeDesmarcar(f.perfiladoPor, equipePerfEfetivaId(f));
  if(tipo === 'topo') return podeDesmarcar(f.topografadoPor, equipeTopoEfetivaId(f));
  return podeDesmarcar(f.obstruidoPor, equipeObsEfetivaId(f));
}
// Caixa geral do leque (quando ele tem furos): marcar libera o leque em "Prontos para tratar", sem precisar marcar os furos.
function alternarLiberarLeque(id){
  const c = checklistLeques.find(x=>x.id===id); if(!c) return;
  if(c.tratado){ showToast('Esse leque já foi tratado.', { tipo:'aviso' }); renderChecklist(); return; }
  if(c.perfilado){ showToast('Leque completo: já aparece em Prontos para tratar.', { tipo:'aviso' }); renderChecklist(); return; }
  liberarLequeTratamento(id, !c.liberado);
}
function toggleChecklistLeque(id){
  const c = checklistLeques.find(x=>x.id===id);
  if(!c) return;
  if(checklistFuros.some(f=>f.checklistLequeId===id)){ showToast('O leque marca sozinho quando todos os furos estão perfilados.', { tipo:'aviso' }); renderChecklist(); return; }
  if(c.perfilado && !podeDesmarcar(c.perfiladoPor, c.equipePerfId)){ avisarSoQuemMarcou(c.perfiladoPor, c.equipePerfId); return; }
  if(c.perfilado && lequeConcluidoTravado(c.id)){ avisarLequeTravado(); return; }
  if(!c.perfilado && precisaEscolherEquipe('perf:' + id)){ pedirEquipeEDepois(toggleChecklistLeque, id, 'perf'); return; }
  const antes = c.perfilado;
  c.perfilado = !c.perfilado;
  enfileirar('checklist_leques', 'update', { id: c.id, perfilado: c.perfilado });
  salvarChecklistLocal();
  renderChecklist();
  showToast(`${PREFIXO[c.tipo]}${c.numero} ${c.perfilado ? 'marcado como perfilado' : 'desmarcado'}.`, { acaoLabel:'Desfazer', onAcao: ()=>{
    c.perfilado = antes;
    enfileirar('checklist_leques', 'update', { id: c.id, perfilado: antes });
    salvarChecklistLocal(); renderChecklist();
    showToast(`${PREFIXO[c.tipo]}${c.numero} voltou ao que estava.`);
  }});
}

async function editarObservacaoChecklistLeque(id){
  const c = checklistLeques.find(x=>x.id===id);
  if(!c) return;
  const novoTexto = await editarObservacaoModal(c.observacao, NOTAS_RAPIDAS);
  if(novoTexto === null || novoTexto === c.observacao) return;
  c.observacao = novoTexto;
  enfileirar('checklist_leques', 'update', { id: c.id, observacao: novoTexto });
  salvarChecklistLocal();
  renderChecklist();
  showToast('Observação salva.');
}

function editarLocalizacaoModal(valorAtual){
  return new Promise(resolve=>{
    const root = el('modal-root');
    root.innerHTML = `
      <div class="modal-overlay" id="modal-overlay">
        <div class="modal-box">
          <p style="font-weight:700;">Localização do leque</p>
          <div class="field" style="margin-bottom:16px;">
            <label for="local-leque-input">Onde fica (deixe vazio para limpar)</label>
            <input id="local-leque-input" type="text" maxlength="120" placeholder="ex: galeria norte, nível 540" value="${escHtml(valorAtual || '')}">
          </div>
          <div class="modal-actions">
            <button class="ghost" id="modal-cancelar">Cancelar</button>
            <button class="steel" id="modal-salvar">Salvar</button>
          </div>
        </div>
      </div>
    `;
    const fechar = (r)=>{ root.innerHTML = ''; resolve(r); };
    el('modal-cancelar').addEventListener('click', ()=> fechar(null));
    el('modal-overlay').addEventListener('click', (e)=>{ if(e.target.id === 'modal-overlay') fechar(null); });
    const salvar = ()=> fechar(el('local-leque-input').value.trim());
    el('modal-salvar').addEventListener('click', salvar);
    el('local-leque-input').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); salvar(); } });
    el('local-leque-input').focus();
  });
}

// ---------- Equipe que perfilou / que topografou (por leque, com exceção por furo) ----------
const furosComEquipeAberta = new Set();
function nomeDaEquipeId(id){ const e = id ? equipes.find(x=>x.id===id) : null; return e ? e.nome : ''; }
function equipePerfEfetivaId(f){ if(f.equipePerfId) return f.equipePerfId; const c = checklistLeques.find(x=>x.id===f.checklistLequeId); return c ? (c.equipePerfId||null) : null; }
function equipeTopoEfetivaId(f){ if(f.equipeTopoId) return f.equipeTopoId; const c = checklistLeques.find(x=>x.id===f.checklistLequeId); return c ? (c.equipeTopoId||null) : null; }
function htmlOpcoesEquipe(selecionado, rotuloVazio){
  const lista = equipesDoProjeto();
  const ids = new Set(lista.map(e=>e.id));
  let extra = '';
  if(selecionado && !ids.has(selecionado) && nomeDaEquipeId(selecionado)) extra = `<option value="${selecionado}" selected>${escHtml(nomeDaEquipeId(selecionado))}</option>`;
  return `<option value="">${rotuloVazio}</option>` + extra + lista.map(e=>`<option value="${e.id}" ${e.id===selecionado ? 'selected' : ''}>${escHtml(e.nome)}</option>`).join('');
}
function htmlSeletoresEquipeLeque(c){
  if(!equipesDoProjeto().length && !c.equipePerfId && !c.equipeTopoId){
    return `<div class="ck-equipes"><span class="hint">Cadastre equipes em Config → Equipes para marcar quem perfilou e quem topografou.</span></div>`;
  }
  return `<div class="ck-equipes">
    <label>Equipe da perfilagem<select onchange="definirEquipeLeque('${c.id}','perf',this.value)" aria-label="equipe da perfilagem">${htmlOpcoesEquipe(c.equipePerfId,'—')}</select></label>
    <label>Equipe da topografia<select onchange="definirEquipeLeque('${c.id}','topo',this.value)" aria-label="equipe da topografia">${htmlOpcoesEquipe(c.equipeTopoId,'—')}</select></label>
  </div>`;
}
function definirEquipeLeque(id, campo, valor){
  const c = checklistLeques.find(x=>x.id===id); if(!c) return;
  const v = valor || null;
  // Os furos já marcados acompanham a equipe escolhida no leque (a letra de cada furo muda junto),
  // menos os que tiveram a equipe definida à mão (equipePerfManual / equipeTopoManual).
  const doLeque = checklistFurosDoLeque(id);
  if(campo === 'perf'){
    c.equipePerfId = v; enfileirar('checklist_leques', 'update', { id, equipe_perfilagem_id: v });
    doLeque.filter(f=>f.perfilado && !f.equipePerfManual && (f.equipePerfId || null) !== v).forEach(f=>{ f.equipePerfId = v; enfileirar('checklist_furos', 'update', { id: f.id, equipe_perfilagem_id: v }); });
  }else{
    c.equipeTopoId = v; enfileirar('checklist_leques', 'update', { id, equipe_topografia_id: v });
    doLeque.filter(f=>f.topografado && !f.equipeTopoManual && (f.equipeTopoId || null) !== v).forEach(f=>{ f.equipeTopoId = v; enfileirar('checklist_furos', 'update', { id: f.id, equipe_topografia_id: v }); });
  }
  salvarChecklistLocal();
  salvarChecklistFurosLocal();
  renderChecklist();
}
function definirEquipeFuro(id, campo, valor){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  const v = valor || null;
  if(campo === 'perf'){ f.equipePerfId = v; f.equipePerfManual = !!v; enfileirar('checklist_furos', 'update', { id, equipe_perfilagem_id: v, equipe_perfilagem_manual: !!v }); }
  else { f.equipeTopoId = v; f.equipeTopoManual = !!v; enfileirar('checklist_furos', 'update', { id, equipe_topografia_id: v, equipe_topografia_manual: !!v }); }
  salvarChecklistFurosLocal();
  renderChecklist();
}
function alternarEquipeFuro(id){
  if(furosComEquipeAberta.has(id)) furosComEquipeAberta.delete(id); else furosComEquipeAberta.add(id);
  renderChecklist();
}
// Bloco para o WhatsApp: furos por equipe (exceções por furo valem sobre a equipe do leque).
function blocoEquipesWhatsApp(itens){
  const perf = new Map(), topo = new Map();
  itens.forEach(c=> checklistFurosDoLeque(c.id).forEach(f=>{
    if(f.perfilado){ const n = nomeDaEquipeId(equipePerfEfetivaId(f)); if(n) perf.set(n, (perf.get(n)||0)+1); }
    if(f.topografado){ const n = nomeDaEquipeId(equipeTopoEfetivaId(f)); if(n) topo.set(n, (topo.get(n)||0)+1); }
  }));
  const linhas = [];
  perf.forEach((q,n)=> linhas.push(`Perfilagem - ${semAcento(n)}: ${q} furo(s)`));
  topo.forEach((q,n)=> linhas.push(`Topografia - ${semAcento(n)}: ${q} furo(s)`));
  return linhas.length ? `👷 *POR EQUIPE*\n${linhas.join('\n')}` : '';
}
function textoEquipesLeque(c){
  // Equipe do leque; se não houver, as equipes que de fato marcaram os furos (preenchidas pelo usuário logado).
  const fl = checklistFurosDoLeque(c.id);
  const nomes = (fixaId, efetivaFn, filtro)=>{
    const f0 = nomeDaEquipeId(fixaId); if(f0) return [f0];
    return [...new Set(fl.filter(filtro).map(f=>nomeDaEquipeId(efetivaFn(f))).filter(Boolean))];
  };
  const p = nomes(c.equipePerfId, equipePerfEfetivaId, f=>f.perfilado).join(' + ');
  const t = nomes(c.equipeTopoId, equipeTopoEfetivaId, f=>f.topografado).join(' + ');
  const partes = [];
  if(p) partes.push(`<b>Perf.:</b> ${escHtml(p)}`);
  if(t) partes.push(`<b>Topo:</b> ${escHtml(t)}`);
  return partes.join(' · ');
}

async function editarLocalizacaoChecklistLeque(id){
  const c = checklistLeques.find(x=>x.id===id);
  if(!c) return;
  const novo = await editarLocalizacaoModal(c.localizacao);
  if(novo === null || novo === (c.localizacao || '')) return;
  const chave = novo.toLowerCase();
  if(checklistLeques.some(x=>x.id!==c.id && x.anelId===c.anelId && x.tipo===c.tipo && x.numero===c.numero && (x.localizacao||'').trim().toLowerCase()===chave)){
    showToast(`Já existe ${PREFIXO[c.tipo]}${c.numero} com essa localização neste realce.`);
    return;
  }
  c.localizacao = novo;
  enfileirar('checklist_leques', 'update', { id: c.id, localizacao: novo || null });
  salvarChecklistLocal();
  renderChecklist();
  showToast(novo ? 'Localização salva.' : 'Localização removida.');
}

async function removerObservacaoChecklistLeque(id){
  const c = checklistLeques.find(x=>x.id===id);
  if(!c) return;
  if(!(await confirmDialog('Remover esta observação?', 'Remover'))) return;
  c.observacao = '';
  enfileirar('checklist_leques', 'update', { id: c.id, observacao: '' });
  salvarChecklistLocal();
  renderChecklist();
  showToast('Observação removida.');
}

async function removerChecklistLeque(id){
  if(!exigirGestor('remover leque')) return;
  const c = checklistLeques.find(x=>x.id===id);
  if(!c) return;
  const codigo = PREFIXO[c.tipo] + c.numero;
  const furosDoLeque = checklistFurosDoLeque(id);
  if(!(await confirmDialog(`Remover ${codigo} do checklist${furosDoLeque.length ? ' e seus '+furosDoLeque.length+' furo(s)' : ''}?`, 'Remover'))) return;

  const furosRemovidos = furosDoLeque.map(f=>({ ...f }));
  checklistLeques = checklistLeques.filter(x=>x.id!==id);
  checklistFuros = checklistFuros.filter(f=>f.checklistLequeId!==id);
  furosDoLeque.forEach(f=> removerDaFila('checklist_furos', f.id));
  enfileirar('checklist_leques', 'delete', { id });
  checklistExpandido.delete(id);

  salvarChecklistLocal();
  salvarChecklistFurosLocal();
  renderChecklist();
  showToast(`${codigo} removido do checklist.`, {
    acaoLabel: 'Desfazer',
    onAcao: ()=> desfazerRemocaoChecklist(c, furosRemovidos)
  });
}

function desfazerRemocaoChecklist(itemRemovido, furosRemovidos){
  if(checklistLeques.some(x=>x.id===itemRemovido.id)) return; // já foi restaurado
  checklistLeques.push(itemRemovido);
  restaurarNaFila('checklist_leques', itemRemovido.id, {
    id: itemRemovido.id, anel_id: itemRemovido.anelId, tipo: itemRemovido.tipo,
    numero: itemRemovido.numero, perfilado: itemRemovido.perfilado,
    observacao: itemRemovido.observacao || null, localizacao: itemRemovido.localizacao || null
  });
  (furosRemovidos || []).forEach(f=>{
    checklistFuros.push(f);
    restaurarNaFila('checklist_furos', f.id, {
      id: f.id, checklist_leque_id: f.checklistLequeId, numero: f.numero, perfilado: f.perfilado, topografado: f.topografado,
      obstruido: f.obstruido || null
    });
  });
  salvarChecklistLocal();
  salvarChecklistFurosLocal();
  renderChecklist();
  showToast('Restaurado no checklist.');
}

function lerMetros(txt){ const n = parseFloat(String(txt||'').trim().replace(',', '.')); return (isNaN(n) || n <= 0 || n > 999) ? 0 : n; }
// Realce a céu aberto: só furos, direto no grupo interno do realce.
function adicionarFurosCava(anel){
  const g = garantirGrupoCava(anel);
  const deTxt = el('checklist-furo-de').value.trim(), ateTxt = el('checklist-furo-ate').value.trim();
  const de = parseInt(deTxt, 10), ate = ateTxt ? parseInt(ateTxt, 10) : de;
  if(isNaN(de)){ showToast('Preencha o número (ou a faixa) dos furos.'); return; }
  if(isNaN(ate) || ate < de){ showToast('O "até" precisa ser maior ou igual ao "de".'); return; }
  if(ate - de > 500){ showToast('Faixa grande demais pra adicionar de uma vez (máximo 500).'); return; }
  let adicionados = 0, duplicados = 0;
  for(let n = de; n <= ate; n++){
    const numero = normalizarNumero(String(n));
    if(checklistFuros.some(f=>f.checklistLequeId === g.id && f.numero === numero)){ duplicados++; continue; }
    const novoId = uuidv4(), ts = new Date(Date.now() + adicionados).toISOString();
    checklistFuros.push({ id: novoId, checklistLequeId: g.id, numero, perfilado: false, topografado: false, ts });
    enfileirar('checklist_furos', 'insert', { id: novoId, checklist_leque_id: g.id, numero, perfilado: false, topografado: false });
    adicionados++;
  }
  checklistExpandido.add(g.id);
  sincronizarLequePerfilado(g.id);
  salvarChecklistFurosLocal();
  renderChecklist();
  el('checklist-furo-de').value = ''; el('checklist-furo-ate').value = '';
  showToast(adicionados ? `${adicionados} furo(s) adicionado(s).${duplicados ? ' (' + duplicados + ' já existiam)' : ''}` : 'Nada adicionado — todos já estavam no realce.');
}
function adicionarFurosAoChecklist(checklistLequeId){
  if(!exigirGestor('adicionar furos ao leque')) return;
  const c = checklistLeques.find(x=>x.id===checklistLequeId);
  if(!c) return;
  const campoDe = el(`cf-de-${checklistLequeId}`);
  const campoAte = el(`cf-ate-${checklistLequeId}`);
  const de = parseInt(campoDe.value, 10);
  const ateTexto = campoAte.value.trim();
  const ate = ateTexto ? parseInt(ateTexto, 10) : de;
  if(isNaN(de)){ showToast('Preencha o número (ou a faixa) do furo.'); return; }
  if(isNaN(ate) || ate < de){ showToast('O "até" precisa ser maior ou igual ao "de".'); return; }
  if(ate - de > 200){ showToast('Faixa grande demais pra adicionar de uma vez (máximo 200).'); return; }

  let adicionados = 0, duplicados = 0;
  for(let n = de; n <= ate; n++){
    const numero = normalizarNumero(String(n));
    const jaExiste = checklistFuros.some(f=>f.checklistLequeId===checklistLequeId && f.numero===numero);
    if(jaExiste){ duplicados++; continue; }
    const novoId = uuidv4();
    checklistFuros.push({ id: novoId, checklistLequeId, numero, perfilado: false, topografado: false, ts: new Date().toISOString() });
    enfileirar('checklist_furos', 'insert', { id: novoId, checklist_leque_id: checklistLequeId, numero, perfilado: false, topografado: false });
    adicionados++;
  }
  sincronizarLequePerfilado(checklistLequeId);
  salvarChecklistFurosLocal();
  renderChecklist();
  if(adicionados === 0) showToast('Nada adicionado — todos já estavam no checklist desse leque.');
  else showToast(`${adicionados} furo(s) adicionado(s).${duplicados ? ' ('+duplicados+' já existiam)' : ''}`);
}

// Foto do estado de um furo antes de uma marcação, pra poder desfazer só aquele toque (com luva
// e tela suja, marcar o furo errado acontece). Vale só pra última marcação: o aviso some em 7 s.
function fotoFuro(f){ return { id:f.id, perfilado:f.perfilado, perfiladoEm:f.perfiladoEm, topografado:f.topografado, topografadoEm:f.topografadoEm, obstruido:f.obstruido || '', obstruidoMotivo:f.obstruidoMotivo || '' }; }
// Pilha de ações desfazíveis, sempre visível numa barra fixa (não some com outro aviso): cada toque
// em "Desfazer" volta a ação mais recente, e dá pra voltar várias seguidas.
const PILHA_DESFAZER = [];
let desfazerTimer = null;
function avisoDesfazerFuro(f, antes, texto){
  PILHA_DESFAZER.push({ antes, texto });
  while(PILHA_DESFAZER.length > 12) PILHA_DESFAZER.shift();
  desenharBarraDesfazer();
}
function desenharBarraDesfazer(){
  let b = document.getElementById('barra-desfazer');
  if(!PILHA_DESFAZER.length){ if(b) b.remove(); return; }
  if(!b){
    b = document.createElement('div'); b.id = 'barra-desfazer'; b.setAttribute('role','status');
    b.innerHTML = '<span class="bd-texto"></span><button type="button" class="bd-btn">↩ Desfazer</button><button type="button" class="bd-x" aria-label="Fechar">✕</button>';
    b.querySelector('.bd-btn').onclick = ()=>{ desfazerUltimaAcao(); };
    b.querySelector('.bd-x').onclick = ()=>{ PILHA_DESFAZER.length = 0; desenharBarraDesfazer(); };
    document.body.appendChild(b);
  }
  const ult = PILHA_DESFAZER[PILHA_DESFAZER.length-1];
  b.querySelector('.bd-texto').textContent = ult.texto.replace(/ ⚠.*$/, '');
  b.querySelector('.bd-btn').textContent = '↩ Desfazer' + (PILHA_DESFAZER.length > 1 ? ' (' + PILHA_DESFAZER.length + ')' : '');
  clearTimeout(desfazerTimer);
  desfazerTimer = setTimeout(()=>{ PILHA_DESFAZER.length = 0; desenharBarraDesfazer(); }, 15000);
}
function desfazerUltimaAcao(){
  const a = PILHA_DESFAZER.pop();
  if(a) desfazerMarcaFuro(a.antes);
  desenharBarraDesfazer();
}
function desfazerMarcaFuro(antes){
  const f = checklistFuros.find(x=>x.id===antes.id);
  if(!f) return;
  f.perfilado = antes.perfilado; f.perfiladoEm = antes.perfiladoEm;
  f.topografado = antes.topografado; f.topografadoEm = antes.topografadoEm;
  f.obstruido = antes.obstruido;
  f.obstruidoMotivo = antes.obstruidoMotivo || '';
  enfileirar('checklist_furos', 'update', { id:f.id, perfilado:f.perfilado, perfilado_em:f.perfiladoEm, topografado:f.topografado, topografado_em:f.topografadoEm, obstruido:f.obstruido || null, obstruido_motivo: f.obstruido ? (f.obstruidoMotivo || null) : null });
  sincronizarLequePerfilado(f.checklistLequeId);;
  salvarChecklistFurosLocal();
  renderChecklist();
  vibrarCurto(10);
}

// Pulso curto na caixa marcada e nos contadores do leque: confirma o toque sem depender do aviso.
// Brilho que percorre a borda de um elemento (leque completo, realce 100%, meta batida...).
function brilharBorda(elemento, vibrar, cor){
  try{
    if(!elemento) return;
    if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    elemento.classList.remove('fx-borda'); void elemento.offsetWidth; // reinicia se já estava rodando
    if(cor) elemento.style.setProperty('--fx-cor', cor); else elemento.style.removeProperty('--fx-cor');
    elemento.classList.add('fx-borda');
    setTimeout(()=>{ elemento.classList.remove('fx-borda'); }, 1400);
    if(vibrar) vibrarCurto([18, 40, 28]);
  }catch(e){}
}
// Leque a 100%: brilho na borda + selo ✓ que "salta"; vibração leve no celular.
function celebrarLequeCompleto(card, lequeId){
  try{
    if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    card.classList.add('completo-fx');
    setTimeout(()=>{ card.classList.remove('completo-fx'); }, 1400);
    brilharBorda(card, true);
  }catch(e){}
}
// Realce inteiro: todos os leques do checklist completos.
function realceChecklistCompleto(anelId){
  const lq = checklistLeques.filter(c=>c.anelId===anelId);
  return lq.length > 0 && lq.every(c=> estadoDoLeque(checklistFuros.filter(f=>f.checklistLequeId===c.id)) === 'ok');
}
const ANEL_COMPLETO_ANTES = new Map();
const anelFxPendente = new Set();
const ESTADO_ANTERIOR_LEQUE = new Map();
function guardarEstadoLeque(lequeId){
  const furos = checklistFuros.filter(x=>x.checklistLequeId===lequeId);
  ESTADO_ANTERIOR_LEQUE.set(lequeId, estadoDoLeque(furos));
  const c = checklistLeques.find(x=>x.id===lequeId);
  if(c) ANEL_COMPLETO_ANTES.set(c.anelId, realceChecklistCompleto(c.anelId));
}
// Movimento curto e discreto ao marcar: caixa "estala", a barra cresce a partir do valor anterior
// e, se o leque mudou de estado (ex.: ficou completo), a borda dá um brilho. Respeita "reduzir movimento".
function pulsarMarcaFuro(f, funcao, anterior){
  try{
    const alvo = document.querySelector(`input[onchange*="${funcao}('${f.id}')"]`);
    if(alvo) alvo.classList.add('pulso');
    const card = document.getElementById('ck-card-' + f.checklistLequeId);
    if(!card) return;
    card.querySelectorAll('.ck-prog-linha .num').forEach(n=> n.classList.add('pulso'));
    const topo = funcao === 'toggleChecklistFuroTopografado';
    const barra = card.querySelector(topo ? '.ck-prog-linha.topo .ck-prog-bar i' : '.ck-prog-linha:not(.topo) .ck-prog-bar i');
    const furos = checklistFuros.filter(x=>x.checklistLequeId===f.checklistLequeId);
    const marcado = topo ? f.topografado : f.perfilado;
    const agora = furos.filter(x=> topo ? x.topografado : x.perfilado).length;
    const antes = agora + (marcado ? -1 : 1);
    if(barra && furos.length){
      const de = Math.max(0, antes) / furos.length * 100, para = agora / furos.length * 100;
      barra.style.setProperty('--de', de + '%');
      barra.style.setProperty('--para', para + '%');
      barra.classList.add('cresce');
    }
    const est = estadoDoLeque(furos);
    if(anterior && anterior !== est){ card.classList.add('brilho'); }
    if(est === 'ok' && anterior !== 'ok') celebrarLequeCompleto(card, f.checklistLequeId);
    const lq = checklistLeques.find(x=>x.id===f.checklistLequeId);
    if(lq && realceChecklistCompleto(lq.anelId) && ANEL_COMPLETO_ANTES.get(lq.anelId) === false){
      brilharBorda(document.querySelector('.checklist-progresso-resumo'), false);
      anelFxPendente.add(lq.anelId);
      showToast('Realce 100%: todos os leques completos.');
    }
  }catch(e){}
}
function toggleChecklistFuro(id){
  const f = checklistFuros.find(x=>x.id===id);
  if(!f) return;
  if(f.obstruido){ renderChecklist(); return; } // furo obstruído não aceita outra marcação
  if(lequeConcluidoTravado(f.checklistLequeId)){ avisarLequeTravado(); return; }
  if(!f.perfilado && precisaEscolherEquipe('perf:' + id)){ pedirEquipeEDepois(toggleChecklistFuro, id, 'perf'); return; }
  if(f.perfilado && !podeDesmarcarFuro(f,'perf')){ avisarSoQuemMarcou(f.perfiladoPor, equipePerfEfetivaId(f)); return; }
  const divergente = !f.perfilado ? equipeDivergente(f,'perf') : null;
  const antes = fotoFuro(f);
  guardarEstadoLeque(f.checklistLequeId);
  f.perfilado = !f.perfilado;
  vibrarCurto(10);
  // Guarda quando foi marcado (ou limpa, se desmarcar) — é isso que permite
  // depois calcular "quanto foi perfilado hoje/essa semana/esse mês" de
  // verdade, em vez de só o total acumulado até agora.
  f.perfiladoEm = f.perfilado ? agoraLanc() : null;
  enfileirar('checklist_furos', 'update', { id: f.id, perfilado: f.perfilado, perfilado_em: f.perfiladoEm });
  sincronizarLequePerfilado(f.checklistLequeId);
  salvarChecklistFurosLocal();
  renderChecklist();
  pulsarMarcaFuro(f, 'toggleChecklistFuro', ESTADO_ANTERIOR_LEQUE.get(f.checklistLequeId));
  avisoDesfazerFuro(f, antes, `F${f.numero} ${f.perfilado ? 'perfilado' : 'perfilado desmarcado'}.${divergente ? ' ⚠ Leque da ' + nomeDaEquipeId(divergente) + '.' : ''}`);
  if(f.perfilado) setTimeout(()=> avisoSemProf([f]), 120);
}
// Modal da metragem real: abre ao tocar no botão "+ REAL" / "REAL x m" da linha do furo.
function puxarRealCSV(lequeId){
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.csv,.txt,text/csv,text/plain';
  inp.onchange = async ()=>{ const arq = inp.files && inp.files[0]; if(!arq) return; const txt = await arq.text(); dlImportarExecutadoCSV(txt, lequeId); renderChecklist(); };
  inp.click();
}
function pedirMetragemFuro(id){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  const _cv = (checklistLeques.find(c=>c.id===f.checklistLequeId) || {}).tipo === 'cava';
  if(!(f.perfilado || f.obstruido || _cv)) return;
  const esp = Number(f.metragemEsperada) > 0 ? Number(f.metragemEsperada) : 0;
  const root = el('modal-root');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box">
    <p style="font-weight:700;margin:0 0 4px;">F${escHtml(String(f.numero))} · metragem real</p>
    <p class="hint" style="margin:0 0 10px;">${esp ? 'Esperada: <b>' + fmtMetCk(esp) + ' m</b>' : 'Sem metragem esperada no plano.'}</p>
    <input id="met-real" type="text" inputmode="decimal" enterkeyhint="done" maxlength="6" placeholder="metros, ex.: 13,5" value="${Number(f.metragem) > 0 ? fmtMetCk(f.metragem) : ''}" style="width:100%;min-height:52px;font-size:1.3rem;text-align:center;" aria-label="metragem real em metros">
    <div class="modal-actions" style="margin-top:12px;flex-wrap:wrap;gap:8px;">
      <button type="button" class="steel" id="met-ok">Salvar</button>
      ${esp ? `<button type="button" class="ghost" id="met-esp">Igual à esperada</button>` : ''}
      <button type="button" class="ghost" id="met-pular">Pular</button>
    </div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  const salvar = v=>{ fechar(); definirMetragemFuroChecklist(id, v); };
  el('met-ok').onclick = ()=> salvar(el('met-real').value);
  if(esp) el('met-esp').onclick = ()=> salvar(String(esp));
  el('met-pular').onclick = fechar;
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  el('met-real').addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); el('met-ok').click(); } });
  setTimeout(()=>{ try{ el('met-real').focus(); el('met-real').select(); }catch(_){} }, 50);
}

function toggleChecklistFuroTopografado(id){
  const f = checklistFuros.find(x=>x.id===id);
  if(!f) return;
  if(f.obstruido){ renderChecklist(); return; }
  if(lequeConcluidoTravado(f.checklistLequeId)){ avisarLequeTravado(); return; }
  if(!f.topografado && precisaEscolherEquipe('topo:' + id)){ pedirEquipeEDepois(toggleChecklistFuroTopografado, id, 'topo'); return; }
  if(f.topografado && !podeDesmarcarFuro(f,'topo')){ avisarSoQuemMarcou(f.topografadoPor, equipeTopoEfetivaId(f)); return; }
  const divergente = !f.topografado ? equipeDivergente(f,'topo') : null;
  const antes = fotoFuro(f);
  guardarEstadoLeque(f.checklistLequeId);
  f.topografado = !f.topografado;
  vibrarCurto(10);
  f.topografadoEm = f.topografado ? agoraLanc() : null;
  enfileirar('checklist_furos', 'update', { id: f.id, topografado: f.topografado, topografado_em: f.topografadoEm });
  salvarChecklistFurosLocal();
  renderChecklist();
  pulsarMarcaFuro(f, 'toggleChecklistFuroTopografado', ESTADO_ANTERIOR_LEQUE.get(f.checklistLequeId));
  avisoDesfazerFuro(f, antes, `F${f.numero} ${f.topografado ? 'topografado' : 'topografado desmarcado'}.${divergente ? ' ⚠ Leque da ' + nomeDaEquipeId(divergente) + '.' : ''}`);
}

// Rocha e tela são um motivo só ("obstruído"). No banco o valor continua 'rocha' (a coluna só
// aceita 'rocha'/'tela'), então não precisa mexer no Supabase; na tela aparece só "Obstruído".
const OBSTRUIDO_VALOR = 'rocha';
function definirObstrucaoChecklistFuro(id, motivo){
  const f = checklistFuros.find(x=>x.id===id);
  if(!f) return;
  const valor = motivo ? OBSTRUIDO_VALOR : '';
  if(lequeConcluidoTravado(f.checklistLequeId)){ avisarLequeTravado(); return; }
  if(!valor && f.obstruido && !podeDesmarcarFuro(f,'obs')){ avisarSoQuemMarcou(f.obstruidoPor, equipeObsEfetivaId(f)); return; }
  vibrarCurto(valor ? [12, 40, 12] : 10);
  const antes = fotoFuro(f);
  f.obstruido = valor;
  if(valor){ motivoPendenteId = f.id; }
  else { if(motivoPendenteId === f.id) motivoPendenteId = null; if(f.obstruidoMotivo){ f.obstruidoMotivo = ''; enfileirar('checklist_furos', 'update', { id: f.id, obstruido_motivo: null }); } }
  enfileirar('checklist_furos', 'update', { id: f.id, obstruido: valor || null });
  sincronizarLequePerfilado(f.checklistLequeId);
  salvarChecklistFurosLocal();
  renderChecklist();
  if(valor) animarObstrucao(f.id);
  avisoDesfazerFuro(f, antes, valor ? `F${f.numero} marcado como obstruído.` : `F${f.numero} liberado.`);
}

// Produtividade: só os lançamentos feitos à mão pelas equipes. A metragem real digitada nos furos
// do checklist serve para o relatório do turno e NÃO entra nesta soma.
// Pontos topografados vêm SÓ das marcações do checklist (equipe do furo, dia da marcação); a metragem vem SÓ dos
// lançamentos manuais. Os "pontos" digitados à mão são ignorados, para o mesmo furo nunca contar duas vezes.
function lancamentosEfetivos(){
  const manuais = lancamentosProd.map(l=> Object.assign({}, l, { pontos: 0 }));
  const mapa = new Map();
  const lequesForaEstat = new Set(checklistLeques.filter(c=>{ const an = aneis.find(a=>a.id===c.anelId); return an && an.foraEstatisticas; }).map(c=>c.id));
  checklistFuros.forEach(f=>{
    if(!f.topografado || !f.topografadoEm || lequesForaEstat.has(f.checklistLequeId)) return;
    const eq = equipeTopoEfetivaId(f); if(!eq) return;
    const d = chaveDia(f.topografadoEm), k = eq + '|' + d;
    if(!mapa.has(k)) mapa.set(k, { id: 'ck:' + k, equipeId: eq, data: d, metros: 0, pontos: 0 });
    mapa.get(k).pontos++;
  });
  return manuais.concat([...mapa.values()]);
}
// Realce a céu aberto: apaga o conjunto inteiro de furos (o grupo interno continua, vazio, pronto para novos furos).
async function apagarTodosFurosCava(grupoId){
  if(!exigirGestor('apagar os furos')) return;
  const c = checklistLeques.find(x=>x.id===grupoId); if(!c) return;
  const lista = checklistFurosDoLequeTodos(grupoId).map(f=>({ ...f }));
  if(!lista.length) return;
  const marcados = lista.filter(f=> f.perfilado || f.topografado || furoTemAzimute(f) || Number(f.metragem) > 0).length;
  const msg = `Apagar TODOS os ${lista.length} furos deste realce${marcados ? ` (${marcados} já têm marcações ou metragem)` : ''}? Dá para desfazer logo em seguida.`;
  if(!(await confirmDialog(msg, 'Apagar todos'))) return;
  checklistFuros = checklistFuros.filter(f=>f.checklistLequeId !== grupoId);
  lista.forEach(f=> enfileirar('checklist_furos', 'delete', { id: f.id }));
  sincronizarLequePerfilado(grupoId);
  salvarChecklistFurosLocal();
  renderChecklist();
  showToast(`${lista.length} furos apagados.`, { acaoLabel: 'Desfazer', onAcao: ()=> lista.forEach(f=> desfazerRemocaoChecklistFuro(f)) });
}
async function removerChecklistFuro(id){
  if(!exigirGestor('remover furo')) return;
  const f = checklistFuros.find(x=>x.id===id);
  if(!f) return;
  if(!(await confirmDialog(`Remover o furo F${f.numero} do checklist?`, 'Remover'))) return;
  checklistFuros = checklistFuros.filter(x=>x.id!==id);
  enfileirar('checklist_furos', 'delete', { id });
  sincronizarLequePerfilado(f.checklistLequeId);
  salvarChecklistFurosLocal();
  renderChecklist();
  showToast(`Furo F${f.numero} removido.`, {
    acaoLabel: 'Desfazer',
    onAcao: ()=> desfazerRemocaoChecklistFuro(f)
  });
}

function desfazerRemocaoChecklistFuro(furoRemovido){
  if(checklistFuros.some(x=>x.id===furoRemovido.id)) return; // já foi restaurado
  checklistFuros.push(furoRemovido);
  restaurarNaFila('checklist_furos', furoRemovido.id, {
    id: furoRemovido.id, checklist_leque_id: furoRemovido.checklistLequeId,
    numero: furoRemovido.numero, perfilado: furoRemovido.perfilado, topografado: furoRemovido.topografado,
    obstruido: furoRemovido.obstruido || null
  });
  salvarChecklistFurosLocal();
  renderChecklist();
  showToast('Furo restaurado no checklist.');
}
function mapFuro(row){ return { id: row.id, lequeId: row.leque_id, numero: row.numero, metragemEsperada: row.metragem_esperada, metragemReal: row.metragem_real, situacao: row.situacao, observacao: row.observacao || '', precisaRefazer: !!row.precisa_refazer, ts: row.criado_em }; }



// ---------- Busca rápida: "LQ05 F03" abre o leque e destaca o furo ----------
function destacarLinhaFuro(furoId){
  requestAnimationFrame(()=>{
    const inp = document.querySelector(`input[onchange*="toggleChecklistFuro('${furoId}'"]`);
    const tr = inp && inp.closest('tr'); if(!tr) return;
    document.querySelectorAll('tr.ck-proximo').forEach(x=>x.classList.remove('ck-proximo'));
    tr.classList.add('ck-proximo');
    const r = tr.getBoundingClientRect();
    if(r.top < 90 || r.bottom > innerHeight - 90) tr.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block:'center' });
    setTimeout(()=> tr.classList.remove('ck-proximo'), 4000);
  });
}
function irParaFuroBuscado(txt){
  const l = lerBuscaFuro(txt);
  if(!l){ showToast('Digite assim: LQ05 F03 (leque e furo).'); return; }
  const itens = checklistDoAnelAtivo().filter(c=> String(c.numero).toUpperCase().replace(/^0+/,'') === l.numero.replace(/^0+/,'') && (!l.tipo || c.tipo === l.tipo));
  if(!itens.length){ showToast(`Leque ${l.numero} não encontrado neste realce.`); return; }
  const c = itens[0];
  checklistExpandido.add(c.id);
  if(!l.furo){ renderChecklist(); const card = document.getElementById('ck-card-' + c.id); if(card) card.scrollIntoView({ block:'center', behavior:'smooth' }); return; }
  const f = checklistFurosDoLeque(c.id).find(x=> String(x.numero).replace(/^0+/,'') === l.furo.replace(/^0+/,''));
  renderChecklist();
  if(!f){ showToast(`${PREFIXO[c.tipo]}${c.numero} não tem o furo F${l.furo}.`); return; }
  destacarLinhaFuro(f.id);
}

// ---------- Próximo furo: depois de marcar, destaca o próximo pendente do mesmo leque ----------
function destacarProximoFuro(f, coluna){
  const lista = checklistFurosDoLeque(f.checklistLequeId);
  const campo = coluna === 'topo' ? 'topografado' : 'perfilado';
  if(!f[campo]) return; // só ao marcar, não ao desmarcar
  const i = lista.findIndex(x=>x.id === f.id);
  const prox = lista.slice(i + 1).concat(lista.slice(0, i)).find(x=> !x[campo] && !x.obstruido);
  if(prox) destacarLinhaFuro(prox.id);
}

// ---------- Continuar de onde parei ----------
const ULTIMO_KEY = 'perfilagem-ultimo-v1';
function salvarUltimo(extra){
  try{
    const atual = JSON.parse(localStorage.getItem(ULTIMO_KEY) || '{}');
    localStorage.setItem(ULTIMO_KEY, JSON.stringify(Object.assign(atual, extra, { exp:[...checklistExpandido].slice(0, 12) })));
  }catch(e){}
}
function lerUltimo(){ try{ return JSON.parse(localStorage.getItem(ULTIMO_KEY) || '{}'); }catch(e){ return {}; } }
(function(){ const u = lerUltimo(); (u.exp || []).forEach(id=> checklistExpandido.add(id)); })();


// ---------- Anotação por furo e compartilhar um leque ----------
async function editarObservacaoFuro(id){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  const novo = await editarObservacaoModal(f.observacao || '', NOTAS_RAPIDAS);
  if(novo === null || novo === (f.observacao || '')) return;
  f.observacao = novo.slice(0, 200);
  enfileirar('checklist_furos', 'update', { id: f.id, observacao: f.observacao || null });
  salvarChecklistFurosLocal();
  renderChecklist();
  showToast(f.observacao ? `Anotação de F${f.numero} salva.` : `Anotação de F${f.numero} removida.`);
}
function montarResumoLequeWhatsApp(c){
  const fl = checklistFurosDoLeque(c.id);
  const cod = PREFIXO[c.tipo] + c.numero;
  const flUt = fl.filter(f=>!f.obstruido), perf = flUt.filter(f=>f.perfilado).length, topo = flUt.filter(f=>f.topografado).length, tot = flUt.length;
  const pf = tot ? Math.round(perf / tot * 100) : 0, pt = tot ? Math.round(topo / tot * 100) : 0;
  const anel = aneis.find(a=>a.id===c.anelId);
  let t = `📍 *${cod}*${anel ? ' - Realce ' + semAcento(anel.nome) : ''}\n`;
  t += `Furos perfilados: ${perf}/${tot} (${pf}%)\n${barraWa(pf)}\nFuros topografados: ${topo}/${tot} (${pt}%)\n${barraWa(pt)}\n`;
  const pend = fl.filter(f=>!f.perfilado && !f.obstruido).map(f=>'F'+f.numero);
  const pendT = fl.filter(f=>!f.topografado && !f.obstruido).map(f=>'F'+f.numero);
  const obs = fl.filter(f=>f.obstruido).map(f=>'F'+f.numero + (f.obstruidoMotivo ? ' (' + semAcento(f.obstruidoMotivo).toLowerCase() + ')' : ''));
  const naoIniciado = tot > 0 && perf === 0 && topo === 0; // sem nenhum furo marcado: não lista furo a furo
  if(naoIniciado) t += `\nLeque ainda nao iniciado (${tot} furos, nenhum perfilado ou topografado)\n`;
  if(!naoIniciado && pend.length) t += `\n*🟡 PENDENTES PERFILAGEM*\n${pend.join(', ')}\n`;
  if(!naoIniciado && pendT.length) t += `\n*🟡 PENDENTES TOPOGRAFIA*\n${pendT.join(', ')}\n`;
  if(obs.length) t += `\n⛔ *OBSTRUIDOS*\n${obs.join(', ')}\n`;
  const comAz = fl.filter(f=> f.azimute != null && f.azimute !== '' && !isNaN(Number(f.azimute)));
  if(comAz.length) t += `\n🧭 *AZIMUTES*\n${comAz.map(f=>'F' + f.numero + ' ' + fmtAzimute(f.azimute) + '°').join(', ')}\n`;
  const notas = blocoNotasFurosWhatsApp([c]); if(notas) t += `\n${notas}\n`;
  const fotosL = blocoFotosFurosWhatsApp([c]); if(fotosL) t += `\n${fotosL}\n`;
  if(c.observacao) t += `\n📝 *OBSERVACAO*\n${semAcento(c.observacao)}\n`;
  return semAcento(t.trim()).replace(/\u0301/g, '');
}
// Realce inteiro por WhatsApp (aba Realce): resumo do checklist + metragens da Perfilagem, no lugar do PDF.
function montarRealceWhatsApp(anelId){
  const anel = aneis.find(a=>a.id===anelId); if(!anel) return '';
  const vir = n=> fmt1(n).replace('.', ',');
  let t = montarBlocoRealceParaWhatsApp(anelId);
  const info = [anel.nivel ? 'Nivel ' + anel.nivel : '', anel.orientacao === 'ascendente' ? 'Ascendente' : anel.orientacao === 'descendente' ? 'Descendente' : ''].filter(Boolean).join(' - ');
  if(info) t = t.replace(/^(📍 \*Realce [^\n]*\*)/, `$1\n${semAcento(info)}`);
  const lqs = leques.filter(l=>l.anelId === anelId).slice().sort((a,b)=> lequeCode(a).localeCompare(lequeCode(b), undefined, {numeric:true}));
  const linhas = [];
  let tEsp = 0, tReal = 0;
  lqs.forEach(l=>{
    const fl = furos.filter(f=>f.lequeId === l.id);
    if(!fl.length) return;
    const esp = fl.reduce((s,f)=>s + Number(f.metragemEsperada||0), 0), real = fl.reduce((s,f)=>s + Number(f.metragemReal||0), 0);
    const sem = fl.filter(f=> f.situacao !== 'obstruido' && !(Number(f.metragemReal) > 0)).length;
    tEsp += esp; tReal += real;
    const dif = real - esp;
    linhas.push(`${lequeCode(l)}: esp ${vir(esp)} m | real ${vir(real)} m | ${dif > 0 ? '+' : ''}${vir(dif)} m${sem ? ' (' + sem + ' sem metragem)' : ''}`);
  });
  if(linhas.length){
    const dt = tReal - tEsp;
    t += `\n\n📏 *METRAGENS (ESPERADA x REAL)*\n${linhas.join('\n')}\n*Total: esp ${vir(tEsp)} m | real ${vir(tReal)} m | ${dt > 0 ? '+' : ''}${vir(dt)} m*`;
  }
  return semAcento(t).replace(/\u0301/g, '');
}
async function enviarRealceWhatsApp(anelId){
  await fotosEmDiaParaRelatorio();
  const texto = montarRealceWhatsApp(anelId); if(!texto) return;
  enviarWhatsApp(texto);
}
async function enviarLequeWhatsApp(id){
  const c = checklistLeques.find(x=>x.id===id); if(!c) return;
  await fotosEmDiaParaRelatorio();
  const texto = montarResumoLequeWhatsApp(c);
  enviarWhatsApp(texto);
}

// Feito e desfeito se anulam: se um campo mudou de A para B e depois voltou para A, os dois
// registros saem da lista e fica só a alteração que permanece. Recebe as linhas do mais novo ao mais antigo.
function liquidarHistorico(linhas){
  const norm = v=> (v == null || v === '' || v === 'false') ? '' : String(v);
  const pilhas = new Map(), descartar = new Set();
  linhas.slice().reverse().forEach(l=>{ // do mais antigo ao mais novo
    if(l.campo === 'criado' || l.campo === 'removido') return;
    const chave = l.registro_id + '|' + l.campo;
    const pilha = pilhas.get(chave) || [];
    const topo = pilha[pilha.length - 1];
    if(topo && norm(topo.valor_antigo) === norm(l.valor_novo) && norm(topo.valor_novo) === norm(l.valor_antigo)){
      pilha.pop(); descartar.add(topo); descartar.add(l);
    }else pilha.push(l);
    pilhas.set(chave, pilha);
  });
  return linhas.filter(l=> !descartar.has(l));
}
// Histórico de quem mexeu (só gestor): lê checklist_historico, preenchido por gatilho no banco.
async function verHistoricoLeque(id){
  if(!exigirGestor('ver o histórico')) return;
  const c = checklistLeques.find(x=>x.id===id); if(!c) return;
  const ids = checklistFurosDoLeque(id).map(f=>f.id);
  const nums = {}; checklistFurosDoLeque(id).forEach(f=>{ nums[f.id] = f.numero; });
  let linhas = [];
  try{
    const { data, error } = await db.from('checklist_historico').select('*').or(`registro_id.eq.${id},registro_id.in.(${ids.join(',')})`).order('em',{ascending:false}).limit(400);
    if(error) throw error;
    linhas = liquidarHistorico(data || []).slice(0, 80);
  }catch(e){ showToast('Histórico indisponível (migration do histórico ainda não aplicada?).', { tipo:'aviso' }); return; }
  const rot = { foto_url:'foto', perfilado:'perfilado', topografado:'topografado', obstruido:'obstruído', metragem:'metragem', observacao:'anotação', criado:'criado', removido:'removido' };
  const fmt = v=> v === 'true' ? 'sim' : v === 'false' ? 'não' : (v == null || v === '' ? '—' : v);
  const html = linhas.length ? linhas.map(l=>{
    const quando = new Date(l.em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    const alvo = l.tabela === 'checklist_furos' ? 'F' + (nums[l.registro_id] || l.furo_numero || '?') : PREFIXO[c.tipo] + c.numero;
    const quem = (l.usuario_email || '').split('@')[0] || '?';
    return `<li style="padding:6px 0;border-bottom:1px solid var(--borda,#ddd);font-size:.9rem;"><b>${escHtml(alvo)}</b> ${escHtml(rot[l.campo] || l.campo)}: ${escHtml(fmt(l.valor_antigo))} → <b>${escHtml(fmt(l.valor_novo))}</b><br><span style="opacity:.7">${escHtml(quem)} · ${quando}</span></li>`;
  }).join('') : '<li style="padding:8px 0;">Nenhuma alteração registrada.</li>';
  const root = el('modal-root');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box" style="max-height:80vh;overflow:auto;">
    <p style="font-weight:700;">Histórico de ${escHtml(PREFIXO[c.tipo] + c.numero)}</p><ul style="list-style:none;padding:0;margin:0 0 12px;">${html}</ul>
    <div class="modal-actions"><button class="steel" id="modal-fechar">Fechar</button></div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  el('modal-fechar').onclick = fechar;
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
}

// Marcar faixa: perfilado ou topografado de F03 até F08 de uma vez (menos toques com luva).
function abrirMarcarFaixa(lequeId){
  const c = checklistLeques.find(x=>x.id===lequeId); if(!c) return;
  const fl = checklistFurosDoLeque(lequeId); if(fl.length < 2) return;
  const opts = (sel)=> fl.map((f,i)=>`<option value="${i}" ${i===sel?'selected':''}>F${escHtml(String(f.numero))}</option>`).join('');
  const root = el('modal-root');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box">
    <p style="font-weight:700;">Marcar faixa · ${escHtml(PREFIXO[c.tipo]+c.numero)}</p>
    <div class="field"><label>O que marcar<select id="faixa-tipo"><option value="perfilado">Perfilado</option><option value="topografado">Topografado</option><option value="azimute">Azimute</option></select></label></div>
    <div class="field"><label>Do furo<select id="faixa-de">${opts(0)}</select></label></div>
    <div class="field" style="margin-bottom:16px;"><label>Até o furo<select id="faixa-ate">${opts(fl.length-1)}</select></label></div>
    <p class="hint" id="faixa-previa"></p>
    <div class="modal-actions"><button class="ghost" id="modal-cancelar">Cancelar</button><button class="steel" id="modal-salvar">Marcar</button></div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  const faixa = ()=>{
    let i = parseInt(el('faixa-de').value,10), j = parseInt(el('faixa-ate').value,10);
    if(i > j) [i,j] = [j,i];
    const tipo = el('faixa-tipo').value;
    return { tipo, alvo: fl.slice(i, j+1).filter(f=> !f.obstruido && !(tipo === 'perfilado' ? f.perfilado : tipo === 'azimute' ? furoTemAzimute(f) : f.topografado)), total: j-i+1 };
  };
  const previa = ()=>{ const r = faixa(); el('faixa-previa').textContent = r.alvo.length ? `Vai marcar ${r.alvo.length} furo(s): ${r.alvo.map(f=>'F'+f.numero).join(', ')}.` : 'Nenhum furo a marcar nessa faixa (já marcados ou obstruídos).'; };
  ['faixa-tipo','faixa-de','faixa-ate'].forEach(id=> el(id).addEventListener('change', previa));
  previa();
  el('modal-cancelar').onclick = fechar;
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  el('modal-salvar').onclick = ()=>{ const r = faixa(); fechar(); aplicarFaixa(lequeId, r.tipo, r.alvo); };
}
function aplicarFaixa(lequeId, tipo, alvo){
  if(!alvo.length){ showToast('Nenhum furo para marcar nessa faixa.'); return; }
  return comEquipeProducao(tipo === 'perfilado' ? 'perf' : tipo === 'azimute' ? 'az' : 'topo', alvo.length, 'faixa', ()=> aplicarFaixaMarcando(lequeId, tipo, alvo));
}
function aplicarFaixaMarcando(lequeId, tipo, alvo){
  const agora = agoraLanc();
  const snap = [];
  alvo.forEach(f=>{
    snap.push({ id:f.id, perfilado:f.perfilado, perfiladoEm:f.perfiladoEm, topografado:f.topografado, topografadoEm:f.topografadoEm, azimuteOk:f.azimuteOk });
    if(tipo === 'azimute'){ f.azimuteOk = true; if(!f.azimuteEm) f.azimuteEm = agora; enfileirar('checklist_furos', 'update', { id:f.id, azimute_ok:true, azimute_em:f.azimuteEm }); }
    else if(tipo === 'perfilado'){ f.perfilado = true; f.perfiladoEm = agora; enfileirar('checklist_furos', 'update', { id:f.id, perfilado:true, perfilado_em:agora }); }
    else { f.topografado = true; f.topografadoEm = agora; enfileirar('checklist_furos', 'update', { id:f.id, topografado:true, topografado_em:agora }); }
  });
  if(tipo !== 'azimute') sincronizarLequePerfilado(lequeId);
  vibrarCurto(10);
  salvarChecklistFurosLocal();
  renderChecklist();
  if(tipo === 'perfilado') setTimeout(()=> avisoSemProf(alvo), 150);
  showToast(`${alvo.length} furo(s) marcados como ${tipo === 'perfilado' ? 'perfilados' : tipo === 'azimute' ? 'com azimute' : 'topografados'}.`, { acaoLabel:'Desfazer', onAcao: ()=> desfazerLoteChecklist([], snap) });
}

// Motivo da obstrução: um toque (Rocha, Tela, Água, Desvio) logo depois de obstruir o furo.
let motivoPendenteId = null;
// ---- profundidade (metragem) do furo no checklist: esperada vem do plano; a real é digitada na hora ----
// Só conta como "metragem a menos" quando a real fica 1,5 m ou mais abaixo da esperada (valor fixo em metros).
const LIMITE_A_MENOS_M = 1.5;
const metragemAMenos = (real, esp) => Number(esp) > 0 && Number(real) > 0 && (Number(esp) - Number(real)) >= LIMITE_A_MENOS_M - 1e-9;
const fmtMetCk = n => (Math.round(Number(n)*10)/10).toFixed(1).replace('.', ',');
function htmlMetragemFuroChecklist(f){
  const esp = Number(f.metragemEsperada) > 0 ? Number(f.metragemEsperada) : 0, real = Number(f.metragem) > 0 ? Number(f.metragem) : 0;
  const az = (f.azimute != null && f.azimute !== '' && !isNaN(Number(f.azimute))) ? Number(f.azimute) : null;
  const cava = (checklistLeques.find(c=>c.id===f.checklistLequeId) || {}).tipo === 'cava';
  const falta = metragemAMenos(real, esp);
  const espTxt = true ? `<button type="button" class="ck-real ck-esp-btn ${esp ? '' : 'vazio'}" onclick="pedirMetragemEsperadaFuro('${f.id}')" title="editar a profundidade planejada do furo" aria-label="F${escHtml(String(f.numero))} profundidade planejada: toque para editar">${esp ? 'prof. ' + fmtMetCk(esp) + ' m ✎' : '+ profundidade'}</button>` : '';
  const realTxt = (f.perfilado || f.obstruido || cava)
    ? `<button type="button" class="ck-real ${falta ? 'a-menos' : ''} ${real ? '' : 'vazio'}" onclick="pedirMetragemFuro('${f.id}')" aria-label="F${escHtml(String(f.numero))} metragem real: toque para informar">${real ? 'real ' + fmtMetCk(real) + ' m' : '+ real'}</button>`
    : '';
  const azTxt = (az != null || f.perfilado || f.topografado || f.obstruido)
    ? `<button type="button" class="ck-real ck-az ${az != null ? '' : 'vazio'}" onclick="pedirAzimuteFuro('${f.id}')" aria-label="F${escHtml(String(f.numero))} azimute: toque para informar">${az != null ? 'az. ' + fmtAzimute(az) + '°' : '+ azimute'}</button>`
    : '';
  return `<div class="ck-met-linha">${espTxt}${realTxt}${azTxt}</div>`;
}
const furoTemAzimute = f => !!f.azimuteOk || (f.azimute != null && f.azimute !== '' && !isNaN(Number(f.azimute)));
function toggleChecklistFuroAzimute(id){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  if(f.obstruido){ renderChecklist(); return; }
  const vaiMarcar = !furoTemAzimute(f);
  if(vaiMarcar && precisaEscolherEquipe('az:' + id)){ pedirEquipeEDepois(toggleChecklistFuroAzimute, id, 'az'); return; }
  f.azimuteOk = vaiMarcar;
  f.azimuteEm = vaiMarcar ? (f.azimuteEm || agoraLanc()) : null;
  const reg = { id: f.id, azimute_ok: vaiMarcar, azimute_em: f.azimuteEm };
  if(!vaiMarcar && f.azimute != null){ f.azimute = null; reg.azimute = null; }
  vibrarCurto(10);
  enfileirar('checklist_furos', 'update', reg);
  salvarChecklistFurosLocal(); renderChecklist();
}
const fmtAzimute = n => (Math.round(Number(n)*10)/10).toString().replace('.', ',');
function definirAzimuteFuro(id, texto){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  const t = String(texto||'').trim().replace(',', '.');
  const v = t === '' ? null : parseFloat(t);
  if(v != null && (isNaN(v) || v < 0 || v > 360)){ showToast('Azimute inválido. Use de 0 a 360, ex.: 215,5.', { tipo:'aviso' }); setTimeout(renderChecklist, 0); return; }
  if(v != null && !furoTemAzimute(f) && precisaEscolherEquipe('az:' + id)){ comEquipeProducao('az', 1, 'az:' + id, ()=> definirAzimuteFuro(id, texto)); return; }
  f.azimute = v; f.azimuteOk = v != null;
  f.azimuteEm = v != null ? (f.azimuteEm || agoraLanc()) : null;
  enfileirar('checklist_furos', 'update', { id: f.id, azimute: v, azimute_ok: v != null, azimute_em: f.azimuteEm });
  salvarChecklistFurosLocal();
  setTimeout(renderChecklist, 0);
}
function pedirAzimuteFuro(id){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  const root = el('modal-root');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box">
    <p style="font-weight:700;margin:0 0 4px;">F${escHtml(String(f.numero))} · azimute</p>
    <p class="hint" style="margin:0 0 10px;">Em graus, de 0 a 360.</p>
    <input id="az-val" type="text" inputmode="decimal" enterkeyhint="done" maxlength="6" placeholder="graus, ex.: 215,5" value="${f.azimute != null && f.azimute !== '' ? fmtAzimute(f.azimute) : ''}" style="width:100%;min-height:52px;font-size:1.3rem;text-align:center;">
    <div class="modal-actions" style="margin-top:12px;flex-wrap:wrap;gap:8px;">
      <button type="button" class="steel" id="az-ok">Salvar</button>
      <button type="button" class="ghost" id="az-pular">Cancelar</button>
    </div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  el('az-ok').onclick = ()=>{ const v = el('az-val').value; fechar(); definirAzimuteFuro(id, v); };
  el('az-pular').onclick = fechar;
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  el('az-val').addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); el('az-ok').click(); } });
  setTimeout(()=>{ try{ el('az-val').focus(); el('az-val').select(); }catch(_){} }, 50);
}
// Profundidade planejada (esperada) do furo: editável a qualquer momento (em realce a céu aberto não há plano que a traga).
function definirMetragemEsperadaFuro(id, texto, paraTodosSemValor){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  const t = String(texto||'').trim().replace(',', '.');
  const v = t === '' ? null : parseFloat(t);
  if(v != null && (isNaN(v) || v < 0 || v > 500)){ showToast('Profundidade inválida. Use só números, ex.: 13,5.', { tipo:'aviso' }); return; }
  const alvos = paraTodosSemValor ? checklistFuros.filter(x=>x.checklistLequeId === f.checklistLequeId && !(Number(x.metragemEsperada) > 0)).concat(f) : [f];
  new Set(alvos).forEach(x=>{ x.metragemEsperada = v; enfileirar('checklist_furos', 'update', { id: x.id, metragem_esperada: v }); });
  salvarChecklistFurosLocal();
  setTimeout(renderChecklist, 0);
  showToast(paraTodosSemValor ? 'Profundidade aplicada aos furos sem valor.' : `F${f.numero}: profundidade ${v == null ? 'removida' : fmtMetCk(v) + ' m'}.`, { tipo:'ok' });
}
function pedirMetragemEsperadaFuro(id){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  const root = el('modal-root');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box">
    <p style="font-weight:700;margin:0 0 4px;">F${escHtml(String(f.numero))} · profundidade planejada</p>
    <p class="hint" style="margin:0 0 10px;">Em metros. Deixe vazio para remover.</p>
    <input id="pe-val" type="text" inputmode="decimal" enterkeyhint="done" maxlength="6" placeholder="metros, ex.: 13,5" value="${Number(f.metragemEsperada) > 0 ? fmtMetCk(f.metragemEsperada) : ''}" style="width:100%;min-height:52px;font-size:1.3rem;text-align:center;" aria-label="profundidade planejada em metros">
    <div class="modal-actions" style="margin-top:12px;flex-wrap:wrap;gap:8px;">
      <button type="button" class="steel" id="pe-ok">Salvar</button>
      <button type="button" class="ghost" id="pe-todos" title="usa o mesmo valor em todos os furos deste grupo que ainda estão sem profundidade">Salvar e aplicar aos furos sem valor</button>
      <button type="button" class="ghost" id="pe-pular">Cancelar</button>
    </div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  el('pe-ok').onclick = ()=>{ const v = el('pe-val').value; fechar(); definirMetragemEsperadaFuro(id, v); };
  el('pe-todos').onclick = ()=>{ const v = el('pe-val').value; fechar(); definirMetragemEsperadaFuro(id, v, true); };
  el('pe-pular').onclick = fechar;
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  el('pe-val').addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); el('pe-ok').click(); } });
  setTimeout(()=>{ try{ el('pe-val').focus(); el('pe-val').select(); }catch(_){} }, 50);
}
function definirMetragemFuroChecklist(id, texto){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  const t = String(texto||'').trim().replace(',', '.');
  const v = t === '' ? null : parseFloat(t);
  if(v != null && (isNaN(v) || v < 0 || v > 500)){ showToast('Metragem inválida. Use só números, ex.: 13,5.', { tipo:'aviso' }); setTimeout(renderChecklist, 0); return; }
  f.metragem = v;
  enfileirar('checklist_furos', 'update', { id: f.id, metragem: v });
  salvarChecklistFurosLocal();
  setTimeout(renderChecklist, 0);
  if(metragemAMenos(v, f.metragemEsperada)) showToast(`F${f.numero}: ${fmtMetCk(Number(f.metragemEsperada) - v)} m a menos que o esperado.`, { tipo:'aviso' });
}
function definirMotivoObstrucao(id, motivo){
  const f = checklistFuros.find(x=>x.id===id); if(!f) return;
  motivoPendenteId = null;
  const mudou = (f.obstruidoMotivo || '') !== (motivo || '');
  if(motivo) f.obstruidoMotivo = motivo; // "Pular" mantém a causa que já existia
  if(motivo && mudou) enfileirar('checklist_furos', 'update', { id: f.id, obstruido_motivo: motivo });
  salvarChecklistFurosLocal();
  setTimeout(renderChecklist, 0);
  if(motivo === 'Detonado' && mudou) setTimeout(()=> animarDetonado(id), 90);
  if(motivo && mudou) showToast(motivo === 'Detonado' ? `F${f.numero}: furo detonado.` : `F${f.numero}: obstruído por ${motivo.toLowerCase()}.`, { tipo:'ok' });
}

// ---- Seletor "Marcar como equipe" no topo do checklist ----
function renderSeletorEquipeMarcar(){
  const box = document.getElementById('ckp-marcar'); if(!box) return;
  const lista = (typeof equipesDoProjeto === 'function') ? equipesDoProjeto() : [];
  if(!lista.length){
    box.hidden = false; box.dataset.escolhida = '0';
    box.innerHTML = `<span class="hint">Este projeto ainda não tem equipes. ${typeof ehGestor === 'function' && ehGestor() ? '<button type="button" class="link-btn" onclick="abrirModalEquipes()">Cadastrar equipes</button>' : 'Peça ao gestor para cadastrar (Config → Equipes).'}</span>`;
    return;
  }
  const esc = equipeEscolhidaParaMarcar(), padrao = minhaEquipeId();
  box.hidden = false;
  box.dataset.escolhida = esc ? '1' : '0';
  box.innerHTML = `<label>Marcar como equipe<select aria-label="equipe a quem as marcações são atribuídas" onchange="escolherEquipeParaMarcar(this.value)">
    <option value="">${padrao ? 'Minha equipe (' + escHtml(nomeDaEquipeId(padrao)) + ')' : 'Escolher equipe…'}</option>
    ${lista.filter(e=>e.id !== padrao).map(e=>`<option value="${e.id}" ${e.id === esc ? 'selected' : ''}>${escHtml(e.nome)}</option>`).join('')}
  </select></label>`;
}
aoRenderizarChecklist(renderSeletorEquipeMarcar);

// Minimizar o topo do checklist (equipe, relatório, plano): sobram só o nome do realce e as barras
(function(){
  const CHAVE='checklist-topo-minimizado-v1';
  function aplicar(min){
    const v=document.getElementById('view-checklist'); if(!v) return;
    v.classList.toggle('ckp-min', !!min);
    const b=document.getElementById('btn-min-ckp');
    if(b){ b.textContent = min ? '▼ Expandir' : '▲ Minimizar'; b.setAttribute('aria-expanded', min?'false':'true'); }
  }
  function iniciar(){
    const b=document.getElementById('btn-min-ckp'); if(!b || b.dataset.ok) return; b.dataset.ok='1';
    let min=false; try{ min=localStorage.getItem(CHAVE)==='1'; }catch(e){}
    aplicar(min);
    b.addEventListener('click', ()=>{ min=!min; try{ localStorage.setItem(CHAVE, min?'1':'0'); }catch(e){} aplicar(min); });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();


// ---------- Cava: escolher quais furos aparecem para tratar (vale para toda a equipe) ----------
let selCavaEstado = null; // { grupoId, sel:Set(numero) }
function abrirSelecaoFurosCava(grupoId){
  if(!exigirGestor('selecionar os furos da cava')) return;
  const todos = checklistFurosDoLequeTodos(grupoId); if(!todos.length) return;
  selCavaEstado = { grupoId, sel: new Set(todos.filter(f=>!f.oculto).map(f=>f.id)) };
  desenharSelecaoFurosCava();
}
function desenharSelecaoFurosCava(){
  const st = selCavaEstado; if(!st) return;
  const root = el('modal-root'), todos = checklistFurosDoLequeTodos(st.grupoId);
  const chips = todos.map(f=>{ const on = st.sel.has(f.id), m = Number(f.metragemEsperada) > 0 ? fmtMetCk(f.metragemEsperada) + ' m' : '';
    return `<button type="button" class="sel-furo ${on ? 'on' : ''}" aria-pressed="${on}" onclick="selCavaAlternar('${f.id}')">F${escHtml(f.numero)}${m ? `<i>${m}</i>` : ''}</button>`; }).join('');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box sel-cava-box" role="dialog" aria-modal="true" aria-label="Selecionar furos da cava">
    <p style="font-weight:800;margin:0 0 4px;font-size:1.05rem;">Furos que aparecem para tratar</p>
    <div class="hint" style="margin-bottom:10px;">Marque os furos que serão tratados. Os desmarcados ficam escondidos do checklist e do tratamento e não entram no progresso — continuam guardados e podem voltar quando quiser. Vale para toda a equipe.</div>
    <div class="sel-cava-acoes">
      <button type="button" class="ghost" onclick="selCavaTodos(true)">Marcar todos</button>
      <button type="button" class="ghost" onclick="selCavaTodos(false)">Limpar</button>
      <button type="button" class="ghost" onclick="selCavaCom('metragem')" title="só furos que já têm metragem executada">Só com metragem</button>
      <button type="button" class="ghost" onclick="selCavaCom('pendente')" title="só furos ainda não perfilados">Só não perfilados</button>
    </div>
    <div class="sel-cava-faixa"><input id="sel-cava-de" type="number" inputmode="numeric" placeholder="de (ex.: 1)" aria-label="furo inicial"><input id="sel-cava-ate" type="number" inputmode="numeric" placeholder="até (ex.: 40)" aria-label="furo final"><button type="button" class="ghost" onclick="selCavaFaixa(true)">Marcar faixa</button><button type="button" class="ghost" onclick="selCavaFaixa(false)">Desmarcar faixa</button></div>
    <div class="sel-cava-grade" role="group" aria-label="Furos">${chips}</div>
    <div class="sel-cava-rodape"><b id="sel-cava-n">${st.sel.size}</b> de ${todos.length} furos aparecem</div>
    <div class="modal-actions"><button class="ghost" id="modal-cancelar">Cancelar</button><button class="steel" id="sel-cava-salvar">Salvar seleção</button></div>
  </div></div>`;
  el('modal-cancelar').onclick = ()=>{ root.innerHTML = ''; selCavaEstado = null; };
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay'){ root.innerHTML = ''; selCavaEstado = null; } });
  el('sel-cava-salvar').onclick = selCavaSalvar;
}
function selCavaAtualizar(){ // atualiza só as caixas e o contador (mantém o foco e a rolagem)
  const st = selCavaEstado; if(!st) return;
  document.querySelectorAll('.sel-cava-grade .sel-furo').forEach(b=>{ const id = (b.getAttribute('onclick').match(/'([^']+)'/) || [])[1]; const on = st.sel.has(id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const n = el('sel-cava-n'); if(n) n.textContent = st.sel.size;
}
function selCavaAlternar(id){ const st = selCavaEstado; if(!st) return; if(st.sel.has(id)) st.sel.delete(id); else st.sel.add(id); selCavaAtualizar(); }
function selCavaTodos(on){ const st = selCavaEstado; if(!st) return; st.sel = new Set(on ? checklistFurosDoLequeTodos(st.grupoId).map(f=>f.id) : []); selCavaAtualizar(); }
function selCavaCom(modo){ const st = selCavaEstado; if(!st) return;
  st.sel = new Set(checklistFurosDoLequeTodos(st.grupoId).filter(f=> modo === 'metragem' ? Number(f.metragem) > 0 : !f.perfilado).map(f=>f.id)); selCavaAtualizar(); }
function selCavaFaixa(on){ const st = selCavaEstado; if(!st) return;
  const de = parseInt(el('sel-cava-de').value, 10), ate = el('sel-cava-ate').value.trim() ? parseInt(el('sel-cava-ate').value, 10) : de;
  if(isNaN(de) || isNaN(ate) || ate < de){ showToast('Informe a faixa (de … até).'); return; }
  checklistFurosDoLequeTodos(st.grupoId).forEach(f=>{ const n = parseInt(f.numero, 10); if(n >= de && n <= ate){ if(on) st.sel.add(f.id); else st.sel.delete(f.id); } });
  selCavaAtualizar();
}
function selCavaSalvar(){
  const st = selCavaEstado; if(!st) return;
  const todos = checklistFurosDoLequeTodos(st.grupoId), mudou = [];
  todos.forEach(f=>{ const novo = !st.sel.has(f.id); if(!!f.oculto !== novo) mudou.push({ f, antes: !!f.oculto }); });
  mudou.forEach(({ f })=>{ f.oculto = !f.oculto; enfileirar('checklist_furos', 'update', { id: f.id, oculto: f.oculto }); });
  el('modal-root').innerHTML = ''; selCavaEstado = null;
  salvarChecklistFurosLocal(); sincronizarLequePerfilado(st.grupoId);
  if(typeof renderAll === 'function') renderAll(); else renderChecklist();
  const vis = todos.filter(f=>!f.oculto).length;
  showToast(mudou.length ? `${vis} de ${todos.length} furos aparecem para tratar.` : 'Nenhuma mudança.', mudou.length ? { tipo:'ok', acaoLabel:'Desfazer', onAcao: ()=>{ mudou.forEach(({ f, antes })=>{ f.oculto = antes; enfileirar('checklist_furos', 'update', { id: f.id, oculto: antes }); }); salvarChecklistFurosLocal(); sincronizarLequePerfilado(st.grupoId); if(typeof renderAll === 'function') renderAll(); else renderChecklist(); } } : undefined);
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', ()=> ckAtualizarDataLanc('')); else ckAtualizarDataLanc('');
