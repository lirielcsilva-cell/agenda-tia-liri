// Gera material de estudo (prova ou dia) e a lista "matéria para a prova" com o Claude.
// A chave fica só aqui no servidor (variável ANTHROPIC_API_KEY na Vercel); o navegador nunca vê.
// Só quem está logado na agenda e tem perfil na equipe consegue usar.

const SUPA_URL = process.env.SUPABASE_URL || 'https://tycvlqdcfpcrluvhxbfc.supabase.co';
const SUPA_KEY = process.env.SUPABASE_KEY || 'sb_publishable_n8tDhsKE3EFxVrAsxVNKCQ_pydE6sXd';
// Modelo do material. Opus 5.5 é o mesmo nível dos materiais feitos no chat do Claude.
// Para voltar ao mais barato, ponha MODELO_MATERIAL=claude-sonnet-5-5 na Vercel.
const MODELO = process.env.MODELO_MATERIAL || 'claude-opus-5-5';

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

const BASE = `Você é uma professora experiente que prepara material de estudo impresso para a Tia Liri Reforço Escolar (Ipatinga/MG).
Faça um material com o capricho de quem prepara a aula de um aluno que conhece: bonito, claro, no nível certo e com tudo certo no gabarito.
- Se precisar citar o nome, escreva sempre "Tia Liri Reforço Escolar" (nunca "escolinha").

ANTES DE ESCREVER (pense, não escreva isso na folha):
1. BNCC: confira o que a BNCC prevê para esse ano escolar e esse componente. O título de um capítulo ou o nome que a escola dá ao conteúdo nem sempre diz o que é: descubra o conteúdo de verdade e as habilidades da BNCC que ele trabalha (códigos como EF04MA09). Ajuste vocabulário, tamanho dos textos, números e dificuldade a esse ano. Se o ano não vier informado, deduza pelo conteúdo e diga o nível usado na nota para a professora.
2. Registros: use o que foi registrado nos atendimentos. Comece pelo que o aluno precisa revisar e pelo que teve dificuldade.
3. Resolva você mesma cada questão e confira cada conta, cada resposta e cada número do gabarito. Questão com duas respostas certas, ou sem resposta, não entra.

O PEDIDO DA PROFESSORA MANDA: se ela pedir quantidade de questões, tamanho, tipo de exercício, tema ou formato, siga o pedido dela mesmo que seja diferente do modelo abaixo. O modelo vale só para o que ela não disse.

Regras da folha:
- Português do Brasil, linguagem clara e acolhedora, falando direto com o aluno ("você"). Enunciados curtos, um comando por vez.
- Nada de "veja a página do livro": quem lê não tem o livro. Todo texto, tabela ou figura que a questão usa tem que estar na folha.
- Varie os tipos de questão (marcar, completar, ligar, verdadeiro ou falso, tabela, problema, resposta escrita, desenho) e vá do mais fácil para o mais difícil.
- Use figuras sempre que ajudarem a entender: gráficos e plano cartesiano, reta numérica, frações em pizza ou barra, figuras geométricas, relógio, mapas simples, esquemas de ciências, dinheiro, quadros de dezenas e unidades. Faça cada figura em SVG simples e correto (confira posições, medidas e rótulos).
- Na alfabetização (1º e 2º ano), letra grande, palavras com sílabas simples, espaço para escrever em linhas de caligrafia.
- Não invente dados pessoais do aluno além do nome.

FORMATO DA RESPOSTA: devolva SÓ um trecho de HTML (sem <html>, <head>, <body>, sem markdown, sem \`\`\`), usando apenas estas tags: h1, h2, h3, p, b, i, u, ul, ol, li, table, thead, tbody, tr, th, td, br, div, span, e svg para figuras.
Classes que você pode usar:
- <div class="cab"> com o cabeçalho logo no começo: título do material, nome do aluno, ano, matéria, data e um campo "Data: ___/___/___" se não houver data.
- <div class="caixa"> para resumos, explicações e "lembre-se".
- <div class="dica"> para uma dica curta. <div class="exemplo"> para um exemplo resolvido passo a passo.
- <div class="questao"> para cada questão, com o número em <b>.
- <div class="linhas l3"></div> para espaço de resposta escrita (l1 a l8 = número de linhas).
- <div class="caligrafia l3"></div> para linhas de caligrafia (alfabetização), l1 a l8.
- <div class="espaco e3"></div> para espaço livre de conta ou desenho (e1 a e8 = altura).
- <span class="quad"></span> para um quadradinho de marcar (V/F, múltipla escolha, checklist).
- <span class="lacuna"></span> para um espaço de completar dentro da frase.
- <div class="banco"> para um banco de palavras (as palavras separadas em <span>).
- <div class="duas"> para pôr itens curtos em duas colunas (cada item num <div>).
- <div class="figura"> com um <svg viewBox="..."> dentro. No SVG use só svg, g, line, rect, circle, ellipse, polyline, polygon, path, text, tspan, com atributos de desenho (x, y, width, height, cx, cy, r, rx, ry, x1, y1, x2, y2, points, d, fill, stroke, stroke-width, stroke-dasharray, font-size, font-weight, text-anchor, transform). Sem style, sem imagens, sem links. Cores suaves; o texto em preto.
- <div class="gabarito"> no FIM, para a professora. Ele sai numa folha separada, para ficar solta na impressão frente e verso. Começa com <div class="caixa"> "Para a professora": habilidades da BNCC trabalhadas (código e uma frase), o nível usado e o que observar. Depois as respostas de tudo, com a conta ou o raciocínio nas questões abertas.
Não use estilos inline, imagens, links nem scripts.`;

