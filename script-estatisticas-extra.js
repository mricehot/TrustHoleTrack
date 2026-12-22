// ---------- Produção das equipes (Infográfico) + estatísticas por realce (aba Realces) ----------
(function(){
const CP = '#2f7d32', CT = '#2f6690', CA = '#c9962b'; // perfilado, topografado, azimute
const num = n => (Math.round(n * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits:1 });
const dd = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7);

// ===== 1) Produção das equipes =====
let pePeriodo = 'semana';
function periodoPE(k){
  const hoje = new Date(), iso = d => dataISOLocal(d);
  if(k === 'hoje'){ const h = iso(hoje); return { a:h, b:h, rot:'Hoje · ' + dd(h) }; }
  const sem = inicioDaSemana(new Date());
  if(k === 'semana'){ const f = new Date(sem); f.setDate(f.getDate() + 6); return { a:iso(sem), b:iso(f), rot:'Esta semana · ' + dd(iso(sem)) + ' a ' + dd(iso(f)) }; }
  if(k === 'passada'){ const i = new Date(sem); i.setDate(i.getDate() - 7); const f = new Date(i); f.setDate(f.getDate() + 6); return { a:iso(i), b:iso(f), rot:'Semana passada · ' + dd(iso(i)) + ' a ' + dd(iso(f)) }; }
  const i = new Date(hoje.getFullYear(), hoje.getMonth(), 1), f = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);
  return { a:iso(i), b:iso(f), rot:'Este mês · ' + dd(iso(i)) + ' a ' + dd(iso(f)) };
}
function calcPE(k){
  const P = periodoPE(k), lista = equipesDoProjeto(), ids = new Set(lista.map(e => e.id));
  const efet = lancamentosEfetivos().filter(l => ids.has(l.equipeId));
  const lin = new Map(); const get = id => { if(id !== '-' && !ids.has(id)) id = '-'; if(!lin.has(id)) lin.set(id, { id, perf:0, topo:0, az:0, metros:0, pontos:0, mperf:0 }); return lin.get(id); };
  lista.forEach(e => { const r = get(e.id), pr = producaoEquipe(e.id, P.a, P.b, efet); r.metros = pr.metros; r.pontos = Math.round(pr.pontosExatos); });
  const dentro = iso => { if(!iso) return false; const c = chaveDia(iso); return c >= P.a && c <= P.b; };
  checklistFurosNoEscopoAtual().forEach(f => {
    if(f.obstruido) return;
    if(f.perfilado && dentro(f.perfiladoEm)) { const r = get(equipePerfEfetivaId(f) || '-'); r.perf++; r.mperf += (typeof metrosPerfilFuro === 'function' ? metrosPerfilFuro(f) : (Number(f.metragem) || 0)); }
    if(f.topografado && dentro(f.topografadoEm)) get(equipeTopoEfetivaId(f) || '-').topo++;
    if(f.azimuteOk && dentro(f.azimuteEm)) get(f.equipeAzId || '-').az++;
  });
  const rows = [...lin.values()].map(r => { const e = lista.find(x => x.id === r.id); return { ...r, nome: e ? e.nome : 'Sem equipe marcada', sem: !e, total: r.perf + r.topo + r.az }; })
    .filter(r => r.total || r.metros || r.pontos || !r.sem).sort((x, y) => (x.sem - y.sem) || (y.mperf - x.mperf) || (y.total - x.total));
  return { P, rows };
}
function htmlPE(k){
  const { P, rows } = calcPE(k), mx = Math.max(1, ...rows.map(r => r.mperf));
  const abas = `<div class="home-modo" role="group" aria-label="Período">` + [['hoje', 'Hoje'], ['semana', 'Semana'], ['mes', 'Mês']]
    .map(([v, t]) => `<button type="button" class="${k === v ? 'steel' : 'ghost'}" aria-pressed="${k === v}" data-pe="${v}">${t}</button>`).join('') + `</div>`;
  const tot = rows.reduce((t, r) => ({ p:t.p + r.perf, t:t.t + r.topo, a:t.a + r.az, m:t.m + r.metros, mp:t.mp + r.mperf }), { p:0, t:0, a:0, m:0, mp:0 });
  const linhas = rows.map(r => {
    const w = (r.mperf / mx * 100).toFixed(1) + '%';
    return `<div class="pe-lin ${r.sem ? 'pe-sem' : ''}"><div class="pe-top"><b>${escHtml(r.nome)}</b><span class="pe-tot">${num(r.mperf)}<small> m perfilados</small></span></div>
      <div class="pe-barra" title="metros perfilados"><i style="width:${w};background:${CP}"></i></div>
      <div class="pe-nums"><span><i style="background:${CP}"></i>${r.perf} ${r.perf === 1 ? 'furo perfilado' : 'furos perfilados'}</span><span><i style="background:${CT}"></i>${r.topo} topografados</span><span><i style="background:${CA}"></i>${r.az} azimutes</span>${r.metros ? `<span>${num(r.metros)} m lançados</span>` : ''}</div></div>`;
  }).join('') || '<div class="hint">Nenhuma equipe cadastrada ou nenhuma marcação no período.</div>';
  return `<div class="pe-cab"><div class="pe-tit">Produção das equipes</div><div class="pe-sub">${escHtml(P.rot)} · ${escHtml(typeof nomeEscopoEquipes === 'function' ? nomeEscopoEquipes() : '')}</div></div>
    <div class="anel-chips pe-abas">${abas}</div>
    <div class="pe-resumo"><span class="pe-dest"><b style="color:${CP}">${num(tot.mp)} m</b> perfilados</span><span><b>${tot.p}</b> ${tot.p === 1 ? 'furo perfilado' : 'furos perfilados'}</span><span><b style="color:${CT}">${tot.t}</b> topografados</span><span><b style="color:${CA}">${tot.a}</b> azimutes</span></div>${linhas}
    <div class="hint pe-nota">Equipe vem da pergunta feita no checklist ao marcar. Marcações antigas ficam em "Sem equipe marcada".</div>`;
}


