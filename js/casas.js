// Área do administrador técnico: casas, pessoas e acesso às casas
$('#sairCasa').onclick = () => sairDaCasa();

// Entra na casa como administrador (sem aparecer na lista de pessoas)
function acessarCasa(id, nome) {
  if (!estado.tecnico) return;
  estado.casa = id; estado.papel = 'admin'; estado.produtos = [];
  document.querySelectorAll('#nav button').forEach((b) => (b.hidden = b.dataset.v === 'casas'));
  $('#faixaNome').textContent = nome; $('#faixa').hidden = false;
  mostrar('painel');
}
function sairDaCasa() {
  if (!estado.tecnico) return;
  estado.casa = null; estado.papel = null; estado.produtos = [];
  document.querySelectorAll('#nav button').forEach((b) => (b.hidden = b.dataset.v !== 'casas'));
  $('#faixa').hidden = true; mostrar('casas');
}

async function telaCasas() {
  if (!estado.tecnico) return;
  $('#view').innerHTML = '<p class="vazio">Carregando…</p>';
  const { data: casas = [] } = await db.from('households').select('*, household_members(count)').order('created_at');
  $('#view').innerHTML = `<div class="topo"><h2>Casas</h2><button class="btn" id="nova">+ Nova casa</button></div>
    <p class="dica">Cada casa tem seu próprio estoque. "Acessar" abre o sistema da casa; "Pessoas" gerencia os moradores.</p>` +
    (casas.map((c) => `<article class="card"><h3>${esc(c.name)}</h3><p>${c.household_members?.[0]?.count ?? 0} pessoa(s) · criada em ${fmtData(c.created_at)}</p>
      <div class="acoes" data-id="${c.id}" data-nome="${esc(c.name)}"><button class="btn" data-f="acessar">Acessar</button><button class="btn sec" data-f="pessoas">Pessoas</button>
      <button class="link" data-f="renomear">Renomear</button><button class="link" data-f="excluir">Excluir</button></div></article>`).join('') || '<p class="vazio">Nenhuma casa ainda.</p>');
  $('#nova').onclick = () => abrirForm('Nova casa', [
    { n: 'casa', rotulo: 'Nome da casa', req: true }, { n: 'nome', rotulo: 'Nome da administradora', req: true },
    { n: 'usuario', rotulo: 'Usuário dela (para entrar)', req: true, dica: 'Sem espaços. Ex.: cidinha' }, { n: 'senha', rotulo: 'Senha inicial', tipo: 'password', req: true, dica: 'Mínimo 8 caracteres.' },
  ], async (v) => { await chamarApi('criar-casa', v); toast('Casa criada.'); telaCasas(); }, 'Cria a casa e o acesso da administradora.');
  $('#view').onclick = (e) => {
    const f = e.target.dataset.f, box = e.target.closest('[data-id]'); if (!f || !box) return;
    const { id, nome } = box.dataset;
    if (f === 'acessar') acessarCasa(id, nome);
    if (f === 'pessoas') telaCasa(id, nome);
    if (f === 'renomear') abrirForm('Renomear casa', [{ n: 'nome', rotulo: 'Novo nome', valor: nome, req: true }],
      async (v) => { await chamarApi('tecnico', { acao: 'renomear-casa', householdId: id, nome: v.nome }); toast('Casa renomeada.'); telaCasas(); });
    if (f === 'excluir' && confirm(`Excluir a casa "${nome}"?\n\nIsso apaga produtos, histórico e as contas das pessoas dela. Não dá para desfazer.`)) {
      e.target.disabled = true; e.target.textContent = 'Excluindo…';
      chamarApi('tecnico', { acao: 'excluir-casa', householdId: id }).then(() => { toast('Casa excluída.'); telaCasas(); }).catch((err) => { toast(err.message); telaCasas(); });
    }
  };
}

async function telaCasa(id, nome) {
  $('#view').innerHTML = '<p class="vazio">Carregando…</p>';
  const { pessoas = [] } = await chamarApi('tecnico', { acao: 'listar', householdId: id }).catch(() => ({}));
  $('#view').innerHTML = `<button class="link" id="voltar">← Todas as casas</button><h2>${esc(nome)}</h2>
    <button class="btn" id="add">+ Adicionar pessoa</button><div class="espaco"></div>` +
    (pessoas.map((p) => `<article class="card"><h3>${esc(p.name || 'Sem nome')}</h3><p>${esc(p.usuario)} · ${p.role === 'admin' ? 'Administradora' : 'Morador'}</p>
      <button class="link" data-senha="${p.id}">Redefinir senha</button><button class="link" data-rm="${p.id}">Remover</button></article>`).join('') || '<p class="vazio">Nenhuma pessoa nesta casa.</p>');
  $('#voltar').onclick = telaCasas;
  $('#add').onclick = () => abrirForm('Adicionar pessoa', [
    { n: 'nome', rotulo: 'Nome', req: true }, { n: 'usuario', rotulo: 'Usuário (para entrar)', req: true, dica: 'Sem espaços. Ex.: cidinha' },
    { n: 'senha', rotulo: 'Senha inicial', tipo: 'password', req: true, dica: 'Mínimo 8 caracteres.' },
    { n: 'papel', rotulo: 'Papel', opcoes: ['Morador', 'Administradora'] },
  ], async (v) => { await chamarApi('tecnico', { ...v, acao: 'adicionar', householdId: id, papel: v.papel === 'Administradora' ? 'admin' : 'member' }); toast('Pessoa adicionada.'); telaCasa(id, nome); });
  $('#view').onclick = async (e) => {
    const d = e.target.dataset;
    if (d.senha) abrirForm('Redefinir senha', [{ n: 'senha', rotulo: 'Nova senha', tipo: 'password', req: true, dica: 'Mínimo 8 caracteres.' }],
      async (v) => { await chamarApi('tecnico', { acao: 'redefinir-senha', memberId: d.senha, senha: v.senha }); toast('Senha redefinida.'); });
    if (d.rm && confirm('Remover esta pessoa? A conta dela será excluída.')) {
      try { await chamarApi('tecnico', { acao: 'remover', memberId: d.rm }); telaCasa(id, nome); } catch (err) { toast(err.message); }
    }
  };
}
