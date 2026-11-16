-- Dicas da nutricionista: indicações (rotina, sono, ciclo...) e receitas que ela enviou.
-- Partilhadas com a casa, como as receitas. Uma receita daqui só passa para a tabela
-- «receitas» quando alguém carrega em «Adicionar às Receitas»; receita_id guarda a cópia
-- e volta a null se essa receita for apagada.
create table public.nutricionista_dicas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  -- 'rotina' são as tarefas de cada dia (chá às 10h, grão, passadeira...): texto curto, a hora em «texto»
  tipo text not null check (tipo in ('indicacao', 'receita', 'rotina')),
  titulo text not null check (char_length(titulo) between 1 and 200),
  ingredientes text not null default '' check (char_length(ingredientes) <= 4000),
  texto text not null default '' check (char_length(texto) <= 8000),
  enviado_em date,
  ordem smallint not null default 0,
  receita_id uuid references public.receitas(id) on delete set null,
  criado_em timestamptz not null default now()
);
create index nutricionista_dicas_user_idx on public.nutricionista_dicas (user_id);
create index nutricionista_dicas_receita_idx on public.nutricionista_dicas (receita_id);

alter table public.nutricionista_dicas enable row level security;
revoke all on public.nutricionista_dicas from anon;
grant select, insert, update, delete on public.nutricionista_dicas to authenticated;

-- mesma regra das receitas: o próprio ou quem está na mesma casa
create policy nutri_ver on public.nutricionista_dicas for select to authenticated
  using (public.pode_ver_receita(user_id));
create policy nutri_criar on public.nutricionista_dicas for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy nutri_alterar on public.nutricionista_dicas for update to authenticated
  using (public.pode_ver_receita(user_id))
  with check (public.pode_ver_receita(user_id));
create policy nutri_apagar on public.nutricionista_dicas for delete to authenticated
  using (public.pode_ver_receita(user_id));

create function public.nutricionista_proteger() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.user_id <> old.user_id then raise exception 'não se muda o dono' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger nutricionista_proteger before update on public.nutricionista_dicas
  for each row execute function public.nutricionista_proteger();

-- O que cada pessoa cumpriu da rotina em cada dia: os ids das dicas «rotina» marcadas.
-- Cada um só marca o seu; a casa pode ver, para dar apoio.
create table public.nutricionista_rotina (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dia date not null,
  feitos uuid[] not null default '{}' check (cardinality(feitos) <= 50),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, dia)
);

alter table public.nutricionista_rotina enable row level security;
revoke all on public.nutricionista_rotina from anon;
grant select, insert, update, delete on public.nutricionista_rotina to authenticated;

create policy rotina_ver on public.nutricionista_rotina for select to authenticated
  using (public.pode_ver_receita(user_id));
create policy rotina_criar on public.nutricionista_rotina for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy rotina_alterar on public.nutricionista_rotina for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy rotina_apagar on public.nutricionista_rotina for delete to authenticated
  using (user_id = (select auth.uid()));
