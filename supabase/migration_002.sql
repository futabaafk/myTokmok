-- Миграция 2: комментарии модератора и возврат заявок на доработку.
-- Выполнить один раз в Supabase -> SQL Editor -> Run.

alter table initiatives add column if not exists admin_comment text;

alter table initiatives drop constraint if exists initiatives_moderation_check;
alter table initiatives add constraint initiatives_moderation_check
  check (moderation in ('pending','approved','rejected','returned'));

drop view if exists initiatives_v;
create view initiatives_v as
  select i.*, (select count(*)::int from votes v where v.initiative_id = i.id) as votes
  from initiatives i;

revoke all on initiatives_v from anon, authenticated;
grant all on initiatives_v to service_role;
