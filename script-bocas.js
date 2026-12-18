// ---------- Conferência de Bocas de Furo ----------
// Compara a boca de cada furo de projeto (Datamine, PTN = 1) com o ponto levantado pela
// estação total e mostra o desvio. Tudo roda no aparelho: nada é enviado ao servidor.
// Precisão completa na memória; arredonda só na exibição (3 casas).
const BC_LS = 'bocas_conferencia_v1';
const BC_VERSAO = '36';   // aparece no rodapé da tela para confirmar qual versão está carregada
const BC_PADRAO = { constante:'110000', tolPlanta:'0,50', tol3d:'0,50', projeto:'', levant:'', manual:[], recolhidos:[], coordRel:false, relExcl:[] };
let bcRealceId = (()=>{ try{ return localStorage.getItem(BC_LS + ':realce') || ''; }catch(e){ return ''; } })();
const bcChave = id => BC_LS + (id ? ':' + id : '');
function bcLerCfg(id){ let c; try{ c = Object.assign({}, BC_PADRAO, JSON.parse(localStorage.getItem(bcChave(id)) || '{}')); }catch(e){ c = Object.assign({}, BC_PADRAO); } c.projeto = ''; c.levant = ''; if(!Array.isArray(c.manual)) c.manual = []; if(!Array.isArray(c.recolhidos)) c.recolhidos = []; return c; }
let bcCfg = bcLerCfg(bcRealceId);
const bcNovaLinha = (leque, num)=> ({ leque: leque || '', num: num || '', px:'', py:'', pz:'', lx:'', ly:'', lz:'' });
let bcResultado = null;   // último cálculo (usado pelos botões de exportar/copiar)
let bcTimer = null;

const bcEsc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

// ---- números ----
// Aceita ponto OU vírgula como decimal. Nunca trata separador como milhar:
// "1.234,5" (dois separadores) é rejeitado em vez de virar outro número.
function bcNum(s){
  const t = String(s == null ? '' : s).trim();
  if(!/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(t)) return NaN;
  return Number(t.replace(',', '.'));
}
const bcFmt = (v, sinal) => {
  if(v == null || !isFinite(v)) return '—';
  const s = Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits:3, maximumFractionDigits:3 });
  return (v < 0 ? '−' : (sinal && v > 0 ? '+' : '')) + s;
};
// Para exportar (Excel pt-BR): vírgula decimal, 3 casas, sinal normal.
const bcFmtExp = v => (v == null || !isFinite(v)) ? '' : v.toFixed(3).replace('.', ',');
const bcFmtOpc = v => (v == null || !isFinite(v)) ? '' : String(Math.round(v * 1e4) / 1e4).replace('.', ',');

// ---- leitura das entradas ----
function bcLerProjeto(txt){
  const furos = [], erros = [];
  String(txt || '').split(/\r?\n/).forEach((ln, i)=>{
    if(!ln.trim()) return;
    let c = ln.split('\t');
    if(c.length < 6) c = ln.trim().split(/\s+/);           // colou com espaços em vez de tabulação
    c = c.map(x=>x.trim());
    const n = c.slice(0, 5).map(bcNum);
    if(c.length < 6 || n.slice(0, 3).some(isNaN) || isNaN(n[3]) || isNaN(n[4]) || !c[5]){
      if(i === 0 && /[A-Za-z]/.test(c[0] || '')) return; // cabeçalho
      erros.push(`Projeto, linha ${i + 1}: não consegui ler (esperado 14 colunas com tabulação).`); return;
    }
    if(n[3] !== 1) return;                                  // só PTN = 1 (boca)
    furos.push({
      leque: c[5].toUpperCase(), pvalue: n[4], x: n[0], y: n[1], z: n[2],
      comp: bcNum(c[8]), az: bcNum(c[12]), mergulho: bcNum(c[13]), linha: i + 1
    });
  });
  // número do furo dentro do leque = posição pela ordem de PVALUE
  const porLeque = {};
  furos.forEach(f=> (porLeque[f.leque] = porLeque[f.leque] || []).push(f));
  Object.values(porLeque).forEach(lst=>{ lst.sort((a, b)=> a.pvalue - b.pvalue || a.linha - b.linha); lst.forEach((f, k)=> f.num = k + 1); });
  return { furos, erros };
}
function bcLerLevant(txt, constante){
  const pontos = [], erros = [];
  String(txt || '').split(/\r?\n/).forEach((ln, i)=>{
    if(!ln.trim()) return;
    // separador: ';' (estação) ou tabulação/espaços (copiado da planilha)
    const c = (ln.includes(';') ? ln.split(';') : ln.trim().split(/[\t ]+/)).map(x=>x.trim());
    const m = c[0].match(/^(.+?)[-_ ]?F0*(\d+)$/i);
    const x = bcNum(c[1]), y = bcNum(c[2]), z = bcNum(c[3]);
    if(!m || isNaN(x) || isNaN(y) || isNaN(z)){ erros.push(`Levantamento, linha ${i + 1}: "${ln.trim().slice(0, 40)}" não segue o formato LQ05F1;X;Y;Z.`); return; }
    pontos.push({ leque: m[1].replace(/\s+/g, '').toUpperCase(), num: parseInt(m[2], 10), x: x - constante, y: y - constante, z, nome: c[0], linha: i + 1 });
  });
  return { pontos, erros };
}

// ---- linhas digitadas à mão (uma caixa por coordenada) ----
const bcLeque = t => String(t || '').replace(/\s+/g, '').toUpperCase();
function bcManuais(constante){
  const proj = [], lev = [];
  (bcCfg.manual || []).forEach(m=>{
    const leque = bcLeque(m.leque), num = parseInt(String(m.num).replace(/\D/g, ''), 10);
    if(!leque || isNaN(num)) return;
    const p = [m.px, m.py, m.pz].map(bcNum), l = [m.lx, m.ly, m.lz].map(bcNum);
    if(!p.some(isNaN)) proj.push({ leque, num, pvalue: num, x: p[0], y: p[1], z: p[2], comp: NaN, az: NaN, mergulho: NaN, manual: true });
    if(!l.some(isNaN)) lev.push({ leque, num, x: l[0] - constante, y: l[1] - constante, z: l[2], nome: leque + 'F' + num, manual: true });
  });
  return { proj, lev };
}

// ---- cálculo ----
function bcCalcular(){
  const constante = bcNum(bcCfg.constante), tolP = bcNum(bcCfg.tolPlanta), tol3 = bcNum(bcCfg.tol3d);
  const avisos = [];
  if(isNaN(constante)) avisos.push('Constante de X/Y inválida.');
  if(isNaN(tolP)) avisos.push('Tolerância inválida.');
  const proj = bcLerProjeto(bcCfg.projeto);
  const lev = bcLerLevant(bcCfg.levant, isNaN(constante) ? 0 : constante);
  const man = bcManuais(isNaN(constante) ? 0 : constante);
  if(man.proj.length){ const ch = new Set(man.proj.map(f=> f.leque + '|' + f.num)); proj.furos = proj.furos.filter(f=> !ch.has(f.leque + '|' + f.num)).concat(man.proj); }
  if(man.lev.length){ const ch = new Set(man.lev.map(p=> p.leque + '|' + p.num)); lev.pontos = lev.pontos.filter(p=> !ch.has(p.leque + '|' + p.num)).concat(man.lev); }
  const erros = proj.erros.concat(lev.erros, avisos);
  // levantamento: ponto repetido do mesmo furo → vale o último
  const mapaLev = new Map(); let repetidos = 0;
  lev.pontos.forEach(p=>{ const k = p.leque + '|' + p.num; if(mapaLev.has(k)) repetidos++; mapaLev.set(k, p); });
  if(repetidos) erros.push(`${repetidos} ponto(s) levantado(s) repetido(s): valeu o último de cada furo.`);
  const usados = new Set(), linhas = [], semLev = [], LIM_ABSURDO = 100;   // acima de 100 m quase sempre é constante errada
  proj.furos.forEach(f=>{
    const k = f.leque + '|' + f.num, p = mapaLev.get(k);
    if(!p){ semLev.push(f); return; }
    usados.add(k);
    const dx = p.x - f.x, dy = p.y - f.y, dz = p.z - f.z;
    const planta = Math.hypot(dx, dy), d3 = Math.hypot(dx, dy, dz);
    const ok = !isNaN(tolP) && planta <= tolP + 1e-9; // só o 2D (X e Y) vale
    linhas.push({ leque: f.leque, num: f.num, proj: f, lev: p, dx, dy, dz, planta, d3, ok });
  });
  const absurdos = linhas.filter(l=> l.planta > LIM_ABSURDO);
  if(absurdos.length){ const trocados = absurdos.filter(l=> Math.hypot(l.lev.y - l.proj.x, l.lev.x - l.proj.y) < LIM_ABSURDO).length; if(trocados === absurdos.length) erros.push(`${trocados} furo(s) ficam coerentes se X e Y do levantado forem trocados: use o botão Inverter X e Y.`); else erros.push(`${absurdos.length} furo(s) com desvio acima de ${LIM_ABSURDO} m (ex.: ${absurdos[0].leque}F${absurdos[0].num}: ${bcFmt(absurdos[0].planta)} m). Confira a constante: ${bcFmt(constante).replace(/,000$/, '')} é descontada do X/Y levantado. Digite o levantado como a estação mostra, ou deixe a constante em 0 se já estiver sem ela.`); }
  const semProj = [...mapaLev.entries()].filter(([k])=> !usados.has(k)).map(([, p])=> p);
  const nat = (a, b)=> String(a).localeCompare(String(b), 'pt-BR', { numeric:true });
  const grupos = {};
  linhas.forEach(l=> (grupos[l.leque] = grupos[l.leque] || []).push(l));
  const lista = Object.keys(grupos).sort(nat).map(nome=>{
    const ls = grupos[nome].sort((a, b)=> a.num - b.num);
    const mediaDz = ls.reduce((s, l)=> s + l.dz, 0) / ls.length;
    const mesmoSinal = ls.every(l=> l.dz > 0) || ls.every(l=> l.dz < 0);
    return { nome, linhas: ls, n: ls.length, fora: ls.filter(l=> !l.ok).length,
      maxPlanta: Math.max(...ls.map(l=> l.planta)), max3d: Math.max(...ls.map(l=> l.d3)), mediaDz,
      alertaZ: false };
  });
  semLev.sort((a, b)=> nat(a.leque, b.leque) || a.num - b.num);
  semProj.sort((a, b)=> nat(a.leque, b.leque) || a.num - b.num);
  return { constante, tolP, tol3, todas: linhas, pontosLev: [...mapaLev.values()], grupos: lista, semLev, semProj, erros, total: linhas.length, fora: linhas.filter(l=> !l.ok).length };
}

