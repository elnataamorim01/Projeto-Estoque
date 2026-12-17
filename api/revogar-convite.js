const { admin, exigirAdminDaCasa } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  const ctx = await exigirAdminDaCasa(req);
  if (!ctx) return res.status(403).json({ erro: 'Apenas administradoras podem revogar convites.' });
  const { id } = req.body || {};
  const { data } = await admin.from('household_invites').update({ revoked_at: new Date().toISOString() })
    .eq('id', id).eq('household_id', ctx.householdId).is('used_at', null).select('id');
  if (!data || !data.length) return res.status(404).json({ erro: 'Convite não encontrado.' });
  res.status(200).json({ ok: true });
};
