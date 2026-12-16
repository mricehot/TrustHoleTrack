// Apresentação semanal (estilo slide) — abre pelo botão "Apresentação" do Infográfico.
// Escolhe-se o intervalo de dias (semana atual/passada, últimos 7/14 dias, mês ou datas livres) e o sistema
// monta os slides: produção, comparação com o período anterior, avanço das frentes, equipes,
// informações úteis e observações. Dá para apresentar em tela cheia (← →) ou baixar em PDF.
(function(){
'use strict';
const W = 1280, H = 720;
const LS = 'perfilagem-apres-v1', LS_NOTAS = 'perfilagem-apres-notas-v1';
const COR = { perf:'#4f7a3f', topo:'#2f6690', az:'#d9531e', navy:'#191231', muted:'#565668', linha:'#e0e0e7', suave:'#f4f4f8', bom:'#2f7d32', ruim:'#c23b2f', ant:'#a9a8bb' };
const COR_EQ = ['#1f8a8a', '#6b5b95', '#a8710a', '#a23b72', '#4b4fb3', '#4f7a3f'];
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const ap = { aberto:false, preset:'ant', ini:'', fim:'', proj:'', excl:[], i:0, slides:[], d:null };

const logo = (px) => (typeof LOGO_MARCA_DAGUA_B64 === 'string' ? `<span class="ap-logo" style="width:${px}px;height:${px}px"><img src="data:image/png;base64,${LOGO_MARCA_DAGUA_B64}" alt="Trust"></span>` : '');
const marca = (op) => (typeof LOGO_MARCA_DAGUA_B64 === 'string' ? `<img class="ap-marca" style="opacity:${op}" alt="" src="data:image/png;base64,${LOGO_MARCA_DAGUA_B64}">` : '');
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = n => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits:1 });
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const doIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const somaDias = (s, n) => { const d = doIso(s); d.setDate(d.getDate() + n); return iso(d); };
const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7);
const dma = s => dm(s) + '/' + s.slice(0, 4);
const nDias = (a, b) => Math.round((doIso(b) - doIso(a)) / 864e5) + 1;
const dsem = s => DIAS[doIso(s).getDay()];
const lista = (a, b) => { const o = []; for(let s = a; s <= b && o.length < 70; s = somaDias(s, 1)) o.push(s); return o; };

function segunda(d){ const x = new Date(d); const k = x.getDay() === 0 ? 6 : x.getDay() - 1; x.setDate(x.getDate() - k); x.setHours(0, 0, 0, 0); return x; }
function faixaDoPreset(p){
  const hoje = new Date(), h = iso(hoje), seg = segunda(hoje);
  if(p === 'atual') return [iso(seg), h];
  if(p === 'ant'){ const a = new Date(seg); a.setDate(a.getDate() - 7); const b = new Date(seg); b.setDate(b.getDate() - 1); return [iso(a), iso(b)]; }
  if(p === '7d') return [somaDias(h, -6), h];
  if(p === '14d') return [somaDias(h, -13), h];
  if(p === 'mes') return [iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), h];
  return null;
}
const artAnt = ()=> rotuloAnterior() === 'semana anterior' ? 'a' : 'o';
function rotuloAnterior(){ return (nDias(ap.ini, ap.fim) === 7 || ap.preset === 'atual') ? 'semana anterior' : 'período anterior'; }
function faixaAnterior(){
  const n = nDias(ap.ini, ap.fim);
  if(ap.preset === 'atual') return [somaDias(ap.ini, -7), somaDias(ap.fim, -7)];
  return [somaDias(ap.ini, -n), somaDias(ap.ini, -1)];
}

// ---------------- dados ----------------
function escopo(proj){
  const an = aneis.filter(a=> !a.foraEstatisticas && (!proj || a.projeto === proj) );
  const idsAn = new Set(an.map(a=> a.id));
  const leques = checklistLeques.filter(c=> idsAn.has(c.anelId));
  const idsLq = new Set(leques.map(c=> c.id));
  const furos = checklistFuros.filter(f=> !f.oculto && idsLq.has(f.checklistLequeId));
  const eqs = equipes.filter(e=> !proj || e.projeto === proj);
  return { an, leques, furos, eqs };
}
const temAz = f => typeof furoTemAzimute === 'function' && furoTemAzimute(f);
const dentro = (iso0, a, b) => !!iso0 && iso0 >= a && iso0 <= b;
const diaDe = v => v ? chaveDia(v) : '';

function calcPeriodo(sc, a, b){
  const dias = lista(a, b), r = { a, b, dias, perf:0, topo:0, az:0, metros:0, tratados:0, obst:0, motivos:{}, porDia:{}, porEq:new Map() };
  dias.forEach(d=> r.porDia[d] = { perf:0, topo:0, az:0, metros:0 });
  const eq = id => { if(!id) id = '-'; if(!r.porEq.has(id)) r.porEq.set(id, { perf:0, topo:0, metros:0 }); return r.porEq.get(id); };
  sc.furos.forEach(f=>{
    const dp = f.perfilado ? diaDe(f.perfiladoEm) : '', dt = f.topografado ? diaDe(f.topografadoEm) : '', da = temAz(f) ? diaDe(f.azimuteEm) : '', dobs = f.obstruido ? diaDe(f.obstruidoEm) : '';
    if(dentro(dp, a, b)){ r.perf++; r.porDia[dp].perf++; eq(equipePerfEfetivaId(f)).perf++; }
    if(dentro(dt, a, b)){ r.topo++; r.porDia[dt].topo++; eq(equipeTopoEfetivaId(f)).topo++; }
    if(dentro(da, a, b)){ r.az++; r.porDia[da].az++; }
    if(dentro(dobs, a, b)){ r.obst++; const m = (f.obstruidoMotivo || 'sem causa informada').trim() || 'sem causa informada'; r.motivos[m] = (r.motivos[m] || 0) + 1; }
  });
  const idsEq = new Set(sc.eqs.map(e=> e.id));
  lancamentosEfetivos().forEach(l=>{ if(idsEq.has(l.equipeId) && l.metros && dentro(l.data, a, b)){ r.metros += l.metros; r.porDia[l.data].metros += l.metros; eq(l.equipeId).metros += l.metros; } });
  if(!r.metros){   // sem lançamento das equipes: usa a metragem real digitada nos furos (perfilado sem real conta o planejado)
    sc.furos.forEach(f=>{ const d = f.perfilado ? diaDe(f.perfiladoEm) : ''; const m = metrosPerfilFuro(f); if(dentro(d, a, b) && m > 0){ r.metros += m; r.porDia[d].metros += m; } });
  }
  sc.leques.forEach(c=>{ if(c.tratado && dentro(diaDe(c.tratadoEm), a, b)) r.tratados++; });
  r.manuais = 0; r.manuaisM = 0;   // tratamentos registrados à mão (fora do sistema)
  (typeof manuaisNoPeriodo === 'function' ? manuaisNoPeriodo(a, b, ap.proj) : []).forEach(m=>{ r.manuais += m.qtd || 1; r.manuaisM += m.metragem || 0; });
  r.tratados += r.manuais;
  return r;
}
function calcFrentes(sc, P){
  const lqPorAnel = new Map(); sc.leques.forEach(c=>{ if(!lqPorAnel.has(c.anelId)) lqPorAnel.set(c.anelId, new Set()); lqPorAnel.get(c.anelId).add(c.id); });
  const out = [];
  sc.an.forEach(a=>{
    if(ap.excl.includes(a.id)) return; // realce escondido: some só desta página; os totais continuam contando
    const ids = lqPorAnel.get(a.id); if(!ids) return;
    const fs = sc.furos.filter(f=> ids.has(f.checklistLequeId)); if(!fs.length) return;
    const g = progressoGeralFuros(fs);
    const perfP = fs.filter(f=> f.perfilado && dentro(diaDe(f.perfiladoEm), P.a, P.b)).length;
    const topoP = fs.filter(f=> f.topografado && dentro(diaDe(f.topografadoEm), P.a, P.b)).length;
    const lqs = sc.leques.filter(c=> c.anelId === a.id);
    const tratN = lqs.filter(c=> c.tratado).length, tratP = lqs.filter(c=> c.tratado && dentro(diaDe(c.tratadoEm), P.a, P.b)).length;
    out.push({ id:a.id, tratN, tratP, lq:lqs.length, nome:a.nome, nivel:a.nivel, projeto:a.projeto, detonado:!!a.detonado, total:fs.length, perf:fs.filter(f=> f.perfilado).length, topo:fs.filter(f=> f.topografado).length, obst:fs.filter(f=> f.obstruido).length,
      metrosP: Math.round(fs.filter(f=> f.perfilado && dentro(diaDe(f.perfiladoEm), P.a, P.b)).reduce((t, f)=> t + metrosPerfilFuro(f), 0) * 10) / 10,
      ult: (()=>{ let m = ''; fs.forEach(f=>[f.perfiladoEm, f.topografadoEm, f.azimuteEm].forEach(x=>{ const c = x ? diaDe(x) : ''; if(c > m) m = c; })); lqs.forEach(c=>{ const d = c.tratado && c.tratadoEm ? diaDe(c.tratadoEm) : ''; if(d > m) m = d; }); return m; })(),
      pct:g.pct, perfP, topoP, ganho:Math.round(((perfP + topoP) / (2 * fs.length)) * 1000) / 10 });
  });
  return out;
}
const DIAS_PARADA = 3;
function frentesParadas(){
  const hoje = dataISOLocal(new Date());
  return ap.d.frentes.filter(f=> !f.detonado && f.pct < 100 && f.ult).map(f=> ({ ...f, dias: Math.floor((new Date(hoje) - new Date(f.ult)) / 86400000) })).filter(f=> f.dias >= DIAS_PARADA).sort((a, b)=> b.dias - a.dias);
}
function realcesComObs(){
  const mot = lerMotivos();
  return ap.d.frentes.map(f=> ({ ...f, obs:String(mot['obs:' + f.id] || '').trim() })).filter(f=> f.obs);
}
function sParadas(n, t){
  const par = frentesParadas(), obs = realcesComObs(), dois = par.length && obs.length, mot = lerMotivos();
  const lst = par.slice(0, dois ? 3 : 7);
  const barra = f=> `<div class="ap-fr-p"><div class="ap-prog"><div style="width:${Math.min(100, f.pct)}%;background:${f.pct >= 100 ? COR.bom : COR.topo}"></div></div><b>${f.pct}%</b></div>`;
  const nome = f=> `<div class="ap-fr-n"><b>${esc(f.nome)}</b><small>${esc([f.nivel, f.projeto].filter(Boolean).join(' · '))}</small></div>`;
  const linP = lst.map(f=> { const m = String(mot[f.id] || '').trim(); return `<div class="ap-fr ap-pr">${nome(f)}${barra(f)}<div class="ap-fr-m"><b>${dma(f.ult)}</b><small>última movimentação</small></div><div class="ap-fr-g"><b style="color:${f.dias >= 7 ? COR.ruim : '#a8710a'}">${f.dias} dias</b><small>sem movimento</small></div><div class="ap-fr-mo ${m ? '' : 'vz'}">${m ? esc(m) : 'motivo não informado'}</div></div>`; }).join('');
  const cabP = `<div class="ap-fr ap-pr ap-fr-h"><div>Frente (realce)</div><div>Progresso</div><div>Última movimentação</div><div>Parada há</div><div>Motivo da parada</div></div>`;
  const linO = obs.slice(0, dois ? 3 : 7).map(f=> `<div class="ap-fr ap-ob">${nome(f)}${barra(f)}<div class="ap-fr-mo">${esc(f.obs)}</div></div>`).join('');
  const cabO = `<div class="ap-fr ap-ob ap-fr-h"><div>Frente (realce)</div><div>Progresso</div><div>Observação</div></div>`;
  const secP = par.length ? `<div class="ap-sec-t">Frentes paradas</div>${cabP}${linP}` : '';
  const secO = obs.length ? `<div class="ap-sec-t">Realces com observação</div>${cabO}${linO}` : '';
  const nota = par.length ? `<div class="ap-nota"><b>Aviso:</b> frentes sem perfilagem, topografia ou tratamento há ${DIAS_PARADA} dias ou mais, contados até hoje (não inclui concluídos ou detonados). Motivos e observações são preenchidos em ✎ Dificuldades e passos.</div>` : '';
  return moldura(par.length ? 'Frentes paradas' : 'Realces com observação', secP + (dois ? '<div class="ap-div"></div>' : '') + secO + nota, n, t);
}
function calcTudo(){
  const sc = escopo(ap.proj), P = calcPeriodo(sc, ap.ini, ap.fim), [pa, pb] = faixaAnterior(), Q = calcPeriodo(sc, pa, pb);
  const util = sc.furos.filter(f=> !f.obstruido);
  const resto = { perf:util.filter(f=> !f.perfilado).length, topo:util.filter(f=> !f.topografado).length, total:sc.furos.length };
  const prontos = sc.leques.filter(c=> c.liberado && !c.tratado).length;
  ap.d = { sc, P, Q, frentes:calcFrentes(sc, P), resto, prontos, geral:progressoGeralFuros(sc.furos) };
}

