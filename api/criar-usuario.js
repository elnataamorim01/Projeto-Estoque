// Qualquer morador cadastra um morador diretamente (nome, e-mail e senha)
const { admin, exigirMembroDaCasa, validarConta, criarContaAuth } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  const ctx = await exigirMembroDaCasa(req);
  if (!ctx) return res.status(403).json({ erro: 'Faça login para cadastrar pessoas.' });
  const erro = validarConta(req.body || {});
  if (erro) return res.status(400).json({ erro });
  const { data, error } = await criarContaAuth(req.body);
  if (error) return res.status(400).json({ erro: 'Não foi possível criar a conta (e-mail já cadastrado?).' });
  const { error: e2 } = await admin.from('household_members')
    .insert({ household_id: ctx.householdId, user_id: data.user.id, role: 'member', name: req.body.nome.trim() });
  if (e2) { await admin.auth.admin.deleteUser(data.user.id); return res.status(500).json({ erro: 'Falha ao vincular à casa.' }); }
  res.status(200).json({ ok: true });
};
