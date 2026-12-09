// ---------- Conferência de Bocas de Furo ----------
// Compara a boca de cada furo de projeto (Datamine, PTN = 1) com o ponto levantado pela
// estação total e mostra o desvio. Tudo roda no aparelho: nada é enviado ao servidor.
// Precisão completa na memória; arredonda só na exibição (3 casas).
const BC_LS = 'bocas_conferencia_v1';
const BC_PADRAO = { constante:'110000', tolPlanta:'0,50', tol3d:'0,50', projeto:'', levant:'', manual:[] };
const BC_EXEMPLO = {
  projeto: '990.45126523\t2943.62492397\t282.88982846\t1\t36\tLQ05\t0\t16.25\t16.25\t0\t0\t0\t287\t85.32\n'
         + '989.46886055\t2943.92527523\t282.91472908\t1\t37\tLQ05\t0\t16.65\t16.65\t0\t0\t0\t287\t74.59',
  levant: 'LQ05F1;110990.3260;112943.8128;282.5538;;;;;;;;;\nLQ05F2;110989.7406;112943.9790;282.5760;;;;;;;;;'
};
let bcCfg = (()=>{ try{ return Object.assign({}, BC_PADRAO, JSON.parse(localStorage.getItem(BC_LS) || '{}')); }catch(e){ return Object.assign({}, BC_PADRAO); } })();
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
    const c = ln.split(';').map(x=>x.trim());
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
  if(isNaN(tolP) || isNaN(tol3)) avisos.push('Tolerância inválida.');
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
  const usados = new Set(), linhas = [], semLev = [];
  proj.furos.forEach(f=>{
    const k = f.leque + '|' + f.num, p = mapaLev.get(k);
    if(!p){ semLev.push(f); return; }
    usados.add(k);
    const dx = p.x - f.x, dy = p.y - f.y, dz = p.z - f.z;
    const planta = Math.hypot(dx, dy), d3 = Math.hypot(dx, dy, dz);
    const ok = !isNaN(tolP) && !isNaN(tol3) && planta <= tolP + 1e-9 && d3 <= tol3 + 1e-9;
    linhas.push({ leque: f.leque, num: f.num, proj: f, lev: p, dx, dy, dz, planta, d3, ok });
  });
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
      alertaZ: ls.length >= 2 && mesmoSinal && Math.abs(mediaDz) > 0.30 };
  });
  semLev.sort((a, b)=> nat(a.leque, b.leque) || a.num - b.num);
  semProj.sort((a, b)=> nat(a.leque, b.leque) || a.num - b.num);
  return { constante, tolP, tol3, grupos: lista, semLev, semProj, erros, total: linhas.length, fora: linhas.filter(l=> !l.ok).length };
}

