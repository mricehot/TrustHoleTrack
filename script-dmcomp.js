// ---------- Comparar DM: planejado × real (teste) ----------
// Página independente: lê dois arquivos Datamine (.dm), casa os furos pelo ID e mostra profundidade e desvio 2D final.
// Não mexe em nenhuma tabela nem dado do sistema; tudo fica só na memória da tela.

var DMC = { anelId: null, plan: null, real: null, campoId: {}, ordem: 'furo', tol: '' };

// ---- leitor de .dm (Datamine, palavras de 8 bytes; páginas de 512 palavras) ----
// Cabeçalho (página 1): palavra 25 = nº de palavras por registro, 26 = nº de páginas, 27 = registros na última página;
// a tabela de campos começa na palavra 28 (7 palavras por entrada). Campo alfa ocupa uma entrada por palavra (4 letras cada).
function dmLer(buf){
  const dv = new DataView(buf), W = i=> dv.getFloat64(i * 8, true);
  const T = i=> { let s = ''; for(let k = 0; k < 4; k++){ const c = dv.getUint8(i * 8 + k); s += c ? String.fromCharCode(c) : ' '; } return s; };
  if(buf.byteLength < 4096) throw new Error('arquivo pequeno demais para ser um .dm');
  const nent = Math.round(W(25)), pags = Math.round(W(26)), ultima = Math.round(W(27));
  if(!(nent >= 1 && nent <= 69) || !(pags >= 2) || !(ultima >= 0)) throw new Error('não parece um arquivo Datamine .dm (cabeçalho inesperado)');
  const entradas = [];
  for(let k = 0; k < nent; k++){ const p = 28 + k * 7; entradas.push({ nome:(T(p) + T(p + 1)).trim(), tipo:T(p + 2).trim().charAt(0), pos:Math.round(W(p + 3)) }); }
  const nf = Math.max(...entradas.map(e=> e.pos)); const campos = [];
  entradas.filter(e=> e.pos > 0).forEach(e=>{ const u = campos[campos.length - 1]; if(u && e.tipo === 'A' && u.tipo === 'A' && u.nome === e.nome) u.pos.push(e.pos); else campos.push({ nome:e.nome, tipo:e.tipo, pos:[e.pos] }); });
  const vazio = (pg, r, per)=>{ const base = pg * 512 + r * nf; for(let i = 0; i < nf; i++){ if(dv.getFloat64((base + i) * 8, true) !== 0) return false; } return true; };
  // capacidade da página: 504 palavras úteis (padrão dos arquivos vistos); confere pelo fim dos dados e tenta 512 se não bater
  let per = Math.floor(504 / nf); const ult = pags - 1;
  const bate = p=> ultima === 0 || ((ultima <= p) && (ultima === p || vazio(ult, ultima, p)) && !vazio(ult, ultima - 1, p));
  if(!bate(per)){ const alt = Math.floor(512 / nf); if(bate(alt)) per = alt; }
  const total = (pags - 2) * per + ultima, regs = [];
  for(let r = 0; r < total; r++){
    const pg = 1 + Math.floor(r / per), base = pg * 512 + (r % per) * nf;
    if((base + nf) * 8 > buf.byteLength) break;
    const row = {};
    campos.forEach(c=>{
      if(c.tipo === 'A') row[c.nome] = c.pos.map(p=> T(base + p - 1)).join('').trim();
      else { const v = W(base + c.pos[0] - 1); row[c.nome] = (v < -1e29 || !isFinite(v)) ? null : v; }
    });
    regs.push(row);
  }
  return { campos, regs, nf, total };
}

// ---- furos a partir dos registros ----
function dmTriplas(campos){
  const n = new Set(campos.map(c=> c.nome));
  for(const t of [['XP','YP','ZP'], ['XCOLLAR','YCOLLAR','ZCOLLAR'], ['XC','YC','ZC'], ['X','Y','Z'], ['EAST','NORTH','RL']]) if(t.every(k=> n.has(k))) return t;
  return null;
}
function dmCampoIdPadrao(campos){
  const n = campos.map(c=> c.nome);
  return ['BHID', 'HOLEID', 'ID', 'FURO', 'PVALUE'].find(k=> n.includes(k)) || (campos.find(c=> c.tipo === 'A') || campos[0] || {}).nome || '';
}
function dmFuros(arq, campoId){
  const tr = dmTriplas(arq.campos); if(!tr) throw new Error('não achei colunas de coordenada (XP/YP/ZP ou XCOLLAR/YCOLLAR/ZCOLLAR)');
  const nomes = new Set(arq.campos.map(c=> c.nome));
  if(['FROM', 'TO', 'A0', 'B0'].every(k=> nomes.has(k))) return dmFurosIntervalos(arq, campoId, tr);
  const [cx, cy, cz] = tr, temPtn = arq.campos.some(c=> c.nome === 'PTN'), temProf = arq.campos.some(c=> c.nome === 'PROF');
  const mapa = new Map();
  arq.regs.forEach((r, i)=>{
    if(r[cx] == null || r[cy] == null) return;
    const id = String(r[campoId] == null ? '' : r[campoId]).trim(); if(!id) return;
    if(!mapa.has(id)) mapa.set(id, []);
    mapa.get(id).push({ x:r[cx], y:r[cy], z:r[cz] == null ? 0 : r[cz], ptn:temPtn && r.PTN != null ? r.PTN : i, prof:temProf ? r.PROF : null });
  });
  const out = new Map();
  mapa.forEach((pts, id)=>{
    pts.sort((a, b)=> a.ptn - b.ptn);
    const a = pts[0], b = pts[pts.length - 1];
    let comp = 0; for(let i = 1; i < pts.length; i++) comp += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    const prof = pts.length > 1 ? comp : (a.prof != null ? a.prof : null);
    out.set(dmChave(id), { id, pts:pts.length, x0:a.x, y0:a.y, z0:a.z, x1:pts.length > 1 ? b.x : null, y1:pts.length > 1 ? b.y : null, z1:pts.length > 1 ? b.z : null, prof });
  });
  return out;
}