// Resultado só com os leques escolhidos para o relatório (PDF, PNG, copiar e CSV)
function bcCalcularRel(){
  const r = bcCalcular(), ex = bcCfg.relExcl || [], ok = n=> !ex.includes(n);
  const grupos = r.grupos.filter(g=> ok(g.nome)), todas = r.todas.filter(l=> ok(l.leque));
  return Object.assign({}, r, { grupos, todas, total: todas.length, fora: todas.filter(l=> !l.ok).length,
    semLev: r.semLev.filter(f=> ok(f.leque)), semProj: r.semProj.filter(p=> p.leque == null || ok(p.leque)) });
}
function bcAtualizarSelecaoRel(){
  const box = document.getElementById('bc-rel-leques'); if(!box) return;
  const nomes = (bcResultado ? bcResultado.grupos : []).map(g=> g.nome);
  if(!nomes.length){ box.innerHTML = '<span class="bc-dica">Preencha ao menos um furo para escolher os leques.</span>'; return; }
  const ex = bcCfg.relExcl || [], n = nomes.filter(x=> !ex.includes(x)).length;
  box.innerHTML = `<div class="bc-sel-cab"><b>Leques no relatório</b> <small>${n} de ${nomes.length}</small>
      <button type="button" class="nota-chip" data-sel="todos">Todos</button><button type="button" class="nota-chip" data-sel="nenhum">Nenhum</button></div>
    <div class="bc-sel-lista">${nomes.map(x=> `<label class="bc-sel-item"><input type="checkbox" data-lq="${bcEsc(x)}" ${ex.includes(x) ? '' : 'checked'}> ${bcEsc(x)}</label>`).join('')}</div>`;
}
// ---- tela ----
function bcSalvar(){ try{ localStorage.setItem(bcChave(bcRealceId), JSON.stringify(bcCfg)); localStorage.setItem(BC_LS + ':realce', bcRealceId); }catch(e){} bcNuvemMarcar(); }
// ---- sincronização com a nuvem: coordenadas e configuração da Conferência de Bocas, por realce (tabela bocas_config) ----
const BC_NUVEM_CAMPOS = ['constante','tolPlanta','tol3d','manual','coordRel','relExcl','recolhidos'];
const bcPayload = cfg=>{ const o = {}; BC_NUVEM_CAMPOS.forEach(k=> o[k] = cfg[k]); return o; };
const bcLsEm = id=> BC_LS + ':em:' + id, bcLsNj = id=> BC_LS + ':nj:' + id;   // em = quando mudou aqui; nj = último JSON sincronizado
const bcVazio = cfg=> !(cfg.manual || []).some(m=> m.px || m.py || m.pz || m.lx || m.ly || m.lz);
let bcNuvemTimer = null;
function bcNuvemMarcar(){
  if(!bcRealceId) return;
  try{ const j = JSON.stringify(bcPayload(bcCfg)); if(j === localStorage.getItem(bcLsNj(bcRealceId))) return;
    if(!localStorage.getItem(bcLsNj(bcRealceId)) && bcVazio(bcCfg)) return;   // aparelho novo com tela vazia não sobe nada
    localStorage.setItem(bcLsEm(bcRealceId), new Date().toISOString()); }catch(e){ return; }
  clearTimeout(bcNuvemTimer); bcNuvemTimer = setTimeout(bcNuvemEnviar, 1500);
}
async function bcNuvemEnviar(){
  if(!navigator.onLine || typeof db === 'undefined') return;
  const id = bcRealceId; if(!id) return;
  const cfg = bcCfg, j = JSON.stringify(bcPayload(cfg)); let em; try{ em = localStorage.getItem(bcLsEm(id)) || new Date().toISOString(); }catch(e){ return; }
  const { error } = await db.from('bocas_config').upsert({ anel_id: id, dados: bcPayload(cfg), atualizado_em: em, atualizado_por: (typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : '') || null }, { onConflict: 'anel_id' });
  if(!error){ try{ localStorage.setItem(bcLsNj(id), j); }catch(e){} }
}
async function bcNuvemPuxar(){
  if(!navigator.onLine || typeof db === 'undefined') return;
  const { data, error } = await db.from('bocas_config').select('anel_id,dados,atualizado_em'); if(error || !Array.isArray(data)) return;
  let mudouAberto = false;
  data.forEach(row=>{
    const id = row.anel_id; let em = 0, nj = null;
    try{ em = Date.parse(localStorage.getItem(bcLsEm(id)) || '') || 0; nj = localStorage.getItem(bcLsNj(id)); }catch(e){ return; }
    const loc = id === bcRealceId ? bcCfg : bcLerCfg(id), remoto = Date.parse(row.atualizado_em) || 0;
    // aparelho que nunca sincronizou e já tem dados próprios: o local vale (sobe na próxima gravação)
    if(!nj && !bcVazio(loc)){ if(id === bcRealceId) bcNuvemMarcar(); return; }
    if(remoto <= em) return;
    try{
      const novo = Object.assign({}, bcLerCfg(id), row.dados || {});
      localStorage.setItem(bcChave(id), JSON.stringify(novo)); localStorage.setItem(bcLsEm(id), row.atualizado_em); localStorage.setItem(bcLsNj(id), JSON.stringify(bcPayload(novo)));
      if(id === bcRealceId){ bcCfg = bcLerCfg(id); mudouAberto = true; }
    }catch(e){}
  });
  if(mudouAberto){ const v = document.getElementById('view-bocas'); if(v && v.dataset.pronto){ delete v.dataset.pronto; bcMontar(); } }
}
// atualiza quando o app sincroniza com o servidor
(function(){ if(typeof atualizarDoServidor !== 'function') return; const orig = atualizarDoServidor;
  atualizarDoServidor = async function(){ const r = await orig.apply(this, arguments); try{ await bcNuvemPuxar(); }catch(e){} return r; }; })();
