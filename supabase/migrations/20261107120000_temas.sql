-- Temas a acompanhar (ex.: fila de uma consulta no hospital).
-- Cada tema é de quem o cria; se for partilhado, quem está na mesma casa também o vê e edita.
-- As notas guardam o ponto de situação ao longo do tempo; "origem" distingue o que veio da app
-- do que um assistente externo (Hermes) venha a registar.
create table public.temas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  partilhado boolean not null default false,
  titulo text not null check (char_length(titulo) between 1 and 200),
  descricao text not null default '' check (char_length(descricao) <= 4000),
  contacto text not null default '' check (char_length(contacto) <= 1000),
  estado text not null default 'ativo' check (estado in ('ativo', 'pausado', 'resolvido')),
  frequencia_dias integer not null default 30 check (frequencia_dias between 1 and 366),
  proxima_verificacao date,
  aviso_email boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index temas_user_idx on public.temas (user_id);

create table public.temas_notas (
  id uuid primary key default gen_random_uuid(),
  tema_id uuid not null references public.temas(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null default current_date,
  texto text not null check (char_length(texto) between 1 and 4000),
  origem text not null default 'app' check (origem in ('app', 'hermes')),
  criado_em timestamptz not null default now()
);
create index temas_notas_tema_idx on public.temas_notas (tema_id, data desc);
create index temas_notas_user_idx on public.temas_notas (user_id);

-- Quem pede pode ver um tema de p_dono? (o próprio, ou partilhado dentro da mesma casa)
create function public.pode_ver_tema(p_dono uuid, p_partilhado boolean) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_dono = (select auth.uid())
    or (p_partilhado and public.casa_id_do_utilizador(p_dono) is not null
        and public.casa_id_do_utilizador(p_dono) = public.casa_id_do_utilizador((select auth.uid())))
$$;
revoke all on function public.pode_ver_tema(uuid, boolean) from public, anon;
grant execute on function public.pode_ver_tema(uuid, boolean) to authenticated;

alter table public.temas enable row level security;
alter table public.temas_notas enable row level security;
revoke all on public.temas, public.temas_notas from anon;
grant select, insert, update, delete on public.temas, public.temas_notas to authenticated;

create policy temas_ver on public.temas for select to authenticated
  using (public.pode_ver_tema(user_id, partilhado));
create policy temas_criar on public.temas for insert to authenticated
  with check (user_id = (select auth.uid()));
-- só o dono muda a partilha ou apaga; quem partilha a casa pode atualizar o resto
create policy temas_alterar on public.temas for update to authenticated
  using (public.pode_ver_tema(user_id, partilhado))
  with check (public.pode_ver_tema(user_id, partilhado));
create policy temas_apagar on public.temas for delete to authenticated
  using (user_id = (select auth.uid()));

create function public.temas_proteger() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.user_id <> old.user_id then raise exception 'não se muda o dono' using errcode = 'P0001'; end if;
  if new.partilhado <> old.partilhado and old.user_id <> (select auth.uid()) then
    raise exception 'só quem criou muda a partilha' using errcode = 'P0001';
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger temas_proteger before update on public.temas
  for each row execute function public.temas_proteger();

create policy notas_ver on public.temas_notas for select to authenticated
  using (exists (select 1 from public.temas t where t.id = tema_id));
create policy notas_criar on public.temas_notas for insert to authenticated
  with check (user_id = (select auth.uid()) and origem = 'app'
    and exists (select 1 from public.temas t where t.id = tema_id));
create policy notas_apagar on public.temas_notas for delete to authenticated
  using (user_id = (select auth.uid()));
