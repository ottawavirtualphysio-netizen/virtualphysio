-- Reports (letters and WSIB forms): only staff with the chart permission can see or write them,
-- limited to their own patients like charts; never deleted (kept as part of the clinical record).
create or replace function public.can_see(c text, rid text, d jsonb) returns boolean language sql stable security definer set search_path to '' as $function$
  select public.is_staff()
    and (c not in ('charts','reports') or public.my_perm('chart'))
    and (c <> 'answers' or public.my_perm('intake'))
    and (c <> 'payrates' or public.my_perm('pay'))
    and (c <> 'outbox' or coalesce(d->>'kind','') <> 'Pay statement' or public.my_perm('pay') or d->>'toStaff' = public.my_staff_id())
    and (c <> 'presets' or (public.my_perm('chart') and (coalesce(d->>'shared','true') <> 'false' or d->>'by' = public.my_staff_id())))
    and (public.my_perm('all') or case
      when c = 'appts' then d->>'stid' = public.my_staff_id()
      when c = 'patients' then rid = any(public.my_pids())
      when c in ('charts','reports','uploads','policies','invoices','responses','answers','ppk','reviews','waitlist','messages') then d->>'pid' = any(public.my_pids())
      when c = 'tasks' then d->>'who' = public.my_staff_id() or d->>'pid' = any(public.my_pids())
      when c = 'outbox' then d->>'toStaff' = public.my_staff_id() or d->>'to' = any(public.my_pids())
      else true end)
$function$;
create or replace function public.can_write(c text) returns boolean language sql stable security definer set search_path to '' as $function$
  select public.is_staff() and (
    case
      when c in ('settings','staff','rooms','services','templates','forms','packages') then public.my_role() = 'admin'
      when c in ('charts','reports') then public.my_perm('chart')
      when c = 'payrates' then public.my_perm('pay')
      when c = 'answers' then public.my_perm('intake')
      when c = 'invoices' then public.my_perm('billing')
      else true
    end)
$function$;
drop policy if exists "staff delete records" on public.records;
create policy "staff delete records" on public.records for delete using (can_write(coll) and (coll <> all (array['charts','invoices','patients','answers','reports'])));

-- A clinician's own signature picture (used on letters and WSIB forms). Only they (or an admin through Setup) can change it.
create or replace function public.set_my_signature(sig text) returns void language plpgsql security definer set search_path to '' as $function$
declare sid text := public.my_staff_id();
begin
  if not public.is_staff() or sid is null then raise exception 'Not allowed'; end if;
  if not public.my_perm('chart') then raise exception 'Only clinicians can add a signature.'; end if;
  if sig is null or sig = '' then
    update public.records set data = data - 'sig' where coll = 'staff' and id = sid;
    perform private.self_audit('Removed own signature');
    return;
  end if;
  if sig !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(sig) > 200000 then raise exception 'The signature must be a PNG picture under 150 KB.'; end if;
  update public.records set data = jsonb_set(data, '{sig}', to_jsonb(sig)) where coll = 'staff' and id = sid;
  perform private.self_audit('Changed own signature');
end $function$;
revoke all on function public.set_my_signature(text) from public, anon;
grant execute on function public.set_my_signature(text) to authenticated;

-- Documents patients send from their account ('uploads'): staff who can see the patient can see them;
-- only admins can delete them (same as staff-uploaded files).
drop policy if exists "staff delete records" on public.records;
create policy "staff delete records" on public.records for delete using (can_write(coll) and (coll <> all (array['charts','invoices','patients','answers','reports'])) and (coll <> 'uploads' or public.my_role() = 'admin'));

-- 'pay' permission (therapist pay report and split %): admins always; bookkeepers by default; others only if given it
create or replace function public.my_perm(k text) returns boolean language sql stable security definer set search_path to '' as $function$
  with u as (select role, staff_id from public.staff_users where user_id = auth.uid())
  select case
    when (select role from u) is null then false
    when (select role from u) = 'admin' then true
    else coalesce(
      (select (r.data->'perm'->>k)::boolean from public.records r
        where r.coll = 'staff' and r.id = (select staff_id from u) and jsonb_typeof(r.data->'perm'->k) = 'boolean'),
      (select (r.data->(select role from u)->>k)::boolean from public.records r
        where r.coll = 'settings' and r.id = 'perms' and jsonb_typeof(r.data->(select role from u)->k) = 'boolean'),
      case k
        when 'all' then true
        when 'chart' then (select role from u) = 'practitioner'
        when 'intake' then (select role from u) = 'practitioner'
        when 'billing' then true
        when 'reports' then (select role from u) in ('practitioner','billing')
        when 'selfedit' then (select role from u) = 'practitioner'
        when 'pay' then (select role from u) = 'billing'
        else false end)
  end
$function$;
