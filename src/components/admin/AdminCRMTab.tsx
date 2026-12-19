import { useMemo, useState } from 'react';
import { Instagram, Lock, Minus, Phone, Plus, Search } from 'lucide-react';
import { BookingRecord, ClientCRM } from '../../types/salon';
import { formatDateFr, formatPrice } from '../../lib/availability';
import { StatusBadge } from '../StatusBadge';
import { buildInstagramUrl } from '../SocialLinks';

interface AdminCRMTabProps {
  clients: ClientCRM[];
  bookings: BookingRecord[];
  loyaltyTarget: number;
  onUpdateClient: (clientId: string, patch: Partial<ClientCRM>) => void;
}

export function AdminCRMTab({
  clients,
  bookings,
  loyaltyTarget,
  onUpdateClient,
}: AdminCRMTabProps) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(clients[0]?.id ?? '');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.instagram.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q),
    );
  }, [clients, query]);

  const selected = useMemo(
    () => clients.find((c) => c.id === selectedId) ?? filtered[0] ?? null,
    [clients, filtered, selectedId],
  );

  const clientBookings = useMemo(() => {
    if (!selected) return [];
    return bookings
      .filter((b) => b.clientId === selected.id)
      .sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`));
  }, [bookings, selected]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Client List */}
      <div className="lg:col-span-5 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher par nom, Instagram, tél…"
            className="w-full rounded-full border border-black/10 bg-white pl-10 pr-4 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#B86B85]/40"
          />
        </div>

        <div className="space-y-2">
          {filtered.map((c) => {
            const active = selected?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                  active
                    ? 'border-[#B86B85] bg-[#FCF4F7]'
                    : 'border-black/8 bg-white hover:border-[#D9A7BA]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">{c.name}</p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {c.instagram || c.phone}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-[#A95E76] tabular-nums shrink-0">
                    {c.loyaltyPoints} / {loyaltyTarget} pts
                  </span>
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="text-xs text-zinc-500 text-center py-8">Aucune cliente trouvée.</p>
          )}
        </div>
      </div>

      {/* Selected Client Detail Card */}
      <div className="lg:col-span-7">
        {selected ? (
          <div className="rounded-[24px] border border-black/8 bg-white p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-black/6">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#A95E76] font-semibold">
                  Fiche cliente
                </p>
                <h3 className="font-display text-3xl text-zinc-900 mt-0.5">
                  {selected.name}
                </h3>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-zinc-600">
                  <a
                    href={`tel:${selected.phone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 hover:text-zinc-900 underline-offset-4 hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#A95E76]" />
                    {selected.phone}
                  </a>
                  {selected.instagram && (
                    <a
                      href={buildInstagramUrl(selected.instagram)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 hover:text-[#A95E76] underline-offset-4 hover:underline"
                    >
                      <Instagram className="w-3.5 h-3.5 text-[#A95E76]" />
                      {selected.instagram}
                    </a>
                  )}
                </div>
              </div>

              {/* Loyalty Adjuster */}
              <div className="rounded-2xl bg-[#FCF8FA] border border-[#EAD4DF] p-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                  Points fidélité
                </p>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClient(selected.id, {
                        loyaltyPoints: Math.max(0, selected.loyaltyPoints - 1),
                      })
                    }
                    className="w-7 h-7 rounded-full bg-white border border-black/10 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-base font-semibold text-zinc-900 tabular-nums min-w-[2.5rem]">
                    {selected.loyaltyPoints}/{loyaltyTarget}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClient(selected.id, {
                        loyaltyPoints: selected.loyaltyPoints + 1,
                      })
                    }
                    className="w-7 h-7 rounded-full bg-[#A95E76] text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Private admin-only notes */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 mb-1.5">
                <Lock className="w-3.5 h-3.5 text-[#A95E76]" />
                <span>Notes privées (visibles uniquement par vous)</span>
              </label>
              <textarea
                rows={3}
                value={selected.privateNotes}
                onChange={(e) =>
                  onUpdateClient(selected.id, { privateNotes: e.target.value })
                }
                placeholder="Type d’ongle, sensibilité, base préférée, couleur favorite…"
                className="w-full rounded-xl border border-black/12 px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#B86B85]/40"
              />
            </div>

            {/* Pose History */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Historique des poses ({clientBookings.length})
              </h4>
              {clientBookings.length === 0 ? (
                <p className="text-xs text-zinc-400">Aucune prestation enregistrée.</p>
              ) : (
                <div className="divide-y divide-black/6 border border-black/6 rounded-2xl overflow-hidden">
                  {clientBookings.map((bk) => (
                    <div
                      key={bk.id}
                      className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-zinc-900">{bk.serviceName}</p>
                        <p className="text-zinc-500 capitalize">
                          {formatDateFr(bk.date)} · {bk.startTime}
                          {bk.addonNames.length > 0 ? ` · ${bk.addonNames.join(', ')}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-semibold text-zinc-900 tabular-nums">
                          {formatPrice(bk.totalPrice)}
                        </span>
                        <StatusBadge status={bk.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-[24px] border border-dashed border-black/15 p-10 text-center text-xs text-zinc-500">
            Sélectionnez une cliente pour voir sa fiche.
          </div>
        )}
      </div>
    </div>
  );
}