// ---- tela ----
function bcSalvar(){ try{ localStorage.setItem(BC_LS, JSON.stringify(bcCfg)); }catch(e){} }
function bcLinhaHtml(l){
  const f = l.proj, info = [isFinite(f.az) ? 'Az ' + bcFmtOpc(f.az) + '°' : '', isFinite(f.mergulho) ? 'Merg ' + bcFmtOpc(f.mergulho) + '°' : '', isFinite(f.comp) ? bcFmtOpc(f.comp) + ' m' : ''].filter(Boolean).join(' · ');
  const d = (v)=> `<td class="bc-n ${v < 0 ? 'neg' : (v > 0 ? 'pos' : '')}">${bcFmt(v, true)}</td>`;
  return `<tr class="${l.ok ? '' : 'bc-fora-l'}">
    <td class="bc-furo" data-l="Furo"><b>F${l.num}</b>${info ? `<small>${bcEsc(info)}</small>` : ''}</td>
    <td class="bc-n" data-l="X proj.">${bcFmt(f.x)}</td><td class="bc-n" data-l="Y proj.">${bcFmt(f.y)}</td><td class="bc-n" data-l="Z proj.">${bcFmt(f.z)}</td>
    <td class="bc-n" data-l="X lev.">${bcFmt(l.lev.x)}</td><td class="bc-n" data-l="Y lev.">${bcFmt(l.lev.y)}</td><td class="bc-n" data-l="Z lev.">${bcFmt(l.lev.z)}</td>
    ${d(l.dx)}${d(l.dy)}${d(l.dz)}
    <td class="bc-n bc-forte" data-l="Planta">${bcFmt(l.planta)}</td><td class="bc-n bc-forte" data-l="3D">${bcFmt(l.d3)}</td>
    <td data-l="Status"><span class="bc-st ${l.ok ? 'ok' : 'fora'}">${l.ok ? '✓ OK' : '✕ FORA'}</span></td></tr>`;
}
function bcRender(){
  const out = document.getElementById('bc-saida'); if(!out) return;
  const r = bcResultado = bcCalcular();
  const temEntrada = bcCfg.projeto.trim() || bcCfg.levant.trim() || (bcCfg.manual || []).length;
  if(document.getElementById('bc-man')) (bcCfg.manual || []).forEach((_, j)=> bcChip(j));
  if(!temEntrada){ out.innerHTML = '<div class="bc-vazio">Adicione um furo e digite as coordenadas, ou cole o texto do Datamine e da estação.<br><button type="button" class="nota-chip" onclick="bcExemplo()">Carregar dados de teste</button></div>'; return; }
  const geral = r.total
    ? `<div class="bc-geral ${r.fora ? 'tem-fora' : 'tudo-ok'}">${r.fora ? `✕ ${r.fora} de ${r.total} furo(s) fora da tolerância` : `✓ ${r.total} furo(s) dentro da tolerância`}</div>` : '';
  const erros = r.erros.length ? `<details class="bc-erros" open><summary>${r.erros.length} aviso(s) de leitura</summary><ul>${r.erros.slice(0, 40).map(e=> `<li>${bcEsc(e)}</li>`).join('')}</ul>${r.erros.length > 40 ? '<p>…</p>' : ''}</details>` : '';
  const blocos = r.grupos.map(g=> `
    <section class="bc-leque">
      <header class="bc-leque-h"><h3>${bcEsc(g.nome)}</h3>
        <div class="bc-resumo">
          <span><small>Furos</small><b>${g.n}</b></span>
          <span class="${g.fora ? 'bad' : ''}"><small>Fora</small><b>${g.fora}</b></span>
          <span><small>Maior planta</small><b>${bcFmt(g.maxPlanta)} m</b></span>
          <span><small>Maior 3D</small><b>${bcFmt(g.max3d)} m</b></span>
          <span><small>Média ΔZ</small><b>${bcFmt(g.mediaDz, true)} m</b></span>
        </div>
      </header>
      ${g.alertaZ ? '<div class="bc-alerta">⚠ Possível erro sistemático de cota (altura do prisma/instrumento ou nível do piso)</div>' : ''}
      <div class="bc-rolagem"><table class="bc-tab">
        <thead><tr><th>Furo</th><th>X proj.</th><th>Y proj.</th><th>Z proj.</th><th>X lev.</th><th>Y lev.</th><th>Z lev.</th><th>ΔX</th><th>ΔY</th><th>ΔZ</th><th>Planta</th><th>3D</th><th>Status</th></tr></thead>
        <tbody>${g.linhas.map(bcLinhaHtml).join('')}</tbody></table></div>
    </section>`).join('');
  const lista = (titulo, arr, fn)=> arr.length ? `<div class="bc-orfaos"><h4>${titulo} <small>${arr.length}</small></h4><p>${arr.map(fn).join(' · ')}</p></div>` : '';
  out.innerHTML = geral + erros + (blocos || '<div class="bc-vazio">Nenhum furo com projeto e levantamento ao mesmo tempo.</div>')
    + lista('Projeto sem levantamento', r.semLev, f=> `<span class="bc-tag">${bcEsc(f.leque)}F${f.num}</span>`)
    + lista('Levantado sem projeto', r.semProj, p=> `<span class="bc-tag">${bcEsc(p.nome)}</span>`);
}
function bcMontar(){
  const view = document.getElementById('view-bocas'); if(!view || view.dataset.pronto) return; view.dataset.pronto = '1';
  view.innerHTML = `
    <div class="view-card accent-steel">
      <div class="view-card-header"><span class="view-card-label">Conferência de bocas de furo</span></div>
      <div class="bc-corpo">
        <p class="bc-dica">Compara a boca do projeto (Datamine, PTN = 1) com o ponto levantado pela estação total.</p>
        <div class="bc-cfg">
          <label>Constante de X/Y do levantamento (m)<input type="text" inputmode="decimal" id="bc-const" autocomplete="off"></label>
          <label>Tolerância em planta (m)<input type="text" inputmode="decimal" id="bc-tolp" autocomplete="off"></label>
          <label>Tolerância 3D (m)<input type="text" inputmode="decimal" id="bc-tol3" autocomplete="off"></label>
        </div>
        <div class="bc-man-topo"><b>Furos digitados</b><span>Projeto e levantado lado a lado. Dá para colar "X Y Z" de uma vez no primeiro campo do grupo.</span></div>
        <div id="bc-man"></div>
        <div class="bc-acoes"><button type="button" class="btn-primary bc-add" onclick="bcAddLinha(false)">+ Adicionar furo</button><button type="button" class="nota-chip" onclick="bcAddLinha(true)">+ Próximo furo do mesmo leque</button></div>
        <details class="bc-colar"><summary>Ou colar o texto do Datamine e da estação</summary>
        <div class="bc-entradas">
          <label>1 · Projeto (Datamine, colunas com tabulação)<textarea id="bc-proj" rows="7" spellcheck="false" placeholder="XP  YP  ZP  PTN  PVALUE  BHID  FROM  TO  LENGTH  X  Y  Z  A0  B0"></textarea></label>
          <label>2 · Levantamento (estação, separado por ;)<textarea id="bc-lev" rows="7" spellcheck="false" placeholder="LQ05F1;110990.3260;112943.8128;282.5538;;;;;;;;;"></textarea></label>
        </div></details>
        <div class="bc-acoes">
          <button type="button" class="btn-primary" onclick="bcRender()">Conferir</button>
          <button type="button" class="nota-chip" id="bc-csv">Exportar CSV</button>
          <button type="button" class="nota-chip" id="bc-copiar">Copiar tabela</button>
          <button type="button" class="nota-chip" onclick="bcExemplo()">Dados de teste</button>
          <button type="button" class="nota-chip" onclick="bcLimpar()">Limpar</button>
        </div>
      </div>
    </div>
    <div id="bc-saida"></div>`;
  const ligar = (id, chave)=>{ const e = document.getElementById(id); e.value = bcCfg[chave];
    e.addEventListener('input', ()=>{ bcCfg[chave] = e.value; bcSalvar(); clearTimeout(bcTimer); bcTimer = setTimeout(bcRender, 250); }); };
  ligar('bc-const', 'constante'); ligar('bc-tolp', 'tolPlanta'); ligar('bc-tol3', 'tol3d'); ligar('bc-proj', 'projeto'); ligar('bc-lev', 'levant');
  document.getElementById('bc-csv').addEventListener('click', bcExportarCSV);
  document.getElementById('bc-copiar').addEventListener('click', bcCopiar);
  const d = document.getElementById('bc-proj').closest('details'); if(d && (bcCfg.projeto || bcCfg.levant)) d.open = true;
  bcMontarManual(); bcRender();
}
function bcExemplo(){ const d = document.getElementById('bc-proj').closest('details'); if(d) d.open = true; bcCfg.projeto = BC_EXEMPLO.projeto; bcCfg.levant = BC_EXEMPLO.levant; bcSalvar(); bcSincronizar(); bcRender(); }
function bcLimpar(){ bcCfg.projeto = ''; bcCfg.levant = ''; bcCfg.manual = []; bcMontarManual(); bcSalvar(); bcSincronizar(); bcRender(); }
function bcSincronizar(){ [['bc-proj', 'projeto'], ['bc-lev', 'levant'], ['bc-const', 'constante'], ['bc-tolp', 'tolPlanta'], ['bc-tol3', 'tol3d']].forEach(([id, k])=>{ const e = document.getElementById(id); if(e) e.value = bcCfg[k]; }); }

