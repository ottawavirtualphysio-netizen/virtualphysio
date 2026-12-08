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
  return { clinic: c.clinic || {}, pol, staff: c.staff, services: c.services, forms: c.forms };
}
async function busyFor(from: string, to: string, services: Any[], buffer: number) {
  const { data, error } = await db.from('records').select('data').eq('coll', 'appts').gte('data->>date', from).lte('data->>date', to);
  if (error) throw error;
  const mins = (sid: string) => (services.find((v) => v.id === sid) || { mins: 60 }).mins;
  const { data: bl, error: be } = await db.from('records').select('data').eq('coll', 'blocks').gte('data->>date', from).lte('data->>date', to);
  if (be) throw be;
  const blocks = (bl || []).map((r) => r.data).map((b) => ({ stid: b.stid, date: b.date, s: b.all ? 0 : toMin(b.s), e: b.all ? 1440 : toMin(b.e) }));
  return (data || []).map((r) => r.data).filter((a) => a.status !== 'cancelled' && a.status !== 'noshow')
    .map((a) => ({ stid: a.stid, date: a.date, s: toMin(a.start) - buffer, e: toMin(a.start) + mins(a.sid) + buffer })).concat(blocks);
}
const publicStaff = (s: Any) => ({ id: s.id, name: s.name, title: s.title, bio: s.bio, color: s.color, photo: typeof s.photo === 'string' && s.photo.startsWith('data:image/') ? s.photo : '', shifts: s.shifts, off: s.off || [] });
const publicService = (v: Any) => ({ id: v.id, name: v.name, cat: v.cat, mins: v.mins, price: v.price, staff: v.staff, modes: v.modes, desc: v.desc });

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
      return out({
        clinic: { name: cfg.clinic.name, tagline: cfg.clinic.tagline, address: cfg.clinic.address, phone: cfg.clinic.phone, color: cfg.clinic.color },
        policy: { leadHrs: cfg.pol.leadHrs, maxDays: cfg.pol.maxDays, slotStep: cfg.pol.slotStep, text: cfg.pol.text, newPatientsOnline: cfg.pol.newPatientsOnline, cancelHrs: cfg.pol.cancelHrs },
        services: services.map(publicService), staff: staff.map(publicStaff),
        busy: (await busyFor(n.date, last, cfg.services, Number(cfg.pol.buffer) || 0)).filter((b) => staff.some((s: Any) => s.id === b.stid)).map(({ stid, date, s, e }) => ({ stid, date, s, e })),
        form: f1 ? { qs: f1.qs, consent: f1.consent } : null, now: { date: n.date, min: n.min },
        cats: cfg.clinic.cats || {},
      });
    }
    if (req.method !== 'POST') return out({ error: 'Method not allowed' }, 405);

    const b: Any = await req.json().catch(() => ({}));
    if (b.website) return out({ ok: true }); // honeypot: bots fill hidden fields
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

    const first = clip(b.first, 60), lastName = clip(b.last, 60), email = clip(b.email, 120).toLowerCase(), phone = clip(b.phone, 30), dob = clip(b.dob, 10);
    const address = clip(b.address, 200);
    if (!first || !lastName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || phone.replace(/\D/g, '').length < 10 || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return out({ error: 'Please fill in your name, email, mobile number and date of birth.' }, 400);
    if (mode === 'in-home' && address.length < 6) return out({ error: 'Please add the address for your home visit.' }, 400);
    if (!b.consent) return out({ error: 'Please accept the consent to continue.' }, 400);

    // match an existing patient only on email AND date of birth, so nobody is attached to the wrong file
    const { data: found } = await db.from('records').select('data').eq('coll', 'patients').eq('data->>email', email).eq('data->>dob', dob).limit(1);
    let p: Any = found && found[0] ? found[0].data : null;
    const isNew = !p;
    if (isNew) {
      if (cfg.pol.newPatientsOnline === false) return out({ error: 'New patients, please call us to book your first visit.' }, 400);
      p = { id: 'w' + uid(), first, last: lastName, pref: '', dob, sex: '', email, phone, address, emerg: '', alert: '', tags: [], remind: { email: true, sms: !!b.sms }, card: '', created: n.date, plan: null, files: [], family: '' };
      const { error } = await db.from('records').insert({ coll: 'patients', id: p.id, data: p });
      if (error) throw error;
    }
    const changed = !isNew && (p.phone !== phone || (address && p.address !== address)) ? `Online booking gave phone ${phone}${address ? ', address ' + address : ''}` : '';
    const a = { id: 'w' + uid(), pid: p.id, sid: v.id, stid: s.id, date, start, mode, room: '', status: 'booked', inv: '', notes: [changed, clip(b.note, 500)].filter(Boolean).join(' · '), via: 'online', created: n.date, grp: '', address: mode === 'in-home' ? address : '' };
    const rows: Any[] = [{ coll: 'appts', id: a.id, data: a }];
    const f1 = cfg.forms.find((f: Any) => f.id === 'f1');
    const answers: Any = {};
    if (f1 && b.answers && typeof b.answers === 'object') for (const q of f1.qs) answers[q.id] = clip(b.answers[q.id], 2000);
    const answered = Object.values(answers).some((x) => x);
    if (answered) { const r = { id: 'w' + uid(), pid: p.id, fid: 'f1', status: 'complete', sent: n.date, done: n.date, a: answers }; rows.push({ coll: 'responses', id: r.id, data: r }); }
    else if (isNew) { const r = { id: 'w' + uid(), pid: p.id, fid: 'f1', status: 'sent', sent: n.date, done: '', a: {} }; rows.push({ coll: 'responses', id: r.id, data: r }); }
    const needling = cfg.forms.find((f: Any) => f.when === 'service:' + v.id);
    if (needling) { const r = { id: 'w' + uid(), pid: p.id, fid: needling.id, status: 'sent', sent: n.date, done: '', a: {} }; rows.push({ coll: 'responses', id: r.id, data: r }); }
    const insurer = clip(b.insurer, 80);
    if (insurer) { const po = { id: 'w' + uid(), pid: p.id, insurer, plan: '', member: clip(b.member, 60), holder: 'Self', coverage: 80, max: 500, direct: false }; rows.push({ coll: 'policies', id: po.id, data: po }); }
    const task = { id: 'w' + uid(), text: `New online booking: ${first} ${lastName}, ${v.name} on ${date} at ${start}${isNew ? ' (new patient)' : ''}`, due: n.date, who: s.id, done: false, pid: p.id };
    rows.push({ coll: 'tasks', id: task.id, data: task });
    const { error } = await db.from('records').insert(rows);
    if (error) throw error;
    await db.from('audit_log').insert({ who: 'Patient (online booking)', what: 'Booked online', pid: p.id });
    return out({ ok: true, booking: { date, start, service: v.name, practitioner: s.name, mode, mins: v.mins } });
  } catch (e) {
    console.error(e);
    return out({ error: 'Something went wrong on our side. Please try again or call us.' }, 500);
  }
});