function bcLinhaHtml(l){
  const f = l.proj, info = [isFinite(f.az) ? 'Az ' + bcFmtOpc(f.az) + '°' : '', isFinite(f.mergulho) ? 'Merg ' + bcFmtOpc(f.mergulho) + '°' : '', isFinite(f.comp) ? bcFmtOpc(f.comp) + ' m' : ''].filter(Boolean).join(' · ');
  const d = (v)=> `<td class="bc-n ${v < 0 ? 'neg' : (v > 0 ? 'pos' : '')}">${bcFmt(v, true)}</td>`;
  return `<tr class="${l.ok ? '' : 'bc-fora-l'}">
    <td class="bc-furo" data-l="Furo"><b>F${l.num}</b>${info ? `<small>${bcEsc(info)}</small>` : ''}</td>
    <td class="bc-n" data-l="X proj.">${bcFmt(f.x)}</td><td class="bc-n" data-l="Y proj.">${bcFmt(f.y)}</td><td class="bc-n" data-l="Z proj.">${bcFmt(f.z)}</td>
    <td class="bc-n" data-l="X lev.">${bcFmt(l.lev.x)}</td><td class="bc-n" data-l="Y lev.">${bcFmt(l.lev.y)}</td><td class="bc-n" data-l="Z lev.">${bcFmt(l.lev.z)}</td>
    ${d(l.dx)}${d(l.dy)}
    <td class="bc-n bc-forte" data-l="2D">${bcFmt(l.planta)}</td>
    <td data-l="Status"><span class="bc-st ${l.ok ? 'ok' : 'fora'}">${l.ok ? '✓ OK' : '✕ FORA'}</span></td></tr>`;
}
function bcRender(){
  const out = document.getElementById('bc-saida'); if(!out) return;
  const r = bcResultado = bcCalcular();
  const bImp = document.getElementById('bc-imp-csv'); if(bImp) bImp.style.display = bcEhCava() ? '' : 'none'; const bRef = document.getElementById('bc-refazer'); if(bRef) bRef.style.display = bcEhCava() ? 'none' : '';
  bcAtualizarSelecaoRel();
  if(document.getElementById('bc-man')) bcAtualizarChips();
  if(!(bcCfg.manual || []).length){ out.innerHTML = '<div class="bc-vazio">' + (bcRealceId ? 'Esse realce ainda não tem furos na lista. Toque em “Puxar furos do checklist”.' : 'Escolha um realce acima e toque em “Puxar furos do checklist”.') + '</div>'; return; }
  const geral = r.total
    ? `<div class="bc-geral ${r.fora ? 'tem-fora' : 'tudo-ok'}">${r.fora ? `✕ ${r.fora} de ${r.total} furo(s) fora da tolerância` : `✓ ${r.total} furo(s) dentro da tolerância`}</div>` : '';
  const erros = r.erros.length ? `<details class="bc-erros" open><summary>${r.erros.length} aviso(s) de leitura</summary><ul>${r.erros.slice(0, 40).map(e=> `<li>${bcEsc(e)}</li>`).join('')}</ul>${r.erros.length > 40 ? '<p>…</p>' : ''}</details>` : '';
  const blocos = r.grupos.map(g=> `
    <section class="bc-leque">
      <header class="bc-leque-h"><h3>${bcEsc(g.nome)}</h3>
        <div class="bc-resumo">
          <span><small>Furos</small><b>${g.n}</b></span>
          <span class="${g.fora ? 'bad' : ''}"><small>Fora</small><b>${g.fora}</b></span>
          <span><small>Maior 2D</small><b>${bcFmt(g.maxPlanta)} m</b></span>
        </div>
      </header>
      ${g.alertaZ ? '<div class="bc-alerta">⚠ Possível erro sistemático de cota (altura do prisma/instrumento ou nível do piso)</div>' : ''}
      <div class="bc-rolagem"><table class="bc-tab">
        <thead><tr><th>Furo</th><th>X proj.</th><th>Y proj.</th><th>Z proj.</th><th>X lev.</th><th>Y lev.</th><th>Z lev.</th><th>ΔX</th><th>ΔY</th><th>2D</th><th>Status</th></tr></thead>
        <tbody>${g.linhas.map(bcLinhaHtml).join('')}</tbody></table></div>
    </section>`).join('');
  const lista = (titulo, arr, fn)=> arr.length ? `<div class="bc-orfaos"><h4>${titulo} <small>${arr.length}</small></h4><p>${arr.map(fn).join(' · ')}</p></div>` : '';
  out.innerHTML = geral + erros + (blocos || '<div class="bc-vazio">Nenhum furo com projeto e levantamento ao mesmo tempo.</div>')
    + lista('Projeto sem levantamento', r.semLev, f=> `<span class="bc-tag">${bcEsc(f.leque)}F${f.num}</span>`)
    + lista('Levantado sem projeto', r.semProj, p=> `<span class="bc-tag">${bcEsc(p.nome)}</span>`);
}
function bcMontar(){
  const view = document.getElementById('view-bocas'); if(!view) return;
  if(view.dataset.pronto){ const sel = document.getElementById('bc-realce'); if(sel) sel.innerHTML = bcOpcoesRealce(); return; }   // reabrir: só atualiza a lista de realces
  view.dataset.pronto = '1';
  if(!bcRealceId && typeof anelAtivoId !== 'undefined' && anelAtivoId && !bcCfg.manual.some(m=> m.px || m.lx)){ bcRealceId = anelAtivoId; bcCfg = bcLerCfg(bcRealceId); }
  view.innerHTML = `
    <div class="view-card accent-steel">
      <div class="view-card-header"><span class="view-card-label">Conferência de bocas de furo</span></div>
      <div class="bc-corpo">
        <p class="bc-dica">Compara a boca do projeto (Datamine) com o ponto levantado pela estação total. Os furos vêm do checklist do realce.</p>
        <div class="bc-realce">
          <label>Realce<select id="bc-realce">${bcOpcoesRealce()}</select></label>
          <button type="button" class="nota-chip" onclick="bcCarregarDoRealce()" title="traz do checklist todos os leques e furos do realce que ainda não estão na lista">Puxar furos do checklist</button>
          <button type="button" class="nota-chip" id="bc-refazer" onclick="bcRefazerLevantado()" title="refaz o levantado dos furos com o collar salvo no checklist, usando a constante atual">Refazer levantado do checklist</button>
          <button type="button" class="btn-primary" onclick="bcGravarNoRealce()" title="grava o levantado e a diferença da boca nos furos do realce; aparece no Tratamento">Gravar no realce e enviar ao Tratamento</button>
        </div>
        <div class="bc-cfg">
          <label>Constante de X/Y do levantamento (m)<input type="text" inputmode="decimal" id="bc-const" autocomplete="off"></label>
          <label>Tolerância 2D / planta (m)<input type="text" inputmode="decimal" id="bc-tolp" autocomplete="off"></label>
        </div>
        <div class="bc-man-topo bc-man-linha"><div><b>Coordenadas por furo</b><span>Preencha o projeto e o levantado de cada furo. O resultado aparece na hora. Dá para colar "X Y Z" de uma vez no primeiro campo de cada grupo.</span></div>
          <div class="bc-acoes"><button type="button" class="nota-chip" onclick="bcRecolherTodos(true)">Recolher todos</button><button type="button" class="nota-chip" onclick="bcRecolherTodos(false)">Expandir todos</button></div></div>
        <div class="bc-lev-barra"><b>Importar de CSV</b> <span class="bc-dica" style="margin:0" id="bc-dica-csv">colunas X; Y; Z; ID (LQ00-F00)</span>
          <button type="button" class="nota-chip" onclick="bcLequeImp = null; document.getElementById('bc-csv-p').click()" title="preenche o PROJETO (Datamine) dos furos pelo ID LQ00-F00">Projeto (CSV)</button><input type="file" id="bc-csv-p" accept=".csv,.txt,text/csv,text/plain" hidden>
          <button type="button" class="nota-chip" onclick="bcLequeImp = null; document.getElementById('bc-csv-l').click()" title="preenche o LEVANTADO (estação) dos furos pelo ID LQ00-F00">Levantado (CSV)</button><input type="file" id="bc-csv-l" accept=".csv,.txt,text/csv,text/plain" hidden>
          <button type="button" class="nota-chip" id="bc-imp-csv" style="display:none" onclick="document.getElementById('bc-imp-arq').click()" title="cava: importa o levantado de um CSV com as colunas furo; Y (Norte); X (Leste); Z">Importar levantado (CSV)</button><input type="file" id="bc-imp-arq" accept=".csv,.txt,text/csv,text/plain" hidden>
          <button type="button" class="nota-chip" onclick="bcInverterXY()" title="troca X e Y do levantado de todos os furos (clicar de novo desfaz)">Inverter X e Y</button></div>
        <div id="bc-man"></div>
      </div>
    </div>
    <div class="view-card bc-rel" id="bc-rel-card">
      <div class="view-card-header"><span class="view-card-label">Relatório</span></div>
      <div class="bc-corpo">
        <div id="bc-rel-leques" class="bc-sel"></div>
        <label class="bc-chk"><input type="checkbox" id="bc-rel-coord"> Incluir coordenadas de projeto e levantado</label>
        <div class="bc-acoes">
          <button type="button" class="btn-primary" id="bc-rel-pdf">Baixar PDF</button>
          <button type="button" class="nota-chip" id="bc-rel-img">Imagem (PNG)</button>
          <button type="button" class="nota-chip" id="bc-rel-copiar">Copiar para Word/Excel</button>
          <button type="button" class="nota-chip" id="bc-csv">Exportar CSV</button>
        </div>
        <p class="bc-dica">Vale para PDF, imagem, cópia e CSV: só os leques marcados entram. O PDF segue o modelo do relatório de Tratamento, com marca d'água.</p>
      </div>
    </div>
    <div id="bc-saida"></div>
    <p class="bc-versao">Conferência de Bocas · versão ${BC_VERSAO}</p>`;
  const ligar = (id, chave)=>{ const e = document.getElementById(id); e.value = bcCfg[chave];
    e.addEventListener('input', ()=>{ bcCfg[chave] = e.value; bcSalvar(); clearTimeout(bcTimer); bcTimer = setTimeout(bcRender, 250); }); };
  ligar('bc-const', 'constante'); ligar('bc-tolp', 'tolPlanta');
  document.getElementById('bc-const').addEventListener('input', bcAtualizarAuto);
  document.getElementById('bc-csv-p').addEventListener('change', e=>{ const lq = bcLequeImp; bcLequeImp = null; bcImportarCoordsArquivo(e.target.files[0], 'p', lq); e.target.value = ''; });
  document.getElementById('bc-csv-l').addEventListener('change', e=>{ const lq = bcLequeImp; bcLequeImp = null; bcImportarCoordsArquivo(e.target.files[0], 'l', lq); e.target.value = ''; });
  document.getElementById('bc-imp-arq').addEventListener('change', e=>{ bcImportarProjetoArquivo(e.target.files[0]); e.target.value = ''; });
  document.getElementById('bc-realce').addEventListener('change', e=> bcMudarRealce(e.target.value));
  const chk = document.getElementById('bc-rel-coord'); chk.checked = !!bcCfg.coordRel; chk.addEventListener('change', ()=>{ bcCfg.coordRel = chk.checked; bcSalvar(); });
  document.getElementById('bc-rel-leques').addEventListener('click', e=>{ const b = e.target.closest('[data-sel]'); if(!b || !bcResultado) return;
    bcCfg.relExcl = b.dataset.sel === 'nenhum' ? bcResultado.grupos.map(g=> g.nome) : []; bcSalvar(); bcAtualizarSelecaoRel(); });
  document.getElementById('bc-rel-leques').addEventListener('change', e=>{ const c = e.target.closest('[data-lq]'); if(!c) return;
    const ex = new Set(bcCfg.relExcl || []); if(c.checked) ex.delete(c.dataset.lq); else ex.add(c.dataset.lq); bcCfg.relExcl = [...ex]; bcSalvar(); bcAtualizarSelecaoRel(); });
  document.getElementById('bc-rel-pdf').addEventListener('click', bcPdfRelatorio);
  document.getElementById('bc-rel-img').addEventListener('click', bcImagemRelatorio);
  document.getElementById('bc-rel-copiar').addEventListener('click', bcCopiarRelatorio);
  document.getElementById('bc-csv').addEventListener('click', bcExportarCSV);
  if(bcRealceId && !bcCfg.manual.some(m=> m.px || m.lx)){ bcCfg.manual = []; bcCarregarDoRealce(true); }
  bcMontarManual(); bcRender();
}
function bcSincronizar(){ const sr = document.getElementById('bc-realce'); if(sr) sr.value = bcRealceId; [['bc-const', 'constante'], ['bc-tolp', 'tolPlanta'], ['bc-tol3', 'tol3d']].forEach(([id, k])=>{ const e = document.getElementById(id); if(e) e.value = bcCfg[k]; }); }