// ---------------- peças gráficas ----------------
function delta(a, b){
  if(!a && !b) return { txt:'—', cls:'igual' };
  if(!b) return { txt:'▲ novo', cls:'up' };
  const p = Math.round(((a - b) / b) * 100);
  return p === 0 ? { txt:'= igual', cls:'igual' } : { txt:(p > 0 ? '▲ +' : '▼ ') + Math.abs(p) + '%', cls:p > 0 ? 'up' : 'down' };
}
const pill = (a, b) => { const d = delta(a, b); return `<span class="ap-d ${d.cls}">${d.txt}</span>`; };
function teto(m){ if(m <= 4) return 4; const p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }

function svgBarrasDia(r, series, w, h){
  const pL = 34, pB = 44, pT = 26, pR = 8, n = r.dias.length, iw = w - pL - pR, ih = h - pT - pB;
  const max = teto(Math.max(1, ...r.dias.map(d=> Math.max(...series.map(s=> r.porDia[d][s.k])))));
  const gw = iw / n, bw = Math.min(30, (gw * 0.78) / series.length), y = v => pT + ih - (v / max) * ih;
  let s = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, system-ui, sans-serif">`;
  [0, .5, 1].forEach(t=>{ const v = max * t; s += `<line x1="${pL}" x2="${w - pR}" y1="${y(v)}" y2="${y(v)}" stroke="${COR.linha}" stroke-width="1"/><text x="${pL - 6}" y="${y(v) + 4}" font-size="12" fill="${COR.muted}" text-anchor="end">${num(v)}</text>`; });
  r.dias.forEach((d, i)=>{
    const cx = pL + gw * i + gw / 2, x0 = cx - (bw * series.length) / 2, dom = doIso(d).getDay() === 0;
    if(dom) s += `<rect x="${pL + gw * i + 2}" y="${pT}" width="${gw - 4}" height="${ih}" fill="${COR.suave}"/>`;
    series.forEach((se, j)=>{ const v = r.porDia[d][se.k], x = x0 + bw * j, bh = (v / max) * ih;
      if(v > 0){ s += `<rect x="${x}" y="${y(v)}" width="${bw - 2}" height="${bh}" rx="3" fill="${se.cor}"/>`; if(n <= 16) s += `<text x="${x + (bw - 2) / 2}" y="${y(v) - 5}" font-size="${n > 10 ? 11 : 13}" font-weight="700" fill="${COR.navy}" text-anchor="middle">${num(v)}</text>`; } });
    s += `<text x="${cx}" y="${h - pB + 18}" font-size="13" font-weight="700" fill="${dom ? '#999' : COR.navy}" text-anchor="middle">${dsem(d)}</text><text x="${cx}" y="${h - pB + 34}" font-size="12" fill="${COR.muted}" text-anchor="middle">${dm(d)}</text>`;
  });
  return s + '</svg>';
}
function svgLinhas(r, q, w, h, k){
  const pL = 34, pB = 40, pT = 22, pR = 14, n = r.dias.length, iw = w - pL - pR, ih = h - pT - pB;
  const tot = (R, d) => R.porDia[d] ? (k ? Math.round(R.porDia[d][k]) : R.porDia[d].perf + R.porDia[d].topo) : 0;
  const ser = r.dias.map((d, i)=> tot(r, d)), ant = r.dias.map((d, i)=> q.dias[i] ? tot(q, q.dias[i]) : 0);
  const max = teto(Math.max(1, ...ser, ...ant)), x = i => pL + (n === 1 ? iw / 2 : (iw * i) / (n - 1)), y = v => pT + ih - (v / max) * ih;
  let s = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, system-ui, sans-serif">`;
  [0, .5, 1].forEach(t=>{ const v = max * t; s += `<line x1="${pL}" x2="${w - pR}" y1="${y(v)}" y2="${y(v)}" stroke="${COR.linha}"/><text x="${pL - 6}" y="${y(v) + 4}" font-size="12" fill="${COR.muted}" text-anchor="end">${num(v)}</text>`; });
  const pts = a => a.map((v, i)=> `${x(i)},${y(v)}`).join(' ');
  s += `<polyline points="${pts(ant)}" fill="none" stroke="${COR.ant}" stroke-width="3" stroke-dasharray="7 6" stroke-linejoin="round"/>`;
  s += `<polyline points="${pts(ser)}" fill="none" stroke="${COR.navy}" stroke-width="4" stroke-linejoin="round"/>`;
  ser.forEach((v, i)=>{ s += `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="#fff" stroke="${COR.navy}" stroke-width="3"/>`; if(n <= 16) s += `<text x="${x(i)}" y="${y(v) - 10}" font-size="13" font-weight="700" fill="${COR.navy}" text-anchor="middle">${num(v)}</text>`; });
  ant.forEach((v, i)=>{ s += `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${COR.ant}"/>`; });
  r.dias.forEach((d, i)=>{ s += `<text x="${x(i)}" y="${h - 18}" font-size="13" font-weight="700" fill="${COR.navy}" text-anchor="middle">${dsem(d)}</text><text x="${x(i)}" y="${h - 3}" font-size="11" fill="${COR.muted}" text-anchor="middle">${dm(d)}</text>`; });
  return s + '</svg>';
}

