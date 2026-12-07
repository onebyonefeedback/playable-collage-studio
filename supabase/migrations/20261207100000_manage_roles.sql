create function public.studio_users(page_number integer)
returns table(id uuid, email text, admin boolean, confirmed boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise insufficient_privilege using message = 'Требуется роль администратора.';
  end if;
  return query select u.id, u.email::text, public.has_role(u.id, 'admin'), u.email_confirmed_at is not null
    from auth.users u order by u.created_at, u.id
    limit 25 offset (greatest(page_number, 0)::bigint * 25);
end;
$$;

create function public.studio_set_admin(target_id uuid, enabled boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(684285041);
  if not public.has_role(auth.uid(), 'admin') then
    raise insufficient_privilege using message = 'Требуется роль администратора.';
  end if;
  if target_id = auth.uid() then
    raise exception 'Изменить собственную роль здесь нельзя.';
  end if;
  if not exists (select from auth.users where id = target_id and (not enabled or email_confirmed_at is not null)) then
    raise exception 'Аккаунт отсутствует или почта не подтверждена.';
  end if;
  if enabled then
    insert into public.user_roles(user_id, role) values (target_id, 'admin') on conflict (user_id,role) do nothing;
  else
    delete from public.user_roles where user_id = target_id and role = 'admin';
  end if;
end;
$$;

revoke all on function public.studio_users(integer), public.studio_set_admin(uuid, boolean) from public, anon, authenticated;
grant execute on function public.studio_users(integer), public.studio_set_admin(uuid, boolean) to authenticated;
