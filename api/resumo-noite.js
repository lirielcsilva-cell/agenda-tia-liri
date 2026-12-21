// Resumo da noite: toda noite (Vercel Cron, entre 21h e 22h de Brasília) monta o resumo do Painel
// e manda para o e-mail da Tia Liri pelo Resend.
// O resumo é feito pelo próprio app (index.html, função resumoNoite), rodando aqui no servidor
// com os dados só para ler: nada é gravado no banco.
// Variáveis na Vercel: SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, RESUMO_PARA e CRON_SECRET.
process.env.TZ = 'America/Sao_Paulo';

const fs = require('fs');
const path = require('path');

const SUPA_URL = process.env.SUPABASE_URL || 'https://tycvlqdcfpcrluvhxbfc.supabase.co';
const PUB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_n8tDhsKE3EFxVrAsxVNKCQ_pydE6sXd';
const SR = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const DE = process.env.RESUMO_DE || 'Painel Tia Liri <onboarding@resend.dev>';
const COLS = ['alunos', 'dias', 'tarefas', 'colonia', 'privado', 'quadro', 'calendario'];

async function rest(q) {
  // chave secreta nova (sb_secret_...) vai só no apikey; a antiga (service_role, começa com eyJ) também no Authorization
  const h = { apikey: SR };
  if (/^eyJ/.test(SR)) h.Authorization = 'Bearer ' + SR;
  const r = await fetch(SUPA_URL + '/rest/v1/' + q, { headers: h });
  if (!r.ok) throw new Error('supabase ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}

async function lerDocs() {
  const l = [];
  for (let de = 0; ; de += 1000) {
    const p = await rest(`docs?select=col,id,data&col=in.(${COLS.join(',')})&order=col.asc,id.asc&limit=1000&offset=${de}`);
    l.push(...p);
    if (p.length < 1000) break;
  }
  return l;
}

const hojeSP = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };

// notas da escola lançadas hoje (pelo histórico de alterações das fichas)
async function notasNovas() {
  const ini = new Date(hojeSP() + 'T00:00:00-03:00').toISOString();
  const h = await rest(`historico?select=doc_id,antes,depois,em&col=eq.alunos&em=gte.${encodeURIComponent(ini)}&order=em.asc&limit=500`);
  const por = {};
  h.forEach(x => { const o = por[x.doc_id] = por[x.doc_id] || { antes: x.antes, depois: x.depois }; o.depois = x.depois });
  const k = n => [n.materia, n.nota, n.etapa, n.data].map(v => String(v || '').trim()).join('|');
  const r = [];
  Object.entries(por).forEach(([id, o]) => {
    const ant = new Set(((o.antes || {}).notasEscola || []).map(k));
    ((o.depois || {}).notasEscola || []).filter(n => n && n.materia && n.nota && !ant.has(k(n))).forEach(n => r.push({ alunoId: id, ...n }));
  });
  return r;
}

function bancoSoLeitura(rows) {
  const por = {};
  rows.forEach(r => { (por[r.col] = por[r.col] || new Map()).set(r.id, r.data) });
  const foto = col => ({ docs: [...(por[col] || new Map()).entries()].map(([id, data]) => ({ id, data: () => JSON.parse(JSON.stringify(data)) })) });
  const nao = async () => { throw new Error('somente leitura') };
  const doc = p => { const [col, id] = p.split('/'); return { id, path: p, async get() { const v = (por[col] || new Map()).get(id); return { exists: v != null, id, data: () => v == null ? v : JSON.parse(JSON.stringify(v)) } }, set: nao, update: nao, delete: nao } };
  const collection = col => { const api = { doc: id => doc(col + '/' + (id || Math.random().toString(36).slice(2))), add: nao, limit: () => api, onSnapshot(fn) { setTimeout(() => fn(foto(col)), 0); return () => {} } }; return api };
  return { doc, collection };
}

async function montar() {
  const [rows, perfis, nn] = await Promise.all([lerDocs(), rest('perfis?select=id,nome,papel'), notasNovas().catch(e => { console.error('historico', e); return [] })]);
  const admin = perfis.find(p => p.papel === 'admin');
  if (!admin) throw new Error('sem admin');
  const { JSDOM, VirtualConsole } = require('jsdom');
  let html;
  try { html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8') } catch (_) { html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8') }
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => console.error('app', e && e.message));
  const db = bancoSoLeitura(rows);
  const nomes = {}; perfis.forEach(p => { nomes[p.id] = p.nome || '' });
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://agenda-tia-liri.vercel.app/', virtualConsole: vc,
    beforeParse(w) {
      w.TiaLiri = {
        recuperando: false, aoRecuperarSenha() {}, urlFoto: () => '', sair() {}, gerar: async () => ({}), resumoTeste: async () => ({}),
        iniciar: async () => ({
          uid: admin.id, perfil: { ...admin, nome: admin.nome || 'Tia Liri' }, db, assets: {},
          user: { can: async () => true, canEdit: async () => true, id: async () => admin.id,
            profiles: async ids => { const r = {}; ids.forEach(i => { if (i in nomes) r[i] = { name: nomes[i], isMe: i === admin.id } }); return r } }
        })
      };
      w.scrollTo = () => {};
    }
  });
  const w = dom.window;
  try {
    for (let i = 0; i < 40 && !w.TiaLiriResumoNoite; i++) await new Promise(r => setTimeout(r, 100));
    await new Promise(r => setTimeout(r, 800));
    if (!w.TiaLiriResumoNoite) throw new Error('app não carregou');
    return w.TiaLiriResumoNoite({ notasNovas: nn });
  } finally { w.close() }
}

