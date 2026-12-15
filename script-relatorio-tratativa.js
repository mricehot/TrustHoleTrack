// ---------- Relatório dos tratamentos: realces, leques, furos, metragens e envios (PDF ou planilha CSV) ----------
const fmtM = n => (Math.round(Number(n || 0) * 10) / 10).toLocaleString('pt-BR', { minimumFractionDigits:1, maximumFractionDigits:1 });
const fmtDataBR = iso => { if(!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit', year:'2-digit' }); };

function dadosRelatorioTratativa(anelIds){
  const ids = new Set(anelIds);
  const realces = aneis.filter(a=>ids.has(a.id)).sort((a,b)=> String(a.nome).localeCompare(String(b.nome), undefined, { numeric:true })).map(a=>{
    const cks = checklistLeques.filter(c=>c.anelId === a.id).map(estadoTratativaLeque)
      .sort((x,y)=> codigoLequeCk(x.c).localeCompare(codigoLequeCk(y.c), undefined, { numeric:true }));
    const leques = cks.map(e=>{
      const fs = checklistFurosDoLeque(e.c.id), fsB = bocaDosFuros(e.c, fs);
      const obst = fs.filter(f=>f.obstruido).length, uteis = fs.filter(f=>!f.obstruido);
      const esp = uteis.reduce((s,f)=> s + Number(f.metragemEsperada || 0), 0), real = uteis.reduce((s,f)=> s + Number(f.metragem || 0), 0);
      const espMed = uteis.filter(f=>Number(f.metragem) > 0).reduce((s,f)=> s + Number(f.metragemEsperada || 0), 0); // esperada só dos furos já medidos (base justa p/ variação)
      const status = e.tratado ? 'Tratado' : e.pronto ? 'Pronto p/ tratar' : !e.tem ? 'Sem furos' : (fs.some(f=>f.perfilado || f.topografado) ? 'Em andamento' : 'Não iniciado');
      const furosLista = fsB.slice().sort((x,y)=> String(x.numero).localeCompare(String(y.numero), undefined, { numeric:true })).map(f=>({ numero: String(f.numero), obst: !!f.obstruido, metros: Number(f.metragem) > 0 ? Number(f.metragem) : Number(f.metragemEsperada || 0),
        plan: Number(f.metragemEsperada || 0), exec: Number(f.metragem) > 0 ? Number(f.metragem) : null, desvio: f.desvioCm != null && f.desvioCm !== '' ? Number(f.desvioCm) : null,
        bocaDx: f.bocaDx, bocaDy: f.bocaDy, bocaDz: f.bocaDz,
        obs: typeof r2dObsAuto === 'function' ? r2dObsAuto(f) : (f.obsTratamento || (f.obstruido ? 'Obstruído' : '')) }));
      return { id: e.c.id, codigo: codigoLequeCk(e.c), furosLista, furos: fs.length, uteis: uteis.length, obst,
        perf: uteis.filter(f=>f.perfilado).length, topo: uteis.filter(f=>f.topografado).length, az: uteis.filter(f=>furoTemAzimute(f)).length,
        esp, real, espMed, status, tratadoEm: e.tratado ? e.c.tratadoEm : null, tratadoPor: e.tratado ? e.c.tratadoPor : '', observacao: e.c.observacao || '' };
    });
    const soma = k => leques.reduce((s,l)=> s + l[k], 0);
    return { realce: a, leques, tot: { leques: leques.length, furos: soma('furos'), uteis: soma('uteis'), obst: soma('obst'), perf: soma('perf'), topo: soma('topo'), az: soma('az'), esp: soma('esp'), real: soma('real'), espMed: soma('espMed'),
      tratados: leques.filter(l=>l.status === 'Tratado').length, prontos: leques.filter(l=>l.status === 'Pronto p/ tratar').length } };
  });
  const envios = (typeof tratativaEnvios !== 'undefined' ? tratativaEnvios : []).filter(e=> envioNoEscopo(e) && (!e.anelId || ids.has(e.anelId)))
    .sort((x,y)=> x.data.localeCompare(y.data));
  const tot = realces.reduce((t,r)=>{ Object.keys(r.tot).forEach(k=> t[k] = (t[k] || 0) + r.tot[k]); return t; }, {});
  return { realces, envios, tot, metrosEnviados: envios.reduce((s,e)=> s + e.metragem, 0) };
}

// Resumido: só os leques TRATADOS, com metros e data do tratamento.
function linhasTratados(anelIds){
  return dadosRelatorioTratativa(anelIds).realces.map(r=>({ realce: r.realce,
    leques: r.leques.filter(l=>l.status === 'Tratado').sort((x,y)=> String(x.tratadoEm).localeCompare(String(y.tratadoEm)) || x.codigo.localeCompare(y.codigo, undefined, { numeric:true })) }))
    .filter(r=>r.leques.length);
}
// Leques de um envio específico (pelos ids marcados no envio), mesmo que o tratamento tenha sido em outro dia.
function linhasDoEnvio(anelIds, lequeIds){
  const ids = new Set(lequeIds);
  return dadosRelatorioTratativa(anelIds).realces.map(r=>({ realce: r.realce,
    leques: r.leques.filter(l=>ids.has(l.id)).sort((x,y)=> String(x.tratadoEm).localeCompare(String(y.tratadoEm)) || x.codigo.localeCompare(y.codigo, undefined, { numeric:true })) }))
    .filter(r=>r.leques.length);
}
// Metros tratados = metragem real medida; se ainda não foi preenchida, usa a esperada.
const metrosDoLeque = l => l.real > 0 ? l.real : l.esp;


// Imagem dos leques tratados (um quadro por realce): cada leque é um cartão com código, metros e data.
function imagemTratadosCanvas(g){
  const W = 720, M = 24, COLS = 3, GAP = 12, CW = Math.floor((W - 2*M - GAP*(COLS-1)) / COLS), CH = 78;
  const linhas = Math.ceil(g.leques.length / COLS), H = M + 62 + linhas * (CH + GAP) + 24;
  const esc = 2, cv = document.createElement('canvas'); cv.width = W * esc; cv.height = H * esc;
  const c = cv.getContext('2d'); c.scale(esc, esc);
  const F = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const rr = (x,y,w,h,r)=>{ c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); };
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
  const tot = g.leques.reduce((s,l)=> s + metrosDoLeque(l), 0);
  c.fillStyle = '#18202b'; c.font = `700 26px ${F}`; c.textBaseline = 'alphabetic'; c.fillText(g.realce.nome, M, M + 26);
  c.fillStyle = '#5b6878'; c.font = `500 16px ${F}`;
  c.fillText(`${g.leques.length} ${g.leques.length === 1 ? 'leque tratado' : 'leques tratados'} · ${fmtM(tot)} m${g.realce.nivel ? ' · ' + g.realce.nivel : ''}`, M, M + 52);
  g.leques.forEach((l,i)=>{
    const x = M + (i % COLS) * (CW + GAP), y = M + 66 + Math.floor(i / COLS) * (CH + GAP);
    rr(x, y, CW, CH, 12); c.fillStyle = '#f3f3f3'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#333333'; c.stroke();
    c.fillStyle = '#222'; c.font = `700 14px ${F}`; c.fillText('✓', x + 12, y + 24);
    c.fillStyle = '#18202b'; c.font = `700 22px ${F}`; c.fillText(l.codigo, x + 32, y + 26);
    c.fillStyle = '#18202b'; c.font = `600 17px ${F}`; c.fillText(fmtM(metrosDoLeque(l)) + ' m', x + 12, y + 50);
    c.fillStyle = '#5b6878'; c.font = `500 14px ${F}`; c.fillText(fmtDataBR(l.tratadoEm) + (l.tratadoPor ? ' · ' + l.tratadoPor : ''), x + 12, y + 68, CW - 24);
  });
  return cv;
}

async function exportarRelatorioTratativaPDF(anelIds, opc){
  opc = opc || {};
  if(!window.jspdf){ showToast('Biblioteca de PDF ainda carregando, tente novamente em 1s.'); return false; }
  const grupos = opc.lequeIds ? linhasDoEnvio(anelIds, opc.lequeIds) : linhasTratados(anelIds);
  if(!grupos.length){ if(!opc.silencioso) showToast('Nenhum leque tratado nos realces escolhidos.', { tipo:'aviso' }); return false; }
  const doc = new window.jspdf.jsPDF(), PROJ = [...new Set(grupos.map(g=> (g.realce && g.realce.projeto) || '').filter(Boolean))].join(', ') || opc.projeto || configApp.projetoAtivo || '';
  const hoje = new Date().toLocaleDateString('pt-BR'), quem = (typeof nomeDoUsuario === 'function' ? nomeDoUsuario() : '') || '';
  const todos = grupos.flatMap(g=>g.leques);
  const soma = (k, f)=> todos.reduce((t,l)=> t + (f ? f(l) : l[k]), 0);
  const plan = soma('esp'), exec = soma('real'), difT = soma(null, l=> l.real > 0 ? l.real - l.espMed : 0), nFuros = soma('uteis');
  const datas = todos.map(l=>l.tratadoEm).filter(Boolean).sort(), periodo = datas.length ? (fmtDataBR(datas[0]) === fmtDataBR(datas[datas.length-1]) ? fmtDataBR(datas[0]) : fmtDataBR(datas[0]) + ' a ' + fmtDataBR(datas[datas.length-1])) : '—';
  const sinal = n => (n > 0.049 ? '+' : n < -0.049 ? '-' : '') + fmtM(Math.abs(n));
  const PRETO = 20, CINZA = [235,235,235], CINZA2 = [217,217,217];
  let y = 0, parcial = false;
  const linhaH = (yy)=>{ doc.setDrawColor(0); doc.setLineWidth(0.35); doc.line(15, yy, 195, yy); doc.setLineWidth(0.2); };
  // Cabeçalho oficial
  try{ doc.addImage('data:image/png;base64,'+R2D_LOGO_B64, 'PNG', 15, 11, 54, 54 * 216 / 943); }catch(e){}
  doc.setTextColor(PRETO); doc.setFont('helvetica','bold'); doc.setFontSize(14); doc.text('RELATÓRIO DE TRATAMENTO DE DADOS', 195, 17, { align:'right' });
  doc.setFontSize(10.5); doc.setFont('helvetica','normal'); doc.text('Leques tratados — perfilagem de furos de lavra', 195, 23, { align:'right' });
  doc.setFontSize(9); doc.setTextColor(90); doc.text('Emitido em ' + hoje, 195, 28.5, { align:'right' }); doc.setTextColor(PRETO);
  linhaH(33); y = 40;
  const tituloSecao = t=>{ if(y > 262){ doc.addPage(); y = 20; } doc.setFont('helvetica','bold'); doc.setFontSize(10.5); doc.text(t, 15, y); y += 2; doc.setLineWidth(0.2); doc.setDrawColor(120); doc.line(15, y, 195, y); y += 6; };
  // 1. Identificação
  tituloSecao('1. IDENTIFICAÇÃO');
  const ident = [['Projeto', PROJ || '—', 'Período dos tratamentos', periodo], ['Realce(s)', grupos.map(g=>g.realce.nome).join(', '), 'Elaborado por', quem || '—']];
  if(opc.envio){ const ev = opc.envio; ident.push(['Data do envio', fmtDataBR(ev.data + 'T12:00:00'), 'Metragem enviada', fmtM(ev.metragem) + ' m']); }
  doc.setFontSize(9);
  ident.forEach(r=>{ const rh = Math.max(7, doc.splitTextToSize(r[1], 51).length * 4 + 3);
    doc.setFillColor(...CINZA); doc.rect(15, y, 28, rh, 'F'); doc.rect(98, y, 40, rh, 'F');
    doc.setDrawColor(120); doc.rect(15, y, 180, rh); [43, 98, 138].forEach(x=> doc.line(x, y, x, y + rh));
    doc.setFont('helvetica','bold'); doc.text(r[0], 17, y + 4.6); doc.text(r[2], 100, y + 4.6);
    doc.setFont('helvetica','normal'); doc.text(doc.splitTextToSize(r[1], 51), 45, y + 4.6); doc.text(doc.splitTextToSize(r[3], 53), 140, y + 4.6); y += rh; });
  y += 6;
  // 2. Resumo
  tituloSecao('2. RESUMO GERAL');
  const colR = [['Leques tratados', String(todos.length)], ['Furos considerados', String(nFuros)], ['Planejado (m)', fmtM(plan)], ['Executado (m)', fmtM(exec)], ['Diferença (m)', sinal(difT)]], wR = 180 / colR.length;
  doc.setDrawColor(120); doc.setFontSize(8.5);
  colR.forEach(([r, v], k)=>{ const x = 15 + k * wR; doc.setFillColor(...CINZA); doc.rect(x, y, wR, 6, 'FD'); doc.rect(x, y + 6, wR, 8, 'D');
    doc.setFont('helvetica','bold'); doc.text(r, x + wR / 2, y + 4.1, { align:'center' }); doc.setFontSize(11); doc.text(v, x + wR / 2, y + 12, { align:'center' }); doc.setFontSize(8.5); });
  y += 20;
  // 3. Detalhamento por realce (uma linha por leque)
  tituloSecao('3. LEQUES TRATADOS');
  const X = [15, 33, 49, 73, 84, 104, 124, 141, 158, 195];  // limites das colunas
  const cab = ()=>{ doc.setFillColor(...CINZA2); doc.setDrawColor(0); doc.rect(15, y, 180, 8, 'FD'); doc.setFont('helvetica','bold'); doc.setFontSize(7.5);
    [['LEQUE',0,'l'], ['DATA',1,'l'], ['TRATADO POR',2,'l'], ['FUROS',3,'r'], ['PLAN. (m)',4,'r'], ['EXEC. (m)',5,'r'], ['DIF. (m)',6,'r'], ['DESV. (cm)',7,'r'], ['OBSERVAÇÃO',8,'l']].forEach(([t, c, al])=>{
      if(c) doc.line(X[c], y, X[c], y + 8); if(al === 'r') doc.text(t, X[c + 1] - 2, y + 5.2, { align:'right' }); else doc.text(t, X[c] + 2, y + 5.2); }); y += 8; doc.setFont('helvetica','normal'); doc.setFontSize(8.5); };
  const linha = (cel, opc)=>{ opc = opc || {}; const rh = opc.h || 5.6;
    if(y + rh > 281){ doc.addPage(); y = 20; cab(); }
    if(opc.fill){ doc.setFillColor(...opc.fill); doc.rect(15, y, 180, rh, 'F'); }
    doc.setDrawColor(150); doc.rect(15, y, 180, rh); for(let c = 1; c < 9; c++) if(!(opc.junta && c < opc.junta)) doc.line(X[c], y, X[c], y + rh);
    doc.setFont('helvetica', opc.bold ? 'bold' : 'normal'); doc.setFontSize(8.5);
    cel.forEach((t, c)=>{ if(t === '' || t == null) return; const dir = c >= 3 && c <= 7;
      if(dir) doc.text(String(t), X[c + 1] - 2, y + rh - 1.8, { align:'right' });
      else { if(c === 0 && !opc.bold) doc.setFont('helvetica','bold'); const txt = opc.junta && c === 0 ? String(t) : doc.splitTextToSize(String(t), X[c + 1] - X[c] - 3)[0]; doc.text(txt, X[c] + 2, y + rh - 1.8); if(c === 0 && !opc.bold) doc.setFont('helvetica','normal'); } });
    y += rh; };
  const realces = dadosRelatorioTratativa(anelIds).realces;
  grupos.forEach((g, gi)=>{
    const meta = [g.realce.nivel, g.realce.orientacao === 'ascendente' ? 'Ascendente' : g.realce.orientacao === 'descendente' ? 'Descendente' : ''].filter(Boolean).join(' · ');
    if(y > 250){ doc.addPage(); y = 20; }
    doc.setFont('helvetica','bold'); doc.setFontSize(9.5); doc.setTextColor(PRETO); doc.text(`Realce ${g.realce.nome}${meta ? '  —  ' + meta : ''}`, 15, y); y += 3.5; cab();
    g.leques.forEach(l=>{
      const part = l.real > 0 && l.espMed < l.esp - 0.049; if(part) parcial = true;
      const desv = l.furosLista.filter(f=>f.desvio != null).map(f=> Math.abs(f.desvio)), obsCont = {};
      l.furosLista.forEach(f=>{ if(f.obs) obsCont[f.obs] = (obsCont[f.obs] || 0) + 1; });
      const obsTxt = Object.entries(obsCont).map(([k, n])=> `${n} ${k.toLowerCase()}`).join(' · ');
      linha([l.codigo, fmtDataBR(l.tratadoEm), l.tratadoPor || '—', String(l.uteis), fmtM(l.esp), l.real > 0 ? fmtM(l.real) : '—', l.real > 0 ? sinal(l.real - l.espMed) + (part ? '*' : '') : '—', desv.length ? fmtM(Math.max(...desv)) : '—', obsTxt]);
    });
    const tp = g.leques.reduce((t,l)=> t + l.esp, 0), te = g.leques.reduce((t,l)=> t + l.real, 0), td = g.leques.reduce((t,l)=> t + (l.real > 0 ? l.real - l.espMed : 0), 0), tf = g.leques.reduce((t,l)=> t + l.uteis, 0);
    linha([`Total (${g.leques.length} ${g.leques.length === 1 ? 'leque' : 'leques'})`, '', '', String(tf), fmtM(tp), fmtM(te), sinal(td), '', ''], { bold:true, fill: CINZA2, junta: 3, h: 6 });
    y += 6;
  });
  // 4. Diferença de collar (boca levantada - projeto), uma tabela por leque, vinda da Conferência de Bocas
  const comBoca = grupos.map(g=> ({ g, ls: g.leques.filter(l=> l.furosLista.some(f=> f.bocaDx != null && f.bocaDy != null && f.bocaDz != null)) })).filter(x=> x.ls.length);
  if(comBoca.length){
    const VERM = [163, 40, 31], VERDE = [29, 107, 59], asc = t=> String(t).replace(/\u2212/g, '-');
    const b3 = v=> asc(bocaFmt(v)), bs = v=> (v > 0 ? '+' : '') + asc(bocaFmt(v));
    y += 2; tituloSecao('4. DIFERENÇA DE COLLAR POR LEQUE');
    doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(80);
    const intro = doc.splitTextToSize('Diferença da boca de cada furo = coordenada levantada - coordenada de projeto (Conferência de Bocas), em metros. 2D = distância horizontal; 3D = distância com a cota.', 180);
    doc.text(intro, 15, y); y += intro.length * 3.6 + 3; doc.setTextColor(PRETO);
    const XB = [15, 35, 62, 89, 116, 143, 170, 195];
    const cabB = ()=>{ doc.setFillColor(...CINZA2); doc.setDrawColor(0); doc.rect(15, y, 180, 7, 'FD'); doc.setFont('helvetica','bold'); doc.setFontSize(7.5); doc.setTextColor(PRETO);
      ['FURO', 'DIF. X (m)', 'DIF. Y (m)', 'DIF. Z (m)', '2D (m)', '3D (m)', 'STATUS'].forEach((t, c)=>{ if(c) doc.line(XB[c], y, XB[c], y + 7); if(c === 0) doc.text(t, XB[c] + 2, y + 4.7); else doc.text(t, XB[c + 1] - 2, y + 4.7, { align:'right' }); }); y += 7; };
    comBoca.forEach(({ g, ls })=>{
      const { p: tp, t3 } = bocaTolRealce(g.realce.id);
      ls.forEach(l=>{
        const fs = l.furosLista.slice(), altura = 3.5 + 7 + fs.length * 5.4 + 8;
        if(y + Math.min(altura, 60) > 281){ doc.addPage(); y = 20; }
        doc.setFont('helvetica','bold'); doc.setFontSize(9.5); doc.setTextColor(PRETO);
        const cj = fs.filter(f=> f.bocaDx != null && f.bocaDy != null && f.bocaDz != null), fora = cj.filter(f=> Math.hypot(f.bocaDx, f.bocaDy) > tp + 1e-9 || Math.hypot(f.bocaDx, f.bocaDy, f.bocaDz) > t3 + 1e-9).length;
        doc.text(`Leque ${l.codigo}  —  Realce ${g.realce.nome}  ·  ${fora ? fora + ' fora da tolerância' : 'todos dentro da tolerância'}`, 15, y); y += 3.5; cabB();
        fs.forEach(f=>{
          if(y + 5.4 > 281){ doc.addPage(); y = 20; cabB(); }
          const tem = f.bocaDx != null && f.bocaDy != null && f.bocaDz != null, pl = tem ? Math.hypot(f.bocaDx, f.bocaDy) : 0, d3 = tem ? Math.hypot(f.bocaDx, f.bocaDy, f.bocaDz) : 0;
          const fp = pl > tp + 1e-9, f3d = d3 > t3 + 1e-9, ok = tem && !fp && !f3d, rh = 5.4;
          if(tem && !ok){ doc.setFillColor(253, 236, 234); doc.rect(15, y, 180, rh, 'F'); }
          doc.setDrawColor(150); doc.rect(15, y, 180, rh); for(let c = 1; c < 7; c++) doc.line(XB[c], y, XB[c], y + rh);
          const cel = ['F' + f.numero, tem ? bs(f.bocaDx) : '—', tem ? bs(f.bocaDy) : '—', tem ? bs(f.bocaDz) : '—', tem ? b3(pl) : '—', tem ? b3(d3) : '—', !tem ? 'sem dado' : ok ? 'OK' : 'FORA'];
          cel.forEach((t, c)=>{ const cor = c === 4 && fp ? VERM : c === 5 && f3d ? VERM : c === 6 ? (!tem ? [120,120,120] : ok ? VERDE : VERM) : PRETO;
            doc.setFont('helvetica', (c === 0 || c >= 4) ? 'bold' : 'normal'); doc.setFontSize(8.5); doc.setTextColor(...(Array.isArray(cor) ? cor : [cor, cor, cor]));
            if(c === 0) doc.text(t, XB[0] + 2, y + rh - 1.7); else doc.text(t, XB[c + 1] - 2, y + rh - 1.7, { align:'right' }); });
          y += rh; });
        doc.setTextColor(PRETO); y += 6;
      });
    });
    doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(80);
    doc.text(`Tolerância 2D e 3D de cada realce definida na Conferência de Bocas. Valores em vermelho estão acima da tolerância.`, 15, y); y += 6; doc.setTextColor(PRETO);
  }
  // Nota e assinatura
  doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(80);
  const nota = doc.splitTextToSize('Diferença = executado - planejado (positivo: furo mais longo que o previsto). Furos obstruídos ou detonados não entram nos totais.' + (parcial ? ' * Calculada só sobre os furos já medidos do leque.' : ''), 180);
  if(y + nota.length * 3.4 + 22 > 284){ doc.addPage(); y = 20; }
  doc.text(nota, 15, y); y += nota.length * 3.4 + 12; doc.setTextColor(PRETO);
  doc.setDrawColor(0); doc.line(15, y, 85, y); doc.setFontSize(8.5); doc.setFont('helvetica','bold'); if(quem){ doc.text(quem, 15, y + 4.5); } doc.setFont('helvetica','normal'); doc.setTextColor(90); doc.text('Elaborado por  ·  ' + hoje, 15, y + (quem ? 8.5 : 4.5)); doc.setTextColor(PRETO);
  adicionarMarcaDaguaPDF(doc, 0.09);
  adicionarNumeracaoPaginas(doc);
  // rodapé de identificação em todas as páginas
  const np = doc.getNumberOfPages();
  for(let p = 1; p <= np; p++){ doc.setPage(p); doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(110); doc.setDrawColor(180); doc.line(15, 289, 195, 289); doc.text('Relatório de Tratamento de Dados — Leques tratados' + (PROJ ? '  ·  ' + PROJ : '') + '  ·  Emitido em ' + hoje, 15, 293.5); doc.setTextColor(0); }
  await baixarOuCompartilharPDF(doc, opc.nomeArquivo || `leques_tratados_${(configApp.projetoAtivo || 'todos').replace(/[^\w-]+/g,'_')}_${new Date().toISOString().slice(0,10)}.pdf`, true);
  if(!opc.silencioso) showToast('Relatório em PDF gerado.', { tipo:'ok' });
  return true;
}

async function exportarImagemTratados(anelIds){
  const grupos = linhasTratados(anelIds);
  if(!grupos.length){ showToast('Nenhum leque tratado nos realces escolhidos.', { tipo:'aviso' }); return; }
  const cvs = grupos.map(imagemTratadosCanvas), w = cvs[0].width, h = cvs.reduce((s,c)=> s + c.height, 0);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); let y = 0;
  cvs.forEach(c=>{ g.drawImage(c, 0, y); y += c.height; });
  const blob = await new Promise(r=> cv.toBlob(r, 'image/png'));
  const nome = `leques_tratados_${(configApp.projetoAtivo || 'todos').replace(/[^\w-]+/g,'_')}_${new Date().toISOString().slice(0,10)}.png`;
  const arq = new File([blob], nome, { type:'image/png' });
  try{ if(navigator.canShare && navigator.canShare({ files:[arq] })){ await navigator.share({ files:[arq], title:nome }); return; } }catch(e){ if(e && e.name === 'AbortError') return; }
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=> URL.revokeObjectURL(url), 1000);
  showToast('Imagem gerada.', { tipo:'ok' });
}