// ---- ligação com o Realce ----
const bcRealce = ()=> (typeof aneis !== 'undefined' ? aneis : []).find(a=> a.id === bcRealceId) || null;
const bcNomeRealce = ()=> { const a = bcRealce(); return a ? a.nome : ''; };
const bcSlug = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '');
// leques/furos do realce escolhido; realce de cava (sem leque) usa o grupo interno "Furos"
function bcFurosDoRealce(){
  if(!bcRealceId || typeof checklistLeques === 'undefined') return [];
  const out = [];
  checklistLeques.filter(l=> l.anelId === bcRealceId).forEach(l=> checklistFurosDoLeque(l.id).forEach(f=> { const n = parseInt(f.numero, 10); if(!isNaN(n)) out.push({ leque: bcLeque(lequeCode(l)), num: n, f }); }));
  return out;
}
// leques do realce → { código: [números dos furos] }, na ordem do checklist
function bcMapaChecklist(){ const m = new Map(); bcFurosDoRealce().forEach(o=>{ if(!m.has(o.leque)) m.set(o.leque, []); m.get(o.leque).push(o.num); }); m.forEach(v=> v.sort((a, b)=> a - b)); return m; }
function bcMudarRealce(id){
  bcSalvar(); bcRealceId = id || ''; bcCfg = bcLerCfg(bcRealceId);
  bcNuvemPuxar();
  try{ localStorage.setItem(BC_LS + ':realce', bcRealceId); }catch(e){}
  if(bcRealceId && !bcCfg.manual.some(m=> m.px || m.lx)) bcCfg.manual = [];
  if(bcRealceId && !bcCfg.manual.length) bcCarregarDoRealce(true);
  bcSincronizar(); bcMontarManual(); bcRender();
}
// ---- cava: importa o levantado de um CSV "furo; Y; X; Z" (a coluna 2 é o Norte e a 3 é o Leste, como o Datamine exporta) ----
const bcEhCava = ()=> typeof checklistLeques !== 'undefined' && !!bcRealceId && checklistLeques.some(l=> l.anelId === bcRealceId && l.tipo === 'cava');
function bcImportarProjetoCSV(texto){
  const linhas = String(texto || '').replace(/^\uFEFF/, '').split(/\r?\n/).map(l=> l.trim()).filter(Boolean), lidos = [], ignoradas = [];
  linhas.forEach(l=>{
    const q = (l.includes(';') ? l.split(';') : l.includes('\t') ? l.split('\t') : l.split(',').length === 4 ? l.split(',') : l.split(/\s+/)).map(x=> x.trim()).filter(x=> x !== '');
    const num = parseInt(String(q[0]).replace(/\D/g, ''), 10), y = bcNum(q[1]), x = bcNum(q[2]), z = bcNum(q[3]);
    if(q.length < 4 || isNaN(num) || isNaN(x) || isNaN(y) || isNaN(z)){ if(lidos.length || /\d/.test(q[0] || '')) ignoradas.push(l.slice(0, 40)); return; }   // cabeçalho (antes do 1º dado) é ignorado em silêncio
    lidos.push({ num, x, y, z });
  });
  return { lidos, ignoradas };
}
function bcImportarProjetoArquivo(arq){
  if(!arq) return;
  if(!bcEhCava()){ showToast('A importação do levantado por CSV vale para realce de cava.', { tipo:'aviso' }); return; }
  arq.text().then(txt=>{
    const { lidos, ignoradas } = bcImportarProjetoCSV(txt);
    if(!lidos.length){ showToast('Não achei linhas no formato furo; Y; X; Z.', { tipo:'aviso' }); return; }
    const porNum = new Map(bcCfg.manual.map(l=> [parseInt(l.num, 10), l])), fora = []; let ok = 0;
    lidos.forEach(d=>{ const l = porNum.get(d.num); if(!l){ fora.push(d.num); return; }
      const f4 = v=> String(Math.round(v * 1e4) / 1e4); l.lx = f4(d.x); l.ly = f4(d.y); l.lz = f4(d.z); delete l.auto; delete l.base; ok++; });
    bcSalvar(); bcMontarManual(); bcRender();
    showToast(`Levantado importado em ${ok} furo(s)` + (fora.length ? ` · ${fora.length} ${fora.length === 1 ? 'furo do arquivo não está' : 'furos do arquivo não estão'} no checklist (${fora.slice(0, 6).join(', ')}${fora.length > 6 ? '…' : ''})` : '') + (ignoradas.length ? ` · ${ignoradas.length} linha(s) ignorada(s)` : '') + '.', { tipo: fora.length || ignoradas.length ? 'aviso' : 'ok' });
  });
}
// levantado preenchido automaticamente a partir do collar do checklist acompanha a constante de X/Y
function bcAtualizarAuto(){
  const c = bcNum(bcCfg.constante); if(isNaN(c)) return;
  const r4 = v=> String(Math.round(v * 1e4) / 1e4); let n = 0;
  bcCfg.manual.forEach(l=>{ if(l.auto && l.base){ l.lx = r4(l.base.x + c); l.ly = r4(l.base.y + c); l.lz = String(l.base.z); n++; } });
  if(n){ bcSalvar(); bcMontarManual(); }
}
// troca X e Y do levantado de todos os furos da lista (clicar de novo desfaz)
function bcInverterXY(){
  const n = bcCfg.manual.filter(l=> l.lx || l.ly).length;
  if(!n){ showToast('Não há levantado na lista para inverter.', { tipo:'aviso' }); return; }
  bcCfg.manual.forEach(l=>{ [l.lx, l.ly] = [l.ly, l.lx]; if(l.base) l.base = { x: l.base.y, y: l.base.x, z: l.base.z }; });
  bcSalvar(); bcMontarManual(); bcRender(); showToast(`X e Y do levantado invertidos em ${n} furo(s).`, { tipo:'ok' });
}
// refaz o levantado de todos os furos que têm collar salvo no checklist, com a constante atual (sobrescreve o que foi digitado nesses furos)
function bcRefazerLevantado(){
  const mapa = new Map(bcFurosDoRealce().map(o=> [o.leque + '|' + o.num, o.f])), c = bcNum(bcCfg.constante);
  if(isNaN(c)){ showToast('Constante de X/Y inválida.', { tipo:'aviso' }); return; }
  const alvos = bcCfg.manual.filter(l=>{ const f = mapa.get(bcLeque(l.leque) + '|' + parseInt(l.num, 10)); return f && f.leste != null && f.norte != null && f.cota != null; });
  if(!alvos.length){ showToast('Nenhum furo da lista tem collar salvo no checklist.', { tipo:'aviso' }); return; }
  if(!confirm(`Refazer o levantado de ${alvos.length} furo(s) com o collar do checklist + constante ${bcCfg.constante}? O que você digitou nesses furos será substituído.`)) return;
  alvos.forEach(l=>{ const f = mapa.get(bcLeque(l.leque) + '|' + parseInt(l.num, 10)); l.base = { x: f.leste, y: f.norte, z: f.cota }; l.auto = true; });
  bcAtualizarAuto(); bcRender(); showToast(`Levantado refeito em ${alvos.length} furo(s).`, { tipo:'ok' });
}
function bcCarregarDoRealce(auto){
  const fs = bcFurosDoRealce(); if(!bcRealceId){ if(!auto) showToast('Escolha um realce primeiro.', { tipo:'aviso' }); return; }
  if(!fs.length){ if(!auto) showToast('Esse realce não tem leques/furos no checklist.', { tipo:'aviso' }); return; }
  const constante = bcNum(bcCfg.constante) || 0, tem = new Set(bcCfg.manual.map(m=> bcLeque(m.leque) + '|' + parseInt(m.num, 10)));
  let novos = 0, preenchidos = 0, atualizados = 0;
  // clicar de novo atualiza também os furos que já estão na lista com o que está no checklist agora
  if(!auto){
    const r4 = v=> String(Math.round(v * 1e4) / 1e4), cava = bcEhCava(), mapa = new Map(bcCfg.manual.map(m=> [bcLeque(m.leque) + '|' + parseInt(m.num, 10), m]));
    const tr = []; fs.forEach(({ leque, num, f })=>{ const l = mapa.get(leque + '|' + num); if(!l || f.leste == null || f.norte == null || f.cota == null) return;
      const n = cava ? [r4(f.norte), r4(f.leste), String(f.cota)] : [r4(f.leste + constante), r4(f.norte + constante), String(f.cota)], at = cava ? [l.px, l.py, l.pz] : [l.lx, l.ly, l.lz];
      if(n.some((v, i)=> String(at[i]) !== v)) tr.push({ l, f, n, difere: at.some(v=> String(v || '').trim() !== '') }); });
    const sobre = tr.filter(t=> t.difere).length;
    if(tr.length && (!sobre || confirm(`${tr.length} furo(s) já na lista têm coordenada diferente no checklist. Atualizar com o checklist? (${sobre} já têm ${cava ? 'projeto' : 'levantado'} preenchido, que será substituído.)`))){
      tr.forEach(({ l, f, n })=>{ if(cava){ [l.px, l.py, l.pz] = n; } else { [l.lx, l.ly, l.lz] = n; l.auto = true; l.base = { x: f.leste, y: f.norte, z: f.cota }; } }); atualizados = tr.length;
    }
  }
  // furos que saíram do checklist (apagados ou renumerados) também saem da lista
  let removidos = 0;
  if(!auto){
    const noCk = new Set(fs.map(o=> o.leque + '|' + o.num));
    const sobram = bcCfg.manual.filter(m=> !noCk.has(bcLeque(m.leque) + '|' + parseInt(m.num, 10)));
    if(sobram.length){
      const comDado = sobram.filter(m=> ['px','py','pz','lx','ly','lz'].some(k=> String(m[k] || '').trim() !== '')).length;
      const nomes = sobram.slice(0, 8).map(m=> bcLeque(m.leque) + '-F' + String(m.num).padStart(2, '0')).join(', ') + (sobram.length > 8 ? '…' : '');
      if(confirm(`${sobram.length} furo(s) da lista não existem mais no checklist: ${nomes}.${comDado ? ' ' + comDado + ' têm coordenada digitada.' : ''} Remover da lista?`)){
        const fora = new Set(sobram);
        bcCfg.manual = bcCfg.manual.filter(m=> !fora.has(m)); removidos = sobram.length;
      }
    }
  }
  fs.forEach(({ leque, num, f })=>{
    if(tem.has(leque + '|' + num)) return;
    const l = bcNovaLinha(leque, String(num)); novos++;
    // coordenada levantada que já existe no furo (Collar): volta a somar a constante para ficar como a estação mostra
    if(f.leste != null && f.norte != null && f.cota != null && bcEhCava()){ l.px = String(Math.round(f.norte * 1e4) / 1e4); l.py = String(Math.round(f.leste * 1e4) / 1e4); l.pz = String(f.cota); preenchidos++; }   // cava: o collar do checklist entra como PROJETO (Datamine), com X e Y invertidos (X = Norte, Y = Leste)
    else if(f.leste != null && f.norte != null && f.cota != null){ l.lx = String(Math.round((f.leste + constante) * 1e4) / 1e4); l.ly = String(Math.round((f.norte + constante) * 1e4) / 1e4); l.lz = String(f.cota); l.auto = true; l.base = { x: f.leste, y: f.norte, z: f.cota }; preenchidos++; }
    bcCfg.manual.push(l);
  });
  bcSalvar(); bcMontarManual(); bcRender();
  if(!auto) showToast((novos || atualizados || removidos) ? `${removidos ? removidos + ' furo(s) removido(s) (não estão mais no checklist)' + (novos || atualizados ? ' · ' : '') : ''}${novos ? novos + ' furo(s) novo(s) carregado(s)' : ''}${novos && atualizados ? ' · ' : ''}${atualizados ? atualizados + ' atualizado(s) com o checklist' : ''}${preenchidos ? ` · ${preenchidos} com coordenada do checklist${bcEhCava() ? ' no projeto' : ' no levantado'}` : ''}.` : 'Todos os furos do realce já estão na lista e iguais ao checklist.', { tipo: (novos || atualizados || removidos) ? 'ok' : 'aviso' });
}
// grava no realce as coordenadas levantadas (sem a constante) dos furos que casam com leque + número
function bcGravarNoRealce(){
  if(!bcRealceId){ showToast('Escolha um realce primeiro.', { tipo:'aviso' }); return; }
  const r = bcCalcular(); if(isNaN(r.constante)){ showToast('Constante de X/Y inválida.', { tipo:'aviso' }); return; }
  const mapa = new Map(bcFurosDoRealce().map(o=> [o.leque + '|' + o.num, o.f])), alvos = [];
  const r4 = v=> Math.round(v * 1e4) / 1e4;   // tira o ruído de ponto flutuante (0,0001 m)
  const dif = new Map(r.todas.map(l=> [l.leque + '|' + l.num, l]));
  r.pontosLev.forEach(q=>{
    const k = q.leque + '|' + q.num, f = mapa.get(k); if(!f) return;
    const reg = { leste: r4(q.x), norte: r4(q.y), cota: r4(q.z) }, l = dif.get(k);
    if(l){ reg.boca_dx = r4(l.dx); reg.boca_dy = r4(l.dy); reg.boca_dz = r4(l.dz); }
    const igual = f.leste === reg.leste && f.norte === reg.norte && f.cota === reg.cota && (!l || (f.bocaDx === reg.boca_dx && f.bocaDy === reg.boca_dy && f.bocaDz === reg.boca_dz));
    if(!igual) alvos.push({ f, reg, comDif: !!l });
  });
  if(!alvos.length){ showToast('Nada novo para gravar: as caixas não casam com furos do realce, ou já estão iguais.', { tipo:'aviso' }); return; }
  const nDif = alvos.filter(a=> a.comDif).length;
  if(!confirm(`Gravar em ${alvos.length} furo(s) do realce ${bcNomeRealce()}: leste/norte/cota levantados${nDif ? ' e a diferença da boca (aparece no Tratamento)' : ''}? Isso substitui os valores que já estão salvos neles.`)) return;
  const agora = new Date().toISOString();
  alvos.forEach(({ f, reg, comDif })=>{
    f.leste = reg.leste; f.norte = reg.norte; f.cota = reg.cota;
    const upd = { id: f.id, leste: reg.leste, norte: reg.norte, cota: reg.cota };
    if(comDif){ f.bocaDx = reg.boca_dx; f.bocaDy = reg.boca_dy; f.bocaDz = reg.boca_dz; f.bocaEm = agora; Object.assign(upd, { boca_dx: reg.boca_dx, boca_dy: reg.boca_dy, boca_dz: reg.boca_dz, boca_em: agora }); }
    enfileirar('checklist_furos', 'update', upd);
  });
  if(typeof renderAll === 'function') renderAll();
  showToast(`${alvos.length} furo(s) atualizado(s) no realce${nDif ? ' · diferença da boca enviada ao Tratamento' : ''}.`, { tipo:'ok' });
}
function bcOpcoesRealce(){
  const lista = (typeof aneis !== 'undefined' ? aneis : []);
  return '<option value="">— sem realce (avulso) —</option>' + lista.map(a=> `<option value="${bcEsc(a.id)}" ${a.id === bcRealceId ? 'selected' : ''}>${bcEsc(a.nome)}${a.id === (typeof anelAtivoId !== 'undefined' ? anelAtivoId : null) ? ' (ativo)' : ''}</option>`).join('');
}

