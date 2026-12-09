# Agenda Tia Liri

App da escolinha Tia Liri (hotelzinho, contraturno, reforço escolar e colônia de férias): presença do dia, registro dos atendimentos, fichas de alunos e famílias, histórico para os pais, colônia, quadro de tarefas e financeiro.

## Como funciona

- **Site**: arquivos simples (`index.html`, `backend.js`, `config.js`), publicados pela Vercel.
- **Banco de dados e login**: Supabase.
  - Cada pessoa entra com o próprio e-mail e senha.
  - A primeira conta criada é a da Tia Liri (admin): vê tudo, inclusive CPF, endereço, contrato, pagamentos e a aba Financeiro.
  - As contas seguintes são da equipe: veem e registram presença, atendimentos, colônia e quadro, mas não os dados pessoais e financeiros.
  - Toda alteração fica guardada na tabela `historico` (quem mudou, quando, como estava antes e como ficou).
- **Fotos e documentos**: pasta privada `fotos` no Supabase Storage.

## Colocar no ar (uma vez só)

1. **Supabase**: criar o projeto (região São Paulo). Em **SQL Editor**, colar o conteúdo de `supabase/schema.sql` e clicar em **Run**.
2. Em **Authentication → Sign In / Providers**, desligar **Allow new users to sign up** (assim só entra quem a Tia Liri cadastrar).
3. Em **Authentication → Users → Add user**, criar a conta da Tia Liri primeiro (marcar **Auto Confirm User**). Depois, a da equipe.
4. Em **Project Settings → API**, copiar a **Project URL** e a chave **anon public** para o `config.js`.
5. Em **Authentication → URL Configuration**, colocar o endereço do site em **Site URL** (para o link de "Esqueci a senha" funcionar).
6. **Vercel**: **Add New → Project**, escolher este repositório do GitHub e clicar em **Deploy**. Não precisa configurar nada.

Depois disso, cada mudança enviada ao GitHub vai para o ar sozinha.

## Atalho no celular

- Android: abrir o site no Chrome → três pontinhos → **Adicionar à tela inicial**.
- iPhone: abrir no Safari → compartilhar → **Adicionar à Tela de Início**.
