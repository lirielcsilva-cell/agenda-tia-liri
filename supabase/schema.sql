-- Agenda Tia Liri: banco de dados no Supabase
-- Cole tudo isto no SQL Editor do Supabase e clique em "Run". Pode rodar de novo sem problema.

-- 1) Perfis: quem pode entrar e o papel de cada um
create table if not exists public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  papel text not null default 'equipe' check (papel in ('admin','equipe')),
  criado_em timestamptz not null default now()
);

-- 2) Documentos do app (alunos, dias, quadro, tarefas, colonia, privado)
create table if not exists public.docs (
  col text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (col, id)
);

-- 3) Histórico de alterações: quem mudou o quê e quando (só a Tia Liri vê)
create table if not exists public.historico (
  n bigserial primary key,
  col text not null,
  doc_id text not null,
  acao text not null,
  por uuid,
  em timestamptz not null default now(),
  antes jsonb,
  depois jsonb
);
create index if not exists historico_doc on public.historico (col, doc_id, em desc);

-- Funções de apoio
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and papel = 'admin');
$$;

create or replace function public.is_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid());
$$;

-- Junta objetos sem apagar o que já existia (listas são trocadas inteiras)
create or replace function public.jsonb_merge(a jsonb, b jsonb) returns jsonb
language sql immutable as $$
  select case
    when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then
      coalesce((
        select jsonb_object_agg(k,
          case when a ? k and b ? k then public.jsonb_merge(a -> k, b -> k)
               when b ? k then b -> k else a -> k end)
        from (select jsonb_object_keys(a) k union select jsonb_object_keys(b)) ks
      ), '{}'::jsonb)
    else b end;
$$;

-- Atualiza parte de um documento de uma vez só (evita uma pessoa apagar o registro da outra)
create or replace function public.doc_merge(p_col text, p_id text, p_patch jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare r jsonb;
begin
  insert into public.docs (col, id, data) values (p_col, p_id, p_patch)
  on conflict (col, id) do update set data = public.jsonb_merge(public.docs.data, excluded.data)
  returning data into r;
  return r;
end $$;

-- Marca quem alterou e guarda no histórico
create or replace function public.docs_marca() returns trigger
language plpgsql as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists docs_auditoria on public.docs;
drop trigger if exists docs_marca on public.docs;
create trigger docs_marca before insert or update on public.docs
  for each row execute function public.docs_marca();

create or replace function public.docs_auditoria() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.historico (col, doc_id, acao, por, antes) values (old.col, old.id, 'apagou', auth.uid(), old.data);
  elsif tg_op = 'INSERT' then
    insert into public.historico (col, doc_id, acao, por, depois) values (new.col, new.id, 'criou', auth.uid(), new.data);
  elsif new.data is distinct from old.data then
    insert into public.historico (col, doc_id, acao, por, antes, depois) values (new.col, new.id, 'alterou', auth.uid(), old.data, new.data);
  end if;
  return null;
end $$;
create trigger docs_auditoria after insert or update or delete on public.docs
  for each row execute function public.docs_auditoria();

-- Cada conta nova vira perfil. A primeira conta criada é a da Tia Liri (admin).
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome, papel)
  values (new.id, '', case when exists (select 1 from public.perfis) then 'equipe' else 'admin' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists novo_usuario on auth.users;
create trigger novo_usuario after insert on auth.users
  for each row execute function public.novo_usuario();

-- Regras de acesso
alter table public.perfis enable row level security;
alter table public.docs enable row level security;
alter table public.historico enable row level security;

drop policy if exists perfis_ler on public.perfis;
create policy perfis_ler on public.perfis for select to authenticated using (public.is_membro());
drop policy if exists perfis_mudar_nome on public.perfis;
create policy perfis_mudar_nome on public.perfis for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (public.is_admin() or (id = auth.uid() and papel = (select p.papel from public.perfis p where p.id = auth.uid())));

-- A equipe vê e mexe em tudo, menos na coleção "privado" (CPF, contrato, pagamentos)
drop policy if exists docs_ler on public.docs;
create policy docs_ler on public.docs for select to authenticated
  using (public.is_membro() and (col <> 'privado' or public.is_admin()));
drop policy if exists docs_criar on public.docs;
create policy docs_criar on public.docs for insert to authenticated
  with check (public.is_membro() and (col <> 'privado' or public.is_admin()));
drop policy if exists docs_alterar on public.docs;
create policy docs_alterar on public.docs for update to authenticated
  using (public.is_membro() and (col <> 'privado' or public.is_admin()))
  with check (public.is_membro() and (col <> 'privado' or public.is_admin()));
drop policy if exists docs_apagar on public.docs;
create policy docs_apagar on public.docs for delete to authenticated
  using (public.is_membro() and (col <> 'privado' or public.is_admin()));

drop policy if exists historico_ler on public.historico;
create policy historico_ler on public.historico for select to authenticated using (public.is_admin());

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.docs to authenticated;
grant select, update on public.perfis to authenticated;
grant select on public.historico to authenticated;
grant execute on function public.doc_merge(text, text, jsonb) to authenticated;
grant execute on function public.jsonb_merge(jsonb, jsonb) to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_membro() to authenticated;

-- Atualização ao vivo (o que uma professora marca aparece na hora para as outras)
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- Fotos e documentos (pasta privada)
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', false)
  on conflict (id) do nothing;
drop policy if exists fotos_ler on storage.objects;
create policy fotos_ler on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.is_membro());
drop policy if exists fotos_enviar on storage.objects;
create policy fotos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.is_membro());
drop policy if exists fotos_apagar on storage.objects;
create policy fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (public.is_admin() or owner = auth.uid()));
