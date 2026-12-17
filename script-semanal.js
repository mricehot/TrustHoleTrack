// ---------- Resumo semanal (sábado) ----------
// Fecha a semana (segunda a domingo; domingo é folga) com tudo de produtividade: totais, comparação com a semana
// passada, dia a dia e cada equipe (meta, melhor dia, dias trabalhados). Sai como IMAGEM e como MENSAGEM de WhatsApp.
let resumoSemOffset = 0;
const HACHURA_RS = 'url(data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8'><rect width='8' height='8' fill='#ffe1d9'/><path d='M-2,2 L2,-2 M0,8 L8,0 M6,10 L10,6' stroke='#ffb4a2' stroke-width='3'/></svg>") + ')'; // projeção listrada (funciona no html2canvas)
const hachuraPngRS = (w, h) => { try { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#ffe1d9'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffb4a2'; x.lineWidth = 3.5; x.beginPath(); for (let k = -h; k < w + h; k += 8) { x.moveTo(k, h); x.lineTo(k + h, 0); } x.stroke(); return c.toDataURL('image/png'); } catch (e) { return ''; } };
const hachuraSvgRS = (w, h, st) => `<img alt="" src="${hachuraPngRS(w || 900, h)}" style="display:block;height:${h}px;width:${w ? w + 'px' : 'auto'};max-width:none;object-fit:none;object-position:left top;${st || ''}">`;
const COR_EQUIPES_RS = ['#2f6690', '#7b6fb0', '#2a9d9a', '#c9962b', '#b0587a', '#7d8aa3']; // paleta do resumo: tons frios e suaves, sem competir com o vermelho do realizado nem o verde dos ganhos
const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const semAcentoRS = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '');
const numRS = n => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '');
const ddmmRS = d => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
const varRS = (atual, ant) => !ant ? (atual ? null : 0) : Math.round((atual - ant) / ant * 100);


// Realces e leques: andamento geral e o que mudou na semana. Mesma base do checklist.
function calcularRealcesSemana(iniISO, fimISO){
  const naSemana = iso => { if(!iso) return false; const c = chaveDia(iso); return c >= iniISO && c <= fimISO; };
  const out = [];
  aneisNoEscopoAtual().forEach(a => {
    const leques = checklistLeques.filter(c => c.anelId === a.id).sort((x, y) => cmpNumero(x.numero, y.numero));
    if(!leques.length) return;
    const R = { nome: a.nome, nivel: a.nivel || '', orient: a.orientacao || '', leques: { total: leques.length, ok: 0, and: 0, obs: 0, ini: 0 }, furos: 0, perf: 0, topo: 0, obstr: 0, perfSem: 0, topoSem: 0,
      finalizados: [], andamento: [], naoIniciados: [], obstruidos: [], problemas: [] };
    leques.forEach(c => {
      const fs = checklistFurosDoLeque(c.id), est = estadoDoLeque(fs), cod = { tipo: c.tipo, numero: c.numero }, rotulo = (PREFIXO[c.tipo] || '') + c.numero;
      R.leques[est]++; R.furos += fs.filter(f => !f.obstruido).length; // obstruído fica fora: 100% = tudo que dava para fazer
      if(est === 'ok') R.okCods = (R.okCods || []).concat([cod]);
      fs.forEach(f => {
        if(f.obstruido){ R.obstr++; } else { if(f.perfilado) R.perf++; if(f.topografado) R.topo++; }
        if(f.perfilado && naSemana(f.perfiladoEm)) R.perfSem++;
        if(f.topografado && naSemana(f.topografadoEm)) R.topoSem++;
      });
      const pendPerf = fs.filter(f => !f.obstruido && !f.perfilado).length, pendTopo = fs.filter(f => !f.obstruido && !f.topografado).length;
      const obstrN = fs.filter(f => f.obstruido).length;
      if(obstrN) R.obstruidos.push(`${rotulo} (${obstrN})`);
      const obsF = fs.filter(f => f.obstruido), notasF = fs.filter(f => f.observacao && !f.obstruido);
      if(obsF.length || notasF.length || (c.observacao && String(c.observacao).trim())){
        R.problemas.push({ rotulo, total: fs.length, alto: obstrucaoAlta(obsF.length, fs.length), obsLeque: String(c.observacao || '').trim(),
          obstruidos: obsF.map(f => ({ n: f.numero, motivo: f.obstruidoMotivo || '', por: f.obstruidoPor || '', eq: (typeof nomeDaEquipeId === 'function' && typeof equipeObsEfetivaId === 'function') ? (nomeDaEquipeId(equipeObsEfetivaId(f)) || '') : '', nota: f.observacao || '', foto: !!f.fotoUrl })),
          notas: notasF.map(f => ({ n: f.numero, texto: f.observacao, foto: !!f.fotoUrl })) });
      }
      if(est === 'ok'){
        // finalizado nesta semana = a última marcação que o fechou caiu dentro dela
        const ult = fs.reduce((m, f) => { const t = Math.max(f.perfiladoEm ? +new Date(f.perfiladoEm) : 0, f.topografadoEm ? +new Date(f.topografadoEm) : 0); return t > m ? t : m; }, 0);
        if(ult && naSemana(new Date(ult).toISOString())) R.finalizados.push(cod);
      }else if(est === 'ini'){ R.naoIniciados.push(cod); }
      else R.andamento.push({ cod, rotulo, total: fs.length, perf: fs.filter(f => f.perfilado).length, topo: fs.filter(f => f.topografado).length, pendPerf, pendTopo, obstr: obstrN, alto: est === 'obs' });
    });
    // só entra o realce que teve movimento na semana ou que ainda tem pendência
    if(R.perfSem || R.topoSem || R.finalizados.length || R.andamento.length || R.naoIniciados.length || R.problemas.length) out.push(R);
  });
  return out;
}

// Mês até o sábado da semana (ou até hoje, se a semana ainda não acabou): acumulado, ritmo, projeção e tendência de 4 semanas.
function calcularMesSemana(ini, lista, efet){
  const sab = new Date(ini); sab.setDate(sab.getDate() + 5);
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const corte = sab > hoje ? hoje : sab;
  const iniMes = new Date(sab.getFullYear(), sab.getMonth(), 1), fimMes = new Date(sab.getFullYear(), sab.getMonth() + 1, 0);
  const util = d => d.getDay() !== 0; // domingo é folga; feriados não são descontados
  let diasMes = 0, passados = 0;
  for(let d = new Date(iniMes); d <= fimMes; d.setDate(d.getDate() + 1)){ if(util(d)){ diasMes++; if(d <= corte) passados++; } }
  const restantes = Math.max(0, diasMes - passados);
  const a = dataISOLocal(iniMes), b = dataISOLocal(corte);
  const porEq = lista.map(e => {
    const pr = producaoEquipe(e.id, a, b, efet), m = pr.metros, p = pr.pontosExatos;
    const meta = e.metaMensal > 0 ? e.metaMensal : (e.metaSemanal > 0 ? arred2(e.metaSemanal * diasMes / 6) : 0);
    return { nome: e.nome, metros: arred2(m), pontos: Math.round(p), meta };
  }).sort((x, y) => y.metros - x.metros);
  const acum = arred2(porEq.reduce((t, e) => t + e.metros, 0)), pontos = porEq.reduce((t, e) => t + e.pontos, 0);
  const meta = arred2(porEq.reduce((t, e) => t + e.meta, 0));
  const ritmo = passados ? acum / passados : 0;
  const proj = acum + ritmo * restantes;
  const semanaMeta = lista.reduce((t, e) => t + (e.metaSemanal > 0 ? e.metaSemanal : (e.metaMensal > 0 ? e.metaMensal * 6 / diasMes : 0)), 0);
  const semanas = [];
  for(let k = 3; k >= 0; k--){
    const i0 = new Date(ini); i0.setDate(i0.getDate() - 7 * k); const i1 = new Date(i0); i1.setDate(i1.getDate() + 6);
    semanas.push({ rotulo: ddmmRS(i0), metros: metrosNoIntervalo(efet, dataISOLocal(i0), dataISOLocal(i1)), atual: k === 0 });
  }
  const mediaSem = semanas.reduce((t, w) => t + w.metros, 0) / 4;
  return { nome: iniMes.toLocaleDateString('pt-BR', { month: 'long' }), fimMes, corte, diasMes, passados, restantes, acum, pontos, meta, ritmo, proj,
    pctAcum: meta ? Math.round(acum / meta * 100) : null, pctProj: meta ? Math.round(proj / meta * 100) : null,
    faltaProj: meta ? Math.max(0, arred2(meta - proj)) : null, necessario: meta && restantes ? Math.max(0, (meta - acum) / restantes) : null,
    porEq, semanas, semanaMeta, mediaSem, varMedia: varRS(semanas[3].metros, mediaSem) };
}