const escH = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function emHtml(texto) {
  const ls = texto.split('\n');
  return `<div style="font:15px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1b2140;max-width:640px">` + ls.map((l, i) => {
    if (i === 0) return `<h2 style="margin:0 0 2px;font-size:20px">${escH(l)}</h2>`;
    if (i === 1) return `<p style="margin:0 0 6px;color:#666">${escH(l)}</p>`;
    if (!l.trim()) return '';
    if (/^[A-ZÀ-Ú0-9 ()·,.$\-/]+$/.test(l) && /[A-Z]/.test(l)) return `<h3 style="margin:18px 0 6px;font-size:15px;color:#2346d6">${escH(l)}</h3>`;
    if (l.startsWith('- ')) return `<div style="margin:0 0 4px;padding-left:12px">• ${escH(l.slice(2))}</div>`;
    return `<div style="margin:6px 0 4px;font-weight:600">${escH(l)}</div>`;
  }).join('') + '</div>';
}

async function enviar(r) {
  const para = (process.env.RESUMO_PARA || '').split(',').map(s => s.trim()).filter(Boolean);
  const x = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + process.env.RESEND_API_KEY },
    body: JSON.stringify({ from: DE, to: para, subject: r.assunto, text: r.texto, html: emHtml(r.texto) })
  });
  if (!x.ok) { const t = await x.text(); console.error('resend', x.status, t.slice(0, 300)); throw new Error('resend ' + x.status) }
  return para;
}

async function ehAdmin(token) {
  if (!token) return false;
  const u = await fetch(SUPA_URL + '/auth/v1/user', { headers: { apikey: PUB_KEY, Authorization: 'Bearer ' + token } });
  if (!u.ok) return false;
  const user = await u.json();
  if (!user || !user.id) return false;
  const p = await fetch(SUPA_URL + '/rest/v1/perfis?select=papel&id=eq.' + encodeURIComponent(user.id), { headers: { apikey: PUB_KEY, Authorization: 'Bearer ' + token } });
  const l = p.ok ? await p.json() : [];
  return Array.isArray(l) && l[0] && l[0].papel === 'admin';
}

module.exports = async (req, res) => {
  const auth = String(req.headers.authorization || '');
  const cron = !!process.env.CRON_SECRET && auth === 'Bearer ' + process.env.CRON_SECRET;
  if (!cron) {
    if (req.method !== 'POST') { res.status(401).json({ erro: 'Sem acesso.' }); return }
    let ok = false;
    try { ok = await ehAdmin(auth.replace(/^Bearer\s+/i, '')) } catch (_) {}
    if (!ok) { res.status(401).json({ erro: 'Só a Tia Liri pode mandar o resumo. Entre na agenda de novo.' }); return }
  }
  const falta = ['SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'RESUMO_PARA'].filter(k => !process.env[k]);
  if (falta.length) { res.status(500).json({ erro: 'Falta colocar na Vercel: ' + falta.join(', ') + '. Veja no Como usar, em Resumo da noite.' }); return }
  try {
    const r = await montar();
    const para = await enviar(r);
    res.status(200).json({ ok: true, assunto: r.assunto, aviso: 'Mandado para ' + para.join(', ') + '. Confira o e-mail (e o spam, na primeira vez).' });
  } catch (e) {
    console.error(e);
    res.status(502).json({ erro: /resend 40[13]/.test(e.message) ? 'O Resend não aceitou. Confira a RESEND_API_KEY e se o RESUMO_PARA é o mesmo e-mail da sua conta no Resend.' : 'Não deu para montar o resumo agora. Tente de novo daqui a pouco.' });
  }
};
