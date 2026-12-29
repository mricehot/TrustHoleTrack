// ---------- Autenticação (Supabase Auth) ----------
// O app fica travado na tela de login até existir uma sessão válida. As contas são
// criadas pelo próprio app (tela "Criar conta"), mas a conta nasce SEM empresa: o
// usuário só vê dados depois que um gestor libera o acesso (liberar_usuario).
let appJaIniciado = false;
let usuarioAtual = null; // { id, email } — usado pra saber quem pode editar/apagar o quê

// Guarda quem logou por último nesse aparelho, pra continuar liberando o app mesmo
// se a consulta de sessão falhar por falta de rede (comum em turno de 8h no subsolo,
// sem sinal) — só é limpo num logout explícito.
const SESSAO_CACHE_KEY = 'perfilagem-sessao-cache-v1';
function salvarSessaoCache(usuario){
  try{ localStorage.setItem(SESSAO_CACHE_KEY, JSON.stringify(usuario)); }catch(e){}
}
function lerSessaoCache(){
  try{
    const raw = localStorage.getItem(SESSAO_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  }catch(e){ return null; }
}
function limparSessaoCache(){
  try{ localStorage.removeItem(SESSAO_CACHE_KEY); }catch(e){}
}

function mostrarApp(user){
  usuarioAtual = user ? { id: user.id, email: user.email, nome: (user.user_metadata && user.user_metadata.nome) || '' } : null;
  if(usuarioAtual) salvarSessaoCache(usuarioAtual);
  restaurarFilaPersistida(); // logo ao entrar: antes de qualquer outra gravação
  el('login-screen').style.display = 'none';
  el('app-wrap').style.display = '';
  const labelUsuario = el('usuario-logado-label');
  if(labelUsuario) labelUsuario.textContent = usuarioAtual ? `logado: ${usuarioAtual.nome || usuarioAtual.email}` : '';
  try{ aplicarPapel(); setTimeout(carregarUsuariosEmpresa, 800); }catch(e){}
  try{ atualizarAvatarEMeuDia(); }catch(e){}
  try{ const u = lerUltimo(); if(u.view && u.view !== 'home' && document.getElementById('view-' + u.view)) mostrarView(u.view); }catch(e){}
  if(typeof tutorialJaVisto === 'function' && !tutorialJaVisto()) setTimeout(()=> abrirTutorial(0), 700);
}

function mostrarLogin(mensagemErro){
  if(typeof pararTempoReal === 'function') pararTempoReal();
  usuarioAtual = null;
  el('login-screen').style.display = 'flex';
  el('app-wrap').style.display = 'none';
  const erro = el('login-erro');
  if(erro){ erro.style.color = 'var(--rust)'; erro.textContent = mensagemErro || ''; }
  el('login-senha').value = '';
}

// Um leque sem dono (criado antes dessa funcionalidade existir) pode ser editado por
// qualquer autenticado — só trava quando já tem um dono definido e não é o atual.
// Antes só quem criou o leque podia editar/apagar ele e os furos dele — isso
// foi removido a pedido: agora qualquer autenticado pode, independente de
// quem criou ou de qual letra foi selecionada na abertura do leque. A função
// continua existindo (e sendo chamada nos mesmos lugares) só pra não precisar
// mexer em cada ponto individualmente — sempre libera.
function souDonoDoLeque(leque){
  return !!leque;
}

// Só executa o carregamento de dados uma vez por sessão de página — evita duplicar
// listeners/chamadas se o usuário deslogar e logar de novo sem recarregar a aba.
function iniciarApp(){
  if(appJaIniciado) return;
  appJaIniciado = true;
  carregarConfigLocal();
  renderConfig();
  renderPerfilTecnico();
  loadData();
  iniciarTempoReal();
}

// Reúne num só lugar o que precisa acontecer sempre que uma sessão é confirmada
// (login normal, sessão restaurada, ou cache offline): mostrar o app, carregar a
// empresa do usuário, e só então liberar o carregamento de dados. Se a conta não
// tiver empresa vinculada (erro de configuração do administrador), não libera.
// Conta recém-criada (sem empresa) fica "pendente": não entra até o gestor liberar.
async function acessoPendente(user){
  if(!navigator.onLine) return false;
  try{
    const { data, error } = await db.from('profiles').select('empresa_id').eq('id', user.id).maybeSingle();
    if(error) return false;
    return !data || !data.empresa_id;
  }catch(e){ return false; }
}
async function entrarNoApp(user){
  if(await acessoPendente(user)){
    try{ await db.auth.signOut(); }catch(e){}
    limparSessaoCache();
    mostrarLogin('Seu acesso ainda não foi liberado pelo gestor. Avise-o e tente de novo depois.');
    return;
  }
  mostrarApp(user);
  iniciarApp();
}

async function fazerLogin(){
  const email = el('login-email').value.trim();
  const senha = el('login-senha').value;
  if(!email || !senha){
    el('login-erro').style.color = 'var(--rust)';
    el('login-erro').textContent = 'Preencha e-mail e senha.';
    return;
  }
  const btn = el('btn-login');
  btn.disabled = true;
  const textoOriginal = btn.textContent;
  btn.textContent = 'Entrando...';
  const { data, error } = await db.auth.signInWithPassword({ email, password: senha });
  btn.disabled = false;
  btn.textContent = textoOriginal;
  if(error){
    el('login-erro').style.color = 'var(--rust)';
    el('login-erro').textContent = 'E-mail ou senha incorretos.';
    return;
  }
  await entrarNoApp(data.user);
}

async function fazerLogout(){
  const pend = (typeof falhasDeEnvio !== 'undefined' ? falhasDeEnvio.size : 0) + (typeof debouncesPendentes !== 'undefined' ? debouncesPendentes.size : 0);
  const msg = pend > 0
    ? `⚠ Você tem ${pend} alteração(ões) que ainda NÃO foram enviadas. Se sair agora, elas ficam guardadas neste aparelho e só sobem quando você entrar de novo com sinal. Sair mesmo assim?`
    : 'Sair do BlastHole Manager?';
  if(!(await confirmDialog(msg, pend > 0 ? 'Sair mesmo assim' : 'Sair'))) return;
  await db.auth.signOut();
  limparSessaoCache();
  mostrarLogin();
}

function alternarCadastro(abrir){
  el('login-bloco').style.display = abrir ? 'none' : '';
  el('cadastro-bloco').style.display = abrir ? '' : 'none';
  el('login-titulo').textContent = abrir ? 'Criar conta' : 'Entrar';
  el('cad-msg').textContent = ''; el('login-erro').textContent = '';
  const campo = el(abrir ? 'cad-nome' : 'login-email'); if(campo) campo.focus();
}
let cadastrando = false;
async function criarConta(){
  if(cadastrando) return;
  const nome = el('cad-nome').value.trim().slice(0,80);
  const email = el('cad-email').value.trim();
  const senha = el('cad-senha').value, senha2 = el('cad-senha2').value;
  const msg = el('cad-msg');
  msg.style.color = 'var(--rust)';
  if(!nome || !email || !senha){ msg.textContent = 'Preencha nome, e-mail e senha.'; return; }
  if(!/^\S+@\S+\.\S+$/.test(email)){ msg.textContent = 'E-mail inválido.'; return; }
  if(senha.length < 8){ msg.textContent = 'A senha precisa ter pelo menos 8 caracteres.'; return; }
  if(senha !== senha2){ msg.textContent = 'As senhas não conferem.'; return; }
  if(!navigator.onLine){ msg.textContent = 'Sem internet. Crie a conta quando tiver sinal.'; return; }
  const btn = el('btn-cadastrar'); cadastrando = true; btn.disabled = true;
  const textoOriginal = btn.textContent; btn.textContent = 'Criando...';
  const { data, error } = await db.auth.signUp({ email, password: senha, options: { data: { nome } } });
  cadastrando = false; btn.disabled = false; btn.textContent = textoOriginal;
  if(error){
    const m = (error.message || '').toLowerCase();
    msg.textContent = m.includes('already') || m.includes('registered') ? 'Esse e-mail já tem conta. Use "Entrar".'
      : m.includes('password') ? 'Senha fraca. Use uma senha maior e mais variada.'
      : m.includes('signups not allowed') || m.includes('disabled') ? 'Cadastro desativado. Fale com o gestor.'
      : 'Não foi possível criar a conta. Tente de novo.';
    return;
  }
  // Com sessão aberta (sem confirmação de e-mail), sai: a conta ainda não tem acesso.
  if(data && data.session){ try{ await db.auth.signOut(); }catch(e){} limparSessaoCache(); }
  ['cad-nome','cad-email','cad-senha','cad-senha2'].forEach(id=> el(id).value = '');
  alternarCadastro(false);
  const ok = el('login-erro'); ok.style.color = 'var(--steel, #2f6f9f)';
  ok.textContent = 'Conta criada! Se pedir, confirme o e-mail. Depois, o gestor precisa liberar seu acesso.';
}
el('btn-abrir-cadastro').addEventListener('click', ()=> alternarCadastro(true));
// Vindo da landing page (index.html#criar-conta): já abre o formulário de cadastro.
if(location.hash === '#criar-conta') setTimeout(()=>{ if(el('login-screen').style.display !== 'none') alternarCadastro(true); }, 600);
el('btn-voltar-login').addEventListener('click', ()=> alternarCadastro(false));
el('btn-cadastrar').addEventListener('click', criarConta);
['cad-nome','cad-email','cad-senha','cad-senha2'].forEach(id=>{
  el(id).addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); criarConta(); } });
});
el('btn-login').addEventListener('click', fazerLogin);
['login-email','login-senha'].forEach(id=>{
  el(id).addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); fazerLogin(); } });
});
el('btn-logout').addEventListener('click', fazerLogout);