function calcularResumoSemanal(offset){
  const ini = inicioDaSemana(new Date()); ini.setDate(ini.getDate() + offset * 7);
  const fim = new Date(ini); fim.setDate(fim.getDate() + 6);
  const iniAnt = new Date(ini); iniAnt.setDate(iniAnt.getDate() - 7);
  const fimAnt = new Date(fim); fimAnt.setDate(fimAnt.getDate() - 7);
  const iniISO = dataISOLocal(ini), fimISO = dataISOLocal(fim), iniAntISO = dataISOLocal(iniAnt), fimAntISO = dataISOLocal(fimAnt);
  const lista = equipesDoProjeto();
  const ids = new Set(lista.map(e => e.id));
  const efet = lancamentosEfetivos().filter(l => ids.has(l.equipeId));
  const dias = [];
  for(let i = 0; i < 7; i++){
    const d = new Date(ini); d.setDate(d.getDate() + i);
    dias.push({ data: d, iso: dataISOLocal(d), nome: DIAS_CURTOS[d.getDay()], folga: d.getDay() === 0, metros: 0, pontos: 0, furosPerf: 0, furosTopo: 0, porEq: {} });
  }
  const equipesR = lista.map(e => {
    const cur = producaoEquipe(e.id, iniISO, fimISO, efet), ant = producaoEquipe(e.id, iniAntISO, fimAntISO, efet);
    Object.keys(cur.porDia).forEach(iso => {
      const d = dias.find(x => x.iso === iso); if(d){ d.metros += cur.porDia[iso].metros; d.pontos += cur.porDia[iso].pontos; d.porEq[e.id] = (d.porEq[e.id] || 0) + cur.porDia[iso].metros; }
    });
    const metros = cur.metros, pontos = cur.pontosExatos, antM = ant.metros, antP = ant.pontosExatos;
    const diasTrab = cur.diasTrab, melhor = cur.melhor;
    const meta = e.metaSemanal > 0 ? e.metaSemanal : 0;
    return { id: e.id, cor: COR_EQUIPES_RS[Math.max(0, lista.findIndex(x => x.id === e.id)) % 6], nome: e.nome, integrantes: e.integrantes, metros, pontos: Math.round(pontos), antM, antP: Math.round(antP),
      diasTrab: diasTrab.length, media: diasTrab.length ? arred2(metros / diasTrab.length) : 0, melhor, meta, pct: meta ? Math.round(metros / meta * 100) : null,
      varM: varRS(metros, antM), varP: varRS(Math.round(pontos), Math.round(antP)),
      porDia: dias.map(d => ({ nome: d.nome, data: d.data, folga: d.folga, metros: (cur.porDia[d.iso] || {}).metros || 0, pontos: Math.round((cur.porDia[d.iso] || {}).pontos || 0) })),
      furosAz: checklistFurosNoEscopoAtual().filter(f => f.azimuteOk && f.azimuteEm && !f.obstruido && f.equipeAzId === e.id && chaveDia(f.azimuteEm) >= iniISO && chaveDia(f.azimuteEm) <= fimISO).length,
      furosPerf: checklistFurosNoEscopoAtual().filter(f => f.perfilado && f.perfiladoEm && !f.obstruido && equipePerfEfetivaId(f) === e.id && chaveDia(f.perfiladoEm) >= iniISO && chaveDia(f.perfiladoEm) <= fimISO).length,
      furosTopo: checklistFurosNoEscopoAtual().filter(f => f.topografado && f.topografadoEm && !f.obstruido && equipeTopoEfetivaId(f) === e.id && chaveDia(f.topografadoEm) >= iniISO && chaveDia(f.topografadoEm) <= fimISO).length };
  }).sort((a, b) => b.metros - a.metros || b.pontos - a.pontos);
  const tot = equipesR.reduce((t, e) => ({ m: t.m + e.metros, p: t.p + e.pontos, am: t.am + e.antM, ap: t.ap + e.antP, meta: t.meta + e.meta }), { m: 0, p: 0, am: 0, ap: 0, meta: 0 });
  tot.m = arred2(tot.m);
  const diasTrabTotal = dias.filter(d => d.metros > 0 || d.pontos > 0).length;
  let melhorDia = null; dias.forEach(d => { if(d.metros > 0 && (!melhorDia || d.metros > melhorDia.metros)) melhorDia = d; });
  // Furos marcados no checklist dentro da semana (mesma base do infográfico).
  let furosPerf = 0, furosTopo = 0;
  checklistFurosNoEscopoAtual().forEach(f => {
    if(f.perfilado && f.perfiladoEm){ const c = chaveDia(f.perfiladoEm); if(c >= iniISO && c <= fimISO){ furosPerf++; const d = dias.find(x => x.iso === c); if(d) d.furosPerf++; } }
    if(f.topografado && f.topografadoEm){ const c = chaveDia(f.topografadoEm); if(c >= iniISO && c <= fimISO){ furosTopo++; const d = dias.find(x => x.iso === c); if(d) d.furosTopo++; } }
  });
  const semEq = { perf: 0, topo: 0, az: 0 };
  checklistFurosNoEscopoAtual().forEach(f => {
    if(f.obstruido) return;
    const naSem = iso => { if(!iso) return false; const c = chaveDia(iso); return c >= iniISO && c <= fimISO; };
    if(f.perfilado && naSem(f.perfiladoEm) && !equipePerfEfetivaId(f)) semEq.perf++;
    if(f.topografado && naSem(f.topografadoEm) && !equipeTopoEfetivaId(f)) semEq.topo++;
    if(f.azimuteOk && naSem(f.azimuteEm) && !f.equipeAzId) semEq.az++;
  });
  return { semEq, offset, ini, fim, iniISO, fimISO, equipes: equipesR, dias, tot, diasTrab: diasTrabTotal, melhorDia,
    mediaDia: diasTrabTotal ? arred2(tot.m / diasTrabTotal) : 0, varM: varRS(tot.m, tot.am), varP: varRS(Math.round(tot.p), Math.round(tot.ap)),
    pctMeta: tot.meta ? Math.round(tot.m / tot.meta * 100) : null, realces: calcularRealcesSemana(iniISO, fimISO), mes: calcularMesSemana(ini, lista, efet), furosPerf, furosTopo, projeto: configApp.projetoAtivo || '' };
}