// Layout de intervalos (saída de desurvey: BHID, FROM, TO, X/Y/Z, A0=azimute, B0=mergulho). Um registro por intervalo
// (real) ou um só por furo (planejado). Collar = X/Y/Z do primeiro intervalo; final = início do último + trecho na direção A0/B0.
function dmFurosIntervalos(arq, campoId, tr){
  const [cx, cy, cz] = tr, mapa = new Map(), rad = Math.PI / 180;
  arq.regs.forEach(r=>{
    if(r[cx] == null || r[cy] == null || r.FROM == null || r.TO == null) return;
    const id = String(r[campoId] == null ? '' : r[campoId]).trim(); if(!id) return;
    if(!mapa.has(id)) mapa.set(id, []); mapa.get(id).push(r);
  });
  // X/Y/Z de cada registro é o PONTO MÉDIO do intervalo; início/fim = médio -/+ metade do trecho na direção azimute A0 / mergulho B0
  const ponta = (r, s)=>{ const l = (r.TO - r.FROM) / 2 * s, az = (r.A0 || 0) * rad, dip = (r.B0 || 0) * rad, h = l * Math.cos(dip);
    return [r[cx] + h * Math.sin(az), r[cy] + h * Math.cos(az), (r[cz] == null ? 0 : r[cz]) - l * Math.sin(dip)]; };
  const out = new Map();
  mapa.forEach((rs, id)=>{
    rs.sort((a, b)=> a.FROM - b.FROM);
    const a = ponta(rs[0], -1), u = rs[rs.length - 1], b = ponta(u, 1);
    out.set(dmChave(id), { id, pts:rs.length, x0:a[0], y0:a[1], z0:a[2], x1:b[0], y1:b[1], z1:b[2], prof:u.TO });
  });
  return out;
}
// SL01-F01 e SL1-F1 são o mesmo furo
function dmChave(id){ return String(id).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/([A-Z])0+(\d)/g, '$1$2').replace(/^0+(\d)/, '$1'); }


