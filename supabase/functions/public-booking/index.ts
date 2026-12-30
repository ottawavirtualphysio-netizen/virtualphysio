// Public online booking: GET returns open-time data (no patient details), POST creates a booking.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const KEY = (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default']; } catch { return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!; } })();
const db = createClient(SB_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const TZ = 'America/Toronto';

type Any = Record<string, any>;
const pad = (n: number) => String(n).padStart(2, '0');
const toMin = (t: string) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const addDays = (s: string, n: number) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (s: string) => new Date(s + 'T12:00:00Z').getUTCDay();
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10);
const clip = (v: unknown, n = 300) => String(v ?? '').trim().slice(0, n);
function now() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute), stamp: `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}` };
}

async function loadConfig() {
  const { data, error } = await db.from('records').select('coll,id,data').in('coll', ['settings', 'staff', 'services', 'forms']);
  if (error) throw error;
  const c: Any = { staff: [], services: [], forms: [] };
  for (const r of data) { if (r.coll === 'settings') c[r.id] = r.data; else c[r.coll].push(r.data); }
  const pol = { leadHrs: 12, maxDays: 60, slotStep: 15, buffer: 15, newPatientsOnline: true, text: '', ...(c.clinic?.policy || {}) };
  return { clinic: c.clinic || {}, notif: c.notif || {}, pol, staff: c.staff, services: c.services, forms: c.forms };
}
async function busyFor(from: string, to: string, services: Any[], buffer: number, exceptId = '') {
  const { data, error } = await db.from('records').select('data').eq('coll', 'appts').gte('data->>date', from).lte('data->>date', to);
  if (error) throw error;
  const mins = (sid: string) => (services.find((v) => v.id === sid) || { mins: 60 }).mins;
  const { data: bl, error: be } = await db.from('records').select('data').eq('coll', 'blocks').gte('data->>date', from).lte('data->>date', to);
  if (be) throw be;
  const blocks = (bl || []).map((r) => r.data).map((b) => ({ stid: b.stid, date: b.date, s: b.all ? 0 : toMin(b.s), e: b.all ? 1440 : toMin(b.e) }));
  return (data || []).map((r) => r.data).filter((a) => a.status !== 'cancelled' && a.status !== 'noshow' && a.id !== exceptId)
    .map((a) => ({ stid: a.stid, date: a.date, s: toMin(a.start) - buffer, e: toMin(a.start) + mins(a.sid) + buffer })).concat(blocks);
}
const publicStaff = (s: Any) => ({ id: s.id, name: s.name, title: s.title, bio: s.bio, color: s.color, photo: typeof s.photo === 'string' && s.photo.startsWith('data:image/') ? s.photo : '', shifts: s.shifts, off: s.off || [] });
const publicService = (v: Any) => ({ id: v.id, name: v.name, cat: v.cat, mins: v.mins, price: v.price, staff: v.staff, modes: v.modes, desc: v.desc, who: v.who || 'any', next: v.next || '' });