// ---- caixas por furo ----
const BC_CAMPOS = [['px', 'X'], ['py', 'Y'], ['pz', 'Z'], ['lx', 'X'], ['ly', 'Y'], ['lz', 'Z']];
function bcMontarManual(){
  const box = document.getElementById('bc-man'); if(!box) return;
  const m = bcCfg.manual;
  box.innerHTML = m.length ? m.map((l, i)=> `
    <div class="bc-fcard" data-i="${i}">
      <div class="bc-fcab">
        <label>Leque<input type="text" data-k="leque" value="${bcEsc(l.leque)}" placeholder="LQ05" autocapitalize="characters" autocomplete="off"></label>
        <label>Furo<input type="text" inputmode="numeric" data-k="num" value="${bcEsc(l.num)}" placeholder="1" autocomplete="off"></label>
        <span class="bc-chip" id="bc-chip-${i}"></span>
        <button type="button" class="bc-del" title="remover este furo" onclick="bcDelLinha(${i})">✕</button>
      </div>
      <div class="bc-grupos">
        <fieldset><legend>Projeto (Datamine)</legend>${BC_CAMPOS.slice(0, 3).map(([k, r])=> `<label>${r}<input type="text" inputmode="decimal" data-k="${k}" value="${bcEsc(l[k])}" autocomplete="off"></label>`).join('')}</fieldset>
        <fieldset><legend>Levantado (estação)</legend>${BC_CAMPOS.slice(3).map(([k, r])=> `<label>${r}<input type="text" inputmode="decimal" data-k="${k}" value="${bcEsc(l[k])}" autocomplete="off"></label>`).join('')}</fieldset>
      </div>
    </div>`).join('') : '<div class="bc-vazio-m">Nenhum furo digitado ainda.</div>';
  m.forEach((_, i)=> bcChip(i));
}
function bcChip(i){
  const c = document.getElementById('bc-chip-' + i); if(!c) return;
  const r = bcResultado; const l = r && r.grupos.flatMap(g=> g.linhas).find(x=> x.proj.manual && x.lev.manual && x.leque === bcLeque(bcCfg.manual[i].leque) && x.num === parseInt(bcCfg.manual[i].num, 10));
  c.className = 'bc-chip' + (l ? (l.ok ? ' ok' : ' fora') : '');
  c.textContent = l ? `${l.ok ? '✓' : '✕'} ${bcFmt(l.planta)} · 3D ${bcFmt(l.d3)}` : '';
}
function bcAddLinha(mesmoLeque){
  const m = bcCfg.manual, ult = m[m.length - 1];
  m.push(mesmoLeque && ult ? bcNovaLinha(ult.leque, (parseInt(ult.num, 10) || 0) + 1) : bcNovaLinha('', ''));
  bcSalvar(); bcMontarManual();
  const cards = document.querySelectorAll('.bc-fcard'); const ultimo = cards[cards.length - 1];
  if(ultimo){ const alvo = ultimo.querySelector(mesmoLeque && ult ? '[data-k="px"]' : '[data-k="leque"]'); if(alvo) alvo.focus(); ultimo.scrollIntoView({ block:'nearest', behavior:'smooth' }); }
  bcRender();
}
function bcDelLinha(i){ bcCfg.manual.splice(i, 1); bcSalvar(); bcMontarManual(); bcRender(); }
// digitar, colar "X Y Z" de uma vez e Enter para o próximo campo
document.addEventListener('input', e=>{
  const inp = e.target.closest && e.target.closest('#bc-man input'); if(!inp) return;
  const i = +inp.closest('.bc-fcard').dataset.i; bcCfg.manual[i][inp.dataset.k] = inp.value; bcSalvar();
  clearTimeout(bcTimer); bcTimer = setTimeout(()=>{ bcRender(); bcCfg.manual.forEach((_, j)=> bcChip(j)); }, 200);
});
document.addEventListener('paste', e=>{
  const inp = e.target.closest && e.target.closest('#bc-man input[data-k]'); if(!inp || !/^[pl][xyz]$/.test(inp.dataset.k)) return;
  const partes = (e.clipboardData.getData('text') || '').trim().split(/[\t;\s]+/).filter(Boolean);
  if(partes.length !== 3 || partes.some(p=> isNaN(bcNum(p)))) return;
  e.preventDefault();
  const i = +inp.closest('.bc-fcard').dataset.i, g = inp.dataset.k[0];
  ['x', 'y', 'z'].forEach((r, n)=>{ bcCfg.manual[i][g + r] = partes[n]; const f = inp.closest('fieldset').querySelector(`[data-k="${g + r}"]`); if(f) f.value = partes[n]; });
  bcSalvar(); bcRender(); bcCfg.manual.forEach((_, j)=> bcChip(j));
});
document.addEventListener('keydown', e=>{
  if(e.key !== 'Enter') return; const inp = e.target.closest && e.target.closest('#bc-man input'); if(!inp) return;
  e.preventDefault(); const todos = [...document.querySelectorAll('#bc-man input')], k = todos.indexOf(inp);
  if(k < todos.length - 1) todos[k + 1].focus(); else bcAddLinha(true);
});

