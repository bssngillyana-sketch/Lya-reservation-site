import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Gift,
  X,
} from 'lucide-react';
import { DepositMessageActions } from './DepositMessageActions';
import {
  AddonOption,
  BlockedPeriod,
  BookingRecord,
  ClientCRM,
  CreateBookingInput,
  ServiceItem,
  StudioSettings,
} from '../../types/salon';
import {
  buildMonthGrid,
  formatDateFr,
  formatDateISO,
  formatDuration,
  formatMonthYearFr,
  formatPrice,
  getAvailableSlotsForDate,
  isDateClosedOrFull,
} from '../../lib/availability';
import { downloadBookingIcs } from '../../lib/bookingExtras';
import { buildInstagramUrl } from '../SocialLinks';
import { UploadSlot } from '../UploadSlot';

interface BookingTunnelProps {
  open: boolean;
  onClose: () => void;
  settings: StudioSettings;
  services: ServiceItem[];
  addons: AddonOption[];
  blockedPeriods: BlockedPeriod[];
  bookings: BookingRecord[];
  clients: ClientCRM[];
  initialPreset?: {
    serviceId?: string;
    addonIds?: string[];
    isModelRate?: boolean;
  };
  defaultClient?: {
    name?: string;
    phone?: string;
    instagram?: string;
  };
  onSubmitBooking: (input: CreateBookingInput) => BookingRecord;
  onGoToMyBookings: (clientId: string) => void;
}

const STEP_LABELS = [
  'Prestation',
  'Options',
  'Récap',
  'Date & heure',
  'Vos infos',
  'Acompte',
];

