# Estoque Doméstico

App web (HTML/CSS/JS puro + Supabase + Vercel Functions), mobile-first e PWA.

## Configuração rápida
1. **Supabase → SQL Editor**: execute `sql/estrutura-banco.sql`.
2. **Authentication → Users → Add user**: crie a conta da administradora e a sua (marque *Auto Confirm*). Defina as senhas no painel; nada é guardado no código.
3. **Criar a casa e vincular** (SQL Editor, trocando os e-mails):
```sql
insert into households (name) values ('Minha casa');
insert into household_members (household_id, user_id, role)
select (select id from households limit 1), id, 'admin' from auth.users where email = 'EMAIL_DA_ADMINISTRADORA';
insert into technical_admins (user_id) select id from auth.users where email = 'elnata.amorim999@gmail.com';
```
   O administrador técnico fica só em `technical_admins` (leitura técnica via RLS, fora da lista de moradores).
   Para testar o app com essa conta, vincule-a também à casa como `member`.
4. **Vercel**: importe o repositório do GitHub; em *Settings → Environment Variables* crie `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API Keys, chave *secret*/service_role). Nunca coloque essa chave no código.
5. **Supabase → Authentication → URL Configuration**: Site URL = domínio da Vercel; Redirect URLs = `https://SEU-DOMINIO/login.html`.
6. Senhas: altere pelo painel do Supabase (Authentication → Users). O app ainda não tem tela de recuperação nem de troca de senha.

## Segurança (resumo das políticas)
- RLS em todas as tabelas; `is_member`, `is_house_admin`, `is_tech_admin` são `security definer` (sem recursão).
- Membros só leem/alteram dados da própria casa; `household_members` e `household_invites` não aceitam escrita pelo navegador (só service_role nas funções `/api`).
- Lotes e movimentos só mudam pelas funções SQL `registrar_entrada/consumo/ajuste` (consumo em FEFO).
- Convites: token aleatório de 256 bits guardado como hash SHA-256, uso único atômico, validade de 7 dias, revogáveis.

## Testes manuais
Login/logout e sessão · produto (criar/editar/desativar/excluir) · entrada com validade · consumo FEFO (2 lotes) · consumo acima do estoque deve falhar · percentual no painel · lista de compras · convite → link → aceite → reuso do link deve falhar · revogação · morador não vê "Moradores" nem cria convite (API retorna 403) · segunda casa não aparece para o primeiro usuário · instalar no celular (Adicionar à tela inicial).

## Várias casas e novas funções
- **Já instalou antes?** Execute `sql/atualizacao-01.sql` no SQL Editor (adiciona o nome das pessoas e a exclusão de histórico).
- **Casas**: o administrador técnico vê a aba **Casas** e cria casas novas com a administradora de cada uma (função `api/criar-casa.js`). Cada login enxerga apenas a própria casa (RLS). A conta técnica precisa estar em `technical_admins`; pode ficar sem vínculo com casa.
- **Pessoas**: a administradora usa **+ Cadastrar pessoa** (nome, e-mail e senha) ou convite por link (`api/criar-usuario.js`).
- **Histórico**: administradoras podem excluir registros ou apagar os filtrados; o estoque atual não muda.

## Perfis
- **Administrador técnico** (`technical_admins`): vê só a aba **Casas** (criar casa, adicionar/remover pessoas, redefinir senha). Não acessa produtos, compras, validade nem histórico; para testar o estoque, crie uma casa com outro e-mail.
- **Moradores e administradoras**: usam o estoque, cadastram pessoas na aba **Pessoas** e trocam a própria senha em **Alterar senha** (topo da tela). Só a administradora remove pessoas e cria convites.

## Atualização 02 (execute `sql/atualizacao-02.sql` se o banco já existe)
O administrador técnico passa a ter acesso a todas as casas sem ser morador: em **Casas** use **Acessar** (entra como administrador), **Pessoas**, **Renomear** e **Excluir** (apaga a casa, o estoque e as contas dos moradores). Vínculos antigos da conta técnica com casas são removidos pelo SQL.

## Login por usuário
Moradores e administradoras entram com **usuário e senha** (ex.: `cidinha`). Internamente o Supabase recebe `cidinha@estoque.local` (não existe envio de e-mail). A conta técnica continua entrando com o e-mail real. O domínio fica em `js/config.js` e `api/_lib.js` (mantenha iguais). Sem e-mail real, a recuperação por e-mail não funciona: a senha é redefinida por quem administra.
