const { admin, hashToken } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  const { token, nome, senha } = req.body || {};
  if (!token || !nome || (senha || '').length < 8) return res.status(400).json({ erro: 'Informe nome e senha com 8+ caracteres.' });

  // "Reivindica" o convite de forma atômica: só um uso é possível
  const { data: convite } = await admin.from('household_invites')
    .update({ used_at: new Date().toISOString() })
    .eq('token_hash', hashToken(token)).is('used_at', null).is('revoked_at', null)
    .gt('expires_at', new Date().toISOString()).select().maybeSingle();
  if (!convite) return res.status(400).json({ erro: 'Convite inválido, expirado, usado ou revogado.' });

  const { data: criado, error } = await admin.auth.admin.createUser({
    email: convite.email, password: senha, email_confirm: true, user_metadata: { name: nome.trim() } });
  const desfazer = () => admin.from('household_invites').update({ used_at: null }).eq('id', convite.id);
  if (error) { await desfazer(); return res.status(400).json({ erro: 'Não foi possível criar a conta (e-mail já cadastrado?).' }); }

  const { error: e2 } = await admin.from('household_members')
    .insert({ household_id: convite.household_id, user_id: criado.user.id, role: 'member', name: nome.trim() });
  if (e2) { await admin.auth.admin.deleteUser(criado.user.id); await desfazer(); return res.status(500).json({ erro: 'Falha ao vincular à casa.' }); }
  res.status(200).json({ ok: true, email: convite.email });
};