// ---- leitor de DXF (strings exportadas do Datamine: POLYLINE 3D / LWPOLYLINE / LINE; 1º vértice = collar, último = fim) ----
// O DXF não traz o nome do furo; por isso os furos são pareados com o outro arquivo pela posição (collar e fim).
function dxfLer(texto){
  const L = texto.split(/\r?\n/); const pares = [];
  for(let i = 0; i + 1 < L.length; i += 2) pares.push([parseInt(L[i].trim(), 10), L[i + 1].trim()]);
  let ini = pares.findIndex((p, i)=> p[0] === 2 && p[1] === 'ENTITIES' && i > 0 && pares[i - 1][0] === 0 && pares[i - 1][1] === 'SECTION');
  if(ini < 0) throw new Error('não parece um DXF (sem seção ENTITIES)');
  const furos = [], camadas = new Set(), num = v=> parseFloat(v);
  let cur = null;
  const fecha = ()=>{
    if(cur && cur.pts.length >= 2){
      const a = cur.pts[0], b = cur.pts[cur.pts.length - 1]; let prof = 0;
      for(let i = 1; i < cur.pts.length; i++) prof += Math.hypot(cur.pts[i][0] - cur.pts[i - 1][0], cur.pts[i][1] - cur.pts[i - 1][1], cur.pts[i][2] - cur.pts[i - 1][2]);
      furos.push({ id:'D' + (furos.length + 1), x0:a[0], y0:a[1], z0:a[2], x1:b[0], y1:b[1], z1:b[2], prof, camada:cur.camada, pts:cur.pts.length });
      camadas.add(cur.camada);
    }
    cur = null;
  };
  for(let i = ini + 1; i < pares.length; i++){
    const [c, v] = pares[i];
    if(c === 0){
      if(v === 'ENDSEC'){ fecha(); break; }
      if(v === 'VERTEX' && cur && cur.tipo === 'poly'){ cur.v = [NaN, NaN, 0]; cur.pts.push(cur.v); continue; }
      if(v === 'SEQEND'){ fecha(); continue; }
      fecha();
      if(v === 'POLYLINE') cur = { tipo:'poly', camada:'0', pts:[], v:null };
      else if(v === 'LWPOLYLINE') cur = { tipo:'lw', camada:'0', pts:[], v:null, z:0 };
      else if(v === 'LINE') cur = { tipo:'line', camada:'0', pts:[[NaN, NaN, 0], [NaN, NaN, 0]], v:null };
      continue;
    }
    if(!cur) continue;
    if(c === 8 && !cur.camadaFixa){ cur.camada = v; if(cur.tipo !== 'poly') cur.camadaFixa = true; }
    if(cur.tipo === 'poly' && cur.v){ if(c === 10) cur.v[0] = num(v); else if(c === 20) cur.v[1] = num(v); else if(c === 30) cur.v[2] = num(v); }
    else if(cur.tipo === 'poly' && c === 8){ cur.camada = v; cur.camadaFixa = true; }
    else if(cur.tipo === 'lw'){ if(c === 38) cur.z = num(v); else if(c === 10){ cur.v = [num(v), NaN, cur.z]; cur.pts.push(cur.v); } else if(c === 20 && cur.v) cur.v[1] = num(v); }
    else if(cur.tipo === 'line'){ if(c === 10) cur.pts[0][0] = num(v); else if(c === 20) cur.pts[0][1] = num(v); else if(c === 30) cur.pts[0][2] = num(v); else if(c === 11) cur.pts[1][0] = num(v); else if(c === 21) cur.pts[1][1] = num(v); else if(c === 31) cur.pts[1][2] = num(v); }
  }
  fecha();
  // a camada do POLYLINE vem antes do 1º VERTEX; o VERTEX tem camada "0" própria e não deve sobrescrever
  const bons = furos.filter(f=> f.pts >= 2 && [f.x0, f.y0, f.x1, f.y1].every(isFinite));
  if(!bons.length) throw new Error('nenhuma linha (furo) com 2 ou mais pontos no DXF');
  return { tipo:'dxf', campos:[], regs:[], total:bons.length, furos:bons, camadas:[...camadas] };
}