// ---- caixas por furo ----
const BC_CAMPOS = [['px', 'X'], ['py', 'Y'], ['pz', 'Z'], ['lx', 'X'], ['ly', 'Y'], ['lz', 'Z']];
// ID do furo no padrão do CSV: LQ02-F01 (leque + F com 2 dígitos)
function bcIdFuro(leque, num){ if(bcEhCava()){ const c = parseInt(String(num).replace(/\D/g, ''), 10); return isNaN(c) ? '' : String(c); } const n = parseInt(String(num).replace(/\D/g, ''), 10); return bcLeque(leque) + (isNaN(n) ? '' : '-F' + String(n).padStart(2, '0')); }
// lê o ID de uma linha de CSV: LQ02-F01, lq2 f1, LQ02F01... → { leque:'LQ02', num:1 }
function bcLerIdFuro(t){
  const m = String(t || '').trim().match(/^([A-Za-z]{1,4})\s*0*(\d+)\s*[-_./ ]*\s*F\s*0*(\d+)$/i); if(!m) return null;
  return { leque: m[1].toUpperCase() + String(m[2]).padStart(2, '0'), num: parseInt(m[3], 10) };
}
// CSV de coordenadas por furo: X; Y; Z; ID (LQ00-F00) — o ID fica na ÚLTIMA coluna (aceita também no começo).
// Se houver cabeçalho com X/Y/Z (ou Leste/Norte/Cota), segue a ordem dele; senão, as 3 colunas numéricas viram X, Y, Z.
function bcLerCoordsCSV(texto, cavaLeque){
  const linhas = String(texto || '').replace(/^\uFEFF/, '').split(/\r?\n/).map(l=> l.trim()).filter(Boolean), lidos = [], ignoradas = [];
  let cab = null;
  const sep = l=> (l.includes(';') ? l.split(';') : l.includes('\t') ? l.split('\t') : l.split(',').length >= 4 ? l.split(',') : l.split(/\s+/)).map(x=> x.trim());
  linhas.forEach(l=>{
    const q = sep(l); let ci = -1;
    if(cavaLeque){   // cava: o ID é só o número do furo (1, 25, F25), na última coluna (ou na coluna "ID/Furo" do cabeçalho)
      const idv = t=>{ const m = String(t || '').trim().match(/^F?\s*0*(\d+)$/i); return m ? parseInt(m[1], 10) : null; };
      const idc = cab && cab.id != null ? cab.id : q.length - 1, rest = q.map((_, k)=> k).filter(k=> k !== idc);
      const ord = cab && cab.x != null ? cab : { x:rest[0], y:rest[1], z:rest[2] };
      const x = bcNum(q[ord.x]), y = bcNum(q[ord.y]), z = bcNum(q[ord.z]), num = idv(q[idc]);
      if(num == null || isNaN(x) || isNaN(y) || isNaN(z)){
        if(!lidos.length){ const o = {}; q.forEach((t, k)=>{ const n = t.toLowerCase().replace(/[^a-z]/g, ''); if(n === 'x' || n === 'leste' || n === 'e' || n === 'east') o.x = k; else if(n === 'y' || n === 'norte' || n === 'n' || n === 'north') o.y = k; else if(n === 'z' || n === 'cota' || n === 'elevacao') o.z = k; else if(['id', 'furo', 'hole', 'numero', 'n', 'holeid', 'nfuro'].includes(n)) o.id = k; }); if(o.x != null && o.y != null && o.z != null) cab = o; }
        else ignoradas.push(l.slice(0, 40));
        return;
      }
      lidos.push({ leque:cavaLeque, num, x, y, z }); return;
    }
    for(let k = q.length - 1; k >= 0; k--) if(bcLerIdFuro(q[k])){ ci = k; break; }
    if(ci < 0){
      if(!lidos.length){   // cabeçalho
        const o = {}; q.forEach((t, k)=>{ const n = t.toLowerCase().replace(/[^a-z]/g, ''); if(n === 'x' || n === 'leste' || n === 'e' || n === 'east') o.x = k; else if(n === 'y' || n === 'norte' || n === 'n' || n === 'north') o.y = k; else if(n === 'z' || n === 'cota' || n === 'elevacao') o.z = k; });
        if(o.x != null && o.y != null && o.z != null) cab = o;
      } else ignoradas.push(l.slice(0, 40));
      return;
    }
    const id = bcLerIdFuro(q[ci]), ord = cab || (()=>{ const r = q.map((_, k)=> k).filter(k=> k !== ci); return { x:r[0], y:r[1], z:r[2] }; })();
    const x = bcNum(q[ord.x]), y = bcNum(q[ord.y]), z = bcNum(q[ord.z]);
    if(isNaN(x) || isNaN(y) || isNaN(z)){ ignoradas.push(l.slice(0, 40)); return; }
    lidos.push({ leque: id.leque, num: id.num, x, y, z });
  });
  return { lidos, ignoradas };
}
// grupo: 'p' (projeto) ou 'l' (levantado)
let bcLequeImp = null;   // leque alvo da importação (null = todos)
function bcImportarDoLeque(leque, g){ bcLequeImp = leque; document.getElementById(g === 'p' ? 'bc-csv-p' : 'bc-csv-l').click(); }
function bcImportarCoordsArquivo(arq, g, soLeque){
  if(!arq) return;
  arq.text().then(txt=>{
    const cavaLq = bcEhCava() ? ((bcCfg.manual[0] && bcLeque(bcCfg.manual[0].leque)) || [...bcMapaChecklist().keys()][0] || '') : '', todos = bcLerCoordsCSV(txt, bcEhCava() ? (cavaLq || 'FUROS') : null), ignoradas = todos.ignoradas, outros = soLeque ? todos.lidos.filter(d=> d.leque !== soLeque).length : 0, lidos = soLeque ? todos.lidos.filter(d=> d.leque === soLeque) : todos.lidos, nome = g === 'p' ? 'Projeto' : 'Levantado';
    if(!lidos.length){ showToast(soLeque && outros ? `O arquivo não tem furos de ${soLeque}.` : (bcEhCava() ? 'Não achei linhas no formato X; Y; Z; ID (ID = número do furo).' : 'Não achei linhas no formato X; Y; Z; ID (LQ00-F00).'), { tipo:'aviso' }); return; }
    const mapa = new Map(bcCfg.manual.map(l=> [bcLeque(l.leque) + '|' + parseInt(l.num, 10), l])), fora = []; let ok = 0;
    const f4 = v=> String(Math.round(v * 1e4) / 1e4);
    lidos.forEach(d=>{ const l = mapa.get(d.leque + '|' + d.num); if(!l){ fora.push(bcIdFuro(d.leque, d.num)); return; }
      l[g + 'x'] = f4(d.x); l[g + 'y'] = f4(d.y); l[g + 'z'] = f4(d.z); if(g === 'l'){ delete l.auto; delete l.base; } ok++; });
    bcSalvar(); bcMontarManual(); bcRender();
    showToast(`${nome}${soLeque ? ' de ' + soLeque : ''} importado em ${ok} furo(s)` + (outros ? ` · ${outros} de outros leques ignorado(s)` : '') + (fora.length ? ` · ${fora.length} fora da lista (${fora.slice(0, 5).join(', ')}${fora.length > 5 ? '…' : ''})` : '') + (ignoradas.length ? ` · ${ignoradas.length} linha(s) ignorada(s)` : ''), { tipo: ok ? 'ok' : 'aviso' });
  });
}
function bcCardHtml(l, i){
  return `
    <div class="bc-fcard" data-i="${i}">
      <div class="bc-fcab">
        <label>ID do furo<input type="text" value="${bcEsc(bcIdFuro(l.leque, l.num))}" readonly tabindex="-1" class="bc-ro"></label>
        <span class="bc-chip" id="bc-chip-${i}"></span>
        <button type="button" class="bc-del" title="tirar este furo da conferência (ex.: não foi realizado)" onclick="bcDelLinha(${i})">✕</button>
      </div>
      <div class="bc-grupos">
        <fieldset><legend>Projeto (Datamine)</legend>${BC_CAMPOS.slice(0, 3).map(([k, r])=> `<label>${r}<input type="text" inputmode="decimal" data-k="${k}" value="${bcEsc(l[k])}" autocomplete="off"></label>`).join('')}</fieldset>
        <fieldset><legend>Levantado (estação)</legend>${BC_CAMPOS.slice(3).map(([k, r])=> `<label>${r}<input type="text" inputmode="decimal" data-k="${k}" value="${bcEsc(l[k])}" autocomplete="off"></label>`).join('')}</fieldset>
      </div>
    </div>`;
}
// agrupa as caixas por leque; cada leque pode ser recolhido para aproveitar a tela
function bcMontarManual(){
  const box = document.getElementById('bc-man'); if(!box) return;
  const dica = document.getElementById('bc-dica-csv'); if(dica) dica.textContent = bcEhCava() ? 'colunas X; Y; Z; ID (ID = só o número do furo, ex.: 25)' : 'colunas X; Y; Z; ID (LQ00-F00)';
  const m = bcCfg.manual, grupos = new Map();
  m.forEach((l, i)=>{ const k = bcLeque(l.leque); if(!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(i); });
  box.innerHTML = [...grupos.entries()].map(([k, idx])=> `
    <section class="bc-gleque ${bcCfg.recolhidos.includes(k) ? 'recolhido' : ''}" data-leque="${bcEsc(k)}">
      <header class="bc-gcab"><button type="button" class="bc-tog" aria-expanded="${bcCfg.recolhidos.includes(k) ? 'false' : 'true'}" onclick="bcAlternarLeque(this.closest('.bc-gleque').dataset.leque)" title="recolher / expandir este leque"><i>▾</i><b>${k ? bcEsc(k) : 'Sem leque'}</b></button><span class="bc-gres" id="bc-gres-${bcEsc(k)}"></span><span class="bc-gimp"><button type="button" class="nota-chip" onclick="bcImportarDoLeque(this.closest('.bc-gleque').dataset.leque, 'p')" title="importa só os furos de ${bcEsc(k)} (ID LQ00-F00) no PROJETO">Projeto (CSV)</button><button type="button" class="nota-chip" onclick="bcImportarDoLeque(this.closest('.bc-gleque').dataset.leque, 'l')" title="importa só os furos de ${bcEsc(k)} (ID LQ00-F00) no LEVANTADO">Levantado (CSV)</button></span></header>
      ${idx.map(i=> bcCardHtml(m[i], i)).join('')}
    </section>`).join('') || '<div class="bc-vazio-m">Nenhum furo na lista.</div>';
  bcAtualizarChips();
}
function bcAlternarLeque(k){
  const r = bcCfg.recolhidos, i = r.indexOf(k); if(i >= 0) r.splice(i, 1); else r.push(k);
  bcSalvar(); const sec = [...document.querySelectorAll('.bc-gleque')].find(e=> e.dataset.leque === k);
  if(sec){ const fechado = r.includes(k); sec.classList.toggle('recolhido', fechado); sec.querySelector('.bc-tog').setAttribute('aria-expanded', String(!fechado)); }
}
function bcRecolherTodos(recolher){
  bcCfg.recolhidos = recolher ? [...new Set(bcCfg.manual.map(l=> bcLeque(l.leque)))] : []; bcSalvar(); bcMontarManual();
}
function bcAtualizarChips(){
  (bcCfg.manual || []).forEach((_, i)=> bcChip(i));
  const r = bcResultado; if(!r) return;
  document.querySelectorAll('.bc-gres').forEach(e=>{
    const k = e.closest('.bc-gleque').dataset.leque, g = r.grupos.find(x=> x.nome === k), tot = bcCfg.manual.filter(l=> bcLeque(l.leque) === k).length;
    const ps = bcCfg.manual.filter(l=> bcLeque(l.leque) === k).map(bcPreench), semLev = ps.filter(x=> x.p === 'ok' && x.v === 'vazio').length, semProj = ps.filter(x=> x.v === 'ok' && x.p === 'vazio').length, incomp = ps.filter(x=> x.p === 'parcial' || x.v === 'parcial').length;
    const pend = (semLev ? ` · ${semLev} sem levantado` : '') + (semProj ? ` · ${semProj} sem projeto` : '') + (incomp ? ` · ${incomp} incompleto(s)` : '');
    e.textContent = (g ? `${g.n}/${tot} conferidos · ${g.fora ? g.fora + ' fora' : 'todos OK'}` : `${tot} furo(s) · nada conferido`) + pend;
    e.className = 'bc-gres' + (g ? (g.fora ? ' bad' : ' good') : '');
    const card = e.closest('.bc-gleque'); card.classList.toggle('conf-ok', !!g && !g.fora && g.n >= tot); card.classList.toggle('conf-fora', !!g && g.fora > 0);
    if(g && !g.fora && g.n >= tot) e.textContent = '✔ ' + e.textContent;
    e.classList.toggle('pend', !!pend);
  });
}
// situação de preenchimento de um furo: cada lado (projeto / levantado) pode estar vazio, incompleto ou completo
function bcPreench(l){
  const lado = ks=>{ const n = ks.filter(k=> String(l[k] == null ? '' : l[k]).trim() !== '').length; return n === 0 ? 'vazio' : (n === 3 ? 'ok' : 'parcial'); };
  const faltam = ks=> ks.filter(k=> String(l[k] == null ? '' : l[k]).trim() === '').map(k=> k.slice(1).toUpperCase()).join('/');
  const p = lado(['px', 'py', 'pz']), v = lado(['lx', 'ly', 'lz']);
  return { p, v, fp: faltam(['px', 'py', 'pz']), fv: faltam(['lx', 'ly', 'lz']) };
}
function bcChip(i){
  const c = document.getElementById('bc-chip-' + i); if(!c) return;
  { const st = bcPreench(bcCfg.manual[i]), card = c.closest('.bc-fcard'), fs = card ? card.querySelectorAll('fieldset') : [];
    const marca = (el, est, outro)=>{ if(!el) return; el.classList.toggle('bc-ok', est === 'ok'); el.classList.toggle('bc-falta', est !== 'ok' && outro !== 'vazio' || est === 'parcial'); };
    marca(fs[0], st.p, st.v); marca(fs[1], st.v, st.p);
    let aviso = '';
    if(st.p === 'parcial') aviso = '⚠ Projeto incompleto (falta ' + st.fp + ')';
    else if(st.v === 'parcial') aviso = '⚠ Levantado incompleto (falta ' + st.fv + ')';
    else if(st.p === 'ok' && st.v === 'vazio') aviso = '⏳ Projeto preenchido · falta o levantado';
    else if(st.v === 'ok' && st.p === 'vazio') aviso = '⏳ Levantado preenchido · falta o projeto';
    if(aviso){ c.className = 'bc-chip falta'; c.textContent = aviso; c.title = ''; return; }
  }
  const r = bcResultado; const l = r && r.grupos.flatMap(g=> g.linhas).find(x=> x.proj.manual && x.lev.manual && x.leque === bcLeque(bcCfg.manual[i].leque) && x.num === parseInt(bcCfg.manual[i].num, 10));
  c.className = 'bc-chip' + (l ? (l.ok ? ' ok' : ' fora') : '');
  c.textContent = l ? (l.planta > 100 ? (Math.hypot(l.lev.y - l.proj.x, l.lev.x - l.proj.y) < 100 ? '✕ X e Y parecem invertidos (botão Inverter X e Y)' : '✕ confira a constante de X/Y') : `${l.ok ? '✓' : '✕'} 2D ${bcFmt(l.planta)}`) : '';
  c.title = l && l.planta > 100 ? 'Desvio de ' + bcFmt(l.planta) + ' m: a constante é descontada do X/Y levantado. Digite o levantado como a estação mostra, ou ponha a constante em 0 se já estiver sem ela.' : '';
}
function bcDelLinha(i){ bcCfg.manual.splice(i, 1); bcSalvar(); bcMontarManual(); bcRender(); }
// coordenadas já preenchidas são dados sensíveis: pede confirmação antes de editar (vale enquanto o foco ficar no mesmo furo)
let bcDesbloq = null;
document.addEventListener('focusin', async e=>{
  const inp = e.target.closest && e.target.closest('#bc-man input'); if(!inp || inp.readOnly) return;
  const card = inp.closest('.bc-fcard'), l = card && bcCfg.manual[+card.dataset.i]; if(!l) return;
  const chave = bcLeque(l.leque) + '|' + l.num;
  if(bcDesbloq === chave || inp.value.trim() === '') return;
  inp.blur();
  const ok = await confirmDialog(`⚠ Você vai alterar coordenadas já preenchidas do furo <b>${bcEsc(bcIdFuro(l.leque, l.num))}</b>. São dados sensíveis: é isso mesmo que quer fazer?`, 'Sim, alterar as coordenadas');
  if(ok){ bcDesbloq = chave; inp.focus(); }
});
document.addEventListener('focusout', e=>{
  const card = e.target.closest && e.target.closest('#bc-man .bc-fcard'); if(!card) return;
  if(!(e.relatedTarget && card.contains(e.relatedTarget))) bcDesbloq = null;
});
// digitar e colar "X Y Z" de uma vez; Enter passa para o próximo campo
document.addEventListener('input', e=>{
  const inp = e.target.closest && e.target.closest('#bc-man input'); if(!inp || inp.readOnly) return;
  const i = +inp.closest('.bc-fcard').dataset.i; bcCfg.manual[i][inp.dataset.k] = inp.value; if(/^l[xyz]$/.test(inp.dataset.k)) delete bcCfg.manual[i].auto; bcSalvar();
  clearTimeout(bcTimer); bcTimer = setTimeout(()=>{ bcRender(); }, 200);
});
document.addEventListener('paste', e=>{
  const inp = e.target.closest && e.target.closest('#bc-man input[data-k]'); if(!inp || !/^[pl][xyz]$/.test(inp.dataset.k)) return;
  const partes = (e.clipboardData.getData('text') || '').trim().split(/[\t;\s]+/).filter(Boolean);
  if(partes.length !== 3 || partes.some(p=> isNaN(bcNum(p)))) return;
  e.preventDefault();
  const i = +inp.closest('.bc-fcard').dataset.i, g = inp.dataset.k[0];
  ['x', 'y', 'z'].forEach((r, n)=>{ bcCfg.manual[i][g + r] = partes[n]; const f = inp.closest('fieldset').querySelector(`[data-k="${g + r}"]`); if(f) f.value = partes[n]; });
  if(g === 'l') delete bcCfg.manual[i].auto;
  bcSalvar(); bcRender();
});
document.addEventListener('keydown', e=>{
  if(e.key !== 'Enter') return; const inp = e.target.closest && e.target.closest('#bc-man input'); if(!inp) return;
  e.preventDefault(); const todos = [...document.querySelectorAll('#bc-man input:not([readonly])')].filter(x=> x.offsetParent), k = todos.indexOf(inp);
  if(k < todos.length - 1) todos[k + 1].focus(); else inp.blur();
});

// ---- tabela para o relatório (imagem PNG e cópia formatada) ----
function bcHtmlRelatorio(comCoord){
  const r = bcCalcularRel();
  const INK = '#191231', MUT = '#6c6c7d', LN = '#e3e3ec', OK = '#2e9b57', BAD = '#d6453d', ACC = '#ff431d';
  const F = "'Segoe UI',Arial,sans-serif";
  const th = (t, a)=> `<th style="padding:8px 10px;background:#f1f1f6;color:${MUT};font:700 11px ${F};text-transform:uppercase;letter-spacing:.5px;text-align:${a || 'right'};border-bottom:2px solid ${INK};white-space:nowrap;">${t}</th>`;
  const td = (t, o = {})=> `<td style="padding:9px 10px;border-bottom:1px solid ${LN};text-align:${o.a || 'right'};font:${o.b ? '700' : '400'} 14px ${F};white-space:nowrap;color:${o.c || INK};${o.bg ? 'background:' + o.bg + ';' : ''}">${t}</td>`;
  const cinza = v=> td(bcFmt(v), { c:MUT });
  const kpi = (rot, val, cor)=> `<td style="padding:6px 16px 6px 0;vertical-align:top;"><div style="font:700 10.5px ${F};color:${MUT};text-transform:uppercase;letter-spacing:.5px;">${rot}</div><div style="font:800 17px ${F};color:${cor || INK};">${val}</div></td>`;
  const blocos = r.grupos.map(g=> {
    const cab = '<tr>' + th('Furo', 'left') + (comCoord ? th('X proj.') + th('Y proj.') + th('Z proj.') + th('X lev.') + th('Y lev.') + th('Z lev.') : '') + th('ΔX') + th('ΔY') + th('2D') + th('Status', 'center') + '</tr>';
    const linhas = g.linhas.map((l, k)=> {
      const bg = k % 2 ? '#fafafc' : '#ffffff', fp = l.planta > r.tolP + 1e-9;
      return '<tr>' + td('F' + l.num, { a:'left', b:true, bg })
        + (comCoord ? [l.proj.x, l.proj.y, l.proj.z, l.lev.x, l.lev.y, l.lev.z].map(v=> td(bcFmt(v), { c:MUT, bg })).join('') : '')
        + [l.dx, l.dy].map(v=> td(bcFmt(v, true), { c:MUT, bg })).join('')
        + td(bcFmt(l.planta), { b:true, c: fp ? BAD : INK, bg })
        + td(`<span style="display:inline-block;padding:3px 12px;border-radius:999px;background:${l.ok ? OK : BAD};color:#fff;font:700 12px ${F};">${l.ok ? 'OK' : 'FORA'}</span>`, { a:'center', bg }) + '</tr>';
    }).join('');
    const alerta = g.alertaZ ? `<div style="margin-top:8px;padding:8px 12px;background:#fff4d6;border-left:4px solid #d9a21b;font:600 12.5px ${F};color:#7a5200;">Atenção: todos os furos com ΔZ ${g.mediaDz > 0 ? 'positivo' : 'negativo'} (média ${bcFmt(g.mediaDz, true)} m). Possível erro sistemático de cota (altura do prisma/instrumento ou nível do piso).</div>` : '';
    return `<div style="margin-top:18px;border:1px solid ${LN};border-radius:8px;padding:14px 16px;background:#fff;">
      <table style="border-collapse:collapse;margin-bottom:10px;"><tr>
        <td style="padding:0 26px 0 0;vertical-align:middle;font:800 24px ${F};color:${INK};">${bcEsc(g.nome)}</td>
        ${kpi('Furos', g.n)}${kpi('Fora da tolerância', g.fora, g.fora ? BAD : OK)}
      </tr></table>
      <table style="border-collapse:collapse;width:100%;"><thead>${cab}</thead><tbody>${linhas}</tbody></table>${alerta}</div>`;
  }).join('');
  const orf = (tit, arr, fn)=> arr.length ? `<div style="margin-top:12px;padding:8px 12px;background:#f1f1f6;border-radius:6px;font:400 12.5px ${F};color:${INK};"><b>${tit}:</b> ${arr.map(fn).join(', ')}</div>` : '';
  const d = new Date(), data = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  const banner = r.total ? `<div style="display:inline-block;padding:7px 16px;border-radius:999px;background:${r.fora ? BAD : OK};color:#fff;font:700 14px ${F};">${r.fora ? r.fora + ' de ' + r.total + ' furo(s) fora da tolerância' : 'Todos os ' + r.total + ' furo(s) dentro da tolerância'}</div>` : '';
  return `<div style="background:#fff;color:${INK};font-family:${F};padding:22px;display:inline-block;min-width:${comCoord ? 1000 : 640}px;">
    <table style="border-collapse:collapse;width:100%;"><tr>
      <td style="border-left:6px solid ${ACC};padding-left:12px;"><div style="font:800 22px ${F};">Conferência de bocas de furo</div><div style="font:400 12.5px ${F};color:${MUT};margin-top:2px;">${bcNomeRealce() ? 'Realce ' + bcEsc(bcNomeRealce()) + ' · ' : ''}${data} · tolerância: planta ≤ ${bcFmt(r.tolP)} m · 3D ≤ ${bcFmt(r.tol3)} m</div></td>
      <td style="text-align:right;vertical-align:middle;">${banner}</td></tr></table>
    ${blocos}
    ${orf('Projeto sem levantamento', r.semLev, f=> bcEsc(f.leque) + ' F' + f.num)}${orf('Levantado sem projeto', r.semProj, p=> bcEsc(p.nome))}
    <div style="margin-top:14px;font:400 11px ${F};color:${MUT};display:flex;justify-content:space-between;gap:20px;"><span>Desvio = levantado − projeto, em metros. Valor em vermelho = acima da tolerância.</span><span>BlastHole Manager · Trust Soluções Geológicas</span></div></div>`;
}
// ---- PDF no mesmo modelo do relatório de Tratamento (cabeçalho oficial, seções numeradas, marca d'água) ----
async function bcPdfRelatorio(){
  const r = bcCalcularRel();
  if(!r.total){ showToast('Nada para exportar: confira ao menos um furo e marque ao menos um leque (preencha projeto e levantado).', { tipo:'aviso' }); return; }
  if(!window.jspdf){ showToast('Biblioteca de PDF ainda carregando, tente novamente em 1s.', { tipo:'aviso' }); return; }
  const doc = new window.jspdf.jsPDF(), PROJ = (typeof configApp !== 'undefined' && configApp.projetoAtivo) || '';
  const hoje = new Date().toLocaleDateString('pt-BR'), quem = (typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : '') || '';
  const PRETO = 20, CINZA = [235, 235, 235], CINZA2 = [217, 217, 217], VERM = [163, 40, 31], VERDE = [29, 107, 59];
  const comCoord = !!bcCfg.coordRel, realce = bcNomeRealce();
  const asc = t=> String(t).replace(/\u2212/g, '-');   // a fonte do PDF não tem o sinal de menos tipográfico
  const f3 = v=> asc(bcFmt(v)), fs3 = v=> asc(bcFmt(v, true));
  let y = 0;
  const linhaH = yy=>{ doc.setDrawColor(0); doc.setLineWidth(0.35); doc.line(15, yy, 195, yy); doc.setLineWidth(0.2); };
  try{ doc.addImage('data:image/png;base64,' + R2D_LOGO_B64, 'PNG', 15, 11, 54, 54 * 216 / 943); }catch(e){}
  doc.setTextColor(PRETO); doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text('RELATÓRIO DE CONFERÊNCIA DE BOCAS DE FURO', 195, 17, { align:'right' });
  doc.setFontSize(10.5); doc.setFont('helvetica', 'normal'); doc.text('Boca de projeto × ponto levantado — perfilagem de furos de lavra', 195, 23, { align:'right' });
  doc.setFontSize(9); doc.setTextColor(90); doc.text('Emitido em ' + hoje, 195, 28.5, { align:'right' }); doc.setTextColor(PRETO);
  linhaH(33); y = 40;
  const tituloSecao = t=>{ if(y > 262){ doc.addPage(); y = 20; } doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.text(t, 15, y); y += 2; doc.setLineWidth(0.2); doc.setDrawColor(120); doc.line(15, y, 195, y); y += 6; };
  // 1. Identificação
  tituloSecao('1. IDENTIFICAÇÃO');
  const ident = [['Projeto', PROJ || '—', 'Realce', realce || '—'], ['Tolerância 2D (planta)', 'até ' + f3(r.tolP) + ' m', 'Critério', 'Apenas 2D (X e Y)'], ['Constante X/Y', bcFmt(r.constante).replace(/,000$/, '') + ' (descontada)', 'Elaborado por', quem || '—']];
  doc.setFontSize(9);
  ident.forEach(row=>{ const rh = Math.max(7, doc.splitTextToSize(row[1], 40).length * 4 + 3);
    doc.setFillColor(...CINZA); doc.rect(15, y, 38, rh, 'F'); doc.rect(98, y, 36, rh, 'F');
    doc.setDrawColor(120); doc.rect(15, y, 180, rh); [53, 98, 134].forEach(x=> doc.line(x, y, x, y + rh));
    doc.setFont('helvetica', 'bold'); doc.text(row[0], 17, y + 4.6); doc.text(row[2], 100, y + 4.6);
    doc.setFont('helvetica', 'normal'); doc.text(doc.splitTextToSize(row[1], 40), 55, y + 4.6); doc.text(doc.splitTextToSize(row[3], 57), 136, y + 4.6); y += rh; });
  y += 6;
  // 2. Resumo
  tituloSecao('2. RESUMO GERAL');
  const colR = [['Leques conferidos', String(r.grupos.length)], ['Furos conferidos', String(r.total)], ['Dentro da tolerância', String(r.total - r.fora)], ['Fora da tolerância', String(r.fora)]], wR = 180 / colR.length;
  doc.setDrawColor(120); doc.setFontSize(8.5);
  colR.forEach(([rot, v], k)=>{ const x = 15 + k * wR; doc.setFillColor(...CINZA); doc.rect(x, y, wR, 6, 'FD'); doc.rect(x, y + 6, wR, 8, 'D');
    doc.setFont('helvetica', 'bold'); doc.setTextColor(PRETO); doc.text(rot, x + wR / 2, y + 4.1, { align:'center' }); doc.setFontSize(11);
    if(k === 3 && r.fora) doc.setTextColor(...VERM); doc.text(v, x + wR / 2, y + 12, { align:'center' }); doc.setTextColor(PRETO); doc.setFontSize(8.5); });
  y += 20;
  // 3. Conferência por leque
  tituloSecao('3. CONFERÊNCIA POR LEQUE');
  // tabela genérica: X = limites das colunas, cab = títulos, linhas = [[células], { fill, cores }]
  const tabela = (X, cab, linhas, estilo)=>{
    const n = X.length - 1, desenharCab = ()=>{ doc.setFillColor(...CINZA2); doc.setDrawColor(0); doc.rect(15, y, 180, 8, 'FD'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(PRETO);
      cab.forEach((t, c)=>{ if(c) doc.line(X[c], y, X[c], y + 8); if(c === 0) doc.text(t, X[c] + 2, y + 5.2); else doc.text(t, X[c + 1] - 2, y + 5.2, { align:'right' }); }); y += 8; };
    if(y + 8 + 5.6 > 281){ doc.addPage(); y = 20; }
    desenharCab();
    linhas.forEach(([cel, op])=>{ op = op || {}; const rh = 5.6;
      if(y + rh > 281){ doc.addPage(); y = 20; desenharCab(); }
      if(op.fill){ doc.setFillColor(...op.fill); doc.rect(15, y, 180, rh, 'F'); }
      doc.setDrawColor(150); doc.rect(15, y, 180, rh); for(let c = 1; c < n; c++) doc.line(X[c], y, X[c], y + rh);
      cel.forEach((t, c)=>{ if(t === '' || t == null) return; const cor = (op.cores && op.cores[c]) || PRETO;
        doc.setFont('helvetica', (c === 0 || (op.negrito && op.negrito[c])) ? 'bold' : 'normal'); doc.setFontSize(8.5); doc.setTextColor(...(Array.isArray(cor) ? cor : [cor, cor, cor]));
        if(c === 0) doc.text(String(t), X[c] + 2, y + rh - 1.8); else doc.text(String(t), X[c + 1] - 2, y + rh - 1.8, { align:'right' }); });
      y += rh; });
    doc.setTextColor(PRETO);
  };
  r.grupos.forEach((g, gi)=>{
    if(gi > 0 || y > 245){ doc.addPage(); y = 20; }   // um leque por folha: diferenças e coordenadas juntas
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(PRETO);
    doc.text(`Leque ${g.nome}  —  ${g.n} ${g.n === 1 ? 'furo' : 'furos'}  ·  ${g.fora ? g.fora + ' fora da tolerância' : 'todos dentro da tolerância'}`, 15, y); y += 3.5;
    const X = [15, 45, 85, 125, 160, 195];   // FURO | DIF. X | DIF. Y | 2D | STATUS
    tabela(X, ['FURO', 'DIF. X (m)', 'DIF. Y (m)', '2D (m)', 'STATUS'], g.linhas.map(l=>{
      const fp = l.planta > r.tolP + 1e-9;
      return [['F' + l.num, fs3(l.dx), fs3(l.dy), f3(l.planta), l.ok ? 'OK' : 'FORA'], { fill: l.ok ? null : [253, 236, 234], cores: { 3: fp ? VERM : PRETO, 4: l.ok ? VERDE : VERM }, negrito: { 3:1, 4:1 } }];
    }));
    if(g.alertaZ){ y += 1.5; doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(122, 82, 0);
      const t = doc.splitTextToSize(`Atenção: todos os furos com diferença em Z ${g.mediaDz > 0 ? 'positiva' : 'negativa'} (média ${fs3(g.mediaDz)} m). Possível erro sistemático de cota (altura do prisma/instrumento ou nível do piso).`, 180);
      if(y + t.length * 3.6 > 284){ doc.addPage(); y = 20; } doc.text(t, 15, y + 2.5); y += t.length * 3.6 + 1.5; doc.setTextColor(PRETO); }
    if(comCoord){ y += 3; if(y + 2.5 + 8 + 5.6 * Math.min(g.linhas.length, 3) > 281){ doc.addPage(); y = 20; } doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text(`Coordenadas — ${g.nome} (m)`, 15, y); y += 2.5;
      tabela([15, 33, 59.5, 86, 112.5, 139, 165, 195], ['FURO', 'X PROJ.', 'Y PROJ.', 'Z PROJ.', 'X LEV.', 'Y LEV.', 'Z LEV.'].slice(0, 7), g.linhas.map(l=> [['F' + l.num, f3(l.proj.x), f3(l.proj.y), f3(l.proj.z), f3(l.lev.x), f3(l.lev.y), f3(l.lev.z)]])); }
    y += 7;
  });
  // 4. Furos sem par
  if(r.semLev.length || r.semProj.length){
    tituloSecao('4. FUROS SEM PAR'); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    [['Projeto sem levantamento', r.semLev.map(f=> f.leque + ' F' + f.num)], ['Levantado sem projeto', r.semProj.map(p=> p.nome)]].forEach(([t, lst])=>{ if(!lst.length) return;
      const tx = doc.splitTextToSize(`${t}: ${lst.join(', ')}`, 180); if(y + tx.length * 4 > 284){ doc.addPage(); y = 20; } doc.text(tx, 15, y); y += tx.length * 4 + 2; });
    y += 4;
  }
  // Nota e assinatura
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(80);
  const nota = doc.splitTextToSize('Diferença = coordenada levantada - coordenada de projeto, em metros. 2D = distância horizontal entre a boca levantada e a de projeto (X e Y); só o 2D conta para aprovar o furo. Valores em vermelho estão acima da tolerância.', 180);
  if(y + nota.length * 3.4 + 22 > 284){ doc.addPage(); y = 20; }
  doc.text(nota, 15, y); y += nota.length * 3.4 + 12; doc.setTextColor(PRETO);
  doc.setDrawColor(0); doc.line(15, y, 85, y); doc.setFontSize(8.5); doc.setFont('helvetica', 'bold'); if(quem){ doc.text(quem, 15, y + 4.5); } doc.setFont('helvetica', 'normal'); doc.setTextColor(90); doc.text('Elaborado por  ·  ' + hoje, 15, y + (quem ? 8.5 : 4.5)); doc.setTextColor(PRETO);
  adicionarMarcaDaguaPDF(doc, 0.09);   // mais clara que a dos outros relatórios: não atrapalha a leitura das tabelas
  adicionarNumeracaoPaginas(doc);
  const np = doc.getNumberOfPages();
  for(let p = 1; p <= np; p++){ doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(110); doc.setDrawColor(180); doc.line(15, 289, 195, 289);
    doc.text('Relatório de Conferência de Bocas de Furo' + (realce ? '  ·  ' + realce : '') + (PROJ ? '  ·  ' + PROJ : '') + '  ·  Emitido em ' + hoje, 15, 293.5); doc.setTextColor(PRETO); }
  const d = new Date(), nome = `conferencia_bocas${realce ? '_' + bcSlug(realce) : ''}_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.pdf`;
  await baixarOuCompartilharPDF(doc, nome, true);
  showToast('Relatório em PDF gerado.', { tipo:'ok' });
}

async function bcImagemRelatorio(){
  const c = bcCalcularRel(); if(!c.total){ showToast('Nada para exportar: marque ao menos um leque com furos conferidos.', { tipo:'aviso' }); return; }
  if(typeof html2canvas !== 'function'){ showToast('A biblioteca de imagem não carregou (precisa de internet na primeira vez).', { tipo:'aviso' }); return; }
  const btn = document.getElementById('bc-rel-img'), txt = btn.textContent; btn.disabled = true; btn.textContent = 'Gerando imagem…';
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-20000px;top:0;z-index:-1;';
  host.innerHTML = bcHtmlRelatorio(!!bcCfg.coordRel); document.body.appendChild(host);
  try{
    const alvo = host.firstElementChild;
    const canvas = await html2canvas(alvo, { backgroundColor:'#ffffff', scale:2, useCORS:true, windowWidth: Math.max(alvo.scrollWidth + 40, 700) });
    const blob = await new Promise((ok, er)=> canvas.toBlob(b=> b ? ok(b) : er(new Error('falha ao gerar o PNG')), 'image/png'));
    const dt = new Date(), nome = `conferencia-bocas${bcNomeRealce() ? '-' + bcSlug(bcNomeRealce()) : ''}-${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}.png`;
    if(typeof baixarBlob === 'function') baixarBlob(blob, nome); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); }
    showToast('Imagem baixada: ' + nome, { tipo:'ok' });
  }catch(e){ showToast('Erro ao gerar a imagem: ' + (e && e.message ? e.message : e), { tipo:'aviso' }); }
  finally{ host.remove(); btn.disabled = false; btn.textContent = txt; }
}
async function bcCopiarRelatorio(){
  const c = bcCalcularRel(); if(!c.total){ showToast('Nada para copiar: marque ao menos um leque com furos conferidos.', { tipo:'aviso' }); return; }
  const html = bcHtmlRelatorio(!!bcCfg.coordRel);
  const t = bcTabela(), texto = [t.cab, ...t.linhas].map(l=> l.join('\t')).join('\n');
  try{
    if(!window.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write) throw new Error('sem ClipboardItem');
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type:'text/html' }), 'text/plain': new Blob([texto], { type:'text/plain' }) })]);
    showToast('Tabela copiada: cole no Word ou no Excel.', { tipo:'ok' });
  }catch(e){ bcCopiar(); }
}

