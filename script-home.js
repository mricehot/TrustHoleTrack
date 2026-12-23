// ---------- Início: fechamento da semana + o que fazer agora (norteamento) ----------
let homeOffset = 0;
let homeModo = 'semana'; // 'semana' | 'mes'
const MESES_HOME = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const HOME_DIAS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const ddmmHome = d => String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0');
const varHome = (atual, ant) => !ant ? (atual ? null : 0) : Math.round((atual - ant) / ant * 100);

function dadosHomeInicio(offset, modo){
  modo = modo || homeModo; const mensal = modo === 'mes';
  let ini, fim, iniAnt, fimAnt;
  if(mensal){
    const b = new Date(); ini = new Date(b.getFullYear(), b.getMonth() + offset, 1); fim = new Date(ini.getFullYear(), ini.getMonth() + 1, 0);
    iniAnt = new Date(ini.getFullYear(), ini.getMonth() - 1, 1);
    // mês em curso: compara com o mesmo período do mês passado (até o mesmo dia), não com o mês inteiro
    const ultAnt = new Date(ini.getFullYear(), ini.getMonth(), 0).getDate(), hoje = new Date();
    const diaCorte = offset === 0 ? Math.min(hoje.getDate(), ultAnt) : ultAnt;
    fimAnt = new Date(iniAnt.getFullYear(), iniAnt.getMonth(), diaCorte);
  } else {
    ini = inicioDaSemana(new Date()); ini.setDate(ini.getDate() + offset * 7);
    fim = new Date(ini); fim.setDate(fim.getDate() + 6);
    iniAnt = new Date(ini); iniAnt.setDate(iniAnt.getDate() - 7);
    fimAnt = new Date(fim.getTime() - 7 * 86400000);
    // semana em curso: compara com os mesmos dias da semana passada (até o mesmo dia da semana), não com ela inteira
    if(offset === 0){ const lim = new Date(); lim.setHours(0,0,0,0); lim.setDate(lim.getDate() - 7); if(lim < fimAnt) fimAnt = lim; }
  }
  const iniISO = dataISOLocal(ini), fimISO = dataISOLocal(fim), iniAntISO = dataISOLocal(iniAnt), fimAntISO = dataISOLocal(fimAnt);
  const nDias = Math.round((fim - ini) / 86400000) + 1;
  const realcesEsc = aneisNoEscopoAtual(), idsA = new Set(realcesEsc.map(a=>a.id));
  const leques = checklistLeques.filter(c=>idsA.has(c.anelId));
  const furos = checklistFurosNoEscopoAtual();
  const dias = []; for(let i = 0; i < nDias; i++){ const d = new Date(ini); d.setDate(d.getDate() + i); dias.push({ iso: dataISOLocal(d), nome: HOME_DIAS[d.getDay()], dd: ddmmHome(d), folga: false, perf:0, topo:0, az:0, trat:0, metros:0 }); }
  const cur = { perf:0, topo:0, az:0, trat:0, metros:0 }, ant = { perf:0, topo:0, az:0, trat:0, metros:0 };
  const marca = (iso, k, v)=>{ v = v === undefined ? 1 : v; if(iso >= iniISO && iso <= fimISO){ cur[k] += v; const d = dias.find(x=>x.iso === iso); if(d) d[k] += v; } else if(iso >= iniAntISO && iso <= fimAntISO) ant[k] += v; };
  furos.forEach(f=>{
    if(f.perfilado && f.perfiladoEm) marca(chaveDia(f.perfiladoEm), 'perf');
    if(f.topografado && f.topografadoEm) marca(chaveDia(f.topografadoEm), 'topo');
    if(furoTemAzimute(f) && f.azimuteEm) marca(chaveDia(f.azimuteEm), 'az');
  });
  const rel = dadosRelatorioTratativa([...idsA]).realces;
  const ymAtual = iniISO.slice(0,7); let metrosMes = 0, tratMes = 0; const tratadosSemana = [];
  rel.forEach(r=> r.leques.forEach(l=>{ if(l.status !== 'Tratado' || !l.tratadoEm) return; const iso = chaveDia(l.tratadoEm), m = metrosDoLeque(l);
    if(iso >= iniISO && iso <= fimISO) tratadosSemana.push({ realce: r.realce.nome, codigo: l.codigo, metros: m, iso });
    marca(iso, 'trat'); marca(iso, 'metros', m); if(iso.slice(0,7) === ymAtual){ metrosMes += m; tratMes++; } }));
  // Situação atual (não depende da semana escolhida)
  // Realce detonado não precisa mais de acompanhamento: sai de pendências, previsão e tabela (a produção já feita continua contando nos KPIs da semana).
  const idsAtivos = new Set(realcesEsc.filter(a=> !a.detonado).map(a=>a.id)), lequesAtivos = leques.filter(c=> idsAtivos.has(c.anelId)), idsLqAtivos = new Set(lequesAtivos.map(c=>c.id));
  const furosAtivos = furos.filter(f=> idsLqAtivos.has(f.checklistLequeId));
  const est = lequesAtivos.map(estadoTratativaLeque);
  const uteis = furosAtivos.filter(f=>!f.obstruido), nU = uteis.length;
  const pipe = { total: nU, obst: furosAtivos.length - nU, semPerf: uteis.filter(f=>!f.perfilado).length,
    esperaTopo: uteis.filter(f=>f.perfilado && !f.topografado).length, esperaAz: uteis.filter(f=>f.topografado && !furoTemAzimute(f)).length,
    azFeito: uteis.filter(f=>furoTemAzimute(f)).length, perfFeito: uteis.filter(f=>f.perfilado).length, topoFeito: uteis.filter(f=>f.topografado).length };
  const hojeISO = dataISOLocal(new Date());
  // ritmo: furos marcados nos últimos 7 dias corridos, por dia de trabalho (seg–sáb = 6)
  const d7 = dataISOLocal(new Date(Date.now() - 6 * 86400000));
  const ult7 = k => furos.filter(f=>{ const dt = k === 'perf' ? f.perfiladoEm : k === 'topo' ? f.topografadoEm : f.azimuteEm; const ok = k === 'perf' ? f.perfilado : k === 'topo' ? f.topografado : furoTemAzimute(f); return ok && dt && chaveDia(dt) >= d7; }).length;
  const ritmo = { perf: ult7('perf') / 6, topo: ult7('topo') / 6, az: ult7('az') / 6 };
  const porRealce = realcesEsc.filter(a=> !a.detonado).map(a=>{
    const es = est.filter(e=>e.c.anelId === a.id), fs = furos.filter(f=> es.some(e=>e.c.id === f.checklistLequeId)), u = fs.filter(f=>!f.obstruido);
    const ult = fs.reduce((m, f)=>{ [f.perfiladoEm, f.topografadoEm, f.azimuteEm].forEach(x=>{ if(x){ const c = chaveDia(x); if(c > m) m = c; } }); return m; }, '');
    const semana = fs.reduce((s, f)=> s + [[f.perfilado, f.perfiladoEm], [f.topografado, f.topografadoEm], [furoTemAzimute(f), f.azimuteEm]].filter(([ok, dt])=> ok && dt && chaveDia(dt) >= iniISO && chaveDia(dt) <= fimISO).length, 0);
    const n = es.length, trat = es.filter(e=>e.tratado).length;
    return { a, n, trat, prontos: es.filter(e=>e.pronto).length, esperaTopo: u.filter(f=>f.perfilado && !f.topografado).length, esperaAz: u.filter(f=>f.topografado && !furoTemAzimute(f)).length, nU: u.length, perf: u.filter(f=>f.perfilado).length, topo: u.filter(f=>f.topografado).length, az: u.filter(f=>furoTemAzimute(f)).length,
      ult, semana, completo: n > 0 && trat === n,
      parado: n > 0 && trat < n ? (ult ? Math.floor((new Date(hojeISO) - new Date(ult)) / 86400000) : null) : 0 };
  }).filter(r=>r.n > 0);
  tratadosSemana.sort((x,y)=> x.iso.localeCompare(y.iso) || x.realce.localeCompare(y.realce) || x.codigo.localeCompare(y.codigo, undefined, { numeric:true }));
  return { modo, mensal, ini, fim, iniISO, fimISO, dias, cur, ant, tratadosSemana, metrosMes, tratMes, pipe, ritmo, porRealce, prontos: est.filter(e=>e.pronto).length,
    prontosSemAz: est.filter(e=>e.pronto && !e.az).length, semArquivos: porRealce.filter(r=>!r.completo && !r.a.arquivosOk).map(r=>r.a.nome), hojeISO };
}