// private change-or-cancel links: one random token per appointment, kept where only this server can read it
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (x) => x.toString(16).padStart(2, '0')).join('');
async function linkFor(aid: string) {
  const { data } = await db.from('appt_links').select('token').eq('aid', aid).maybeSingle();
  if (data?.token) return data.token as string;
  const token = newToken();
  await db.from('appt_links').upsert({ aid, token });
  return token;
}
// forms to fill online: a secret link per patient (sent by email) or a signed-in session
async function formLinkOk(pid: string, t: string) {
  if (!pid || !t || t.length < 20) return false;
  const { data } = await db.from('form_links').select('token').eq('pid', pid).maybeSingle();
  return !!data && data.token === t;
}
async function pendingForms(pid: string, cfg: Any) {
  const { data } = await db.from('records').select('data').eq('coll', 'responses').eq('data->>pid', pid);
  return (data || []).map((r) => r.data as Any).filter((r) => r.status === 'sent').map((r) => {
    const f = (cfg.forms || []).find((x: Any) => x.id === r.fid);
    return f ? { rid: r.id, fid: f.id, name: f.name, qs: f.qs || [], consent: f.consent || '' } : null;
  }).filter(Boolean);
}
async function apptByLink(aid: string, t: string) {
  aid = clip(aid, 40); t = clip(t, 80);
  if (!aid || !t) return null;
  const { data } = await db.from('appt_links').select('token').eq('aid', aid).maybeSingle();
  if (!data?.token || data.token.length !== t.length) return null;
  let diff = 0; for (let i = 0; i < t.length; i++) diff |= data.token.charCodeAt(i) ^ t.charCodeAt(i);
  if (diff) return null;
  const { data: r } = await db.from('records').select('data').eq('coll', 'appts').eq('id', aid).maybeSingle();
  return r ? (r.data as Any) : null;
}
// patient sign-in: emailed one-time link -> session kept in the patient's browser. Tokens are stored hashed.
const sha = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))), (x) => x.toString(16).padStart(2, '0')).join('');
// limits on how often one device (by its hashed network address) or one email can use the public actions, so bots can't flood
// the schedule, the patient list or the clinic's email. If the limit check itself fails, the request is allowed (no outage).
const ipOf = (req: Request) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || 'unknown';
async function allow(key: string, max: number, minutes: number) {
  const { data, error } = await db.rpc('rate_hit', { p_key: key, p_max: max, p_minutes: minutes });
  return error ? true : data !== false;
}
const tooMany = () => out({ error: 'Too many requests from this device. Please wait a few minutes, or call us to book.' }, 429);
async function sessionEmail(s: string) {
  s = clip(s, 100);
  if (s.length < 20) return '';
  const { data } = await db.from('patient_sessions').select('email,expires').eq('token_hash', await sha(s)).eq('kind', 'session').maybeSingle();
  return data && data.expires > new Date().toISOString() ? String(data.email) : '';
}
async function patientsByEmail(email: string) {
  if (!email) return [] as Any[];
  const { data } = await db.from('records').select('data').eq('coll', 'patients').ilike('data->>email', email);
  return (data || []).map((r) => r.data as Any).filter((p) => String(p.email || '').trim().toLowerCase() === email);
}
// has the patient already filled in the new-patient intake form?
async function intakeDone(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const { data } = await db.from('records').select('data').eq('coll', 'responses').in('data->>pid', ids);
  return new Set((data || []).map((r) => r.data as Any).filter((r) => r.fid === 'f1' && r.status === 'complete').map((r) => String(r.pid)));
}
// everything a signed-in patient may see: their own visits and invoices (and those of family members sharing the email)
async function accountFor(email: string, cfg: Any, n: Any) {
  const pts = await patientsByEmail(email);
  const ids = pts.map((p) => p.id);
  if (!ids.length) return { email, patients: [], visits: [], invoices: [] };
  const { data: ap } = await db.from('records').select('data').eq('coll', 'appts').in('data->>pid', ids);
  const { data: iv } = await db.from('records').select('data').eq('coll', 'invoices').in('data->>pid', ids);
  const hrs = Number(cfg.pol.cancelHrs) || 24;
  const sv = (id: string) => cfg.services.find((x: Any) => x.id === id) || {}, st = (id: string) => cfg.staff.find((x: Any) => x.id === id) || {};
  const visits = (ap || []).map((r) => r.data as Any).filter((a) => a.status !== 'cancelled' || a.date >= n.date).map((a) => {
    const minsAway = dayDiff(n.date, a.date) * 1440 + toMin(a.start) - n.min;
    return { aid: a.id, pid: a.pid, date: a.date, start: a.start, sid: a.sid, stid: a.stid, mode: a.mode, status: a.status, service: sv(a.sid).name || 'Appointment', mins: sv(a.sid).mins || 0,
      practitioner: st(a.stid).name || '', past: minsAway <= 0, canChange: cfg.pol.selfManage === true && a.status === 'booked' && minsAway >= hrs * 60, inv: a.inv || '' };
  }).sort((x: Any, y: Any) => (x.date + x.start).localeCompare(y.date + y.start));
  const invoices = (iv || []).map((r) => r.data as Any).filter((i) => !i.void).map((i) => {
    const a = (ap || []).map((r) => r.data as Any).find((x) => x.id === i.aid), s = a ? st(a.stid) : null;
    const claim = i.claim && i.claim.status !== 'rejected' ? Number(i.claim.amt) || 0 : 0, paid = (i.pays || []).reduce((t: number, x: Any) => t + (Number(x.amt) || 0), 0);
    return { id: i.id, num: i.num, date: i.date, pid: i.pid, items: (i.items || []).map((x: Any) => ({ desc: x.desc, qty: x.qty, price: x.price })), disc: i.disc || 0, total: i.total,
      pays: (i.pays || []).map((x: Any) => ({ amt: x.amt, date: x.date, m: x.m })), claim: claim ? { amt: claim } : null, due: Math.max(0, Math.round((Number(i.total) - claim - paid) * 100) / 100),
      mode: a ? a.mode : '', provider: s ? { name: s.name, title: s.title || '', reg: s.reg || '' } : null };
  }).sort((x: Any, y: Any) => String(y.date).localeCompare(String(x.date)));
  const done = await intakeDone(ids);
  const { data: po } = await db.from('records').select('data').eq('coll', 'policies').in('data->>pid', ids);
  const mask = (m: string) => { m = String(m || ''); return m.length > 4 ? '•••• ' + m.slice(-4) : m; };
  const ins = (pid: string) => (po || []).map((r) => r.data as Any).filter((x) => x.pid === pid && !x.removed).map((x) => ({ id: x.id, insurer: x.insurer, member: mask(x.member), direct: !!x.direct }));
  const plist = await Promise.all(pts.map(async (p) => ({ id: p.id, first: p.first, last: p.last, dob: p.dob || '', address: p.address || '', intake: done.has(p.id), ins: ins(p.id), forms: (await pendingForms(p.id, cfg)).length })));
  const { data: mg } = await db.from('records').select('data').eq('coll', 'messages').in('data->>pid', ids);
  const messages = (mg || []).map((r) => r.data as Any).map((m) => ({ id: m.id, pid: m.pid, from: m.from === 'clinic' ? 'clinic' : 'patient', by: m.from === 'clinic' ? String(m.by || '').split(' ')[0] : '', text: m.text, at: m.at }))
    .sort((x: Any, y: Any) => String(x.at).localeCompare(String(y.at)));
  const { data: ups } = await db.from('records').select('data').eq('coll', 'uploads').in('data->>pid', ids);
  const uploads = (ups || []).map((r) => r.data as Any).map((u) => ({ id: u.id, pid: u.pid, name: u.name, kind: u.kind, at: u.at }))
    .sort((x: Any, y: Any) => String(y.at).localeCompare(String(x.at)));
  // packages: what's left per treatment, expiry, and which visits used a credit
  const { data: pp } = await db.from('records').select('data').eq('coll', 'ppk').in('data->>pid', ids);
  const { data: pk } = await db.from('records').select('data').eq('coll', 'packages');
  const pkn = (id: string) => ((pk || []).map((r) => r.data as Any).find((k) => k.id === id) || {}) as Any;
  const ivs = (iv || []).map((r) => r.data as Any).filter((i) => !i.void), aps = (ap || []).map((r) => r.data as Any);
  const packages = (pp || []).map((r) => r.data as Any).map((x) => {
    const k = pkn(x.kid);
    const left = x.lefts ? Object.entries(x.lefts).map(([sid, n]) => ({ service: sv(sid).name || 'Visit', left: Number(n) || 0, of: Number((k.per || {})[sid]) || 0 }))
      : [{ service: 'Visits', left: Number(x.left) || 0, of: Number(k.count) || 0 }];
    const used: Any[] = [];
    ivs.forEach((i) => (i.items || []).forEach((it: Any) => { if (it.pkg === x.id) { const a = aps.find((y) => y.id === i.aid); used.push({ date: i.date, service: sv(it.ref || (a && a.sid)).name || String(it.desc || '').split(' · ')[0], practitioner: a ? st(a.stid).name || '' : '' }); } }));
    used.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return { id: x.id, pid: x.pid, name: k.name || 'Package', bought: x.bought, exp: x.exp, expired: String(x.exp) < n.date, total: Number(x.left) || 0, left, used };
  }).sort((a: Any, b: Any) => String(b.bought).localeCompare(String(a.bought)));
  return { email, patients: plist, visits, invoices, messages, uploads, packages };
}

