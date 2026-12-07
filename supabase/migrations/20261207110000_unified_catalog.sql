alter table public.portfolio_items add column published boolean not null default true;
alter policy "Portfolio items are viewable by everyone" on public.portfolio_items using (published or public.has_role(auth.uid(),'admin'));
insert into public.portfolio_items(title,thumbnail_url,video_url,playable_url,published,display_order) values
('ARENA','./playables/playable 1/ARENA.png','./playables/playable 1/ARENA.mp4','./playables/playable 1/ARENA_play_001.html',true,-5),
('BUILDER','./playables/playable 2/BUILD.png','./playables/playable 2/BUILD.mp4','./playables/playable 2/BUILD_play_001.html',true,-4),
('HOMELESS IDLE','./playables/playable 3/BOMG_0301.png','./playables/playable 3/BOMG_0301.mp4','./playables/playable 3/BOMG_play_003_01.html',true,-3),
('ARENA (архивная версия)','./playables/playable 1/ARENA.png',null,'./playables/playable 1/playable.html',false,-2),
('BUILDER (архивная версия)','./playables/playable 2/BUILD.png',null,'./dist/playables/playable 2/playable.html',false,-1);
insert into public.portfolio_items(title,thumbnail_url,playable_url,published)
select title,'./placeholder.svg','module:'||storage_path,false from public.modules;
create policy "Read published module HTML" on storage.objects for select to anon,authenticated using
(bucket_id='modules' and exists(select from public.portfolio_items p where p.published and p.playable_url='module:'||storage.objects.name));
create sequence public.playable_position;
with numbered as (select id,row_number() over(order by display_order,created_at,id) as pos from public.portfolio_items)
update public.portfolio_items p set display_order=n.pos from numbered n where p.id=n.id;
select setval('public.playable_position',(select max(display_order) from public.portfolio_items));
grant usage on sequence public.playable_position to authenticated;
alter table public.portfolio_items alter column display_order set default nextval('public.playable_position');
create function public.swap_playables(first_id uuid,second_id uuid) returns void language plpgsql security invoker set search_path='' as $$
declare a integer; b integer;
begin
 if not public.has_role(auth.uid(),'admin') then raise insufficient_privilege; end if;
 perform id from public.portfolio_items where id in(first_id,second_id) order by id for update;
 select display_order into strict a from public.portfolio_items where id=first_id;
 select display_order into strict b from public.portfolio_items where id=second_id;
 update public.portfolio_items set display_order=case when id=first_id then b else a end where id in(first_id,second_id);
end; $$;
revoke all on function public.swap_playables(uuid,uuid) from public,anon;
grant execute on function public.swap_playables(uuid,uuid) to authenticated;
