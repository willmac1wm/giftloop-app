import React, { useCallback, useEffect, useState } from 'react';
import {
  Cloud, Plus, Trash2, Mail, BellRing, Shuffle, RefreshCw, Loader2, CheckCircle2,
} from 'lucide-react';
import {
  addServerMembers, createServerExchange, getServerExchange, loadOrganizedExchanges,
  rememberOrganizedExchange, resendServerInvite, runServerDraw, sendServerReminders,
  setServerExclusions,
} from '../utils/serverApi';

const inputCls =
  'bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 w-full';

/**
 * Hosted (DrawNames-style) organizer panel.
 *
 * The organizer creates exchanges on the server, adds participants by
 * email, sets mutual exclusions, runs the draw server-side, and the
 * service emails everyone their join link. Resend + reminder tools live
 * here too. One organizer can run several exchanges — the ones created in
 * this browser are listed and switchable at the top. The classic on-device
 * link mode above is untouched.
 */
export default function ServerExchangePanel() {
  const [organized, setOrganized] = useState(() => loadOrganizedExchanges());
  const [selectedId, setSelectedId] = useState(() => loadOrganizedExchanges()[0]?.id || '');
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');

  // create form
  const [form, setForm] = useState({
    title: '', exchangeDate: '', budget: '$50', message: '', organizerName: '', organizerEmail: '',
  });
  // member draft rows
  const [rows, setRows] = useState([{ name: '', email: '' }, { name: '', email: '' }, { name: '', email: '' }]);
  // exclusion draft
  const [exA, setExA] = useState('');
  const [exB, setExB] = useState('');
  const [exclusions, setExclusions] = useState([]);

  const selected = organized.find((item) => item.id === selectedId) || null;

  const refresh = useCallback(async () => {
    if (!selected) { setDetail(null); return; }
    try {
      const data = await getServerExchange(selected.id, selected.organizerToken);
      setDetail(data);
      setExclusions(data.exclusions || []);
    } catch (err) {
      setNote(err.message || 'Could not load that exchange.');
    }
  }, [selected]);

  useEffect(() => { refresh(); }, [refresh]);

  const handleCreate = async () => {
    if (!form.title.trim()) { setNote('Give the exchange a name first.'); return; }
    setBusy('create');
    try {
      const created = await createServerExchange({ ...form, title: form.title.trim() });
      const list = rememberOrganizedExchange({
        id: created.id, organizerToken: created.organizerToken, title: created.title,
      });
      setOrganized(list);
      setSelectedId(created.id);
      setNote(`"${created.title}" created on the server. Add participants below.`);
    } catch (err) {
      setNote(err.message || 'Creating the exchange failed.');
    } finally {
      setBusy('');
    }
  };

  const handleAddMembers = async () => {
    if (!selected) return;
    const members = rows.filter((row) => row.name.trim());
    if (members.length === 0) { setNote('Add at least one name first.'); return; }
    setBusy('members');
    try {
      await addServerMembers(selected.id, selected.organizerToken, members);
      setRows([{ name: '', email: '' }, { name: '', email: '' }]);
      setNote(`${members.length} participant(s) added.`);
      await refresh();
    } catch (err) {
      setNote(err.message || 'Adding participants failed.');
    } finally {
      setBusy('');
    }
  };

  const handleAddExclusion = async () => {
    if (!selected || !exA || !exB || exA === exB) {
      setNote('Pick two different people who can\'t draw each other.');
      return;
    }
    const next = [...exclusions, { giverId: exA, receiverId: exB }];
    setBusy('exclusions');
    try {
      const result = await setServerExclusions(selected.id, selected.organizerToken, next);
      setExclusions(result.exclusions);
      setNote('Exclusion saved. Exclusions are mutual — it applies both ways, like DrawNames.');
    } catch (err) {
      setNote(err.message || 'Saving the exclusion failed.');
    } finally {
      setBusy('');
    }
  };

  const handleDraw = async () => {
    if (!selected) return;
    setBusy('draw');
    try {
      const result = await runServerDraw(selected.id, selected.organizerToken);
      const sent = result.invites.filter((i) => i.sent).length;
      const skipped = result.invites.filter((i) => !i.sent).length;
      setNote(
        `Draw complete. Invite emails sent to ${sent} participant(s)` +
        (skipped ? `; ${skipped} had no email and were skipped.` : '.'),
      );
      await refresh();
    } catch (err) {
      setNote(err.message || 'The draw failed.');
    } finally {
      setBusy('');
    }
  };

  const handleResend = async (memberId, name) => {
    if (!selected) return;
    setBusy(`resend-${memberId}`);
    try {
      await resendServerInvite(selected.id, selected.organizerToken, memberId);
      setNote(`Invite re-sent to ${name}.`);
    } catch (err) {
      setNote(err.message || 'Resending failed.');
    } finally {
      setBusy('');
    }
  };

  const handleReminders = async () => {
    if (!selected) return;
    setBusy('reminders');
    try {
      const result = await sendServerReminders(selected.id, selected.organizerToken);
      setNote(
        result.count === 0
          ? 'Nobody needs a reminder — everyone has joined and seen their draw.'
          : `Reminder emails sent to ${result.count} participant(s).`,
      );
    } catch (err) {
      setNote(err.message || 'Sending reminders failed.');
    } finally {
      setBusy('');
    }
  };

  const nameOf = (id) => detail?.members.find((m) => m.id === id)?.name || 'Someone';
  const drawn = detail?.status === 'drawn';

  return (
    <div className="glass-panel-elevated p-6 border border-sky-500/30 animate-fade-in space-y-5">
      <div className="pb-4 border-b border-white/10">
        <span className="badge badge-emerald mb-1 inline-flex items-center gap-1">
          <Cloud size={12} /> Hosted mode
        </span>
        <h2 className="text-2xl font-bold font-heading text-white">DrawNames-style hosted exchange</h2>
        <p className="text-sm text-slate-400 mt-1">
          GiftLoop holds the exchange and emails everyone their join link — group page,
          wish lists, anonymous questions, the works. Nothing is stored only on this device.
        </p>
      </div>

      {organized.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-slate-300">Your exchanges:</label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
          >
            {organized.map((item) => (
              <option key={item.id} value={item.id} className="bg-slate-900">{item.title}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      )}

      {/* ------------------------------------------------ create */}
      <details open={!selected} className="space-y-3">
        <summary className="text-sm font-semibold text-slate-200 cursor-pointer">
          Start a new hosted exchange
        </summary>
        <div className="grid sm:grid-cols-2 gap-2 pt-2">
          <input className={inputCls} placeholder="Group name (e.g. Family Christmas 2026)" value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className={inputCls} type="date" value={form.exchangeDate}
            onChange={(e) => setForm({ ...form, exchangeDate: e.target.value })} />
          <input className={inputCls} placeholder="Budget amount (e.g. $50)" value={form.budget}
            onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          <input className={inputCls} placeholder="Your name (organizer)" value={form.organizerName}
            onChange={(e) => setForm({ ...form, organizerName: e.target.value })} />
          <input className={inputCls} placeholder="Your email" value={form.organizerEmail}
            onChange={(e) => setForm({ ...form, organizerEmail: e.target.value })} />
        </div>
        <textarea className={inputCls} rows={2} placeholder="Message to the group (shown on the group page and in the invite email)"
          value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
        <button type="button" onClick={handleCreate} disabled={busy === 'create'}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-sm font-medium">
          {busy === 'create' ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          Create hosted exchange
        </button>
      </details>

      {selected && detail && (
        <>
          {/* ------------------------------------------------ members */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-200">
              Participants ({detail.members.length}) {drawn && <span className="text-emerald-300">• draw complete</span>}
            </h3>
            {detail.members.map((member) => (
              <div key={member.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/5 border border-white/10">
                <span className="text-sm text-slate-100">
                  {member.name}
                  <span className="text-slate-400 text-xs"> {member.email || '(no email)'}</span>
                  {member.joined && (
                    <span className="text-emerald-300 text-xs inline-flex items-center gap-0.5 ml-1">
                      <CheckCircle2 size={11} /> joined
                    </span>
                  )}
                </span>
                <button type="button" disabled={busy === `resend-${member.id}` || !member.hasEmail}
                  onClick={() => handleResend(member.id, member.name)}
                  className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-white/15 text-slate-200 hover:bg-white/10 disabled:opacity-40">
                  <Mail size={11} /> Resend invite
                </button>
              </div>
            ))}

            {!drawn && (
              <>
                <div className="space-y-2 pt-1">
                  {rows.map((row, i) => (
                    <div key={i} className="flex gap-2">
                      <input className={inputCls} placeholder="Name" value={row.name}
                        onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))} />
                      <input className={inputCls} placeholder="Email" value={row.email}
                        onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, email: e.target.value } : r)))} />
                      <button type="button" aria-label="Remove row"
                        onClick={() => setRows(rows.filter((_, j) => j !== i))}
                        className="p-2 text-slate-400 hover:text-rose-300"><Trash2 size={15} /></button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setRows([...rows, { name: '', email: '' }])}
                    className="inline-flex items-center gap-1 text-sm text-sky-300 hover:text-sky-200">
                    <Plus size={14} /> Add row
                  </button>
                  <button type="button" onClick={handleAddMembers} disabled={busy === 'members'}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-50 text-white text-sm">
                    Save participants
                  </button>
                </div>
              </>
            )}
          </div>

          {/* ------------------------------------------------ exclusions + draw */}
          {!drawn && detail.members.length >= 2 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-200">Exclusions (mutual — can't draw each other)</h3>
              <div className="flex flex-wrap gap-2 items-center">
                <select className="bg-white/5 border border-white/10 rounded-lg px-2 py-2 text-sm text-slate-100" value={exA}
                  onChange={(e) => setExA(e.target.value)}>
                  <option value="" className="bg-slate-900">Person A</option>
                  {detail.members.map((m) => <option key={m.id} value={m.id} className="bg-slate-900">{m.name}</option>)}
                </select>
                <span className="text-slate-400 text-sm">can't draw</span>
                <select className="bg-white/5 border border-white/10 rounded-lg px-2 py-2 text-sm text-slate-100" value={exB}
                  onChange={(e) => setExB(e.target.value)}>
                  <option value="" className="bg-slate-900">Person B</option>
                  {detail.members.map((m) => <option key={m.id} value={m.id} className="bg-slate-900">{m.name}</option>)}
                </select>
                <button type="button" onClick={handleAddExclusion} disabled={busy === 'exclusions'}
                  className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-50 text-white text-sm">
                  Add exclusion
                </button>
              </div>
              {exclusions.length > 0 && (
                <p className="text-xs text-slate-400">
                  {exclusions.length / 2} mutual pair(s):{' '}
                  {[...new Set(exclusions.map((ex) => [nameOf(ex.giverId), nameOf(ex.receiverId)].sort().join(' ↔ ')))].join('; ')}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {!drawn && (
              <button type="button" onClick={handleDraw} disabled={busy === 'draw' || detail.members.length < 2}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-medium">
                {busy === 'draw' ? <Loader2 size={14} className="animate-spin" /> : <Shuffle size={14} />}
                Run the draw & email invites
              </button>
            )}
            <button type="button" onClick={handleReminders} disabled={busy === 'reminders'}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-50 text-white text-sm font-medium">
              {busy === 'reminders' ? <Loader2 size={14} className="animate-spin" /> : <BellRing size={14} />}
              Email reminders to anyone who hasn't joined
            </button>
          </div>
        </>
      )}

      {note && <p className="text-sm text-slate-300">{note}</p>}
    </div>
  );
}