const homePassado = () => homeModo === 'mes' ? 'mês passado' : 'semana passada';
// semana/mês em curso compara até o mesmo dia; os dias seguintes ainda não aconteceram

const setaHome = v => v === null ? `<small class="home-var neutro">sem base no ${homePassado()}</small>` : v === 0 ? `<small class="home-var neutro">= ${homePassado()}</small>` : `<small class="home-var ${v > 0 ? 'sobe' : 'desce'}">${v > 0 ? '▲ +' : '▼ '}${v}% vs ${homePassado()}</small>`;
const fmtHM = n => (Math.round(Number(n) * 10) / 10).toLocaleString('pt-BR', { minimumFractionDigits:1, maximumFractionDigits:1 });

// Abre a tela escolhida já no realce certo: troca o realce ativo, vai para a aba e redesenha (antes a aba abria com o realce anterior).
function irParaRealceHome(anelId, view){
  if(anelId && anelId !== anelAtivoId && typeof definirAnelAtivo === 'function') definirAnelAtivo(anelId);
  mostrarView(view);
  try{ if(typeof renderAll === 'function') renderAll(); }catch(e){ console.error(e); }
  window.scrollTo(0, 0);
}

function renderHome(){
  const view = document.getElementById('view-home'); if(!view) return;
  const d = dadosHomeInicio(homeOffset), e2 = escHtml, p = d.pipe, mensal = d.mensal;
  const atual = homeOffset === 0;
  const kpi = (rot, v, a, cor, unid)=> `<div class="home-kpi" style="--c:${cor}"><span>${rot}</span><b>${unid === 'm' ? fmtHM(v) + '<small> m</small>' : v}</b>${setaHome(varHome(v, a))}</div>`;
  const maxDia = k => Math.max(1, ...d.dias.map(x=>x[k]));
  const celula = (x, k)=> `<td class="n" style="--p:${Math.round(x[k] / maxDia(k) * 100)}%">${x[k] || '·'}</td>`;
  const linhasDia = d.dias.map(x=> `<tr><th>${x.nome}<small>${x.dd}</small></th>${x.folga && !x.perf && !x.topo && !x.az && !x.trat ? '<td colspan="4" class="folga-t">folga</td>' : celula(x,'perf') + celula(x,'topo') + celula(x,'az') + celula(x,'trat')}</tr>`).join('');
  // O que fazer agora
  const acoes = [];
  const maior = (k, filtro)=> d.porRealce.filter(r=> !r.completo && (filtro ? filtro(r) : r[k] > 0)).sort((x, y)=> (y[k] || 0) - (x[k] || 0))[0];
  const irPara = (r, view, lequeId)=> r ? `irParaRealceHome('${r.a.id}','${view}')` : `mostrarView('${view}')`;
  const em = r=> r && d.porRealce.filter(x=> !x.completo).length > 1 ? ` · mais em <b>${e2(r.a.nome)}</b>` : '';
  const rPronto = maior('prontos'), rTopo = maior('esperaTopo'), rAz = maior('esperaAz'), rArq = d.porRealce.find(r=> !r.completo && !r.a.arquivosOk);
  if(d.prontos) acoes.push({ t:'ok', icone:'✓', txt:`<b>${d.prontos}</b> ${d.prontos === 1 ? 'leque pronto' : 'leques prontos'} para tratar${d.prontosSemAz ? ` · <b>${d.prontosSemAz}</b> ainda sem azimute completo` : ''}${em(rPronto)}`, ir:irPara(rPronto, 'perfilagem'), rot:'Tratar' });
  if(p.esperaTopo) acoes.push({ t:'av', icone:'⏳', txt:`<b>${p.esperaTopo}</b> furos perfilados esperando topografia${em(rTopo)}`, ir:irPara(rTopo, 'checklist'), rot:'Checklist' });
  if(p.esperaAz) acoes.push({ t:'av', icone:'⏳', txt:`<b>${p.esperaAz}</b> furos topografados esperando azimute${em(rAz)}`, ir:irPara(rAz, 'checklist'), rot:'Checklist' });
  if(d.semArquivos.length) acoes.push({ t:'av', icone:'📁', txt:`Arquivos ainda não recebidos: <b>${d.semArquivos.map(e2).join(', ')}</b>`, ir:irPara(rArq, 'perfilagem'), rot:'Ver' });
  d.porRealce.filter(r=> !r.completo && r.parado !== null && r.parado >= 3).forEach(r=> acoes.push({ t:'ruim', icone:'⚠', txt:`<b>${e2(r.a.nome)}</b> sem movimento há ${r.parado} dias`, ir:irPara(r, 'checklist'), rot:'Abrir' }));
  if(p.obst) acoes.push({ t:'info', icone:'⛔', txt:`<b>${p.obst}</b> ${p.obst === 1 ? 'furo obstruído' : 'furos obstruídos'} (não contam nas etapas)`, ir:'', rot:'' });
  const prev = (k, rot, rest)=>{ const r = d.ritmo[k]; return rest > 0 && r > 0 ? `<li>${rot}: ritmo de <b>${fmtHM(r)}</b> furos/dia nos últimos 7 dias → faltam <b>${rest}</b> furos, cerca de <b>${Math.ceil(rest / r)}</b> ${Math.ceil(rest / r) === 1 ? 'dia' : 'dias'} de trabalho.</li>` : rest > 0 ? `<li>${rot}: <b>${rest}</b> furos faltando, sem marcações nos últimos 7 dias.</li>` : ''; };
  const previsao = [prev('perf', 'Perfilagem', p.semPerf), prev('topo', 'Topografia', p.total - p.topoFeito), prev('az', 'Azimute', p.total - p.azFeito)].join('');
  const pct = (v, n)=> n ? Math.round(v / n * 100) : 0;
  const seg = (v, cor, rot)=> p.total ? `<i style="width:${v / p.total * 100}%;background:${cor}" title="${rot}: ${v}"></i>` : '';
  const tabelaRealces = d.porRealce.map(r=>`<tr onclick="irParaRealceHome('${r.a.id}','perfilagem')" tabindex="0" onkeydown="if(event.key==='Enter'){ this.click(); }">
      <th>${e2(r.a.nome)}<small>${e2(r.a.nivel || '')}</small></th><td class="n">${pct(r.perf, r.nU)}%</td><td class="n">${pct(r.topo, r.nU)}%</td><td class="n">${pct(r.az, r.nU)}%</td>
      <td class="n"><b>${r.trat}</b>/${r.n}${r.prontos ? `<small class="home-pronto"> +${r.prontos} prontos</small>` : ''}</td><td class="n">${r.semana || '·'}</td><td class="n">${r.completo ? '—' : r.a.arquivosOk ? '✓' : '<span class="home-sem-arq">não</span>'}</td></tr>`).join('');
  view.innerHTML = `<div class="home-topo">
      <div><h2>Início</h2><span class="home-sub">${mensal ? 'Mês de ' + MESES_HOME[d.ini.getMonth()] + ' de ' + d.ini.getFullYear() + ' · ' + ddmmHome(d.ini) + ' a ' + ddmmHome(d.fim) + (atual ? ' · mês atual' : '') : 'Semana de ' + ddmmHome(d.ini) + ' a ' + ddmmHome(d.fim) + (atual ? ' · semana atual' : '')}${configApp.projetoAtivo ? ' · ' + e2(configApp.projetoAtivo) : ''}</span></div>
      <div class="home-nav"><div class="home-modo" role="group" aria-label="Período"><button type="button" class="${mensal ? 'ghost' : 'steel'}" aria-pressed="${!mensal}" onclick="homeTrocarModo('semana')">Semana</button><button type="button" class="${mensal ? 'steel' : 'ghost'}" aria-pressed="${mensal}" onclick="homeTrocarModo('mes')">Mês</button></div>
        <button type="button" class="ghost" onclick="homeSemana(-1)" aria-label="${mensal ? 'Mês anterior' : 'Semana anterior'}">‹</button>
        <button type="button" class="ghost" onclick="homeSemana(0)" ${atual ? 'disabled' : ''}>${mensal ? 'Este mês' : 'Esta semana'}</button>
        <button type="button" class="ghost" onclick="homeSemana(1)" ${atual ? 'disabled' : ''} aria-label="${mensal ? 'Próximo mês' : 'Próxima semana'}">›</button>
        <button type="button" class="steel" onclick="exportarFechamentoSemanalPDF(${homeOffset})" title="${mensal ? 'PDF do fechamento deste mês' : 'PDF do fechamento desta semana'}">⬇ ${mensal ? 'Fechamento mensal (PDF)' : 'Fechamento semanal (PDF)'}</button>
        <button type="button" class="steel" id="btn-resumo-dia" onclick="abrirResumoDia(false)" title="o que foi feito hoje, com boletim para o grupo">📋 Resumo do dia</button>
        ${mensal ? '' : `<button type="button" class="ghost" onclick="abrirResumoSemanal(${homeOffset})" title="resumo da semana em imagem ou mensagem de WhatsApp">Imagem / WhatsApp</button>`}</div></div>
    <div class="home-kpis">${kpi('Furos perfilados', d.cur.perf, d.ant.perf, '#1f8a4c')}${kpi('Furos topografados', d.cur.topo, d.ant.topo, '#1f63b0')}${kpi('Furos azimutados', d.cur.az, d.ant.az, '#8a5cc2')}${kpi('Leques tratados', d.cur.trat, d.ant.trat, '#0f7d78')}${kpi('Metros tratados', d.cur.metros, d.ant.metros, '#e8441a', 'm')}
      <div class="home-kpi" style="--c:#7a7f8c"><span>Metros tratados no mês</span><b>${fmtHM(d.metrosMes)}<small> m</small></b><small class="home-var neutro">${d.tratMes} ${d.tratMes === 1 ? 'leque' : 'leques'} no mês</small></div></div>
    <div class="home-grade">
      <section class="home-card"><h3>Dia a dia</h3><div class="home-tab-rolagem"><table class="home-dias"><thead><tr><th></th><th class="n" title="Furos perfilados">Perf.</th><th class="n" title="Furos topografados">Topo</th><th class="n" title="Furos azimutados">Azim.</th><th class="n" title="Leques tratados">Trat.</th></tr></thead><tbody>${linhasDia}</tbody></table></div></section>
      <section class="home-card"><h3>O que fazer agora</h3>${acoes.length ? `<ul class="home-acoes">${acoes.map(a=>`<li class="${a.t}"><span class="ic">${a.icone}</span><span class="tx">${a.txt}</span>${a.ir ? `<button type="button" class="ghost" onclick="${a.ir}">${a.rot}</button>` : ''}</li>`).join('')}</ul>` : '<div class="trat-vazio">Nada pendente agora. 👏</div>'}
        ${previsao ? `<h4>Ritmo e previsão</h4><ul class="home-prev">${previsao}</ul>` : ''}</section></div>
    ${htmlLequesEmAndamentoHome()}
    ${htmlUltimasAlteracoes()}
    <section class="home-card"><h3>Fila entre as etapas <small>furos úteis (sem obstruídos)</small></h3>
      <div class="home-pipe" role="img" aria-label="Distribuição dos furos entre as etapas">${seg(p.azFeito, '#8a5cc2', 'azimutados')}${seg(p.esperaAz, '#1f63b0', 'esperando azimute')}${seg(p.esperaTopo, '#1f8a4c', 'esperando topografia')}${seg(p.semPerf, '#d6d9e2', 'sem perfilagem')}</div>
      <div class="home-pipe-leg"><span><i style="background:#8a5cc2"></i>Azimutados <b>${p.azFeito}</b></span><span><i style="background:#1f63b0"></i>Esperando azimute <b>${p.esperaAz}</b></span><span><i style="background:#1f8a4c"></i>Perfilados esperando topografia <b>${p.esperaTopo}</b></span><span><i style="background:#d6d9e2"></i>Ainda sem perfilagem <b>${p.semPerf}</b></span></div></section>
    <section class="home-card"><h3>Realces</h3>${tabelaRealces ? `<div class="home-tab-rolagem"><table class="home-realces"><thead><tr><th>Realce</th><th class="n">Perf.</th><th class="n">Topo</th><th class="n">Azim.</th><th class="n">Tratados</th><th class="n">Semana</th><th class="n">Arquivos</th></tr></thead><tbody>${tabelaRealces}</tbody></table></div>` : '<div class="trat-vazio">Nenhum realce com leques ainda.</div>'}</section>`;
}

