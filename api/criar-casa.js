// Administrador técnico cria uma nova casa e a conta da administradora dela
const { admin, exigirTecnico, validarConta, criarContaAuth } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  if (!(await exigirTecnico(req))) return res.status(403).json({ erro: 'Apenas o administrador técnico pode criar casas.' });
  const erro = validarConta(req.body || {});
  const casa = ((req.body || {}).casa || '').trim();
  if (erro || !casa) return res.status(400).json({ erro: erro || 'Informe o nome da casa.' });

  // Casa e conta são criadas em paralelo (mais rápido)
  const [{ data: h, error: e1 }, { data, error }] = await Promise.all([
    admin.from('households').insert({ name: casa }).select().single(), criarContaAuth(req.body)]);
  const desfazer = async () => { if (h) await admin.from('households').delete().eq('id', h.id); if (data && data.user) await admin.auth.admin.deleteUser(data.user.id); };
  if (e1 || error) { await desfazer(); return res.status(400).json({ erro: error ? 'Não foi possível criar a conta (e-mail já cadastrado?).' : 'Não foi possível criar a casa.' }); }
  const { error: e2 } = await admin.from('household_members')
    .insert({ household_id: h.id, user_id: data.user.id, role: 'admin', name: req.body.nome.trim() });
  if (e2) { await desfazer(); return res.status(500).json({ erro: 'Falha ao vincular a administradora.' }); }
  res.status(200).json({ ok: true });
};
