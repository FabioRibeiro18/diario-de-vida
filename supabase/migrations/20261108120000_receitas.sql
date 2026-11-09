-- Receitas que o casal cozinhou e o quanto cada um gostou.
-- Todas as receitas são partilhadas com a casa: quem está na mesma casa vê, edita e apaga.
-- As duas notas são relativas a quem criou a receita: nota_dono é a de quem a criou,
-- nota_par é a da outra pessoa da casa. A app troca-as quando quem vê não é o dono.
create table public.receitas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 200),
  ingredientes text not null default '' check (char_length(ingredientes) <= 4000),
  notas text not null default '' check (char_length(notas) <= 4000),
  nota_dono smallint check (nota_dono between 1 and 5),
  nota_par smallint check (nota_par between 1 and 5),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index receitas_user_idx on public.receitas (user_id);

-- Quem pede pode ver as receitas de p_dono? (o próprio, ou alguém da mesma casa)
create function public.pode_ver_receita(p_dono uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_dono = (select auth.uid())
    or (public.casa_id_do_utilizador(p_dono) is not null
        and public.casa_id_do_utilizador(p_dono) = public.casa_id_do_utilizador((select auth.uid())))
$$;
revoke all on function public.pode_ver_receita(uuid) from public, anon;
grant execute on function public.pode_ver_receita(uuid) to authenticated;

alter table public.receitas enable row level security;
revoke all on public.receitas from anon;
grant select, insert, update, delete on public.receitas to authenticated;

create policy receitas_ver on public.receitas for select to authenticated
  using (public.pode_ver_receita(user_id));
create policy receitas_criar on public.receitas for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy receitas_alterar on public.receitas for update to authenticated
  using (public.pode_ver_receita(user_id))
  with check (public.pode_ver_receita(user_id));
create policy receitas_apagar on public.receitas for delete to authenticated
  using (public.pode_ver_receita(user_id));

create function public.receitas_proteger() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.user_id <> old.user_id then raise exception 'não se muda o dono' using errcode = 'P0001'; end if;
  if new.criado_em <> old.criado_em then raise exception 'não se muda a data' using errcode = 'P0001'; end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger receitas_proteger before update on public.receitas
  for each row execute function public.receitas_proteger();