// furos perfilados hoje cuja metragem NÃO é a real (usa a planejada ou não tem nenhuma): vira observação no resumo
function perfiladosSemReal(){
  const hoje = dataISOLocal(new Date()), lq = new Map(checklistLeques.map(c => [c.id, c]));
  return checklistFurosNoEscopoAtual().filter(f => !f.obstruido && f.perfilado && f.perfiladoEm && chaveDia(f.perfiladoEm) === hoje && !(Number(f.metragem) > 0) && (!rdSoEu || f.perfiladoPor === meuNome())).map(f => {
    const c = lq.get(f.checklistLequeId), plan = Number(f.metragemEsperada) > 0 ? Number(f.metragemEsperada) : 0;
    return { anelId: c && c.anelId, id: (c ? codigoLequeCk(c) : '') + '-F' + f.numero, plan };
  });
}
const listaIds = l => l.slice(0, 8).map(x => x.id).join(', ') + (l.length > 8 ? ' e mais ' + (l.length - 8) : '');
const textoSemReal = l => { const mp = l.reduce((t, x) => t + x.plan, 0), n = l.length;
  return `${n} ${n === 1 ? 'furo' : 'furos'} sem metragem real (${listaIds(l)}): ${mp ? num(mp) + ' m contados pela profundidade planejada' : 'sem metros contados'}.`; };
