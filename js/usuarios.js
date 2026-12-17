// Pessoas da casa: todos cadastram; só a administradora remove e convida
async function chamarApi(rota, corpo) {
  const { data: { session } } = await db.auth.getSession();
  const r = await fetch('/api/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ householdId: estado.tecnico ? estado.casa : undefined, ...corpo }) });
  const d = await r.json(); if (!r.ok) throw new Error(d.erro); return d;
}
// Troca da própria senha (todos os usuários)
function formSenha() {
  abrirForm('Alterar minha senha', [
    { n: 'nova', rotulo: 'Nova senha', tipo: 'password', req: true, dica: 'Mínimo 8 caracteres.' },
    { n: 'repetir', rotulo: 'Repita a nova senha', tipo: 'password', req: true },
  ], async (v) => {
    if (v.nova.length < 8) throw new Error('A senha deve ter pelo menos 8 caracteres.');
    if (v.nova !== v.repetir) throw new Error('As senhas não são iguais.');
    const { error } = await db.auth.updateUser({ password: v.nova });
    if (error) throw new Error('Não foi possível alterar a senha.');
    toast('Senha alterada.');
  });
}
async function telaUsuarios() {
  const adm = estado.papel === 'admin';
  const [{ data: membros = [] }, { data: convites = [] }] = await Promise.all([
    db.from('household_members').select('*').eq('household_id', estado.casa).order('created_at'),
    adm ? db.from('household_invites').select('*').eq('household_id', estado.casa).is('used_at', null).is('revoked_at', null).order('created_at', { ascending: false }) : { data: [] }]);
  $('#view').innerHTML = `<h2>Pessoas da casa</h2><p class="dica">Todos veem o mesmo estoque. Cadastre uma pessoa informando e-mail e senha.</p>
    <div class="acoes"><button class="btn" id="cad">+ Cadastrar pessoa</button>${adm ? '<button class="btn sec" id="conv">Convidar por link</button>' : ''}</div><div class="espaco"></div>` +
    membros.map((m) => `<article class="card"><h3>${esc(m.name || 'Morador')} ${m.user_id === estado.userId ? '(você)' : ''}</h3>
      <p>${m.role === 'admin' ? 'Administradora' : 'Morador'} · desde ${fmtData(m.created_at)}</p>${adm && m.role !== 'admin' ? `<button class="link" data-rm="${m.id}">Remover acesso</button>` : ''}</article>`).join('') +
    (adm ? '<h2>Convites pendentes</h2>' + (convites.map((c) => `<article class="card"><h3>${esc(c.name)}</h3><p>Usuário: ${esc(nomeDoUsuario(c.email))} · expira em ${fmtData(c.expires_at)}</p>
      <button class="link" data-rev="${c.id}">Cancelar convite</button></article>`).join('') || '<p class="vazio">Nenhum convite pendente.</p>') : '');
  $('#cad').onclick = () => abrirForm('Cadastrar pessoa', [
    { n: 'nome', rotulo: 'Nome', req: true }, { n: 'usuario', rotulo: 'Usuário (para entrar)', req: true, dica: 'Sem espaços. Ex.: cidinha' },
    { n: 'senha', rotulo: 'Senha inicial', tipo: 'password', req: true, dica: 'Mínimo 8 caracteres.' },
  ], async (v) => { await chamarApi('criar-usuario', v); toast('Pessoa cadastrada.'); telaUsuarios(); }, 'A pessoa entra com este usuário e senha e vê o estoque da casa.');
  if (adm) $('#conv').onclick = () => abrirForm('Convidar por link', [{ n: 'nome', rotulo: 'Nome', req: true }, { n: 'usuario', rotulo: 'Usuário (para entrar)', req: true, dica: 'Sem espaços. Ex.: cidinha' }], async (v) => {
    const { link } = await chamarApi('criar-convite', v);
    await navigator.clipboard.writeText(link).catch(() => prompt('Copie o link:', link));
    toast('Link copiado! Envie pelo WhatsApp (válido por 7 dias).'); telaUsuarios();
  });
  $('#view').onclick = async (e) => {
    try {
      if (e.target.dataset.rev) { await chamarApi('revogar-convite', { id: e.target.dataset.rev }); telaUsuarios(); }
      if (e.target.dataset.rm && confirm('Remover o acesso desta pessoa?')) { await db.from('household_members').delete().eq('id', e.target.dataset.rm); telaUsuarios(); }
    } catch (err) { toast(err.message); }
  };
}