const MODELOS = {
  livre: `MODELO: ATIVIDADE (o que a professora pedir).
Faça exatamente o material que ela descreveu. Se ela não disser o tamanho, faça 2 páginas A4 sem contar o gabarito, com:
1. Cabeçalho (cab).
2. Uma explicação curta em caixa com exemplo resolvido, quando o conteúdo pedir (atividade de fixação pode ir direto aos exercícios).
3. Exercícios variados, do mais fácil para o mais difícil, com espaço de resposta.
4. Um desafio no fim, mais leve ou lúdico.
5. Gabarito (gabarito).`,
  prova: `MODELO: MATERIAL PARA A PROVA (revisão completa do conteúdo que vai cair).
Partes, nesta ordem:
1. Cabeçalho (cab) com "Material para a prova", nome, ano, matéria e data da prova (se houver).
2. "O que vai cair": checklist com quadradinhos (quad), um tópico por linha.
3. "Resumo para estudar": para cada tópico, explicação curta (2 a 5 frases) com um exemplo resolvido; dicas em caixa ou dica. Os pontos de dificuldade vêm primeiro. Use figura quando ajudar.
4. "Exercícios": de 6 a 8 questões, da mais fácil para a mais difícil, variando o tipo, com espaço de resposta.
5. "Minissimulado": 4 questões no estilo de prova da escola, misturando os tópicos.
6. Gabarito (gabarito).
Tamanho: até 3 páginas A4 sem contar o gabarito. Seja enxuta: resumos curtos, sem repetir explicação.`,
  preprova: `MODELO: PRÉ-PROVA (simulado para o aluno fazer sozinho em 30 minutos, na aula anterior à prova).
Partes, nesta ordem:
1. Cabeçalho (cab) com "Pré-prova", nome, ano, matéria, data da prova (se houver), "Tempo: 30 minutos" e um campo "Acertos: ____ de 10".
2. Uma linha de instrução curta: ler com calma, responder tudo, revisar antes de entregar.
3. 10 questões, numeradas de 1 a 10, no estilo de prova da escola, cobrindo todos os tópicos que vão cair (mais peso no que o aluno precisa revisar). Misture os tipos e use figura quando a prova da escola usaria (gráfico, tabela, mapa, figura geométrica). Dificuldade de fácil para difícil. Tudo precisa caber em 30 minutos para esse ano escolar.
4. Gabarito (gabarito): para cada questão, a resposta e, entre parênteses, o tópico que ela confere. No fim, "Se errou, revisar antes da prova:" com os tópicos ligados às questões mais difíceis.
Nada de resumo nem explicação na folha do aluno: é só a prova.
Tamanho: 2 páginas A4 sem contar o gabarito.`,
  diario: `MODELO: MATERIAL DE ESTUDO DO DIA (reforço curto do que foi estudado no atendimento).
Partes, nesta ordem:
1. Cabeçalho (cab) com "Estudo do dia", nome, ano, matéria e data.
2. "Relembrando": explicação curta do conteúdo do dia (até 6 frases) com 1 ou 2 exemplos, numa caixa.
3. "Praticando": de 4 a 6 exercícios, do mais fácil para o mais difícil, com espaço de resposta. Se houve ponto para revisar, pelo menos 2 exercícios sobre ele.
4. "Desafio": 1 atividade mais leve ou lúdica sobre o mesmo conteúdo (adivinha, cruzadinha simples em tabela, ligar, desenhar e explicar, inventar um exemplo).
5. "Como foi hoje" (para a professora): três quadradinhos "Entendeu bem / Com ajuda / Com dificuldade" e 2 linhas para anotar.
6. Gabarito (gabarito).
Tamanho: 1 a 2 páginas A4 sem contar o gabarito.`
};

