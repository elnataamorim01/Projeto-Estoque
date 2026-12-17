const { admin, hashToken, exigirAdminDaCasa, emailDoUsuario, crypto } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  const ctx = await exigirAdminDaCasa(req);
  if (!ctx) return res.status(403).json({ erro: 'Apenas administradoras podem criar convites.' });
  const { nome, usuario } = req.body || {};
  const email = emailDoUsuario(usuario);
  if (!nome || !email) return res.status(400).json({ erro: 'Informe o nome e um usuário válido (3 a 30 letras ou números, sem espaços).' });

  const token = crypto.randomBytes(32).toString('hex');
  const expira = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const { error } = await admin.from('household_invites').insert({
    household_id: ctx.householdId, email, name: nome.trim(),
    token_hash: hashToken(token), expires_at: expira, created_by: ctx.user.id });
  if (error) return res.status(500).json({ erro: 'Não foi possível criar o convite.' });
  const origem = req.headers.origin || `https://${req.headers.host}`;
  res.status(200).json({ link: `${origem}/convite.html?token=${token}`, expira });
};
