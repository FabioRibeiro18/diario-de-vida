-- Finanças partilhadas na casa. Só chega aqui texto cifrado nos computadores:
-- a chave nunca é enviada, por isso a base de dados não consegue ler o conteúdo.
alter table public.casa_partilhada
  add column financas_cifradas text,
  add column financas_versao bigint not null default 0;

create function public.ler_financas_casa() returns table (cifrado text, versao bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sem sessão' using errcode = '28000'; end if;
  return query
    select c.financas_cifradas, c.financas_versao
    from public.casa_partilhada c
    where c.id = public.casa_id_do_utilizador(uid);
end $$;

-- Devolve a nova versão, ou null se outro computador gravou entretanto ou não há casa
create function public.gravar_financas_casa(p_cifrado text, p_versao bigint) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  nova bigint;
begin
  if uid is null then raise exception 'sem sessão' using errcode = '28000'; end if;
  if p_cifrado is null or length(p_cifrado) > 20000000 then raise exception 'dados inválidos' using errcode = 'P0001'; end if;
  update public.casa_partilhada c
    set financas_cifradas = p_cifrado, financas_versao = c.financas_versao + 1
    where c.id = public.casa_id_do_utilizador(uid) and c.financas_versao = p_versao
    returning c.financas_versao into nova;
  return nova;
end $$;

revoke all on function public.ler_financas_casa() from public, anon;
revoke all on function public.gravar_financas_casa(text, bigint) from public, anon;
grant execute on function public.ler_financas_casa() to authenticated;
grant execute on function public.gravar_financas_casa(text, bigint) to authenticated;