const setaRS = v => v === null ? '(sem base na semana passada)' : v === 0 ? '(= semana passada)' : (v > 0 ? '▲ +' : '▼ ') + v + '% vs semana passada';

function montarResumoSemanalWhatsApp(offset){
  const r = calcularResumoSemanal(offset);
  const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  const quem = typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : '';
  let o = `📊 *RESUMO SEMANAL${r.offset === 0 ? ' (SEMANA ATUAL)' : ''}*\n${ddmmRS(r.ini)} a ${ddmmRS(r.fim)}${r.projeto ? ' - Projeto ' + semAcentoRS(r.projeto) : ''}\n`;
  if(!r.equipes.length) return o + '\nNenhuma equipe cadastrada neste projeto.';
  o += `\n*TOTAL DA SEMANA*\nPerfilagem: *${numRS(r.tot.m)} m* ${setaRS(r.varM)}`;
  if(r.pctMeta !== null) o += `\nMeta semanal: ${r.pctMeta}% (${numRS(r.tot.m)} de ${numRS(r.tot.meta)} m)`;
  o += `\nTopografia: *${plural(Math.round(r.tot.p), 'ponto', 'pontos')}* ${setaRS(r.varP)}`;
  o += `\nChecklist na semana: ${plural(r.furosPerf, 'furo perfilado', 'furos perfilados')} | ${plural(r.furosTopo, 'furo topografado', 'furos topografados')}`;
  o += `\nDias de producao: ${r.diasTrab}${r.diasTrab ? ' | media ' + numRS(r.mediaDia) + ' m/dia' : ''}`;
  if(r.melhorDia) o += `\nMelhor dia: ${semAcentoRS(r.melhorDia.nome)} ${ddmmRS(r.melhorDia.data)} - ${numRS(r.melhorDia.metros)} m`;
  if(r.mes && (r.mes.acum || r.mes.meta)){
    const m = r.mes;
    o += `\n\n*MES DE ${semAcentoRS(m.nome).toUpperCase()}* (ate ${ddmmRS(m.corte)})\nAcumulado: *${numRS(m.acum)} m*${m.meta ? ' (' + m.pctAcum + '% da meta de ' + numRS(m.meta) + ' m)' : ''} | ${plural(m.pontos, 'ponto', 'pontos')}`;
    o += `\nRitmo: ${numRS(m.ritmo)} m/dia util (${m.passados} de ${m.diasMes} dias uteis)`;
    o += `\nProjecao de fechamento: *${numRS(m.proj)} m*${m.meta ? ' (' + m.pctProj + '% da meta)' + (m.faltaProj ? ' - faltam ' + numRS(m.faltaProj) + ' m' : ' - meta batida no ritmo atual') : ' (no ritmo atual, sem meta cadastrada)'}`;
    if(m.meta && m.restantes && m.necessario !== null) o += `\nPara bater a meta: ${numRS(m.necessario)} m/dia nos ${m.restantes} dias uteis restantes`;
    o += `\nUltimas 4 semanas: ` + m.semanas.map(w => numRS(w.metros)).join(' | ') + ` (media ${numRS(m.mediaSem)} m${m.varMedia ? '; esta semana ' + (m.varMedia > 0 ? '+' : '') + m.varMedia + '%' : ''})`;
    o += '\n(detalhes por equipe e dia a dia no Relatorio mensal)';
  }
  o += '\n\n*DIA A DIA*\n' + r.dias.map(d => {
    if(!d.metros && !d.pontos) return `${semAcentoRS(d.nome)} ${ddmmRS(d.data)}: ${d.folga ? 'folga' : 'sem producao'}`;
    return `${semAcentoRS(d.nome)} ${ddmmRS(d.data)}: ${numRS(d.metros)} m | ${Math.round(d.pontos)} ${Math.round(d.pontos) === 1 ? 'ponto' : 'pontos'}`;
  }).join('\n');
  const sepEq = '_______________________________';
  o += '\n\n*PRODUTIVIDADE POR EQUIPE*\n' + sepEq + '\n' + r.equipes.map(e => {
    let t = `*${semAcentoRS(e.nome).toUpperCase()}*${e.integrantes ? ' (' + semAcentoRS(e.integrantes) + ')' : ''}\n`;
    if(!e.diasTrab) return t + 'Perfilagem: 0 m\nSem lancamento na semana' + (e.furosPerf || e.furosTopo || e.furosAz ? `\nFuros no checklist: ${e.furosPerf} perfilados | ${e.furosTopo} topografados | ${e.furosAz} azimutes` : '') + '\n' + sepEq;
    t += `Perfilagem: ${numRS(e.metros)} m${e.pct !== null ? ' (' + e.pct + '% da meta de ' + numRS(e.meta) + ' m)' : ''}`;
    t += `\nTopografia: ${plural(Math.round(e.pontos), 'ponto', 'pontos')}`;
    t += `\nFuros no checklist: ${e.furosPerf} perfilados | ${e.furosTopo} topografados | ${e.furosAz} azimutes`;
    t += `\nDias: ${e.diasTrab} | media ${numRS(e.media)} m/dia`;
    if(e.melhor){ const dm = new Date(e.melhor.iso + 'T12:00:00'); t += `\nMelhor dia: ${semAcentoRS(DIAS_CURTOS[dm.getDay()])} ${ddmmRS(dm)} (${numRS(e.melhor.metros)} m)`; }
    t += `\n${setaRS(e.varM).replace(' vs semana passada', ' metros vs semana passada')}`;
    t += `\nDia a dia: ` + e.porDia.map(d => `${semAcentoRS(d.nome)} ${d.metros ? numRS(d.metros) + ' m' : (d.folga ? 'folga' : '-')}`).join(' | ');
    return t + '\n' + sepEq;
  }).join('\n');
  if(r.semEq && (r.semEq.perf || r.semEq.topo || r.semEq.az)) o += `\n*SEM EQUIPE MARCADA*\nFuros no checklist: ${r.semEq.perf} perfilados | ${r.semEq.topo} topografados | ${r.semEq.az} azimutes\n` + sepEq;
  o += `\n*TOTAL*: ${numRS(r.tot.m)} m | ${plural(Math.round(r.tot.p), 'ponto', 'pontos')}`;
  if(r.realces.length){
    o += '\n\n*REALCES E LEQUES*\n' + r.realces.map(x => {
      const pct = n => x.furos ? Math.round(n / x.furos * 100) : 0;
      let t = `*${semAcentoRS(x.nome)}*${x.nivel && !String(x.nome).includes(x.nivel) ? ' - Nivel ' + semAcentoRS(x.nivel) : ''}\n   Leques: ${x.leques.ok} completos de ${x.leques.total}` + (x.leques.and + x.leques.obs ? ` | ${x.leques.and + x.leques.obs} em andamento` : '') + (x.leques.ini ? ` | ${x.leques.ini} nao iniciados` : '');
      t += `\n   Furos: perfilados ${x.perf}/${x.furos} (${pct(x.perf)}%) | topografados ${x.topo}/${x.furos} (${pct(x.topo)}%)`;
      if(x.obstr) t += `\n   Obstruidos: ${x.obstr} (fora da conta; os ${x.furos} restantes = 100%)`;
      t += `\n   Na semana: +${x.perfSem} perfilados | +${x.topoSem} topografados`;
      if(x.finalizados.length) t += `\n   Finalizados na semana: ${compactarCodigosEmIntervalos(x.finalizados).join(', ')}`;
      if(x.andamento.length) t += `\n   Em andamento: ` + x.andamento.map(a => `${a.rotulo} (falta ${a.pendPerf} perf. / ${a.pendTopo} topo${a.obstr ? ', ' + a.obstr + ' obstr.' : ''})`).join('; ');
      if(x.naoIniciados.length) t += `\n   Nao iniciados: ${compactarCodigosEmIntervalos(x.naoIniciados).join(', ')}`;
      if(x.problemas.length){
        t += '\n   *Obstrucoes e problemas:*';
        x.problemas.forEach(p => {
          const ob = p.obstruidos.map(f => `F${f.n}${f.motivo ? ' (' + semAcentoRS(f.motivo).toLowerCase() + ')' : ''}${f.eq ? ' - ' + semAcentoRS(f.eq) : ''}${f.foto ? ' [foto]' : ''}`).join(', ');
          t += `\n   - ${p.rotulo}${p.alto ? ' ⚠️ ATENCAO: ' + p.obstruidos.length + ' de ' + p.total + ' obstruidos' : ''}${ob ? ': ' + ob : ''}`;
          p.obstruidos.filter(f => f.nota).forEach(f => { t += `\n     F${f.n}: ${semAcentoRS(f.nota)}`; });
          p.notas.forEach(f => { t += `\n     F${f.n}: ${semAcentoRS(f.texto)}${f.foto ? ' [foto]' : ''}`; });
          if(p.obsLeque) t += `\n     Obs do leque: ${semAcentoRS(p.obsLeque)}`;
        });
      }
      return t;
    }).join('\n\n');
  }
  if(quem) o += `\n\n_Resumo gerado por ${semAcentoRS(quem)}_`;
  return o;
}


