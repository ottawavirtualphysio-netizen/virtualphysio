-- Reports (letters and WSIB forms): only staff with the chart permission can see or write them,
-- limited to their own patients like charts; never deleted (kept as part of the clinical record).
create or replace function public.can_see(c text, rid text, d jsonb) returns boolean language sql stable security definer set search_path to '' as $function$
  select public.is_staff()
    and (c not in ('charts','reports') or public.my_perm('chart'))
    and (c <> 'answers' or public.my_perm('intake'))
    and (c <> 'presets' or (public.my_perm('chart') and (coalesce(d->>'shared','true') <> 'false' or d->>'by' = public.my_staff_id())))
    and (public.my_perm('all') or case
      when c = 'appts' then d->>'stid' = public.my_staff_id()
      when c = 'patients' then rid = any(public.my_pids())
      when c in ('charts','reports','policies','invoices','responses','answers','ppk','reviews','waitlist','messages') then d->>'pid' = any(public.my_pids())
      when c = 'tasks' then d->>'who' = public.my_staff_id() or d->>'pid' = any(public.my_pids())
      when c = 'outbox' then d->>'toStaff' = public.my_staff_id() or d->>'to' = any(public.my_pids())
      else true end)
$function$;
create or replace function public.can_write(c text) returns boolean language sql stable security definer set search_path to '' as $function$
  select public.is_staff() and (
    case
      when c in ('settings','staff','rooms','services','templates','forms','packages') then public.my_role() = 'admin'
      when c in ('charts','reports') then public.my_perm('chart')
      when c = 'answers' then public.my_perm('intake')
      when c = 'invoices' then public.my_perm('billing')
      else true
    end)
$function$;
drop policy if exists "staff delete records" on public.records;
create policy "staff delete records" on public.records for delete using (can_write(coll) and (coll <> all (array['charts','invoices','patients','answers','reports'])));
