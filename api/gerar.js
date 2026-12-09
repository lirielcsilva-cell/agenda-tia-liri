// Gera material de estudo (prova ou dia) e a lista "matéria para a prova" com o Claude.
// A chave fica só aqui no servidor (variável ANTHROPIC_API_KEY na Vercel); o navegador nunca vê.
// Só quem está logado na agenda e tem perfil na equipe consegue usar.

const SUPA_URL = process.env.SUPABASE_URL || 'https://tycvlqdcfpcrluvhxbfc.supabase.co';
const SUPA_KEY = process.env.SUPABASE_KEY || 'sb_publishable_n8tDhsKE3EFxVrAsxVNKCQ_pydE6sXd';
const MODELO = process.env.MODELO_MATERIAL || 'claude-sonnet-5-5';

const corta = (s, n) => String(s || '').slice(0, n);

async function membro(token) {
  if (!token) return null;
  const h = { apikey: SUPA_KEY, Authorization: 'Bearer ' + token };
  const u = await fetch(SUPA_URL + '/auth/v1/user', { headers: h });
  if (!u.ok) return null;
  const user = await u.json();
  if (!user || !user.id) return null;
  const p = await fetch(SUPA_URL + '/rest/v1/perfis?select=id&id=eq.' + encodeURIComponent(user.id), { headers: h });
  if (!p.ok) return null;
  const l = await p.json();
  return Array.isArray(l) && l.length ? user.id : null;
}

const BASE = `Você prepara material de estudo para a Tia Liri Reforço Escolar (Ipatinga/MG).
- Se precisar citar o nome, escreva sempre "Tia Liri Reforço Escolar" (nunca "escolinha").
Regras gerais:
- Siga a BNCC para o ano/série informado: confira o que a base prevê para esse ano e componente e mantenha o nível certo de vocabulário, tamanho de texto e dificuldade. Se o ano não vier informado, deduza pelo conteúdo e escreva o nível usado no cabeçalho.
- Use o que foi registrado nos atendimentos: comece pelo que o aluno precisa revisar e pelo que ele teve dificuldade.
- Português do Brasil, linguagem clara e acolhedora, falando direto com o aluno ("você"). Nada de páginas do livro: quem lê não tem o livro.
- Fatos e respostas corretos. Confira cada conta e cada resposta do gabarito.
- Não invente dados pessoais do aluno além do nome.

FORMATO DA RESPOSTA: devolva SÓ um trecho de HTML (sem <html>, <head>, <body>, sem markdown, sem \`\`\`), usando apenas estas tags: h1, h2, h3, p, b, i, u, ul, ol, li, table, thead, tbody, tr, th, td, br, div, span.
Classes que você pode usar:
- <div class="cab"> com o cabeçalho (nome do aluno, ano, matéria, data) logo no começo.
- <div class="caixa"> para resumos, dicas e "lembre-se".
- <div class="questao"> para cada questão, com o número em <b>.
- <div class="linhas l3"></div> para espaço de resposta escrita (l1 a l6 = número de linhas).
- <span class="quad"></span> para um quadradinho de marcar (V/F, múltipla escolha, checklist).
- <div class="gabarito"> para o gabarito (vai começar numa página separada, para a professora).
Não use estilos inline, imagens, links nem scripts.`;

