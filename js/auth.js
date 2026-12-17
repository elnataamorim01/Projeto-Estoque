// Login e aceite de convite (login.html / convite.html)
const msg = (t) => ($('#msg').textContent = t);

async function entrar(e) {
  e.preventDefault();
  const { error } = await db.auth.signInWithPassword({ email: emailDoUsuario($('#email').value), password: $('#senha').value });
  if (error) return msg('E-mail ou senha incorretos.');
  location.href = 'index.html';
}
async function aceitarConvite(e) {
  e.preventDefault();
  const token = new URLSearchParams(location.search).get('token');
  const r = await fetch('/api/aceitar-convite', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, nome: $('#nome').value, senha: $('#senha').value }) });
  const d = await r.json();
  if (!r.ok) return msg(d.erro);
  const { error } = await db.auth.signInWithPassword({ email: d.email, password: $('#senha').value });
  location.href = error ? 'login.html' : 'index.html';
}