// Ao carregar a página, confere se já existe uma sessão válida guardada (o próprio
// Supabase persiste o token no localStorage) — se tiver, entra direto sem pedir login
// de novo; se não tiver (ou expirou), mostra a tela de login.
async function verificarSessaoInicial(){
  const cache = lerSessaoCache();
  try{
    const { data } = await db.auth.getSession();
    if(data && data.session){
      await entrarNoApp(data.session.user);
      return;
    }
    // O SDK diz que não tem sessão. Se estiver online, confia nisso — é um
    // "deslogado" de verdade. Se estiver offline e já tinha logado antes nesse
    // aparelho, deixa continuar (pode só ser o token que não conseguiu renovar
    // sem sinal, o que é esperado num turno de horas no subsolo).
    if(navigator.onLine || !cache){
      mostrarLogin();
    }else{
      await entrarNoApp(cache);
    }
  }catch(e){
    // Erro ao consultar a sessão — bem comum sem conexão. Se já logou antes
    // nesse aparelho, deixa trabalhar localmente em vez de travar o turno inteiro.
    if(cache){
      await entrarNoApp(cache);
    }else{
      mostrarLogin();
    }
  }
}

// Reage a mudanças de sessão (login em outra aba, token expirado, logout remoto etc.)
db.auth.onAuthStateChange((evento, session)=>{
  if(evento === 'SIGNED_OUT'){
    // Defesa extra: um SIGNED_OUT disparado sem sinal (renovação de token que falhou
    // por falta de rede, não por logout de verdade) não deve travar quem já estava
    // trabalhando. Só força a tela de login se estiver online ou nunca logou aqui.
    if(navigator.onLine || !lerSessaoCache()){
      mostrarLogin();
    }
  }else if(evento === 'SIGNED_IN' && session){
    entrarNoApp(session.user);
  }
});

verificarSessaoInicial();

document.addEventListener('click', (e)=>{
  const t = e.target && e.target.closest ? e.target.closest('#infografico-semana-ant, #infografico-semana-prox, #infografico-mes-ant, #infografico-mes-prox') : null;
  if(!t) return;
  if(t.id.startsWith('infografico-mes')) mudarMesInfografico(t.id === 'infografico-mes-ant' ? -1 : 1);
  else mudarSemanaInfografico(t.id === 'infografico-semana-ant' ? -1 : 1);
});

// marca que o script chegou até o fim sem erro (conferido no dash.html)

// Ao voltar para a aba/app (ex.: celular desbloqueado depois de um tempo), puxa as
// mudanças das outras equipes, mas só se não houver nada pendente de envio e se o
// usuário não estiver com uma janela de edição aberta.
let ultimoRefreshFoco = Date.now();
document.addEventListener('visibilitychange', async ()=>{
  if(document.visibilityState !== 'visible') return;
  if(!usuarioAtual || !navigator.onLine) return;
  if(Date.now() - ultimoRefreshFoco < 15000) return;
  if(falhasDeEnvio.size > 0 || enviosEmAndamento > 0) return;
  if(document.querySelector('.modal-overlay')) return;
  ultimoRefreshFoco = Date.now();
  try{ await atualizarDoServidor(); }catch(e){}
});