function exportarRelatorioTratativaCSV(anelIds){
  const grupos = linhasTratados(anelIds);
  if(!grupos.length){ showToast('Nenhum leque tratado nos realces escolhidos.', { tipo:'aviso' }); return; }
  const q = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s; };
  const L = [['Realce','Leque','Furo','Metros','Data','Tratado por']];
  const nm = v => String(Math.round(Number(v || 0) * 10) / 10).replace('.', ',');
  grupos.forEach(g=> g.leques.forEach(l=>{
    l.furosLista.forEach(f=> L.push([g.realce.nome, l.codigo, 'F' + f.numero, f.obst ? 'obstruído' : nm(f.metros), fmtDataBR(l.tratadoEm), l.tratadoPor || '']));
    L.push([g.realce.nome, l.codigo, 'TOTAL DO LEQUE', nm(metrosDoLeque(l)), fmtDataBR(l.tratadoEm), l.tratadoPor || '']);
  }));
  const csv = '\ufeff' + L.map(r=> r.map(q).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type:'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = `leques_tratados_${(configApp.projetoAtivo || 'todos').replace(/[^\w-]+/g,'_')}_${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=> URL.revokeObjectURL(url), 1000);
  showToast('Planilha gerada.', { tipo:'ok' });
}

// Janela para escolher quais realces entram e o formato.
function abrirExportarTratativa(){
  const { lista, fallback } = realcesDaTratativa();
  const noEscopo = aneis; // todos os realces, de qualquer projeto
  const marcados = new Set(lista.map(a=>a.id));
  const root = el('modal-root');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box">
    <p style="font-weight:700;">Exportar leques tratados</p>
    <div class="hint" style="margin-bottom:8px;">Lista os leques tratados de cada realce, com os furos, os metros e a data do tratamento.</div>
    <div class="rel-realces" role="group" aria-label="Realces do relatório">${noEscopo.map(a=>`<label class="rel-item"><input type="checkbox" value="${a.id}" ${marcados.has(a.id) ? 'checked' : ''}><span>${escHtml(a.nome)}</span></label>`).join('') || '<div class="hint">Nenhum realce.</div>'}</div>
    <div class="rel-atalhos"><button type="button" class="ghost" id="rel-todos">Marcar todos</button><button type="button" class="ghost" id="rel-nenhum">Limpar</button></div>
    <div class="modal-actions"><button class="ghost" id="modal-cancelar">Cancelar</button><button class="ghost" id="rel-csv">Planilha (CSV)</button><button class="ghost" id="rel-img">Só imagem</button><button class="steel" id="rel-pdf">Baixar PDF</button></div>
  </div></div>`;
  const ids = ()=> [...root.querySelectorAll('.rel-realces input:checked')].map(i=>i.value);
  const fechar = ()=>{ root.innerHTML = ''; };
  el('modal-cancelar').addEventListener('click', fechar);
  el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  el('rel-todos').addEventListener('click', ()=> root.querySelectorAll('.rel-realces input').forEach(i=> i.checked = true));
  el('rel-nenhum').addEventListener('click', ()=> root.querySelectorAll('.rel-realces input').forEach(i=> i.checked = false));
  const rodar = fn => async ()=>{ const sel = ids(); if(!sel.length){ showToast('Marque ao menos um realce.', { tipo:'aviso' }); return; } try{ await fn(sel); fechar(); }catch(e){ showToast('Não consegui gerar o relatório.', { tipo:'erro' }); } };
  el('rel-pdf').addEventListener('click', rodar(exportarRelatorioTratativaPDF));
  el('rel-img').addEventListener('click', rodar(exportarImagemTratados));
  el('rel-csv').addEventListener('click', rodar(async s=> exportarRelatorioTratativaCSV(s)));
}

// ---------- Fechamento mensal dos tratamentos (somatório do mês) ----------
// Reúne o que foi ENVIADO no mês (Envios do tratamento) e os leques TRATADOS no mês, com totais por realce.
function ultimoDiaDoMes(ym){ const [y, m] = ym.split('-').map(Number); return ym + '-' + String(new Date(y, m, 0).getDate()).padStart(2, '0'); }
function dadosFechamentoMensal(ym, proj){ return dadosFechamentoPeriodo(ym + '-01', ultimoDiaDoMes(ym), ym, proj); }
function projetosParaExportar(){ const n = new Set((typeof projetos !== 'undefined' ? projetos : []).map(p=> p.nome)); aneis.forEach(a=>{ if(a.projeto) n.add(a.projeto); }); return [...n].filter(Boolean).sort((a, b)=> a.localeCompare(b, 'pt-BR')); }
function seletorProjetoExportar(id){ const at = (typeof configApp !== 'undefined' && configApp.projetoAtivo) || ''; return `<div class="field" style="margin-top:8px"><label for="${id}">Projeto</label><select id="${id}"><option value="">Todos os projetos</option>${projetosParaExportar().map(p=> `<option value="${escHtml(p)}" ${p === at ? 'selected' : ''}>${escHtml(p)}</option>`).join('')}</select></div>`; }
// ini/fim = 'AAAA-MM-DD' (inclusive). Envios pela data do envio; leques pela data em que foram tratados.
function dadosFechamentoPeriodo(ini, fim, ym, proj){
  const dia = v=> { if(!v) return ''; try{ return typeof chaveDia === 'function' ? chaveDia(v) : String(v).slice(0, 10); }catch(e){ return String(v).slice(0, 10); } };
  const projDe = e => { const a = aneis.find(x=> x.id === e.anelId); return a ? (a.projeto || '') : (e.projeto || ''); };
  const envios = tratativaEnvios.filter(e=> envioNoEscopo(e) && e.data >= ini && e.data <= fim && (!proj || projDe(e) === proj)).sort((a,b)=> a.data.localeCompare(b.data));
  const porRealce = new Map();
  envios.forEach(e=>{ const k = e.anelRotulo || 'Sem realce'; const r = porRealce.get(k) || { realce:k, envios:0, metros:0 }; r.envios++; r.metros += e.metragem; porRealce.set(k, r); });
  const escopo = aneis.filter(a=> !proj || a.projeto === proj).map(a=>a.id);
  const tratados = [];
  dadosRelatorioTratativa(escopo).realces.forEach(r=> r.leques.forEach(l=>{ const d = l.status === 'Tratado' && l.tratadoEm ? dia(l.tratadoEm) : ''; if(d && d >= ini && d <= fim) tratados.push({ realce:r.realce.nome, codigo:l.codigo, metros:metrosDoLeque(l), por:l.tratadoPor || '', data:l.tratadoEm }); }));
  // tratamentos feitos fora do sistema (Tratamentos manuais)
  (typeof manuaisNoPeriodo === 'function' ? manuaisNoPeriodo(ini, fim, proj) : []).forEach(m=> tratados.push({ realce:m.realce || '—', codigo:m.leque || '—', metros:m.metragem, por:m.tratadoPor || '', data:m.data + 'T12:00:00', manual:true, qtd:m.qtd || 1, obs:m.observacao || '' }));
  tratados.sort((a,b)=> String(a.data).localeCompare(String(b.data)) || a.realce.localeCompare(b.realce, undefined, { numeric:true }) || a.codigo.localeCompare(b.codigo, undefined, { numeric:true }));
  return { ym, ini, fim, proj:proj || '', envios, resumo:[...porRealce.values()], tratados, nTratados: tratados.reduce((s,l)=> s + (l.qtd || 1), 0),
    metrosEnviados: envios.reduce((s,e)=> s + e.metragem, 0), metrosTratados: tratados.reduce((s,l)=> s + l.metros, 0) };
}
const dmaBR = s=> s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
// rótulo e nome de arquivo de um fechamento: mês fechado ('2026-12') ou período livre
function rotuloFechamento(d){ const r = rotuloFechamentoBase(d), p = d.proj ? ' · ' + d.proj : ''; return Object.assign(r, { nome:r.nome + p, arq:r.arq + (d.proj ? '_' + d.proj.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') : '') }); }
function rotuloFechamentoBase(d){ return d.ym ? { titulo:'FECHAMENTO MENSAL DOS TRATAMENTOS', nome:rotuloMesEnvio(d.ym), arq:d.ym, sufixo:'no mês', env:'Envios do mês', trat:'LEQUES TRATADOS NO MÊS' } : { titulo:'FECHAMENTO DOS TRATAMENTOS', nome:`${dmaBR(d.ini)} a ${dmaBR(d.fim)}`, arq:`${d.ini}_a_${d.fim}`, sufixo:'no período', env:'Envios do período', trat:'LEQUES TRATADOS NO PERÍODO' }; }

// "SL01, SL02, SL03, SL04" -> "SL01 a SL04" (só junta sequências de 3+ com o mesmo prefixo; texto livre fica como está)
function compactarLequesEnvio(txt){
  const partes = String(txt || '').split(/\s*[,;]\s*/).map(t=>t.trim()).filter(Boolean);
  if(partes.length < 3 || !partes.every(t=> /^[A-Za-z]+\d+$/.test(t))) return String(txt || '');
  const out = []; let i = 0;
  while(i < partes.length){
    const m = partes[i].match(/^([A-Za-z]+)(\d+)$/); let j = i;
    while(j + 1 < partes.length){ const a = partes[j].match(/^([A-Za-z]+)(\d+)$/), b = partes[j + 1].match(/^([A-Za-z]+)(\d+)$/); if(a[1] === b[1] && +b[2] === +a[2] + 1) j++; else break; }
    out.push(j - i >= 2 ? `${partes[i]} a ${partes[j]}` : partes.slice(i, j + 1).join(', ')); i = j + 1;
  }
  return out.join(', ');
}

async function exportarFechamentoMensalPDF(ym){ return exportarFechamentoPDF(dadosFechamentoMensal(ym)); }
async function exportarFechamentoPDF(d){
  if(!window.jspdf){ showToast('Biblioteca de PDF ainda carregando, tente novamente em 1s.'); return; }
  const R = rotuloFechamento(d), doc = new window.jspdf.jsPDF();
  let y = await desenharCabecalhoTurnoPDF(doc, { titulo:R.titulo });
  const garante = h => { if(y + h > 282){ doc.addPage(); y = 20; } };
  const titulo = t => { garante(14); doc.setFontSize(12); doc.setFont(undefined,'bold'); doc.text(t, 15, y); y += 7; doc.setFont(undefined,'normal'); doc.setFontSize(9); };
  doc.setFontSize(14); doc.setFont(undefined,'bold'); doc.text(R.nome, 15, y); y += 8;
  doc.setFontSize(10); doc.setFont(undefined,'normal');
  doc.text(`Metragem enviada: ${fmtM(d.metrosEnviados)} m em ${d.envios.length} ${d.envios.length === 1 ? 'envio' : 'envios'}`, 15, y); y += 6;
  doc.text(`Leques tratados ${R.sufixo}: ${d.nTratados}  ·  ${fmtM(d.metrosTratados)} m`, 15, y); y += 10;

  if(d.resumo.length){
    titulo('Total por realce (envios)');
    doc.setFont(undefined,'bold'); doc.text('Realce', 17, y); doc.text('Envios', 130, y, { align:'right' }); doc.text('Metros', 175, y, { align:'right' }); y += 5.5; doc.setFont(undefined,'normal');
    d.resumo.forEach(r=>{ garante(6); doc.text(r.realce, 17, y, { maxWidth:90 }); doc.text(String(r.envios), 130, y, { align:'right' }); doc.text(fmtM(r.metros), 175, y, { align:'right' }); y += 5.5; });
    doc.setDrawColor(150); doc.line(15, y - 3.8, 195, y - 3.8); doc.setFont(undefined,'bold');
    doc.text('Total', 17, y); doc.text(String(d.envios.length), 130, y, { align:'right' }); doc.text(fmtM(d.metrosEnviados), 175, y, { align:'right' }); doc.setFont(undefined,'normal'); y += 10;
  }
  const man = d.tratados.filter(l=> l.manual);
  if(man.length){
    titulo('Tratamentos registrados manualmente (fora do sistema)');
    man.forEach(l=>{ garante(6); doc.setFontSize(8.5); doc.text(fmtDataBR(l.data), 17, y); doc.text(l.realce, 38, y, { maxWidth:62 }); doc.text(l.codigo + (l.qtd > 1 ? ` (${l.qtd} leques)` : ''), 102, y, { maxWidth:42 }); doc.text(l.por || '—', 146, y, { maxWidth:28 }); doc.setFont(undefined,'bold'); doc.text(fmtM(l.metros), 195, y, { align:'right' }); doc.setFont(undefined,'normal'); y += 5; });
    y += 5; doc.setFontSize(9);
  }
  titulo(R.env);
  if(!d.envios.length){ doc.text(d.ym ? 'Nenhum envio registrado neste mês.' : 'Nenhum envio registrado neste período.', 17, y); y += 8; }
  else{
    // uma linha por ENVIO: data, realce, leques enviados, o que foi feito e a metragem
    const X = { data:17, realce:31, leques:88, feito:124, m:195 }, LH = 4.3;
    const cab = ()=>{ doc.setFillColor(235,235,242); doc.rect(15, y - 4.5, 180, 6.5, 'F'); doc.setFont(undefined,'bold'); doc.setFontSize(8.5);
      doc.text('Data', X.data, y); doc.text('Realce', X.realce, y); doc.text('Leques', X.leques, y); doc.text('O que foi feito', X.feito, y); doc.text('Metros', X.m, y, { align:'right' }); doc.setFont(undefined,'normal'); y += 6; };
    cab();
    d.envios.forEach((e, k)=>{
      doc.setFontSize(8.5);
      const cR = doc.splitTextToSize(e.anelRotulo || 'Sem realce', 56), cL = doc.splitTextToSize(compactarLequesEnvio(e.leques) || '—', 33), cF = doc.splitTextToSize(e.observacao || '—', 44);
      const n = Math.max(cR.length, cL.length, cF.length, 1), h = n * LH + 2.2;
      if(y + h > 282){ doc.addPage(); y = 20; cab(); doc.setFontSize(8.5); }
      if(k % 2 === 0){ doc.setFillColor(248,248,251); doc.rect(15, y - 3.9, 180, h, 'F'); }
      doc.setTextColor(0); doc.text(fmtDiaEnvio(e.data), X.data, y); doc.text(cR, X.realce, y); doc.text(cL, X.leques, y); doc.text(cF, X.feito, y);
      doc.setFont(undefined,'bold'); doc.text(fmtM(e.metragem), X.m, y, { align:'right' }); doc.setFont(undefined,'normal');
      y += h;
    });
    garante(8); doc.setDrawColor(150); doc.line(15, y - 3.4, 195, y - 3.4); doc.setFont(undefined,'bold'); doc.setFontSize(9);
    doc.text(`Total (${d.envios.length} ${d.envios.length === 1 ? 'envio' : 'envios'})`, X.data, y + 1); doc.text(fmtM(d.metrosEnviados), X.m, y + 1, { align:'right' }); doc.setFont(undefined,'normal'); y += 8;
  }
  adicionarMarcaDaguaPDF(doc, 0.09); adicionarNumeracaoPaginas(doc);
  await baixarOuCompartilharPDF(doc, `tratamentos_${R.arq}.pdf`, true);
  showToast(d.ym ? 'Fechamento mensal gerado.' : 'Fechamento do período gerado.', { tipo:'ok' });
}

function exportarFechamentoMensalCSV(ym){ exportarFechamentoCSV(dadosFechamentoMensal(ym)); }
function exportarFechamentoCSV(d){
  const R = rotuloFechamento(d), n = v => String(Math.round(Number(v || 0) * 10) / 10).replace('.', ','), q = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s; };
  const L = [[`${d.ym ? 'FECHAMENTO MENSAL' : 'FECHAMENTO DO PERÍODO'} — ${R.nome}`], [], ['ENVIOS'], ['Data','Realce','Leques','Metragem (m)','Observação']];
  d.envios.forEach(e=> L.push([e.data.slice(8,10) + '/' + e.data.slice(5,7) + '/' + e.data.slice(0,4), e.anelRotulo, e.leques, n(e.metragem), e.observacao]));
  L.push(['Total enviado','','',n(d.metrosEnviados)], [], [R.trat], ['Data','Realce','Leque','Metros','Tratado por','Origem']);
  d.tratados.forEach(l=> L.push([fmtDataBR(l.data), l.realce, l.codigo + (l.qtd > 1 ? ` (${l.qtd} leques)` : ''), n(l.metros), l.por, l.manual ? 'Manual' : 'Sistema']));
  L.push(['Total tratado','','',n(d.metrosTratados)]);
  const url = URL.createObjectURL(new Blob(['﻿' + L.map(r=> r.map(q).join(';')).join('\r\n')], { type:'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = `tratamentos_${R.arq}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=> URL.revokeObjectURL(url), 1000);
  showToast('Planilha gerada.', { tipo:'ok' });
}