// ---- exportação ----
function bcTabela(){
  const r = bcCalcularRel();
  const cab = ['Realce', 'Leque', 'Furo', 'X projeto', 'Y projeto', 'Z projeto', 'X levantado', 'Y levantado', 'Z levantado', 'ΔX', 'ΔY', '2D', 'Status', 'Azimute', 'Mergulho', 'Comprimento'];
  const linhas = [];
  r.grupos.forEach(g=> g.linhas.forEach(l=> linhas.push([bcNomeRealce(), l.leque, 'F' + l.num, ...[l.proj.x, l.proj.y, l.proj.z, l.lev.x, l.lev.y, l.lev.z, l.dx, l.dy, l.planta].map(bcFmtExp), l.ok ? 'OK' : 'FORA', bcFmtOpc(l.proj.az), bcFmtOpc(l.proj.mergulho), bcFmtOpc(l.proj.comp)])));
  return { cab, linhas };
}
function bcExportarCSV(){
  bcRender();
  const t = bcTabela(); if(!t.linhas.length){ showToast('Nada para exportar: cole o projeto e o levantamento.', { tipo:'aviso' }); return; }
  const cel = v => /[;"\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
  const csv = '﻿' + [t.cab, ...t.linhas].map(l=> l.map(cel).join(';')).join('\r\n');
  const d = new Date(), nome = `conferencia-bocas${bcNomeRealce() ? '-' + bcSlug(bcNomeRealce()) : ''}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.csv`;
  const blob = new Blob([csv], { type:'text/csv;charset=utf-8' });
  if(typeof baixarBlob === 'function') baixarBlob(blob, nome);
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); }
  showToast('CSV exportado.', { tipo:'ok' });
}
function bcCopiar(){
  bcRender();
  const t = bcTabela(); if(!t.linhas.length){ showToast('Nada para copiar: cole o projeto e o levantamento.', { tipo:'aviso' }); return; }
  const txt = [t.cab, ...t.linhas].map(l=> l.join('\t')).join('\n');
  const ok = ()=> showToast('Tabela copiada (separada por tabulação).', { tipo:'ok' });
  const falha = ()=>{ const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
    try{ document.execCommand('copy') ? ok() : showToast('Não foi possível copiar.', { tipo:'aviso' }); }catch(e){ showToast('Não foi possível copiar.', { tipo:'aviso' }); } ta.remove(); };
  (navigator.clipboard ? navigator.clipboard.writeText(txt).then(ok).catch(falha) : falha());
}

// monta a tela na primeira vez que a aba é aberta
{ const omv = mostrarView; mostrarView = function(v){ const r = omv.apply(this, arguments); if(v === 'bocas') bcMontar(); return r; }; }

// Tempo real: quando outro aparelho grava coordenadas de um realce, este recebe na hora (além da atualização automática a cada ~45 s e ao voltar ao app).
(function(){
  let canal = null, t = null;
  const agendar = ()=>{ clearTimeout(t); t = setTimeout(()=>{ try{ bcNuvemPuxar(); }catch(e){} }, 700); };
  setInterval(()=>{
    if(canal || typeof db === 'undefined' || typeof db.channel !== 'function' || typeof usuarioAtual === 'undefined' || !usuarioAtual) return;
    try{ canal = db.channel('bocas_config').on('postgres_changes', { event:'*', schema:'public', table:'bocas_config' }, agendar).subscribe(); bcNuvemPuxar(); }catch(e){ canal = null; }
  }, 4000);
})();
