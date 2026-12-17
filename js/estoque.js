// Compras (entrada) e consumo; o consumo usa primeiro o que vence antes (feito no banco)
function formEntrada(p, qtdInicial) {
  abrirForm(`Comprei: ${p.name}`, [
    { n: 'qty', rotulo: `Quantos ${p.unit} comprou?`, tipo: 'number', valor: qtdInicial ? Number(Number(qtdInicial).toFixed(3)) : '', req: true },
    { n: 'validade', rotulo: 'Data de validade', tipo: 'date', dica: 'Opcional. Preencha para receber o aviso de vencimento.' },
  ], async (v) => {
    const { error } = await db.rpc('registrar_entrada', { p_product: p.id, p_qty: Number(v.qty), p_validade: v.validade || null });
    if (error) throw error; toast('Compra registrada.'); await mostrar(estado.tela);
  });
}
function formConsumo(p) {
  abrirForm(`Usei: ${p.name}`, [
    { n: 'qty', rotulo: `Quantos ${p.unit} usou?`, tipo: 'number', req: true, dica: `Tem ${fmtNum(p.current_quantity)} em casa.` },
  ], async (v) => {
    const { error } = await db.rpc('registrar_consumo', { p_product: p.id, p_qty: Number(v.qty) });
    if (error) throw error; toast('Uso registrado.'); await mostrar(estado.tela);
  });
}
