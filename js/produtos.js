// Estado global e cadastro de produtos
const estado = { casa: null, papel: null, userId: null, produtos: [] };
const CATEGORIAS = ['Alimentos', 'Limpeza', 'Higiene pessoal', 'Bebidas', 'Outros'];
const UNIDADES = ['Unidade', 'Pacote', 'Kg', 'Gramas', 'Litros', 'Mililitros', 'Caixa', 'Dúzia'];

// Formulário em <dialog>. campo: {n, rotulo, tipo, valor, opcoes, req, meia, avancado, dica}
function abrirForm(titulo, campos, aoSalvar, intro = '') {
  const html = (c) => `<label class="${c.meia ? 'meia' : ''}">${esc(c.rotulo)}` + (c.opcoes
    ? `<select name="${c.n}">${c.opcoes.map((o) => `<option ${o === c.valor ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
    : `<input name="${c.n}" type="${c.tipo || 'text'}" step="any" ${c.tipo === 'number' ? 'min="0" inputmode="decimal"' : ''} value="${esc(c.valor ?? '')}" ${c.req ? 'required' : ''}>`)
    + (c.dica ? `<small class="dica">${esc(c.dica)}</small>` : '') + '</label>';
  const extras = campos.filter((c) => c.avancado);
  $('#dlgTitulo').textContent = titulo;
  $('#dlgIntro').textContent = intro;
  $('#campos').innerHTML = campos.filter((c) => !c.avancado).map(html).join('') +
    (extras.length ? `<details><summary>Mais opções</summary>${extras.map(html).join('')}</details>` : '');
  ativarOlhos($('#campos'));
  $('#frm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#frm .btn'), rotulo = btn.textContent;
    btn.disabled = true; btn.textContent = 'Salvando…';
    try { await aoSalvar(Object.fromEntries(new FormData($('#frm')))); $('#dlg').close(); }
    catch (err) { toast(err.message || 'Erro ao salvar.'); }
    finally { btn.disabled = false; btn.textContent = rotulo; }
  };
  $('#dlg').showModal();
}
$('#cancelar').onclick = () => $('#dlg').close();

async function carregarProdutos() {
  const { data, error } = await db.from('product_stock').select('*').eq('active', true).eq('household_id', estado.casa).order('name');
  if (error) return toast('Erro ao carregar produtos.');
  estado.produtos = data;
}

function formProduto(p) {
  abrirForm(p ? 'Editar produto' : 'Novo produto', [
    { n: 'name', rotulo: 'Nome do produto', valor: p?.name, req: true },
    { n: 'target_quantity', rotulo: 'Quanto a casa usa por mês', tipo: 'number', valor: p?.target_quantity, req: true, meia: true },
    { n: 'unit', rotulo: 'Medida', opcoes: UNIDADES, valor: p?.unit, meia: true },
    { n: 'category', rotulo: 'Tipo', opcoes: CATEGORIAS, valor: p?.category },
    ...(p ? [{ n: 'estoque', rotulo: 'Quanto tem em casa agora', tipo: 'number', valor: p.current_quantity, meia: true, dica: 'Só mude se a contagem estiver errada.' }] : []),
    { n: 'notes', rotulo: 'Observação', valor: p?.notes, avancado: true },
  ], async (v) => {
    const { estoque, ...resto } = v;
    const dados = { ...resto, target_quantity: Number(v.target_quantity), household_id: estado.casa };
    const { error } = p ? await db.from('products').update(dados).eq('id', p.id) : await db.from('products').insert(dados);
    if (error) throw error;
    if (p && estoque !== '' && Number(estoque) !== Number(p.current_quantity)) {
      const { error: e2 } = await db.rpc('registrar_ajuste', { p_product: p.id, p_novo_total: Number(estoque), p_notes: 'Correção de contagem' });
      if (e2) throw e2;
    }
    await mostrar('produtos');
  }, p ? '' : 'Informe quanto a casa costuma usar em um mês. O app calcula o que falta comprar.');
}

// Exclui; se já houver histórico, o produto some da lista mas o histórico é mantido
async function excluirProduto(p) {
  if (!confirm(`Excluir "${p.name}" da lista?`)) return;
  const { error } = await db.from('products').delete().eq('id', p.id);
  if (error) await db.from('products').update({ active: false }).eq('id', p.id);
  toast('Produto excluído.'); await mostrar('produtos');
}

function cartaoProduto(p) {
  const atual = Number(p.current_quantity), meta = Number(p.target_quantity), falta = Math.max(0, meta - atual);
  const pct = meta > 0 ? Math.min(100, Math.round((atual / meta) * 100)) : 100;
  const [cor, texto] = atual <= 0 ? ['vm', 'Acabou'] : falta > 0 ? ['am', `Falta ${fmtNum(falta)} ${p.unit}`] : ['vd', 'Estoque completo'];
  return `<article class="card">
    <h3>${esc(p.name)} <small>${esc(p.category)}</small></h3>
    <p class="status ${cor}t">${esc(texto)}</p>
    <div class="barra"><span class="${cor}" style="width:${pct}%"></span></div>
    <p>Tem em casa: <b>${fmtNum(atual)}</b> de ${fmtNum(meta)} ${esc(p.unit)} por mês</p>
    <div class="acoes"><button class="btn" data-a="entrada" data-id="${p.id}">+ Comprei</button>
    <button class="btn sec" data-a="consumo" data-id="${p.id}">− Usei</button>
    <button class="link" data-a="editar" data-id="${p.id}">Editar</button>
    <button class="link" data-a="excluir" data-id="${p.id}">Excluir</button></div></article>`;
}
function telaProdutos() {
  $('#view').innerHTML = `<div class="topo"><h2>Produtos</h2><button class="btn" id="novo">+ Novo produto</button></div>
    <p class="dica">Aqui estão os itens da casa. Toque em "Comprei" quando comprar e em "Usei" quando consumir.</p>` +
    (estado.produtos.map(cartaoProduto).join('') || '<p class="vazio">Nenhum produto ainda. Toque em "+ Novo produto".</p>');
  $('#novo').onclick = () => formProduto();
  $('#view').onclick = (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const p = estado.produtos.find((x) => x.id === b.dataset.id);
    ({ entrada: () => formEntrada(p), consumo: () => formConsumo(p), editar: () => formProduto(p), excluir: () => excluirProduto(p) })[b.dataset.a]();
  };
}
