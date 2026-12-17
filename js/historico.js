// Histórico: tudo que entrou e saiu do estoque (administradoras podem apagar registros)
const TIPOS = { entrada: 'Compra', consumo: 'Uso', ajuste: 'Correção de contagem' };
function aplicarFiltros(q, f) {
  if (f.produto) q = q.eq('product_id', f.produto);
  if (f.tipo) q = q.eq('movement_type', f.tipo);
  if (f.de) q = q.gte('created_at', f.de);
  if (f.ate) q = q.lte('created_at', f.ate + 'T23:59:59');
  return q;
}
async function telaHistorico(filtro = {}) {
  const base = db.from('stock_movements').select('*, products(name, unit)').eq('household_id', estado.casa).order('created_at', { ascending: false }).limit(200);
  const { data = [] } = await aplicarFiltros(base, filtro);
  const pode = estado.papel === 'admin' || estado.tecnico;
  const opt = (v, t, sel) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`;
  $('#view').innerHTML = `<h2>Histórico</h2><p class="dica">Registro de tudo que foi comprado e usado, com a data. Apagar o histórico não altera o estoque atual.</p>
    <form id="fh" class="filtros">
      <label>Produto<select name="produto">${opt('', 'Todos', filtro.produto)}${estado.produtos.map((p) => opt(p.id, p.name, filtro.produto)).join('')}</select></label>
      <label>O que aconteceu<select name="tipo">${opt('', 'Tudo', filtro.tipo)}${Object.entries(TIPOS).map(([k, v]) => opt(k, v, filtro.tipo)).join('')}</select></label>
      <div class="campos"><label class="meia">Data inicial<input type="date" name="de" value="${filtro.de || ''}"></label>
      <label class="meia">Data final<input type="date" name="ate" value="${filtro.ate || ''}"></label></div>
      <button class="btn">Filtrar</button></form>` +
    (pode && data.length ? '<button class="link" id="limpar">Apagar tudo que aparece com estes filtros</button>' : '') +
    (data.map((m) => `<article class="card"><h3>${esc(m.products?.name)}</h3>
      <p>${TIPOS[m.movement_type]}: <b>${m.quantity > 0 ? '+' : '−'}${fmtNum(Math.abs(m.quantity))} ${esc(m.products?.unit)}</b> · ${fmtData(m.created_at)}</p>
      ${pode ? `<button class="link" data-del="${m.id}">Excluir registro</button>` : ''}</article>`).join('') || '<p class="vazio">Nada encontrado com esses filtros.</p>');
  $('#fh').onsubmit = (e) => { e.preventDefault(); telaHistorico(Object.fromEntries(new FormData(e.target))); };
  const remover = async (q, texto) => {
    if (!confirm(texto)) return;
    const { data: apagados, error } = await q.select('id');
    toast(error || !apagados.length ? 'Não foi possível apagar.' : `${apagados.length} registro(s) apagado(s).`);
    telaHistorico(filtro);
  };
  if ($('#limpar')) $('#limpar').onclick = () => remover(aplicarFiltros(db.from('stock_movements').delete().eq('household_id', estado.casa), filtro),
    'Apagar TODOS os registros que correspondem aos filtros atuais (sem filtros = o histórico inteiro)? Não dá para desfazer. O estoque atual não muda.');
  $('#view').onclick = (e) => e.target.dataset.del && remover(db.from('stock_movements').delete().eq('id', e.target.dataset.del), 'Excluir este registro? Não dá para desfazer.');
}