// Hungarian (custo mínimo) para n×m; devolve, para cada linha, a coluna escolhida (ou -1)
function dmAtribuir(c, n, m){
  const N = Math.max(n, m), BIG = 1e9, a = Array.from({ length:N + 1 }, (_, i)=> Array.from({ length:N + 1 }, (_, j)=> (i >= 1 && j >= 1 && i <= n && j <= m) ? c[i - 1][j - 1] : BIG));
  const u = new Array(N + 1).fill(0), v = new Array(N + 1).fill(0), pj = new Array(N + 1).fill(0), way = new Array(N + 1).fill(0);
  for(let i = 1; i <= N; i++){
    pj[0] = i; let j0 = 0; const minv = new Array(N + 1).fill(Infinity), usado = new Array(N + 1).fill(false);
    do{
      usado[j0] = true; const i0 = pj[j0]; let d = Infinity, j1 = 0;
      for(let j = 1; j <= N; j++) if(!usado[j]){ const cur = a[i0][j] - u[i0] - v[j]; if(cur < minv[j]){ minv[j] = cur; way[j] = j0; } if(minv[j] < d){ d = minv[j]; j1 = j; } }
      for(let j = 0; j <= N; j++){ if(usado[j]){ u[pj[j]] += d; v[j] -= d; } else minv[j] -= d; }
      j0 = j1;
    }while(pj[j0] !== 0);
    do{ const j1 = way[j0]; pj[j0] = pj[j1]; j0 = j1; }while(j0);
  }
  const res = new Array(n).fill(-1);
  for(let j = 1; j <= m; j++){ const i = pj[j]; if(i >= 1 && i <= n && a[i][j] < BIG) res[i - 1] = j - 1; }
  return res;
}
// Alinhamento por ordem (como no leque: F2, F3, F4… na mesma sequência do DXF), sem cruzar pares; permite pular furos que só existem de um lado.
function dmAlinhar(custo, gA, gB, fB, dxfP){
  const n = custo.length, res = new Array(n).fill(-1), SK = 6, INF = 1e8;
  const numDe = f=>{ const m = String(f.id || '').match(/(\d+)\s*$/); return m ? parseInt(m[1], 10) : 0; };
  const grupos = [...new Set(gA.filter(Boolean))];
  grupos.forEach(g=>{
    const ia = gA.map((x, i)=> x === g ? i : -1).filter(i=> i >= 0), jb = gB.map((x, j)=> x === g ? j : -1).filter(j=> j >= 0);
    if(!ia.length || !jb.length) return;
    if(dxfP) jb.sort((x, y)=> numDe(fB[x]) - numDe(fB[y])); else ia.sort((x, y)=> x - y);
    const rodar = A=>{
      const N = A.length, M = jb.length, D = Array.from({ length:N + 1 }, ()=> new Array(M + 1).fill(Infinity)), P = Array.from({ length:N + 1 }, ()=> new Array(M + 1).fill(0));
      D[0][0] = 0;
      for(let i = 0; i <= N; i++) for(let j = 0; j <= M; j++){
        if(D[i][j] === Infinity) continue;
        if(i < N && D[i][j] + SK < D[i + 1][j]){ D[i + 1][j] = D[i][j] + SK; P[i + 1][j] = 1; }
        if(j < M && D[i][j] + SK < D[i][j + 1]){ D[i][j + 1] = D[i][j] + SK; P[i][j + 1] = 2; }
        if(i < N && j < M){ const c = custo[A[i]][jb[j]]; if(c < INF && D[i][j] + c < D[i + 1][j + 1]){ D[i + 1][j + 1] = D[i][j] + c; P[i + 1][j + 1] = 3; } }
      }
      const par = []; let i = N, j = M;
      while(i > 0 || j > 0){ const t = P[i][j]; if(t === 3){ par.push([A[i - 1], jb[j - 1]]); i--; j--; } else if(t === 1) i--; else j--; }
      return { custo:D[N][M], par };
    };
    const r1 = rodar(ia), r2 = rodar(ia.slice().reverse()), r = r2.custo < r1.custo ? r2 : r1;
    r.par.forEach(([i, j])=>{ res[i] = j; });
  });
  return res;
}
// Pelo número do furo: o n-ésimo furo do leque no DXF (ordem do arquivo) é o furo Fn. Testa deslocamentos (e a ordem inversa)
// e fica com o que tiver menor custo médio (collar + profundidade + fim); se o .dm não tiver número, usa o alinhamento por ordem.
function dmPorNumero(custo, gA, gB, fB){
  const n = custo.length, res = new Array(n).fill(-1), INF = 1e8;
  const numDe = f=>{ const m = String(f.id || '').match(/(\d+)\s*$/); return m ? parseInt(m[1], 10) : null; };
  let alinhar = false;
  [...new Set(gA.filter(Boolean))].forEach(g=>{
    const ia = gA.map((x, i)=> x === g ? i : -1).filter(i=> i >= 0), jb = gB.map((x, j)=> x === g ? j : -1).filter(j=> j >= 0);
    if(!ia.length || !jb.length) return;
    if(jb.some(j=> numDe(fB[j]) == null)){ alinhar = true; return; }
    let melhor = null;
    [false, true].forEach(inv=>{ const A = inv ? ia.slice().reverse() : ia;
      for(let o = -4; o <= 4; o++){
        const par = []; let soma = 0;
        jb.forEach(j=>{ const k = numDe(fB[j]) - 1 + o; if(k < 0 || k >= A.length) return; const c = custo[A[k]][j]; if(c >= INF) return; par.push([A[k], j]); soma += c; });
        if(par.length < Math.min(2, jb.length)) continue;
        const media = (soma + (jb.length - par.length) * 8) / jb.length + Math.abs(o) * 0.01;
        if(!melhor || media < melhor.media) melhor = { media, par };
      } });
    if(melhor) melhor.par.forEach(([i, j])=>{ res[i] = j; });
  });
  return alinhar ? dmAlinhar(custo, gA, gB, fB, true) : res;
}
// Se um dos lados é DXF (sem nome de furo), casa pela geometria e usa o nome do outro arquivo.
// O collar manda no pareamento (o fim pode ter desviado bastante); a camada do DXF (LQ_1) só casa com furos do mesmo leque (LQ01F..).
const DM_TOL_COLLAR = 3; // metros
const dmGrupoCamada = c=> String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/([A-Z])0+(\d)/, '$1$2');
const dmGrupoId = id=>{ const m = String(id || '').toUpperCase().match(/^([A-Z]+)0*(\d+)[-_. :/]*F/); return m ? m[1] + m[2] : ''; };
function dmMapas(ap, cp, ar, cr){
  const dxfP = ap.tipo === 'dxf', dxfR = ar.tipo === 'dxf';
  const lerM = (a, c)=> a.tipo === 'dxf' ? new Map(a.furos.map((f, i)=> ['dxf' + i, f])) : dmFuros(a, c);
  const fp = lerM(ap, cp), fr = lerM(ar, cr);
  if(!dxfP && !dxfR) return { fp, fr, pareado:false };
  const A = [...fp.entries()], B = [...fr.entries()];
  const grp = (f, dxf)=> dxf ? dmGrupoCamada(f.camada) : dmGrupoId(f.id);
  const gA = A.map(([, f])=> grp(f, dxfP)), gB = B.map(([, f])=> grp(f, dxfR));
  const d3 = (p, q, i)=> (p['x' + i] == null || q['x' + i] == null) ? 0 : Math.hypot(p['x' + i] - q['x' + i], p['y' + i] - q['y' + i], (p['z' + i] || 0) - (q['z' + i] || 0));
  const temGrupo = gA.some(Boolean) && gB.some(Boolean);
  const custo = A.map(([, p], i)=> B.map(([, q], j)=> (temGrupo && gA[i] && gB[j] && gA[i] !== gB[j]) ? 1e8 : d3(p, q, 0) * 3 + Math.abs((p.prof || 0) - (q.prof || 0)) + d3(p, q, 1) * 0.15));
  let esc = dmAtribuir(custo, A.length, B.length);
  if(temGrupo){ const fB = B.map(([, f])=> f); esc = dxfP ? dmPorNumero(custo, gA, gB, fB) : dmAlinhar(custo, gA, gB, fB, dxfP); }
  const fp2 = new Map(), fr2 = new Map(), usados = new Set(), gruposOk = new Set();
  A.forEach(([kp, p], i)=>{
    const j = esc[i];
    if(j >= 0 && custo[i][j] < 1e8){ const q = B[j][1]; if(d3(p, q, 0) <= DM_TOL_COLLAR){ usados.add(j); gruposOk.add(dxfP ? gA[i] : gB[j]);
      const chave = dxfP ? B[j][0] : kp; fp2.set(chave, dxfP ? { ...p, id:q.id } : p); fr2.set(chave, dxfR ? { ...q, id:p.id } : q); return; } }
    // furo do DXF sem par: só interessa se for de um leque que está nos dois arquivos (o DXF costuma ter o realce inteiro)
    if(dxfP) A[i][2] = true; else fp2.set('sem-par:' + kp, p);
  });
  if(dxfP) A.forEach(([kp, p], i)=>{ if(A[i][2] && gruposOk.has(gA[i])) fp2.set('sem-par:' + kp, { ...p, id:p.camada + ' (nº ' + (gA.slice(0, i + 1).filter(x=> x === gA[i]).length) + ' do DXF)' }); });
  B.forEach(([kr, q], j)=>{ if(usados.has(j)) return; if(dxfR && !gruposOk.has(gB[j])) return; fr2.set('sem-par:' + kr, q); });
  return { fp:fp2, fr:fr2, pareado:true };
}