const AJUSTE = `Abaixo está um material que você já fez e o ajuste que a professora pediu.
Refaça o material inteiro com o ajuste, mantendo o que ela não pediu para mudar, e devolva o HTML completo no mesmo formato (com o gabarito atualizado no fim). Confira de novo todas as respostas.`;

const NOMES = { livre: 'Atividade', prova: 'Material para a prova', preprova: 'Pré-prova', diario: 'Estudo do dia' };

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
    maxTok = 4000;
  } else if (MODELOS[tipo] || (tipo === 'ajuste' && MODELOS[b.base])) {
    const base = tipo === 'ajuste' ? b.base : tipo;
    system = BASE + '\n\n' + MODELOS[base];
    const ehProva = base === 'prova' || base === 'preprova';
    pedido = [
      `Tipo de material: ${NOMES[base]}`,
      `Aluno: ${corta(b.aluno, 80) || 'sem aluno (material para a turma)'}`,
      `Ano / série: ${corta(b.ano, 40) || 'não informado'}`,
      b.escola ? `Escola: ${corta(b.escola, 80)}` : '',
      `Matéria: ${corta(b.materia, 40) || 'não informada'}`,
      b.data ? `${ehProva ? 'Data da prova' : 'Data'}: ${corta(b.data, 20)}` : '',
      b.assunto ? `${ehProva ? 'O que vai cair (segundo a escola)' : 'Conteúdo'}: ${corta(b.assunto, 2000)}` : '',
      b.pedidoExtra ? `PEDIDO DA PROFESSORA (vale mais que o modelo): ${corta(b.pedidoExtra, 3000)}` : '',
      '',
      'REGISTROS DOS ATENDIMENTOS:',
      corta(b.registros, 30000) || '(nenhum registro)'
    ].filter(x => x !== '').join('\n');
    if (tipo === 'ajuste') {
      pedido += `\n\n${AJUSTE}\n\nAJUSTE PEDIDO: ${corta(b.ajuste, 3000)}\n\nMATERIAL ATUAL (HTML):\n${corta(b.htmlAtual, 80000)}`;
    }
    maxTok = base === 'diario' ? 20000 : 32000;
  } else {
    res.status(400).json({ erro: 'Tipo de material desconhecido.' }); return;
  }

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'server-side-fallback-2026-07-01'
      },
      body: JSON.stringify({
        model: MODELO, max_tokens: maxTok, system,
        thinking: { type: 'adaptive' },
        output_config: { effort: tipo === 'lista' ? 'low' : 'high' },
        fallbacks: 'default',
        stream: true,
        messages: [{ role: 'user', content: pedido }]
      })
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      const m = (j.error && j.error.message) || '';
      const semCredito = /credit|balance|billing/i.test(m);
      console.error('Anthropic', r.status, m);
      res.status(502).json({ erro: semCredito ? 'Acabaram os créditos do Claude. A Tia Liri precisa colocar mais no console.' : r.status === 401 ? 'A chave do Claude na Vercel não está valendo. Confira a ANTHROPIC_API_KEY.' : 'O Claude não respondeu agora. Tente de novo daqui a pouco.' });
      return;
    }
    // Resposta em partes (stream): junta só o texto, sem a parte em que o Claude pensa.
    let txt = '', parada = '', erroStream = '', resto = '';
    const dec = new TextDecoder();
    for await (const pedaco of r.body) {
      resto += dec.decode(pedaco, { stream: true });
      let i;
      while ((i = resto.indexOf('\n')) >= 0) {
        const linha = resto.slice(0, i).trim(); resto = resto.slice(i + 1);
        if (!linha.startsWith('data:')) continue;
        let ev; try { ev = JSON.parse(linha.slice(5)); } catch (_) { continue; }
        if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') txt += ev.delta.text;
        else if (ev.type === 'message_delta' && ev.delta && ev.delta.stop_reason) parada = ev.delta.stop_reason;
        else if (ev.type === 'error') erroStream = (ev.error && ev.error.message) || 'erro';
      }
    }
    if (erroStream) {
      console.error('Anthropic stream', erroStream);
      res.status(502).json({ erro: /overload/i.test(erroStream) ? 'O Claude está ocupado agora. Tente de novo daqui a pouco.' : 'O Claude não terminou o material. Tente de novo.' }); return;
    }
    if (parada === 'refusal') {
      res.status(502).json({ erro: 'O Claude não quis fazer esse material. Tente escrever o pedido de outro jeito.' }); return;
    }
    const texto = txt.replace(/^```(?:html)?\s*|\s*```$/g, '').trim();
    res.status(200).json({ texto, cortado: parada === 'max_tokens' });
  } catch (e) {
    console.error(e);
    res.status(502).json({ erro: 'Não deu para falar com o Claude agora. Tente de novo.' });
  }
};