// ---------- Atualização automática ----------
// Além do tempo real do checklist, puxa tudo do servidor de tempos em tempos (realces, equipes,
// produção, papéis...). Só roda com o app visível, com internet, sem nada pendente de envio e
// sem o usuário no meio de uma edição (janela aberta, campo em foco, arrastando).
const INTERVALO_AUTO_MS = 45000, INTERVALO_INICIO_MS = 15000; // na Início confere a cada 15 s
let autoAtualizando = false;
function usuarioEditandoAgora(){
  if(document.querySelector('.modal-overlay')) return true;
  const a = document.activeElement;
  if(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
  if(document.querySelector('.arrastando, .ck-arrastando, body.arrastando-checklist')) return true;
  return false;
}
async function atualizacaoAutomatica(){
  if(autoAtualizando || !usuarioAtual) return;
  if(document.visibilityState !== 'visible' || !navigator.onLine) return;
  if(falhasDeEnvio.size > 0 || debouncesPendentes.size > 0 || enviosEmAndamento > 0) return;
  const naInicio = document.body.dataset.view === 'home';
  if(naInicio ? !!document.querySelector('.modal-overlay') : usuarioEditandoAgora()) return;
  if(Date.now() - ultimoRefreshFoco < (naInicio ? INTERVALO_INICIO_MS - 2000 : INTERVALO_AUTO_MS - 5000)) return;
  autoAtualizando = true;
  try{ ultimoRefreshFoco = Date.now(); await atualizarDoServidor(); }catch(e){}
  finally{ autoAtualizando = false; }
}
setInterval(atualizacaoAutomatica, INTERVALO_INICIO_MS);

// ---------- Tempo real: dois técnicos no mesmo realce ----------
// O Supabase avisa quando alguém marca/desmarca algo no checklist. A tela
// atualiza sozinha e mostra quem fez, sem esperar o toque em "Atualizar".
let canalChecklist = null;
let renderChecklistPendente = false;
function renderHomeSeguro(){ try{ const v = document.getElementById('view-home'); if(v && v.classList.contains('active') && typeof renderHome === 'function') renderHome(); }catch(e){} }
function renderChecklistSeguro(){
  renderHomeSeguro(); // a página Início nunca espera: é só leitura
  if(arrastandoChecklist){ renderChecklistPendente = true; return; }
  // Não recria a lista enquanto a pessoa digita num campo dela (perderia o foco/texto).
  const ativo = document.activeElement;
  if(ativo && ativo.closest && ativo.closest('#checklist-grid') && /^(INPUT|SELECT|TEXTAREA)$/.test(ativo.tagName) && ativo.type !== 'checkbox'){
    renderChecklistPendente = true; return;
  }
  renderChecklistPendente = false;
  renderChecklist();
}
document.addEventListener('pointerup', ()=>{ if(renderChecklistPendente && !arrastandoChecklist) setTimeout(()=>renderChecklistSeguro(), 300); });
document.addEventListener('focusout', ()=>{ if(renderChecklistPendente) setTimeout(()=>{ if(renderChecklistPendente) renderChecklistSeguro(); }, 250); });

function tenhoEdicaoPendente(tabela, id){
  for(const k of debouncesPendentes.keys()) if(k.startsWith(tabela + ':') && k.endsWith(':' + id)) return true;
  for(const f of falhasDeEnvio.values()) if(f.tabela === tabela && f.registro && f.registro.id === id) return true;
  return false;
}
function codigoDoChecklistLeque(id){
  const c = checklistLeques.find(x=>x.id===id);
  return c ? (PREFIXO[c.tipo] || '') + c.numero : '';
}
function aoMudarFuroTempoReal(p){
  try{
    if(p.eventType === 'DELETE'){
      const id = p.old && p.old.id;
      if(id && checklistFuros.some(x=>x.id===id)){ checklistFuros = checklistFuros.filter(x=>x.id!==id); salvarChecklistFurosLocal(); renderChecklistSeguro(); }
      return;
    }
    const row = p.new; if(!row || !row.id) return;
    if(tenhoEdicaoPendente('checklist_furos', row.id)) return;
    const novo = mapChecklistFuro(row);
    const atual = checklistFuros.find(x=>x.id===row.id);
    if(!atual){
      if(checklistLeques.some(c=>c.id===novo.checklistLequeId)){ checklistFuros.push(novo); salvarChecklistFurosLocal(); renderChecklistSeguro(); }
      return;
    }
    const eu = nomeDoUsuario();
    const mudancas = [];
    if(atual.perfilado !== novo.perfilado) mudancas.push({ por: novo.perfiladoPor, txt: novo.perfilado ? 'perfilado' : 'desmarcou perfilado' });
    if(atual.topografado !== novo.topografado) mudancas.push({ por: novo.topografadoPor, txt: novo.topografado ? 'topografado' : 'desmarcou topografado' });
    if((atual.obstruido||'') !== (novo.obstruido||'')) mudancas.push({ por: novo.obstruidoPor, txt: novo.obstruido ? 'obstruído' : 'liberado' });
    const metrDiff = Object.keys(novo).some(k=> JSON.stringify(atual[k]) !== JSON.stringify(novo[k]));
    if(!mudancas.length && !metrDiff) return; // eco da minha própria gravação
    Object.assign(atual, novo);
    salvarChecklistFurosLocal();
    renderChecklistSeguro();
    const dosOutros = mudancas.filter(m=> m.por && m.por !== eu);
    if(dosOutros.length){
      const m = dosOutros[0];
      showToast(`${m.por}: F${atual.numero} de ${codigoDoChecklistLeque(atual.checklistLequeId)} ${m.txt}.`, { erro:false });
    }
  }catch(e){}
}
function aoMudarLequeTempoReal(p){
  try{
    if(p.eventType === 'DELETE'){
      const id = p.old && p.old.id;
      if(id && checklistLeques.some(x=>x.id===id)){ checklistLeques = checklistLeques.filter(x=>x.id!==id); checklistFuros = checklistFuros.filter(f=>f.checklistLequeId!==id); salvarChecklistLocal(); salvarChecklistFurosLocal(); renderChecklistSeguro(); }
      return;
    }
    const row = p.new; if(!row || !row.id) return;
    if(tenhoEdicaoPendente('checklist_leques', row.id)) return;
    const novo = mapChecklistLeque(row);
    const atual = checklistLeques.find(x=>x.id===row.id);
    if(!atual){ checklistLeques.push(novo); salvarChecklistLocal(); renderChecklistSeguro(); return; }
    const mudou = Object.keys(novo).some(k=> JSON.stringify(atual[k]) !== JSON.stringify(novo[k]));
    if(!mudou) return;
    const perfMudou = atual.perfilado !== novo.perfilado;
    Object.assign(atual, novo);
    salvarChecklistLocal();
    renderChecklistSeguro();
    if(perfMudou && novo.perfiladoPor && novo.perfiladoPor !== nomeDoUsuario()) showToast(`${novo.perfiladoPor}: ${(PREFIXO[novo.tipo]||'')}${novo.numero} ${novo.perfilado ? 'perfilado' : 'desmarcado'}.`);
  }catch(e){}
}
// ---------- Comunicados do gestor ----------
// Avisos importantes que o gestor publica para os turnos. Aparecem numa faixa no topo de todas as
// telas (urgentes em vermelho) até vencer a validade, e chegam na hora aos outros aparelhos.
const COMUNICADOS_LOCAL_KEY = 'perfilagem-comunicados-v1';
let comunicados = [];            // { id, projeto, titulo, texto, prioridade, validoAte, criadoPor, ts }
let comunicadoPrioridade = 'normal';
let avisoGestorAberto = false;

function mapComunicado(row){ return { id: row.id, projeto: row.projeto || '', titulo: row.titulo || '', texto: row.texto || '', prioridade: row.prioridade === 'urgente' ? 'urgente' : 'normal', validoAte: row.valido_ate, criadoPor: row.criado_por || '', ts: row.criado_em }; }
function carregarComunicadosLocal(){ try{ comunicados = JSON.parse(localStorage.getItem(COMUNICADOS_LOCAL_KEY) || '[]'); }catch(e){ comunicados = []; } }
function salvarComunicadosLocal(){ try{ localStorage.setItem(COMUNICADOS_LOCAL_KEY, JSON.stringify(comunicados)); }catch(e){} }
carregarComunicadosLocal();

function comunicadoVigente(c){ return new Date(c.validoAte).getTime() > Date.now(); }
// Sem projeto escolhido vê tudo; com projeto, vê os de "todos os projetos" e os dele.
function comunicadoDoEscopo(c){ const p = configApp.projetoAtivo; return !c.projeto || !p || c.projeto === p; }
function comunicadosVigentesNoEscopo(){
  return comunicados.filter(c=> comunicadoVigente(c) && comunicadoDoEscopo(c))
    .sort((a,b)=> (b.prioridade==='urgente') - (a.prioridade==='urgente') || new Date(b.ts) - new Date(a.ts));
}
function textoRestanteComunicado(c){
  const ms = new Date(c.validoAte).getTime() - Date.now();
  if(ms <= 0) return 'encerrado';
  const dias = Math.ceil(ms / 86400000);
  return dias <= 1 ? 'vence em até 1 dia' : `vence em ${dias} dias`;
}
function htmlCartaoComunicado(c, podeApagar){
  const quando = c.ts ? new Date(c.ts).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '';
  return `<article class="com ${c.prioridade==='urgente' ? 'urgente' : ''}">
    <div class="com-topo">${c.prioridade==='urgente' ? '<span class="com-etq u">⚠ URGENTE</span>' : ''}<span class="com-etq">${c.projeto ? escHtml(c.projeto) : 'Todos os projetos'}</span></div>
    <h3>${escHtml(c.titulo)}</h3>
    ${c.texto ? `<p>${escHtml(c.texto)}</p>` : ''}
    <div class="com-meta"><span>${escHtml(c.criadoPor || 'gestor')}${quando ? ' · ' + quando : ''} · ${textoRestanteComunicado(c)}</span>${podeApagar ? `<button type="button" class="com-apagar" onclick="apagarComunicado('${c.id}')" aria-label="apagar comunicado ${escHtml(c.titulo)}">Apagar</button>` : ''}</div>
  </article>`;
}
function renderAvisoGestor(){
  const box = el('aviso-gestor'); if(!box) return;
  const ativos = comunicadosVigentesNoEscopo();
  if(!ativos.length){ box.style.display = 'none'; box.innerHTML = ''; return; }
  const urg = ativos.some(c=>c.prioridade==='urgente');
  box.style.display = 'block';
  box.className = 'aviso-gestor' + (urg ? ' urgente' : '');
  box.innerHTML = `<button type="button" class="aviso-gestor-cab" onclick="alternarAvisoGestor()" aria-expanded="${avisoGestorAberto}">
      <span class="rot">${urg ? '⚠ Urgente' : 'Gestor'}</span><span class="ult">${escHtml(ativos[0].titulo)}</span>
      <span class="mais">${ativos.length > 1 ? '+' + (ativos.length - 1) + ' ' : ''}${avisoGestorAberto ? '▴' : '▾'}</span></button>
    ${avisoGestorAberto ? `<div class="aviso-gestor-corpo">${ativos.map(c=>htmlCartaoComunicado(c, false)).join('')}</div>` : ''}`;
}
function alternarAvisoGestor(){ avisoGestorAberto = !avisoGestorAberto; renderAvisoGestor(); }

function renderComunicados(){
  renderAvisoGestor();
  const lista = el('comunicados-lista'); if(!lista) return;
  const ativos = comunicadosVigentesNoEscopo();
  const enc = comunicados.filter(c=> !comunicadoVigente(c) && comunicadoDoEscopo(c)).sort((a,b)=> new Date(b.validoAte) - new Date(a.validoAte)).slice(0, 10);
  el('comunicados-cont').textContent = ativos.length;
  lista.innerHTML = (ativos.length ? ativos.map(c=>htmlCartaoComunicado(c, true)).join('') : '<div class="hint">Nenhum comunicado em vigor.</div>')
    + (enc.length ? `<details class="com-enc"><summary>Encerrados (${enc.length})</summary>${enc.map(c=>htmlCartaoComunicado(c, true)).join('')}</details>` : '');
  const sel = el('com-projeto');
  if(sel){
    const atual = sel.value;
    sel.innerHTML = '<option value="">Todos os projetos</option>' + projetos.map(p=>`<option value="${escHtml(p.nome)}">${escHtml(p.nome)}</option>`).join('');
    sel.value = atual && projetos.some(p=>p.nome===atual) ? atual : (configApp.projetoAtivo || '');
  }
}
function definirPrioridadeComunicado(v){
  comunicadoPrioridade = v === 'urgente' ? 'urgente' : 'normal';
  document.querySelectorAll('#com-prioridade button').forEach(b=> b.setAttribute('aria-pressed', String(b.dataset.p === comunicadoPrioridade)));
}
function publicarComunicado(){
  const titulo = el('com-titulo').value.trim(), texto = el('com-texto').value.trim();
  if(!titulo){ showToast('Escreva um título para o comunicado.', { erro:false }); el('com-titulo').focus(); return; }
  const dias = Math.min(60, Math.max(1, parseInt(el('com-dias').value, 10) || 7));
  const c = { id: uuidv4(), projeto: el('com-projeto').value || '', titulo, texto, prioridade: comunicadoPrioridade,
    validoAte: new Date(Date.now() + dias * 86400000).toISOString(), criadoPor: nomeDoUsuario(), ts: new Date().toISOString() };
  comunicados.push(c);
  salvarComunicadosLocal();
  enfileirar('comunicados', 'insert', { id: c.id, projeto: c.projeto, titulo: c.titulo, texto: c.texto, prioridade: c.prioridade, valido_ate: c.validoAte, criado_por: c.criadoPor });
  el('com-titulo').value = ''; el('com-texto').value = '';
  definirPrioridadeComunicado('normal');
  avisoGestorAberto = true;
  renderComunicados();
  showToast('Comunicado publicado para os turnos.');
}
function apagarComunicado(id){
  const c = comunicados.find(x=>x.id===id); if(!c) return;
  comunicados = comunicados.filter(x=>x.id!==id);
  salvarComunicadosLocal();
  enfileirar('comunicados', 'delete', { id });
  renderComunicados();
  showToast('Comunicado apagado.', { acaoLabel:'Desfazer', onAcao: ()=>{
    comunicados.push(c); salvarComunicadosLocal();
    enfileirar('comunicados', 'insert', { id: c.id, projeto: c.projeto, titulo: c.titulo, texto: c.texto, prioridade: c.prioridade, valido_ate: c.validoAte, criado_por: c.criadoPor });
    renderComunicados();
  }});
}
function aoMudarComunicadoTempoReal(p){
  try{
    if(p.eventType === 'DELETE'){
      const id = p.old && p.old.id;
      if(id && comunicados.some(x=>x.id===id)){ comunicados = comunicados.filter(x=>x.id!==id); salvarComunicadosLocal(); renderComunicados(); }
      return;
    }
    const row = p.new; if(!row || !row.id) return;
    const novo = mapComunicado(row);
    const i = comunicados.findIndex(x=>x.id===row.id);
    if(i >= 0) comunicados[i] = novo; else comunicados.push(novo);
    salvarComunicadosLocal();
    renderComunicados();
    if(i < 0 && novo.criadoPor !== nomeDoUsuario() && comunicadoVigente(novo) && comunicadoDoEscopo(novo)){
      showToast(`${novo.prioridade==='urgente' ? '⚠ URGENTE: ' : 'Comunicado: '}${novo.titulo}`, { erro:false });
    }
  }catch(e){}
}

function agendarAtualizacaoRT(){ clearTimeout(window.__tOutrasRT); window.__tOutrasRT = setTimeout(()=>{ ultimoRefreshFoco = 0; atualizacaoAutomatica(); }, 3000); }
function iniciarTempoReal(){
  if(canalChecklist || typeof db.channel !== 'function') return;
  try{
    canalChecklist = db.channel('checklist-tempo-real')
      .on('postgres_changes', { event:'*', schema:'public', table:'checklist_furos' }, aoMudarFuroTempoReal)
      .on('postgres_changes', { event:'*', schema:'public', table:'checklist_leques' }, aoMudarLequeTempoReal)
      .on('postgres_changes', { event:'*', schema:'public', table:'comunicados' }, aoMudarComunicadoTempoReal)
      .on('postgres_changes', { event:'*', schema:'public', table:'equipes' }, agendarAtualizacaoRT)
      .on('postgres_changes', { event:'*', schema:'public', table:'produtividade_lancamentos' }, agendarAtualizacaoRT)
      .on('postgres_changes', { event:'*', schema:'public', table:'projetos' }, agendarAtualizacaoRT)
      .on('postgres_changes', { event:'*', schema:'public', table:'leques' }, agendarAtualizacaoRT)
      .on('postgres_changes', { event:'*', schema:'public', table:'furos' }, agendarAtualizacaoRT)
      .on('postgres_changes', { event:'*', schema:'public', table:'aneis' }, ()=>{ clearTimeout(window.__tAneisRT); window.__tAneisRT = setTimeout(()=>{ ultimoRefreshFoco = 0; atualizacaoAutomatica(); }, 1200); })
      .subscribe(status=>{
        // conexão caiu (túnel, sinal fraco): refaz o canal e puxa o que ficou para trás
        if(status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED'){
          pararTempoReal(); setTimeout(()=>{ if(usuarioAtual){ iniciarTempoReal(); ultimoRefreshFoco = 0; atualizacaoAutomatica(); } }, 5000);
        }
      });
  }catch(e){ canalChecklist = null; }
}
function pararTempoReal(){
  try{ if(canalChecklist && typeof db.removeChannel === 'function') db.removeChannel(canalChecklist); }catch(e){}
  canalChecklist = null;
}

window.__appCarregado = true;



/* ================= Fila offline visível ================= */
function descreverItemFila(it){
  const r = it.registro || {};
  const nome = NOME_TABELA_FILA[it.tabela] || it.tabela;
  const acao = { insert:'novo', update:'alterado', delete:'removido', upsert:'salvo' }[it.acao] || it.acao;
  let det = '';
  if(it.tabela === 'checklist_furos'){
    const f = checklistFuros.find(x=>x.id===r.id);
    const c = f && checklistLeques.find(x=>x.id===f.checklistLequeId);
    const campos = [];
    if('perfilado' in r) campos.push(r.perfilado ? 'perfilado' : 'perfilado desmarcado');
    if('topografado' in r) campos.push(r.topografado ? 'topografado' : 'topografado desmarcado');
    if('obstruido' in r) campos.push(r.obstruido ? 'obstruído' : 'liberado');
    det = [f ? `${c ? PREFIXO[c.tipo] + c.numero + ' · ' : ''}F${f.numero}` : '', campos.join(', ')].filter(Boolean).join(' — ');
  }else if(it.tabela === 'checklist_leques'){
    const c = checklistLeques.find(x=>x.id===r.id);
    det = [c ? PREFIXO[c.tipo] + c.numero : '', ('perfilado' in r) ? (r.perfilado ? 'perfilado' : 'desmarcado') : ('observacao' in r ? 'observação' : '')].filter(Boolean).join(' — ');
  }
  return { nome, acao, det, desde: it.desde };
}
function abrirFilaOffline(){
  const root = el('modal-root'); if(!root) return;
  const itens = itensDaFila();
  const falhas = falhasDeEnvio.size;
  const linhas = itens.map(it=>{
    const d = descreverItemFila(it);
    return `<li><b>${escHtml(d.nome)}</b> <small>(${escHtml(d.acao)})</small>${d.det ? `<div>${escHtml(d.det)}</div>` : ''}${it.motivo && !ehErroDeRede(it.motivo) && !/guardado no aparelho/i.test(it.motivo) ? `<div class="fila-motivo">⚠ ${escHtml(motivoLegivel(it.motivo))}</div>` : ''}<small>${d.desde ? 'parado ' + tempoRelativo(d.desde) : 'enviando agora'}</small>${it.motivo && !ehErroDeRede(it.motivo) && !/guardado no aparelho/i.test(it.motivo) ? ` <button type="button" class="ghost fila-descartar" data-chave="${escHtml(it.chave)}">Descartar</button>` : ''}</li>`;
  }).join('');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box modal-box-larga">
    <h3 style="margin:0 0 6px">${itens.length ? `${itens.length} alteração(ões) ainda não enviadas` : 'Tudo salvo ✓'}</h3>
    <p class="hint" style="margin:0 0 10px">${itens.length ? 'Estão guardadas neste aparelho e sobem sozinhas quando houver sinal. Não feche o navegador limpando os dados antes disso.' : 'Nada pendente: o gestor e o próximo turno já veem o que você marcou.'}</p>
    ${itens.length ? `<ul class="fila-lista">${linhas}</ul>` : ''}
    <div class="modal-actions"><button class="ghost" id="fila-fechar">Fechar</button>${falhas ? '<button id="fila-tentar">Tentar agora</button>' : ''}</div></div></div>`;
  el('fila-fechar').onclick = ()=>{ root.innerHTML = ''; };
  root.querySelectorAll('.fila-descartar').forEach(b=> b.onclick = async ()=>{
    if(!(await confirmDialog('Descartar esta alteração? Ela não será enviada ao servidor.', 'Descartar'))) return;
    falhasDeEnvio.delete(b.dataset.chave); persistirFila(); atualizarIndicadorSalvamento(); abrirFilaOffline();
    try{ atualizarDoServidor(); }catch(e){}
  });
  const t = el('fila-tentar');
  if(t) t.onclick = async ()=>{ t.disabled = true; t.textContent = 'Enviando...'; await reenviarFalhas(); abrirFilaOffline(); };
}
(function(){
  const pill = document.getElementById('status-salvamento');
  if(pill){ pill.setAttribute('role','button'); pill.tabIndex = 0; pill.addEventListener('click', abrirFilaOffline); pill.addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); abrirFilaOffline(); } }); }
  const btn = document.getElementById('btn-ver-fila');
  if(btn) btn.addEventListener('click', abrirFilaOffline);
  window.addEventListener('beforeunload', e=>{ if(falhasDeEnvio.size > 0){ e.preventDefault(); e.returnValue = ''; } });
})();

/* ================= Tutorial do primeiro uso ================= */
const TUTORIAL_KEY = 'perfilagem-tutorial-v1';
function tutorialJaVisto(){ try{ return localStorage.getItem(TUTORIAL_KEY) === '1'; }catch(e){ return true; } }
const PASSOS_TECNICO = [
  { icone:'✅', titulo:'1. Marcar furos', texto:'No <b>Checklist</b>, abra o leque e toque na célula do furo: <b>Perf.</b> (perfilado), <b>Topo</b> (topografado) ou <b>Obstr.</b>. Marcou errado? Toque em <b>Desfazer</b> no aviso que aparece embaixo.' },
  { icone:'⚡', titulo:'2. Vários furos de uma vez', texto:'No leque, toque em <b>Marcar faixa de furos</b>: escolha “do F03 até o F08” e confirme. Furos já marcados e obstruídos ficam de fora, e dá para desfazer.' },
  { icone:'👷', titulo:'3. Sua equipe é automática', texto:'O app já sabe a sua equipe: cada marcação sai no seu nome e na sua equipe. <b>Só quem marcou (ou a mesma equipe) pode desmarcar.</b> Leque concluído fica travado; só o gestor reabre.' },
  { icone:'📝', titulo:'4. Anotar e obstruir', texto:'Toque no <b>✎</b> do furo para anotar algo (rocha solta, acesso). Furo obstruído conta como resolvido e a nota vai no relatório do WhatsApp.' },
  { icone:'📶', titulo:'5. Sem sinal', texto:'Sem internet, continue marcando: tudo fica guardado no aparelho e sobe sozinho. Toque no aviso <b>salvo / sem salvar</b> para ver o que falta. Antes de trocar de turno, suba até um ponto com sinal.' }
];
const PASSOS_GESTOR = [
  { icone:'📍', titulo:'1. Realce e leques', texto:'Só o gestor cria <b>realces</b> e <b>leques</b>. Na aba <b>Realce</b> crie o realce; no <b>Checklist</b>, “Adicionar leques” com os números e furos. Os técnicos só marcam.' },
  { icone:'📊', titulo:'2. Painel por projeto', texto:'Em <b>Mais → Painel</b>: avanço de cada realce, <b>leques parados</b> há mais de 4 h com os furos que faltam e a produção por equipe. Dá para enviar tudo no WhatsApp.' },
  { icone:'👥', titulo:'3. Equipes e papéis', texto:'Em <b>Gerenciar equipes</b> você trava cada usuário numa equipe (as marcações saem sozinhas com ela) e define quem é <b>gestor</b> ou <b>técnico</b>. Corrija a equipe de um furo antigo pelos seletores do furo.' },
  { icone:'🕘', titulo:'4. Histórico e reabrir', texto:'No leque, <b>🕘 Histórico</b> mostra quem marcou, desmarcou ou removeu cada coisa. Leque concluído só você reabre. No relatório, a seção <b>Em andamento</b> mostra os furos que faltam.' },
  { icone:'📶', titulo:'5. Atualização automática', texto:'O app puxa as mudanças da equipe a cada 45 s sem você clicar. Sem sinal, as marcações ficam guardadas e sobem sozinhas quando voltar.' }
];
function passosTutorial(){ return (typeof ehGestor === 'function' && ehGestor()) ? PASSOS_GESTOR : PASSOS_TECNICO; }
const TUTORIAL_PASSOS = { get length(){ return passosTutorial().length; }, map(f){ return passosTutorial().map(f); }, [Symbol.iterator](){ return passosTutorial()[Symbol.iterator](); } };
function fecharTutorial(){ try{ localStorage.setItem(TUTORIAL_KEY, '1'); }catch(e){} const r = el('modal-root'); if(r) r.innerHTML = ''; }
function abrirTutorial(i){
  const root = el('modal-root'); if(!root) return;
  const p = passosTutorial()[i]; const ultimo = i === TUTORIAL_PASSOS.length - 1;
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box modal-box-larga tutorial-box">
    <div class="tut-icone" aria-hidden="true">${p.icone}</div><h3 style="margin:0 0 8px">${p.titulo}</h3><p>${p.texto}</p>
    <div class="tut-pontos" aria-hidden="true">${TUTORIAL_PASSOS.map((_,k)=>`<i class="${k===i?'on':''}"></i>`).join('')}</div>
    <div class="modal-actions"><button class="ghost" id="tut-pular">${ultimo ? 'Fechar' : 'Pular'}</button>${i>0 ? '<button class="ghost" id="tut-ant">Voltar</button>' : ''}${ultimo ? '' : '<button id="tut-prox">Próximo</button>'}</div></div></div>`;
  el('tut-pular').onclick = fecharTutorial;
  if(i>0) el('tut-ant').onclick = ()=> abrirTutorial(i-1);
  if(!ultimo) el('tut-prox').onclick = ()=> abrirTutorial(i+1);
}


/* ================= Esqueletos de carregamento ================= */
function htmlEsqueleto(n){
  return Array.from({length:n}, ()=> `<div class="esqueleto-card" aria-hidden="true"><i class="esq-linha l1"></i><i class="esq-linha l2"></i><i class="esq-linha l3"></i></div>`).join('');
}
function mostrarEsqueletos(on){
  document.body.classList.toggle('carregando-dados', on);
  ['lista','checklist-grid'].forEach(id=>{
    const c = el(id); if(!c) return;
    if(on && !c.children.length) c.innerHTML = htmlEsqueleto(3);
    if(!on) c.querySelectorAll('.esqueleto-card').forEach(n=> n.remove());
  });
}
(function(){
  const original = atualizarDoServidor;
  atualizarDoServidor = async function(){
    const semDados = !aneis.length && !checklistLeques.length && !leques.length;
    if(semDados && navigator.onLine) mostrarEsqueletos(true);
    try{ return await original.apply(this, arguments); }
    finally{ if(document.body.classList.contains('carregando-dados')){ mostrarEsqueletos(false); try{ renderAll(); }catch(e){} } }
  };
})();

/* ================= Puxar para atualizar ================= */
(function(){
  const LIMITE = 90;
  let y0 = null, dy = 0, ativo = false;
  const ind = document.createElement('div');
  ind.id = 'ptr'; ind.setAttribute('aria-hidden','true');
  ind.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>';
  document.body.appendChild(ind);
  const mover = v => { ind.style.transform = `translate(-50%, ${v - 56}px) rotate(${v * 3}deg)`; ind.style.opacity = Math.min(1, v / LIMITE); ind.classList.toggle('pronto', v >= LIMITE); };
  document.addEventListener('touchstart', e=>{
    y0 = null; dy = 0; ativo = false;
    if(window.scrollY > 0 || !usuarioAtual || document.querySelector('.modal-overlay') || (typeof arrastandoChecklist !== 'undefined' && arrastandoChecklist)) return;
    if(e.target.closest && e.target.closest('.tabela-wrap, input, select, textarea, .ck-arrastar, .tabbar')) return;
    y0 = e.touches[0].clientY;
  }, { passive:true });
  document.addEventListener('touchmove', e=>{
    if(y0 === null) return;
    dy = e.touches[0].clientY - y0;
    if(dy <= 0 || window.scrollY > 0){ if(ativo){ ativo = false; ind.style.opacity = 0; } return; }
    ativo = true; ind.classList.remove('girando'); mover(Math.min(dy * 0.55, 120));
  }, { passive:true });
  document.addEventListener('touchend', async ()=>{
    if(!ativo){ y0 = null; return; }
    const ok = Math.min(dy * 0.55, 120) >= LIMITE;
    y0 = null; ativo = false;
    if(!ok){ ind.style.opacity = 0; return; }
    ind.classList.add('girando'); ind.style.transform = 'translate(-50%, 16px)'; ind.style.opacity = 1; vibrarCurto(15);
    try{ await sincronizarDoServidor(); }catch(e){}
    ind.classList.remove('girando'); ind.style.opacity = 0;
  });
})();

(function(){
  const b = document.getElementById('btn-ver-senha'), i = document.getElementById('login-senha');
  if(!b || !i) return;
  b.addEventListener('click', ()=>{ const ver = i.type === 'password'; i.type = ver ? 'text' : 'password'; b.textContent = ver ? 'Ocultar' : 'Mostrar'; b.setAttribute('aria-pressed', ver); b.setAttribute('aria-label', ver ? 'ocultar senha' : 'mostrar senha'); i.focus(); });
})();


/* ================= Componentes: Esc fecha janelas, dicas (?) em janelinha, toque com ondinha ================= */
document.addEventListener('keydown', e=>{
  if(e.key !== 'Escape') return;
  const ov = document.querySelector('.modal-overlay'); if(!ov) return;
  const c = ov.querySelector('#modal-cancelar, #fila-fechar, #tut-pular, .modal-fechar, button.ghost');
  if(c){ e.preventDefault(); c.click(); }
});

// "?" abre uma janelinha curta no lugar de expandir o texto no meio do formulário.
document.addEventListener('click', e=>{
  const sum = e.target.closest && e.target.closest('.ajuda > summary');
  if(!sum) return;
  e.preventDefault();
  const det = sum.parentElement, hint = det.querySelector('.hint');
  const root = el('modal-root'); if(!root || !hint) return;
  const titulo = (det.closest('.view-card, .panel') && (det.closest('.view-card, .panel').querySelector('.view-card-label, h2') || {}).textContent) || 'Ajuda';
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box modal-ajuda" role="dialog" aria-modal="true">
    <div class="modal-ico" aria-hidden="true">?</div><h3>${escHtml(String(titulo).trim().replace(/\s+/g,' ').slice(0,60))}</h3>
    <div class="modal-ajuda-txt">${hint.innerHTML}</div>
    <div class="modal-actions"><button class="steel modal-fechar" id="ajuda-ok">Entendi</button></div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; };
  el('ajuda-ok').onclick = fechar; el('ajuda-ok').focus();
  el('modal-overlay').addEventListener('click', ev=>{ if(ev.target.id === 'modal-overlay') fechar(); });
});