function abrirExportarMes(ym){
  const root = el('modal-root');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box">
    <p style="font-weight:700;margin:0 0 6px;">Exportar ${escHtml(rotuloMesEnvio(ym))}</p>
    ${seletorProjetoExportar('mes-proj')}
    <div class="hint" id="mes-resumo" style="margin:10px 0 12px;"></div>
    <div class="modal-actions"><button class="ghost" id="mes-cancelar">Cancelar</button><button class="ghost" id="mes-csv">Planilha (CSV)</button><button class="steel" id="mes-pdf">Baixar PDF</button></div></div></div>`;
  const dados = ()=> dadosFechamentoMensal(ym, el('mes-proj').value);
  const resumo = ()=>{ const d = dados(); el('mes-resumo').textContent = `${fmtM(d.metrosEnviados)} m enviados em ${d.envios.length} ${d.envios.length === 1 ? 'envio' : 'envios'} · ${d.nTratados} ${d.nTratados === 1 ? 'leque tratado' : 'leques tratados'} (${fmtM(d.metrosTratados)} m). Traz o total por realce, a lista de envios e os leques tratados no mês.`; };
  resumo(); el('mes-proj').onchange = resumo;
  const fechar = ()=>{ root.innerHTML = ''; };
  el('mes-cancelar').onclick = fechar; el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  el('mes-pdf').onclick = async ()=>{ try{ await exportarFechamentoPDF(dados()); fechar(); }catch(e){ showToast('Não consegui gerar o PDF.', { tipo:'erro' }); } };
  el('mes-csv').onclick = ()=>{ exportarFechamentoCSV(dados()); fechar(); };
}

// ---------- Exportar um intervalo de dias escolhido (De / Até) ----------
function abrirExportarPeriodo(){
  const root = el('modal-root'), hoje = new Date(), h = dataISOLocal(hoje);
  const seg = new Date(hoje); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7)); seg.setHours(0, 0, 0, 0);
  const mais = (d, n)=> { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const faixas = { atual:[dataISOLocal(seg), h], ant:[dataISOLocal(mais(seg, -7)), dataISOLocal(mais(seg, -1))], '7d':[dataISOLocal(mais(hoje, -6)), h], mes:[dataISOLocal(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), h], mesant:[dataISOLocal(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)), dataISOLocal(new Date(hoje.getFullYear(), hoje.getMonth(), 0))] };
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box">
    <p style="font-weight:700;margin:0 0 8px;">Exportar período</p>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${[['atual', 'Esta semana'], ['ant', 'Semana passada'], ['7d', 'Últimos 7 dias'], ['mes', 'Mês atual'], ['mesant', 'Mês passado']].map(([k, t])=> `<button type="button" class="ghost" data-faixa="${k}" style="min-height:36px;padding:0 10px">${t}</button>`).join('')}</div>
    <div class="grid-2"><div class="field"><label for="per-ini">De</label><input type="date" id="per-ini"></div><div class="field"><label for="per-fim">Até</label><input type="date" id="per-fim"></div></div>${seletorProjetoExportar('per-proj')}
    <div class="hint" id="per-resumo" style="margin:8px 0 12px"></div>
    <div class="modal-actions" style="flex-wrap:wrap"><button class="ghost" id="per-cancelar">Cancelar</button><button class="ghost" id="per-pdfs" title="baixa um PDF para cada envio do período">PDF de cada envio</button><button class="ghost" id="per-csv">Planilha (CSV)</button><button class="steel" id="per-pdf">Baixar PDF</button></div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  const ini = el('per-ini'), fim = el('per-fim');
  const valido = ()=> ini.value && fim.value && ini.value <= fim.value;
  const resumo = ()=>{ const r = el('per-resumo'); if(!valido()){ r.textContent = ini.value && fim.value ? 'A data final precisa ser igual ou depois da inicial.' : 'Escolha as duas datas.'; return; }
    const d = dadosFechamentoPeriodo(ini.value, fim.value, null, el('per-proj').value); r.textContent = `${fmtM(d.metrosEnviados)} m enviados em ${d.envios.length} ${d.envios.length === 1 ? 'envio' : 'envios'} · ${d.nTratados} ${d.nTratados === 1 ? 'leque tratado' : 'leques tratados'} (${fmtM(d.metrosTratados)} m).`; };
  const aplicar = k=>{ [ini.value, fim.value] = faixas[k]; resumo(); };
  root.querySelectorAll('[data-faixa]').forEach(b=> b.onclick = ()=> aplicar(b.dataset.faixa));
  ini.onchange = resumo; fim.onchange = resumo; el('per-proj').onchange = resumo; aplicar('mes');
  el('per-cancelar').onclick = fechar; el('modal-overlay').addEventListener('click', e=>{ if(e.target.id === 'modal-overlay') fechar(); });
  const exige = fn => async ()=>{ if(!valido()){ showToast('Escolha um intervalo válido.', { tipo:'aviso' }); return; } try{ await fn(); }catch(e){ showToast('Não consegui gerar: ' + (e.message || e), { tipo:'erro' }); } };
  el('per-pdf').onclick = exige(async ()=>{ await exportarFechamentoPDF(dadosFechamentoPeriodo(ini.value, fim.value, null, el('per-proj').value)); fechar(); });
  el('per-csv').onclick = exige(async ()=>{ exportarFechamentoCSV(dadosFechamentoPeriodo(ini.value, fim.value, null, el('per-proj').value)); fechar(); });
  el('per-pdfs').onclick = exige(async ()=>{ const a = ini.value, b = fim.value, pj = el('per-proj').value; fechar(); await exportarEnviosPeriodoPDFs(a, b, null, pj); });
}