// ---------------- slides ----------------
const subtitulo = () => `${dma(ap.ini)} a ${dma(ap.fim)}${ap.proj ? ' · ' + esc(ap.proj) : ' · todos os projetos'}`;
function moldura(titulo, corpo, n, total){
  return `<div class="ap-slide">${marca(0.05)}<div class="ap-topo"><div class="ap-tit">${titulo}</div><div class="ap-sub">${subtitulo()}</div></div><div class="ap-corpo">${corpo}</div><div class="ap-rodape"><span>Trust Soluções Geológicas · BlastHole Manager</span><span>${n} / ${total}</span></div></div>`;
}
function sCapa(){
  return `<div class="ap-slide ap-capa"><div class="ap-capa-faixa"></div><div class="ap-capa-logo">${logo(420)}</div><div class="ap-capa-txt"><div class="ap-capa-pre">TRUST SOLUÇÕES GEOLÓGICAS</div><div class="ap-capa-h">Relatório de produção</div><div class="ap-capa-p">${dma(ap.ini)} a ${dma(ap.fim)}</div><div class="ap-capa-s">Perfilagem de furos de lavra · ${esc(ap.proj || 'todos os projetos')}</div></div></div>`;
}
function kpi(rot, v, un, cor, a, b, rotAnt){ return `<div class="ap-kpi" style="border-top-color:${cor}"><div class="ap-kpi-r">${rot}</div><div class="ap-kpi-v">${num(v)}<small>${un}</small></div><div class="ap-kpi-c">${pill(v, b)} <span>${rotAnt}: ${num(b)}</span></div></div>`; }
function sProducao(n, t){
  const { P, Q } = ap.d, ra = rotuloAnterior();
  const ks = kpi('Furos perfilados', P.perf, 'furos', COR.perf, P.perf, Q.perf, ra) + kpi('Furos topografados', P.topo, 'furos', COR.topo, P.topo, Q.topo, ra) + kpi('Metros perfilados', P.metros, 'm', COR.navy, P.metros, Q.metros, ra) + kpi('Leques tratados', P.tratados, 'leques', '#6b5b95', P.tratados, Q.tratados, ra);
  const leg = `<div class="ap-leg"><i style="background:${COR.perf}"></i>Perfilados <i style="background:${COR.topo}"></i>Topografados</div>`;
  return moldura('Produção do período', `<div class="ap-kpis">${ks}</div><div class="ap-bloco"><div class="ap-bloco-t">Furos por dia ${leg}</div>${svgBarrasDia(P, [{ k:'perf', cor:COR.perf }, { k:'topo', cor:COR.topo }], 1180, 300)}</div>`, n, t);
}
function sMetros(n, t){
  const { P, Q } = ap.d, ra = rotuloAnterior(), mP = Math.round(P.metros), mQ = Math.round(Q.metros);
  const frase = mQ ? `No total, ${mP > mQ ? 'houve <b>aumento</b>' : mP < mQ ? 'houve <b>queda</b>' : 'os metros ficaram <b>iguais</b>'} de <b>${num(Math.abs(mP - mQ))} m</b> (${num(mQ)} → ${num(mP)} m) em relação ${artAnt() === 'a' ? 'à' : 'ao'} ${ra}.` : (mP ? `Foram <b>${num(mP)} m</b> no período; não há metros registrados n${artAnt()} ${ra} para comparar.` : 'Sem metros registrados no período.');
  return moldura('Metros por dia', `<div class="ap-bloco-t">Metros perfilados por dia</div><div style="display:flex;justify-content:center">${svgLinhas(P, Q, 1120, 380, 'metros')}</div><div class="ap-leg" style="justify-content:center"><i style="background:${COR.navy}"></i>Atual <i style="background:${COR.ant}"></i>${ra[0].toUpperCase() + ra.slice(1)} (${dm(Q.a)} a ${dm(Q.b)})</div><div class="ap-frase">${frase}</div>`, n, t);
}
function sComparacao(n, t){
  const { P, Q } = ap.d, ra = rotuloAnterior();
  const linhas = [['Perfilados', 'perf', COR.perf, 'furos'], ['Topografados', 'topo', COR.topo, 'furos'], ['Metros perfilados', 'metros', COR.navy, 'm'], ['Leques tratados', 'tratados', '#6b5b95', 'leques'], ['Furos obstruídos', 'obst', COR.ruim, 'furos']]
    .filter(([, k])=> P[k] || Q[k]);
  const barra = (v, mx, cor) => `<div class="ap-bar"><div style="width:${mx ? Math.max(v ? 2 : 0, (v / mx) * 100) : 0}%;background:${cor}"></div><b>${num(v)}</b></div>`;
  const tabela = linhas.length ? linhas.map(([rot, k, cor, un])=>{ const mx = Math.max(P[k], Q[k]); const inv = k === 'obst'; const d = delta(P[k], Q[k]); const cls = inv ? (d.cls === 'up' ? 'down' : d.cls === 'down' ? 'up' : d.cls) : d.cls;
    return `<div class="ap-cmp-l"><div class="ap-cmp-r">${rot}<small>${un}</small></div><div class="ap-cmp-b">${barra(P[k], mx, cor)}${barra(Q[k], mx, COR.ant)}</div><span class="ap-d ${cls}">${d.txt}</span></div>`; }).join('') : '<div class="ap-vazio">Sem produção registrada nos dois períodos.</div>';
  const fr = (a, b, rot) => { const t = a + b; return t; };
  const totP = P.perf + P.topo, totQ = Q.perf + Q.topo, dd = delta(totP, totQ);
  const frase = totQ ? `No total (perfilados + topografados), ${totP > totQ ? 'houve <b>aumento</b>' : totP < totQ ? 'houve <b>queda</b>' : 'a produção ficou <b>igual</b>'} de <b>${Math.abs(totP - totQ)} furos</b> (${num(totQ)} → ${num(totP)}) em relação ${artAnt() === 'a' ? 'à' : 'ao'} ${ra}.` : `Não há produção registrada n${artAnt()} ${ra} para comparar.`;
  return moldura(`Comparação com ${artAnt()} ${ra}`, `<div class="ap-cmp"><div class="ap-cmp-esq"><div class="ap-leg"><i style="background:${COR.navy}"></i>Período atual <i style="background:${COR.ant}"></i>${ra[0].toUpperCase() + ra.slice(1)} (${dm(Q.a)} a ${dm(Q.b)})</div>${tabela}</div><div class="ap-cmp-dir"><div class="ap-bloco-t">Furos por dia (perfilados + topografados)</div>${svgLinhas(P, Q, 560, 270)}<div class="ap-leg"><i style="background:${COR.navy}"></i>Atual <i style="background:${COR.ant}"></i>${ra[0].toUpperCase() + ra.slice(1)}</div><div class="ap-frase">${frase}</div></div></div>`, n, t);
}
function slidesFrentes(n0, t){
  const { frentes } = ap.d;
  const ativas = frentes.filter(f=> (f.perfP + f.topoP + f.tratP) > 0 || (f.pct < 100 && !f.detonado)).sort((a, b)=> (b.perfP + b.topoP + b.tratP) - (a.perfP + a.topoP + a.tratP) || b.pct - a.pct);
  const concl = frentes.length - ativas.length;
  const pg = []; for(let i = 0; i < ativas.length; i += 6) pg.push(ativas.slice(i, i + 6));
  if(!pg.length) pg.push([]);
  return pg.map((lst, k)=>{
    const lin = lst.map(f=>{ const cor = f.pct >= 100 ? COR.bom : COR.topo; return `<div class="ap-fr"><div class="ap-fr-n"><b>${esc(f.nome)}</b><small>${esc([f.nivel, f.projeto].filter(Boolean).join(' · '))}${f.detonado ? ' · 💥 detonado' : ''}</small></div>
      <div class="ap-fr-p"><div class="ap-prog"><div style="width:${Math.min(100, f.pct)}%;background:${cor}"></div></div><b>${f.pct}%</b></div>
      <div class="ap-fr-c"><span style="color:${COR.perf}">Perf.</span> ${f.perf}/${f.total}<br><span style="color:${COR.topo}">Topo.</span> ${f.topo}/${f.total}</div>
      <div class="ap-fr-t"><b>${f.tratN}/${f.lq}</b><small>${f.tratP ? '+' + f.tratP + ' no período' : 'leques tratados'}</small></div>
      <div class="ap-fr-m"><b>${f.metrosP > 0 ? num(f.metrosP) + ' m' : '—'}</b><small>perfilados</small></div>
      <div class="ap-fr-g"><b>${f.ganho > 0 ? '+' + num(f.ganho) + '%' : '—'}</b><small>${f.ganho > 0 ? 'do realce concluído<br>' : ''}${f.perfP} perf. · ${f.topoP} topo.</small></div></div>`; }).join('');
    const cab = `<div class="ap-fr ap-fr-h"><div>Frente (realce)</div><div>Progresso geral</div><div>Furos feitos</div><div>Leques tratados</div><div>Metros no período</div><div>Avanço no período<br><span style="font-weight:500;font-size:.8em">(% do realce)</span></div></div>`;
    const rod = `<div class="ap-nota">${concl ? `${concl} frente(s) já concluída(s) ou sem pendência não aparecem aqui. ` : ''}<b>Aviso:</b> esta página considera apenas os realces lançados no sistema.</div>`;
    return moldura(`Avanço das frentes${pg.length > 1 ? ` (${k + 1}/${pg.length})` : ''}`, lst.length ? cab + lin + rod : '<div class="ap-vazio">Nenhuma frente com furos no checklist.</div>' + rod, n0 + k, t);
  });
}
function lqRot(c){ return ((typeof PREFIXO !== 'undefined' && PREFIXO[c.tipo]) || 'LQ') + c.numero; }
function realcesTratados(){
  const { sc, P } = ap.d;
  return sc.an.map(a=>{
    const lqs = sc.leques.filter(c=> c.anelId === a.id);
    const noPer = lqs.filter(c=> c.tratado && dentro(diaDe(c.tratadoEm), P.a, P.b));
    const r = { dias:P.dias, porDia:{} }; P.dias.forEach(d=> r.porDia[d] = { trat:0 });
    noPer.forEach(c=>{ r.porDia[diaDe(c.tratadoEm)].trat++; });
    return { a, lqs, noPer, r, total:lqs.length, tratTot:lqs.filter(c=> c.tratado).length };
  }).filter(x=> x.noPer.length).sort((x, y)=> y.noPer.length - x.noPer.length || String(x.a.nome).localeCompare(String(y.a.nome)));
}
function sTratadosRealce(x, n, t){
  const { a, noPer, r, total, tratTot } = x, ra = rotuloAnterior();
  const pct = total ? Math.round((tratTot / total) * 100) : 0;
  const ks = `<div class="ap-kpis ap-kpis3"><div class="ap-kpi" style="border-top-color:#6b5b95"><div class="ap-kpi-r">Tratados no período</div><div class="ap-kpi-v">${noPer.length}<small>leques</small></div></div><div class="ap-kpi" style="border-top-color:${COR.topo}"><div class="ap-kpi-r">Tratados no realce</div><div class="ap-kpi-v">${tratTot}/${total}<small>leques</small></div></div><div class="ap-kpi" style="border-top-color:${pct >= 100 ? COR.bom : COR.topo}"><div class="ap-kpi-r">Realce tratado</div><div class="ap-kpi-v">${pct}<small>%</small></div></div></div>`;
  const lst = noPer.slice().sort((p, q)=> String(p.tratadoEm).localeCompare(String(q.tratadoEm))).map(c=> `<span class="ap-lqchip"><b>${esc(lqRot(c))}</b> ${dma(diaDe(c.tratadoEm))}</span>`).join('');
  const graf = `<div class="ap-bloco"><div class="ap-bloco-t">Leques tratados por dia <div class="ap-leg"><i style="background:#6b5b95"></i>Tratados</div></div>${svgBarrasDia(r, [{ k:'trat', cor:'#6b5b95' }], 1180, 250)}</div><div class="ap-lqs">${lst}</div>`;
  return moldura(`Leques tratados · ${esc(a.nome)}`, ks + graf, n, t);
}
function sEquipes(n, t){
  const { P, sc } = ap.d ? { P:ap.d.P, sc:ap.d.sc } : {};
  const dados = [...P.porEq.entries()].map(([id, v])=>{ const e = sc.eqs.find(x=> x.id === id); return { nome:e ? e.nome : 'Sem equipe marcada', perf:v.perf, topo:v.topo, metros:v.metros }; }).filter(d=> d.perf || d.topo || d.metros).sort((a, b)=> (b.perf + b.topo) - (a.perf + a.topo));
  if(!dados.length) return null;
  const mx = Math.max(1, ...dados.map(d=> d.perf + d.topo));
  const lin = dados.map((d, i)=> `<div class="ap-eq"><div class="ap-eq-n"><i style="background:${COR_EQ[i % COR_EQ.length]}"></i>${esc(d.nome)}</div><div class="ap-eq-b"><div style="width:${((d.perf + d.topo) / mx) * 100}%;background:${COR_EQ[i % COR_EQ.length]}"></div></div><div class="ap-eq-v"><b>${d.perf + d.topo}</b> furos<small>${d.perf} perf. · ${d.topo} topo.${d.metros ? ' · ' + num(d.metros) + ' m' : ''}</small></div></div>`).join('');
  return { html: moldura('Produção por equipe', lin + '<div class="ap-nota">Equipe vem da marcação feita no checklist (perfilagem e topografia) e dos metros lançados.</div>', n, t) };
}
function sUteis(n, t){
  const { P, Q, resto, prontos } = ap.d;
  const uteis = P.dias.filter(d=> doIso(d).getDay() !== 0), tot = d => P.porDia[d].perf + P.porDia[d].topo;
  const comProd = P.dias.filter(d=> tot(d) > 0), melhor = comProd.slice().sort((a, b)=> (P.porDia[b].perf + P.porDia[b].topo) - (P.porDia[a].perf + P.porDia[a].topo))[0];
  const media = uteis.length ? (P.perf + P.topo) / uteis.length : 0;
  const motivos = Object.entries(P.motivos).sort((a, b)=> b[1] - a[1]).slice(0, 3).map(([m, q])=> `${esc(m)} (${q})`).join(', ');
  const prev = (resto1, ritmo) => ritmo > 0 ? (resto1 === 0 ? 'concluído' : (() => { const dias = Math.ceil(resto1 / ritmo); return dias > 12 ? '~' + num(dias / 6) + ' semanas' : '~' + dias + ' dias úteis'; })()) : 'sem ritmo no período';
  const rPerf = uteis.length ? P.perf / uteis.length : 0, rTopo = uteis.length ? P.topo / uteis.length : 0;
  const card = (ic, tit, v, d) => `<div class="ap-card"><div class="ap-card-i">${ic}</div><div class="ap-card-t">${tit}</div><div class="ap-card-v">${v}</div><div class="ap-card-d">${d}</div></div>`;
  const cards = [
    card('⭐', 'Melhor dia', melhor ? `${dsem(melhor)} ${dm(melhor)}` : '—', melhor ? `${P.porDia[melhor].perf + P.porDia[melhor].topo} furos (${P.porDia[melhor].perf} perf. · ${P.porDia[melhor].topo} topo.)` : 'sem produção no período'),
    card('📅', 'Dias com produção', `${comProd.length} de ${P.dias.length}`, `média de ${num(media)} furos por dia útil (seg–sáb)`),
    card('🚧', 'Obstruídos / detonados', `${P.obst} furo(s)`, motivos ? 'Principais causas: ' + motivos : 'nenhum novo no período'),
    card('⚡', 'Tratamento', `${prontos} pronto(s)`, `${P.tratados} leque(s) tratado(s) no período${P.manuais ? ' (' + P.manuais + ' manual · ' + num(P.manuaisM) + ' m)' : ''} · ${prontos} aguardando tratamento agora`),
    card('🎯', 'Falta no total', `${resto.perf} perf. · ${resto.topo} topo.`, `de ${resto.total} furos no checklist (sem contar obstruídos)`),
    card('⏱', 'Previsão no ritmo atual', prev(resto.perf, rPerf), `perfilagem · topografia: ${prev(resto.topo, rTopo)}`)
  ].join('');
  return moldura('Informações úteis', `<div class="ap-cards">${cards}</div><div class="ap-nota">Previsão = furos que faltam ÷ média por dia útil do período escolhido. É estimativa: muda com obstruções e plano de perfuração.</div>`, n, t);
}
const LS_TXT = 'perfilagem-apres-txt-v1';
const CAMPOS = [['dif', '🚧', 'Maiores dificuldades da semana', '#c23b2f'], ['acoes', '💡', 'Oportunidades de alinhamento com a operação', '#2f6690'], ['passos', '🎯', 'Próximos passos da equipe', '#2f7d32']];
function chaveTxt(){ return LS_TXT + ':' + ap.ini + ':' + ap.fim + ':' + (ap.proj || ''); }
const vazioTxt = o => !(o && ((o.dif || '').trim() || (o.acoes || '').trim() || (o.passos || '').trim()));
function lerLS(k){ try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch(e){ return null; } }
// Texto do período; se esse período ainda não tem texto, mostra o último salvo (assim nada some ao mudar a semana, o projeto ou os realces).
// Textos gravados antes da sincronização (uma chave por período/projeto, sem data): acha o mais recente, preferindo o mesmo projeto.
function textoAntigo(){
  let melhor = null;
  try{ for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if(!k || k.indexOf(LS_TXT + ':') !== 0 || k === LS_TXT + ':ultimo') continue; const o = lerLS(k); if(vazioTxt(o)) continue;
    const m = k.slice(LS_TXT.length + 1).split(':'), peso = (m[2] || '') === (ap.proj || '') ? 2 : 1, fim = m[1] || '';
    if(!melhor || peso > melhor.peso || (peso === melhor.peso && fim > melhor.fim)) melhor = { o, peso, fim }; } }catch(e){}
  return melhor && melhor.o;
}
function lerTxt(){ const o = lerLS(chaveTxt()), u = lerLS(LS_TXT + ':ultimo'), x = !vazioTxt(o) ? o : (!vazioTxt(u) ? u : (textoAntigo() || {})); return { dif:x.dif || '', acoes:x.acoes || '', passos:x.passos || '' }; }
// Motivo de cada realce parado (id do realce -> texto). Vale até ser trocado, mesmo mudando o período.
function lerMotivos(){ const o = lerLS(chaveTxt()), u = lerLS(LS_TXT + ':ultimo'); return { ...((u && u.motivos) || {}), ...((o && o.motivos) || {}) }; }
function gravarTxt(o){
  const reg = { dif:o.dif, acoes:o.acoes, passos:o.passos, motivos:o.motivos || lerMotivos(), ts:new Date().toISOString() };
  try{ localStorage.setItem(chaveTxt(), JSON.stringify(reg)); localStorage.setItem(LS_TXT + ':ultimo', JSON.stringify(reg)); }catch(e){}
  enviarTxtNuvem(chaveTxt(), reg); enviarTxtNuvem('ultimo', reg);
}
// Nuvem: tabela apresentacao_textos (uma linha por chave). Falhas ficam só no aparelho e tentam de novo na próxima vez.
async function enviarTxtNuvem(chave, reg){
  try{
    if(typeof db === 'undefined' || !navigator.onLine) return;
    const campos = { dif:reg.dif, acoes:reg.acoes, passos:reg.passos, motivos:reg.motivos || {}, atualizado_em:reg.ts };
    const ex = await db.from('apresentacao_textos').select('id').eq('chave', chave).limit(1);
    if(ex.error) return;
    if(ex.data && ex.data[0]) await db.from('apresentacao_textos').update(campos).eq('id', ex.data[0].id);
    else await db.from('apresentacao_textos').insert({ chave, ...campos });
  }catch(e){}
}
async function puxarTxtNuvem(){
  try{
    if(typeof db === 'undefined' || !navigator.onLine) return false;
    const r = await db.from('apresentacao_textos').select('chave,dif,acoes,passos,motivos,atualizado_em').limit(500);
    if(r.error || !r.data) return false;
    let mudou = false;
    r.data.forEach(l=>{
      const k = l.chave === 'ultimo' ? LS_TXT + ':ultimo' : l.chave, loc = lerLS(k);
      if(!loc || !loc.ts || loc.ts < l.atualizado_em){ try{ localStorage.setItem(k, JSON.stringify({ dif:l.dif, acoes:l.acoes, passos:l.passos, motivos:l.motivos || {}, ts:l.atualizado_em })); mudou = true; }catch(e){} }
      else if(loc.ts > l.atualizado_em) enviarTxtNuvem(l.chave, loc);
    });
    return mudou;
  }catch(e){ return false; }
}
const temTxt = o => !!((o.dif || '').trim() || (o.acoes || '').trim() || (o.passos || '').trim());
const itens = t => String(t || '').split(/\n+/).map(x=> x.replace(/^\s*(?:[-•*–]|\d+\s*[.)\-–])\s*/, '').trim()).filter(Boolean);
function sFinal(n, t){
  const o = lerTxt();
  const col = CAMPOS.map(([k, ic, tit, cor])=>{ const l = itens(o[k]);
    return `<div class="ap-col"><div class="ap-col-h" style="background:${cor}">${ic} ${tit}</div><ol class="ap-col-l">${l.length ? l.map(x=> `<li>${esc(x)}</li>`).join('') : '<li class="vz">sem registro</li>'}</ol></div>`; }).join('');
  return moldura('Dificuldades e próximos passos', `<div class="ap-cols">${col}</div>`, n, t);
}
function sugestaoDificuldades(){
  const { P, Q } = ap.d, l = [];
  const mot = Object.entries(P.motivos).sort((a, b)=> b[1] - a[1]);
  if(P.obst) l.push(`${P.obst} furo(s) obstruído(s) no período` + (mot.length ? ': ' + mot.slice(0, 3).map(([m, q])=> `${m} (${q})`).join(', ') : ''));
  const a = P.perf + P.topo, b = Q.perf + Q.topo;
  if(b && a < b) l.push(`Produção de furos ${Math.round(((b - a) / b) * 100)}% menor que ${artAnt() === 'a' ? 'a' : 'o'} ${rotuloAnterior()} (${b} → ${a})`);
  if(ap.d.prontos) l.push(`${ap.d.prontos} leque(s) liberado(s) aguardando tratamento`);
  return l.join('\n');
}
function montarSlides(editavel){
  if(!ap.d) calcTudo();
  const eq = null, fr = slidesFrentes(0, 0); // "Produção por equipe" foi retirada da apresentação
  const comFinal = editavel || temTxt(lerTxt());
  const par = frentesParadas().length > 0 || realcesComObs().length > 0, trs = realcesTratados(), total = 1 + 3 + fr.length + trs.length + (par ? 1 : 0) + (comFinal ? 1 : 0);
  const out = [sCapa()];
  out.push(sProducao(2, total), sComparacao(3, total), sMetros(4, total));
  slidesFrentes(5, total).forEach(h=> out.push(h));
  let n = 5 + fr.length;
  trs.forEach(x=>{ out.push(sTratadosRealce(x, n, total)); n++; });
  if(par){ out.push(sParadas(n, total)); n++; }
  // "Produção por equipe" e "Informações úteis" foram retiradas da apresentação
  if(comFinal) out.push(sFinal(n, total));
  return out;
}

