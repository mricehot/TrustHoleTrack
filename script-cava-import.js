// ---------- Cava: importar os furos do plano de fogo (Excel) na criação do realce ----------
// Lê a aba com colunas ID / X / Y / Z / Comprimento (m) / Azimute / DIP (há vários blocos lado a lado: MALHA, PRÉ-CORTE, BUFFER).
// O número do furo segue a convenção F00 e o "Comprimento" vira a profundidade esperada do furo.
// Azimute e DIP do plano NÃO são importados: são valores de projeto, e o sistema guarda os medidos.
let cavaPlanilhaPendente = null;

const cavaNorm = v => String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cavaNum = v => { if(typeof v === 'number') return isFinite(v) ? v : null; const n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : null; };

function cavaAcharBlocos(linhas){
  // cabeçalho = linha com "ID" seguido, até 7 colunas depois, de "Comprimento"
  for(let r = 0; r < Math.min(linhas.length, 60); r++){
    const L = linhas[r] || [], blocos = [];
    for(let c = 0; c < L.length; c++){
      if(cavaNorm(L[c]) !== 'id') continue;
      const fim = Math.min(L.length, c + 8), col = { id:c };
      for(let k = c + 1; k < fim; k++){
        const t = cavaNorm(L[k]);
        if(t === 'id') break;
        if(t === 'x' || t === 'leste' || t === 'east') col.x = k; else if(t === 'y' || t === 'norte' || t === 'north') col.y = k; else if(t === 'z' || t === 'cota') col.z = k;
        else if(/^comprimento|^profundidade|^depth|^length/.test(t)) col.comp = k;
      }
      if(col.comp != null){
        let nome = ''; for(let rr = r - 1; rr >= 0 && !nome; rr--){ const t = (linhas[rr] || [])[c]; if(typeof t === 'string' && t.trim() && cavaNum(t) === null) nome = t.trim(); }
        blocos.push({ ...col, nome: nome.replace(/\s+/g, ' ').toUpperCase() || 'FUROS' });
      }
    }
    if(blocos.length) return { linhaCab: r, blocos };
  }
  return null;
}

async function cavaLerPlanilha(file){
  const X = await csCarregarXlsx();
  const wb = X.read(await file.arrayBuffer(), { type:'array' });
  let achou = null, nomeFogo = '';
  const abas = [...wb.SheetNames].sort((a, b)=> (cavaNorm(b).includes('tabela') ? 1 : 0) - (cavaNorm(a).includes('tabela') ? 1 : 0));
  for(const nome of abas){
    const linhas = X.utils.sheet_to_json(wb.Sheets[nome], { header:1, raw:true, defval:null });
    const b = cavaAcharBlocos(linhas);
    if(b && !achou) achou = { linhas, ...b, aba:nome };
  }
  if(!achou) throw new Error('Não achei a tabela de furos (colunas "ID" e "Comprimento").');
  // nome do fogo: valor ao lado de "NOME DO FOGO" (à esquerda ou à direita) ou o texto que acompanha "MALHA" na primeira linha
  for(const nome of wb.SheetNames){
    const linhas = X.utils.sheet_to_json(wb.Sheets[nome], { header:1, raw:true, defval:null });
    for(let r = 0; r < Math.min(linhas.length, 30) && !nomeFogo; r++) (linhas[r] || []).forEach((v, c)=>{
      if(!nomeFogo && cavaNorm(v) === 'nome do fogo'){ const e = linhas[r][c - 1], d = linhas[r][c + 1]; nomeFogo = String((e != null && e !== '' ? e : d) || '').trim(); }
    });
    if(nomeFogo) break;
  }
  if(!nomeFogo){ const l0 = achou.linhas[0] || []; const i = l0.findIndex(v=> cavaNorm(v) === 'malha'); if(i >= 0 && l0[i + 1]) nomeFogo = String(l0[i + 1]).trim(); }
  const furos = [], vistos = new Set(), av = { semComprimento:0, duplicados:0 }, porBloco = {};
  achou.blocos.forEach(bl=>{
    for(let r = achou.linhaCab + 1; r < achou.linhas.length; r++){
      const L = achou.linhas[r] || [], bruto = L[bl.id];
      if(bruto == null || bruto === '') continue;
      const m = String(bruto).trim().replace(/^f/i, '').match(/^\d+/); if(!m) continue;
      const numero = normalizarNumero(String(parseInt(m[0], 10)));
      if(vistos.has(numero)){ av.duplicados++; continue; }
      vistos.add(numero);
      const comp = cavaNum(L[bl.comp]); if(!(comp > 0)) av.semComprimento++;
      furos.push({ numero, comprimento: comp > 0 ? Math.round(comp * 100) / 100 : null, x: bl.x != null ? cavaNum(L[bl.x]) : null, y: bl.y != null ? cavaNum(L[bl.y]) : null, z: bl.z != null ? cavaNum(L[bl.z]) : null, bloco: bl.nome });
      porBloco[bl.nome] = (porBloco[bl.nome] || 0) + 1;
    }
  });
  if(!furos.length) throw new Error('A tabela não tem furos preenchidos.');
  furos.sort((a, b)=> a.numero.localeCompare(b.numero, undefined, { numeric:true }));
  return { nomeFogo, furos, porBloco, avisos: av, metros: furos.reduce((s, f)=> s + (f.comprimento || 0), 0), arquivo: file.name };
}