export function BookingTunnel({
  open,
  onClose,
  settings,
  services,
  addons,
  blockedPeriods,
  bookings,
  clients,
  initialPreset,
  defaultClient,
  onSubmitBooking,
  onGoToMyBookings,
}: BookingTunnelProps) {
  const visibleServices = useMemo(() => services.filter((s) => s.visible), [services]);
  const visibleAddons = useMemo(() => addons.filter((a) => a.visible), [addons]);

  const [step, setStep] = useState(1);
  const [serviceId, setServiceId] = useState<string>('');
  const [isModelRate, setIsModelRate] = useState(false);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [applyLoyalty, setApplyLoyalty] = useState(false);

  const today = useMemo(() => new Date(), []);
  const todayISO = useMemo(() => formatDateISO(today), [today]);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientInstagram, setClientInstagram] = useState('');
  const [notes, setNotes] = useState('');
  const [inspirationImage, setInspirationImage] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const [createdBooking, setCreatedBooking] = useState<BookingRecord | null>(null);
  const [showSocialPopup, setShowSocialPopup] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [copiedInstr, setCopiedInstr] = useState(false);

  useEffect(() => {
    if (!open) return;
    const defaultService =
      (initialPreset?.serviceId && visibleServices.find((s) => s.id === initialPreset.serviceId)?.id) ||
      visibleServices[0]?.id ||
      '';
    setServiceId(defaultService);
    setAddonIds(
      (initialPreset?.addonIds ?? []).filter((id) => visibleAddons.some((a) => a.id === id)),
    );
    setIsModelRate(Boolean(initialPreset?.isModelRate));
    setApplyLoyalty(false);
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate('');
    setSelectedTime('');
    setNotes('');
    setInspirationImage(undefined);
    setClientName((prev) => prev || defaultClient?.name || '');
    setClientPhone((prev) => prev || defaultClient?.phone || '');
    setClientInstagram((prev) => prev || defaultClient?.instagram || '');
    setFormError(null);
    setCreatedBooking(null);
    setShowSocialPopup(false);
    setCopiedRef(false);
    setCopiedInstr(false);
    setStep(1);
  }, [open, initialPreset, defaultClient, visibleServices, visibleAddons]);

  const selectedService = useMemo(
    () => visibleServices.find((s) => s.id === serviceId) ?? null,
    [visibleServices, serviceId],
  );

  const selectedAddons = useMemo(
    () => visibleAddons.filter((a) => addonIds.includes(a.id)),
    [visibleAddons, addonIds],
  );

  const matchedClient = useMemo(() => {
    const cleanPhone = clientPhone.replace(/\D/g, '');
    const cleanIg = clientInstagram.trim().toLowerCase().replace(/^@/, '');
    const cleanName = clientName.trim().toLowerCase();
    return clients.find((c) => {
      if (cleanPhone && c.phone.replace(/\D/g, '') === cleanPhone) return true;
      if (cleanIg && c.instagram.toLowerCase().replace(/^@/, '') === cleanIg) return true;
      if (cleanName && c.name.trim().toLowerCase() === cleanName) return true;
      return false;
    });
  }, [clients, clientPhone, clientInstagram, clientName]);

  const loyaltyEligible =
    matchedClient !== undefined && matchedClient.loyaltyPoints >= settings.loyaltyTarget;

  const basePrice = useMemo(() => {
    if (!selectedService) return 0;
    if (isModelRate && selectedService.modelModeEnabled && selectedService.modelPrice !== undefined) {
      return selectedService.modelPrice;
    }
    return selectedService.price;
  }, [selectedService, isModelRate]);

  const addonsTotal = selectedAddons.reduce((acc, a) => acc + a.price, 0);
  const subtotalPrice = basePrice + addonsTotal;
  const totalDurationMin =
    (selectedService?.durationMin ?? 0) +
    selectedAddons.reduce((acc, a) => acc + a.durationMin, 0);

  const discountAmount =
    applyLoyalty && loyaltyEligible
      ? Math.min(settings.loyaltyDiscountAmount, subtotalPrice)
      : 0;
  const totalPrice = Math.max(0, subtotalPrice - discountAmount);

  const manualSlotsOnly = settings.manualSlotsOnly !== false;
  const openSlots = useMemo(() => settings.openSlots ?? [], [settings.openSlots]);

  const monthCells = useMemo(() => {
    const raw = buildMonthGrid(viewYear, viewMonth);
    return raw.map((cell) => {
      if (!cell.inCurrentMonth || cell.dateISO < todayISO) {
        return { ...cell, closed: true, slotCount: 0, isPast: cell.dateISO < todayISO };
      }
      const status = isDateClosedOrFull({
        dateISO: cell.dateISO,
        durationMin: totalDurationMin,
        schedule: settings.weeklySchedule,
        blockedPeriods,
        bookings,
        slotIntervalMin: settings.slotIntervalMin,
        openSlots,
        manualSlotsOnly,
      });
      return { ...cell, ...status, isPast: false };
    });
  }, [
    viewYear,
    viewMonth,
    todayISO,
    totalDurationMin,
    settings.weeklySchedule,
    settings.slotIntervalMin,
    blockedPeriods,
    bookings,
    openSlots,
    manualSlotsOnly,
  ]);

  const isViewingCurrentMonth =
    viewYear === today.getFullYear() && viewMonth === today.getMonth();

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1, 12, 0, 0);
    if (
      d.getFullYear() < today.getFullYear() ||
      (d.getFullYear() === today.getFullYear() && d.getMonth() < today.getMonth())
    ) {
      return;
    }
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  // Auto-select first open day when entering step 4 (jumping to next open month if needed)
  useEffect(() => {
    if (step !== 4) return;
    if (selectedDate && selectedDate >= todayISO) {
      const currentOk = getAvailableSlotsForDate({
        dateISO: selectedDate,
        durationMin: totalDurationMin,
        schedule: settings.weeklySchedule,
        blockedPeriods,
        bookings,
        slotIntervalMin: settings.slotIntervalMin,
        openSlots,
        manualSlotsOnly,
      });
      if (currentOk.length > 0) return;
    }
    const firstAvailable = monthCells.find((d) => d.inCurrentMonth && !d.closed);
    if (firstAvailable) {
      setSelectedDate(firstAvailable.dateISO);
      setSelectedTime('');
      return;
    }
    if (manualSlotsOnly && openSlots.length > 0) {
      const nextSlot = [...openSlots]
        .filter((s) => s.date >= todayISO)
        .sort((a, b) => a.date.localeCompare(b.date))[0];
      if (nextSlot) {
        const nextDateObj = new Date(`${nextSlot.date}T12:00:00`);
        if (
          nextDateObj.getFullYear() !== viewYear ||
          nextDateObj.getMonth() !== viewMonth
        ) {
          setViewYear(nextDateObj.getFullYear());
          setViewMonth(nextDateObj.getMonth());
          setSelectedDate(nextSlot.date);
          setSelectedTime('');
        }
      }
    }
  }, [
    step,
    monthCells,
    selectedDate,
    todayISO,
    totalDurationMin,
    settings.weeklySchedule,
    settings.slotIntervalMin,
    blockedPeriods,
    bookings,
    openSlots,
    manualSlotsOnly,
    viewYear,
    viewMonth,
  ]);

  const availableSlots = useMemo(() => {
    if (!selectedDate) return [];
    return getAvailableSlotsForDate({
      dateISO: selectedDate,
      durationMin: totalDurationMin,
      schedule: settings.weeklySchedule,
      blockedPeriods,
      bookings,
      slotIntervalMin: settings.slotIntervalMin,
      openSlots,
      manualSlotsOnly,
    });
  }, [
    selectedDate,
    totalDurationMin,
    settings.weeklySchedule,
    settings.slotIntervalMin,
    blockedPeriods,
    bookings,
    openSlots,
    manualSlotsOnly,
  ]);

  const toggleAddon = (id: string) => {
    setAddonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    setSelectedTime('');
  };

  const handleConfirm = () => {
    setFormError(null);
    if (!selectedService || !selectedDate || !selectedTime) {
      setFormError('Merci de choisir une prestation, une date et un créneau.');
      return;
    }
    if (!clientName.trim() || !clientPhone.trim()) {
      setFormError('Veuillez renseigner votre nom et votre numéro de téléphone.');
      return;
    }
    const bk = onSubmitBooking({
      serviceId: selectedService.id,
      isModelRate: Boolean(isModelRate && selectedService.modelModeEnabled),
      addonIds,
      date: selectedDate,
      startTime: selectedTime,
      clientName,
      clientPhone,
      clientInstagram,
      notes,
      inspirationImage,
      applyLoyaltyReward: applyLoyalty && loyaltyEligible,
    });
    setCreatedBooking(bk);
    setStep(6);
    setShowSocialPopup(true);
  };

  const copyText = async (text: string, which: 'ref' | 'instr') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'ref') {
        setCopiedRef(true);
        setTimeout(() => setCopiedRef(false), 1800);
      } else {
        setCopiedInstr(true);
        setTimeout(() => setCopiedInstr(false), 1800);
      }
    } catch {
      // Clipboard API unavailable
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/50 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24 }}
        transition={{ duration: 0.25 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] rounded-t-[28px] sm:rounded-[28px] bg-white shadow-2xl border border-black/10 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 sm:px-7 pt-5 pb-4 border-b border-black/6 bg-[#FCF8FA]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#A95E76] font-semibold">
                Réservation en ligne · Étape {step}/6
              </p>
              <h2 className="font-display text-2xl sm:text-3xl text-zinc-900 mt-0.5">
                {step === 1 && 'Choisissez votre prestation'}
                {step === 2 && 'Ajoutez des options'}
                {step === 3 && 'Récapitulatif & durée'}
                {step === 4 && 'Date & créneau disponible'}
                {step === 5 && 'Vos coordonnées'}
                {step === 6 && 'Demande envoyée'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la réservation"
              className="w-9 h-9 rounded-full border border-black/10 bg-white flex items-center justify-center text-zinc-500 hover:text-zinc-900 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Step progress bar */}
          <div className="mt-4 grid grid-cols-6 gap-1.5">
            {STEP_LABELS.map((label, idx) => {
              const sNum = idx + 1;
              const done = sNum < step;
              const current = sNum === step;
              return (
                <div key={label} className="space-y-1">
                  <div
                    className={`h-1 rounded-full transition-colors ${
                      done || current ? 'bg-[#B86B85]' : 'bg-black/8'
                    }`}
                  />
                  <span
                    className={`hidden sm:block text-[10px] truncate ${
                      current ? 'text-zinc-900 font-semibold' : 'text-zinc-400'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.18 }}
            >
              {/* STEP 1: Main Prestation */}
              {step === 1 && (
                <div className="space-y-3">
                  {visibleServices.map((srv) => {
                    const active = srv.id === serviceId;
                    const hasDiscount =
                      srv.originalPrice !== undefined && srv.originalPrice > srv.price;
                    const modelBasePrice = hasDiscount ? srv.originalPrice! : srv.price;
                    const hasModelCrossedPrice =
                      srv.modelPrice !== undefined && modelBasePrice > srv.modelPrice;

                    return (
                      <div
                        key={srv.id}
                        className={`rounded-2xl border p-4 transition-all cursor-pointer ${
                          active
                            ? 'border-[#B86B85] bg-[#FCF4F7] ring-1 ring-[#B86B85]/40'
                            : 'border-black/8 bg-white hover:border-[#D9A7BA]'
                        }`}
                        onClick={() => {
                          setServiceId(srv.id);
                          if (!srv.modelModeEnabled) setIsModelRate(false);
                          setSelectedTime('');
                        }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          {srv.image && (
                            <img
                              src={srv.image}
                              alt={srv.name}
                              className="w-12 h-12 rounded-xl object-cover shrink-0 border border-black/6"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-[10px] uppercase tracking-[0.16em] text-[#A95E76] font-semibold">
                                {srv.category}
                              </p>
                              {srv.isModelOnly && (
                                <span className="px-2 py-0.5 rounded-full bg-[#FCF2F7] border border-[#EBCAD8] text-[9px] font-semibold uppercase tracking-wider text-[#A95E76]">
                                  Modèle
                                </span>
                              )}
                              {settings.launchOfferActive && hasDiscount && (
                                <span className="text-[10px] font-medium text-[#A95E76]">
                                  {settings.launchOfferLabel || 'Offre de lancement'}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-semibold text-zinc-900 mt-0.5">
                              {srv.name}
                            </h3>
                            <p className="text-xs text-zinc-500 mt-1">{srv.description}</p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <div className="flex items-baseline justify-end gap-1.5">
                              {hasDiscount && (
                                <span className="text-xs text-zinc-400 line-through font-normal">
                                  {formatPrice(srv.originalPrice!)}
                                </span>
                              )}
                              <p className="text-sm font-semibold text-zinc-900">
                                {formatPrice(srv.price)}
                              </p>
                            </div>
                            <p className="text-[11px] text-zinc-500">
                              {formatDuration(srv.durationMin)}
                            </p>
                          </div>
                        </div>

                        {active && srv.modelModeEnabled && srv.modelPrice !== undefined && (
                          <div
                            className="mt-3 pt-3 border-t border-black/6 flex flex-wrap items-center justify-between gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="text-xs text-zinc-700">
                              Option <strong>Tarif Modèle</strong> disponible
                            </span>
                            <div className="flex items-center gap-1.5 rounded-full bg-white p-1 border border-black/8">
                              <button
                                type="button"
                                onClick={() => setIsModelRate(false)}
                                className={`px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors tabular-nums ${
                                  !isModelRate
                                    ? 'bg-zinc-900 text-white'
                                    : 'text-zinc-600 hover:text-zinc-900'
                                }`}
                              >
                                Standard {formatPrice(srv.price)}
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsModelRate(true)}
                                className={`px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors tabular-nums inline-flex items-center gap-1 ${
                                  isModelRate
                                    ? 'bg-[#A95E76] text-white'
                                    : 'text-zinc-600 hover:text-zinc-900'
                                }`}
                              >
                                <span>Modèle</span>
                                {hasModelCrossedPrice && (
                                  <span
                                    className={`line-through font-normal ${
                                      isModelRate ? 'text-white/70' : 'text-zinc-400'
                                    }`}
                                  >
                                    {formatPrice(modelBasePrice)}
                                  </span>
                                )}
                                <span>{formatPrice(srv.modelPrice)}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* STEP 2: Add-ons */}
              {step === 2 && (
                <div className="space-y-2.5">
                  <p className="text-xs text-zinc-500 mb-3">
                    Sélectionnez une ou plusieurs options (facultatif). La durée et le prix se
                    mettent à jour automatiquement.
                  </p>
                  {visibleAddons.map((addon) => {
                    const checked = addonIds.includes(addon.id);
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        onClick={() => toggleAddon(addon.id)}
                        className={`w-full text-left rounded-2xl border p-4 flex items-center justify-between gap-4 transition-all cursor-pointer ${
                          checked
                            ? 'border-[#B86B85] bg-[#FCF4F7]'
                            : 'border-black/8 bg-white hover:border-[#D9A7BA]'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span
                            className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-[#A95E76] border-[#A95E76] text-white'
                                : 'border-black/20 bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-zinc-900">{addon.name}</p>
                            <p className="text-xs text-zinc-500 mt-0.5">{addon.description}</p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-sm font-semibold text-zinc-900">
                            +{formatPrice(addon.price)}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            +{formatDuration(addon.durationMin)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* STEP 3: Auto Calculation Recap */}
              {step === 3 && selectedService && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#FCF8FA] border border-[#EAD4DF] p-5 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.16em] text-[#A95E76] font-semibold">
                          Prestation principale
                        </p>
                        <p className="text-sm font-semibold text-zinc-900 mt-0.5">
                          {selectedService.name}
                          {isModelRate && selectedService.modelModeEnabled ? ' (Tarif modèle)' : ''}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="text-sm font-semibold text-zinc-900">
                          {formatPrice(basePrice)}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {formatDuration(selectedService.durationMin)}
                        </p>
                      </div>
                    </div>

                    {selectedAddons.length > 0 && (
                      <div className="pt-3 border-t border-black/6 space-y-2">
                        <p className="text-[10px] uppercase tracking-[0.16em] text-zinc-500 font-semibold">
                          Options sélectionnées
                        </p>
                        {selectedAddons.map((a) => (
                          <div key={a.id} className="flex items-center justify-between text-xs">
                            <span className="text-zinc-700">{a.name}</span>
                            <span className="tabular-nums text-zinc-900 font-medium">
                              +{formatPrice(a.price)} · +{formatDuration(a.durationMin)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-3 border-t border-black/8 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-zinc-500">Durée totale estimée</p>
                        <p className="text-sm font-semibold text-zinc-900 tabular-nums inline-flex items-center gap-1.5 mt-0.5">
                          <Clock className="w-3.5 h-3.5 text-[#A95E76]" />
                          {formatDuration(totalDurationMin)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-zinc-500">Total estimé</p>
                        <p className="font-display text-3xl text-zinc-900 leading-none tabular-nums">
                          {formatPrice(totalPrice)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-black/8 bg-white p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-zinc-900">
                        Acompte requis pour confirmer
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Déduit du montant final le jour de votre rendez-vous
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-[#A95E76] tabular-nums shrink-0">
                      {formatPrice(settings.rules.depositAmount)}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-black/8 bg-white p-4 text-xs text-zinc-600 leading-relaxed">
                    <p className="font-medium text-zinc-900 mb-1">Rappel rapide</p>
                    {settings.rules.latePolicy}
                  </div>
                </div>
              )}

              {/* STEP 4: Full Apple-Style Month Calendar & Available Slots */}
              {step === 4 && (
                <div className="space-y-5">
                  <div className="rounded-[24px] border border-black/8 bg-white overflow-hidden">
                    {/* Apple Calendar Top Bar */}
                    <div className="px-4 sm:px-5 pt-4 pb-3 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 capitalize">
                          {formatMonthYearFr(viewYear, viewMonth)}
                        </h3>
                        <p className="text-[11px] text-zinc-500 inline-flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3 text-[#A95E76]" />
                          Durée : {formatDuration(totalDurationMin)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!isViewingCurrentMonth && (
                          <button
                            type="button"
                            onClick={() => {
                              setViewYear(today.getFullYear());
                              setViewMonth(today.getMonth());
                            }}
                            className="px-2.5 py-1 rounded-full text-[11px] font-medium text-[#A95E76] hover:bg-[#FAF2F5] cursor-pointer transition-colors"
                          >
                            Aujourd’hui
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isViewingCurrentMonth}
                          onClick={() => shiftMonth(-1)}
                          aria-label="Mois précédent"
                          className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-700 disabled:opacity-25 cursor-pointer transition-colors"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => shiftMonth(1)}
                          aria-label="Mois suivant"
                          className="w-8 h-8 rounded-full hover:bg-zinc-100 flex items-center justify-center text-zinc-700 cursor-pointer transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Weekday Header */}
                    <div className="grid grid-cols-7 px-2 sm:px-3 pb-2 border-b border-black/6">
                      {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((wd) => (
                        <div
                          key={wd}
                          className="text-center text-[10px] font-medium uppercase tracking-wider text-zinc-400"
                        >
                          {wd}
                        </div>
                      ))}
                    </div>

                    {/* Full Month Day Cells */}
                    <div className="grid grid-cols-7 px-2 sm:px-3 py-2 gap-y-1">
                      {monthCells.map((cell) => {
                        const isToday = cell.dateISO === todayISO;
                        const active = selectedDate === cell.dateISO && cell.inCurrentMonth;
                        const disabled = !cell.inCurrentMonth || cell.closed;

                        return (
                          <div
                            key={cell.dateISO}
                            className="flex flex-col items-center justify-center py-0.5"
                          >
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => {
                                setSelectedDate(cell.dateISO);
                                setSelectedTime('');
                              }}
                              className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full flex flex-col items-center justify-center transition-all tabular-nums ${
                                !cell.inCurrentMonth
                                  ? 'text-transparent pointer-events-none'
                                  : active
                                  ? 'bg-[#A95E76] text-white font-semibold shadow-sm cursor-pointer'
                                  : isToday && !cell.closed
                                  ? 'text-[#A95E76] font-semibold bg-[#FCF4F7] hover:bg-[#F7E5EE] cursor-pointer'
                                  : isToday && cell.closed
                                  ? 'text-[#C98DA2] font-medium cursor-not-allowed'
                                  : cell.closed
                                  ? 'text-zinc-300 cursor-not-allowed'
                                  : 'text-zinc-900 font-medium hover:bg-zinc-100 cursor-pointer'
                              }`}
                            >
                              <span className="text-sm leading-none">{cell.dayNumber}</span>
                              {cell.inCurrentMonth && !cell.closed && (
                                <span
                                  className={`w-1 h-1 rounded-full mt-1 ${
                                    active ? 'bg-white' : 'bg-[#A95E76]'
                                  }`}
                                />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Subtle legend */}
                    <div className="px-4 sm:px-5 py-2.5 border-t border-black/6 bg-[#FCF9FA] flex items-center gap-4 text-[11px] text-zinc-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#A95E76]" />
                        Créneaux disponibles
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-zinc-300" />
                        Indisponible
                      </span>
                    </div>
                  </div>

                  {/* Apple-style Time Slots grouped by period */}
                  <div className="rounded-[24px] border border-black/8 bg-white overflow-hidden">
                    <div className="px-4 sm:px-5 py-3 border-b border-black/6 bg-[#FCF9FA] flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-zinc-900 capitalize">
                        {selectedDate ? formatDateFr(selectedDate) : 'Choisissez un jour'}
                      </p>
                      <span className="text-[11px] text-zinc-500 tabular-nums">
                        {availableSlots.length} horaire{availableSlots.length > 1 ? 's' : ''}
                      </span>
                    </div>

                    {availableSlots.length === 0 ? (
                      <div className="p-6 text-center text-xs text-zinc-500 space-y-3">
                        <p>
                          {manualSlotsOnly &&
                          !openSlots.some((s) => s.date === selectedDate)
                            ? 'Aucun créneau ouvert pour le moment sur cette date. Les prochaines disponibilités sont publiées ici par le studio.'
                            : `Aucun créneau disponible sur cette journée pour une durée de ${formatDuration(
                                totalDurationMin,
                              )}. Essayez une autre date.`}
                        </p>
                        {settings.instagramHandle && (
                          <a
                            href={buildInstagramUrl(settings.instagramHandle)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#EBCAD8] bg-[#FCF4F7] text-[#8F425D] text-xs font-medium hover:bg-[#F7E5EE]"
                          >
                            Me demander un créneau sur Instagram
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-black/6">
                        {[
                          {
                            label: 'Matin',
                            items: availableSlots.filter((s) => s.startTime < '12:30'),
                          },
                          {
                            label: 'Après-midi',
                            items: availableSlots.filter(
                              (s) => s.startTime >= '12:30' && s.startTime < '17:30',
                            ),
                          },
                          {
                            label: 'Soir',
                            items: availableSlots.filter((s) => s.startTime >= '17:30'),
                          },
                        ]
                          .filter((group) => group.items.length > 0)
                          .map((group) => (
                            <div key={group.label} className="px-4 sm:px-5 py-3.5">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400 mb-2.5">
                                {group.label}
                              </p>
                              <div className="divide-y divide-black/[0.04] rounded-2xl border border-black/6 overflow-hidden">
                                {group.items.map((slot) => {
                                  const active = selectedTime === slot.startTime;
                                  return (
                                    <button
                                      key={slot.startTime}
                                      type="button"
                                      onClick={() => setSelectedTime(slot.startTime)}
                                      className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer tabular-nums ${
                                        active
                                          ? 'bg-[#FCF4F7] text-[#8F425D]'
                                          : 'bg-white hover:bg-zinc-50 text-zinc-900'
                                      }`}
                                    >
                                      <div className="flex items-center gap-3">
                                        <span
                                          className={`w-1 h-5 rounded-full ${
                                            active ? 'bg-[#A95E76]' : 'bg-black/10'
                                          }`}
                                        />
                                        <span className="text-sm font-semibold">
                                          {slot.startTime}
                                        </span>
                                        <span className="text-xs text-zinc-400">
                                          – {slot.endTime}
                                        </span>
                                      </div>

                                      <span
                                        className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors ${
                                          active
                                            ? 'bg-[#A95E76] border-[#A95E76] text-white'
                                            : 'border-black/15 bg-white'
                                        }`}
                                      >
                                        {active && <Check className="w-3 h-3" />}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 5: Client Form + Inspiration Photo */}
              {step === 5 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-medium text-zinc-700">Nom & prénom *</span>
                      <input
                        type="text"
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Ex. Camille Laurent"
                        className="mt-1 w-full rounded-xl border border-black/12 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B86B85]/40"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-zinc-700">Téléphone *</span>
                      <input
                        type="tel"
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        placeholder="06 00 00 00 00"
                        className="mt-1 w-full rounded-xl border border-black/12 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B86B85]/40"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-xs font-medium text-zinc-700">Instagram</span>
                    <input
                      type="text"
                      value={clientInstagram}
                      onChange={(e) => setClientInstagram(e.target.value)}
                      placeholder="@votrecompte"
                      className="mt-1 w-full rounded-xl border border-black/12 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B86B85]/40"
                    />
                  </label>

                  {loyaltyEligible && matchedClient && (
                    <button
                      type="button"
                      onClick={() => setApplyLoyalty((v) => !v)}
                      className={`w-full text-left rounded-2xl border p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        applyLoyalty
                          ? 'border-[#A95E76] bg-[#FCF4F7]'
                          : 'border-black/10 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Gift className="w-4 h-4 text-[#A95E76] shrink-0" />
                        <div className="text-xs">
                          <p className="font-semibold text-zinc-900">
                            Récompense fidélité disponible ({matchedClient.loyaltyPoints}{' '}
                            points)
                          </p>
                          <p className="text-zinc-500">{settings.loyaltyRewardLabel}</p>
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-medium ${
                          applyLoyalty
                            ? 'bg-[#A95E76] text-white'
                            : 'bg-zinc-100 text-zinc-700'
                        }`}
                      >
                        {applyLoyalty ? 'Appliquée' : 'Utiliser'}
                      </span>
                    </button>
                  )}

                  <label className="block">
                    <span className="text-xs font-medium text-zinc-700">
                      Notes / précisions (forme, longueur, état des ongles…)
                    </span>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex. J’aimerais une forme amande moyenne et un rose laiteux…"
                      className="mt-1 w-full rounded-xl border border-black/12 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B86B85]/40 resize-none"
                    />
                  </label>

                  <div>
                    <span className="block text-xs font-medium text-zinc-700 mb-1.5">
                      Photo d’inspiration (facultatif)
                    </span>
                    <div className="h-36 w-full rounded-2xl overflow-hidden">
                      <UploadSlot
                        src={inspirationImage}
                        alt="Photo d’inspiration"
                        label="Importer une capture d’inspiration"
                        className="w-full h-full rounded-2xl"
                        maxDimension={900}
                        onUpload={(url) => setInspirationImage(url)}
                        onRemove={
                          inspirationImage ? () => setInspirationImage(undefined) : undefined
                        }
                      />
                    </div>
                  </div>

                  {formError && (
                    <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2">
                      {formError}
                    </p>
                  )}
                </div>
              )}

              {/* STEP 6: Confirmation & Deposit Instructions */}
              {step === 6 && createdBooking && (
                <div className="space-y-5 text-center sm:text-left">
                  <div className="rounded-2xl bg-[#FDF3E3] border border-[#EED6AC] p-5 flex flex-col sm:flex-row items-center sm:items-start gap-4">
                    <span className="w-11 h-11 rounded-full bg-white text-[#8F5B12] flex items-center justify-center shrink-0 shadow-2xs">
                      <Check className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#8F5B12] font-semibold">
                        Statut : En attente de validation
                      </p>
                      <h3 className="font-display text-2xl text-zinc-900 mt-0.5">
                        Merci {createdBooking.clientName.split(' ')[0]} !
                      </h3>
                      <p className="text-xs text-zinc-700 mt-1 leading-relaxed">
                        Votre demande pour le{' '}
                        <strong className="capitalize">
                          {formatDateFr(createdBooking.date)} à {createdBooking.startTime}
                        </strong>{' '}
                        est bien enregistrée. Pour la confirmer définitivement, il ne reste plus
                        qu’à régler l’acompte.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-black/10 bg-white p-5 space-y-3 text-left">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/6">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                          Référence à indiquer
                        </p>
                        <p className="font-mono text-base font-semibold text-zinc-900 mt-0.5">
                          {createdBooking.reference}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyText(createdBooking.reference, 'ref')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-black/10 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedRef ? 'Copié' : 'Copier'}</span>
                      </button>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-zinc-900 mb-1">
                        Instructions pour l’acompte de {formatPrice(createdBooking.depositAmount)}
                      </p>
                      <p className="text-xs text-zinc-600 leading-relaxed">
                        {settings.rules.depositInstructions}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(settings.rules.depositInstructions, 'instr')
                        }
                        className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#A95E76] hover:underline cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>
                          {copiedInstr ? 'Instructions copiées' : 'Copier les instructions'}
                        </span>
                      </button>
                    </div>

                    <div className="pt-3 border-t border-black/6 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
                      <span>Total prestation ({formatDuration(createdBooking.totalDurationMin)})</span>
                      <span className="font-semibold text-zinc-900 tabular-nums">
                        {formatPrice(createdBooking.totalPrice)}
                      </span>
                    </div>

                    <div className="pt-2 flex justify-start">
                      <button
                        type="button"
                        onClick={() => downloadBookingIcs(createdBooking, settings)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-black/12 bg-white hover:bg-[#FCF3F7] hover:border-[#D9A7BA] text-xs font-medium text-zinc-800 transition-colors cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#A95E76]" />
                        <span>Ajouter au calendrier (.ics)</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#EBCAD8] bg-[#FCF4F7] p-4 space-y-3 text-left">
                    <p className="text-xs text-zinc-700 font-medium">
                      Écrivez à Lya pour confirmer votre créneau :
                    </p>
                    <DepositMessageActions
                      booking={createdBooking}
                      settings={settings}
                      compact
                    />
                  </div>

                  <p className="text-[11px] text-zinc-500">
                    L’adresse exacte du studio ({settings.addressAreaHint}) s’affichera
                    automatiquement dans <strong>« Mes RDV »</strong> dès validation de
                    l’acompte par Lya.
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Footer Controls */}
        <div className="px-5 sm:px-7 py-4 border-t border-black/6 bg-[#FCF8FA] flex items-center justify-between gap-3">
          {step < 6 ? (
            <>
              <button
                type="button"
                onClick={() => (step === 1 ? onClose() : setStep((s) => s - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-black/12 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{step === 1 ? 'Annuler' : 'Retour'}</span>
              </button>

              <div className="text-right hidden sm:block">
                <p className="text-[10px] text-zinc-500 uppercase tracking-wider">Estimation</p>
                <p className="text-xs font-semibold text-zinc-900 tabular-nums">
                  {formatPrice(totalPrice)} · {formatDuration(totalDurationMin)}
                </p>
              </div>

              {step < 5 ? (
                <button
                  type="button"
                  disabled={
                    (step === 1 && !selectedService) ||
                    (step === 4 && (!selectedDate || !selectedTime))
                  }
                  onClick={() => setStep((s) => s + 1)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Continuer</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#A95E76] text-white text-xs font-medium hover:bg-[#934E64] cursor-pointer shadow-xs"
                >
                  <span>Envoyer ma demande</span>
                  <Check className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          ) : (
            <div className="w-full flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-full border border-black/12 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Fermer
              </button>
              {createdBooking && (
                <button
                  type="button"
                  onClick={() => {
                    onGoToMyBookings(createdBooking.clientId);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                >
                  <span>Suivre dans Mes RDV</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </motion.div>

      {/* Post-booking popup offering Instagram & Snapchat links */}
      <AnimatePresence>
        {showSocialPopup && createdBooking && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              e.stopPropagation();
              setShowSocialPopup(false);
            }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-sm rounded-[28px] bg-white border border-black/8 p-6 shadow-2xl text-center space-y-4"
            >
              <button
                type="button"
                onClick={() => setShowSocialPopup(false)}
                aria-label="Fermer la fenêtre"
                className="absolute top-3.5 right-3.5 p-2 rounded-full text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="mx-auto w-12 h-12 rounded-full bg-[#FCF2F7] border border-[#EBCAD8] flex items-center justify-center text-[#A95E76]">
                <Check className="w-6 h-6" />
              </div>

              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#A95E76]">
                  Créneau réservé · {createdBooking.reference}
                </p>
                <h3 className="font-display text-3xl text-zinc-900 leading-tight">
                  Merci {createdBooking.clientName.split(' ')[0]} !
                </h3>
                <p className="text-xs text-zinc-600 leading-relaxed pt-1">
                  Votre créneau du{' '}
                  <strong className="capitalize">
                    {formatDateFr(createdBooking.date)} à {createdBooking.startTime}
                  </strong>{' '}
                  est enregistré. Contactez-moi maintenant pour confirmer votre rendez-vous ou
                  envoyer votre inspi :
                </p>
              </div>

              <DepositMessageActions booking={createdBooking} settings={settings} />

              <button
                type="button"
                onClick={() => setShowSocialPopup(false)}
                className="w-full py-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
              >
                Voir le récapitulatif & acompte
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