// ---------------- interface ----------------
const CSS = `
#ap-overlay{position:fixed;inset:0;z-index:9990;background:#0f0d18;display:none;flex-direction:column;color:#eee;font-family:"Segoe UI",system-ui,sans-serif}
#ap-overlay.on{display:flex}
#ap-overlay.ap-fs .ap-bar-topo,#ap-overlay:fullscreen .ap-bar-topo{display:none!important}#ap-overlay:-webkit-full-screen .ap-bar-topo{display:none}
.ap-bar-topo{display:flex;flex-wrap:nowrap;overflow-x:auto;gap:6px;align-items:flex-end;padding:6px 8px;background:#1d1c27;border-bottom:1px solid #383746}
.ap-bar-topo label{flex:0 1 auto;min-width:0;font-size:11px;color:#a3a2b3;display:flex;flex-direction:column;gap:2px}
.ap-bar-topo select,.ap-bar-topo input{height:36px;min-width:0;box-sizing:border-box;border-radius:8px;border:1px solid #454456;background:#262533;color:#eee;padding:0 8px;font-size:14px}
.ap-bar-topo button{flex:0 0 auto;height:36px;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;border-radius:8px;border:1px solid #5a5970;background:#262533;color:#eee;padding:0 9px;font-size:12.5px;font-weight:600;cursor:pointer}
.ap-bar-topo button.ap-pri{background:#ff431d;border-color:#ff431d;color:#fff}
.ap-bar-topo .ap-esp{flex:1}
#ap-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}
#ap-wrap{position:relative;box-shadow:0 10px 40px rgba(0,0,0,.5)}
#ap-wrap .ap-slide{transform-origin:top left;position:absolute;left:0;top:0}
.ap-nav{display:flex;gap:10px;align-items:center;justify-content:center;padding:8px;background:#1d1c27;border-top:1px solid #383746}
.ap-nav button{min-width:44px;min-height:40px;border-radius:8px;border:1px solid #5a5970;background:#262533;color:#eee;font-size:18px;cursor:pointer}
.ap-pontos{display:flex;gap:6px}.ap-pontos i{width:10px;height:10px;border-radius:50%;background:#555468;cursor:pointer}.ap-pontos i.on{background:#ff431d}
.ap-slide{width:1280px;height:720px;background:#fff;color:#191231;font-family:"Segoe UI",system-ui,sans-serif;overflow:hidden;position:relative;box-sizing:border-box}
.ap-topo{height:92px;background:#191231;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 44px;border-bottom:5px solid #ff431d}
.ap-tit{font-size:34px;font-weight:800;letter-spacing:.2px;flex:1}.ap-sub{font-size:17px;color:#cfcde0}.ap-capa-logo{position:absolute;right:-105px;bottom:-105px;z-index:2}.ap-marca{position:absolute;left:-95px;bottom:-95px;width:400px;height:400px;pointer-events:none}.ap-topo,.ap-corpo,.ap-rodape,.ap-capa-txt{z-index:1}.ap-corpo{position:relative}.ap-logo{display:inline-flex;align-items:center;justify-content:center;background:#fff;border-radius:50%;flex:none}.ap-logo img{width:86%;height:86%;display:block}
.ap-corpo{padding:20px 44px 0;height:560px;box-sizing:border-box}
.ap-rodape{position:absolute;left:0;right:0;bottom:0;height:40px;display:flex;justify-content:space-between;align-items:center;padding:0 44px;font-size:13px;color:#565668;border-top:1px solid #e0e0e7}
.ap-capa{background:#191231;color:#fff}.ap-capa-faixa{position:absolute;left:0;top:0;bottom:0;width:26px;background:#ff431d}
.ap-capa-txt{position:absolute;left:110px;top:190px;right:80px}.ap-capa-pre{font-size:18px;letter-spacing:4px;color:#ff8a70;font-weight:700}
.ap-capa-h{font-size:74px;font-weight:800;margin:14px 0 6px}.ap-capa-p{font-size:42px;color:#fff;font-weight:300}.ap-capa-s{font-size:22px;color:#cfcde0;margin-top:22px}
.ap-capa-pe{position:absolute;left:110px;bottom:40px;font-size:15px;color:#a3a2b3}
.ap-kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}.ap-kpis3{grid-template-columns:repeat(3,1fr)}.ap-lqs{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.ap-lqchip{border:1px solid #e0e0e7;border-radius:8px;padding:5px 10px;font-size:15px;background:#f4f4f8}.ap-lqchip b{color:#6b5b95}
.ap-kpi{border:1px solid #e0e0e7;border-top:6px solid;border-radius:10px;padding:10px 12px;background:#fff}
.ap-kpi-r{font-size:15px;color:#565668;font-weight:600}.ap-kpi-v{font-size:46px;font-weight:800;line-height:1.1}.ap-kpi-v small{font-size:16px;font-weight:600;color:#565668;margin-left:6px}
.ap-kpi-c{font-size:12px;color:#565668;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}
.ap-d{display:inline-block;padding:2px 9px;border-radius:99px;font-size:14px;font-weight:700;background:#eee;color:#565668;white-space:nowrap}
.ap-d.up{background:#e3f2e3;color:#2f7d32}.ap-d.down{background:#fbe3e0;color:#c23b2f}
.ap-bloco{margin-top:16px}.ap-bloco-t{font-size:18px;font-weight:700;margin-bottom:4px;display:flex;justify-content:space-between;align-items:center}
.ap-leg{font-size:14px;color:#565668;font-weight:600;display:flex;gap:6px;align-items:center;flex-wrap:wrap}.ap-leg i{display:inline-block;width:14px;height:14px;border-radius:3px;margin-left:10px}
.ap-cmp{display:grid;grid-template-columns:1fr 590px;gap:30px}
.ap-cmp-l{display:grid;grid-template-columns:150px 1fr 90px;gap:12px;align-items:center;padding:9px 0;border-bottom:1px solid #eee}
.ap-cmp-r{font-weight:700;font-size:17px}.ap-cmp-r small{display:block;font-weight:400;color:#565668;font-size:12px}
.ap-bar{display:flex;align-items:center;gap:8px;height:22px;margin:2px 0}.ap-bar div{height:16px;border-radius:4px;min-width:0}.ap-bar b{font-size:15px}
.ap-cmp-b{min-width:0}.ap-frase{margin-top:12px;font-size:17px;line-height:1.4;background:#f4f4f8;border-radius:10px;padding:12px 14px}
.ap-vazio{padding:50px;text-align:center;color:#565668;font-size:20px}
.ap-fr{display:grid;grid-template-columns:260px 1fr 118px 118px 118px 150px;gap:14px;align-items:center;padding:9px 0;border-bottom:1px solid #eee}
.ap-pr{grid-template-columns:230px 150px 140px 110px 1fr;gap:14px}.ap-ob{grid-template-columns:230px 150px 1fr;gap:14px}.ap-sec-t{font-size:18px;font-weight:800;color:#191231;margin:2px 0 4px}.ap-div{height:0;border-top:3px solid #d9d7e6;margin:14px 0 10px}.ap-fr-mo{font-size:16px;line-height:1.3;color:#191231}.ap-fr-mo.vz{color:#9a99aa;font-style:italic}.ap-fr-h{font-size:13px;font-weight:700;color:#565668;text-transform:uppercase;letter-spacing:1px;padding-bottom:6px}
.ap-fr-n{min-width:0}.ap-fr-n b{font-size:19px;display:block;overflow-wrap:anywhere;line-height:1.15}.ap-fr-t b{font-size:20px;display:block;color:#6b5b95}.ap-fr-t small{color:#565668;font-size:13px}.ap-fr-n small{color:#565668;font-size:13px}
.ap-fr-p{display:flex;align-items:center;gap:10px}.ap-fr-p b{font-size:22px;min-width:56px;text-align:right}
.ap-prog{flex:1;height:20px;background:#ececf2;border-radius:10px;overflow:hidden}.ap-prog div{height:100%;border-radius:10px}
.ap-fr-m b{font-size:20px;display:block;color:#191231}.ap-fr-m small{color:#565668;font-size:13px}.ap-fr-c{font-size:15px;line-height:1.5}.ap-fr-g b{font-size:20px;display:block;color:#2f7d32}.ap-fr-g small{color:#565668;font-size:13px}
.ap-nota{margin-top:12px;font-size:14px;color:#565668;font-style:italic}
.ap-eq{display:grid;grid-template-columns:230px 1fr 300px;gap:16px;align-items:center;padding:12px 0;border-bottom:1px solid #eee}
.ap-eq-n{font-size:22px;font-weight:700;display:flex;align-items:center;gap:10px}.ap-eq-n i{width:16px;height:16px;border-radius:4px}
.ap-eq-b{height:26px;background:#ececf2;border-radius:6px;overflow:hidden}.ap-eq-b div{height:100%;border-radius:6px}
.ap-eq-v{font-size:22px}.ap-eq-v small{display:block;font-size:14px;color:#565668}
.ap-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.ap-card{border:1px solid #e0e0e7;border-radius:12px;padding:16px 18px;background:#fafafc;min-height:195px}
.ap-card-i{font-size:28px}.ap-card-t{font-size:15px;font-weight:700;color:#565668;text-transform:uppercase;letter-spacing:.8px;margin-top:2px}
.ap-card-v{font-size:34px;font-weight:800;margin:6px 0}.ap-card-d{font-size:15px;color:#565668;line-height:1.35}
.ap-cols{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.ap-col{border:1px solid #e0e0e7;border-radius:12px;overflow:hidden;background:#fff;height:490px}
.ap-col-h{color:#fff;font-size:21px;font-weight:800;padding:0 18px;height:84px;box-sizing:border-box;display:flex;align-items:center;line-height:1.2}
.ap-col-l{margin:0;padding:14px 18px 0 38px;font-size:20px;line-height:1.35}.ap-col-l li{margin-bottom:10px}.ap-col-l li::marker{font-weight:800}.ap-col-l li.vz{color:#9a99aa;list-style:none;margin-left:-20px}
#ap-ed{position:absolute;inset:0;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;z-index:5;padding:12px}
#ap-ed.on{display:flex}#ap-ed .ap-ed-c{background:#1d1c27;border:1px solid #454456;border-radius:12px;padding:16px;width:min(900px,100%);max-height:100%;overflow:auto}
#ap-ed .ap-mot{margin:6px 0}#ap-ed .ap-mot span{display:block;font-size:13px;font-weight:400;margin-bottom:3px;color:#d6d5e2}#ap-ed .ap-mot input{width:100%;box-sizing:border-box;border-radius:8px;border:1px solid #454456;background:#262533;color:#eee;padding:8px 10px;font-size:15px;font-family:inherit}#ap-ed h3{margin:0 0 4px;font-size:18px}#ap-ed p{margin:0 0 10px;font-size:13px;color:#a3a2b3}
#ap-ed label{display:block;font-size:14px;font-weight:700;margin:10px 0 4px}
#ap-ed textarea{width:100%;min-height:92px;box-sizing:border-box;border-radius:8px;border:1px solid #454456;background:#262533;color:#eee;padding:8px 10px;font-size:15px;font-family:inherit;resize:vertical}
#ap-ed .ap-ed-b{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}
#ap-ed button{min-height:40px;border-radius:8px;border:1px solid #5a5970;background:#262533;color:#eee;padding:0 14px;font-weight:600;cursor:pointer}
#ap-ed button.ap-pri{background:#ff431d;border-color:#ff431d;color:#fff}
#ap-rc{position:absolute;inset:0;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;z-index:5;padding:12px}
#ap-rc.on{display:flex}#ap-rc .ap-ed-c{background:#1d1c27;border:1px solid #454456;border-radius:12px;padding:16px;width:min(620px,100%);max-height:100%;overflow:auto}
#ap-rc h3{margin:0 0 4px;font-size:18px}#ap-rc p{margin:0 0 10px;font-size:13px;color:#a3a2b3}
#ap-rc .ap-ed-b{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}
#ap-rc button{min-height:40px;border-radius:8px;border:1px solid #5a5970;background:#262533;color:#eee;padding:0 14px;font-weight:600;cursor:pointer}
#ap-rc button.ap-pri{background:#ff431d;border-color:#ff431d;color:#fff}
#ap-rc label.ap-rc-i{display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid #3a394a;font-size:15px;cursor:pointer}
#ap-rc label.ap-rc-i input{width:20px;height:20px;accent-color:#ff431d}#ap-rc label.ap-rc-i small{color:#a3a2b3;margin-left:auto}
@media print{#ap-overlay{display:none!important}}
`;
function injetarCss(){ if(document.getElementById('ap-css')) return; const s = document.createElement('style'); s.id = 'ap-css'; s.textContent = CSS; document.head.appendChild(s); }