// "Só eu": o Resumo do dia pode mostrar apenas as marcações feitas pelo usuário logado (azimute não guarda autor, então fica de fora).
let rdSoEu = false;
const meuNome = () => (typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : '');
// ----- Boletim do dia (texto para o grupo de alinhamento) -----
const sa = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function montarBoletimDia(){
  const hoje = dataISOLocal(new Date()), { rows } = calcPE('hoje'), dentro = iso => iso && chaveDia(iso) === hoje;
  const lqPorId = new Map(checklistLeques.map(c => [c.id, c])), nomeAnel = id => { const a = aneis.find(x => x.id === id); return a ? a.nome : 'Sem realce'; };
  const por = new Map(), get = id => { if(!por.has(id)) por.set(id, { p:0, m:0, t:0, a:0, tr:0 }); return por.get(id); };
  checklistFurosNoEscopoAtual().forEach(f => {
    if(f.obstruido) return; const c = lqPorId.get(f.checklistLequeId); if(!c) return; const r = get(c.anelId);
    const eu = !rdSoEu || null, me = meuNome();
    if(f.perfilado && dentro(f.perfiladoEm) && (eu || f.perfiladoPor === me)){ r.p++; r.m += (typeof metrosPerfilFuro === 'function' ? metrosPerfilFuro(f) : (Number(f.metragem) || 0)); }
    if(f.topografado && dentro(f.topografadoEm) && (eu || f.topografadoPor === me)) r.t++;
    if(!rdSoEu && f.azimuteOk && dentro(f.azimuteEm)) r.a++;
  });
  checklistLeques.forEach(c => { if(c.tratado && dentro(c.tratadoEm) && (!rdSoEu || c.tratadoPor === meuNome())) get(c.anelId).tr++; });
  const reais = [...por.entries()].filter(([, r]) => r.p || r.t || r.a || r.tr).sort((x, y) => y[1].m - x[1].m);
  const tot = reais.reduce((t, [, r]) => ({ p:t.p + r.p, t:t.t + r.t, a:t.a + r.a, m:t.m + r.m }), { p:0, t:0, a:0, m:0 });
  const d = new Date(), dd2 = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
  const dias = ['domingo', 'segunda-feira', 'terca-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sabado'];
  let o = `📋 *BOLETIM DIARIO* - ${dd2} (${dias[d.getDay()]})${rdSoEu ? ' - so minhas marcacoes' : ''}\n`;
  if(!tot.p && !tot.t && !tot.a && !reais.length) return o + '\nSem producao registrada no checklist hoje.';
  o += `\n*PERFILAGEM DO DIA*\n*${num(tot.m)} m* em ${tot.p} ${tot.p === 1 ? 'furo' : 'furos'}`;
  o += `\nTopografia: ${tot.t} ${tot.t === 1 ? 'furo' : 'furos'} | Azimute: ${tot.a} ${tot.a === 1 ? 'furo' : 'furos'}`;
  const eqs = rdSoEu ? [] : rows.filter(r => r.total || r.mperf);
  if(eqs.length){ o += `\n\n*POR EQUIPE*`; eqs.forEach(r => { o += `\n${sa(r.nome)}: *${num(r.mperf)} m* (${r.perf} perf. | ${r.topo} topo | ${r.az} azim.)`; }); }
  if(reais.length){ o += `\n\n*POR REALCE*`; reais.forEach(([id, r]) => { const p = []; if(r.p) p.push(`${num(r.m)} m perfilados (${r.p} ${r.p === 1 ? 'furo' : 'furos'})`); if(r.t) p.push(`${r.t} topo`); if(r.a) p.push(`${r.a} azim.`); if(r.tr) p.push(`${r.tr} ${r.tr === 1 ? 'leque tratado' : 'leques tratados'}`); o += `\n${sa(nomeAnel(id))}: ${p.join(' | ')}`; }); }
  const sr = perfiladosSemReal();
  if(sr.length) o += `\n\n*OBS:* ${sa(textoSemReal(sr))} Metragem real ainda nao lancada.`;
  return o;
}
window.montarBoletimDia = montarBoletimDia;

