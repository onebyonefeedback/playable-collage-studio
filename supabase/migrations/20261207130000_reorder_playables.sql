create function public.reorder_playables(expected_ids uuid[], ordered_ids uuid[])
returns void language plpgsql security invoker set search_path = ''
as $$
declare current_ids uuid[];
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise insufficient_privilege;
  end if;
  if cardinality(expected_ids) < 2 or cardinality(expected_ids) is distinct from cardinality(ordered_ids)
    or (select array_agg(id order by id) from unnest(expected_ids) as source(id))
       is distinct from (select array_agg(id order by id) from unnest(ordered_ids) as target(id)) then
    raise exception 'Некорректный порядок карточек.';
  end if;

  perform id from public.portfolio_items where id = any(expected_ids) order by id for update;
  select array_agg(id order by display_order, created_at, id) into current_ids
    from public.portfolio_items where id = any(expected_ids);
  if current_ids is distinct from expected_ids then
    raise exception 'Порядок уже изменился. Обновите каталог.';
  end if;

  with slots as (
    select display_order, row_number() over (order by display_order, created_at, id) as slot
    from public.portfolio_items where id = any(expected_ids)
  )
  update public.portfolio_items p set display_order = slots.display_order
  from unnest(ordered_ids) with ordinality as target(id, slot)
  join slots on slots.slot = target.slot
  where p.id = target.id;
end;
$$;
revoke all on function public.reorder_playables(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_playables(uuid[], uuid[]) to authenticated;