// Gráfico de área + linha de 7 dias (mesmo estilo do infográfico), em SVG para sair certo na imagem.
function graficoDiasSemanaRS(dias, valorDe, subDe, corLinha, fmt, opts){
  opts = opts || {};
  const n = dias.length, denso = n > 10;
  const W = 400, H = 150, pad = 18, topo = 24, base = H - 38;
  const vals = dias.map(valorDe), max = Math.max(1, ...vals);
  const xs = i => pad + i * (W - 2 * pad) / Math.max(1, n - 1), ys = v => topo + (1 - v / max) * (base - topo);
  const pts = vals.map((v, i) => [xs(i), ys(v)]);
  const linha = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const area = linha + ` L${xs(n - 1).toFixed(1)},${base} L${xs(0).toFixed(1)},${base} Z`;
  const pontos = pts.map((p, i) => vals[i] > 0
    ? `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${denso ? 2.6 : 4}" fill="#fff" stroke="${corLinha}" stroke-width="${denso ? 1.8 : 2.4}"/>` + (!denso || vals[i] >= max * 0.55 ? `<text x="${p[0].toFixed(1)}" y="${(p[1] - 8).toFixed(1)}" text-anchor="middle" font-family="monospace" font-weight="700" font-size="${denso ? 10 : 12}" fill="#191231">${fmt(vals[i])}</text>` : '')
    : (denso ? '' : `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.5" fill="#c9c6d3"/>`)).join('');
  const passo = denso ? 2 : 1;
  const rot = dias.map((d, i) => (i % passo) ? '' : `<text x="${xs(i).toFixed(1)}" y="${base + 15}" text-anchor="middle" font-family="Inter,sans-serif" font-weight="700" font-size="${denso ? 9.5 : 11.5}" fill="${d.folga ? '#9a98aa' : '#191231'}">${opts.rotulo ? opts.rotulo(d) : d.nome}</text>${denso ? '' : `<text x="${xs(i).toFixed(1)}" y="${base + 29}" text-anchor="middle" font-family="Inter,sans-serif" font-size="10.5" fill="#6b6b80">${subDe(d)}</text>`}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block;width:100%;height:auto;"><path d="${area}" fill="${corLinha}" fill-opacity=".14"/><line x1="${pad}" x2="${W - pad}" y1="${base}" y2="${base}" stroke="#e3e1ea"/><path d="${linha}" fill="none" stroke="${corLinha}" stroke-width="${denso ? 2 : 2.6}" stroke-linejoin="round" stroke-linecap="round"/>${pontos}${rot}</svg>`;
}

function realcesHTMLRS(realces, per){
  const e2 = escHtml, cor = { amb: '#ff431d', aco: '#2f6690', ver: '#2e9b57', txt: '#191231', mut: '#6b6b80', lin: '#e3e1ea', fundo: '#f6f5f9' };
  return realces.length ? `<div style="font-weight:700;font-size:14px;margin:20px 0 8px;">Realces e leques <span style="font-weight:500;color:${cor.mut};font-size:12px;">· andamento e o que mudou ${per === 'mês' ? 'no mês' : 'na semana'}</span></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:start;">` + realces.map(x => {
    const p = n => x.furos ? Math.round(n / x.furos * 100) : 0;
    const barra = (n, c) => `<div style="flex:1;height:8px;background:#ece9f2;border-radius:6px;overflow:hidden;"><div style="width:${p(n)}%;height:100%;background:${c};"></div></div>`;
    const chip = (txt, c) => `<span style="display:inline-block;margin:2px 4px 2px 0;padding:2px 8px;border-radius:999px;background:${c}1f;color:${c};border:1px solid ${c}55;font-size:12px;font-weight:600;">${txt}</span>`;
    const linha = (rot, conteudo) => conteudo ? `<div style="margin-top:6px;font-size:12.5px;color:${cor.mut};"><b style="color:${cor.txt}">${rot}</b> ${conteudo}</div>` : '';
    return `<div style="border:1px solid ${cor.lin};border-radius:10px;padding:12px 14px;background:#fff;min-width:0;">
      <div style="display:flex;flex-direction:column;gap:2px;"><b style="font-size:15px;">${e2(x.nome)}</b>
        <span style="font-size:12px;color:${cor.mut};"><b style="color:${cor.ver}">${x.leques.ok}</b> completos de ${x.leques.total} leques${x.leques.and + x.leques.obs ? ' · <b style="color:#c98a00">' + (x.leques.and + x.leques.obs) + '</b> em andamento' : ''}${x.leques.ini ? ' · ' + x.leques.ini + ' não iniciados' : ''}</span></div>
      <div style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;"><span style="width:78px;color:${cor.mut};">Perfilados</span>${barra(x.perf, cor.ver)}<b style="font:700 12px 'JetBrains Mono',monospace;width:96px;white-space:nowrap;text-align:right;">${x.perf}/${x.furos} · ${p(x.perf)}%</b></div>
      <div style="display:flex;align-items:center;gap:8px;margin-top:5px;font-size:12px;"><span style="width:78px;color:${cor.mut};">Topografados</span>${barra(x.topo, cor.aco)}<b style="font:700 12px 'JetBrains Mono',monospace;width:96px;white-space:nowrap;text-align:right;">${x.topo}/${x.furos} · ${p(x.topo)}%</b></div>
      ${x.obstr ? `<div style="margin-top:6px;font-size:11.5px;color:#c0392b;">⛔ ${x.obstr} obstruído${x.obstr > 1 ? 's' : ''} fora da conta: os ${x.furos} furos restantes são 100%</div>` : ''}
      ${linha(per === 'mês' ? 'No mês:' : 'Na semana:', `+${x.perfSem} perfilados · +${x.topoSem} topografados`)}
      ${x.finalizados.length ? linha(per === 'mês' ? 'Finalizados no mês:' : 'Finalizados na semana:', compactarCodigosEmIntervalos(x.finalizados).map(c => chip(c, cor.ver)).join('')) : ''}
      ${x.andamento.length ? linha('Em andamento:', x.andamento.map(a => chip(`${a.rotulo} · falta ${a.pendPerf} perf / ${a.pendTopo} topo${a.obstr ? ' · ' + a.obstr + ' obstr.' : ''}`, a.alto ? '#d6453d' : '#c98a00')).join('')) : ''}
      ${x.naoIniciados.length ? linha('Não iniciados:', compactarCodigosEmIntervalos(x.naoIniciados).map(c => chip(c, cor.mut)).join('')) : ''}
      ${x.problemas.some(p => p.obstruidos.length) ? `<div style="margin-top:8px;font-size:11px;color:${cor.mut};">Obstruídos: ` + x.problemas.filter(p => p.obstruidos.length).map(p => p.alto ? `<b style="color:#d6453d;">${p.rotulo} (${p.obstruidos.length}/${p.total})</b>` : `${p.rotulo} (${p.obstruidos.length})`).join(' · ') + '</div>' : ''}</div>`;
  }).join('') + '</div>' : '';
}

// ---- Imagem (cartão claro, largura fixa, igual em qualquer aparelho) ----
function cartaoResumoSemanalHTML(r, parte){
  const e2 = escHtml, cor = { amb: '#ff431d', aco: '#2f6690', ver: '#2e9b57', txt: '#191231', mut: '#6b6b80', lin: '#e3e1ea', fundo: '#f6f5f9' };
  const quem = typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : '';
  const agora = new Date();
  const seta = (v, curto) => v === null ? `<span style="color:${cor.mut}">sem base</span>` : v === 0 ? `<span style="color:${cor.mut}">= igual</span>` : `<span style="color:${v > 0 ? cor.ver : '#d6453d'}">${v > 0 ? '▲ +' : '▼ '}${v}%</span>`;
  const kpi = (rot, val, sub) => `<div style="flex:1;min-width:0;background:${cor.fundo};border:1px solid ${cor.lin};border-radius:10px;padding:12px 14px;">
      <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${cor.mut};font-weight:700;">${rot}</div>
      <div style="font:700 26px 'JetBrains Mono',ui-monospace,monospace;margin-top:4px;color:${cor.txt};">${val}</div>
      <div style="font-size:12px;margin-top:3px;color:${cor.mut};">${sub}</div></div>`;
  const nomeCurtoEq = n => { const t = String(n || '').replace(/^\s*(equipe|eq\.?|turma)\s+/i, '').trim() || String(n || ''); return t.length > 11 ? t.slice(0, 10) + '…' : t; };
  const maxM = Math.max(1, ...r.dias.map(d => d.metros));
  const ordemEq = r.equipes.slice().sort((x, y) => COR_EQUIPES_RS.indexOf(x.cor) - COR_EQUIPES_RS.indexOf(y.cor));
  const barras = r.dias.map(d => {
    const h = Math.round(d.metros / maxM * 110);
    const corpo = d.folga && !d.metros && !d.pontos
      ? `<div style="height:110px;width:100%;border-radius:6px;background:#eeecf3;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:${cor.mut};">folga</div>`
      : `<div style="height:110px;width:100%;display:flex;align-items:flex-end;"><div style="width:100%;height:${Math.max(h, d.metros ? 3 : 0)}px;display:flex;flex-direction:column-reverse;border-radius:6px 6px 2px 2px;overflow:hidden;">${ordemEq.map(e => { const v = d.porEq[e.id] || 0; if(!v) return ''; const hs = v / d.metros * Math.max(h, 3); const curto = nomeCurtoEq(e.nome), conteudo = hs >= 30 ? `<div style="font:700 10.5px 'Inter',sans-serif;line-height:1.1;max-width:100%;overflow:hidden;white-space:nowrap;">${e2(curto)}</div><div style="font:700 12px monospace;line-height:1.2;">${numRS(v)}</div>` : hs >= 15 ? `<div style="font:700 10px 'Inter',sans-serif;white-space:nowrap;overflow:hidden;">${e2(curto.slice(0, 7))} ${numRS(v)}</div>` : ''; return `<div style="height:${hs.toFixed(1)}px;background:${e.cor};border-top:1px solid #fff;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;overflow:hidden;padding:0 3px;box-sizing:border-box;">${conteudo}</div>`; }).join('')}</div></div>`;
    return `<div style="flex:1;min-width:0;text-align:center;">
      <div style="font:700 11px 'JetBrains Mono',monospace;height:18px;color:${cor.txt};">${d.metros ? numRS(d.metros) : (d.folga ? '' : '–')}</div>${corpo}
      <div style="font-size:11.5px;font-weight:700;margin-top:6px;color:${cor.txt};">${d.nome}</div>
      <div style="font-size:10px;color:${cor.mut};">${ddmmRS(d.data)}</div>
      <div style="font-size:10px;color:${cor.aco};font-weight:700;height:14px;white-space:nowrap;">${d.pontos ? Math.round(d.pontos) + (Math.round(d.pontos) === 1 ? ' pt' : ' pts') : ''}</div></div>`;
  }).join('');
  const legendaEq = ordemEq.map(e => `<span style="display:inline-flex;align-items:center;gap:5px;margin-right:12px;"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${e.cor};"></i>${e2(e.nome)}</span>`).join('');
  const cards = r.equipes.map((e, i) => {
    const largura = e.pct === null ? 0 : Math.min(100, e.pct);
    const melhor = e.melhor ? `${DIAS_CURTOS[new Date(e.melhor.iso + 'T12:00:00').getDay()]} ${ddmmRS(new Date(e.melhor.iso + 'T12:00:00'))} (${numRS(e.melhor.metros)} m)` : '–';
    return `<div style="border:1px solid ${cor.lin};border-left:6px solid ${e.pct !== null && e.pct >= 100 ? cor.ver : cor.amb};border-radius:10px;padding:12px 14px;margin-bottom:0;background:#fff;min-width:0;">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;">
        <div style="font-weight:700;font-size:15px;color:${cor.txt};">${i + 1}º · <i style="display:inline-block;width:11px;height:11px;border-radius:3px;background:${e.cor};margin-right:6px;"></i>${e2(e.nome)}<span style="font-weight:500;font-size:12px;color:${cor.mut};margin-left:8px;">${e2(e.integrantes || '')}</span></div>
        <div style="font:700 18px 'JetBrains Mono',monospace;color:${cor.txt};white-space:nowrap;">${numRS(e.metros)} m</div></div>
      ${e.pct !== null ? `<div style="display:flex;align-items:center;gap:8px;margin-top:8px;"><div style="flex:1;height:8px;background:#ece9f2;border-radius:6px;overflow:hidden;"><div style="width:${largura}%;height:100%;background:${e.pct >= 100 ? cor.ver : cor.amb};"></div></div><span style="font:700 12px 'JetBrains Mono',monospace;color:${cor.txt};">${e.pct}% de ${numRS(e.meta)} m</span></div>` : ''}
      ${e.diasTrab ? `<div style="display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:8px;font-size:12.5px;color:${cor.mut};">
        <span><b style="color:${cor.aco}">${Math.round(e.pontos)}</b> ${Math.round(e.pontos) === 1 ? 'ponto' : 'pontos'}</span>
        <span><b style="color:${cor.txt}">${e.diasTrab}</b> ${e.diasTrab === 1 ? 'dia' : 'dias'}</span>
        <span>média <b style="color:${cor.txt}">${numRS(e.media)}</b> m/dia</span>
        <span>melhor dia <b style="color:${cor.txt}">${melhor}</b></span>
        <span>metros: ${seta(e.varM)} · pontos: ${seta(e.varP)} <span style="color:${cor.mut}">(vs semana passada)</span></span>
        <span>checklist: <b style="color:${cor.ver}">${e.furosPerf}</b> perfilados · <b style="color:${cor.aco}">${e.furosTopo}</b> topografados · <b style="color:${cor.txt}">${e.furosAz}</b> azimutes</span></div>
      <div style="display:flex;gap:4px;margin-top:10px;">${e.porDia.map(d => `<div style="flex:1;min-width:0;text-align:center;background:${d.metros || d.pontos ? cor.fundo : '#fafafc'};border:1px solid ${cor.lin};border-radius:6px;padding:4px 0;"><div style="font-size:10px;color:${cor.mut};font-weight:700;">${d.nome}</div><div style="font:700 11.5px 'JetBrains Mono',monospace;color:${d.metros ? cor.txt : cor.mut};">${d.metros ? numRS(d.metros) : (d.folga ? '·' : '–')}</div><div style="font-size:10px;color:${cor.aco};font-weight:700;height:12px;">${d.pontos ? d.pontos + ' pt' : ''}</div></div>`).join('')}</div>` : `<div style="margin-top:8px;font-size:12.5px;color:${cor.mut};">sem lançamento na semana${e.furosPerf || e.furosTopo || e.furosAz ? `<div style="margin-top:4px;">checklist: <b style="color:${cor.ver}">${e.furosPerf}</b> perfilados · <b style="color:${cor.aco}">${e.furosTopo}</b> topografados · <b style="color:${cor.txt}">${e.furosAz}</b> azimutes</div>` : ''}</div>`}</div>`;
  }).join('');
  const mes = r.mes, mesTem = mes && (mes.acum || mes.meta);
  // Parte do mês no resumo da semana: situação, projeção e tendência das semanas. O detalhe completo (equipes, dia a dia) fica no Relatório mensal.
  let mesHTML = '';
  if(mesTem){
    const corProj = mes.pctProj === null ? cor.txt : mes.pctProj >= 100 ? cor.ver : mes.pctProj >= 80 ? '#a56a00' : '#d6453d';
    const fundoProj = mes.pctProj === null ? cor.fundo : mes.pctProj >= 100 ? '#eef8f1' : mes.pctProj >= 80 ? '#fff7ec' : '#fdeeed';
    const baseBarra = Math.max(1, mes.meta || 0, mes.proj), pa = Math.min(100, mes.acum / baseBarra * 100), pp = Math.max(0, Math.min(100, mes.proj / baseBarra * 100) - pa);
    const qd = (rot, val, sub, c, fundo) => `<div style="min-width:0;background:${fundo || cor.fundo};border:1px solid ${cor.lin};border-radius:10px;padding:10px 12px;"><div style="font-size:10.5px;letter-spacing:1px;text-transform:uppercase;color:${c || cor.mut};font-weight:700;">${rot}</div><div style="font:700 22px 'JetBrains Mono',monospace;margin-top:3px;color:${c || cor.txt};">${val}</div><div style="font-size:11.5px;color:${c || cor.mut};margin-top:2px;">${sub}</div></div>`;
    const un = t => `<span style="font-size:13px;color:${cor.mut}"> ${t}</span>`;
    const maxS = Math.max(1, mes.semanaMeta || 0, ...mes.semanas.map(w => w.metros));
    const barrasS = mes.semanas.map(w => `<div style="flex:1;text-align:center;"><div style="font:700 11px monospace;">${numRS(w.metros)}</div><div style="height:${Math.max(2, Math.round(w.metros / maxS * 78))}px;background:${w.atual ? cor.amb : '#ffb4a2'};border-radius:6px 6px 2px 2px;"></div></div>`).join('');
    mesHTML = `<div style="font-weight:700;font-size:14px;margin:20px 0 8px;">Mês de ${e2(mes.nome)} <span style="font-weight:500;color:${cor.mut};font-size:12px;">· acumulado até ${ddmmRS(mes.corte)}${mes.meta ? ' e projeção de fechamento' : ''}</span></div>
      <div style="display:flex;gap:14px;align-items:flex-start;">
        <div style="flex:1;min-width:0;display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          ${qd('Acumulado', numRS(mes.acum) + un('m'), mes.meta ? mes.pctAcum + '% da meta de ' + numRS(mes.meta) + ' m' : Math.round(mes.pontos) + ' pontos topografados')}
          ${qd('Ritmo atual', numRS(mes.ritmo) + un('m/dia'), mes.passados + ' de ' + mes.diasMes + ' dias úteis')}
          ${mes.meta ? qd('Projeção', numRS(mes.proj) + un('m'), mes.pctProj + '% da meta · ' + (mes.faltaProj ? 'faltam ' + numRS(mes.faltaProj) + ' m' : 'meta batida'), corProj, fundoProj) : qd('Projeção', numRS(mes.proj) + un('m'), 'no ritmo atual · sem meta')}
          ${mes.meta && mes.restantes ? qd('Necessário p/ meta', numRS(mes.necessario) + un('m/dia'), 'nos ' + mes.restantes + ' dias úteis que restam') : qd('Pontos no mês', Math.round(mes.pontos), 'topografados')}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;font-size:13px;margin-bottom:4px;">Tendência · últimas 4 semanas${mes.semanaMeta ? ` <span style="font-weight:500;color:${cor.mut};font-size:11px;">(meta ${numRS(mes.semanaMeta)} m)</span>` : ''}</div>
          <div style="position:relative;height:104px;display:flex;align-items:flex-end;gap:12px;border-bottom:1px solid ${cor.lin};padding:0 4px;">
            ${mes.semanaMeta ? `<div style="position:absolute;left:0;right:0;bottom:${Math.round(mes.semanaMeta / maxS * 78)}px;border-top:2px dashed #8a94a6;"></div>` : ''}${barrasS}</div>
          <div style="display:flex;gap:12px;padding:0 4px;font-size:11px;color:${cor.mut};text-align:center;margin-top:4px;">${mes.semanas.map(w => `<span style="flex:1;${w.atual ? 'color:' + cor.txt + ';font-weight:700;' : ''}">${w.rotulo}${w.atual ? ' (esta)' : ''}</span>`).join('')}</div>
          <div style="font-size:11.5px;color:${cor.mut};margin-top:6px;">Média: <b style="color:${cor.txt}">${numRS(mes.mediaSem)} m</b>${mes.varMedia ? ` · esta semana ${seta(mes.varMedia)} da média` : ''}</div></div></div>
      <div style="margin-top:12px;position:relative;"><div style="height:14px;background:#ece9f2;border-radius:8px;position:relative;overflow:hidden;"><div style="position:absolute;left:0;top:0;height:100%;width:${pa}%;background:${cor.amb};"></div><div style="position:absolute;left:${pa}%;top:0;height:100%;width:${pp}%;overflow:hidden;">${hachuraSvgRS(0,14,'display:block;width:100%;height:100%;')}</div></div>
        ${mes.meta ? `<div style="position:absolute;left:${(mes.meta / baseBarra * 100).toFixed(1)}%;top:-4px;height:22px;margin-left:-3px;border-right:3px solid ${cor.txt};"></div>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:${cor.mut};margin-top:5px;"><span><b style="color:${cor.amb}">■</b> realizado ${numRS(mes.acum)} m</span><span>projeção até ${ddmmRS(mes.fimMes)} (+${numRS(Math.max(0, mes.proj - mes.acum))} m no ritmo atual)</span><span>${mes.meta ? '<b style="color:' + cor.txt + '">|</b> meta ' + numRS(mes.meta) + ' m' : 'projeção ' + numRS(mes.proj) + ' m'}</span></div></div>`;
  }
  const realcesHTML = realcesHTMLRS(r.realces, 'semana');
  const html = `<div style="width:860px;box-sizing:border-box;background:#fff;color:${cor.txt};font-family:'Inter',system-ui,sans-serif;padding:26px 28px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid ${cor.amb};padding-bottom:12px;">
      <div><div style="font-size:12px;letter-spacing:2px;font-weight:700;color:${cor.amb};">RESUMO SEMANAL</div>
        <div style="font-size:24px;font-weight:800;margin-top:2px;">${ddmmRS(r.ini)} a ${ddmmRS(r.fim)}</div></div>
      <div style="text-align:right;font-size:13px;color:${cor.mut};">${r.projeto ? 'Projeto ' + e2(r.projeto) : 'Todos os projetos'}<br>perfilagem e topografia</div></div>
    <div style="font-weight:700;font-size:14px;margin:18px 0 8px;">${r.offset === 0 ? 'Semana atual' : 'Semana'} <span style="font-weight:500;color:${cor.mut};font-size:12px;">· ${ddmmRS(r.ini)} a ${ddmmRS(r.fim)}${r.offset === 0 ? ' · em andamento' : ''}</span></div>
    <div style="display:flex;gap:10px;">
      ${kpi('Metros perfilados', numRS(r.tot.m) + '<span style="font-size:14px;color:' + cor.mut + '"> m</span>', seta(r.varM) + ' vs semana passada' + (r.pctMeta !== null ? ' · ' + r.pctMeta + '% da meta' : ''))}
      ${kpi('Pontos topografados', Math.round(r.tot.p), seta(r.varP) + ' vs semana passada')}
      ${kpi('Furos no checklist', r.furosPerf + ' / ' + r.furosTopo, 'perfilados / topografados')}
      ${kpi('Dias de produção', r.diasTrab, r.diasTrab ? 'média ' + numRS(r.mediaDia) + ' m/dia' : 'sem produção')}</div>
    ${r.melhorDia ? `<div style="margin-top:10px;font-size:13px;color:${cor.mut};">Melhor dia da semana: <b style="color:${cor.txt}">${r.melhorDia.nome} ${ddmmRS(r.melhorDia.data)}</b> com <b style="color:${cor.txt}">${numRS(r.melhorDia.metros)} m</b></div>` : ''}
    <div style="font-weight:700;font-size:14px;margin:20px 0 8px;">Perfilagem e topografia por dia <span style="font-weight:500;color:${cor.mut};font-size:12px;">· ${ddmmRS(r.ini)} a ${ddmmRS(r.fim)}</span></div>
    <div style="display:flex;gap:12px;">
      <div style="flex:1;min-width:0;border:1px solid ${cor.lin};border-radius:10px;padding:10px 12px 6px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:baseline;"><b style="font-size:13px;color:${cor.amb};">Perfilagem · metros</b><span style="font-size:12px;color:${cor.mut};"><b style="color:${cor.txt}">${numRS(r.tot.m)} m</b> na semana</span></div>
        ${graficoDiasSemanaRS(r.dias, d => d.metros, d => d.furosPerf ? d.furosPerf + (d.furosPerf === 1 ? ' furo' : ' furos') : '', cor.amb, numRS)}</div>
      <div style="flex:1;min-width:0;border:1px solid ${cor.lin};border-radius:10px;padding:10px 12px 6px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:baseline;"><b style="font-size:13px;color:${cor.aco};">Topografia · furos</b><span style="font-size:12px;color:${cor.mut};"><b style="color:${cor.txt}">${r.furosTopo} furos</b> na semana</span></div>
        ${graficoDiasSemanaRS(r.dias, d => d.furosTopo, d => '', cor.aco, v => String(Math.round(v)))}</div></div>
    <div style="font-size:11px;color:${cor.mut};margin-top:5px;">Perfilagem: metros lançados pelas equipes (o número pequeno sob o dia é a quantidade de furos perfilados no checklist). Topografia: furos marcados no checklist.</div>
    ${mesHTML}
    <div style="display:flex;gap:14px;margin-top:18px;align-items:flex-start;">
      <div style="flex:1;min-width:0;">
        <div style="font-weight:700;font-size:14px;margin-bottom:6px;">Metros por dia <span style="font-weight:500;color:${cor.mut};font-size:11.5px;">· equipes por cor</span></div>
        <div style="font-size:11.5px;color:${cor.mut};margin-bottom:6px;">${legendaEq}</div>
        <div style="display:flex;gap:4px;">${barras}</div></div>
    </div>
    <div style="margin-top:22px;padding-top:14px;border-top:2px solid ${cor.lin};">
      <div style="font-weight:700;font-size:15px;margin-bottom:8px;">Produtividade por equipe <span style="font-weight:500;color:${cor.mut};font-size:11.5px;">· cada equipe separada, ordenada por metros</span></div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;align-items:start;">${cards || `<div style="color:${cor.mut};font-size:13px;">Nenhuma equipe cadastrada neste projeto.</div>`}</div>${r.semEq && (r.semEq.perf || r.semEq.topo || r.semEq.az) ? `<div style="margin-top:10px;font-size:12.5px;color:${cor.mut};">Sem equipe marcada: <b style="color:${cor.txt}">${r.semEq.perf}</b> perfilados · <b style="color:${cor.txt}">${r.semEq.topo}</b> topografados · <b style="color:${cor.txt}">${r.semEq.az}</b> azimutes</div>` : ''}</div>
    ${realcesHTML}
    <div style="margin-top:14px;font-size:11px;color:${cor.mut};display:flex;justify-content:space-between;"><span>BlastHole Manager${quem ? ' · ' + e2(quem) : ''}</span><span>gerado em ${ddmmRS(agora)} ${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}</span></div></div>`;
  if(!parte) return html;
  // Duas imagens: 1 = resumo, projeção e gráficos; 2 = produtividade por equipe e realces.
  const iCorpo = html.indexOf('<div style="font-weight:700;font-size:14px;margin:18px 0 8px;">');
  const iEq = html.indexOf('<div style="margin-top:22px;padding-top:14px;border-top:2px solid');
  const iRod = html.lastIndexOf('<div style="margin-top:14px;font-size:11px;');
  if(iCorpo < 0 || iEq < 0 || iRod < 0) return html;
  if(parte === 1) return html.slice(0, iEq).replace('>RESUMO SEMANAL<', '>RESUMO SEMANAL · 1/2<') + html.slice(iRod);
  return html.slice(0, iCorpo).replace('>RESUMO SEMANAL<', '>RESUMO SEMANAL · 2/2 · EQUIPES E REALCES<') + html.slice(iEq).replace('margin-top:22px;padding-top:14px;border-top:2px solid ' + cor.lin + ';', 'margin-top:18px;');

}

async function gerarImagemResumoSemanal(offset){
  if(typeof html2canvas !== 'function') throw new Error('biblioteca de imagem não carregou (precisa de internet na primeira vez)');
  const r = calcularResumoSemanal(offset);
  const imagens = [];
  for(const parte of [1, 2]){
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:860px;z-index:-1;';
    host.innerHTML = cartaoResumoSemanalHTML(r, parte);
    document.body.appendChild(host);
    try{
      const canvas = await html2canvas(host.firstElementChild, { backgroundColor: '#ffffff', scale: 2, useCORS: true, windowWidth: 900 });
      const blob = await new Promise((ok, erro) => canvas.toBlob(b => b ? ok(b) : erro(new Error('falha ao gerar o PNG')), 'image/png'));
      imagens.push({ blob, nomeArquivo: `resumo-semanal-${r.iniISO}-parte${parte}.png` });
    }finally{ host.remove(); }
  }
  return imagens;
}

// ---- Janela do resumo ----
function abrirResumoSemanal(offset){
  if(typeof offset === 'number') resumoSemOffset = offset;
  try{ localStorage.setItem('resumo-semanal-visto-' + dataISOLocal(inicioDaSemana(new Date())), '1'); }catch(e){}
  atualizarAvisoSabado();
  const r = calcularResumoSemanal(resumoSemOffset), root = el('modal-root');
  root.innerHTML = `
    <div class="modal-overlay" id="modal-overlay">
      <div class="modal-box modal-box-larga resumo-sem-box">
        <div class="resumo-sem-nav">
          <button type="button" class="ghost" id="rs-ant" aria-label="semana anterior">‹</button>
          <b>Resumo semanal · ${ddmmRS(r.ini)} a ${ddmmRS(r.fim)}${resumoSemOffset === 0 ? ' (esta semana)' : ''}</b>
          <button type="button" class="ghost" id="rs-prox" aria-label="próxima semana" ${resumoSemOffset >= 0 ? 'disabled' : ''}>›</button>
        </div>
        <div class="resumo-sem-previa" id="rs-previa"><div class="resumo-sem-zoom" id="rs-zoom">${cartaoResumoSemanalHTML(r)}</div></div>
        <details class="resumo-sem-texto"><summary>Ver a mensagem de WhatsApp</summary><pre id="rs-pre"></pre></details>
        <div class="modal-actions resumo-sem-acoes">
          <button type="button" class="steel" id="rs-baixar">Baixar imagens</button>
          <button type="button" class="steel" id="rs-enviar-img">Enviar imagens (2)</button>
          <button type="button" class="steel" id="rs-enviar-txt">Enviar mensagem</button>
          <button type="button" class="ghost" id="rs-copiar">Copiar texto</button>
          <button type="button" class="ghost" id="rs-fechar">Fechar</button>
        </div>
      </div>
    </div>`;
  const pre = el('rs-pre'); pre.textContent = montarResumoSemanalWhatsApp(resumoSemOffset);
  const ajustar = ()=>{ const p = el('rs-previa'), z = el('rs-zoom'); if(!p || !z) return; const k = Math.min(1, (p.clientWidth - 2) / 860); z.style.zoom = String(k); };
  requestAnimationFrame(ajustar);
  const fechar = ()=>{ root.innerHTML = ''; window.removeEventListener('resize', ajustar); };
  window.addEventListener('resize', ajustar);
  el('modal-overlay').addEventListener('click', ev => { if(ev.target.id === 'modal-overlay') fechar(); });
  el('rs-fechar').addEventListener('click', fechar);
  el('rs-ant').addEventListener('click', () => { fechar(); abrirResumoSemanal(resumoSemOffset - 1); });
  el('rs-prox').addEventListener('click', () => { if(resumoSemOffset < 0){ fechar(); abrirResumoSemanal(resumoSemOffset + 1); } });
  const ocupado = async (btn, txt, fn)=>{ const h = btn.innerHTML; btn.disabled = true; btn.textContent = txt; try{ await fn(); }catch(err){ showToast('Erro: ' + (err && err.message ? err.message : err)); } finally{ btn.disabled = false; btn.innerHTML = h; } };
  el('rs-baixar').addEventListener('click', ev => ocupado(ev.currentTarget, 'Gerando...', async ()=>{ const imgs = await gerarImagemResumoSemanal(resumoSemOffset); imgs.forEach(i => baixarBlob(i.blob, i.nomeArquivo)); showToast('2 imagens baixadas.', { erro: false }); }));
  el('rs-enviar-img').addEventListener('click', ev => ocupado(ev.currentTarget, 'Gerando...', async ()=>{
    const imgs = await gerarImagemResumoSemanal(resumoSemOffset);
    const arqs = imgs.map(i => new File([i.blob], i.nomeArquivo, { type: 'image/png' }));
    if(navigator.canShare && navigator.canShare({ files: arqs })){
      try{ await navigator.share({ files: arqs, title: 'Resumo semanal' }); }catch(err){ if(err.name !== 'AbortError') showToast('Não foi possível compartilhar as imagens.'); }
    }else{
      imgs.forEach(i => baixarBlob(i.blob, i.nomeArquivo));
      enviarWhatsApp();
      showToast('2 imagens baixadas — anexe as duas na conversa do WhatsApp que abriu.', { erro: false });
    }
  }));
  el('rs-enviar-txt').addEventListener('click', () => {
    enviarWhatsApp(montarResumoSemanalWhatsApp(resumoSemOffset));
  });
  el('rs-copiar').addEventListener('click', async () => { const ok = await copiarTextoResumo(montarResumoSemanalWhatsApp(resumoSemOffset)); showToast(ok ? 'Mensagem copiada. É só colar no WhatsApp.' : 'Não foi possível copiar.', { erro: false }); });
}

// ---- Aviso de sábado ----
function atualizarAvisoSabado(){
  const sab = new Date().getDay() === 6;
  let visto = false; try{ visto = !!localStorage.getItem('resumo-semanal-visto-' + dataISOLocal(inicioDaSemana(new Date()))); }catch(e){}
  ['view-infografico'].forEach(id => {
    const sec = el(id); if(!sec) return;
    let av = sec.querySelector(':scope > .aviso-semanal');
    if(!sab || visto){ if(av) av.remove(); return; }
    if(av) return;
    av = document.createElement('div'); av.className = 'aviso-semanal';
    av.innerHTML = `<span>📊 <b>Hoje é sábado</b> — o resumo da semana está pronto para enviar.</span><span class="aviso-acoes"><button type="button" class="steel" data-a="abrir">Ver resumo</button><button type="button" class="ghost" data-a="dispensar" aria-label="dispensar">✕</button></span>`;
    av.querySelector('[data-a=abrir]').addEventListener('click', () => abrirResumoSemanal(0));
    av.querySelector('[data-a=dispensar]').addEventListener('click', () => { try{ localStorage.setItem('resumo-semanal-visto-' + dataISOLocal(inicioDaSemana(new Date())), '1'); }catch(e){} atualizarAvisoSabado(); });
    sec.insertBefore(av, sec.firstChild);
  });
}
(function(){
  const b = el('btn-resumo-semanal'); if(b) b.addEventListener('click', () => abrirResumoSemanal(0));
  aoRenderizarTudo(()=> atualizarAvisoSabado());
  try{ atualizarAvisoSabado(); }catch(e){}
})();