// ---- exportação ----
function bcTabela(){
  const r = bcResultado || bcCalcular();
  const cab = ['Leque', 'Furo', 'X projeto', 'Y projeto', 'Z projeto', 'X levantado', 'Y levantado', 'Z levantado', 'ΔX', 'ΔY', 'ΔZ', 'Planta', '3D', 'Status', 'Azimute', 'Mergulho', 'Comprimento'];
  const linhas = [];
  r.grupos.forEach(g=> g.linhas.forEach(l=> linhas.push([l.leque, 'F' + l.num, ...[l.proj.x, l.proj.y, l.proj.z, l.lev.x, l.lev.y, l.lev.z, l.dx, l.dy, l.dz, l.planta, l.d3].map(bcFmtExp), l.ok ? 'OK' : 'FORA', bcFmtOpc(l.proj.az), bcFmtOpc(l.proj.mergulho), bcFmtOpc(l.proj.comp)])));
  return { cab, linhas };
}
function bcExportarCSV(){
  bcRender();
  const t = bcTabela(); if(!t.linhas.length){ showToast('Nada para exportar: cole o projeto e o levantamento.', { tipo:'aviso' }); return; }
  const cel = v => /[;"\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
  const csv = '﻿' + [t.cab, ...t.linhas].map(l=> l.map(cel).join(';')).join('\r\n');
  const d = new Date(), nome = `conferencia-bocas-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.csv`;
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
