// Validade: lista de lotes com data de vencimento, com filtro por período
async function carregarLotes() {
  const { data = [] } = await db.from('stock_batches').select('remaining_quantity, expiration_date, products(name, unit, active)')
    .eq('household_id', estado.casa).gt('remaining_quantity', 0).not('expiration_date', 'is', null).order('expiration_date');
  return data.filter((l) => l.products?.active);
}
const PERIODOS = { vencidos: 'Já venceram', 7: 'Vencem em 7 dias', 15: 'Vencem em 15 dias', 30: 'Vencem em 30 dias',
  mes: 'Vencem neste mês', prox: 'Vencem no próximo mês', todos: 'Todos com validade' };
function noPeriodo(l, f) {
  const d = l.expiration_date, h = hojeISO(), n = diasAte(d);
  const mesAtual = h.slice(0, 7), t = new Date(); t.setMonth(t.getMonth() + 1, 1);
  if (f === 'vencidos') return n < 0;
  if (f === 'mes') return n >= 0 && d.startsWith(mesAtual);
  if (f === 'prox') return d.startsWith(t.toLocaleDateString('sv').slice(0, 7));
  if (f === 'todos') return true;
  return n >= 0 && n <= Number(f);
}
const linhaLote = (l) => `<article class="card"><h3>${esc(l.products.name)}</h3>
  <p class="${diasAte(l.expiration_date) < 0 ? 'vmt' : ''}">${fmtNum(l.remaining_quantity)} ${esc(l.products.unit)} · ${textoPrazo(l.expiration_date)} (${fmtData(l.expiration_date)})</p></article>`;

async function telaValidade(f = '30') {
  const lotes = (await carregarLotes()).filter((l) => noPeriodo(l, f));
  $('#view').innerHTML = `<h2>Validade</h2><p class="dica">Veja quais produtos estão perto de vencer. Escolha o período:</p>
    <select id="per">${Object.entries(PERIODOS).map(([k, v]) => `<option value="${k}" ${k === String(f) ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <div class="espaco"></div>` + (lotes.map(linhaLote).join('') || '<p class="vazio">Nenhum produto neste período.</p>');
  $('#per').onchange = (e) => telaValidade(e.target.value);
}
