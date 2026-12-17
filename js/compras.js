// Lista de compras do mês: quanto a casa precisa por mês menos o que já tem
function telaCompras() {
  const itens = estado.produtos.filter((p) => Number(p.target_quantity) > Number(p.current_quantity));
  $('#view').innerHTML = `<h2>Lista de compras</h2><p class="dica">O que precisa comprar para completar o mês. Ao comprar, toque em "Comprei" para atualizar o estoque.</p>` +
    (itens.map((p) => {
      const falta = Number(p.target_quantity) - Number(p.current_quantity);
      return `<article class="card"><h3>${esc(p.name)}</h3><p>Comprar <b>${fmtNum(falta)} ${esc(p.unit)}</b> <small>(tem ${fmtNum(p.current_quantity)} de ${fmtNum(p.target_quantity)})</small></p>
      <button class="btn" data-id="${p.id}" data-falta="${falta}">Comprei</button></article>`;
    }).join('') || '<p class="vazio">Tudo em dia! Nada para comprar.</p>');
  $('#view').onclick = (e) => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    formEntrada(estado.produtos.find((x) => x.id === b.dataset.id), b.dataset.falta);
  };
}
