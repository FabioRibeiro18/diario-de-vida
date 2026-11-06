-- Partilha da Casa (lista de compras, despensa e lojas) entre duas contas.
-- Só se lê e escreve através das funções: as tabelas não aceitam escrita direta.
create table public.casa_partilhada (
  id uuid primary key default gen_random_uuid(),
  dados jsonb not null default '{}'::jsonb,
  versao bigint not null default 1,
  criada_por uuid not null references auth.users(id) on delete cascade,
  atualizado_em timestamptz not null default now()
);

create table public.casa_membros (
  casa_id uuid not null references public.casa_partilhada(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  entrou_em timestamptz not null default now(),
  primary key (casa_id, user_id),
  unique (user_id)
);

create table public.casa_convites (
  codigo_hash text primary key,
  casa_id uuid not null references public.casa_partilhada(id) on delete cascade,
  criado_por uuid not null references auth.users(id) on delete cascade,
  expira_em timestamptz not null,
  usado_em timestamptz
);
create index casa_convites_casa_idx on public.casa_convites (casa_id);
create index casa_partilhada_criada_por_idx on public.casa_partilhada (criada_por);
create index casa_convites_criado_por_idx on public.casa_convites (criado_por);

alter table public.casa_partilhada enable row level security;
alter table public.casa_membros enable row level security;
alter table public.casa_convites enable row level security;
-- sem políticas: ninguém acede diretamente; as funções abaixo verificam quem pede

revoke all on public.casa_partilhada, public.casa_membros, public.casa_convites from anon, authenticated;

create function public.casa_id_do_utilizador(p_uid uuid) returns uuid
language sql stable security definer set search_path = ''
as $$ select casa_id from public.casa_membros where user_id = p_uid $$;
revoke all on function public.casa_id_do_utilizador(uuid) from public, anon, authenticated;

create function public.ler_casa() returns table (id uuid, dados jsonb, versao bigint, membros integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sem sessão' using errcode = '28000'; end if;
  return query
    select c.id, c.dados, c.versao, (select count(*)::integer from public.casa_membros m where m.casa_id = c.id)
    from public.casa_partilhada c
    where c.id = public.casa_id_do_utilizador(uid);
end $$;

create function public.criar_casa(p_dados jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  nova uuid;
begin
  if uid is null then raise exception 'sem sessão' using errcode = '28000'; end if;
  if public.casa_id_do_utilizador(uid) is not null then raise exception 'já partilhas uma casa' using errcode = 'P0001'; end if;
  if pg_column_size(p_dados) > 2000000 then raise exception 'dados demasiado grandes' using errcode = 'P0001'; end if;
  insert into public.casa_partilhada (dados, criada_por) values (coalesce(p_dados, '{}'::jsonb), uid) returning id into nova;
  insert into public.casa_membros (casa_id, user_id) values (nova, uid);
  return nova;
end $$;

-- Devolve a nova versão, ou null se outro computador gravou entretanto
create function public.gravar_casa(p_dados jsonb, p_versao bigint) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  nova bigint;
begin
  if uid is null then raise exception 'sem sessão' using errcode = '28000'; end if;
  if p_dados is null or pg_column_size(p_dados) > 2000000 then raise exception 'dados inválidos' using errcode = 'P0001'; end if;
  update public.casa_partilhada c
    set dados = p_dados, versao = c.versao + 1, atualizado_em = now()
    where c.id = public.casa_id_do_utilizador(uid) and c.versao = p_versao
    returning c.versao into nova;
  return nova;
end $$;

-- O código só existe em claro nesta resposta; guarda-se o resumo. Vale 24 horas e uma só vez.
create function public.criar_convite_casa() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  casa uuid;
  alfabeto constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  bytes bytea := extensions.gen_random_bytes(10);
  codigo text := '';
begin
  if uid is null then raise exception 'sem sessão' using errcode = '28000'; end if;
  casa := public.casa_id_do_utilizador(uid);
  if casa is null then raise exception 'ainda não há casa' using errcode = 'P0001'; end if;
  for i in 0..9 loop
    codigo := codigo || substr(alfabeto, 1 + (get_byte(bytes, i) % 31), 1);
  end loop;
  delete from public.casa_convites where casa_id = casa;
  insert into public.casa_convites (codigo_hash, casa_id, criado_por, expira_em)
    values (encode(extensions.digest(codigo, 'sha256'), 'hex'), casa, uid, now() + interval '24 hours');
  return codigo;
end $$;

-- Devolve false se o código não servir; não diz porquê, para não ajudar quem tente adivinhar
create function public.entrar_casa(p_codigo text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  convite public.casa_convites%rowtype;
begin
  if uid is null then raise exception 'sem sessão' using errcode = '28000'; end if;
  if public.casa_id_do_utilizador(uid) is not null then raise exception 'já partilhas uma casa' using errcode = 'P0001'; end if;
  select * into convite from public.casa_convites
    where codigo_hash = encode(extensions.digest(upper(trim(coalesce(p_codigo, ''))), 'sha256'), 'hex')
      and usado_em is null and expira_em > now()
    for update;
  if not found then return false; end if;
  -- esta casa é para duas pessoas
  if (select count(*) from public.casa_membros where casa_id = convite.casa_id) >= 2 then return false; end if;
  insert into public.casa_membros (casa_id, user_id) values (convite.casa_id, uid);
  update public.casa_convites set usado_em = now() where codigo_hash = convite.codigo_hash;
  return true;
end $$;

-- Quem sai guarda a sua cópia neste computador. Sem ninguém, a casa apaga-se.
create function public.sair_casa() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  casa uuid;
begin
  if uid is null then raise exception 'sem sessão' using errcode = '28000'; end if;
  casa := public.casa_id_do_utilizador(uid);
  if casa is null then return; end if;
  delete from public.casa_membros where user_id = uid;
  delete from public.casa_convites where casa_id = casa;
  if not exists (select 1 from public.casa_membros where casa_id = casa) then
    delete from public.casa_partilhada where id = casa;
  end if;
end $$;

revoke all on function public.ler_casa() from public, anon;
revoke all on function public.criar_casa(jsonb) from public, anon;
revoke all on function public.gravar_casa(jsonb, bigint) from public, anon;
revoke all on function public.criar_convite_casa() from public, anon;
revoke all on function public.entrar_casa(text) from public, anon;
revoke all on function public.sair_casa() from public, anon;
grant execute on function public.ler_casa() to authenticated;
grant execute on function public.criar_casa(jsonb) to authenticated;
grant execute on function public.gravar_casa(jsonb, bigint) to authenticated;
grant execute on function public.criar_convite_casa() to authenticated;
grant execute on function public.entrar_casa(text) to authenticated;
grant execute on function public.sair_casa() to authenticated;