// ---------- Leques em andamento: próxima ação útil para a equipe (por leque, não só contagem) ----------
// F01, F02, F03, F05 -> "F01–F03, F05" (faixas seguidas ficam curtas, mesmo com 24 furos)
function faixasFuros(lista){
  const ns = lista.map(f=> Number(f.numero)).filter(n=> !isNaN(n)).sort((a, b)=> a - b);
  const p = n=> 'F' + String(n).padStart(2, '0'), runs = [];
  ns.forEach(n=>{ const u = runs[runs.length - 1]; if(u && n === u[1] + 1) u[1] = n; else if(!u || n !== u[1]) runs.push([n, n]); });
  const t = runs.map(r=> r[0] === r[1] ? p(r[0]) : r[1] - r[0] === 1 ? p(r[0]) + ', ' + p(r[1]) : p(r[0]) + '–' + p(r[1]));
  return t.length > 5 ? t.slice(0, 5).join(', ') + ' +' + (t.length - 5) : t.join(', ');
}
function lequesEmAndamentoHome(){
  const escopo = aneisNoEscopoAtual().filter(a=> !a.detonado), ids = new Set(escopo.map(a=>a.id));
  const furos = checklistFurosNoEscopoAtual(), out = [];
  const num = f => String(f.numero == null ? '?' : f.numero);
  const nomes = l => faixasFuros(l);
  checklistLeques.filter(c=> ids.has(c.anelId) && !c.tratado).forEach(c=>{
    const u = furos.filter(f=> f.checklistLequeId === c.id && !f.obstruido); if(!u.length) return;
    const topoSemPerf = u.filter(f=> f.topografado && !f.perfilado), perfSemTopo = u.filter(f=> f.perfilado && !f.topografado);
    const semAz = u.filter(f=> f.topografado && !furoTemAzimute(f));
    const iniciou = u.some(f=> f.perfilado || f.topografado);
    if(!iniciou) return;
    const acoes = [];
    if(topoSemPerf.length) acoes.push({ k:'perf', verbo:'Falta perfilar', qtd:topoSemPerf.length, furos:nomes(topoSemPerf), txt:`perfilar ${nomes(topoSemPerf)}`, sub:(topoSemPerf.length > 1 ? 'topografados, sem perfilagem' : 'topografado, sem perfilagem') });
    if(perfSemTopo.length) acoes.push({ k:'topo', verbo:'Falta topografar', qtd:perfSemTopo.length, furos:nomes(perfSemTopo), txt:`topografar ${nomes(perfSemTopo)}`, sub:(perfSemTopo.length > 1 ? 'perfilados, sem topografia' : 'perfilado, sem topografia') });
    if(semAz.length) acoes.push({ k:'az', verbo:'Falta azimute', qtd:semAz.length, furos:nomes(semAz), txt:`azimutar ${nomes(semAz)}`, sub:(semAz.length > 1 ? 'topografados, sem azimute' : 'topografado, sem azimute') });
    if(!acoes.length) return;
    const a = escopo.find(x=> x.id === c.anelId);
    out.push({ c, a, acoes, prio: topoSemPerf.length ? 0 : perfSemTopo.length ? 1 : 2, feitos: u.filter(f=> f.perfilado && f.topografado).length, n: u.length });
  });
  out.sort((x, y)=> x.prio - y.prio || x.a.nome.localeCompare(y.a.nome) || Number(x.c.numero) - Number(y.c.numero));
  return out;
}
// Agrupa por realce (ordem alfabética); dentro de cada um, os mais travados primeiro.
function lequesEmAndamentoPorRealce(){
  const m = new Map();
  lequesEmAndamentoHome().forEach(i=>{ if(!m.has(i.a.id)) m.set(i.a.id, { a:i.a, itens:[] }); m.get(i.a.id).itens.push(i); });
  return [...m.values()].sort((x, y)=> x.a.nome.localeCompare(y.a.nome, 'pt-BR', { numeric:true }));
}
function htmlLequesEmAndamentoHome(){
  const grupos = lequesEmAndamentoPorRealce(), e2 = escHtml;
  const card = i=> `<li class="la-${i.acoes[0].k}" onclick="irParaRealceHome('${i.a.id}','checklist')" tabindex="0" onkeydown="if(event.key==='Enter'){ this.click(); }">
      <div class="la-cab"><b>${e2(codigoLequeCk(i.c))}</b><small>${i.n} ${i.n === 1 ? 'furo' : 'furos'} · ${i.feitos} completo${i.feitos === 1 ? '' : 's'}</small></div>
      ${i.acoes.map(x=> `<div class="la-ac la-ac-${x.k}"><span class="la-tag">${x.verbo}</span><span class="la-corpo"><b>${x.qtd} ${x.qtd === 1 ? 'furo' : 'furos'}</b> · ${e2(x.furos)}${x.sub ? `<small>${x.sub}</small>` : ''}</span></div>`).join('')}</li>`;
  const resumoG = g=>{ const c = { perf:0, topo:0, az:0 }; g.itens.forEach(i=> i.acoes.forEach(x=>{ c[x.k]++; }));
    return [c.perf ? `<span class="la-chip la-chip-perf">${c.perf} falta${c.perf > 1 ? 'm' : ''} perfilar</span>` : '', c.topo ? `<span class="la-chip la-chip-topo">${c.topo} falta${c.topo > 1 ? 'm' : ''} topografar</span>` : '', c.az ? `<span class="la-chip la-chip-az">${c.az} falta${c.az > 1 ? 'm' : ''} azimute</span>` : ''].join(''); };
  const blocos = grupos.map(g=> `<details class="la-realce" open><summary><span class="la-rnome">${e2(g.a.nome)}</span><span class="la-rqtd">${g.itens.length} ${g.itens.length === 1 ? 'leque' : 'leques'}</span><span class="la-chips">${resumoG(g)}</span></summary><ul class="la-lista">${g.itens.map(card).join('')}</ul></details>`).join('');
  const pdf = grupos.length ? `<button type="button" class="steel la-wpp" onclick="enviarLequesEmAndamentoWhatsApp()" title="envia este andamento como texto no WhatsApp (não usa memória do aparelho)">💬 WhatsApp</button><button type="button" class="ghost la-pdf" onclick="exportarLequesEmAndamentoPDF()" title="PDF com as próximas ações, separado por realce">⬇ PDF</button>` : '';
  return `<section class="home-card" id="home-andamento"><div class="la-head"><h3>Leques em andamento <small>próxima ação útil, por realce</small></h3>${pdf}</div>${blocos || '<div class="hint">Nenhum leque parado no meio do caminho. 👍</div>'}</section>`;
}
// Texto para o grupo (WhatsApp): sem acentos, como os outros boletins.
function montarLequesEmAndamentoWhatsApp(){
  const grupos = lequesEmAndamentoPorRealce(), d = new Date();
  const dd = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
  let o = `📋 *LEQUES EM ANDAMENTO* - ${dd}\nProxima acao util por leque\n`;
  grupos.forEach(g=>{
    o += `\n*${g.a.nome}* (${g.itens.length} ${g.itens.length === 1 ? 'leque' : 'leques'})\n`;
    g.itens.forEach(i=>{ o += `${codigoLequeCk(i.c)}: ` + i.acoes.map(x=> `${x.verbo.toLowerCase()} em ${x.qtd} ${x.qtd === 1 ? 'furo' : 'furos'} (${x.furos}) - ${x.sub}`).join(' | ') + '\n'; });
  });
  return semAcento(o).replace(/[–]/g, '-').trim();
}
function enviarLequesEmAndamentoWhatsApp(){
  if(!lequesEmAndamentoPorRealce().length){ showToast('Nenhum leque em andamento.'); return; }
  enviarWhatsApp(montarLequesEmAndamentoWhatsApp());
}
async function exportarLequesEmAndamentoPDF(){
  if(!window.jspdf){ showToast('Biblioteca de PDF ainda carregando, tente novamente em 1s.'); return; }
  const grupos = lequesEmAndamentoPorRealce(); if(!grupos.length){ showToast('Nenhum leque em andamento.'); return; }
  const doc = new window.jspdf.jsPDF();
  let y = await desenharCabecalhoTurnoPDF(doc, { titulo:'LEQUES EM ANDAMENTO' });
  doc.setFontSize(9.5); doc.setFont(undefined, 'normal'); doc.setTextColor(90);
  doc.text(`Próxima ação útil por leque · posição em ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' })}`, 15, y); doc.setTextColor(0); y += 8;
  const COR = { perf:[31,138,76], topo:[31,99,176], az:[138,92,194] };
  const pagina = (need)=>{ if(y + need > 284){ doc.addPage(); y = 20; return true; } return false; };
  grupos.forEach(g=>{
    pagina(26);
    doc.setFillColor(235,235,242); doc.rect(15, y - 5, 180, 7.5, 'F');
    doc.setFontSize(11); doc.setFont(undefined, 'bold'); doc.setTextColor(0); doc.text(g.a.nome, 17, y);
    doc.setFontSize(9); doc.setFont(undefined, 'normal'); doc.setTextColor(90); doc.text(`${g.itens.length} ${g.itens.length === 1 ? 'leque' : 'leques'}`, 193, y, { align:'right' }); doc.setTextColor(0); y += 8;
    g.itens.forEach(i=>{
      const linhas = [];
      i.acoes.forEach(x=> doc.splitTextToSize(`${x.verbo} ${x.qtd} ${x.qtd === 1 ? 'furo' : 'furos'}: ${x.furos}${x.sub ? ' (' + x.sub + ')' : ''}`, 128).forEach((t, k)=> linhas.push({ t, cor:COR[x.k], ini:k === 0 })));
      pagina(linhas.length * 4.8 + 3);
      doc.setFontSize(10); doc.setFont(undefined, 'bold'); doc.text(codigoLequeCk(i.c), 17, y);
      doc.setFont(undefined, 'normal'); doc.setFontSize(8.5); doc.setTextColor(90); doc.text(`${i.n} furos`, 47, y); doc.setTextColor(0);
      doc.setFontSize(9.5);
      linhas.forEach(l=>{ if(l.ini){ doc.setFillColor(...l.cor); doc.rect(70, y - 2.6, 2.6, 2.6, 'F'); } doc.text(l.t, 75, y); y += 4.8; });
      doc.setDrawColor(225); doc.line(15, y - 2.2, 195, y - 2.2); y += 1.4;
    });
    y += 3;
  });
  adicionarMarcaDaguaPDF(doc); adicionarNumeracaoPaginas(doc);
  await baixarOuCompartilharPDF(doc, `leques-em-andamento_${dataISOLocal(new Date())}.pdf`, true);
  showToast('PDF de leques em andamento gerado.', { tipo:'ok' });
}

