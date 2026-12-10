// Sends the clinic's emails through the clinic's own Gmail account.
// Runs every few minutes (scheduled in the database). Each run:
//   1. works out which appointment reminders are due and queues them,
//   2. sends every queued email in the outbox and marks it sent or failed.
// Nothing queued before email was switched on is ever sent (it is marked "skipped").
// Texts are not connected, so SMS entries are marked "skipped".
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const KEY = (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default']; } catch { return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!; } })();
const db = createClient(SB_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const TZ = 'America/Toronto';
const MAX_PER_RUN = 40;

type Any = Record<string, any>;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
// an admin signed in with 2-step verification (used for the "Send test email" button)
async function isAdmin(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token || token.split('.').length !== 3) return false;
  const { data } = await db.auth.getUser(token);
  if (!data?.user) return false;
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(b64 + '='.repeat((4 - b64.length % 4) % 4)));
    if (claims.aal !== 'aal2') return false;
  } catch { return false; }
  const { data: su } = await db.from('staff_users').select('role').eq('user_id', data.user.id).maybeSingle();
  return su?.role === 'admin';
}
const pad = (n: number) => String(n).padStart(2, '0');
const toMin = (t: string) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const addDays = (s: string, n: number) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10);
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
function now() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute), stamp: `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}` };
}
const fmtD = (s: string) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
const fmtT = (t: string) => { let [h, m] = String(t || '09:00').split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + ':' + pad(m) + ' ' + ap; };

const SUBJECT: Record<string, string> = {
  'Confirmation': 'Your appointment is booked',
  'Reminder': 'Reminder: your upcoming appointment',
  'Rescheduled': 'Your appointment has moved',
  'Cancellation': 'Your appointment has been cancelled',
  'Waitlist alert': 'A spot has opened up',
  'Intake form': 'Please complete your intake form',
  'Intake reminder': 'Reminder: please complete your intake form',
  'Missed visit': 'We missed you today',
  'Return visit reminder': 'Time for your next visit?',
  'Payment reminder': 'A balance is owing on your account',
  'Review request': 'How was your visit?',
  'Sign-in link': 'Your sign-in link',
  'Receipt': 'Your receipt',
};

async function rows(coll: string) {
  const { data, error } = await db.from('records').select('id,data').eq('coll', coll);
  if (error) throw error;
  return (data || []) as { id: string; data: Any }[];
}
async function put(coll: string, id: string, data: Any) {
  const { error } = await db.from('records').upsert({ coll, id, data });
  if (error) throw error;
}

