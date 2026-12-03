import React, { useCallback, useEffect, useState } from 'react';
import {
  Gift, Calendar, DollarSign, Users, Plus, Trash2, Save, HelpCircle, Send, Loader2,
} from 'lucide-react';
import WishItemCard from './WishItemCard';
import {
  askAnonymousQuestion, getMemberView, saveMemberWishlist, setItemReservation,
} from '../utils/serverApi';

function blankRow() {
  return {
    id: `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    title: '', url: '', price: '', brand: '', note: '', image: '',
  };
}

function toRows(wishlist) {
  return (wishlist || []).map((item) => ({
    id: item.id,
    title: item.title || '',
    url: item.url || '',
    price: item.price || '',
    brand: item.brand || '',
    note: item.note || '',
    image: item.image || '',
  }));
}

/**
 * The member page behind a hosted invite link (?view=member&m=TOKEN).
 * Shows the exchange, the member's assignment and their person's wish
 * list, an anonymous-question box, and the member's own wish list editor.
 */
export default function ServerMemberView({ token }) {
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]);
  const [likes, setLikes] = useState('');
  const [dislikes, setDislikes] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState('');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askedNote, setAskedNote] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await getMemberView(token);
      setView(data);
      setRows(toRows(data.myWishlist.wishlist));
      setLikes(data.myWishlist.likes || '');
      setDislikes(data.myWishlist.dislikes || '');
      setError('');
    } catch (err) {
      setError(err.message || 'This invite link could not be loaded.');
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const handleSaveWishlist = async () => {
    setSaving(true);
    setSavedNote('');
    try {
      const clean = rows.filter((row) => row.title.trim() || row.url.trim() || row.image);
      const result = await saveMemberWishlist(token, clean, likes, dislikes);
      setRows(toRows(result.myWishlist.wishlist));
      setSavedNote('Wish list saved. Your Santa can see it now.');
    } catch (err) {
      setSavedNote(err.message || 'Saving failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleReserved = async (item) => {
    if (!view?.assignment) return;
    try {
      await setItemReservation(token, view.assignment.receiverId, item.id, !item.reserved);
      await load();
    } catch (err) {
      setError(err.message || 'Could not update that item.');
    }
  };

  const handleAsk = async () => {
    if (!question.trim()) return;
    setAsking(true);
    try {
      await askAnonymousQuestion(token, question.trim());
      setQuestion('');
      setAskedNote('Question sent anonymously. Watch their wish list — that is where the answer shows up.');
    } catch (err) {
      setAskedNote(err.message || 'Could not send the question.');
    } finally {
      setAsking(false);
    }
  };

  const handlePhoto = (rowId, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRows((prev) => prev.map((row) => (row.id === rowId ? { ...row, image: String(reader.result) } : row)));
    };
    reader.readAsDataURL(file);
  };

  if (error && !view) {
    return (
      <div className="max-w-xl mx-auto p-6 text-center">
        <p className="text-rose-300 font-medium">{error}</p>
        <p className="text-slate-400 text-sm mt-2">Check the link from your invite email and try again.</p>
      </div>
    );
  }
  if (!view) {
    return (
      <div className="max-w-xl mx-auto p-6 text-center text-slate-400 flex items-center justify-center gap-2">
        <Loader2 className="animate-spin" size={18} /> Loading your exchange…
      </div>
    );
  }

  const { exchange, member, assignment, questionsForMe } = view;
  const groupUrl = `?view=group&m=${encodeURIComponent(token)}`;

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6 space-y-6">
      <header className="text-center space-y-1">
        <p className="text-emerald-300 text-sm font-medium flex items-center justify-center gap-1">
          <Gift size={16} /> {exchange.title}
        </p>
        <h1 className="text-2xl font-bold text-white">Hi {member.name}!</h1>
        <p className="text-slate-400 text-sm flex items-center justify-center gap-3">
          {exchange.exchangeDate && (
            <span className="inline-flex items-center gap-1"><Calendar size={13} /> {exchange.exchangeDate}</span>
          )}
          {exchange.budget && (
            <span className="inline-flex items-center gap-1"><DollarSign size={13} /> {exchange.budget}</span>
          )}
        </p>
        {exchange.message && (
          <p className="text-slate-300 text-sm italic pt-1">“{exchange.message}”</p>
        )}
        <a href={groupUrl} className="inline-flex items-center gap-1 text-sm text-sky-300 hover:text-sky-200 pt-1">
          <Users size={14} /> View the group page
        </a>
      </header>

      {error && <p className="text-rose-300 text-sm text-center">{error}</p>}

      {/* ------------------------------------------------ assignment */}
      {assignment ? (
        <section className="glass-panel-elevated p-5 border border-emerald-500/30 rounded-2xl space-y-3">
          <h2 className="text-lg font-semibold text-white">
            You drew <span className="text-emerald-300">{assignment.receiverName}</span> 🤫
          </h2>
          {assignment.likes && <p className="text-sm text-slate-300">❤️ Likes: {assignment.likes}</p>}
          {assignment.dislikes && <p className="text-sm text-slate-300">🚫 Dislikes: {assignment.dislikes}</p>}
          {assignment.wishlist.length > 0 ? (
            <div className="space-y-2">
              {assignment.wishlist.map((item) => (
                <WishItemCard key={item.id} item={item} onToggleReserved={handleToggleReserved} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">
              {assignment.receiverName} hasn't added a wish list yet. You can ask them a question below.
            </p>
          )}

          <div className="pt-2 border-t border-white/10">
            <label className="text-sm font-medium text-slate-200 flex items-center gap-1">
              <HelpCircle size={14} /> Ask {assignment.receiverName} an anonymous question
            </label>
            <div className="flex gap-2 mt-2">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Sizes? Favorite color? They won't know it's you."
                className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={handleAsk}
                disabled={asking || !question.trim()}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-sm font-medium"
              >
                <Send size={13} /> Ask
              </button>
            </div>
            {askedNote && <p className="text-xs text-slate-400 mt-1">{askedNote}</p>}
          </div>
        </section>
      ) : (
        <section className="glass-panel-elevated p-5 border border-white/10 rounded-2xl text-center">
          <p className="text-slate-200 font-medium">The draw hasn't happened yet.</p>
          <p className="text-slate-400 text-sm mt-1">
            Add your wish list below so you're ready — your match will appear here once
            {exchange.organizerName ? ` ${exchange.organizerName}` : ' the organizer'} runs the draw.
          </p>
        </section>
      )}

      {/* ------------------------------------------------ questions for me */}
      {questionsForMe.length > 0 && (
        <section className="glass-panel-elevated p-5 border border-sky-500/30 rounded-2xl space-y-2">
          <h2 className="text-lg font-semibold text-white">Questions from your Santa</h2>
          <p className="text-xs text-slate-400">
            Someone asked you these anonymously. There's no reply button — answer by updating your wish list below.
          </p>
          {questionsForMe.map((q) => (
            <div key={q.id} className="p-3 rounded-xl bg-white/5 border border-white/10 text-sm text-slate-100">
              {q.text}
            </div>
          ))}
        </section>
      )}

      {/* ------------------------------------------------ my wish list */}
      <section className="glass-panel-elevated p-5 border border-white/10 rounded-2xl space-y-3">
        <h2 className="text-lg font-semibold text-white">My wish list</h2>
        <p className="text-xs text-slate-400">
          Paste a product link from any store, write a free-text wish, or add a photo.
          Your Santa sees this list — but never which items anyone has reserved.
        </p>

        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.id} className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-2">
              <div className="flex gap-2">
                <input
                  value={row.title}
                  onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, title: e.target.value } : r)))}
                  placeholder="Wish or product name"
                  className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setRows(rows.filter((r) => r.id !== row.id))}
                  className="p-2 text-slate-400 hover:text-rose-300"
                  aria-label="Remove item"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <input
                value={row.url}
                onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, url: e.target.value } : r)))}
                placeholder="Product link (Amazon, Target, anywhere)"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
              />
              <div className="flex gap-2">
                <input
                  value={row.brand}
                  onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, brand: e.target.value } : r)))}
                  placeholder="Brand"
                  className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
                />
                <input
                  value={row.price}
                  onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, price: e.target.value } : r)))}
                  placeholder="Price"
                  className="w-28 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
                />
                <input
                  value={row.note}
                  onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, note: e.target.value } : r)))}
                  placeholder="Size / color / notes"
                  className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
                />
              </div>
              <div className="flex items-center gap-2">
                {row.image && <img src={row.image} alt="" className="w-10 h-10 rounded object-cover border border-white/10" />}
                <label className="text-xs text-sky-300 hover:text-sky-200 cursor-pointer">
                  {row.image ? 'Change photo' : 'Add a photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handlePhoto(row.id, e.target.files?.[0])}
                  />
                </label>
                {row.image && (
                  <button
                    type="button"
                    className="text-xs text-slate-400 hover:text-rose-300"
                    onClick={() => setRows(rows.map((r) => (r.id === row.id ? { ...r, image: '' } : r)))}
                  >
                    Remove photo
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setRows([...rows, blankRow()])}
          className="inline-flex items-center gap-1 text-sm text-emerald-300 hover:text-emerald-200"
        >
          <Plus size={14} /> Add a wish
        </button>

        <div className="grid sm:grid-cols-2 gap-2">
          <textarea
            value={likes}
            onChange={(e) => setLikes(e.target.value)}
            placeholder="Things you like (flavors, teams, hobbies…)"
            rows={2}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <textarea
            value={dislikes}
            onChange={(e) => setDislikes(e.target.value)}
            placeholder="Please avoid…"
            rows={2}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSaveWishlist}
            disabled={saving}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-medium"
          >
            <Save size={14} /> {saving ? 'Saving…' : 'Save my wish list'}
          </button>
          {savedNote && <span className="text-xs text-slate-400">{savedNote}</span>}
        </div>
      </section>
    </div>
  );
}
