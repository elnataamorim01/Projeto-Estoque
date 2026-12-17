// Início: o que fazer agora (comprar e vencimentos), sempre com nomes de produtos
async function telaPainel() {
  const faltando = estado.produtos.filter((p) => Number(p.target_quantity) > Number(p.current_quantity));
  const lotes = await carregarLotes();
  const vencidos = lotes.filter((l) => diasAte(l.expiration_date) < 0);
  const proximos = lotes.filter((l) => diasAte(l.expiration_date) >= 0 && diasAte(l.expiration_date) <= 30);
  const bloco = (titulo, itens, vazio, tela, cor) => `<section class="card"><h3 class="${cor || ''}">${titulo}</h3>` +
    (itens.length ? itens.slice(0, 6).join('') + (itens.length > 6 ? `<button class="link" data-ir="${tela}">Ver todos (${itens.length})</button>` : `<button class="link" data-ir="${tela}">Abrir</button>`) : `<p class="ok">${vazio}</p>`) + '</section>';
  $('#view').innerHTML = `<h2>Início</h2>
    ${bloco(`Comprar este mês (${faltando.length})`, faltando.map((p) => `<p>${esc(p.name)}: <b>${Number(p.current_quantity) <= 0 ? 'acabou' : 'falta ' + fmtNum(p.target_quantity - p.current_quantity) + ' ' + esc(p.unit)}</b></p>`), 'Nada para comprar. Estoque do mês completo!', 'compras')}
    ${bloco(`Já venceram (${vencidos.length})`, vencidos.map((l) => `<p>${esc(l.products.name)}: ${fmtNum(l.remaining_quantity)} ${esc(l.products.unit)} · ${textoPrazo(l.expiration_date)}</p>`), 'Nenhum produto vencido.', 'validade', 'vmt')}
    ${bloco(`Vencem em até 30 dias (${proximos.length})`, proximos.map((l) => `<p>${esc(l.products.name)}: ${fmtNum(l.remaining_quantity)} ${esc(l.products.unit)} · ${textoPrazo(l.expiration_date)}</p>`), 'Nada vence nos próximos 30 dias.', 'validade')}
    ${estado.produtos.length ? '' : '<p class="vazio">Comece cadastrando seus produtos na aba Produtos.</p>'}`;
  $('#view').onclick = (e) => e.target.dataset.ir && mostrar(e.target.dataset.ir);
}

async function mostrar(tela) {
  if (tela === 'casas' && !estado.tecnico) tela = 'painel'; // área técnica só para o administrador técnico
  estado.tela = tela;
  if (estado.casa) await carregarProdutos();
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === tela));
  ({ painel: telaPainel, produtos: telaProdutos, compras: telaCompras, historico: () => telaHistorico(), usuarios: telaUsuarios, validade: () => telaValidade(), casas: telaCasas })[tela]();
}

(async function iniciar() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return (location.href = 'login.html');
  estado.userId = session.user.id;
  const [{ data: m }, { data: t }] = await Promise.all([
    db.from('household_members').select('household_id, role').eq('user_id', estado.userId).limit(1).maybeSingle(),
    db.from('technical_admins').select('id').eq('user_id', estado.userId).maybeSingle()]);
  estado.tecnico = !!t;
  $('#nav').onclick = (e) => e.target.dataset.v && mostrar(e.target.dataset.v);
  $('#sair').onclick = async () => { await db.auth.signOut(); location.href = 'login.html'; };
  $('#senha').onclick = formSenha;
  $('#navCasas').hidden = !t;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js');
  if (t) { // administrador técnico: somente gerenciamento de casas e pessoas
    document.querySelectorAll('#nav button').forEach((b) => (b.hidden = b.dataset.v !== 'casas'));
    return mostrar('casas');
  }
  if (!m) { $('#view').innerHTML = '<p class="vazio">Sua conta ainda não está vinculada a uma casa. Fale com quem administra o sistema.</p>'; return; }
  estado.casa = m.household_id; estado.papel = m.role;
  $('#navUsr').hidden = false;
  mostrar('painel');
})();