// ---- comparação ----
function dmComparar(){
  if(!DMC.plan || !DMC.real) return null;
  const { fp, fr, pareado } = dmMapas(DMC.plan, DMC.campoId.plan, DMC.real, DMC.campoId.real);
  const linhas = [], soPlan = [], soReal = [];
  fp.forEach((p, k)=>{
    const r = fr.get(k); if(!r){ soPlan.push(p.id); return; }
    const dprof = (p.prof != null && r.prof != null) ? r.prof - p.prof : null;
    const dfim = (p.x1 != null && r.x1 != null) ? Math.hypot(r.x1 - p.x1, r.y1 - p.y1) * 100 : null;
    const dcol = Math.hypot(r.x0 - p.x0, r.y0 - p.y0) * 100;
    linhas.push({ id:r.id || p.id, plan:p.prof, real:r.prof, dprof, dfim, dcol });
  });
  fr.forEach((r, k)=>{ if(!fp.has(k)) soReal.push(r.id); });
  return { linhas, soPlan, soReal, pareado };
}
function dmOrdenar(linhas){
  const l = linhas.slice();
  const nat = (a, b)=> String(a.id).localeCompare(String(b.id), 'pt-BR', { numeric:true });
  if(DMC.ordem === 'desvio') l.sort((a, b)=> (b.dfim == null ? -1 : b.dfim) - (a.dfim == null ? -1 : a.dfim));
  else l.sort(nat);
  return l;
}

// ---- tela ----
const dmN = (v, c = 2)=> v == null ? '—' : v.toFixed(c).replace('.', ',');