async function cavaEscolherPlanilha(input){
  const file = input.files && input.files[0]; if(!file) return;
  const resumo = el('anel-furos-resumo'), rot = el('anel-furos-nome');
  try{
    resumo.textContent = 'Lendo a planilha…';
    const p = await cavaLerPlanilha(file);
    cavaPlanilhaPendente = p;
    rot.textContent = '✓ ' + file.name;
    const campoNome = el('anel-nome'); if(campoNome && !campoNome.value.trim() && p.nomeFogo) campoNome.value = p.nomeFogo;
    const blocos = Object.entries(p.porBloco).map(([k, n])=> `${escHtml(k)} ${n}`).join(' · ');
    const av = [p.avisos.semComprimento ? `${p.avisos.semComprimento} sem comprimento (ficam sem profundidade)` : '', p.avisos.duplicados ? `${p.avisos.duplicados} número(s) repetido(s) ignorado(s)` : ''].filter(Boolean).join(' · ');
    resumo.innerHTML = `<b>${p.furos.length} furos</b> · ${fmtM(p.metros)} m${blocos ? ' — ' + blocos : ''}. Serão criados ao clicar em <b>Criar realce</b>.${av ? `<br><span style="color:var(--rust)">⚠ ${av}</span>` : ''}`;
  }catch(e){
    cavaPlanilhaPendente = null; rot.textContent = 'Importar furos (Excel)'; input.value = '';
    resumo.textContent = ''; showToast(e && e.message ? e.message : 'Não consegui ler a planilha.', { tipo:'erro' });
  }
}

function cavaLimparPlanilha(){
  cavaPlanilhaPendente = null;
  const i = el('anel-furos-xls'); if(i) i.value = '';
  const r = el('anel-furos-nome'); if(r) r.textContent = 'Importar furos (Excel)';
  const s = el('anel-furos-resumo'); if(s) s.textContent = '';
}

// Cria os furos no grupo da cava; devolve quantos entraram.
function cavaImportarFuros(grupoId, lista){
  let n = 0;
  lista.forEach(f=>{
    if(checklistFuros.some(x=>x.checklistLequeId === grupoId && x.numero === f.numero)) return;
    const id = uuidv4(), ts = new Date(Date.now() + n).toISOString();
    checklistFuros.push({ id, checklistLequeId: grupoId, numero: f.numero, perfilado:false, topografado:false, metragemEsperada: f.comprimento, leste: f.x, norte: f.y, cota: f.z, ts });
    const reg = { id, checklist_leque_id: grupoId, numero: f.numero, perfilado:false, topografado:false };
    if(f.comprimento != null) reg.metragem_esperada = f.comprimento;
    if(f.x != null) reg.leste = f.x; if(f.y != null) reg.norte = f.y; if(f.z != null) reg.cota = f.z;
    enfileirar('checklist_furos', 'insert', reg);
    n++;
  });
  checklistExpandido.add(grupoId);
  sincronizarLequePerfilado(grupoId);
  salvarChecklistFurosLocal();
  return n;
}
