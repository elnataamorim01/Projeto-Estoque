// Utilitários das Vercel Functions (a chave administrativa fica só aqui, no servidor)
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

async function usuarioDoToken(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data && data.user ? data.user : null;
}
// Se quem chama é administrador técnico, ele age na casa informada em householdId
async function casaDoTecnico(req, user) {
  const id = (req.body || {}).householdId;
  if (!id) return null;
  const { data } = await admin.from('technical_admins').select('id').eq('user_id', user.id).maybeSingle();
  return data ? { user, householdId: id } : null;
}
// Administradora da casa: devolve { user, householdId }
async function exigirAdminDaCasa(req) {
  const user = await usuarioDoToken(req);
  if (!user) return null;
  const alvo = await casaDoTecnico(req, user);
  if (alvo) return alvo;
  const { data: m } = await admin.from('household_members').select('household_id')
    .eq('user_id', user.id).eq('role', 'admin').limit(1).maybeSingle();
  return m ? { user, householdId: m.household_id } : null;
}
// Qualquer morador da casa (administradora ou comum)
async function exigirMembroDaCasa(req) {
  const user = await usuarioDoToken(req);
  if (!user) return null;
  const alvo = await casaDoTecnico(req, user);
  if (alvo) return alvo;
  const { data: m } = await admin.from('household_members').select('household_id').eq('user_id', user.id).limit(1).maybeSingle();
  return m ? { user, householdId: m.household_id } : null;
}
// Administrador técnico (tabela technical_admins)
async function exigirTecnico(req) {
  const user = await usuarioDoToken(req);
  if (!user) return null;
  const { data } = await admin.from('technical_admins').select('id').eq('user_id', user.id).maybeSingle();
  return data ? user : null;
}
// Domínio interno do login por usuário (deve ser igual ao de js/config.js)
const LOGIN_DOMINIO = 'estoque.local';
function emailDoUsuario(u) {
  const n = (u || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return /^[a-z0-9._-]{3,30}$/.test(n) ? `${n}@${LOGIN_DOMINIO}` : null;
}
const usuarioDoEmail = (e) => (e && e.endsWith('@' + LOGIN_DOMINIO) ? e.split('@')[0] : e);
// Valida nome, usuário e senha; devolve mensagem de erro ou null
function validarConta({ nome, usuario, senha }) {
  if (!nome || !nome.trim()) return 'Informe o nome.';
  if (!emailDoUsuario(usuario)) return 'Usuário inválido: use de 3 a 30 letras, números, ponto, hífen ou sublinhado, sem espaços.';
  if ((senha || '').length < 8) return 'A senha deve ter pelo menos 8 caracteres.';
  return null;
}
const criarContaAuth = ({ nome, usuario, senha }) => admin.auth.admin.createUser({
  email: emailDoUsuario(usuario), password: senha, email_confirm: true, user_metadata: { name: nome.trim() } });

module.exports = { admin, hashToken, exigirAdminDaCasa, exigirMembroDaCasa, exigirTecnico, validarConta, criarContaAuth, emailDoUsuario, usuarioDoEmail, crypto };
