-- Versões da app de computador: espaço privado, só as contas autorizadas descarregam.
insert into storage.buckets (id, name, public, file_size_limit)
values ('versoes', 'versoes', false, 52428800)
on conflict (id) do nothing;

-- Quem pode descarregar as versões (as duas contas da casa); preenchido à parte
create table public.versoes_leitores (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.versoes_leitores enable row level security;
revoke all on public.versoes_leitores from anon, authenticated;

-- Resumo SHA-256 do segredo de envio; só a função de envio (service role) o lê
create table public.versoes_envio (
  id boolean primary key default true check (id),
  segredo_hash text not null
);
alter table public.versoes_envio enable row level security;
revoke all on public.versoes_envio from anon, authenticated;

create function public.pode_ler_versoes() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.versoes_leitores where user_id = auth.uid()) $$;
revoke all on function public.pode_ler_versoes() from public, anon;
grant execute on function public.pode_ler_versoes() to authenticated;

create policy "versoes: leitura pelas contas da casa" on storage.objects
  for select to authenticated
  using (bucket_id = 'versoes' and public.pode_ler_versoes());