function dmMontar(){
  const root = document.getElementById('view-dmcomp'); if(!root) return;
  const lado = (k, tit)=> {
    const a = DMC[k];
    const sel = (a && a.tipo !== 'dxf') ? `<label class="dmc-lab">Campo do ID do furo <select data-dmc-id="${k}">${a.campos.map(c=> `<option value="${escHtml(c.nome)}" ${c.nome === DMC.campoId[k] ? 'selected' : ''}>${escHtml(c.nome)}${c.tipo === 'A' ? ' (texto)' : ''}</option>`).join('')}</select></label>` : '';
    return `<div class="dmc-arq"><div class="dmc-tit">${tit}</div>
      <label class="dmc-up"><input type="file" accept=".dm,.dxf" data-dmc-arq="${k}" hidden><span class="dmc-btn">${a ? 'Trocar arquivo' : 'Escolher arquivo .dm ou .dxf'}</span></label>
      <div class="dmc-info">${a ? (a.tipo === 'dxf' ? `<b>${escHtml(a.nome)}</b><br>${a.total} furos (strings do DXF) · camada ${escHtml(a.camadas.join(', '))}<br><small>o DXF não traz o nome do furo: o pareamento é pela posição (collar e fim)</small>` : `<b>${escHtml(a.nome)}</b><br>${a.total} registros · ${a.campos.map(c=> escHtml(c.nome)).join(', ')}`) : 'nenhum arquivo ainda'}</div>${sel}</div>`;
  };
  let res = '', aviso = '';
  let cmp = null;
  if(DMC.plan && DMC.real){ try{ cmp = dmComparar(); }catch(e){ aviso = `<div class="hint dmc-erro">⚠ ${escHtml(e.message)}</div>`; } }
  if(cmp){
    const L = dmOrdenar(cmp.linhas), fims = cmp.linhas.map(x=> x.dfim).filter(v=> v != null);
    const media = fims.length ? fims.reduce((s, v)=> s + v, 0) / fims.length : null, max = fims.length ? Math.max(...fims) : null;
    const tol = parseFloat(String(DMC.tol).replace(',', '.')), acima = isFinite(tol) ? fims.filter(v=> v > tol).length : null;
    const kp = (v, t)=> `<div class="dmc-kpi"><b>${v}</b><span>${t}</span></div>`;
    res = `<div class="dmc-kpis">${kp(cmp.linhas.length, 'furos comparados')}${kp(dmN(media, 1) + ' cm', 'desvio 2D final médio')}${kp(dmN(max, 1) + ' cm', 'desvio 2D final máximo')}${acima != null ? kp(acima, 'acima de ' + tol + ' cm') : ''}</div>
      <div class="dmc-barra"><label>Tolerância (cm) <input type="text" inputmode="decimal" id="dmc-tol" value="${escHtml(DMC.tol)}" placeholder="opcional" style="width:90px"></label>
        <label>Ordem <select id="dmc-ordem"><option value="furo" ${DMC.ordem === 'furo' ? 'selected' : ''}>por furo</option><option value="desvio" ${DMC.ordem === 'desvio' ? 'selected' : ''}>maior desvio primeiro</option></select></label>
        <button type="button" class="ghost" id="dmc-csv">⬇ CSV</button><button type="button" class="ghost" id="dmc-pdf">⬇ PDF</button></div>
      <div class="dmc-tabwrap"><table class="dmc-tab"><colgroup><col><col><col><col><col><col></colgroup><thead><tr><th>Furo</th><th>Plan. (m)</th><th>Exec. (m)</th><th>Dif. prof. (m)</th><th>Desvio 2D final (cm)</th><th>Desvio collar 2D (cm)</th></tr></thead><tbody>
      ${L.map(x=> { const fora = isFinite(tol) && x.dfim != null && x.dfim > tol; return `<tr class="${fora ? 'dmc-fora' : ''}"><td><b>${escHtml(x.id)}</b></td><td>${dmN(x.plan)}</td><td>${dmN(x.real)}</td><td>${x.dprof == null ? '—' : (x.dprof > 0 ? '+' : '') + dmN(x.dprof)}</td><td class="dmc-dev">${dmN(x.dfim, 1)}</td><td>${dmN(x.dcol, 1)}</td></tr>`; }).join('')}</tbody></table></div>
      ${cmp.pareado && cmp.linhas.length ? '<div class="hint">Pareado pela posição (collar + fim): confira se os nomes dos furos estão certos.</div>' : ''}
      ${cmp.soPlan.length ? `<div class="hint">Só no planejado (${cmp.soPlan.length}): ${escHtml(cmp.soPlan.slice(0, 12).join(', '))}${cmp.soPlan.length > 12 ? '…' : ''}</div>` : ''}
      ${cmp.soReal.length ? `<div class="hint">Só no real (${cmp.soReal.length}): ${escHtml(cmp.soReal.slice(0, 12).join(', '))}${cmp.soReal.length > 12 ? '…' : ''}</div>` : ''}
      ${!cmp.linhas.length && cmp.pareado ? '<div class="hint dmc-erro">⚠ Nenhum furo do DXF ficou perto de um furo do .dm (collar até 3 m). Confira se os dois estão no mesmo sistema de coordenadas.</div>' : !cmp.linhas.length ? '<div class="hint dmc-erro">⚠ Nenhum furo em comum. Troque o "Campo do ID do furo" em cada arquivo (ex.: BHID ou PVALUE) para que os nomes se encontrem.</div>' : ''}`;
  }
  root.innerHTML = `<div class="home-card">
    <h3>Comparar DM <small>${dmRealceNome() ? 'realce ' + escHtml(dmRealceNome()) : 'sem realce'}</small></h3>
    <p class="hint">Escolha os dois arquivos: Datamine (.dm) ou DXF das strings (o planejado que vem da mineração costuma ser DXF). O sistema casa os furos pelo ID e mostra profundidade (comprimento da linha) e o desvio 2D do ponto final. Os arquivos ficam guardados neste aparelho, separados por realce; trocando o realce ativo, esta tela mostra os arquivos daquele realce. Nenhuma tabela do sistema é alterada.</p>
    <div class="dmc-arqs">${lado('plan', 'Planejado')}${lado('real', 'Real')}</div>
    ${aviso}${res}
  </div>`;
}