function montarOverlay(){
  if(document.getElementById('ap-overlay')) return;
  injetarCss();
  const projs = (typeof projetos !== 'undefined' ? projetos : []).map(p=> p.nome);
  const o = document.createElement('div'); o.id = 'ap-overlay'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Apresentação semanal');
  o.innerHTML = `<div class="ap-bar-topo">
    <label>Período<select id="ap-preset"><option value="ant">Semana passada</option><option value="atual">Esta semana</option><option value="7d">Últimos 7 dias</option><option value="14d">Últimos 14 dias</option><option value="mes">Mês atual</option><option value="custom">Escolher datas…</option></select></label>
    <button type="button" id="ap-menos" title="volta um período">◀</button>
    <label>De<input type="date" id="ap-ini"></label><label>Até<input type="date" id="ap-fim"></label>
    <button type="button" id="ap-mais" title="avança um período">▶</button>
    <label>Projeto da apresentação<select id="ap-proj"><option value="">Todos</option>${projs.map(p=> `<option value="${esc(p)}">${esc(p)}</option>`).join('')}</select></label>
    <button type="button" id="ap-rc-btn" title="escolher quais realces aparecem na página de avanço das frentes">☑ Realces</button>
    <span class="ap-esp"></span>
    <button type="button" id="ap-txt" title="escrever as dificuldades, as oportunidades de alinhamento e os próximos passos">✎ Dificuldades e passos</button>
    <button type="button" id="ap-tela" title="tela cheia (F)">⛶ Tela cheia</button>
    <button type="button" class="ap-pri" id="ap-pdf">⬇ Baixar PDF</button>
    <button type="button" id="ap-fechar" title="Esc">✕ Fechar</button></div>
    <div id="ap-stage"><div id="ap-wrap"></div></div>
    <div id="ap-ed"><div class="ap-ed-c"><h3>Dificuldades e próximos passos</h3><p>Uma linha por item. Aparece no último slide e no PDF deste período e projeto.</p>
      <label for="ap-ed-dif">🚧 Maiores dificuldades da semana <button type="button" id="ap-ed-sug" style="min-height:28px;font-size:12px;margin-left:8px">sugerir com os dados</button></label><textarea id="ap-ed-dif"></textarea>
      <label for="ap-ed-acoes">💡 Oportunidades de alinhamento com a operação</label><textarea id="ap-ed-acoes"></textarea>
      <label for="ap-ed-passos">🎯 Próximos passos da equipe</label><textarea id="ap-ed-passos"></textarea>
      <label>⏸ Motivo de cada realce parado <small style="font-weight:400;color:#a3a2b3">(aparece no slide "Frentes paradas")</small></label><div id="ap-ed-mot"></div>
      <label>📝 Observação por realce <small style="font-weight:400;color:#a3a2b3">(só os realces com texto entram no slide "Frentes paradas", em uma seção abaixo. Ex.: realce em 100% porque só os perfilados foram lançados)</small></label><div id="ap-ed-obs"></div>
      <div class="ap-ed-b"><button type="button" id="ap-ed-cancel">Cancelar</button><button type="button" class="ap-pri" id="ap-ed-ok">Salvar</button></div></div></div>
    <div id="ap-rc"><div class="ap-ed-c"><h3>Realces no avanço das frentes</h3><p>Marque os realces que devem aparecer na página de avanço das frentes. Os totais de metros e topografia continuam contando todos.</p>
      <div class="ap-ed-b" style="justify-content:flex-start;margin:0 0 8px"><button type="button" id="ap-rc-todos">Marcar todos</button><button type="button" id="ap-rc-nenhum">Desmarcar todos</button></div>
      <div id="ap-rc-lista"></div>
      <div class="ap-ed-b"><button type="button" class="ap-pri" id="ap-rc-ok">Pronto</button></div></div></div>
    <div class="ap-nav"><button type="button" id="ap-ant">‹</button><div class="ap-pontos" id="ap-pontos"></div><button type="button" id="ap-prox">›</button></div>`;
  document.body.appendChild(o);
  const $ = id => document.getElementById(id);
  $('ap-preset').onchange = ()=>{ const p = $('ap-preset').value; ap.preset = p; const f = faixaDoPreset(p); if(f){ [ap.ini, ap.fim] = f; } salvarEstado(); recalcular(); };
  const datas = ()=>{ const a = $('ap-ini').value, b = $('ap-fim').value; if(!a || !b) return; if(b < a){ showToast('A data final precisa ser igual ou depois da inicial.', { tipo:'aviso' }); return; } if(nDias(a, b) > 62){ showToast('Intervalo máximo: 62 dias.', { tipo:'aviso' }); return; } ap.preset = 'custom'; ap.ini = a; ap.fim = b; salvarEstado(); recalcular(); };
  $('ap-ini').onchange = datas; $('ap-fim').onchange = datas;
  const passo = s => { const n = nDias(ap.ini, ap.fim); ap.preset = 'custom'; ap.ini = somaDias(ap.ini, s * n); ap.fim = somaDias(ap.fim, s * n); salvarEstado(); recalcular(); };
  $('ap-menos').onclick = ()=> passo(-1); $('ap-mais').onclick = ()=> passo(1);
  $('ap-proj').onchange = ()=>{ ap.proj = $('ap-proj').value; salvarEstado(); recalcular(); };
  const rcLista = ()=> aneis.filter(a=> !a.foraEstatisticas && (!ap.proj || a.projeto === ap.proj)).sort((x, y)=> String(x.nome).localeCompare(String(y.nome), 'pt-BR', { numeric:true }));
  const rcRotulo = ()=>{ const t = rcLista(), n = t.filter(a=> !ap.excl.includes(a.id)).length; $('ap-rc-btn').textContent = `☑ Realces (${n}/${t.length})`; };
  const rcDesenhar = ()=>{ $('ap-rc-lista').innerHTML = rcLista().map(a=> `<label class="ap-rc-i"><input type="checkbox" data-id="${esc(a.id)}" ${ap.excl.includes(a.id) ? '' : 'checked'}><span>${esc(a.nome)}${a.detonado ? ' 💥' : ''}</span><small>${esc(a.projeto || '')}</small></label>`).join('') || '<p>Nenhum realce neste projeto.</p>';
    $('ap-rc-lista').querySelectorAll('input').forEach(i=> i.onchange = ()=>{ const id = i.dataset.id; ap.excl = ap.excl.filter(x=> x !== id); if(!i.checked) ap.excl.push(id); salvarEstado(); rcRotulo(); recalcular(); }); };
  $('ap-rc-btn').onclick = ()=>{ rcDesenhar(); $('ap-rc').classList.add('on'); };
  $('ap-rc-ok').onclick = ()=> $('ap-rc').classList.remove('on');
  $('ap-rc-todos').onclick = ()=>{ const ids = rcLista().map(a=> a.id); ap.excl = ap.excl.filter(x=> !ids.includes(x)); salvarEstado(); rcDesenhar(); rcRotulo(); recalcular(); };
  $('ap-rc-nenhum').onclick = ()=>{ const ids = rcLista().map(a=> a.id); ap.excl = [...new Set([...ap.excl, ...ids])]; salvarEstado(); rcDesenhar(); rcRotulo(); recalcular(); };
  ap.rcRotulo = rcRotulo;
  $('ap-ant').onclick = ()=> ir(ap.i - 1); $('ap-prox').onclick = ()=> ir(ap.i + 1);
  const edMotivos = ()=>{ const par = frentesParadas(), mot = lerMotivos();
    $('ap-ed-mot').innerHTML = par.length ? par.map(f=> `<div class="ap-mot"><span><b>${esc(f.nome)}</b> · parado há ${f.dias} dias</span><input type="text" maxlength="200" data-id="${esc(f.id)}" value="${esc(mot[f.id] || '')}" placeholder="ex.: área em contenção (infra) e Rock Bolt operando"></div>`).join('') : '<p style="margin:0">Nenhuma frente parada há ' + DIAS_PARADA + ' dias ou mais.</p>'; };
  const edObs = ()=>{ const mot = lerMotivos();
    $('ap-ed-obs').innerHTML = ap.d.frentes.map(f=> `<div class="ap-mot"><span><b>${esc(f.nome)}</b> · ${f.pct}%</span><input type="text" maxlength="200" data-obs="${esc(f.id)}" value="${esc(mot['obs:' + f.id] || '')}" placeholder="sem observação"></div>`).join(''); };
  const edAbrir = ()=>{ const t = lerTxt(); $('ap-ed-dif').value = t.dif; $('ap-ed-acoes').value = t.acoes; $('ap-ed-passos').value = t.passos; edMotivos(); edObs(); $('ap-ed').classList.add('on'); $('ap-ed-dif').focus(); };
  const edFechar = ()=> $('ap-ed').classList.remove('on');
  $('ap-txt').onclick = edAbrir; $('ap-ed-cancel').onclick = edFechar;
  $('ap-ed-sug').onclick = ()=>{ const s0 = sugestaoDificuldades(); if(!s0){ showToast('Sem dados que indiquem dificuldades neste período.', { tipo:'aviso' }); return; } const e = $('ap-ed-dif'); e.value = (e.value.trim() ? e.value.trim() + '\n' : '') + s0; };
  $('ap-ed-ok').onclick = ()=>{ const mot = lerMotivos(); $('ap-ed-mot').querySelectorAll('input[data-id]').forEach(i=>{ const v = i.value.trim(); if(v) mot[i.dataset.id] = v; else delete mot[i.dataset.id]; }); $('ap-ed-obs').querySelectorAll('input[data-obs]').forEach(i=>{ const v = i.value.trim(), k = 'obs:' + i.dataset.obs; if(v) mot[k] = v; else delete mot[k]; }); gravarTxt({ dif:$('ap-ed-dif').value, acoes:$('ap-ed-acoes').value, passos:$('ap-ed-passos').value, motivos:mot }); edFechar(); recalcular(); ir(ap.slides.length - 1); showToast('Salvo no último slide.', { tipo:'ok' }); };
  $('ap-fechar').onclick = fechar; $('ap-pdf').onclick = baixarPdf;
  document.addEventListener('fullscreenchange', ()=>{
    const fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    const bar = o.querySelector('.ap-bar-topo'); if(bar) bar.style.display = fs ? 'none' : '';
    o.classList.toggle('ap-fs', fs);
    if(ap.aberto) setTimeout(escalar, 60);
  });
  $('ap-tela').onclick = ()=>{ if(document.fullscreenElement) document.exitFullscreen(); else if(o.requestFullscreen) o.requestFullscreen().catch(()=>{}); };
  document.addEventListener('keydown', e=>{
    if(!ap.aberto) return;
    const edit = e.target && (e.target.isContentEditable || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName));
    if(e.key === 'Escape' && !document.fullscreenElement){ const ed = $('ap-ed'), rc = $('ap-rc'); if(ed && ed.classList.contains('on')) ed.classList.remove('on'); else if(rc && rc.classList.contains('on')) rc.classList.remove('on'); else fechar(); return; }
    if(edit) return;
    if(['ArrowRight', 'PageDown', ' '].includes(e.key)){ e.preventDefault(); ir(ap.i + 1); }
    else if(['ArrowLeft', 'PageUp'].includes(e.key)){ e.preventDefault(); ir(ap.i - 1); }
    else if(e.key === 'Home') ir(0); else if(e.key === 'End') ir(ap.slides.length - 1);
    else if(e.key === 'f' || e.key === 'F') $('ap-tela').click();
  });
  let x0 = null; const st = $('ap-stage');
  st.addEventListener('touchstart', e=>{ x0 = e.touches[0].clientX; }, { passive:true });
  st.addEventListener('touchend', e=>{ if(x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if(Math.abs(dx) > 60 && !(e.target.isContentEditable)) ir(ap.i + (dx < 0 ? 1 : -1)); }, { passive:true });
  window.addEventListener('resize', ()=>{ if(ap.aberto) escalar(); });
}
function salvarEstado(){ try{ localStorage.setItem(LS, JSON.stringify({ preset:ap.preset, ini:ap.ini, fim:ap.fim, proj:ap.proj, excl:ap.excl })); }catch(e){} }
function lerEstado(){
  let s = null; try{ s = JSON.parse(localStorage.getItem(LS) || 'null'); }catch(e){}
  ap.proj = (s && typeof s.proj === 'string') ? s.proj : ((typeof configApp !== 'undefined' && configApp.projetoAtivo) || '');
  ap.excl = (s && Array.isArray(s.excl)) ? s.excl : [];
  ap.preset = (s && s.preset) || 'ant';
  const f = ap.preset !== 'custom' ? faixaDoPreset(ap.preset) : null;
  if(f) [ap.ini, ap.fim] = f; else if(s && s.ini && s.fim){ ap.ini = s.ini; ap.fim = s.fim; ap.preset = 'custom'; } else { ap.preset = 'ant'; [ap.ini, ap.fim] = faixaDoPreset('ant'); }
}
function recalcular(){
  const $ = id => document.getElementById(id);
  $('ap-preset').value = ap.preset; $('ap-ini').value = ap.ini; $('ap-fim').value = ap.fim; $('ap-proj').value = ap.proj; if(ap.rcRotulo) ap.rcRotulo();
  calcTudo(); ap.slides = montarSlides(true); if(ap.i >= ap.slides.length) ap.i = ap.slides.length - 1;
  $('ap-pontos').innerHTML = ap.slides.map((_, i)=> `<i data-i="${i}" class="${i === ap.i ? 'on' : ''}"></i>`).join('');
  $('ap-pontos').querySelectorAll('i').forEach(i=> i.onclick = ()=> ir(+i.dataset.i));
  desenhar();
}
function ir(i){ ap.i = Math.max(0, Math.min(ap.slides.length - 1, i)); document.querySelectorAll('#ap-pontos i').forEach((e, k)=> e.classList.toggle('on', k === ap.i)); desenhar(); }
function desenhar(){ const w = document.getElementById('ap-wrap'); w.innerHTML = ap.slides[ap.i] || ''; escalar(); }
function escalar(){
  const st = document.getElementById('ap-stage'), w = document.getElementById('ap-wrap'); if(!st || !w) return;
  const k = Math.min((st.clientWidth - 16) / W, (st.clientHeight - 16) / H);
  w.style.width = Math.round(W * k) + 'px'; w.style.height = Math.round(H * k) + 'px';
  const s = w.firstElementChild; if(s) s.style.transform = `scale(${k})`;
}
function listaProjetos(){
  const n = new Set((typeof projetos !== 'undefined' ? projetos : []).map(p=> p.nome));
  aneis.forEach(a=>{ if(a.projeto) n.add(a.projeto); });
  return [...n].filter(Boolean).sort((a, b)=> a.localeCompare(b, 'pt-BR'));
}
function abrir(){
  if(typeof aneis === 'undefined') return;
  montarOverlay(); lerEstado();
  const sp = document.getElementById('ap-proj'); if(sp) sp.innerHTML = '<option value="">Todos os projetos</option>' + listaProjetos().map(p=> `<option value="${esc(p)}">${esc(p)}</option>`).join(''); ap.i = 0; ap.aberto = true;
  document.getElementById('ap-overlay').classList.add('on'); document.body.style.overflow = 'hidden';
  recalcular();
  puxarTxtNuvem().then(m=>{ if(m && ap.aberto && !document.getElementById('ap-ed').classList.contains('on')) recalcular(); });
  if(window.innerHeight > window.innerWidth) showToast('Gire o aparelho para ver o slide maior.', { tipo:'aviso' });
}
function fechar(){ ap.aberto = false; if(document.fullscreenElement) document.exitFullscreen(); const o = document.getElementById('ap-overlay'); if(o) o.classList.remove('on'); document.body.style.overflow = ''; }