// ---------- Últimas alterações: o que foi feito no sistema e por quem (vem dos dados já carregados; sem rede) ----------
let homeAltTodas = false;
function eventosUltimasAlteracoes(){
  const ev = [], ms = v => { const t = v ? new Date(v).getTime() : NaN; return isNaN(t) ? 0 : t; };
  const ok = (t, q) => t > 0 && q;
  const lq = id => checklistLeques.find(c=> c.id === id);
  const alvoLeque = id => { const c = lq(id); if(!c) return 'leque'; const a = aneis.find(x=> x.id === c.anelId); return (a ? a.nome + ' · ' : '') + codigoLequeCk(c); };
  (checklistFuros || []).forEach(f=>{
    const k = f.checklistLequeId;
    if(f.perfilado && ok(ms(f.perfiladoEm), f.perfiladoPor)) ev.push({ t:ms(f.perfiladoEm), q:f.perfiladoPor, tipo:'perf', k, n:1 });
    if(f.topografado && ok(ms(f.topografadoEm), f.topografadoPor)) ev.push({ t:ms(f.topografadoEm), q:f.topografadoPor, tipo:'topo', k, n:1 });
    if(f.obstruido && ok(ms(f.obstruidoEm), f.obstruidoPor)) ev.push({ t:ms(f.obstruidoEm), q:f.obstruidoPor, tipo:'obst', k, n:1 });
  });
  (checklistLeques || []).forEach(c=>{ if(c.tratado && ok(ms(c.tratadoEm), c.tratadoPor)) ev.push({ t:ms(c.tratadoEm), q:c.tratadoPor, tipo:'trat', k:c.id, n:1 }); });
  (aneis || []).forEach(a=>{ if(a.detonado && ok(ms(a.detonadoEm), a.detonadoPor)) ev.push({ t:ms(a.detonadoEm), q:a.detonadoPor, tipo:'det', txt:a.nome, n:1 }); });
  (typeof tratativaEnvios !== 'undefined' ? tratativaEnvios : []).forEach(e=>{ if(ok(ms(e.ts), e.criadoPor)) ev.push({ t:ms(e.ts), q:e.criadoPor, tipo:'env', txt:e.anelRotulo || e.leques || '', n:1 }); });
  (typeof tratamentosManuais !== 'undefined' ? tratamentosManuais : []).forEach(m=>{ if(ok(ms(m.ts), m.criadoPor)) ev.push({ t:ms(m.ts), q:m.criadoPor, tipo:'man', txt:m.realce || m.leque || '', n:1 }); });
  ev.sort((a, b)=> b.t - a.t);
  // junta marcações seguidas da mesma pessoa, no mesmo tipo e leque (janela de 30 min)
  const out = [];
  ev.forEach(e=>{
    const u = out.find(o=> o.tipo === e.tipo && o.q === e.q && o.k === e.k && o.txt === e.txt && ['perf','topo','obst'].includes(e.tipo) && o.tMin - e.t < 30 * 60000);
    if(u){ u.n += e.n; u.tMin = e.t; } else out.push(Object.assign({ tMin:e.t }, e));
  });
  return { itens:out, alvoLeque };
}
function htmlUltimasAlteracoes(){
  const { itens, alvoLeque } = eventosUltimasAlteracoes(), e2 = escHtml;
  const verbo = { perf:['🟩', n=> n === 1 ? 'perfilou 1 furo' : `perfilou ${n} furos`], topo:['🟦', n=> n === 1 ? 'topografou 1 furo' : `topografou ${n} furos`], obst:['⛔', n=> n === 1 ? 'marcou 1 furo obstruído' : `marcou ${n} furos obstruídos`], trat:['✅', ()=> 'tratou o leque'], det:['💥', ()=> 'marcou como detonado'], env:['📤', ()=> 'registrou um envio'], man:['✍️', ()=> 'registrou tratamento manual'] };
  const hoje = dataISOLocal(new Date()), ontem = dataISOLocal(new Date(Date.now() - 864e5));
  const quando = t=>{ const d = new Date(t), dia = dataISOLocal(d), hm = d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' }); return (dia === hoje ? 'hoje' : dia === ontem ? 'ontem' : d.toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit' })) + ' ' + hm; };
  const vis = homeAltTodas ? itens.slice(0, 60) : itens.slice(0, 10);
  const li = vis.map(i=>{
    const v = verbo[i.tipo], alvo = i.k ? alvoLeque(i.k) : i.txt;
    return `<li><span class="ua-ic" aria-hidden="true">${v[0]}</span><span class="ua-tx"><b>${e2(i.q)}</b> ${v[1](i.n)}${alvo ? ' · ' + e2(alvo) : ''}</span><span class="ua-qd">${quando(i.t)}</span></li>`;
  }).join('');
  const mais = itens.length > 10 ? `<button type="button" class="ghost ua-mais" onclick="homeAltTodas=!homeAltTodas;renderHome()">${homeAltTodas ? 'Mostrar só as últimas' : 'Ver mais (' + Math.min(itens.length, 60) + ')'}</button>` : '';
  return `<section class="home-card" id="home-ultimas"><h3>Últimas alterações <small>quem fez o quê</small></h3>${li ? `<ul class="ua-lista">${li}</ul>${mais}` : '<div class="hint">Ainda não há marcações com autor registradas.</div>'}</section>`;
}
function homeTrocarModo(m){ if(homeModo === m) return; homeModo = m; homeOffset = 0; renderHome(); }
function homeSemana(n){ homeOffset = n === 0 ? 0 : Math.min(0, homeOffset + n); renderHome(); }
aoRenderizarTudo(renderHome);
aoRenderizarChecklist(renderHome);
(function(){ const orig = window.mostrarView; if(typeof orig !== 'function') return; window.mostrarView = function(v){ const r = orig.apply(this, arguments); if(v === 'home'){ try{ renderHome(); }catch(e){ console.error(e); } } return r; }; })();