function dmLerBuf(buf, nome){
  const a = /\.dxf$/i.test(nome) ? dxfLer(new TextDecoder('utf-8').decode(buf)) : dmLer(buf);
  a.nome = nome; if(a.tipo === 'dxf') a.campos = []; return a;
}
async function dmCarregar(k, file){
  try{
    const buf = await file.arrayBuffer();
    const arq = dmLerBuf(buf, file.name);
    dmGuardar(k, buf, file.name);
    DMC[k] = arq; DMC.campoId[k] = arq.tipo === 'dxf' ? '' : dmCampoIdPadrao(arq.campos);
    // se o outro arquivo já foi escolhido e o ID padrão não bate, tenta usar o mesmo nome de campo nos dois
    const o = k === 'plan' ? 'real' : 'plan';
    if(DMC[o] && DMC[o].campos.some(c=> c.nome === DMC.campoId[k])) DMC.campoId[o] = DMC.campoId[k];
  }catch(e){ DMC[k] = null; showToast('Não consegui ler ' + file.name + ': ' + e.message, { erro:true }); }
  dmSalvarCfg(); dmMontar();
}

function dmCsv(){
  const cmp = dmComparar(); if(!cmp) return;
  const f = v=> v == null ? '' : String(v.toFixed(3)).replace('.', ',');
  const lin = ['Furo;Planejado (m);Executado (m);Dif. prof. (m);Desvio 2D final (cm);Desvio collar 2D (cm)'].concat(dmOrdenar(cmp.linhas).map(x=> [x.id, f(x.plan), f(x.real), f(x.dprof), f(x.dfim), f(x.dcol)].join(';')));
  baixarBlob(new Blob(['\ufeff' + lin.join('\r\n')], { type:'text/csv;charset=utf-8' }), `comparar-dm_${dataISOLocal(new Date())}.csv`);
}

async function dmPdf(){
  const cmp = dmComparar(); if(!cmp) return;
  if(!window.jspdf){ showToast('Biblioteca de PDF ainda carregando, tente novamente em 1s.'); return; }
  const doc = new window.jspdf.jsPDF(), L = dmOrdenar(cmp.linhas), tol = parseFloat(String(DMC.tol).replace(',', '.'));
  const COL = [['FURO', 36], ['PLAN. (m)', 28], ['EXEC. (m)', 28], ['DIF. PROF. (m)', 28], ['DESVIO 2D FINAL (cm)', 32], ['COLLAR 2D (cm)', 28]];
  const cab = ()=>{
    pdfLogoTrust(doc, 15, 11, 54);
    doc.setFont(undefined, 'bold'); doc.setFontSize(13); doc.setTextColor(0); doc.text('COMPARATIVO PLANEJADO × REAL (DM)', 15, 34);
    doc.setFont(undefined, 'normal'); doc.setFontSize(8.5); doc.setTextColor(110);
    doc.text(`Planejado: ${DMC.plan.nome}   ·   Real: ${DMC.real.nome}   ·   Gerado em ${new Date().toLocaleDateString('pt-BR')}`, 15, 40, { maxWidth: 180 }); doc.setTextColor(0);
    let x = 15; const y = 45; doc.setFont(undefined, 'bold'); doc.setFontSize(7.5); doc.setLineWidth(0.2); doc.setDrawColor(0);
    COL.forEach(([t, w])=>{ doc.rect(x, y, w, 8); doc.text(t, x + w / 2, y + 4.8, { align:'center', maxWidth: w - 2 }); x += w; });
    return y + 8;
  };
  let y = cab();
  L.forEach(r=>{
    if(y + 6 > 285){ doc.addPage(); y = cab(); }
    const fora = isFinite(tol) && r.dfim != null && r.dfim > tol;
    if(fora){ doc.setFillColor(253, 236, 234); doc.rect(15, y, 180, 6, 'F'); }
    const cel = [r.id, dmN(r.plan), dmN(r.real), r.dprof == null ? '—' : (r.dprof > 0 ? '+' : '') + dmN(r.dprof), dmN(r.dfim, 1), dmN(r.dcol, 1)];
    let x = 15; doc.setFontSize(8.5);
    COL.forEach(([, w], i)=>{ doc.rect(x, y, w, 6); doc.setFont(undefined, i === 4 ? 'bold' : 'normal'); doc.text(String(cel[i]), x + w / 2, y + 4.2, { align:'center', maxWidth: w - 2 }); x += w; });
    y += 6;
  });
  if(typeof adicionarMarcaDaguaPDF === 'function') adicionarMarcaDaguaPDF(doc);
  if(typeof adicionarNumeracaoPaginas === 'function') adicionarNumeracaoPaginas(doc);
  await baixarOuCompartilharPDF(doc, `comparar-dm_${dataISOLocal(new Date())}.pdf`, true);
}