// Ondinha no toque: confirma que o dedo (de luva) acertou.
document.addEventListener('pointerdown', e=>{
  if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const alvo = e.target.closest && e.target.closest('button:not(.tab-item):not(.ck-furo-num):not(.ck-arrastar):not(:disabled), .ck-chip, .ck-cab, .sit-botoes button, .menu-mais button');
  if(!alvo || alvo.closest('.tabbar')) return;
  const r = alvo.getBoundingClientRect();
  if(r.width > 520 || r.height > 140) return; // não em cartões enormes
  const pos = getComputedStyle(alvo).position;
  const marcou = pos === 'static';
  if(marcou) alvo.style.position = 'relative';
  const antes = alvo.style.overflow; alvo.style.overflow = 'hidden';
  const d = Math.max(r.width, r.height) * 2;
  const o = document.createElement('span'); o.className = 'ondinha';
  o.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d/2}px;top:${e.clientY - r.top - d/2}px`;
  alvo.appendChild(o);
  setTimeout(()=>{ o.remove(); alvo.style.overflow = antes; if(marcou) alvo.style.position = ''; }, 520);
}, { passive:true });


/* ================= Mapa do realce e atividade recente (aba Checklist) ================= */
function renderMapaRealce(){
  const box = el('ck-mapa'); if(!box) return;
  const itens = checklistDoAnelAtivo();
  const ord = [...itens].sort((a,b)=> (PREFIXO[a.tipo]+a.numero).localeCompare(PREFIXO[b.tipo]+b.numero, undefined, {numeric:true}));
  let tot = 0, ok = 0;
  box.innerHTML = ord.length ? ord.map(c=>{
    const fl = checklistFurosDoLeque(c.id).slice().sort((a,b)=> String(a.numero).localeCompare(String(b.numero), undefined, {numeric:true}));
    const cel = fl.map(f=>{
      tot++;
      const cl = f.obstruido ? 'm-obs' : (f.perfilado && f.topografado) ? (ok++, 'm-ok') : f.perfilado ? 'm-perf' : f.topografado ? 'm-topo' : 'm-nada';
      const rot = f.obstruido ? 'obstruído' : f.perfilado && f.topografado ? 'perfilado e topografado' : f.perfilado ? 'só perfilado' : f.topografado ? 'só topografado' : 'pendente';
      return `<i class="${cl}" title="F${escHtml(f.numero)} — ${rot}"></i>`;
    }).join('');
    return `<button type="button" class="mapa-linha" onclick="irParaFuroBuscado('${PREFIXO[c.tipo]}${c.numero}')"><b>${PREFIXO[c.tipo]}${escHtml(c.numero)}</b><span class="mapa-cels">${cel || '<em>sem furos</em>'}</span></button>`;
  }).join('') : '<div class="hint">Nenhum leque neste realce ainda.</div>';
  const r = el('ck-mapa-resumo'); if(r) r.textContent = tot ? `${ok}/${tot} completos` : '';
}
function renderAtividadeRecente(){
  const box = el('ck-ativ'); if(!box) return;
  const ids = new Set(checklistDoAnelAtivo().map(c=>c.id));
  const ev = [];
  checklistFuros.forEach(f=>{
    if(!ids.has(f.checklistLequeId)) return;
    const c = checklistLeques.find(x=>x.id===f.checklistLequeId); const cod = c ? PREFIXO[c.tipo]+c.numero : '';
    if(f.perfilado && f.perfiladoEm) ev.push({ t:f.perfiladoEm, txt:`${cod} F${f.numero} perfilado`, por:f.perfiladoPor, k:'perf' });
    if(f.topografado && f.topografadoEm) ev.push({ t:f.topografadoEm, txt:`${cod} F${f.numero} topografado`, por:f.topografadoPor, k:'topo' });
  });
  ev.sort((a,b)=> new Date(b.t) - new Date(a.t));
  const rec = ev.slice(0, 15);
  const r = el('ck-ativ-resumo'); if(r) r.textContent = ev.length ? `${ev.length}` : '';
  box.innerHTML = rec.length ? rec.map(e=>`<div class="ativ-linha ${e.k}"><span class="ativ-hora">${tempoRelativo(new Date(e.t).getTime())}</span><span class="ativ-txt">${escHtml(e.txt)}</span>${e.por ? `<span class="ativ-por">${escHtml(e.por)}</span>` : ''}</div>`).join('') : '<div class="hint">Nenhuma marcação ainda neste realce.</div>';
}
(function(){
  aoRenderizarChecklist(()=>{ renderMapaRealce(); renderAtividadeRecente(); });
})();


/* ================= Usuários travados em equipes ================= */
const USUARIOS_KEY = 'perfilagem-usuarios-v1';
let usuariosEmpresa = []; // { id, email, nome, equipeId }
try{ usuariosEmpresa = JSON.parse(localStorage.getItem(USUARIOS_KEY) || '[]') || []; }catch(e){ usuariosEmpresa = []; }
function minhaEquipeId(){
  if(!usuarioAtual) return null;
  const u = usuariosEmpresa.find(x=>x.id === usuarioAtual.id);
  if(!u || !u.equipeId) return null;
  // se as equipes já carregaram e esta não existe mais, não carimba
  if(equipes.length && !equipes.some(e=>e.id === u.equipeId)) return null;
  return u.equipeId;
}
// Equipe a quem as marcações do checklist são atribuídas: a escolhida no checklist (neste aparelho) ou, sem escolha, a equipe fixa do usuário.
const EQUIPE_MARCAR_KEY = 'perfilagem-equipe-marcar-v1';
function equipeEscolhidaParaMarcar(){
  try{
    const id = localStorage.getItem(EQUIPE_MARCAR_KEY) || '';
    if(id && typeof equipes !== 'undefined' && equipes.some(e=>e.id === id)) return id;
  }catch(e){}
  return null;
}
function equipeDeMarcacao(){ return equipeEscolhidaParaMarcar() || minhaEquipeId(); }
function escolherEquipeParaMarcar(id){
  try{ if(id) localStorage.setItem(EQUIPE_MARCAR_KEY, id); else localStorage.removeItem(EQUIPE_MARCAR_KEY); }catch(e){}
  if(typeof showToast === 'function') showToast(id ? 'Marcações deste aparelho vão para: ' + nomeDaEquipeId(id) + '.' : 'Marcações voltam para a sua equipe padrão.', { tipo:'ok' });
  if(typeof renderChecklist === 'function') renderChecklist();
}
async function carregarUsuariosEmpresa(){
  if(!usuarioAtual || !navigator.onLine) return;
  try{
    const { data, error } = await db.rpc('listar_usuarios_empresa');
    if(error || !Array.isArray(data)) return;
    usuariosEmpresa = data.map(r=>({ id: r.id, email: r.email, nome: r.nome || '', equipeId: r.equipe_id || null, papel: r.papel || '' }));
    aplicarPapel();
    try{ localStorage.setItem(USUARIOS_KEY, JSON.stringify(usuariosEmpresa)); }catch(e){}
    if(el('eq-usuarios')) renderUsuariosEquipes();
    renderGestaoUsuarios();
  }catch(e){}
}
// Pedidos de acesso (contas criadas na tela de login, ainda sem empresa) — só o gestor vê.
async function renderSolicitacoesAcesso(box){
  box = box || el('eq-solicitacoes'); if(!box || !ehGestor() || !navigator.onLine) return;
  const { data, error } = await db.rpc('listar_solicitacoes_acesso');
  if(error || !Array.isArray(data) || !data.length){ box.innerHTML = ''; return; }
  box.innerHTML = `<div class="equipe-edit-item"><p style="font-weight:700;margin:0 0 4px">Solicitações de acesso (${data.length})</p>
    <p class="hint" style="margin:0 0 8px">Pessoas que criaram conta e aguardam liberação. Só libere quem você conhece.</p>
    ${data.map(u=>`<div class="field"><label>${escHtml(u.nome || u.email.split('@')[0])} <small>${escHtml(u.email)}</small></label>
      <select class="sol-papel" data-uid="${u.id}" aria-label="papel de ${escHtml(u.email)}"><option value="tecnico">Técnico</option><option value="gestor">Gestor</option></select>
      <button type="button" class="steel sol-liberar" data-uid="${u.id}">Liberar</button>
      <button type="button" class="ghost sol-recusar" data-uid="${u.id}">Recusar</button></div>`).join('')}</div>`;
  box.querySelectorAll('.sol-liberar').forEach(b=> b.addEventListener('click', async ()=>{
    b.disabled = true;
    const papel = box.querySelector(`.sol-papel[data-uid="${b.dataset.uid}"]`).value;
    const { error } = await db.rpc('liberar_usuario', { p_usuario: b.dataset.uid, p_papel: papel });
    if(error){ b.disabled = false; showToast('Não foi possível liberar: ' + error.message, { tipo:'erro' }); return; }
    showToast('Acesso liberado.', { tipo:'ok' });
    carregarUsuariosEmpresa(); renderSolicitacoesAcesso(box);
  }));
  box.querySelectorAll('.sol-recusar').forEach(b=> b.addEventListener('click', async ()=>{
    if(!(await confirmDialog('Recusar e apagar esta solicitação? A conta será excluída.', 'Recusar'))) return;
    b.disabled = true;
    const { error } = await db.rpc('recusar_solicitacao', { p_usuario: b.dataset.uid });
    if(error){ b.disabled = false; showToast('Não foi possível recusar: ' + error.message, { tipo:'erro' }); return; }
    showToast('Solicitação recusada.', { tipo:'ok' });
    renderSolicitacoesAcesso(box);
  }));
}
// Cartão "Gestão de usuários" na aba Config (só gestor): pedidos de acesso + papel de cada usuário.
function renderGestaoUsuarios(){
  const card = el('card-gestao-usuarios'), box = el('gestao-usuarios'); if(!card || !box) return;
  card.hidden = !ehGestor();
  if(!ehGestor()) return;
  if(!document.getElementById('gestao-solicitacoes')){
    box.innerHTML = '<div id="gestao-solicitacoes"></div><div id="gestao-lista"></div>';
  }
  renderSolicitacoesAcesso(el('gestao-solicitacoes'));
  el('gestao-lista').innerHTML = usuariosEmpresa.length ? `<p style="font-weight:700;margin:12px 0 6px">Usuários com acesso</p>` + usuariosEmpresa.map(u=>`<div class="field"><label>${escHtml(u.nome || u.email.split('@')[0])} <small>${escHtml(u.email)}</small></label>
      <select class="gu-papel" data-uid="${u.id}" aria-label="papel de ${escHtml(u.email)}"><option value="tecnico" ${u.papel!=='gestor'?'selected':''}>Técnico</option><option value="gestor" ${u.papel==='gestor'?'selected':''}>Gestor</option></select></div>`).join('') : '';
  box.querySelectorAll('.gu-papel').forEach(sel=> sel.addEventListener('change', async ()=>{
    if(!navigator.onLine){ showToast('Sem sinal: mudar o papel precisa de internet.', { tipo:'aviso' }); renderGestaoUsuarios(); return; }
    sel.disabled = true;
    const { error } = await db.rpc('definir_papel_usuario', { p_usuario: sel.dataset.uid, p_papel: sel.value });
    sel.disabled = false;
    if(error){ showToast('Não foi possível mudar o papel: ' + error.message, { tipo:'erro' }); renderGestaoUsuarios(); return; }
    const u = usuariosEmpresa.find(x=>x.id === sel.dataset.uid); if(u) u.papel = sel.value;
    try{ localStorage.setItem(USUARIOS_KEY, JSON.stringify(usuariosEmpresa)); }catch(e){}
    aplicarPapel();
    showToast(sel.value === 'gestor' ? 'Agora é gestor.' : 'Agora é técnico.', { tipo:'ok' });
  }));
}
function renderUsuariosEquipes(){
  const box = el('eq-usuarios'); if(!box) return;
  if(!usuariosEmpresa.length){ box.innerHTML = ''; carregarUsuariosEmpresa(); return; }
  const opcoes = id => '<option value="">Sem equipe</option>' + equipes.slice().sort((a,b)=> a.nome.localeCompare(b.nome,'pt-BR')).map(e=>`<option value="${e.id}" ${e.id===id?'selected':''}>${escHtml(e.nome)}${e.projeto ? ' · ' + escHtml(e.projeto) : ''}</option>`).join('');
  box.innerHTML = `<div id="eq-solicitacoes"></div><div class="equipe-edit-item"><p style="font-weight:700;margin:0 0 4px">Usuários nas equipes</p>
    <p class="hint" style="margin:0 0 8px">Quem está vinculado marca perfilado/topografado e a equipe entra sozinha. Ao vincular, marcações antigas dessa pessoa sem equipe são preenchidas.</p>
    ${usuariosEmpresa.map(u=>`<div class="field"><label>${escHtml(u.nome || u.email.split('@')[0])} <small>${escHtml(u.email)}</small></label><select class="eq-usuario" data-uid="${u.id}">${opcoes(u.equipeId)}</select>
      <select class="eq-papel" data-uid="${u.id}" aria-label="papel de ${escHtml(u.email)}"><option value="tecnico" ${u.papel!=='gestor'?'selected':''}>Técnico</option><option value="gestor" ${u.papel==='gestor'?'selected':''}>Gestor</option></select></div>`).join('')}</div>`;
  renderSolicitacoesAcesso();
  box.querySelectorAll('.eq-papel').forEach(sel=> sel.addEventListener('change', async ()=>{
    if(!navigator.onLine){ showToast('Sem sinal: mudar o papel precisa de internet.', { tipo:'aviso' }); renderUsuariosEquipes(); return; }
    sel.disabled = true;
    const { error } = await db.rpc('definir_papel_usuario', { p_usuario: sel.dataset.uid, p_papel: sel.value });
    sel.disabled = false;
    if(error){ showToast('Não foi possível mudar o papel: ' + error.message, { tipo:'erro' }); renderUsuariosEquipes(); return; }
    const u = usuariosEmpresa.find(x=>x.id === sel.dataset.uid); if(u) u.papel = sel.value;
    try{ localStorage.setItem(USUARIOS_KEY, JSON.stringify(usuariosEmpresa)); }catch(e){}
    aplicarPapel();
    showToast(sel.value === 'gestor' ? 'Agora é gestor.' : 'Agora é técnico.', { tipo:'ok' });
  }));
  box.querySelectorAll('.eq-usuario').forEach(sel=> sel.addEventListener('change', async ()=>{
    if(!navigator.onLine){ showToast('Sem sinal: vincular usuário precisa de internet.', { tipo:'aviso' }); renderUsuariosEquipes(); return; }
    sel.disabled = true;
    const { data, error } = await db.rpc('definir_equipe_usuario', { p_usuario: sel.dataset.uid, p_equipe: sel.value || null });
    sel.disabled = false;
    if(error){ showToast('Não foi possível vincular: ' + error.message, { tipo:'erro' }); renderUsuariosEquipes(); return; }
    const u = usuariosEmpresa.find(x=>x.id === sel.dataset.uid); if(u) u.equipeId = sel.value || null;
    try{ localStorage.setItem(USUARIOS_KEY, JSON.stringify(usuariosEmpresa)); }catch(e){}
    showToast(data > 0 ? `Vinculado. ${data} marcação(ões) antiga(s) atribuída(s) à equipe.` : 'Vinculado.', { tipo:'ok' });
    if(data > 0 && typeof atualizarDoServidor === 'function') atualizarDoServidor();
  }));
}
(function(){
  const orig = atualizarDoServidor;
  atualizarDoServidor = async function(){ const r = await orig.apply(this, arguments); carregarUsuariosEmpresa(); return r; };
  window.addEventListener('load', ()=> setTimeout(carregarUsuariosEmpresa, 1500));
})();

// Se o leque inteiro foi perfilado (ou topografado) por uma só equipe, grava essa equipe no leque.
function completarEquipeDoLeque(lequeId){
  const c = checklistLeques.find(x=>x.id === lequeId); if(!c) return;
  const fl = checklistFurosDoLeque(c.id).filter(f=>!f.obstruido);
  if(!fl.length) return;
  const campos = [
    { feito:'perfilado', efetiva:equipePerfEfetivaId, chave:'equipePerfId', col:'equipe_perfilagem_id' },
    { feito:'topografado', efetiva:equipeTopoEfetivaId, chave:'equipeTopoId', col:'equipe_topografia_id' }
  ];
  campos.forEach(k=>{
    if(c[k.chave]) return; // respeita equipe já definida no leque
    if(!fl.every(f=>f[k.feito])) return;
    const ids = new Set(fl.map(f=>k.efetiva(f)));
    if(ids.size !== 1) return;
    const id = [...ids][0]; if(!id) return;
    c[k.chave] = id;
    enfileirar('checklist_leques', 'update', { id: c.id, [k.col]: id });
    if(typeof salvarChecklistLocal === 'function') salvarChecklistLocal();
    renderChecklist();
  });
}

/* ================= Papéis: gestor e técnico ================= */
// Enquanto o servidor não informar o papel (função antiga, sem sinal e sem cache), ninguém fica travado.
function papelAtual(){
  if(!usuarioAtual) return 'gestor';
  const u = usuariosEmpresa.find(x=>x.id === usuarioAtual.id);
  return u && u.papel ? u.papel : 'gestor';
}
function ehGestor(){ return papelAtual() !== 'tecnico'; }
function exigirGestor(acao){
  if(ehGestor()) return true;
  showToast(`Só o gestor pode ${acao}.`, { tipo:'aviso' });
  return false;
}
function rotuloPapel(){
  if(!usuarioAtual) return '';
  const u = usuariosEmpresa.find(x=>x.id === usuarioAtual.id);
  return u && u.papel ? (u.papel === 'gestor' ? 'Gestor' : 'Técnico') : 'papel ainda não definido';
}
function aplicarPapel(){
  document.body.dataset.papel = ehGestor() ? 'gestor' : 'tecnico';
  const lab = el('usuario-logado-label');
  if(lab && usuarioAtual){
    const eq = (typeof minhaEquipeId === 'function' && minhaEquipeId()) ? nomeDaEquipeId(minhaEquipeId()) : '';
    lab.textContent = `logado: ${usuarioAtual.nome || usuarioAtual.email} · ${rotuloPapel()}${eq ? ' · ' + eq : ''}`;
  }
  const campo = el('tecnico-papel');
  if(campo) campo.value = rotuloPapel() + (minhaEquipeId() ? ' · ' + nomeDaEquipeId(minhaEquipeId()) : '');
}
window.addEventListener('load', ()=> setTimeout(aplicarPapel, 300));


/* ================= Dica do dia (uma por vez, some quando o usuário diz "Entendi") ================= */
const DICAS_KEY = 'perfilagem-dicas-vistas-v1';
const DICAS = [
  { id:'faixa', para:'todos', texto:'<b>Dica:</b> no leque, “Marcar faixa de furos” marca do F03 ao F08 de uma vez.' },
  { id:'desfazer', para:'todos', texto:'<b>Dica:</b> marcou errado? Toque em <b>Desfazer</b> no aviso que aparece embaixo, logo depois de marcar.' },
  { id:'nota', para:'todos', texto:'<b>Dica:</b> toque no ✎ do furo para anotar (rocha solta, acesso). A nota vai no relatório do WhatsApp.' },
  { id:'busca', para:'todos', texto:'<b>Dica:</b> na busca, digite <b>12.5</b> para ir direto ao furo 5 do leque 12.' },
  { id:'sinal', para:'todos', texto:'<b>Dica:</b> sem sinal, siga marcando. O que ficou guardado sobe sozinho; antes de trocar de turno, suba até um ponto com sinal.' },
  { id:'historico', para:'gestor', texto:'<b>Dica:</b> o 🕘 Histórico do leque mostra quem marcou, desmarcou ou removeu cada coisa.' },
  { id:'equipes', para:'gestor', texto:'<b>Dica:</b> trave cada usuário numa equipe em Gerenciar equipes e as marcações saem sozinhas com a equipe certa.' }
];
function dicasVistas(){ try{ return JSON.parse(localStorage.getItem(DICAS_KEY) || '[]'); }catch(e){ return []; } }
function renderDicaDoDia(){
  const box = document.getElementById('dica-do-dia'); if(!box) return;
  const gestor = typeof ehGestor === 'function' && ehGestor();
  const vistas = dicasVistas();
  const d = DICAS.find(x=> !vistas.includes(x.id) && (x.para === 'todos' || (x.para === 'gestor') === gestor));
  if(!d){ box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = `<span class="dica-texto">${d.texto}</span><button type="button" class="ghost dica-ok" onclick="dispensarDica('${d.id}')">Entendi</button>`;
}
function dispensarDica(id){
  try{ const v = dicasVistas(); if(!v.includes(id)) v.push(id); localStorage.setItem(DICAS_KEY, JSON.stringify(v)); }catch(e){}
  renderDicaDoDia();
}
(function(){
  aoRenderizarChecklist(()=> renderDicaDoDia());
})();


/* ================= Técnico: abre direto no primeiro leque pendente ================= */
let aberturaTecnicoFeita = false;
function abrirNoPendenteDoTecnico(){
  if(aberturaTecnicoFeita || !usuarioAtual) return;
  if(ehGestor()) { aberturaTecnicoFeita = true; return; }
  if(document.querySelector('.modal-overlay')) return;
  const itens = (typeof checklistDoAnelAtivo === 'function') ? checklistDoAnelAtivo() : [];
  if(!itens.length) return; // dados ainda não chegaram: tenta de novo na próxima atualização
  aberturaTecnicoFeita = true;
  const c = itens.find(x=> lequePendentePerfilagem(x) || lequePendenteTopografia(x));
  mostrarView('checklist');
  if(!c) return;
  checklistExpandido.add(c.id);
  renderChecklist();
  const f = checklistFurosDoLeque(c.id).find(x=> !x.obstruido && (!x.perfilado || !x.topografado));
  setTimeout(()=>{
    if(f && typeof destacarLinhaFuro === 'function') destacarLinhaFuro(f.id);
    else { const card = document.getElementById('ck-card-' + c.id); if(card) card.scrollIntoView({ block:'center' }); }
  }, 150);
}
(function(){
  const orig = atualizarDoServidor;
  atualizarDoServidor = async function(){ const r = await orig.apply(this, arguments); try{ abrirNoPendenteDoTecnico(); }catch(e){} return r; };
})();


/* ================= Local herdado ao adicionar leques ================= */
// A localização sugerida vem do último leque do realce ativo; sem leques, do nível do realce.
// Se a pessoa digitar outra coisa, o app para de sugerir até ela trocar de realce.
function sugerirLocalChecklist(){
  const inp = document.getElementById('checklist-localizacao'); if(!inp) return;
  const anel = aneis.find(a=>a.id===anelAtivoId); if(!anel) return;
  if(inp.dataset.anelSugerido !== anel.id) delete inp.dataset.editado; // trocou de realce: sugere de novo
  if(inp.dataset.editado === '1') return;
  const ultimo = checklistLeques.filter(c=> c.anelId === anel.id && (c.localizacao || '').trim())
    .sort((a,b)=> String(b.ts || '').localeCompare(String(a.ts || '')))[0];
  const sugestao = ultimo ? ultimo.localizacao.trim() : (anel.nivel || '').trim();
  inp.dataset.anelSugerido = anel.id;
  if(sugestao && inp.value !== sugestao){ inp.value = sugestao; inp.dataset.auto = '1'; }
  else if(!sugestao && inp.dataset.auto === '1'){ inp.value = ''; delete inp.dataset.auto; }
}
(function(){
  const inp = document.getElementById('checklist-localizacao');
  if(inp) inp.addEventListener('input', ()=>{ inp.dataset.editado = '1'; delete inp.dataset.auto; });
  aoRenderizarChecklist(()=> sugerirLocalChecklist());
})();

/* ================= Modo conferência (só leitura) ================= */
// Para o gestor ou o turno seguinte conferir o estado sem risco de marcar algo sem querer.
// Não é gravado: ao reabrir o app volta ao normal.
let modoLeitura = false;
const FUNCOES_BLOQUEADAS_LEITURA = [
  'toggleChecklistFuro', 'toggleChecklistFuroTopografado', 'definirObstrucaoChecklistFuro', 'definirMotivoObstrucao', 'toggleChecklistLeque', 'alternarLiberarLeque', 'liberarLequeTratamento',
  'aplicarFaixa', 'abrirMarcarFaixa', 'aplicarLoteChecklist', 'alternarModoSelecaoChecklist', 'editarObservacaoFuro', 'editarObservacaoChecklistLeque', 'removerObservacaoChecklistLeque',
  'editarLocalizacaoChecklistLeque', 'tirarFotoFuro', 'adicionarFurosAoChecklist', 'adicionarAoChecklist', 'removerChecklistFuro', 'removerChecklistLeque',
  'definirEquipeFuro', 'definirEquipeLeque', 'editarFuro', 'abrirPreencherMetragens', 'toggleRefazerFuro', 'ciclarSituacaoFuro', 'removerFuro', 'editarLeque', 'puxarDoChecklist', 'salvarMetragemInline', 'marcarProximoPendente', 'abrirMenuFuro'
];
(function(){
  FUNCOES_BLOQUEADAS_LEITURA.forEach(nome=>{
    const orig = window[nome]; if(typeof orig !== 'function') return;
    window[nome] = function(){
      if(modoLeitura){ showToast('Modo conferência: só leitura. Saia dele para marcar.', { tipo:'aviso' }); try{ renderChecklist(); }catch(e){} return; }
      return orig.apply(this, arguments);
    };
  });
})();
function definirModoLeitura(on, silencioso){
  modoLeitura = !!on;
  // Tocar em "Editar" destrava o checklist até o app ser fechado; ligar a conferência de novo trava.
  if(!silencioso) checklistTravado = !!on;
  const txt = document.querySelector('#banner-leitura span'); if(txt) txt.textContent = '👁 Visualização: nada pode ser marcado. Toque em Editar para alterar.';
  const bs = document.querySelector('#banner-leitura button'); if(bs) bs.textContent = '✏️ Editar';
  document.body.classList.toggle('modo-leitura', modoLeitura);
  const b = document.getElementById('banner-leitura'); if(b) b.hidden = !modoLeitura;
  const btn = document.getElementById('btn-modo-leitura'); if(btn) btn.setAttribute('aria-pressed', String(modoLeitura));
  try{ document.querySelector('.modal-overlay') && (document.getElementById('modal-root').innerHTML = ''); }catch(e){}
  try{ renderAll(); }catch(e){}
  if(modoLeitura && !silencioso) showToast('Modo visualização ligado: nada pode ser marcado.', { tipo:'ok' });
  else if(!modoLeitura && !silencioso) showToast('Edição liberada.', { tipo:'ok' });
}

// Checklist sempre liberado para marcar: sem bloqueio/desbloqueio de edição (decisão de 03/12/2026).
let checklistTravado = false;
let leituraAutomatica = false;

/* ================= Imagem do mapa dos realces favoritos ================= */
// Desenha direto em canvas (sem biblioteca externa, funciona sem sinal): um bloco por realce favorito,
// cada leque numa linha, um quadradinho por furo. Se não houver favoritos, usa o realce ativo.
function idsRealcesParaMapaImagem(){
  const fav = aneisNoEscopoAtual().filter(a=> ehFavoritoRealce(a.id) && checklistDoAnel(a.id).length).map(a=>a.id);
  return fav.length ? fav : (anelAtivoId && checklistDoAnel(anelAtivoId).length ? [anelAtivoId] : []);
}
// Mesmo estilo e cores do "Relatório em imagem" do realce, sem metragens e sem fotos; um realce abaixo do outro.
async function gerarImagemMapaRealces(ids){
  // 1 realce: normal. 2 ou mais: duas colunas (cada fileira com a altura do realce mais comprido dela).
  const colunas = ids.length > 1 ? 2 : 1, gap = 24;
  const montar = async escala=>{
    const partes = [];
    for(const id of ids){ const r = await gerarImagemRealce(id, true, escala); if(r && r.cv) partes.push(r.cv); }
    if(!partes.length) throw new Error('nenhum realce com checklist');
    const filas = []; for(let k = 0; k < partes.length; k += colunas) filas.push(partes.slice(k, k + colunas));
    const alts = filas.map(f=> Math.max(...f.map(c=>c.height)));
    const cw = partes[0].width, g2 = Math.round(gap * escala);
    return { filas, alts, cw, g2, w: cw * colunas + g2 * (colunas - 1), h: alts.reduce((a,b)=>a+b, 0) + g2 * (filas.length - 1) };
  };
  let m = await montar(colunas > 1 ? 1.5 : 2);
  if(m.h > 14000) m = await montar(1);
  const cv = document.createElement('canvas'); cv.width = m.w; cv.height = m.h;
  const g = cv.getContext('2d'); g.fillStyle = RI.bg; g.fillRect(0, 0, m.w, m.h);
  let y = 0;
  m.filas.forEach((fila, r)=>{
    fila.forEach((c, k)=> g.drawImage(c, k * (m.cw + m.g2), y));
    g.fillStyle = RI.line;
    if(colunas > 1 && fila.length > 1) g.fillRect(m.cw + m.g2/2 - 1, y + 30, 2, m.alts[r] - 60);
    if(r < m.filas.length - 1) g.fillRect(30, y + m.alts[r] + m.g2/2 - 1, m.w - 60, 2);
    y += m.alts[r] + m.g2;
  });
  const blob = await new Promise(res=> cv.toBlob(res, 'image/png'));
  if(!blob) throw new Error('imagem grande demais para este aparelho');
  const a = new Date(), p = n=> String(n).padStart(2, '0');
  return { blob, nomeArquivo: `mapa-realces-${a.getFullYear()}-${p(a.getMonth()+1)}-${p(a.getDate())}.png` };
}
async function enviarImagemMapaFavoritos(){
  const ids = idsRealcesParaMapaImagem();
  if(!ids.length){ showToast('Nenhum realce favorito com checklist. Toque na ⭐ do realce, na aba Realce, para favoritar.', { tipo:'aviso' }); return; }
  showToast('Gerando a imagem do mapa…');
  let img;
  try{ img = await gerarImagemMapaRealces(ids); }catch(err){ showToast('Erro ao gerar a imagem: ' + (err && err.message || err), { erro:true }); return; }
  const { blob, nomeArquivo } = img;
  const arq = new File([blob], nomeArquivo, { type:'image/png' });
  const url = URL.createObjectURL(blob), root = el('modal-root');
  root.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box modal-box-larga resumo-sem-box">
    <p style="font-weight:700;margin:0 0 10px;">Mapa dos realces favoritos</p>
    <div class="resumo-sem-previa"><img src="${url}" alt="mapa dos realces favoritos" style="display:block;width:100%;height:auto;"></div>
    <div class="modal-actions resumo-sem-acoes" style="margin-top:12px;">
      <button type="button" class="steel" id="mp-baixar">Baixar imagem</button>
      <button type="button" class="steel" id="mp-enviar">Enviar imagem</button>
      <button type="button" class="ghost" id="mp-fechar">Fechar</button>
    </div></div></div>`;
  const fechar = ()=>{ root.innerHTML = ''; setTimeout(()=> URL.revokeObjectURL(url), 4000); };
  el('modal-overlay').addEventListener('click', ev=>{ if(ev.target.id === 'modal-overlay') fechar(); });
  el('mp-fechar').onclick = fechar;
  const baixar = ()=>{ const a = document.createElement('a'); a.href = url; a.download = nomeArquivo; document.body.appendChild(a); a.click(); a.remove(); };
  el('mp-baixar').onclick = ()=>{ baixar(); showToast('Imagem baixada: ' + nomeArquivo, { tipo:'ok' }); };
  el('mp-enviar').onclick = async ()=>{
    if(navigator.canShare && navigator.canShare({ files:[arq] })){
      try{ await navigator.share({ files:[arq], title:'Mapa dos realces' }); }
      catch(e){ if(e && e.name !== 'AbortError') showToast('Não foi possível abrir o compartilhamento.', { tipo:'aviso' }); }
      return;
    }
    baixar(); enviarWhatsApp();
    showToast('Imagem baixada. Anexe no WhatsApp que abriu.', { tipo:'ok' });
  };
}

