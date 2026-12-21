// Liga o app ao Supabase: login, banco de dados ao vivo, perfis da equipe e fotos.
// Mantém o mesmo jeito de usar que o app tinha dentro do Claude (db, user, assets).
(function () {
  const recuperando = /type=(recovery|invite)/.test(location.hash);
  const cfg = window.TIA_LIRI_CONFIG || {};
  const pronto = cfg.supabaseUrl && cfg.supabaseKey && !/COLE_AQUI/.test(cfg.supabaseUrl + cfg.supabaseKey);
  const sb = pronto ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;

  const semPermissao = e => e && (e.code === '42501' || /row-level security|permission denied/i.test(e.message || ''));
  function checa(error) {
    if (!error) return;
    const err = new Error(error.message || 'Erro ao salvar');
    if (semPermissao(error)) err.code = 'invalid_argument';
    throw err;
  }

  function criarDb(uid) {
    const cache = {}, ouvintes = {}, carregado = {};
    const mapa = col => (cache[col] = cache[col] || new Map());
    const foto = col => ({ docs: [...mapa(col).entries()].map(([id, data]) => ({ id, data: () => data })) });
    const avisa = col => { if (carregado[col]) (ouvintes[col] || []).forEach(o => { try { o(foto(col)) } catch (e) { console.error(e) } }) };
    const aplica = (col, id, data) => { if (data == null) mapa(col).delete(id); else mapa(col).set(id, data); avisa(col) };

    sb.channel('docs-ao-vivo')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
        if (p.eventType === 'DELETE') { if (p.old && p.old.col) aplica(p.old.col, p.old.id, null) }
        else if (p.new && p.new.col) aplica(p.new.col, p.new.id, p.new.data);
      })
      .subscribe(st => { if (st === 'SUBSCRIBED') Object.keys(carregado).forEach(carregar) });

    async function carregar(col) {
      const m = new Map();
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from('docs').select('id,data').eq('col', col).range(de, de + 999);
        if (error) throw error;
        data.forEach(r => m.set(r.id, r.data));
        if (data.length < 1000) break;
      }
      cache[col] = m; carregado[col] = true; avisa(col);
    }

    function doc(path) {
      const [col, id] = path.split('/');
      return {
        id, path,
        async get() {
          const { data, error } = await sb.from('docs').select('data').eq('col', col).eq('id', id).maybeSingle();
          checa(error);
          return { exists: !!data, id, data: () => data && data.data };
        },
        async set(obj) {
          const v = JSON.parse(JSON.stringify(obj));
          const { error } = await sb.from('docs').upsert({ col, id, data: v });
          checa(error); aplica(col, id, v);
        },
        async update(patch) {
          const { data, error } = await sb.rpc('doc_merge', { p_col: col, p_id: id, p_patch: JSON.parse(JSON.stringify(patch)) });
          checa(error); aplica(col, id, data);
        },
        async delete() {
          const { error } = await sb.from('docs').delete().eq('col', col).eq('id', id);
          checa(error); aplica(col, id, null);
        }
      };
    }

    function collection(col) {
      const api = {
        doc: id => doc(col + '/' + (id || crypto.randomUUID())),
        add: async o => { const d = doc(col + '/' + crypto.randomUUID()); await d.set(o); return d },
        limit: () => api,
        onSnapshot(fn, erro) {
          (ouvintes[col] = ouvintes[col] || []).push(fn);
          if (carregado[col]) fn(foto(col));
          else carregar(col).catch(e => { console.error(e); erro && erro(e) });
          return () => { ouvintes[col] = (ouvintes[col] || []).filter(f => f !== fn) };
        }
      };
      return api;
    }
    return { doc, collection };
  }

  function criarUser(uid, perfil) {
    return {
      can: async () => true,
      canEdit: async () => perfil.papel === 'admin',
      id: async () => uid,
      async profiles(ids) {
        const { data } = await sb.from('perfis').select('id,nome').in('id', ids);
        const r = {};
        (data || []).forEach(p => r[p.id] = { name: p.nome, isMe: p.id === uid });
        return r;
      }
    };
  }

  const urls = {};
  function urlFoto(id, depois) {
    if (urls[id]) return urls[id];
    if (urls[id] === undefined) {
      urls[id] = '';
      sb.storage.from('fotos').createSignedUrl(id, 60 * 60 * 12).then(r => {
        if (r.data) { urls[id] = r.data.signedUrl; depois && depois() }
      });
    }
    return '';
  }
  const assets = {
    async upload(f) {
      const ext = (f.name.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
      const caminho = new Date().toISOString().slice(0, 7) + '/' + crypto.randomUUID() + ext;
      const { error } = await sb.storage.from('fotos').upload(caminho, f, { contentType: f.type });
      checa(error);
      return { id: caminho };
    }
  };

  async function iniciar() {
    if (!sb) return { erro: 'config' };
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return { login: true };
    const uid = session.user.id;
    let { data: perfil } = await sb.from('perfis').select('*').eq('id', uid).maybeSingle();
    if (!perfil) return { erro: 'perfil' };
    return { uid, perfil, db: criarDb(uid), user: criarUser(uid, perfil), assets };
  }

  async function entrar(email, senha) {
    const { error } = await sb.auth.signInWithPassword({ email, password: senha });
    if (error) throw error;
  }
  async function sair() { await sb.auth.signOut(); location.reload() }
  async function salvarNome(uid, nome) {
    const { error } = await sb.from('perfis').update({ nome }).eq('id', uid);
    if (error) throw error;
  }
  async function esqueci(email) {
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) throw error;
  }
  async function novaSenha(senha) {
    const { error } = await sb.auth.updateUser({ password: senha });
    if (error) throw error;
  }
  function aoRecuperarSenha(fn) {
    if (recuperando) setTimeout(fn, 0);
    if (sb) sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') fn() });
  }

  // Material de estudo: pede ao servidor (/api/gerar), que fala com o Claude com a chave guardada na Vercel.
  async function gerar(dados) {
    if (!sb) throw new Error('Sem conexão com o banco.');
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error('Entre na agenda de novo para gerar material.');
    let r;
    try {
      r = await fetch('/api/gerar', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify(dados)
      });
    } catch (_) { throw new Error('Sem internet agora. Tente de novo.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Não deu para gerar agora. Tente de novo.');
    return j;
  }

  // Resumo da noite: pede ao servidor para mandar agora o e-mail de teste (só a Tia Liri).
  async function resumoTeste() {
    if (!sb) throw new Error('Sem conexão com o banco.');
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error('Entre na agenda de novo.');
    let r;
    try {
      r = await fetch('/api/resumo-noite', { method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token } });
    } catch (_) { throw new Error('Sem internet agora. Tente de novo.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Não deu para mandar agora. Tente de novo.');
    return j;
  }

  window.TiaLiri = { recuperando, iniciar, entrar, sair, salvarNome, esqueci, novaSenha, aoRecuperarSenha, urlFoto, gerar, resumoTeste };
})();
