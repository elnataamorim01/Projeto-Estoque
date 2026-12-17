const fmtNum = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const fmtData = (iso) => (iso ? new Date(iso + (iso.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('pt-BR') : '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel) => document.querySelector(sel);
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; setTimeout(() => (t.hidden = true), 3500); }
const hojeISO = () => new Date().toLocaleDateString('sv'); // AAAA-MM-DD no fuso local
const diasAte = (iso) => Math.round((new Date(iso + 'T00:00:00') - new Date(hojeISO() + 'T00:00:00')) / 864e5);
const textoPrazo = (iso) => { const d = diasAte(iso); return d < 0 ? `venceu há ${-d} dia(s)` : d === 0 ? 'vence hoje' : `vence em ${d} dia(s)`; };

// Adiciona o botão "olhinho" (mostrar/ocultar) a todos os campos de senha
function ativarOlhos(raiz = document) {
  raiz.querySelectorAll('input[type=password]').forEach((i) => {
    if (i.parentElement.classList.contains('senha-box')) return;
    const box = document.createElement('span'); box.className = 'senha-box';
    i.before(box); box.append(i);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'olho'; b.textContent = '👁'; b.setAttribute('aria-label', 'Mostrar senha');
    b.onclick = () => {
      const oculta = i.type === 'password'; i.type = oculta ? 'text' : 'password';
      b.textContent = oculta ? '🙈' : '👁'; b.setAttribute('aria-label', oculta ? 'Ocultar senha' : 'Mostrar senha');
    };
    box.append(b);
  });
}

// Login por usuário: "cidinha" vira cidinha@estoque.local (e-mails reais continuam funcionando)
const normalizarUsuario = (u) => u.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const emailDoUsuario = (u) => (u.includes('@') ? u.trim() : normalizarUsuario(u) + '@' + CONFIG.LOGIN_DOMINIO);
const nomeDoUsuario = (e) => (e && e.endsWith('@' + CONFIG.LOGIN_DOMINIO) ? e.split('@')[0] : e);
