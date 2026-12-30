-- Limits for the public booking server: counts recent requests per hashed device address or email (kept one day).
create table if not exists private.rate_hits (key text not null, at timestamptz not null default now());
create index if not exists rate_hits_key_at on private.rate_hits (key, at);
create or replace function public.rate_hit(p_key text, p_max int, p_minutes int) returns boolean language plpgsql security definer set search_path to '' as $function$
declare n int;
begin
  select count(*) into n from private.rate_hits where key = p_key and at > now() - make_interval(mins => p_minutes);
  if n >= p_max then return false; end if;
  insert into private.rate_hits (key) values (p_key);
  if random() < 0.02 then delete from private.rate_hits where at < now() - interval '1 day'; end if;
  return true;
end $function$;
revoke all on function public.rate_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_hit(text, int, int) to service_role;
-- the record time-stamp trigger is only for the database itself; nobody needs to call it directly
revoke all on function public.touch_record() from public, anon, authenticated;
