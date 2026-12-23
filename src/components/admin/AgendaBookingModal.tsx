import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AddonOption, BookingRecord, ServiceItem } from '../../types/salon';
import { formatDuration, formatPrice } from '../../lib/availability';

export interface ManualBookingFormPayload {
  clientName: string;
  clientPhone: string;
  clientInstagram: string;
  serviceId: string;
  addonIds: string[];
  isModelRate: boolean;
  date: string;
  startTime: string;
  notes: string;
  status: 'confirmed' | 'pending_deposit';
  depositAmount: number;
}

interface AgendaBookingModalProps {
  open: boolean;
  defaultDate: string;
  defaultDeposit: number;
  services: ServiceItem[];
  addons: AddonOption[];
  rescheduleTarget?: BookingRecord | null;
  onClose: () => void;
  onCreateManual: (payload: ManualBookingFormPayload) => void;
  onReschedule: (bookingId: string, newDate: string, newStartTime: string) => void;
}

export function AgendaBookingModal({
  open,
  defaultDate,
  defaultDeposit,
  services,
  addons,
  rescheduleTarget,
  onClose,
  onCreateManual,
  onReschedule,
}: AgendaBookingModalProps) {
  const isReschedule = Boolean(rescheduleTarget);

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientInstagram, setClientInstagram] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [isModelRate, setIsModelRate] = useState(false);
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState('14:00');
  const [status, setStatus] = useState<'confirmed' | 'pending_deposit'>('confirmed');
  const [depositAmount, setDepositAmount] = useState(defaultDeposit);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (rescheduleTarget) {
      setDate(rescheduleTarget.date);
      setStartTime(rescheduleTarget.startTime);
    } else {
      setClientName('');
      setClientPhone('');
      setClientInstagram('');
      setServiceId(services[0]?.id ?? '');
      setAddonIds([]);
      setIsModelRate(false);
      setDate(defaultDate);
      setStartTime('14:00');
      setStatus('confirmed');
      setDepositAmount(defaultDeposit);
      setNotes('');
    }
  }, [open, rescheduleTarget, defaultDate, defaultDeposit, services]);

  if (!open) return null;

  const selectedService = services.find((s) => s.id === serviceId) ?? services[0];
  const selectedAddons = addons.filter((a) => addonIds.includes(a.id));
  const useModel = Boolean(
    selectedService?.isModelOnly ||
      (isModelRate && selectedService?.modelModeEnabled && selectedService.modelPrice !== undefined),
  );
  const previewPrice = selectedService
    ? (useModel && selectedService.modelPrice !== undefined
        ? selectedService.modelPrice
        : selectedService.price) + selectedAddons.reduce((sum, a) => sum + a.price, 0)
    : 0;
  const previewDuration = selectedService
    ? selectedService.durationMin + selectedAddons.reduce((sum, a) => sum + a.durationMin, 0)
    : 0;

  const toggleAddon = (id: string) => {
    setAddonIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isReschedule && rescheduleTarget) {
      if (!date || !startTime) {
        setError('Choisissez une date et une heure valides.');
        return;
      }
      onReschedule(rescheduleTarget.id, date, startTime);
      onClose();
      return;
    }

    if (!clientName.trim()) {
      setError('Indiquez le prénom ou nom de la cliente.');
      return;
    }
    if (!selectedService) {
      setError('Choisissez une prestation.');
      return;
    }
    if (!date || !startTime) {
      setError('Choisissez une date et une heure.');
      return;
    }

    onCreateManual({
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim(),
      clientInstagram: clientInstagram.trim(),
      serviceId: selectedService.id,
      addonIds,
      isModelRate: useModel,
      date,
      startTime,
      notes: notes.trim(),
      status,
      depositAmount: Math.max(0, Number(depositAmount) || 0),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isReschedule ? 'Déplacer le rendez-vous' : 'Ajouter un rendez-vous'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[28px] bg-white border border-black/8 shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-black/6 flex items-center justify-between gap-3 sticky top-0 bg-white z-10">
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#A95E76] font-semibold">
              {isReschedule ? rescheduleTarget?.reference : 'Agenda · Ajout rapide'}
            </p>
            <h3 className="font-display text-2xl text-zinc-900 leading-tight">
              {isReschedule ? 'Déplacer le rendez-vous' : 'Nouveau RDV manuel'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {isReschedule && rescheduleTarget ? (
            <div className="rounded-2xl bg-[#FCF8FA] border border-[#EAD4DF] p-3.5 space-y-1">
              <p className="font-semibold text-zinc-900">{rescheduleTarget.clientName}</p>
              <p className="text-zinc-600">
                {rescheduleTarget.serviceName} · {formatDuration(rescheduleTarget.totalDurationMin)}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block sm:col-span-2">
                  <span className="font-medium text-zinc-700">Nom / prénom de la cliente *</span>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex. Lina M."
                    className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#B86B85]/40"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-zinc-700">Téléphone</span>
                  <input
                    type="tel"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="06 00 00 00 00"
                    className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-zinc-700">Instagram / Snap</span>
                  <input
                    type="text"
                    value={clientInstagram}
                    onChange={(e) => setClientInstagram(e.target.value)}
                    placeholder="@pseudo"
                    className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-medium text-zinc-700">Prestation *</span>
                <select
                  value={selectedService?.id ?? ''}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2"
                >
                  {services.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.name} — {formatPrice(srv.price)} ({formatDuration(srv.durationMin)})
                    </option>
                  ))}
                </select>
              </label>

              {selectedService?.modelModeEnabled &&
                selectedService.modelPrice !== undefined &&
                !selectedService.isModelOnly && (
                  <label className="flex items-center gap-2 cursor-pointer text-zinc-700">
                    <input
                      type="checkbox"
                      checked={isModelRate}
                      onChange={(e) => setIsModelRate(e.target.checked)}
                      className="rounded border-black/20 accent-[#A95E76]"
                    />
                    <span>
                      Appliquer le tarif modèle ({formatPrice(selectedService.modelPrice)})
                    </span>
                  </label>
                )}

              {addons.length > 0 && (
                <div className="space-y-1.5">
                  <span className="font-medium text-zinc-700 block">Options (facultatif)</span>
                  <div className="flex flex-wrap gap-1.5">
                    {addons.map((addon) => {
                      const active = addonIds.includes(addon.id);
                      return (
                        <button
                          key={addon.id}
                          type="button"
                          onClick={() => toggleAddon(addon.id)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-zinc-900 text-white border-zinc-900'
                              : 'bg-white text-zinc-700 border-black/12 hover:bg-[#FCF3F7]'
                          }`}
                        >
                          {addon.name} (+{formatPrice(addon.price)})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-medium text-zinc-700">Date *</span>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-medium text-zinc-700">Heure de début *</span>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 tabular-nums"
              />
            </label>
          </div>

          {!isReschedule && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-zinc-700">Statut</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'confirmed' | 'pending_deposit')}
                    className="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2"
                  >
                    <option value="confirmed">Confirmé (acompte reçu)</option>
                    <option value="pending_deposit">En attente d’acompte</option>
                  </select>
                </label>
                <label className="block">
                  <span className="font-medium text-zinc-700">Acompte (€)</span>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2 tabular-nums"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-medium text-zinc-700">Note interne / inspiration</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Prise par DM Instagram, couleur souhaitée…"
                  className="mt-1 w-full rounded-xl border border-black/12 px-3 py-2"
                />
              </label>

              <div className="rounded-xl bg-[#FCF8FA] px-3.5 py-2.5 flex items-center justify-between text-zinc-700">
                <span>Estimation ({formatDuration(previewDuration)})</span>
                <strong className="text-zinc-900 tabular-nums">{formatPrice(previewPrice)}</strong>
              </div>
            </>
          )}

          {error && (
            <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/6">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-black/12 bg-white text-zinc-700 font-medium cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-zinc-900 text-white font-medium hover:bg-zinc-800 cursor-pointer"
            >
              {isReschedule ? 'Enregistrer le créneau' : 'Ajouter à l’agenda'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
