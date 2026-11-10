-- "Dias com registo" no Treino de cada um passa a contar só dias com treino
-- (tempo ou distância da passadeira > 0), e não qualquer dia com registo.
create or replace function public.ranking(p_metrica text default 'km', p_periodo text default 'mes')
returns table(pos integer, nome text, valor numeric, eu boolean)
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  ini date;
begin
  if not is_admin() and not exists (
    select 1 from competicao_participantes where user_id = auth.uid() and ativo
  ) then
    return;
  end if;

  ini := case p_periodo
    when 'semana' then date_trunc('week', current_date)::date
    else date_trunc('month', current_date)::date
  end;

  return query
  with base as (
    select p.user_id as uid, p.nome_exibicao as nm,
      case p_metrica
        when 'dias' then (count(r.data) filter (
          where coalesce(_num(r.dados::jsonb->>'treadmillTime'), 0) > 0
             or coalesce(_num(r.dados::jsonb->>'treadmillDistance'), 0) > 0
        ))::numeric
        when 'min'  then coalesce(sum(_num(r.dados::jsonb->>'treadmillTime')), 0)
        else             coalesce(sum(_num(r.dados::jsonb->>'treadmillDistance')), 0)
      end as v
    from competicao_participantes p
    left join diario_registos r
      on r.user_id = p.user_id
     and (r.data::text)::date >= ini
     and (r.data::text)::date <= current_date
    where p.ativo
    group by p.user_id, p.nome_exibicao
  )
  select (rank() over (order by v desc))::int, nm, round(v, 2), (uid = auth.uid())
  from base
  order by 1, 2;
end $function$;
