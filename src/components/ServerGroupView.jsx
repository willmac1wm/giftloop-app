import React, { useCallback, useEffect, useState } from 'react';
import { Gift, Calendar, DollarSign, ArrowLeft, Loader2, CheckCircle2 } from 'lucide-react';
import WishItemCard from './WishItemCard';
import { getGroupView, setItemReservation } from '../utils/serverApi';

/**
 * The group page behind a member's invite link (?view=group&m=TOKEN).
 * Participants can return here any time: exchange details, the member
 * list, and everyone's wish lists. Reservations show on other people's
 * lists; the server never sends them for your own list.
 */
export default function ServerGroupView({ token }) {
  const [view, setView] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await getGroupView(token);
      setView(data);
      setError('');
    } catch (err) {
      setError(err.message || 'This invite link could not be loaded.');
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const handleToggleReserved = async (ownerId, item) => {
    try {
      await setItemReservation(token, ownerId, item.id, !item.reserved);
      await load();
    } catch (err) {
      setError(err.message || 'Could not update that item.');
    }
  };

  if (error && !view) {
    return (
      <div className="max-w-xl mx-auto p-6 text-center">
        <p className="text-rose-300 font-medium">{error}</p>
      </div>
    );
  }
  if (!view) {
    return (
      <div className="max-w-xl mx-auto p-6 text-center text-slate-400 flex items-center justify-center gap-2">
        <Loader2 className="animate-spin" size={18} /> Loading the group…
      </div>
    );
  }

  const { exchange, members } = view;
  const memberUrl = `?view=member&m=${encodeURIComponent(token)}`;

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6 space-y-6">
      <header className="text-center space-y-1">
        <p className="text-emerald-300 text-sm font-medium flex items-center justify-center gap-1">
          <Gift size={16} /> GiftLoop group
        </p>
        <h1 className="text-2xl font-bold text-white">{exchange.title}</h1>
        <p className="text-slate-400 text-sm flex items-center justify-center gap-3">
          {exchange.exchangeDate && (
            <span className="inline-flex items-center gap-1"><Calendar size={13} /> {exchange.exchangeDate}</span>
          )}
          {exchange.budget && (
            <span className="inline-flex items-center gap-1"><DollarSign size={13} /> {exchange.budget}</span>
          )}
          {exchange.organizerName && <span>Organized by {exchange.organizerName}</span>}
        </p>
        {exchange.message && <p className="text-slate-300 text-sm italic pt-1">“{exchange.message}”</p>}
        {exchange.status !== 'drawn' && (
          <p className="text-amber-300 text-xs pt-1">The draw hasn't happened yet — wish lists are open.</p>
        )}
        <a href={memberUrl} className="inline-flex items-center gap-1 text-sm text-sky-300 hover:text-sky-200 pt-1">
          <ArrowLeft size={14} /> Back to my page
        </a>
      </header>

      {error && <p className="text-rose-300 text-sm text-center">{error}</p>}

      <div className="space-y-4">
        {members.map((person) => (
          <section key={person.id} className="glass-panel-elevated p-5 border border-white/10 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                {person.name}
                {person.isMe && <span className="text-emerald-300 text-sm font-medium"> (you)</span>}
              </h2>
              {person.joined && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                  <CheckCircle2 size={12} className="text-emerald-400" /> joined
                </span>
              )}
            </div>
            {person.likes && <p className="text-sm text-slate-300">❤️ Likes: {person.likes}</p>}
            {person.dislikes && <p className="text-sm text-slate-300">🚫 Dislikes: {person.dislikes}</p>}
            {person.wishlist.length > 0 ? (
              <div className="space-y-2">
                {person.wishlist.map((item) => (
                  <WishItemCard
                    key={item.id}
                    item={item}
                    onToggleReserved={person.isMe ? undefined : (card) => handleToggleReserved(person.id, card)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No wish list yet.</p>
            )}
            {person.isMe && person.wishlist.length > 0 && (
              <p className="text-xs text-slate-500">
                Reservations on your own list stay hidden from you — that's the surprise working.
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