const MODELOS = {
  prova: `MODELO: MATERIAL PARA A PROVA (revisão completa do conteúdo que vai cair).
Partes, nesta ordem:
1. Cabeçalho (cab) com "Material para a prova", nome, ano, matéria e data da prova (se houver).
2. "O que vai cair": checklist com quadradinhos (quad), um tópico por linha.
3. "Resumo para estudar": para cada tópico, explicação curta (2 a 5 frases) com um exemplo resolvido; dicas em caixa. Os pontos de dificuldade vêm primeiro.
4. "Exercícios": de 6 a 8 questões, da mais fácil para a mais difícil, variando o tipo (marcar, completar, verdadeiro ou falso, ligar, resposta escrita), com espaço de resposta.
5. "Minissimulado": 4 questões no estilo de prova da escola, misturando os tópicos.
6. Gabarito (gabarito) com as respostas de tudo e, nas questões abertas, o que se espera na resposta.
Tamanho: no máximo 2 páginas A4 sem contar o gabarito. Seja enxuto: resumos curtos, sem repetir explicação.`,
  preprova: `MODELO: PRÉ-PROVA (simulado para o aluno fazer sozinho em 30 minutos, na aula anterior à prova).
Partes, nesta ordem:
1. Cabeçalho (cab) com "Pré-prova", nome, ano, matéria, data da prova (se houver), "Tempo: 30 minutos" e um campo "Acertos: ____ de 10".
2. Uma linha de instrução curta: ler com calma, responder tudo, revisar antes de entregar.
3. EXATAMENTE 10 questões, numeradas de 1 a 10, no estilo de prova da escola, cobrindo todos os tópicos que vão cair (mais peso no que o aluno precisa revisar). Misture os tipos: múltipla escolha (a, b, c, d com quadradinho), verdadeiro ou falso, completar, ligar (em tabela) e algumas de resposta escrita com espaço de linhas. Dificuldade de fácil para difícil. Tudo precisa caber em 30 minutos para esse ano escolar: enunciados curtos e diretos.
4. Gabarito (gabarito) para a professora: para cada questão, a resposta e, entre parênteses, o tópico que ela confere. No fim, uma linha "Se errou, revisar antes da prova:" com os tópicos ligados às questões mais difíceis.
Nada de resumo nem explicação na folha do aluno: é só a prova.
Tamanho: 2 páginas A4 sem contar o gabarito.`,
  diario: `MODELO: MATERIAL DE ESTUDO DO DIA (reforço curto do que foi estudado no atendimento).
Partes, nesta ordem:
1. Cabeçalho (cab) com "Estudo do dia", nome, ano, matéria e data.
2. "Relembrando": explicação curta do conteúdo do dia (até 6 frases) com 1 ou 2 exemplos, numa caixa.
3. "Praticando": de 3 a 5 exercícios, do mais fácil para o mais difícil, com espaço de resposta. Se houve ponto para revisar, pelo menos 2 exercícios sobre ele.
4. "Desafio": 1 atividade mais leve ou lúdica sobre o mesmo conteúdo (adivinha, cruzadinha simples em tabela, ligar, desenhar e explicar, inventar um exemplo).
5. "Como foi hoje" (para a professora): três quadradinhos "Entendeu bem / Com ajuda / Com dificuldade" e 2 linhas para anotar.
6. Gabarito (gabarito) curto.
Tamanho: 1 página A4 sem contar o gabarito.`
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ erro: 'Use POST.' }); return; }
  if (!process.env.ANTHROPIC_API_KEY) { res.status(500).json({ erro: 'A chave do Claude ainda não foi colocada na Vercel (ANTHROPIC_API_KEY).' }); return; }

  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  let uid = null;
  try { uid = await membro(token); } catch (_) {}
  if (!uid) { res.status(401).json({ erro: 'Entre na agenda de novo para gerar material.' }); return; }

  const b = req.body || {};
  const tipo = b.tipo;
  let system, pedido, maxTok;

  if (tipo === 'lista') {
    system = 'Você ajuda uma professora de reforço escolar a organizar a matéria da prova.';
    pedido = corta(b.pedido, 62000);
    maxTok = 1500;
  } else if (MODELOS[tipo]) {
    system = BASE + '\n\n' + MODELOS[tipo];
    pedido = [
      `Aluno: ${corta(b.aluno, 80)}`,
      `Ano / série: ${corta(b.ano, 40) || 'não informado'}`,
      b.escola ? `Escola: ${corta(b.escola, 80)}` : '',
      `Matéria: ${corta(b.materia, 40) || 'não informada'}`,
      b.data ? `${tipo !== 'diario' ? 'Data da prova' : 'Data do atendimento'}: ${corta(b.data, 20)}` : '',
      b.assunto ? `${tipo !== 'diario' ? 'O que vai cair (segundo a escola)' : 'Conteúdo do dia'}: ${corta(b.assunto, 2000)}` : '',
      b.pedidoExtra ? `Pedido da professora: ${corta(b.pedidoExtra, 600)}` : '',
      '',
      'REGISTROS DOS ATENDIMENTOS:',
      corta(b.registros, 30000) || '(nenhum registro)'
    ].filter(x => x !== '').join('\n');
    maxTok = tipo === 'diario' ? 5000 : 9000;
  } else {
    res.status(400).json({ erro: 'Tipo de material desconhecido.' }); return;
  }

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({ model: MODELO, max_tokens: maxTok, system, messages: [{ role: 'user', content: pedido }] })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const m = (j.error && j.error.message) || '';
      const semCredito = /credit|balance|billing/i.test(m);
      console.error('Anthropic', r.status, m);
      res.status(502).json({ erro: semCredito ? 'Acabaram os créditos do Claude. A Tia Liri precisa colocar mais no console.' : r.status === 401 ? 'A chave do Claude na Vercel não está valendo. Confira a ANTHROPIC_API_KEY.' : 'O Claude não respondeu agora. Tente de novo daqui a pouco.' });
      return;
    }
    const texto = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').replace(/^```(?:html)?\s*|\s*```$/g, '').trim();
    res.status(200).json({ texto, cortado: j.stop_reason === 'max_tokens' });
  } catch (e) {
    console.error(e);
    res.status(502).json({ erro: 'Não deu para falar com o Claude agora. Tente de novo.' });
  }
};
