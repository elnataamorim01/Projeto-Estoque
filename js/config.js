// Configuração pública (a chave Publishable é segura porque todas as tabelas têm RLS)
const CONFIG = {
  SUPABASE_URL: 'https://dtatzorzdoxzuqlrqzjh.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_6Q10MVgHlVt1rBEQ0wwPhA_5Qw67Drj',
  // Domínio interno usado para transformar "usuário" em e-mail do Supabase Auth (deve ser igual ao de api/_lib.js)
  LOGIN_DOMINIO: 'estoque.local',
};
