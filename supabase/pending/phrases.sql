-- Therapists can save a new smart phrase from the chart ("+ Add"). Settings are admin-only, so this adds one phrase
-- to the clinic's list through a checked function: clinicians only, short text, audited.
create or replace function public.add_phrase(k text, t text, c text) returns jsonb language plpgsql security definer set search_path to '' as $function$
declare item jsonb;
begin
  if not public.is_staff() or not public.my_perm('chart') then raise exception 'Only clinicians can add phrases.'; end if;
  k := left(btrim(coalesce(k,'')), 40); t := left(btrim(coalesce(t,'')), 1000); c := coalesce(c,'');
  if k = '' or t = '' then raise exception 'Add a button name and the phrase text.'; end if;
  if c !~ '^(k:[A-Za-z0-9_-]{1,40}|[a-z]{0,20})$' then raise exception 'Unknown chart box.'; end if;
  item := jsonb_build_object('k', k, 't', t, 'c', c, 'by', public.my_staff_id());
  insert into public.records(coll, id, data) values ('settings', 'phrases', jsonb_build_object('list', jsonb_build_array(item)))
  on conflict (coll, id) do update set data = jsonb_set(coalesce(public.records.data, '{}'::jsonb), '{list}', coalesce(public.records.data->'list', '[]'::jsonb) || item);
  perform private.self_audit('Added smart phrase: ' || k);
  return item;
end $function$;
revoke all on function public.add_phrase(text, text, text) from public, anon;
grant execute on function public.add_phrase(text, text, text) to authenticated;