// ----- Resumo do dia (botão do Início): o que foi feito hoje + boletim para o grupo -----
function dadosResumoDia(){
  const hoje = dataISOLocal(new Date()), dentro = iso => iso && chaveDia(iso) === hoje;
  const lq = new Map(checklistLeques.map(c => [c.id, c])), nomeAnel = id => { const a = aneis.find(x => x.id === id); return a ? a.nome : 'Sem realce'; };
  const por = new Map(), get = id => { if(!por.has(id)) por.set(id, { id, nome:nomeAnel(id), p:0, m:0, t:0, a:0, tr:0 }); return por.get(id); };
  checklistFurosNoEscopoAtual().forEach(f => { if(f.obstruido) return; const c = lq.get(f.checklistLequeId); if(!c) return; const r = get(c.anelId);
    const me = meuNome();
    if(f.perfilado && dentro(f.perfiladoEm) && (!rdSoEu || f.perfiladoPor === me)){ r.p++; r.m += (typeof metrosPerfilFuro === 'function' ? metrosPerfilFuro(f) : (Number(f.metragem) || 0)); }
    if(f.topografado && dentro(f.topografadoEm) && (!rdSoEu || f.topografadoPor === me)) r.t++; if(!rdSoEu && f.azimuteOk && dentro(f.azimuteEm)) r.a++; });
  checklistLeques.forEach(c => { if(c.tratado && dentro(c.tratadoEm) && (!rdSoEu || c.tratadoPor === meuNome())) get(c.anelId).tr++; });
  const reais = [...por.values()].filter(r => r.p || r.t || r.a || r.tr).sort((x, y) => y.m - x.m);
  const tot = reais.reduce((t, r) => ({ p:t.p + r.p, m:t.m + r.m, t:t.t + r.t, a:t.a + r.a, tr:t.tr + r.tr }), { p:0, m:0, t:0, a:0, tr:0 });
  return { reais, tot, eqs: rdSoEu ? [] : calcPE('hoje').rows.filter(r => r.total || r.mperf) };
}
function abrirResumoDia(soEu){
  if(typeof soEu === 'boolean') rdSoEu = soEu;
  const root = document.getElementById('modal-root'); if(!root) return;
  const { reais, tot, eqs } = dadosResumoDia(), d = new Date(), txt = montarBoletimDia(), semRealPorAnel = {}; perfiladosSemReal().forEach(x => { semRealPorAnel[x.anelId] = (semRealPorAnel[x.anelId] || 0) + 1; });
  const dd2 = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
  const kp = (v, r, c) => `<div class="rd-kpi"><b style="color:${c}">${v}</b><span>${r}</span></div>`;
  const vazio = !reais.length && !eqs.length;
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box modal-box-larga pe-box"><div class="pe-cab"><div class="pe-tit">Resumo do dia</div><div class="pe-sub">O que foi feito hoje · ${dd2}${rdSoEu ? ' · só as suas marcações' : ''}</div></div>
    <div class="home-modo" role="group" aria-label="Quem"><button type="button" class="${rdSoEu ? 'ghost' : 'steel'}" id="rd-todos">Todos</button><button type="button" class="${rdSoEu ? 'steel' : 'ghost'}" id="rd-eu">Só eu</button></div>
    ${vazio ? `<div class="hint">${rdSoEu ? 'Você ainda não marcou nada hoje.' : 'Nada registrado no checklist hoje.'}</div>` : `<div class="rd-kpis">${kp(num(tot.m) + ' m', 'perfilados', CP)}${kp(tot.p, tot.p === 1 ? 'furo perfilado' : 'furos perfilados', CP)}${kp(tot.t, 'topografados', CT)}${rdSoEu ? '' : kp(tot.a, 'azimutes', CA)}${kp(tot.tr, tot.tr === 1 ? 'leque tratado' : 'leques tratados', '#555')}</div>
    <div class="rd-sec">Por realce</div>${reais.map(r => `<div class="rd-lin"><b>${escHtml(r.nome)}</b><span>${r.p ? `<em style="color:${CP}">${num(r.m)} m</em> (${r.p} ${r.p === 1 ? 'furo' : 'furos'})${semRealPorAnel[r.id] ? ` <span class="rd-est" title="inclui metros da profundidade planejada">* ${semRealPorAnel[r.id]} sem real</span>` : ''}` : ''}${r.t ? ` · ${r.t} topo` : ''}${r.a ? ` · ${r.a} azim.` : ''}${r.tr ? ` · ${r.tr} ${r.tr === 1 ? 'leque tratado' : 'leques tratados'}` : ''}</span></div>`).join('')}
    ${(() => { const sr = perfiladosSemReal(); return sr.length ? `<div class="rd-obs">⚠ <b>Observação:</b> ${escHtml(textoSemReal(sr))} A metragem real ainda não foi lançada, então o total de metros é estimado.</div>` : ''; })()}
    ${eqs.length ? '<div class="rd-sec">Por equipe</div>' : ''}${eqs.map(r => `<div class="rd-lin"><b>${escHtml(r.nome)}</b><span><em style="color:${CP}">${num(r.mperf)} m</em> · ${r.perf} perf. · ${r.topo} topo · ${r.az} azim.</span></div>`).join('')}`}
    <div class="pe-bol"><div class="pe-bol-t">📋 Boletim <small>para o grupo de alinhamento</small></div><pre id="rd-pre"></pre><div class="pe-bol-a"><button class="steel" id="rd-wa">Enviar no WhatsApp</button><button class="ghost" id="rd-copiar">Copiar texto</button></div></div>
    <div class="modal-actions"><button class="ghost" id="rd-eq">Produção das equipes</button><button class="ghost" id="rd-fechar">Fechar</button></div></div></div>`;
  document.getElementById('rd-pre').textContent = txt;
  document.getElementById('rd-wa').onclick = () => enviarWhatsApp(txt);
  document.getElementById('rd-copiar').onclick = async () => { const ok = await copiarTextoResumo(txt); showToast(ok ? 'Boletim copiado. É só colar no grupo.' : 'Não consegui copiar; selecione o texto e copie.'); };
  document.getElementById('rd-todos').onclick = () => abrirResumoDia(false);
  document.getElementById('rd-eu').onclick = () => abrirResumoDia(true);
  document.getElementById('rd-fechar').onclick = () => { root.innerHTML = ''; };
  document.getElementById('rd-eq').onclick = () => abrirProdEquipes();
  document.getElementById('modal-overlay').addEventListener('click', ev => { if(ev.target.id === 'modal-overlay') root.innerHTML = ''; });
}
window.abrirResumoDia = abrirResumoDia;
function abrirProdEquipes(){
  const root = document.getElementById('modal-root'); if(!root) return;
  const pinta = () => {
    root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box modal-box-larga pe-box"><div id="pe-corpo">${htmlPE(pePeriodo)}</div>${pePeriodo === 'hoje' ? `<div class="pe-bol"><div class="pe-bol-t">📋 Boletim do dia <small>para o grupo de alinhamento</small></div><pre id="pe-pre"></pre><div class="pe-bol-a"><button class="steel" id="pe-wa">Enviar no WhatsApp</button><button class="ghost" id="pe-copiar">Copiar texto</button></div></div>` : ''}
      <div class="modal-actions"><button class="ghost" id="pe-fechar">Fechar</button><button class="steel" id="pe-img">Baixar imagem</button></div></div></div>`;
    root.querySelectorAll('[data-pe]').forEach(b => b.addEventListener('click', () => { pePeriodo = b.dataset.pe; pinta(); }));
    document.getElementById('pe-fechar').onclick = () => { root.innerHTML = ''; };
    document.getElementById('modal-overlay').addEventListener('click', ev => { if(ev.target.id === 'modal-overlay') root.innerHTML = ''; });
    document.getElementById('pe-img').onclick = baixarPE;
    const pre = document.getElementById('pe-pre');
    if(pre){ const txt = montarBoletimDia(); pre.textContent = txt;
      document.getElementById('pe-wa').onclick = () => enviarWhatsApp(txt);
      document.getElementById('pe-copiar').onclick = async () => { const ok = await copiarTextoResumo(txt); showToast(ok ? 'Boletim copiado. É só colar no grupo.' : 'Não consegui copiar; selecione o texto e copie.'); }; }
  };
  pinta();
}
async function baixarPE(){
  const btn = document.getElementById('pe-img'), box = document.querySelector('.pe-box');
  if(typeof html2canvas !== 'function'){ showToast('A biblioteca de imagem não carregou (precisa de internet na primeira vez).'); return; }
  btn.disabled = true; btn.textContent = 'Gerando...';
  try{
    const canvas = await html2canvas(box, { backgroundColor:'#ffffff', scale:2, onclone: doc => { doc.body.classList.remove('dark-mode'); const b = doc.querySelector('.pe-box'); b.style.maxHeight = 'none'; b.style.overflow = 'visible'; b.style.width = '720px'; b.querySelectorAll('button, .pe-nota, .pe-bol').forEach(n => n.remove()); } });
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    baixarBlob(blob, 'producao-equipes-' + dataISOLocal(new Date()) + '.png'); showToast('Imagem baixada.');
  }catch(e){ showToast('Erro ao gerar a imagem: ' + (e && e.message || e)); }
  finally{ btn.disabled = false; btn.textContent = 'Baixar imagem'; }
}
window.abrirProdEquipes = abrirProdEquipes;
function injetarBotaoPE(){
  const topo = document.querySelector('#view-infografico .view-card-header'); if(!topo || document.getElementById('btn-prod-equipes')) return;
  const b = document.createElement('button'); b.type = 'button'; b.id = 'btn-prod-equipes'; b.className = 'steel';
  b.title = 'só a produção das equipes: perfilados, topografados e azimutes por equipe'; b.textContent = '👥 Produção das equipes';
  b.addEventListener('click', abrirProdEquipes);
  const ref = document.getElementById('btn-apresentacao') || document.getElementById('btn-baixar-imagem-infografico'); topo.insertBefore(b, ref || null);
}
// (o botão fica no Início — ver script-home.js)