const MODE: Record<string, string> = { virtual: 'Video visit', 'in-home': 'Home visit', 'in-person': 'In clinic' };
// the highlighted appointment box and the "need to change it" button for patient emails about a visit
function apptCard(clinic: Any, kind: string, a: Any, v: Any, s: Any, p: Any, token = '') {
  const color = esc(clinic.color || '#3f766d'), site = String(clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const cancelled = kind === 'Cancellation';
  const head = cancelled ? 'Cancelled appointment' : kind === 'Rescheduled' ? 'Your new appointment time' : 'Your appointment';
  const where = a.mode === 'in-home' ? (a.address || p.address || '') : a.mode === 'in-person' ? (clinic.address || '') : '';
  const strike = cancelled ? 'text-decoration:line-through;' : '';
  return `<div style="border:1px solid #dde4f2;border-left:5px solid ${color};border-radius:12px;background:#f6f8fd;padding:16px 18px;margin:18px 0">
    <div style="font-size:12px;font-weight:bold;letter-spacing:.6px;text-transform:uppercase;color:#5b6b85">${head}</div>
    <div style="font-size:22px;font-weight:bold;color:#12306b;margin:8px 0 2px;${strike}">${esc(fmtD(a.date))}</div>
    <div style="font-size:22px;font-weight:bold;color:${color};${strike}">${esc(fmtT(a.start))}${v.mins ? ` <span style="font-size:14px;font-weight:normal;color:#5b6b85">(${v.mins} min)</span>` : ''}</div>
    <div style="font-size:15px;line-height:1.5;margin-top:10px;color:#1d2433">${esc(v.name || 'Appointment')}${s.name ? ` with <b>${esc(s.name)}</b>` : ''}<br>${esc(MODE[a.mode] || '')}${where ? ' · ' + esc(where) : ''}</div></div>
    ${cancelled || token ? `<div style="margin:6px 0 4px"><a href="https://${esc(site)}/book/${token ? '?manage=' + esc(a.id) + '.' + esc(token) : ''}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 20px;border-radius:8px">${cancelled ? 'Book a new time' : 'Change or cancel this appointment'}</a></div>` : ''}
    ${cancelled ? '' : `<div style="font-size:13px;color:#5b6b85;margin-top:8px">${token ? `You can change or cancel online up to ${Number(clinic.policy?.cancelHrs) || 24} hours before your visit. After that, please ` : 'To change or cancel, please '}${clinic.phone ? 'call us at ' + esc(clinic.phone) + ' or ' : ''}reply to this email.</div>`}`;
}
// a single big button (sign-in link, book again)
function btnCard(clinic: Any, href: string, label: string, note = '') {
  const color = esc(clinic.color || '#3f766d');
  return `<div style="margin:18px 0 6px"><a href="${esc(href)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 20px;border-radius:8px">${esc(label)}</a></div>${note ? `<div style="font-size:13px;color:#5b6b85">${esc(note)}</div>` : ''}`;
}
// staff email card: what changed, when, what, with whom, which patient (first name + last initial) and who did it
function staffCard(clinic: Any, sc: Any, site: string, today: string, invite = true) {
  const color = clinic.color || '#3f766d';
  const head = ({ book: 'New booking', resched: 'Appointment moved', cancel: 'Appointment cancelled' } as Any)[sc.kind] || 'Appointment update';
  const D = (d: string, o: Any) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { timeZone: 'UTC', ...o });
  const t = (x: string) => { let [h, m] = String(x).split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + ':' + String(m).padStart(2, '0') + ' ' + ap; };
  const end = (x: string, mins: number) => { const [h, m] = String(x).split(':').map(Number), e = h * 60 + m + (Number(mins) || 0); return t(String(Math.floor(e / 60)).padStart(2, '0') + ':' + String(e % 60).padStart(2, '0')); };
  const days = Math.round((Date.parse(sc.date + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 864e5);
  const rel = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days > 1 && days < 14 ? 'In ' + days + ' days' : days < 0 ? '' : D(sc.date, { year: 'numeric' });
  const mode = ({ virtual: 'Video visit', 'in-home': 'Home visit', 'in-person': 'In clinic' } as Any)[sc.mode] || sc.mode || '';
  const cut = sc.kind === 'cancel' ? 'text-decoration:line-through;' : '';
  return `<div style="background:${esc(color)};color:#fff;border-radius:12px;padding:20px 22px;margin:4px 0 16px">
    <div style="font-size:13px;font-weight:bold;letter-spacing:.8px;text-transform:uppercase;opacity:.9;margin:0 0 12px">${esc(head)}${sc.count > 1 ? ' · ' + esc(String(sc.count)) + ' visits' : ''}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
      <td style="vertical-align:top;padding:0 16px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:86px;background:#fff;border-radius:10px;text-align:center;color:#1d2433;${sc.kind === 'cancel' ? 'opacity:.6;' : ''}">
        <tr><td style="background:#e8eeff;color:${esc(color)};font-size:13px;font-weight:bold;letter-spacing:1px;padding:5px 0;border-radius:10px 10px 0 0">${esc(D(sc.date, { month: 'short' }).toUpperCase().replace('.', ''))}</td></tr>
        <tr><td style="font-size:38px;font-weight:bold;line-height:1;padding:8px 0 2px;${cut}">${esc(D(sc.date, { day: 'numeric' }))}</td></tr>
        <tr><td style="font-size:13px;color:#5b6676;padding:0 0 8px">${esc(D(sc.date, { weekday: 'short' }))}</td></tr></table></td>
      <td style="vertical-align:top;color:#fff">
        <div style="font-size:30px;font-weight:bold;line-height:1.1;color:#fff;${cut}">${esc(t(sc.start))}</div>
        <div style="font-size:15px;opacity:.9;margin-top:4px;color:#fff">to ${esc(end(sc.start, sc.mins))}${sc.mins ? ' · ' + esc(String(sc.mins)) + ' min' : ''}</div>
        ${rel ? `<div style="display:inline-block;margin-top:8px;background:#ffffff;color:${esc(color)};border-radius:20px;padding:3px 10px;font-size:13px;font-weight:bold">${esc(rel)}</div>` : ''}
        <div style="font-size:14px;opacity:.9;margin-top:8px;color:#fff">${esc(D(sc.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</div></td></tr></table>
    ${sc.was ? `<div style="font-size:14px;margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.3)">Was <s>${esc(D(sc.was.date, { weekday: 'short', month: 'short', day: 'numeric' }))} at ${esc(t(sc.was.start))}</s>${sc.was.with ? ' with ' + esc(sc.was.with) : ''}</div>` : ''}
    <div style="font-size:16px;line-height:1.55;margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.3)"><b>${esc(sc.patient || 'Patient')}</b> · ${esc(sc.service)}<br>with ${esc(sc.with)} · ${esc(mode)}<br><span style="opacity:.85;font-size:14px">${sc.kind === 'cancel' ? 'Cancelled' : sc.kind === 'resched' ? 'Moved' : 'Booked'} by ${esc(sc.by || 'the clinic')}</span></div></div>
    <p style="margin:0 0 6px"><a href="https://${esc(site)}/admin/" style="display:inline-block;background:${esc(color)};color:#fff;text-decoration:none;font-weight:bold;padding:11px 18px;border-radius:8px">Open the schedule</a></p>
    ${invite ? `<p style="margin:0;font-size:13px;color:#7a8396">${sc.kind === 'cancel' ? 'Your calendar entry is removed if you added it.' : 'Tap the invite to add it to your calendar.'}</p>` : ''}`;
}
// calendar invite so the visit shows in the therapist's own calendar (moves update it, cancellations remove it)
function staffIcs(clinic: Any, sc: Any, site: string, org: string) {
  if (!sc.aid) return null;
  const p2 = (x: number) => String(x).padStart(2, '0');
  const local = (d: string, hm: string, add = 0) => { const [h, m] = hm.split(':').map(Number), e = h * 60 + m + add; return d.replace(/-/g, '') + 'T' + p2(Math.floor(e / 60)) + p2(e % 60) + '00'; };
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const txt = (x: string) => String(x || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const mode = ({ virtual: 'Video visit', 'in-home': 'Home visit', 'in-person': 'In clinic' } as Any)[sc.mode] || '';
  const method = sc.kind === 'cancel' ? 'CANCEL' : 'REQUEST';
  const content = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + txt(clinic.name || 'Virtual Physio') + '//Clinic//EN', 'METHOD:' + method,
    'BEGIN:VTIMEZONE', 'TZID:America/Toronto', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0400', 'TZNAME:EDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0500', 'TZNAME:EST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', ...(org ? ['ORGANIZER;CN=' + txt(clinic.name || 'Clinic') + ':mailto:' + org] : []),
    'UID:' + sc.aid + '@' + site, 'SEQUENCE:' + Math.floor(Date.now() / 1000), 'DTSTAMP:' + stamp,
    'DTSTART;TZID=America/Toronto:' + local(sc.date, sc.start), 'DTEND;TZID=America/Toronto:' + local(sc.date, sc.start, Number(sc.mins) || 30),
    'SUMMARY:' + txt((sc.patient ? sc.patient + ' · ' : '') + sc.service), 'LOCATION:' + txt(mode + (clinic.name ? ' · ' + clinic.name : '')),
    'DESCRIPTION:' + txt(`${sc.service} with ${sc.with}. ${sc.kind === 'cancel' ? 'Cancelled' : 'Booked'} by ${sc.by}. Details: https://${site}/admin/`),
    'STATUS:' + (sc.kind === 'cancel' ? 'CANCELLED' : 'CONFIRMED'), 'TRANSP:OPAQUE', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return { method, content };
}
function htmlMail(clinic: Any, text: string, forStaff = false, card = '') {
  const color = clinic.color || '#3f766d';
  const site = String(clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (card) text = text.replace(new RegExp('\\s*(Need to change it\\?\\s*)?(https?:\\/\\/)?' + site + '\\/book\\S*', 'gi'), '').trim();
  const body = esc(text).replace(new RegExp('(https?:\\/\\/[^\\s<]+|' + site + '\\/[^\\s<]*)', 'g'), (u) => `<a href="${u.startsWith('http') ? u : 'https://' + u}" style="color:${color}">${u}</a>`).replace(/\n/g, '<br>');
  const foot = [clinic.name, clinic.phone, clinic.address].filter(Boolean).map(esc).join(' · ');
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1d2433">
  <div style="background:${esc(color)};color:#fff;padding:14px 20px;border-radius:10px 10px 0 0;font-size:18px;font-weight:bold">${esc(clinic.name || 'Virtual Physio')}</div>
  <div style="border:1px solid #e3e7ef;border-top:0;padding:20px;border-radius:0 0 10px 10px;font-size:15px;line-height:1.55">${body}${card}</div>
  <p style="color:#7a8396;font-size:12px;margin:12px 4px">${foot}<br>${forStaff ? "You're receiving this because you're on the clinic team. Change this in Setup &rsaquo; Staff." : "You're receiving this because you have an appointment with us. Reply to this email if you have any questions."}</p></div>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  // the database timer sends a private key that only the database and this function can read;
  // an admin can also call this to send a test email to the clinic's own inbox
  const { data: runKey } = await db.rpc('mail_run_key');
  const given = req.headers.get('x-run-key') || '';
  const byTimer = !!runKey && given.length === String(runKey).length && given === runKey;
  const byAdmin = !byTimer && await isAdmin(req);
  if (!byTimer && !byAdmin) return json({ error: 'Not allowed' }, 401);
  const b: Any = await req.json().catch(() => ({}));
  if (byAdmin && !b.test) return json({ error: 'Not allowed' }, 401);
  const { data: login } = await db.rpc('mail_login');
  const row = Array.isArray(login) ? login[0] : login;
  const GMAIL_USER = String(row?.gmail_user || Deno.env.get('GMAIL_USER') || '').trim();
  const GMAIL_PASS = String(row?.gmail_pass || Deno.env.get('GMAIL_APP_PASSWORD') || '').replace(/\s+/g, '');
  if (!GMAIL_USER || !GMAIL_PASS) return json({ ok: false, configured: false, note: 'Email is not set up yet. Add your Gmail app password in Setup > Reminders & notifications.' });

  const mailer = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
  const n = now();
  const settings = Object.fromEntries((await rows('settings')).map((r) => [r.id, r.data]));
  const clinic = settings.clinic || {}, notif = settings.notif || {};
  const from = `"${String(clinic.name || 'Virtual Physio').replace(/"/g, '')}" <${GMAIL_USER}>`;

  // test: send one email to the clinic's own inbox only
  if (b.test) {
    try {
      await mailer.sendMail({ from, to: GMAIL_USER, subject: 'Test from your booking system', text: 'Email sending is working. Patients will now get confirmations and reminders from this address.', html: htmlMail(clinic, 'Email sending is working. Patients will now get confirmations and reminders from this address.') });
      return json({ ok: true, test: 'sent' });
    } catch (e) {
      const msg = String((e as Error).message || e);
      return json({ ok: false, test: 'failed', error: /Invalid login|not accepted|535/i.test(msg) ? 'Gmail did not accept that address and app password. Check both and try again.' : msg.slice(0, 300) });
    }
  }

  // first run with a working password: remember the start, so older queued items are never sent
  let mail = settings.mail;
  if (mail && mail.configured === false) return json({ ok: false, configured: false, note: 'Email is turned off.' });
  if (!mail || !mail.since) { mail = { ...(mail || {}), since: n.stamp, user: GMAIL_USER }; }
  mail.lastRun = n.stamp; mail.user = GMAIL_USER; mail.active = true;

  const patients = new Map((await rows('patients')).map((r) => [r.id, r.data]));
  const services = new Map((await rows('services')).map((r) => [r.id, r.data]));
  const staff = new Map((await rows('staff')).map((r) => [r.id, r.data]));
  const outbox = await rows('outbox');
  const fill = (t: string, a: Any) => {
    const p = patients.get(a.pid) || {}, v = services.get(a.sid) || {}, s = staff.get(a.stid) || {};
    return String(t || '').replace(/\{(\w+)\}/g, (m, k) => (({ first: p.pref || p.first, service: v.name, practitioner: s.name, date: fmtD(a.date), time: fmtT(a.start), link: String(clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '') + '/book' } as Any)[k] ?? m));
  };

  // 1. queue due email reminders (appointments booked after email was switched on, or queued by staff)
  let queued = 0;
  if (notif.reminder?.on !== false) {
    const hrs = Number(notif.reminder?.emailHrs) || 24;
    const haveRef = new Set(outbox.map((o) => o.data.ref).filter(Boolean));
    const { data: appts } = await db.from('records').select('id,data').eq('coll', 'appts').gte('data->>date', n.date).lte('data->>date', addDays(n.date, Math.ceil(hrs / 24) + 1));
    for (const r of appts || []) {
      const a = r.data;
      if (a.status !== 'booked' || a.remE) continue;
      // only appointments booked after email was switched on (by exact time when known; same-day bookings without a time are skipped)
      const createdAt = String(a.createdAt || '');
      if (createdAt ? createdAt < mail.since : String(a.created || '') <= mail.since.slice(0, 10)) continue;
      const minsAway = dayDiff(n.date, a.date) * 1440 + toMin(a.start) - n.min;
      if (minsAway <= 0 || minsAway > hrs * 60) continue;
      const p = patients.get(a.pid);
      if (!p || !p.email || p.remind?.email === false) continue;
      const ref = 'rem:' + a.id;
      if (haveRef.has(ref)) continue;
      const tpl = notif.tpl?.reminder || 'Reminder: {service} with {practitioner} on {date} at {time}.';
      const o = { id: 'm' + uid(), at: n.stamp, ch: 'Email', to: a.pid, kind: 'Reminder', body: fill(tpl, a), status: 'queued', ref, via: 'auto' };
      await put('outbox', o.id, o); outbox.push({ id: o.id, data: o }); haveRef.add(ref); queued++;
    }
  }

  // 2. send queued emails
  let sent = 0, failed = 0, skipped = 0;
  const APPT_KINDS = ['Confirmation', 'Reminder', 'Rescheduled', 'Cancellation'];
  const wantIds = outbox.filter((o) => o.data.status === 'queued' && APPT_KINDS.includes(o.data.kind)).map((o) => o.data.aid || (String(o.data.ref || '').startsWith('rem:') ? String(o.data.ref).slice(4) : '')).filter(Boolean);
  const apptById = new Map<string, Any>();
  if (wantIds.length) { const { data } = await db.from('records').select('id,data').eq('coll', 'appts').in('id', [...new Set(wantIds)]); (data || []).forEach((r) => apptById.set(r.id, r.data)); }
  const todo = outbox.filter((o) => o.data.status === 'queued').sort((x, y) => String(x.data.at).localeCompare(String(y.data.at)));
  for (const o of todo) {
    const m = { ...o.data };
    if (String(m.at) < mail.since) { m.status = 'skipped'; m.note = 'Queued before email was switched on'; await put('outbox', o.id, m); skipped++; continue; }
    if (m.ch !== 'Email') { m.status = 'skipped'; m.note = 'Text messages are not connected'; await put('outbox', o.id, m); skipped++; continue; }
    if (sent + failed >= MAX_PER_RUN) break;
    let toEmail = '';
    if (m.toStaff) {
      toEmail = m.toStaff === 'clinic' ? String(clinic.email || GMAIL_USER) : String((staff.get(m.toStaff) || {}).email || '');
      if (!toEmail) { m.status = 'failed'; m.note = 'No email address for this staff member'; await put('outbox', o.id, m); failed++; continue; }
    } else {
      const p = patients.get(m.to);
      if (!p || !p.email) { m.status = 'failed'; m.note = 'No email address on file'; await put('outbox', o.id, m); failed++; continue; }
      toEmail = String(p.email).trim();
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(toEmail)) { m.status = 'failed'; m.note = 'Email address is not valid: ' + toEmail.slice(0, 60); await put('outbox', o.id, m); failed++; continue; }
    try {
      const att = m.att && m.att.b64 ? [{ filename: String(m.att.name || 'document.pdf').replace(/[^\w.\- ]/g, ''), content: m.att.b64, encoding: 'base64', contentType: 'application/pdf' }] : undefined;
      const ap = !m.toStaff && APPT_KINDS.includes(m.kind) ? apptById.get(m.aid || (String(m.ref || '').startsWith('rem:') ? String(m.ref).slice(4) : '')) : null;
      let token = '';
      if (ap && m.kind !== 'Cancellation' && ap.status === 'booked' && clinic.policy?.selfManage === true) {
        const { data: l } = await db.from('appt_links').select('token').eq('aid', ap.id).maybeSingle();
        token = l?.token || Array.from(crypto.getRandomValues(new Uint8Array(18)), (x) => x.toString(16).padStart(2, '0')).join('');
        if (!l?.token) await db.from('appt_links').upsert({ aid: ap.id, token });
      }
      let card = ap ? apptCard(clinic, m.kind, ap, services.get(ap.sid) || {}, staff.get(ap.stid) || {}, patients.get(ap.pid) || {}, token) : '';
      let extra = token ? `\n\nChange or cancel: https://${String(clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '')}/book/?manage=${ap.id}.${token}` : '';
      const site = String(clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '');
      if (!m.toStaff && m.kind === 'Portal message') { const href = `https://${String(clinic.website || 'virtualphysio.ca').replace(/^https?:\/\//, '').replace(/\/+$/, '')}/book/#messages`; card = btnCard(clinic, href, 'Read and reply', 'Sign in with this email address to read it. For your privacy, the message itself isn\u2019t in this email.'); extra = '\n\nRead and reply: ' + href; }
      if (m.kind === 'Sign-in link' && m.link) { card = btnCard(clinic, m.link, 'Sign in', 'This link works once and expires in 15 minutes.'); extra = '\n\nSign in: ' + m.link; }
      if (m.toStaff && m.sc && m.sc.date) {
        const first = String(m.sc.to || '').split(' ')[0];
        card = staffCard(clinic, m.sc, site, n.date, m.toStaff !== 'clinic');
        m._ics = m.toStaff !== 'clinic' ? staffIcs(clinic, m.sc, site, GMAIL_USER) : null;
        m.body = String(m.body || '').replace(/\n\nOpen the admin to see the details:[^\n]*$/, '') + `\n\nOpen the schedule: https://${site}/admin/`;
        m._html = (first && first !== 'team' ? `Hello ${first},` : 'Hello team,');
      }
      // intake forms: a secure link straight to the patient's own forms (replaces the plain booking-page link in the text)
      let body = String(m.body || '');
      if (!m.toStaff && ['Intake form', 'Intake reminder'].includes(m.kind) && m.to) {
        const { data: fl } = await db.from('form_links').select('token').eq('pid', m.to).maybeSingle();
        let ft = fl?.token || '';
        if (!ft) { ft = Array.from(crypto.getRandomValues(new Uint8Array(18)), (x) => x.toString(16).padStart(2, '0')).join(''); await db.from('form_links').upsert({ pid: m.to, token: ft }); }
        const href = `https://${site}/book/?forms=${encodeURIComponent(m.to)}.${ft}`;
        const esc = site.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        body = body.replace(new RegExp('(https?://)?(www\\.)?' + esc + '/book/?(?![\\w?#=])', 'g'), '').replace(/\s+([.,])/g, '$1').replace(/\s*:\s*(?=\n|$)/g, '.').replace(/\.\.+/g, '.').trim();
        card += btnCard(clinic, href, 'Fill in my form', 'Takes about 5 minutes. Your answers go only to your therapist.');
        extra += '\n\nFill in your form: ' + href;
      }
      // "Book again": after a visit (receipt), when it's time to come back, or after a missed visit
      if (!m.toStaff && ['Receipt', 'Return visit reminder', 'Missed visit'].includes(m.kind) && m.aid) {
        let ag = apptById.get(m.aid);
        if (!ag) { const { data: r } = await db.from('records').select('data').eq('coll', 'appts').eq('id', m.aid).maybeSingle(); ag = r ? r.data : null; }
        if (ag) {
          const { data: l } = await db.from('appt_links').select('token').eq('aid', ag.id).maybeSingle();
          let tk = l?.token || '';
          if (!tk) { tk = Array.from(crypto.getRandomValues(new Uint8Array(18)), (x) => x.toString(16).padStart(2, '0')).join(''); await db.from('appt_links').upsert({ aid: ag.id, token: tk }); }
          const href = `https://${site}/book/?again=${ag.id}.${tk}`;
          card += btnCard(clinic, href, 'Book your next visit', 'Your therapist and visit type are already picked. Just choose a time.');
          extra += '\n\nBook your next visit: ' + href;
        }
      }
      await mailer.sendMail({ from, to: toEmail, replyTo: GMAIL_USER, subject: m.subject || SUBJECT[m.kind] || `${m.kind} from ${clinic.name || 'Virtual Physio'}`, text: (m.body ? (m._html ? String(m.body) : body) : '') + extra, html: htmlMail(clinic, m._html || body, !!m.toStaff, card), attachments: att, ...(m._ics ? { icalEvent: { method: m._ics.method, filename: 'appointment.ics', content: m._ics.content } } : {}) });
      m.status = 'sent'; m.sentAt = now().stamp; m.toEmail = toEmail; delete m.note; delete m._html; delete m._ics;
      if (m.att) m.att = { name: m.att.name }; // keep the record small once sent
      sent++;
    } catch (e) {
      m.status = 'failed'; m.note = String((e as Error).message || e).slice(0, 200); failed++;
      if (/Invalid login|Username and Password not accepted|535/i.test(m.note)) { m.status = 'queued'; mail.error = 'Gmail rejected the app password. Create a new one and enter it in Setup > Reminders & notifications.'; await put('settings', 'mail', mail); return json({ ok: false, error: mail.error }); }
    }
    delete m._html; delete m._ics;
    await put('outbox', o.id, m);
  }
  delete mail.error;
  await put('settings', 'mail', mail);
  return json({ ok: true, queued, sent, failed, skipped });
});