// Documents a patient sends us (imaging, doctor's notes, reports). Only these file types, checked by their first bytes, not the name.
const UP_KINDS: Record<string, string> = { imaging: 'X-ray or imaging report', doctor: 'Doctor\u2019s note or referral', report: 'Medical report', insurance: 'Insurance or claim form', other: 'Other document' };
const UP_MAX = 10 * 1024 * 1024;
function sniff(b: Uint8Array): { ext: string; type: string } | null {
  const s4 = String.fromCharCode(...b.slice(0, 4)), f = String.fromCharCode(...b.slice(4, 12));
  if (s4 === '%PDF') return { ext: 'pdf', type: 'application/pdf' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (b[0] === 0x89 && s4.slice(1) === 'PNG') return { ext: 'png', type: 'image/png' };
  if (/^ftyp(heic|heix|hevc|heim|heis|mif1|msf1)/.test(f)) return { ext: 'heic', type: 'image/heic' };
  if (s4 === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return { ext: 'webp', type: 'image/webp' };
  return null;
}
// returning-patient facts for the booking rules: earlier visits, last attended visit
async function history(pid: string) {
  const { data } = await db.from('records').select('data').eq('coll', 'appts').eq('data->>pid', pid);
  const l = (data || []).map((r) => r.data as Any).filter((a) => a.status !== 'cancelled' && a.status !== 'noshow');
  const attended = l.filter((a) => a.status === 'arrived').map((a) => a.date).sort();
  return { any: l.length > 0, lastAttended: attended.pop() || '', last: l.sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start)).pop() || null };
}
// can this patient book this treatment online? (new / returning / reassess after N months)
function ruleError(v: Any, h: Any, date: string, cfg: Any) {
  const who = v.who || 'any';
  if (who === 'returning') {
    if (!h || !h.any) return 'Follow-up visits are for returning patients. If this is your first visit with us, please book an initial assessment.';
    const m = Number(cfg.pol.reassessMonths ?? 6);
    if (m > 0 && h.lastAttended && h.lastAttended < addDays(date, -Math.round(m * 30.4)) && !(h.last && h.last.date > h.lastAttended))
      return `It has been more than ${m} months since your last visit, so please book a new assessment.`;
  }
  return '';
}
const mode0 = (v: Any, m: string) => (v.modes.includes(m) ? m : v.modes[0]);
// match an existing patient only on email AND date of birth, so nobody is attached to the wrong file
async function findOrCreatePatient(b: Any, n: Any, cfg: Any, mode: string): Promise<{ p: Any; isNew: boolean } | { error: string }> {
  const first = clip(b.first, 60), last = clip(b.last, 60), email = clip(b.email, 120).toLowerCase(), phone = clip(b.phone, 30), dob = clip(b.dob, 10), address = clip(b.address, 200);
  if (!first || !last || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || phone.replace(/\D/g, '').length < 10 || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return { error: 'Please fill in your name, email, mobile number and date of birth.' };
  if (dob > n.date || dob < '1900-01-01') return { error: 'Please check your date of birth.' };
  const { data: found } = await db.from('records').select('data').eq('coll', 'patients').eq('data->>email', email).eq('data->>dob', dob).limit(1);
  if (found && found[0]) return { p: found[0].data, isNew: false };
  if (cfg.pol.newPatientsOnline === false) return { error: 'New patients, please call us to book your first visit.' };
  const p = { id: 'w' + uid(), first, last, pref: '', dob, sex: '', email, phone, address: mode === 'in-home' ? address : '', emerg: '', alert: '', tags: [], remind: { email: true, sms: !!b.sms }, card: '', created: n.date, plan: null, files: [], family: '' };
  const { error } = await db.from('records').insert({ coll: 'patients', id: p.id, data: p });
  if (error) throw error;
  return { p, isNew: true };
}

// a patient moving or cancelling their own appointment from the link in their email
async function changeOnline(b: Any, cfg: Any, staff: Any[], services: Any[], n: Any, last: string) {
  let a: Any = null;
  if (b.s && cfg.pol.accounts === true) {
    const em = await sessionEmail(b.s);
    const { data: r } = em ? await db.from('records').select('data').eq('coll', 'appts').eq('id', clip(b.aid, 40)).maybeSingle() : { data: null };
    if (r && (await patientsByEmail(em)).some((p) => p.id === r.data.pid)) a = r.data;
  } else a = await apptByLink(b.aid, b.t);
  if (!a) return out({ error: 'This link is no longer valid. Please contact us to change your appointment.' }, 404);
  const hrs = Number(cfg.pol.cancelHrs) || 24;
  const minsAway = dayDiff(n.date, a.date) * 1440 + toMin(a.start) - n.min;
  if (a.status !== 'booked') return out({ error: a.status === 'cancelled' ? 'This appointment is already cancelled.' : 'This appointment can no longer be changed online.' }, 409);
  if (minsAway < hrs * 60) return out({ error: `Your appointment is less than ${hrs} hours away, so it can't be changed online. Please call or email us.` }, 409);
  const allStaff = cfg.staff, v = cfg.services.find((x: Any) => x.id === a.sid) || {}, notif = cfg.notif || {};
  const site = String(cfg.clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const fmtT = (t: string) => { let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + ':' + pad(m) + ' ' + ap; };
  const fmtL = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
  const short = (d: string, t: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }) + ' at ' + fmtT(t);
  const label = ({ virtual: 'Video', 'in-home': 'In home', 'in-person': 'In clinic' } as Any)[a.mode] || a.mode;
  const ev = (notif.staff || {}).ev || {}, kind = b.action === 'cancel' ? 'cancel' : 'resched';
  const toT = ev.t?.[kind] !== undefined ? !!ev.t[kind] : true, toC = ev.c?.[kind] !== undefined ? !!ev.c[kind] : false;
  const rows: Any[] = [], was = { date: a.date, start: a.start, stid: a.stid };
  if (b.action === 'reschedule') {
    const vOn = services.find((x: Any) => x.id === a.sid);
    if (!vOn) return out({ error: 'This treatment can no longer be booked online. Please contact us to change it.' }, 400);
    const stid = clip(b.stid, 40) || a.stid, s = staff.find((x: Any) => x.id === stid);
    if (!s || !vOn.staff.includes(s.id)) return out({ error: 'Please pick a time with one of our therapists.' }, 400);
    const date = clip(b.date, 10), start = clip(b.start, 5);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start)) return out({ error: 'Pick a date and time.' }, 400);
    const t = toMin(start), dd = dayDiff(n.date, date);
    if (dd < 0 || date > last) return out({ error: 'That date is outside the booking window.' }, 400);
    if (dd * 1440 + t < n.min + (Number(cfg.pol.leadHrs) || 0) * 60) return out({ error: 'That time is too soon to book online. Please call us.' }, 400);
    const sh = s.shifts?.[dow(date)];
    if (!sh || (s.off || []).includes(date) || t < toMin(sh.s) || t + vOn.mins > toMin(sh.e) || (sh.bs && sh.be && t < toMin(sh.be) && t + vOn.mins > toMin(sh.bs))) return out({ error: 'That time is not available. Please pick another.' }, 409);
    const busy = await busyFor(date, date, cfg.services, Number(cfg.pol.buffer) || 0, a.id);
    if (busy.some((x) => x.stid === s.id && t < x.e && t + vOn.mins > x.s)) return out({ error: 'Sorry, that time was just taken. Please pick another.' }, 409);
    Object.assign(a, { date, start, stid: s.id, changedOnline: n.stamp, createdAt: a.createdAt || n.stamp });
    delete a.remE;
    rows.push({ coll: 'appts', id: a.id, data: a });
    const o = { id: 'm' + uid(), at: n.stamp, ch: 'Email', to: a.pid, kind: 'Rescheduled', aid: a.id, status: 'queued', via: 'online', body: `Your ${v.name || 'appointment'} has moved to ${fmtL(date)} at ${fmtT(start)} with ${s.name}.` };
    rows.push({ coll: 'outbox', id: o.id, data: o });
  } else {
    Object.assign(a, { status: 'cancelled', cancel: 'Cancelled online by the patient' + (b.reason ? ': ' + clip(b.reason, 200) : ''), changedOnline: n.stamp });
    rows.push({ coll: 'appts', id: a.id, data: a });
    const o = { id: 'm' + uid(), at: n.stamp, ch: 'Email', to: a.pid, kind: 'Cancellation', aid: a.id, status: 'queued', via: 'online', body: `Your ${v.name || 'appointment'} on ${fmtL(a.date)} at ${fmtT(a.start)} has been cancelled.` };
    rows.push({ coll: 'outbox', id: o.id, data: o });
  }
  // staff emails (time and visit type only) and a task in the admin
  const head = kind === 'cancel' ? 'Appointment cancelled' : 'Appointment moved';
  const nameOf = (id: string) => (allStaff.find((x: Any) => x.id === id) || {}).name || '';
  const body = (who: string) => `${head} for ${who}: ${short(a.date, a.start)}. ${v.name || 'Appointment'} (${label}, ${v.mins || ''} min).${kind === 'resched' ? ` Was ${short(was.date, was.start)}${was.stid !== a.stid ? ' with ' + nameOf(was.stid) : ''}.` : ''}\n${kind === 'cancel' ? 'Cancelled' : 'Moved'} online by the patient.\n\nOpen the admin to see the details: ${site}/admin/`;
  const { data: pr0 } = await db.from('records').select('data').eq('coll', 'patients').eq('id', a.pid).maybeSingle();
  const pt0: Any = pr0?.data || {}, ptShort = ((pt0.pref || pt0.first || '') + ' ' + (pt0.last ? String(pt0.last)[0] + '.' : '')).trim();
  const sc = { kind, aid: a.id, date: a.date, start: a.start, service: v.name || 'Appointment', mins: v.mins || 0, mode: a.mode, with: nameOf(a.stid), patient: ptShort, by: 'the patient, online', count: 1, was: kind === 'resched' ? { date: was.date, start: was.start, with: was.stid !== a.stid ? nameOf(was.stid) : '' } : null };
  const mk = (toStaff: string, who: string) => { const o = { id: 'm' + uid(), at: n.stamp, ch: 'Email', to: '', toStaff, kind: 'Staff · ' + head, subject: `${short(a.date, a.start)} · ${head}${ptShort ? ' · ' + ptShort : ''}`, status: 'queued', via: 'online', body: body(who), sc: { ...sc, to: toStaff === 'clinic' ? 'team' : who } }; rows.push({ coll: 'outbox', id: o.id, data: o }); };
  if (toT) [...new Set([a.stid, was.stid])].forEach((id) => { const s = allStaff.find((x: Any) => x.id === id); if (s && s.email && s.notify !== false) mk(id, s.name); });
  if (toC) mk('clinic', nameOf(a.stid));
  const task = { id: 'w' + uid(), text: `${kind === 'cancel' ? 'Cancelled online' : 'Moved online'} by the patient: ${v.name || 'appointment'} ${kind === 'cancel' ? 'on ' + a.date + ' at ' + a.start : 'from ' + was.date + ' ' + was.start + ' to ' + a.date + ' ' + a.start}`, due: n.date, who: a.stid, done: false, pid: a.pid };
  rows.push({ coll: 'tasks', id: task.id, data: task });
  const { error } = await db.from('records').upsert(rows);
  if (error) throw error;
  await db.from('audit_log').insert({ who: 'Patient (online)', what: kind === 'cancel' ? 'Cancelled appointment online' : `Moved appointment online from ${was.date} ${was.start}`, pid: a.pid });
  return out({ ok: true, changed: { action: b.action, date: a.date, start: a.start, service: v.name, practitioner: nameOf(a.stid), mode: a.mode, mins: v.mins } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return out('ok');
  try {
    const cfg = await loadConfig();
    const staff = cfg.staff.filter((s: Any) => s.bookable && s.online);
    const services = cfg.services.filter((v: Any) => v.online && v.staff.some((id: string) => staff.some((s: Any) => s.id === id)));
    const n = now();
    const last = addDays(n.date, Math.min(120, Number(cfg.pol.maxDays) || 60));

    if (req.method === 'GET') {
      const f1 = cfg.forms.find((f: Any) => f.id === 'f1');
      const q = new URL(req.url).searchParams;
      let manage: Any = null, except = '';
      if (q.get('manage') && cfg.pol.selfManage !== true) manage = { disabled: true };
      else if (q.get('manage')) {
        const a = await apptByLink(q.get('manage') || '', q.get('t') || '');
        if (!a) manage = { invalid: true };
        else {
          const v = cfg.services.find((x: Any) => x.id === a.sid) || {}, s = cfg.staff.find((x: Any) => x.id === a.stid) || {};
          const minsAway = dayDiff(n.date, a.date) * 1440 + toMin(a.start) - n.min, hrs = Number(cfg.pol.cancelHrs) || 24;
          const canChange = a.status === 'booked' && minsAway >= hrs * 60;
          manage = { aid: a.id, status: a.status, date: a.date, start: a.start, sid: a.sid, stid: a.stid, mode: a.mode, service: v.name || 'Appointment', practitioner: s.name || '', mins: v.mins || 0,
            past: minsAway <= 0, canChange, canReschedule: canChange && services.some((x: Any) => x.id === a.sid), cancelHrs: hrs };
          except = a.id;
        }
      }
      // signed-in patient (account) and "Book again" links
      let me: Any = null, again: Any = null;
      if (q.get('s') && cfg.pol.accounts === true) { const em = await sessionEmail(q.get('s') || ''); me = em ? await accountFor(em, cfg, n) : { expired: true }; }
      let forms: Any = null;
      if (q.get('forms')) {
        const pid = clip(q.get('forms'), 40);
        if (!(await formLinkOk(pid, clip(q.get('ft'), 80)))) forms = { invalid: true };
        else { const { data: pr } = await db.from('records').select('data').eq('coll', 'patients').eq('id', pid).maybeSingle(); forms = { pid, first: pr?.data?.pref || pr?.data?.first || '', items: await pendingForms(pid, cfg) }; }
      } else if (q.get('fp') && me && !me.expired) {
        const pp = me.patients.find((x: Any) => x.id === q.get('fp'));
        if (pp) forms = { pid: pp.id, first: pp.first, items: await pendingForms(pp.id, cfg) };
      }
      if (q.get('again')) {
        const a = await apptByLink(q.get('again') || '', q.get('t') || '');
        if (!a) again = { invalid: true };
        else {
          const v0 = cfg.services.find((x: Any) => x.id === a.sid) || {}, nx = v0.next && services.find((x: Any) => x.id === v0.next) ? v0.next : (services.some((x: Any) => x.id === a.sid) ? a.sid : '');
          const { data: pr } = await db.from('records').select('data').eq('coll', 'patients').eq('id', a.pid).maybeSingle();
          const h = await history(a.pid);
          again = { aid: a.id, first: pr?.data?.pref || pr?.data?.first || '', sid: nx, stid: staff.some((x: Any) => x.id === a.stid) ? a.stid : '', mode: a.mode, lastAttended: h.lastAttended, returning: h.any, intake: (await intakeDone([a.pid])).has(a.pid) };
        }
      }
      return out({
        me, again, forms,
        manage,
        clinic: { look: cfg.clinic.look || 'classic', name: cfg.clinic.name, tagline: cfg.clinic.tagline, address: cfg.clinic.address, phone: cfg.clinic.phone, color: cfg.clinic.color },
        policy: { leadHrs: cfg.pol.leadHrs, maxDays: cfg.pol.maxDays, slotStep: cfg.pol.slotStep, text: cfg.pol.text, newPatientsOnline: cfg.pol.newPatientsOnline, cancelHrs: cfg.pol.cancelHrs, showPrices: cfg.pol.showPrices === true, selfManage: cfg.pol.selfManage === true, accounts: cfg.pol.accounts === true, reassessMonths: Number(cfg.pol.reassessMonths ?? 6) },
        services: services.map(publicService), staff: staff.map(publicStaff),
        busy: (await busyFor(n.date, last, cfg.services, Number(cfg.pol.buffer) || 0, except)).filter((b) => staff.some((s: Any) => s.id === b.stid)).map(({ stid, date, s, e }) => ({ stid, date, s, e })),
        form: f1 ? { qs: f1.qs, consent: f1.consent } : null, now: { date: n.date, min: n.min },
        cats: cfg.clinic.cats || {},
      });
    }
    if (req.method !== 'POST') return out({ error: 'Method not allowed' }, 405);

    const b: Any = await req.json().catch(() => ({}));
    if (b.hp_company) return out({ ok: false, error: 'Please try again.' }, 400); // honeypot: bots fill hidden fields
    const ipk = 'ip:' + (await sha(ipOf(req))).slice(0, 32);
    if (!(await allow(ipk + ':post', 60, 10))) return tooMany();
    if (b.action === 'signin' && !(await allow(ipk + ':signin', 10, 15))) return tooMany();
    if ((b.action === 'waitlist' || !b.action) && !(await allow(ipk + ':book', 8, 60))) return tooMany();
    if ((b.action === 'waitlist' || !b.action) && b.email && !(await allow('em:' + (await sha(clip(b.email, 120).toLowerCase())).slice(0, 32) + ':book', 6, 1440))) return tooMany();
    if (b.action === 'signin' || b.action === 'session' || b.action === 'signout') {
      if (cfg.pol.accounts !== true) return out({ error: 'Patient sign-in is not available. Please call or email us.' }, 403);
      if (b.action === 'signout') { const s0 = clip(b.s, 100); if (s0) await db.from('patient_sessions').delete().eq('token_hash', await sha(s0)); return out({ ok: true }); }
      if (b.action === 'session') {
        const code = clip(b.code, 100);
        const { data: c } = code.length >= 20 ? await db.from('patient_sessions').select('email,expires').eq('token_hash', await sha(code)).eq('kind', 'code').maybeSingle() : { data: null };
        if (!c || c.expires < new Date().toISOString()) return out({ error: 'This sign-in link has expired or was already used. Please ask for a new one.' }, 400);
        await db.from('patient_sessions').delete().eq('token_hash', await sha(code));
        const tok = newToken() + newToken();
        await db.from('patient_sessions').insert({ token_hash: await sha(tok), email: c.email, kind: 'session', expires: new Date(Date.now() + 60 * 864e5).toISOString() });
        return out({ ok: true, s: tok, me: await accountFor(c.email, cfg, n) });
      }
      // signin: always answer the same way, so nobody can test which emails are patients here
      const email = clip(b.email, 120).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return out({ error: 'Please enter a valid email address.' }, 400);
      const since = new Date(Date.now() - 15 * 60e3).toISOString();
      const { count } = await db.from('patient_sessions').select('token_hash', { count: 'exact', head: true }).eq('email', email).eq('kind', 'code').gte('created_at', since);
      const pts = await patientsByEmail(email);
      if (pts.length && (count || 0) < 3) {
        const code = newToken() + newToken();
        await db.from('patient_sessions').insert({ token_hash: await sha(code), email, kind: 'code', expires: new Date(Date.now() + 15 * 60e3).toISOString() });
        const site = String(cfg.clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '');
        const o = { id: 'm' + uid(), at: n.stamp, ch: 'Email', to: pts[0].id, kind: 'Sign-in link', subject: 'Your sign-in link', status: 'queued', via: 'online', link: `https://${site}/book/?signin=${code}`,
          body: `Hi ${pts[0].pref || pts[0].first}, here is your link to sign in and see your visits and receipts. It works once, for 15 minutes.\n\nIf you didn't ask for this, you can ignore this email.` };
        await db.from('records').insert({ coll: 'outbox', id: o.id, data: o });
      }
      return out({ ok: true });
    }
    if (b.action === 'form') {
      let pid = '';
      if (b.forms && b.ft) { if (await formLinkOk(clip(b.forms, 40), clip(b.ft, 80))) pid = clip(b.forms, 40); }
      else if (b.s && cfg.pol.accounts === true) { const em = await sessionEmail(clip(b.s, 100)), pts = em ? await patientsByEmail(em) : []; const p = pts.find((x) => x.id === clip(b.pid, 40)); if (p) pid = p.id; }
      if (!pid) return out({ error: 'This form link has expired. Please contact us and we\'ll send a new one.' }, 401);
      const list = await pendingForms(pid, cfg), it: Any = list.find((x: Any) => x.rid === clip(b.rid, 40));
      if (!it) return out({ error: 'This form was already completed.', forms: list }, 409);
      const ans: Any = {};
      for (const q of it.qs) ans[q.id] = clip(b.answers?.[q.id], 2000);
      if (!Object.values(ans).some((x) => x)) return out({ error: 'Please answer at least the first question.' }, 400);
      if (it.consent && !b.consent) return out({ error: 'Please tick the consent box to continue.' }, 400);
      const { data: r0 } = await db.from('records').select('data').eq('coll', 'responses').eq('id', it.rid).maybeSingle();
      const resp = { ...(r0?.data || {}), status: 'complete', done: n.date, via: 'online' };
      delete resp.a;
      await db.from('records').upsert([{ coll: 'responses', id: it.rid, data: resp }, { coll: 'answers', id: it.rid, data: { id: it.rid, rid: it.rid, pid, fid: it.fid, a: ans, at: n.date } }]);
      await db.from('audit_log').insert({ who: 'Patient (online)', what: 'Completed ' + it.name + ' online', pid });
      return out({ ok: true, forms: await pendingForms(pid, cfg) });
    }
    if (b.action === 'insurance') {
      if (cfg.pol.accounts !== true) return out({ error: 'Patient sign-in is not available.' }, 403);
      const em = await sessionEmail(clip(b.s, 100)), pts = em ? await patientsByEmail(em) : [];
      const p = pts.find((x) => x.id === clip(b.pid, 40));
      if (!p) return out({ error: 'Please sign in again.' }, 401);
      const insurer = clip(b.insurer, 80), member = clip(b.member, 60);
      if (!insurer) return out({ error: 'Pick your insurance company.' }, 400);
      const { data: cur } = await db.from('records').select('data').eq('coll', 'policies').eq('data->>pid', p.id);
      const mine = (cur || []).map((r) => r.data as Any);
      let po = b.po ? mine.find((x) => x.id === clip(b.po, 40)) : mine.find((x) => String(x.insurer).toLowerCase() === insurer.toLowerCase());
      if (po) { po = { ...po, insurer, member: member || po.member }; }
      else po = { id: 'w' + uid(), pid: p.id, insurer, plan: '', member, holder: 'Self', coverage: 80, max: 500, direct: false };
      await db.from('records').upsert({ coll: 'policies', id: po.id, data: po });
      await db.from('audit_log').insert({ who: 'Patient (online)', what: 'Updated insurance online: ' + insurer, pid: p.id });
      return out({ ok: true, me: await accountFor(em, cfg, n) });
    }
    if (b.action === 'upload') {
      if (cfg.pol.accounts !== true) return out({ error: 'Patient sign-in is not available.' }, 403);
      const em = await sessionEmail(clip(b.s, 100)), pts = em ? await patientsByEmail(em) : [];
      const p = pts.find((x) => x.id === clip(b.pid, 40));
      if (!p) return out({ error: 'Please sign in again.' }, 401);
      const kind = String(b.kind || '');
      if (!UP_KINDS[kind]) return out({ error: 'Choose what kind of document this is.' }, 400);
      const data = String(b.data || '');
      if (!data || data.length > Math.ceil(UP_MAX / 3) * 4 + 8) return out({ error: 'That file is over 10 MB. Try a smaller photo or a PDF.' }, 413);
      let bytes: Uint8Array;
      try { const bin = atob(data); bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); } catch { return out({ error: 'That file could not be read. Please try again.' }, 400); }
      if (bytes.length < 16 || bytes.length > UP_MAX) return out({ error: 'That file is empty or over 10 MB.' }, 413);
      const ft = sniff(bytes);
      if (!ft) return out({ error: 'Please send a PDF or a photo (JPG, PNG or HEIC).' }, 415);
      const { data: mine } = await db.from('records').select('data').eq('coll', 'uploads').eq('data->>pid', p.id);
      if ((mine || []).filter((r) => String((r.data as Any).at).slice(0, 10) === n.date).length >= 15) return out({ error: 'You\'ve sent a lot of documents today. Please email or call us if you need to send more.' }, 429);
      const id = 'u' + uid(), path = `${p.id}/patient-${id}.${ft.ext}`;
      const { error: se } = await db.storage.from('patient-files').upload(path, bytes, { contentType: ft.type, upsert: false });
      if (se) return out({ error: 'We couldn\u2019t save that file. Please try again.' }, 500);
      const base = clip(String(b.name || ''), 100).replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[^\w .()\-]+/g, '_').trim() || UP_KINDS[kind];
      const up = { id, pid: p.id, name: `${base}.${ft.ext}`, kind, note: clip(b.note, 300).trim(), size: bytes.length, type: ft.type, path, at: n.stamp, date: n.date, seen: false, from: 'patient' };
      const ptShort = ((p.pref || p.first || '') + ' ' + (p.last ? String(p.last)[0] + '.' : '')).trim();
      const site = String(cfg.clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '');
      const o = { id: 'm' + uid(), at: n.stamp, ch: 'Email', to: '', toStaff: 'clinic', kind: 'Staff · New document', subject: `New document from ${ptShort}`, status: 'queued', via: 'online',
        body: `${ptShort} sent a document: ${UP_KINDS[kind]}.\n\nOpen it in the admin, in the patient\u2019s Files tab: ${site}/admin/` };
      // also a message in the patient's thread, so it shows (and counts as unread) in the Messages tab
      const msg = { id: 'g' + uid(), pid: p.id, from: 'patient', text: `Sent a document: ${UP_KINDS[kind]} (${up.name})${up.note ? '. ' + up.note : ''}`, at: n.stamp, read: false, up: id };
      await db.from('records').insert([{ coll: 'uploads', id, data: up }, { coll: 'messages', id: msg.id, data: msg }, { coll: 'outbox', id: o.id, data: o }]);
      return out({ ok: true, me: await accountFor(em, cfg, n) });
    }
    if (b.action === 'message') {
      if (cfg.pol.accounts !== true) return out({ error: 'Patient sign-in is not available.' }, 403);
      const em = await sessionEmail(clip(b.s, 100)), pts = em ? await patientsByEmail(em) : [];
      const p = pts.find((x) => x.id === clip(b.pid, 40));
      if (!p) return out({ error: 'Please sign in again.' }, 401);
      const text = clip(b.text, 2000).trim();
      if (!text) return out({ error: 'Please write a message first.' }, 400);
      const { data: mine } = await db.from('records').select('data').eq('coll', 'messages').eq('data->>pid', p.id);
      if ((mine || []).filter((r) => (r.data as Any).from === 'patient' && String((r.data as Any).at).slice(0, 10) === n.date).length >= 20) return out({ error: 'You\'ve sent a lot of messages today. Please call us if it\'s urgent.' }, 429);
      const msg = { id: 'g' + uid(), pid: p.id, from: 'patient', text, at: n.stamp, read: false };
      const rows: Any[] = [{ coll: 'messages', id: msg.id, data: msg }];
      // tell the clinic inbox, without the message itself (it stays behind the admin sign-in)
      const site = String(cfg.clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '');
      const ptShort = ((p.pref || p.first || '') + ' ' + (p.last ? String(p.last)[0] + '.' : '')).trim();
      const o = { id: 'm' + uid(), at: n.stamp, ch: 'Email', to: '', toStaff: 'clinic', kind: 'Staff · New message', subject: `New message from ${ptShort}`, status: 'queued', via: 'online',
        body: `${ptShort} sent a secure message.\n\nRead and reply in the admin, under Messages: ${site}/admin/#messages` };
      rows.push({ coll: 'outbox', id: o.id, data: o });
      await db.from('records').insert(rows);
      return out({ ok: true, me: await accountFor(em, cfg, n) });
    }
    if (b.action === 'reschedule' || b.action === 'cancel') {
      if (cfg.pol.selfManage !== true) return out({ error: 'Online changes are turned off. Please call or email us to change your appointment.' }, 403);
      return await changeOnline(b, cfg, staff, services, n, last);
    }
    if (b.action === 'waitlist') {
      const v = services.find((x: Any) => x.id === b.sid);
      if (!v) return out({ error: 'That service is not available online. Please call us.' }, 400);
      const stid = b.stid === 'any' || !b.stid ? 'any' : (v.staff.includes(b.stid) && staff.some((x: Any) => x.id === b.stid) ? b.stid : 'any');
      const days = Array.isArray(b.days) ? [...new Set(b.days.map(Number).filter((d: number) => d >= 0 && d <= 6))] : [];
      if (!days.length) return out({ error: 'Pick at least one day that works for you.' }, 400);
      const time = ['any', 'morning', 'afternoon', 'evening'].includes(b.time) ? b.time : 'any';
      let until = clip(b.until, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < n.date) until = addDays(n.date, 30);
      if (until > addDays(n.date, 120)) until = addDays(n.date, 120);
      const pr = await findOrCreatePatient(b, n, cfg, mode0(v, b.mode));
      if ('error' in pr) return out({ error: pr.error }, 400);
      const p = pr.p;
      const w = { id: 'w' + uid(), pid: p.id, sid: v.id, stid, days, time, until, note: clip(b.note, 300) + (b.mode ? (b.note ? ' · ' : '') + 'Prefers ' + (b.mode === 'virtual' ? 'video' : b.mode === 'in-home' ? 'home visit' : b.mode) : ''), notified: '', via: 'online', created: n.date };
      const task = { id: 'w' + uid(), text: `Waitlist request: ${p.first} ${p.last} for ${v.name} (${stid === 'any' ? 'any therapist' : (staff.find((x: Any) => x.id === stid) || {}).name}), until ${until}`, due: n.date, who: stid === 'any' ? v.staff[0] : stid, done: false, pid: p.id };
      const { error } = await db.from('records').insert([{ coll: 'waitlist', id: w.id, data: w }, { coll: 'tasks', id: task.id, data: task }]);
      if (error) throw error;
      await db.from('audit_log').insert({ who: 'Patient (online booking)', what: 'Joined waitlist', pid: p.id });
      return out({ ok: true, waitlist: { service: v.name, until } });
    }
    const v = services.find((x: Any) => x.id === b.sid);
    const s = staff.find((x: Any) => x.id === b.stid);
    if (!v || !s || !v.staff.includes(s.id)) return out({ error: 'That service is not available online. Please call us.' }, 400);
    const mode = v.modes.includes(b.mode) ? b.mode : v.modes[0];
    const date = clip(b.date, 10), start = clip(b.start, 5);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start)) return out({ error: 'Pick a date and time.' }, 400);
    const t = toMin(start), dd = dayDiff(n.date, date);
    if (dd < 0 || date > last) return out({ error: 'That date is outside the booking window.' }, 400);
    if (dd * 1440 + t < n.min + (Number(cfg.pol.leadHrs) || 0) * 60) return out({ error: 'That time is too soon to book online. Please call us.' }, 400);
    const sh = s.shifts?.[dow(date)];
    if (!sh || (s.off || []).includes(date) || t < toMin(sh.s) || t + v.mins > toMin(sh.e)) return out({ error: 'That time is not available. Please pick another.' }, 409);
    if (sh.bs && sh.be && t < toMin(sh.be) && t + v.mins > toMin(sh.bs)) return out({ error: 'That time is not available. Please pick another.' }, 409);
    const busy = await busyFor(date, date, cfg.services, Number(cfg.pol.buffer) || 0);
    if (busy.some((x) => x.stid === s.id && t < x.e && t + v.mins > x.s)) return out({ error: 'Sorry, that time was just taken. Please pick another.' }, 409);

    // who is booking: a signed-in patient, a "Book again" link, or new details typed in
    let known: Any = null;
    if (b.s && cfg.pol.accounts === true) {
      const em = await sessionEmail(b.s), pts = em ? await patientsByEmail(em) : [];
      known = pts.find((x) => x.id === clip(b.pid, 40)) || (pts.length === 1 ? pts[0] : null);
      if (!known) return out({ error: 'Please sign in again to book.' }, 401);
    } else if (b.again && b.again.aid) {
      const a0 = await apptByLink(clip(b.again.aid, 40), clip(b.again.t, 80));
      if (!a0) return out({ error: 'This booking link has expired. Please fill in your details below.' }, 400);
      const { data: r } = await db.from('records').select('data').eq('coll', 'patients').eq('id', a0.pid).maybeSingle();
      known = r ? r.data : null;
      if (!known) return out({ error: 'Please fill in your details below.' }, 400);
    }
    if (!known) {
      const em = clip(b.email, 120).toLowerCase(), dob = clip(b.dob, 10);
      const { data: f0 } = em && dob ? await db.from('records').select('data').eq('coll', 'patients').eq('data->>email', em).eq('data->>dob', dob).limit(1) : { data: null };
      const rErr = ruleError(v, f0 && f0[0] ? await history(f0[0].data.id) : null, date, cfg);
      if (rErr) return out({ error: rErr, rule: true }, 400);
    } else {
      const rErr = ruleError(v, await history(known.id), date, cfg);
      if (rErr) return out({ error: rErr, rule: true }, 400);
    }
    if (mode === 'in-home' && clip(b.address, 200).length < 6 && !(known && String(known.address || '').length >= 6)) return out({ error: 'Please add the address for your home visit.' }, 400);
    if (!known && !b.consent) return out({ error: 'Please accept the consent to continue.' }, 400);
    const pr: Any = known ? { p: known, isNew: false } : await findOrCreatePatient(b, n, cfg, mode);
    if ('error' in pr) return out({ error: pr.error }, 400);
    const p = pr.p, isNew = pr.isNew;
    const first = p.first, lastName = p.last, phone = known ? String(p.phone || '') : clip(b.phone, 30), address = clip(b.address, 200) || (known && mode === 'in-home' ? String(p.address || '') : '');
    const changed = !isNew && (p.phone !== phone || (address && p.address !== address)) ? `Online booking gave phone ${phone}${address ? ', address ' + address : ''}` : '';
    const a = { id: 'w' + uid(), pid: p.id, sid: v.id, stid: s.id, date, start, mode, room: '', status: 'booked', inv: '', notes: [changed, clip(b.note, 500)].filter(Boolean).join(' · '), via: 'online', created: n.date, createdAt: n.stamp, grp: '', address: mode === 'in-home' ? address : '', direct: b.direct === true };
    const rows: Any[] = [{ coll: 'appts', id: a.id, data: a }];
    const f1 = cfg.forms.find((f: Any) => f.id === 'f1');
    const answers: Any = {};
    if (f1 && b.answers && typeof b.answers === 'object') for (const q of f1.qs) answers[q.id] = clip(b.answers[q.id], 2000);
    const answered = Object.values(answers).some((x) => x);
    if (answered) {
      // status (seen by the front desk) and answers (seen only with the intake permission) are stored apart
      const r = { id: 'w' + uid(), pid: p.id, fid: 'f1', status: 'complete', sent: n.date, done: n.date };
      rows.push({ coll: 'responses', id: r.id, data: r }, { coll: 'answers', id: r.id, data: { id: r.id, rid: r.id, pid: p.id, fid: 'f1', a: answers, at: n.date } });
    }
    else if (isNew) { const r = { id: 'w' + uid(), pid: p.id, fid: 'f1', status: 'sent', sent: n.date, done: '' }; rows.push({ coll: 'responses', id: r.id, data: r }); }
    else if (f1) {
      const { data: rs } = await db.from('records').select('data').eq('coll', 'responses').eq('data->>pid', p.id);
      const mine = (rs || []).map((r) => r.data as Any).filter((r) => r.fid === 'f1');
      if (!mine.some((r) => r.status === 'complete' || r.status === 'sent')) { const r = { id: 'w' + uid(), pid: p.id, fid: 'f1', status: 'sent', sent: n.date, done: '' }; rows.push({ coll: 'responses', id: r.id, data: r }); }
    }
    const needling = cfg.forms.find((f: Any) => f.when === 'service:' + v.id);
    let haveNeedling = false;
    if (needling && !isNew) { const { data: rs } = await db.from('records').select('data').eq('coll', 'responses').eq('data->>pid', p.id); haveNeedling = (rs || []).some((r: Any) => r.data.fid === needling.id && (r.data.status === 'complete' || r.data.status === 'sent')); }
    if (needling && !haveNeedling) { const r = { id: 'w' + uid(), pid: p.id, fid: needling.id, status: 'sent', sent: n.date, done: '' }; rows.push({ coll: 'responses', id: r.id, data: r }); }
    const insurer = clip(b.insurer, 80);
    if (insurer) {
      const { data: cur } = isNew ? { data: [] } : await db.from('records').select('data').eq('coll', 'policies').eq('data->>pid', p.id);
      if (!(cur || []).some((r: Any) => String(r.data.insurer).toLowerCase() === insurer.toLowerCase())) { const po = { id: 'w' + uid(), pid: p.id, insurer, plan: '', member: clip(b.member, 60), holder: 'Self', coverage: 80, max: 500, direct: false }; rows.push({ coll: 'policies', id: po.id, data: po }); }
    }
    const task = { id: 'w' + uid(), text: `New online booking: ${first} ${lastName}, ${v.name} on ${date} at ${start}${isNew ? ' (new patient)' : ''}`, due: n.date, who: s.id, done: false, pid: p.id };
    rows.push({ coll: 'tasks', id: task.id, data: task });
    const notif = cfg.notif || {};
    // forms still to fill in go out by email with a secure link (added by the mail sender)
    if (rows.some((r) => r.coll === 'responses' && r.data.status === 'sent') && (notif.intake?.on !== false)) {
      const o = { id: 'm' + uid(), at: n.stamp, ch: 'Email', to: p.id, kind: 'Intake form', subject: 'Please complete your intake form', status: 'queued', via: 'online',
        body: `Hi ${p.pref || first}, please complete your intake form before your visit on ${new Date(date + 'T12:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })}. It takes about 5 minutes and helps your therapist prepare.` };
      rows.push({ coll: 'outbox', id: o.id, data: o });
    }
    const fmtD = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
    const fmtT = (t: string) => { let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + ':' + pad(m) + ' ' + ap; };
    // staff emails: time and visit type only, never the patient's name or health details
    const ev = (notif.staff || {}).ev || {};
    const toTherapist = ev.t?.online !== undefined ? !!ev.t.online : true, toClinic = ev.c?.online !== undefined ? !!ev.c.online : true;
    if (toTherapist || toClinic) {
      const site = String(cfg.clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '');
      const short = new Date(date + 'T12:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }) + ' at ' + fmtT(start);
      const label = ({ virtual: 'Video', 'in-home': 'In home', 'in-person': 'In clinic' } as Any)[mode] || mode;
      const ptShort = ((p.pref || first || '') + ' ' + (lastName ? String(lastName)[0] + '.' : '')).trim();
      const sc = { kind: 'book', aid: a.id, date, start, service: v.name, mins: v.mins, mode, with: s.name, patient: ptShort, by: 'the patient, online' + (isNew ? ' (new patient)' : ''), count: 1, was: null };
      const mk = (toStaff: string) => ({ id: 'm' + uid(), at: n.stamp, ch: 'Email', to: '', toStaff, kind: 'Staff · New booking', subject: `${short} · New booking · ${ptShort}`, status: 'queued', via: 'online', sc: { ...sc, to: toStaff === 'clinic' ? 'team' : s.name },
        body: `New booking for ${s.name}: ${short}. ${v.name} (${label}, ${v.mins} min). Patient: ${ptShort}.\nBooked online by the patient${isNew ? ' (new patient)' : ''}.\n\nOpen the admin to see the details: ${site}/admin/` });
      if (toTherapist && s.email && s.notify !== false) { const o = mk(s.id); rows.push({ coll: 'outbox', id: o.id, data: o }); }
      if (toClinic) { const o = mk('clinic'); rows.push({ coll: 'outbox', id: o.id, data: o }); }
    }
    if (notif.confirm?.on !== false && notif.confirm?.email !== false && p.email) {
      const tpl = notif.tpl?.confirm || 'Hi {first}, your {service} with {practitioner} is booked for {date} at {time}.';
      const body = tpl.replace(/\{(\w+)\}/g, (m: string, k: string) => (({ first: p.pref || p.first, service: v.name, practitioner: s.name, date: fmtD(date), time: fmtT(start), link: String(cfg.clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '') + '/book' } as Any)[k] ?? m));
      const o = { id: 'm' + uid(), at: n.stamp, ch: 'Email', to: p.id, kind: 'Confirmation', body, status: 'queued', via: 'online', aid: a.id };
      rows.push({ coll: 'outbox', id: o.id, data: o });
    }
    const { error } = await db.from('records').insert(rows);
    if (error) throw error;
    await linkFor(a.id);
    await db.from('audit_log').insert({ who: 'Patient (online booking)', what: 'Booked online', pid: p.id });
    return out({ ok: true, booking: { date, start, service: v.name, practitioner: s.name, mode, mins: v.mins } });
  } catch (e) {
    console.error(e);
    return out({ error: 'Something went wrong on our side. Please try again or call us.' }, 500);
  }
});
