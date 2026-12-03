import React from 'react';
import { ExternalLink, CheckCircle2, Circle, Gift } from 'lucide-react';

/**
 * One wish list product card (DrawNames-style).
 *
 * Props:
 *  - item: { id, title, url, price, brand, note, image, reserved? }
 *    `reserved` is only present when the viewer is NOT the list owner —
 *    the server strips it from the owner's own views, so its absence is
 *    what keeps the surprise.
 *  - onToggleReserved: optional (item) => void — renders the
 *    "I'm giving this as a gift" control when provided.
 */
export default function WishItemCard({ item, onToggleReserved }) {
  const reserved = item.reserved === true;
  const canReserve = typeof onToggleReserved === 'function' && 'reserved' in item;

  return (
    <div
      className={`flex gap-3 p-3 rounded-xl border ${
        reserved
          ? 'border-emerald-500/40 bg-emerald-500/5 opacity-80'
          : 'border-white/10 bg-white/5'
      }`}
    >
      {item.image ? (
        <img
          src={item.image}
          alt=""
          className="w-16 h-16 rounded-lg object-cover shrink-0 border border-white/10"
        />
      ) : (
        <div className="w-16 h-16 rounded-lg shrink-0 border border-white/10 bg-white/5 flex items-center justify-center text-slate-500">
          <Gift size={22} />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <p className={`font-medium text-slate-100 ${reserved ? 'line-through decoration-emerald-400' : ''}`}>
          {item.title || 'Wish'}
        </p>
        {(item.brand || item.price) && (
          <p className="text-xs text-slate-400">
            {[item.brand, item.price].filter(Boolean).join(' • ')}
          </p>
        )}
        {item.note && <p className="text-xs text-slate-300 mt-0.5">{item.note}</p>}

        <div className="flex flex-wrap items-center gap-2 mt-2">
          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              Buy <ExternalLink size={12} />
            </a>
          )}
          {canReserve && (
            <button
              type="button"
              onClick={() => onToggleReserved(item)}
              className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border ${
                reserved
                  ? 'border-emerald-500/50 text-emerald-300 bg-emerald-500/10'
                  : 'border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              {reserved ? <CheckCircle2 size={12} /> : <Circle size={12} />}
              {reserved ? "You're giving this" : "I'm giving this as a gift"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
