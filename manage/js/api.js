/* Talking to the order system. Admin calls are POSTs with a text/plain JSON body (no CORS preflight), carrying this
 * device's token. Offline: the last snapshot is kept on the device, and changes wait in a queue until the connection is back. */
import { CONFIG } from './config.js';
import { applyLocal } from './ops.js';
const K = { token: 'sk_token', dev: 'sk_device', snap: 'sk_snapshot', snapAt: 'sk_snapshot_at', queue: 'sk_queue', cid: 'sk_client' };
const ls = window.localStorage;
const read = (k, d) => { try { const v = ls.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const write = (k, v) => { try { ls.setItem(k, JSON.stringify(v)); } catch { /* storage full or private mode */ } };

export const auth = {
  token: () => read(K.token, ''),
  device: () => read(K.dev, null),
  save(token, device) { write(K.token, token); write(K.dev, device); },
  setUser(name) { const d = read(K.dev, null); if (d && name && d.user !== name) write(K.dev, Object.assign({}, d, { user: name })); },
  user: () => (read(K.dev, null) || {}).user || '',
  clear() { [K.token, K.dev, K.snap, K.snapAt, K.queue].forEach(k => ls.removeItem(k)); }
};
export const cache = {
  snapshot: () => read(K.snap, null), savedAt: () => read(K.snapAt, null),
  save(s) { write(K.snap, s); write(K.snapAt, new Date().toISOString()); }
};
export const queue = { list: () => read(K.queue, []), set: q => write(K.queue, q) };

export class ApiError extends Error { constructor(msg, code) { super(msg); this.code = code; } }
/* A random id this device keeps, so the order system can slow down wrong guesses from one device. It is not a secret and not a login. */
const clientId = () => { let c = read(K.cid, ''); if (!c) { c = uid(); write(K.cid, c); } return c; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

async function post(body, timeoutMs = 30000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(CONFIG.ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', signal: ctl.signal, cache: 'no-store', credentials: 'omit' });
    if (!res.ok) throw new ApiError('The order system answered ' + res.status + '.', 'network');
    return await res.json();
  } catch (e) { if (e instanceof ApiError) throw e; throw new ApiError('No connection to the order system.', 'network'); }
  finally { clearTimeout(t); }
}
function check(r) {
  if (r && r.ok) return r;
  const code = (r && r.error) || 'server_error';
  if (code === 'unauthorized') { auth.clear(); }
  throw new ApiError((r && r.message) || 'Something went wrong.', code);
}

export async function pair(code, deviceName) {
  const r = check(await post({ action: 'manage', op: 'pair', code, device_name: deviceName, client: clientId() }));
  auth.save(r.token, { id: r.device_id, name: r.device_name, paired: new Date().toISOString(), user: r.user && r.user.name || '' });
  return r;
}
export async function call(op, args = {}, mid) {
  const r = check(await post({ action: 'manage', op, token: auth.token(), args, mid }));
  if (r.token === 'revoked') auth.clear();
  else if (r.token) auth.save(r.token, Object.assign({}, auth.device(), { paired: new Date().toISOString() }));
  if (r.snapshot) cache.save(r.snapshot);
  return r;
}
export const snapshot = async () => (await call('snapshot')).snapshot;

/* A change: try now; if there is no connection, keep it for later and update the saved snapshot so the screen reflects it. */
const QUEUEABLE = ['setStage', 'markPaid', 'updateOrder', 'check'];
export async function mutate(op, args, label) {
  const mid = uid();
  try { return await call(op, args, mid); }
  catch (e) {
    if (e.code !== 'network' || !QUEUEABLE.includes(op)) throw e;
    queue.set(queue.list().concat([{ mid, op, args, label, at: new Date().toISOString() }]));
    const s = cache.snapshot(); if (s) cache.save(applyLocal(s, op, args));
    return { ok: true, queued: true, snapshot: cache.snapshot() };
  }
}
export async function flush() {
  let q = queue.list(), sent = 0, failed = [];
  for (const item of q) {
    try { await call(item.op, item.args, item.mid); sent++; }
    catch (e) { if (e.code === 'network') { failed = failed.concat(q.slice(q.indexOf(item))); break; } failed.push(Object.assign({}, item, { error: e.message })); }
  }
  queue.set(failed.filter(f => !f.error));
  return { sent, left: failed.filter(f => !f.error).length, errors: failed.filter(f => f.error) };
}