async function baixarPdf(){
  const btn = document.getElementById('ap-pdf');
  if(typeof html2canvas !== 'function' || !window.jspdf){ showToast('A biblioteca de PDF não carregou (precisa de internet na primeira vez).', { tipo:'aviso' }); return; }
  btn.disabled = true; const rot = btn.textContent; btn.textContent = 'Gerando…';
  const off = document.createElement('div'); off.style.cssText = 'position:fixed;left:-20000px;top:0;width:1280px;height:720px;'; document.body.appendChild(off);
  try{
    const sl = montarSlides(false);
    if(!temTxt(lerTxt())) showToast('A página de dificuldades e passos não entra no PDF porque está vazia. Preencha em ✎ Dificuldades e passos.', { tipo:'aviso' });
    const pdf = new window.jspdf.jsPDF({ orientation:'landscape', unit:'px', format:[W, H], hotfix:['px_scaling'], compress:true });
    for(let i = 0; i < sl.length; i++){
      off.innerHTML = sl[i];
      await Promise.all([...off.querySelectorAll('img')].map(im=> im.decode ? im.decode().catch(()=>{}) : (im.complete ? 0 : new Promise(r=>{ im.onload = im.onerror = r; }))));
      await new Promise(r=> requestAnimationFrame(()=> requestAnimationFrame(r)));
      const canvas = await html2canvas(off.firstElementChild, { scale:1.5, backgroundColor:'#ffffff', width:W, height:H, windowWidth:W });
      if(i) pdf.addPage([W, H], 'landscape');
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, W, H);
    }
    pdf.save(`producao_${ap.ini}_a_${ap.fim}.pdf`);
    showToast('PDF da apresentação gerado.', { tipo:'ok' });
  }catch(e){ console.error(e); showToast('Não consegui gerar o PDF: ' + (e && e.message || e), { tipo:'aviso' }); }
  finally{ off.remove(); btn.disabled = false; btn.textContent = rot; }
}

function injetarBotao(){
  const topo = document.querySelector('#view-infografico .view-card-header'); if(!topo || document.getElementById('btn-apresentacao')) return;
  const b = document.createElement('button'); b.type = 'button'; b.id = 'btn-apresentacao'; b.className = 'steel';
  b.title = 'monta slides da semana (ou do intervalo que você escolher) para apresentar'; b.textContent = '📽 Apresentação';
  b.addEventListener('click', abrir);
  const ref = document.getElementById('btn-baixar-imagem-infografico'); topo.insertBefore(b, ref || null);
}
injetarBotao();
window.abrirApresentacaoSemanal = abrir;
})();
