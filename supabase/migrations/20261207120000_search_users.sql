create function public.studio_search_users(page_number integer, email_query text)
returns table(id uuid, email text, admin boolean, confirmed boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise insufficient_privilege using message = 'Требуется роль администратора.';
  end if;
  return query
    select u.id, u.email::text, public.has_role(u.id, 'admin'), u.email_confirmed_at is not null
    from auth.users u
    where nullif(btrim(email_query), '') is null
       or strpos(lower(coalesce(u.email::text, '')), lower(btrim(email_query))) > 0
    order by u.created_at, u.id
    limit 26 offset (greatest(page_number, 0)::bigint * 25);
end;
$$;
revoke all on function public.studio_search_users(integer, text) from public, anon, authenticated;
grant execute on function public.studio_search_users(integer, text) to authenticated;