// Botões de favoritos (status por WhatsApp + imagem do mapa): definidos num lugar só e
// espalhados em todo <span data-botoes-favoritos> do HTML, para nunca ficarem diferentes.
(function(){
  const html = '<button type="button" class="ghost btn-status-todos" onclick="enviarStatusTodosRealces()" title="manda pelo WhatsApp o status só dos realces favoritos (⭐), sem fotos">💬 Status dos realces favoritos</button>'
    + '<button type="button" class="ghost btn-status-todos" onclick="enviarImagemMapaFavoritos()" title="gera uma imagem do mapa de todos os realces favoritos (⭐) para compartilhar">🗺️ Imagem do mapa (favoritos)</button>';
  document.querySelectorAll('[data-botoes-favoritos]').forEach(n=>{ n.innerHTML = html; });
})();


// ---------- Telas abertas acompanham as marcações; virada do dia ----------
// Infográfico e Collar/Survey só redesenhavam ao abrir a aba: com a tela aberta, marcações novas (suas ou dos outros) não apareciam.
aoRenderizarChecklist(()=>{
  const v = document.body.dataset.view;
  try{
    if(v === 'infografico' && typeof renderInfografico === 'function') renderInfografico();
    else if(v === 'collar' && typeof renderCollarSurvey === 'function' && !usuarioEditandoAgora()) renderCollarSurvey();
  }catch(e){}
});
// App aberto de um turno para o outro: "hoje", "esta semana" e os contadores do dia precisam virar sozinhos.
let diaDaTela = dataISOLocal(new Date());
setInterval(()=>{
  const hoje = dataISOLocal(new Date());
  if(hoje === diaDaTela || usuarioEditandoAgora()) return;
  diaDaTela = hoje;
  try{ if(typeof homeOffset !== 'undefined') homeOffset = 0; renderAll(); }catch(e){}
}, 60000);