// PDF do fechamento da semana: números, dia a dia, realces, leques tratados e pendências.
async function exportarFechamentoSemanalPDF(offset){
  if(!window.jspdf){ showToast('Biblioteca de PDF ainda carregando, tente novamente em 1s.'); return; }
  const d = dadosHomeInicio(offset === undefined ? homeOffset : offset), p = d.pipe, mensal = d.mensal, per = mensal ? 'mês' : 'semana';
  const doc = new window.jspdf.jsPDF();
  let y = await desenharCabecalhoTurnoPDF(doc, { titulo: mensal ? 'FECHAMENTO MENSAL' : 'FECHAMENTO SEMANAL' });
  const novaPagina = ()=>{ doc.addPage(); y = 20; };
  const garantir = h=>{ if(y + h > 282) novaPagina(); };
  const titulo = t=>{ garantir(14); doc.setFontSize(12); doc.setFont(undefined,'bold'); doc.setTextColor(0); doc.text(t, 15, y); doc.setDrawColor(200); doc.line(15, y + 1.8, 195, y + 1.8); y += 8; };
  doc.setFontSize(13); doc.setFont(undefined,'bold'); doc.text(mensal ? `${MESES_HOME[d.ini.getMonth()].replace(/^./, c=>c.toUpperCase())} de ${d.ini.getFullYear()} (${ddmmHome(d.ini)} a ${ddmmHome(d.fim)})` : `Semana de ${ddmmHome(d.ini)} a ${ddmmHome(d.fim)}/${d.fim.getFullYear()}`, 15, y); y += 9;
  // 1) números
  const sv = (a, b)=>{ const v = varHome(a, b); return v === null ? 'sem base' : v === 0 ? (mensal ? '= mês passado' : '= sem. passada') : (v > 0 ? '+' : '') + v + '%'; };
  const cards = [['Perfilados', d.cur.perf, d.ant.perf, [31,138,76]], ['Topografados', d.cur.topo, d.ant.topo, [31,99,176]], ['Azimutados', d.cur.az, d.ant.az, [138,92,194]], ['Leques tratados', d.cur.trat, d.ant.trat, [15,125,120]], ['Metros tratados', d.cur.metros, d.ant.metros, [232,68,26]]];
  const w = 34, gap = 2.5;
  cards.forEach(([rot, v, a, cor], i)=>{ const x = 15 + i * (w + gap);
    doc.setDrawColor(215); doc.setFillColor(250,250,252); doc.roundedRect(x, y, w, 21, 2, 2, 'FD'); doc.setFillColor(...cor); doc.rect(x, y, w, 1.6, 'F');
    doc.setFontSize(8); doc.setFont(undefined,'bold'); doc.setTextColor(110); doc.text(rot.toUpperCase(), x + 3, y + 6.5);
    doc.setFontSize(15); doc.setTextColor(...cor); doc.text(rot === 'Metros tratados' ? fmtHM(v) : String(v), x + 3, y + 14);
    doc.setFontSize(7.5); doc.setFont(undefined,'normal'); doc.setTextColor(100); doc.text(sv(v, a) + (v || a ? '' : ''), x + 3, y + 18.5); });
  doc.setTextColor(0); y += 26;
  doc.setFontSize(9); doc.setTextColor(90); doc.text(`Metros tratados no mês: ${fmtHM(d.metrosMes)} m  ·  ${d.tratMes} ${d.tratMes === 1 ? 'leque' : 'leques'}`, 15, y); doc.setTextColor(0); y += 8;
  // 2) dia a dia (só no fechamento semanal; no mensal é uma lista longa e quase toda zerada)
  if(!mensal){
  titulo('Dia a dia');
  const col = [15, 62, 100, 138, 176];
  doc.setFillColor(235,235,242); doc.rect(15, y - 4.5, 180, 6.5, 'F'); doc.setFontSize(9.5); doc.setFont(undefined,'bold');
  doc.text('Dia', 17, y); ['Perf.','Topo','Azim.','Trat.'].forEach((t, i)=> doc.text(t, col[i + 1] + 18, y, { align:'right' })); y += 6;
  d.dias.forEach((x, i)=>{ garantir(7); if(i % 2){ doc.setFillColor(248,248,251); doc.rect(15, y - 4, 180, 5.4, 'F'); }
    doc.setFont(undefined, 'normal'); doc.setTextColor(0); doc.text(`${x.nome} ${x.dd}`, 17, y);
    if(x.folga && !x.perf && !x.topo && !x.az && !x.trat){ doc.setTextColor(130); doc.text('folga', col[1] + 18, y, { align:'right' }); }
    else [x.perf, x.topo, x.az, x.trat].forEach((v, k)=> doc.text(String(v), col[k + 1] + 18, y, { align:'right' }));
    doc.setTextColor(0); y += 5.4; });
  doc.setFont(undefined,'bold'); doc.setDrawColor(150); doc.line(15, y - 3.6, 195, y - 3.6); doc.text('Total', 17, y);
  [d.cur.perf, d.cur.topo, d.cur.az, d.cur.trat].forEach((v, k)=> doc.text(String(v), col[k + 1] + 18, y, { align:'right' })); y += 10;
  }
  // 3) realces
  titulo('Realces');
  doc.setFillColor(235,235,242); doc.rect(15, y - 4.5, 180, 6.5, 'F'); doc.setFontSize(9); doc.setFont(undefined,'bold');
  doc.text('Realce', 17, y); doc.text('Perf.', 96, y, { align:'right' }); doc.text('Topo', 114, y, { align:'right' }); doc.text('Azim.', 132, y, { align:'right' }); doc.text('Tratados', 160, y, { align:'right' }); doc.text(mensal ? 'Mês' : 'Semana', 177, y, { align:'right' }); doc.text('Arq.', 192, y, { align:'right' }); y += 6;
  const pc = (v, n)=> n ? Math.round(v / n * 100) : 0;
  d.porRealce.forEach(r=>{ garantir(8); doc.setFont(undefined,'bold'); doc.setFontSize(9.5); doc.setTextColor(0); doc.text(String(r.a.nome), 17, y);
    doc.setFont(undefined,'normal'); doc.text(pc(r.perf, r.nU) + '%', 96, y, { align:'right' }); doc.text(pc(r.topo, r.nU) + '%', 114, y, { align:'right' }); doc.text(pc(r.az, r.nU) + '%', 132, y, { align:'right' });
    doc.text(`${r.trat}/${r.n}${r.prontos ? ' (+' + r.prontos + ' prontos)' : ''}`, 160, y, { align:'right' }); doc.text(String(r.semana), 177, y, { align:'right' });
    doc.setTextColor(...(r.completo || r.a.arquivosOk ? [31,138,76] : [178,53,17])); doc.text(r.completo ? '—' : r.a.arquivosOk ? 'sim' : 'não', 192, y, { align:'right' }); doc.setTextColor(0);
    doc.setFillColor(232,232,238); doc.rect(17, y + 1.2, 78, 1.6, 'F'); doc.setFillColor(15,125,120); doc.rect(17, y + 1.2, 78 * (r.n ? r.trat / r.n : 0), 1.6, 'F'); y += 7.2; });
  y += 4;
  // 4) tratados na semana
  titulo(`Leques tratados ${mensal ? 'no mês' : 'na semana'} (${d.tratadosSemana.length})`);
  if(!d.tratadosSemana.length){ doc.setFontSize(10); doc.setFont(undefined,'normal'); doc.setTextColor(110); doc.text(mensal ? 'Nenhum leque tratado neste mês.' : 'Nenhum leque tratado nesta semana.', 17, y); doc.setTextColor(0); y += 8; }
  else {
    doc.setFillColor(235,235,242); doc.rect(15, y - 4.5, 180, 6.5, 'F'); doc.setFontSize(9.5); doc.setFont(undefined,'bold'); doc.text('Data', 17, y); doc.text('Realce', 40, y); doc.text('Leque', 120, y); doc.text('Metros', 190, y, { align:'right' }); y += 6; doc.setFont(undefined,'normal');
    d.tratadosSemana.forEach(t=>{ garantir(6); doc.text(t.iso.slice(8,10) + '/' + t.iso.slice(5,7), 17, y); doc.text(String(t.realce), 40, y); doc.text(String(t.codigo), 120, y); doc.text(fmtHM(t.metros), 190, y, { align:'right' }); y += 5.2; });
    doc.setFont(undefined,'bold'); doc.setDrawColor(150); doc.line(15, y - 3.6, 195, y - 3.6); doc.text(`Total (${d.tratadosSemana.length})`, 17, y); doc.text(fmtHM(d.cur.metros), 190, y, { align:'right' }); y += 10;
  }
  // 5) pendências
  titulo(mensal ? 'Pendências para o próximo mês' : 'Pendências para a próxima semana');
  const itens = [];
  if(d.prontos) itens.push(`${d.prontos} ${d.prontos === 1 ? 'leque pronto' : 'leques prontos'} para tratar${d.prontosSemAz ? ` (${d.prontosSemAz} ainda sem azimute completo)` : ''}`);
  if(p.esperaTopo) itens.push(`${p.esperaTopo} furos perfilados esperando topografia`);
  if(p.esperaAz) itens.push(`${p.esperaAz} furos topografados esperando azimute`);
  if(p.semPerf) itens.push(`${p.semPerf} furos ainda sem perfilagem`);
  if(d.semArquivos.length) itens.push('Arquivos do realce não recebidos: ' + d.semArquivos.join(', '));
  d.porRealce.filter(r=> !r.completo && r.parado !== null && r.parado >= 3).forEach(r=> itens.push(`${r.a.nome} sem movimento há ${r.parado} dias`));
  if(p.obst) itens.push(`${p.obst} ${p.obst === 1 ? 'furo obstruído' : 'furos obstruídos'}`);
  doc.setFontSize(10); doc.setFont(undefined,'normal');
  if(!itens.length) { doc.text('Nada pendente.', 17, y); y += 6; }
  itens.forEach(t=>{ const ls = doc.splitTextToSize(t, 172); garantir(ls.length * 5 + 2); doc.setFillColor(15,125,120); doc.circle(18, y - 1.2, 0.9, 'F'); doc.text(ls, 22, y); y += ls.length * 5 + 1.5; });
  adicionarMarcaDaguaPDF(doc); adicionarNumeracaoPaginas(doc);
  await baixarOuCompartilharPDF(doc, mensal ? `fechamento_mensal_${d.iniISO.slice(0,7)}.pdf` : `fechamento_semanal_${d.iniISO}.pdf`, true);
  showToast(mensal ? 'Fechamento mensal em PDF gerado.' : 'Fechamento semanal em PDF gerado.', { tipo:'ok' });
}
