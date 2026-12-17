// Gerenciamento do administrador técnico: listar, adicionar, remover pessoas e redefinir senhas
const { admin, exigirTecnico, validarConta, criarContaAuth, usuarioDoEmail } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });
  const tec = await exigirTecnico(req);
  if (!tec) return res.status(403).json({ erro: 'Acesso restrito ao administrador técnico.' });
  const b = req.body || {};
  try {
    if (b.acao === 'listar') {
      const { data: ms = [] } = await admin.from('household_members').select('id, user_id, role, name').eq('household_id', b.householdId).order('created_at');
      const { data: tecs = [] } = await admin.from('technical_admins').select('user_id');
      const ocultos = new Set(tecs.map((t) => t.user_id));
      const pessoas = await Promise.all(ms.filter((m) => !ocultos.has(m.user_id)).map(async (m) => {
        const { data } = await admin.auth.admin.getUserById(m.user_id);
        const email = data?.user?.email || '';
        return { ...m, email, usuario: usuarioDoEmail(email) };
      }));
      return res.status(200).json({ pessoas });
    }
    if (b.acao === 'renomear-casa') {
      if (!(b.nome || '').trim()) return res.status(400).json({ erro: 'Informe o nome da casa.' });
      const { error } = await admin.from('households').update({ name: b.nome.trim() }).eq('id', b.householdId);
      return error ? res.status(500).json({ erro: 'Não foi possível renomear.' }) : res.status(200).json({ ok: true });
    }
    if (b.acao === 'excluir-casa') {
      const id = b.householdId;
      const { data: ms = [] } = await admin.from('household_members').select('user_id').eq('household_id', id);
      await admin.from('stock_movements').delete().eq('household_id', id);
      await admin.from('stock_batches').delete().eq('household_id', id);
      await admin.from('products').delete().eq('household_id', id);
      const { error } = await admin.from('households').delete().eq('id', id);
      if (error) return res.status(500).json({ erro: 'Não foi possível excluir a casa.' });
      // Exclui as contas dos moradores que não pertencem a outra casa nem são técnicas
      await Promise.all(ms.map(async (m) => {
        const [{ data: outra }, { data: tec }] = await Promise.all([
          admin.from('household_members').select('id').eq('user_id', m.user_id).limit(1),
          admin.from('technical_admins').select('id').eq('user_id', m.user_id).limit(1)]);
        if (!(outra || []).length && !(tec || []).length) await admin.auth.admin.deleteUser(m.user_id);
      }));
      return res.status(200).json({ ok: true });
    }
    if (b.acao === 'adicionar') {
      const erro = validarConta(b);
      if (erro) return res.status(400).json({ erro });
      const { data: casa } = await admin.from('households').select('id').eq('id', b.householdId).maybeSingle();
      if (!casa) return res.status(404).json({ erro: 'Casa não encontrada.' });
      const { data, error } = await criarContaAuth(b);
      if (error) return res.status(400).json({ erro: 'Não foi possível criar a conta (e-mail já cadastrado?).' });
      const { error: e2 } = await admin.from('household_members').insert({
        household_id: casa.id, user_id: data.user.id, role: b.papel === 'admin' ? 'admin' : 'member', name: b.nome.trim() });
      if (e2) { await admin.auth.admin.deleteUser(data.user.id); return res.status(500).json({ erro: 'Falha ao vincular à casa.' }); }
      return res.status(200).json({ ok: true });
    }
    // Ações sobre uma pessoa: o vínculo é buscado no servidor
    const { data: m } = await admin.from('household_members').select('user_id').eq('id', b.memberId).maybeSingle();
    if (!m) return res.status(404).json({ erro: 'Pessoa não encontrada.' });
    if (b.acao === 'remover') {
      if (m.user_id === tec.id) return res.status(400).json({ erro: 'Você não pode remover a si mesmo.' });
      const { error } = await admin.auth.admin.deleteUser(m.user_id);
      return error ? res.status(500).json({ erro: 'Não foi possível remover.' }) : res.status(200).json({ ok: true });
    }
    if (b.acao === 'redefinir-senha') {
      if ((b.senha || '').length < 8) return res.status(400).json({ erro: 'A senha deve ter pelo menos 8 caracteres.' });
      const { error } = await admin.auth.admin.updateUserById(m.user_id, { password: b.senha });
      return error ? res.status(500).json({ erro: 'Não foi possível redefinir.' }) : res.status(200).json({ ok: true });
    }
    res.status(400).json({ erro: 'Ação inválida.' });
  } catch (e) { res.status(500).json({ erro: 'Erro inesperado.' }); }
};