document.addEventListener('change', e=>{
  const t = e.target; if(!t || !t.closest || !t.closest('#view-dmcomp')) return;
  if(t.dataset.dmcArq){ const f = t.files && t.files[0]; if(f) dmCarregar(t.dataset.dmcArq, f); return; }
  if(t.dataset.dmcId){ DMC.campoId[t.dataset.dmcId] = t.value; dmSalvarCfg(); dmMontar(); return; }
  if(t.id === 'dmc-ordem'){ DMC.ordem = t.value; dmSalvarCfg(); dmMontar(); }
  if(t.id === 'dmc-tol'){ DMC.tol = t.value; dmSalvarCfg(); dmMontar(); }
});
document.addEventListener('click', e=>{
  const t = e.target.closest ? e.target.closest('#dmc-csv, #dmc-pdf') : null; if(!t) return;
  if(t.id === 'dmc-csv') dmCsv(); else dmPdf();
});
{ const omv = mostrarView; mostrarView = function(v){ const r = omv.apply(this, arguments); if(v === 'dmcomp') dmMontar(); return r; }; }

// ---- guarda os .dm neste aparelho (IndexedDB) para não precisar carregar de novo depois de recarregar a página ----
function dmBD(){ return new Promise((ok, no)=>{ try{ const r = indexedDB.open('bh-dm', 1); r.onupgradeneeded = ()=> r.result.createObjectStore('arq'); r.onsuccess = ()=> ok(r.result); r.onerror = ()=> no(r.error); }catch(e){ no(e); } }); }
// Os arquivos e as configurações ficam por realce: ao trocar o realce ativo, a tela mostra o que foi carregado para aquele realce.
function dmRealceId(){ return (typeof anelAtivoId !== 'undefined' && anelAtivoId) ? String(anelAtivoId) : 'avulso'; }
function dmRealceNome(){ try{ const a = (typeof aneis !== 'undefined' ? aneis : []).find(x=> x.id === anelAtivoId); return a ? a.nome : ''; }catch(e){ return ''; } }
async function dmGuardar(k, buf, nome){ try{ const db = await dmBD(); db.transaction('arq', 'readwrite').objectStore('arq').put({ buf, nome }, k + ':' + (DMC.anelId || dmRealceId())); }catch(e){} }
function dmSalvarCfg(){ try{ localStorage.setItem('bh-dmc-cfg:' + (DMC.anelId || dmRealceId()), JSON.stringify({ campoId:DMC.campoId, ordem:DMC.ordem, tol:DMC.tol })); }catch(e){} }
let dmSincVez = 0;
async function dmRestaurar(){
  const id = dmRealceId(), vez = ++dmSincVez;
  DMC.plan = null; DMC.real = null; DMC.campoId = {}; DMC.anelId = id;
  try{
    const db = await dmBD();
    const ler = k=> new Promise(ok=>{ const r = db.transaction('arq').objectStore('arq').get(k); r.onsuccess = ()=> ok(r.result); r.onerror = ()=> ok(null); });
    // migração única: arquivos guardados antes de existir "por realce" passam para o primeiro realce aberto
    if(!localStorage.getItem('bh-dm-migrado')){
      localStorage.setItem('bh-dm-migrado', '1');
      for(const k of ['plan', 'real']){ const x = await ler(k); if(x) db.transaction('arq', 'readwrite').objectStore('arq').put(x, k + ':' + id); }
      try{ const c0 = localStorage.getItem('bh-dmc-cfg'); if(c0) localStorage.setItem('bh-dmc-cfg:' + id, c0); }catch(e){}
    }
    for(const k of ['plan', 'real']){ const x = await ler(k + ':' + id); if(vez !== dmSincVez) return; if(!x) continue; try{ const a = dmLerBuf(x.buf, x.nome); DMC[k] = a; DMC.campoId[k] = a.tipo === 'dxf' ? '' : dmCampoIdPadrao(a.campos); }catch(e){} }
    const c = JSON.parse(localStorage.getItem('bh-dmc-cfg:' + id) || 'null');
    if(c){ ['plan', 'real'].forEach(k=>{ if(DMC[k] && c.campoId && DMC[k].campos.some(f=> f.nome === c.campoId[k])) DMC.campoId[k] = c.campoId[k]; }); if(c.ordem) DMC.ordem = c.ordem; if(c.tol != null) DMC.tol = c.tol; }
  }catch(e){}
  if(vez === dmSincVez && document.getElementById('view-dmcomp')) dmMontar();
}
// troca de realce (em qualquer tela) → recarrega os arquivos daquele realce
function dmSincRealce(){ if(DMC.anelId !== dmRealceId()) return dmRestaurar(); }
setInterval(dmSincRealce, 800);
dmRestaurar();