// ===== 2) Estatísticas ao tocar no realce =====
const estatAbertos = new Set();
window.alternarEstatRealce = function(id){ if(estatAbertos.has(id)) estatAbertos.delete(id); else estatAbertos.add(id); renderAneisMenu(); };
function barraH(rot, n, t, cor){ const p = t ? Math.round(n / t * 100) : 0; return `<div class="er-bh"><span>${rot}</span><div><i style="width:${p}%;background:${cor}"></i></div><b>${n}/${t}</b></div>`; }
function estatRealceHTML(a, info){
  const lqs = info.itensA, furos = info.furosA.filter(f => !f.obstruido), todos = info.furosA, N = furos.length;
  if(!todos.length) return '<div class="er-painel"><div class="hint">Sem furos no checklist deste realce.</div></div>';
  const perf = furos.filter(f => f.perfilado), topo = furos.filter(f => f.topografado), az = furos.filter(f => typeof furoTemAzimute === 'function' && furoTemAzimute(f));
  const obstr = todos.length - N;
  const est = { ok:0, and:0, ini:0, obs:0 }; lqs.forEach(c => { const e = estadoDoLeque(checklistFurosDoLeque(c.id)); est[e] = (est[e] || 0) + 1; });
  const trat = lqs.filter(c => c.tratado).length, metros = perf.reduce((t, f) => t + (typeof metrosPerfilFuro === 'function' ? metrosPerfilFuro(f) : (Number(f.metragem) || 0)), 0);
  // últimos 14 dias
  const dias = []; for(let i = 13; i >= 0; i--){ const d = new Date(); d.setDate(d.getDate() - i); dias.push(dataISOLocal(d)); }
  const cnt = (lista, campo) => { const m = {}; lista.forEach(f => { if(f[campo]){ const c = chaveDia(f[campo]); m[c] = (m[c] || 0) + 1; } }); return m; };
  const mp = cnt(furos.filter(f => f.perfilado), 'perfiladoEm'), mt = cnt(furos.filter(f => f.topografado), 'topografadoEm');
  const mx = Math.max(1, ...dias.map(d => Math.max(mp[d] || 0, mt[d] || 0))), W = 14 * 20, H = 54;
  const bars = dias.map((d, i) => { const hp = (mp[d] || 0) / mx * (H - 4), ht = (mt[d] || 0) / mx * (H - 4);
    return `<rect x="${i * 20 + 2}" y="${H - hp}" width="7" height="${hp}" rx="1.5" fill="${CP}"><title>${dd(d)}: ${mp[d] || 0} perfilados</title></rect><rect x="${i * 20 + 10}" y="${H - ht}" width="7" height="${ht}" rx="1.5" fill="${CT}"><title>${dd(d)}: ${mt[d] || 0} topografados</title></rect>`; }).join('');
  const tot14 = dias.reduce((t, d) => t + (mp[d] || 0) + (mt[d] || 0), 0);
  // por equipe
  const eq = new Map(); const mf = f => (typeof metrosPerfilFuro === 'function' ? metrosPerfilFuro(f) : (Number(f.metragem) || 0)); const add = (id, k, f) => { if(id && !nomeDaEquipeId(id)) id = null; const r = eq.get(id || '-') || { p:0, t:0, a:0, m:0 }; r[k]++; if(k === 'p') r.m += mf(f); eq.set(id || '-', r); };
  perf.forEach(f => add(equipePerfEfetivaId(f), 'p', f)); topo.forEach(f => add(equipeTopoEfetivaId(f), 't')); az.forEach(f => add(f.equipeAzId, 'a'));
  const eqs = [...eq.entries()].map(([id, r]) => ({ nome: id === '-' ? 'Sem equipe' : (nomeDaEquipeId(id) || 'Equipe'), ...r, tot: r.p + r.t + r.a })).sort((x, y) => y.tot - x.tot).slice(0, 5), mxe = Math.max(1, ...eqs.map(e => e.tot));
  const eqHtml = eqs.map(e => `<div class="er-eq"><span>${escHtml(e.nome)}</span><div><i style="width:${e.p / mxe * 100}%;background:${CP}"></i><i style="width:${e.t / mxe * 100}%;background:${CT}"></i><i style="width:${e.a / mxe * 100}%;background:${CA}"></i></div><b>${e.tot}${e.m ? `<small> · ${num(e.m)} m</small>` : ''}</b></div>`).join('');
  const nl = lqs.length || 1, seg = (k, cor, rot) => est[k] ? `<i style="width:${est[k] / nl * 100}%;background:${cor}" title="${est[k]} ${rot}"></i>` : '';
  return `<div class="er-painel">
    <div class="er-kpis"><span><b>${est.ok}/${lqs.length}</b> leques completos</span><span><b>${trat}/${lqs.length}</b> tratados</span><span><b>${num(metros)} m</b> perfilados</span>${obstr ? `<span class="er-obs"><b>${obstr}</b> obstruídos</span>` : ''}</div>
    <div class="er-grade">
      <div class="er-card"><div class="er-t">Progresso dos furos</div>${barraH('Perf.', perf.length, N, CP)}${barraH('Topo.', topo.length, N, CT)}${barraH('Azim.', az.length, N, CA)}</div>
      <div class="er-card"><div class="er-t">Leques por situação</div><div class="er-emp">${seg('ok', '#2f7d32', 'completos')}${seg('and', '#c9962b', 'em andamento')}${seg('obs', '#c23b2f', 'com obstrução')}${seg('ini', '#9aa0ab', 'não iniciados')}</div>
        <div class="er-leg"><span><i style="background:#2f7d32"></i>${est.ok} completos</span><span><i style="background:#c9962b"></i>${est.and} andamento</span>${est.obs ? `<span><i style="background:#c23b2f"></i>${est.obs} obstr.</span>` : ''}<span><i style="background:#9aa0ab"></i>${est.ini} não iniciados</span></div></div>
      <div class="er-card"><div class="er-t">Marcações por dia <small>(14 dias)</small></div>${tot14 ? `<svg viewBox="0 0 ${W} ${H}" class="er-svg" preserveAspectRatio="none">${bars}</svg><div class="er-leg"><span><i style="background:${CP}"></i>perfilados</span><span><i style="background:${CT}"></i>topografados</span></div>` : '<div class="hint">Sem marcações nos últimos 14 dias.</div>'}</div>
      <div class="er-card"><div class="er-t">Por equipe</div>${eqHtml || '<div class="hint">Sem marcações.</div>'}</div>
    </div></div>`;
}
const orig = window.htmlLinhaAnel;
window.htmlLinhaAnel = function(a, info){
  let h = orig(a, info); const aberto = estatAbertos.has(a.id);
  h = h.replace('<button type="button" class="ar-mais-btn"', `<button type="button" class="ar-est-btn ${aberto ? 'on' : ''}" aria-expanded="${aberto}" title="estatísticas deste realce" onclick="alternarEstatRealce('${a.id}')">📊</button><button type="button" class="ar-mais-btn"`);
  h = h.replace('<div class="ar-l2">', `<div class="ar-l2 ar-l2-est" title="toque para ver as estatísticas" onclick="alternarEstatRealce('${a.id}')">`);
  if(aberto) h = h.replace('<div class="ar-menu">', estatRealceHTML(a, info) + '<div class="ar-menu">');
  return h;
};
})();
