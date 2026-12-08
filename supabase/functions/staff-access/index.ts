// Admin-only: invite a staff member, change their access, or remove their sign-in.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const KEY = (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default']; } catch { return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!; } })();
const db = createClient(SB_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const ROLES = ['admin', 'practitioner', 'frontdesk', 'billing'];
const okRedirect = (u: string) => { try { const h = new URL(u).hostname; return h === 'virtualphysio.ca' || h === 'www.virtualphysio.ca' || h.endsWith('--virtualphysio.netlify.app') || h === 'virtualphysio.netlify.app'; } catch { return false; } };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return out('ok');
  if (req.method !== 'POST') return out({ error: 'Method not allowed' }, 405);
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return out({ error: 'Sign in first' }, 401);
  const { data: { user }, error: uerr } = await db.auth.getUser(token);
  if (uerr || !user) return out({ error: 'Sign in first' }, 401);
  let aal = '';
  try { aal = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal; } catch { /* */ }
  if (aal !== 'aal2') return out({ error: 'Two-step verification needed' }, 403);
  const { data: me } = await db.from('staff_users').select('role,staff_id').eq('user_id', user.id).maybeSingle();
  if (!me || me.role !== 'admin') return out({ error: 'Only admins can manage sign-ins' }, 403);

  const b = await req.json().catch(() => ({}));
  const staffId = String(b.staff_id || '').slice(0, 40);
  const who = (user.email || 'admin') + ' (admin)';

  if (b.action === 'invite') {
    const email = String(b.email || '').trim().toLowerCase();
    const role = ROLES.includes(b.role) ? b.role : 'practitioner';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !staffId) return out({ error: 'A valid email and staff member are needed' }, 400);
    const { data: taken } = await db.from('staff_users').select('user_id').eq('staff_id', staffId).maybeSingle();
    if (taken) return out({ error: 'This staff member already has a sign-in' }, 400);
    const redirectTo = okRedirect(b.redirect) ? b.redirect : 'https://virtualphysio.ca/admin/';
    const { data: inv, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo });
    let userId = inv?.user?.id;
    let message = 'Invite sent to ' + email + '. They choose a password, then set up two-step verification.';
    if (error) {
      // already registered: link the existing account instead
      const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const ex = list?.users?.find((u) => (u.email || '').toLowerCase() === email);
      if (!ex) return out({ error: 'Could not send the invite: ' + error.message }, 400);
      userId = ex.id;
      message = email + ' already had an account, so it is now linked. They can sign in, or use "Forgot password".';
    }
    const { error: ins } = await db.from('staff_users').insert({ user_id: userId, staff_id: staffId, role, email });
    if (ins) return out({ error: ins.message }, 400);
    await db.from('audit_log').insert({ user_id: user.id, who, what: 'Gave sign-in to ' + email + ' (' + role + ')' });
    return out({ ok: true, message });
  }

  if (b.action === 'setrole') {
    const role = String(b.role);
    if (!ROLES.includes(role)) return out({ error: 'Unknown role' }, 400);
    if (staffId === me.staff_id && role !== 'admin') return out({ error: 'You cannot remove your own admin access' }, 400);
    const { error } = await db.from('staff_users').update({ role }).eq('staff_id', staffId);
    if (error) return out({ error: error.message }, 400);
    return out({ ok: true });
  }

  if (b.action === 'remove') {
    if (staffId === me.staff_id) return out({ error: 'You cannot remove your own sign-in' }, 400);
    const { data: row } = await db.from('staff_users').select('user_id,email').eq('staff_id', staffId).maybeSingle();
    if (!row) return out({ ok: true });
    await db.from('staff_users').delete().eq('staff_id', staffId);
    await db.auth.admin.deleteUser(row.user_id);
    await db.from('audit_log').insert({ user_id: user.id, who, what: 'Removed sign-in for ' + (row.email || staffId) });
    return out({ ok: true });
  }
  return out({ error: 'Unknown action' }, 400);
});
