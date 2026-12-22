import { useState } from 'react';
import {
  Calendar,
  Check,
  CheckSquare,
  CloudUpload,
  LogOut,
  Settings2,
  Star,
  Users,
} from 'lucide-react';
import {
  AddonOption,
  BlockedPeriod,
  ClientCRM,
  GalleryItem,
  SalonState,
  ServiceItem,
  StudioSettings,
  WorkingDaySchedule,
} from '../../types/salon';
import { formatPrice } from '../../lib/availability';
import { AdminRequestsTab } from './AdminRequestsTab';
import { AdminAgendaTab } from './AdminAgendaTab';
import { AdminCatalogTab } from './AdminCatalogTab';
import { AdminCRMTab } from './AdminCRMTab';
import { AdminReviewsTab } from './AdminReviewsTab';

interface AdminDashboardProps {
  state: SalonState;
  onLock: () => void;
  onValidateBooking: (bookingId: string) => void;
  onDeclineBooking: (bookingId: string, reason?: string) => void;
  onCompleteBooking: (bookingId: string) => void;
  onResolveChangeRequest: (bookingId: string, cancelBooking: boolean) => void;
  onUpdateSchedule: (schedule: WorkingDaySchedule[]) => void;
  onAddBlock: (block: Omit<BlockedPeriod, 'id'>) => void;
  onRemoveBlock: (blockId: string) => void;
  onUpsertService: (service: ServiceItem) => void;
  onDeleteService: (serviceId: string) => void;
  onDeleteCategory?: (category: string) => void;
  onUpsertAddon: (addon: AddonOption) => void;
  onDeleteAddon: (addonId: string) => void;
  onUpsertGalleryItem: (item: GalleryItem) => void;
  onDeleteGalleryItem: (itemId: string) => void;
  onUpdateClient: (clientId: string, patch: Partial<ClientCRM>) => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onToggleReviewVisible: (reviewId: string, nextVisible: boolean) => void;
  onReplyReview: (reviewId: string, reply: string) => void;
  onDeleteReview: (reviewId: string) => void;
  onResetDemoData: () => void;
  onPublishCatalog?: () => Promise<void>;
}

type AdminTab = 'requests' | 'agenda' | 'catalog' | 'crm' | 'reviews';

export function AdminDashboard({
  state,
  onLock,
  onValidateBooking,
  onDeclineBooking,
  onCompleteBooking,
  onResolveChangeRequest,
  onUpdateSchedule,
  onAddBlock,
  onRemoveBlock,
  onUpsertService,
  onDeleteService,
  onDeleteCategory,
  onUpsertAddon,
  onDeleteAddon,
  onUpsertGalleryItem,
  onDeleteGalleryItem,
  onUpdateClient,
  onUpdateSettings,
  onToggleReviewVisible,
  onReplyReview,
  onDeleteReview,
  onResetDemoData,
  onPublishCatalog,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('requests');
  const [syncing, setSyncing] = useState(false);
  const [syncedOk, setSyncedOk] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const handlePublish = async () => {
    if (!onPublishCatalog || syncing) return;
    setSyncing(true);
    setSyncedOk(false);
    setSyncError(null);
    try {
      await onPublishCatalog();
      setSyncedOk(true);
      setTimeout(() => setSyncedOk(false), 3000);
    } catch (err) {
      console.error('Publish error:', err);
      setSyncError(
        'La synchronisation a échoué. Vérifiez votre connexion puis réessayez.',
      );
    } finally {
      setSyncing(false);
    }
  };

  const pendingCount = state.bookings.filter((b) => b.status === 'pending_deposit').length;
  const openChangesCount = state.bookings.filter(
    (b) => b.changeRequest?.status === 'open',
  ).length;
  const confirmedCount = state.bookings.filter((b) => b.status === 'confirmed').length;
  const revenueConfirmed = state.bookings
    .filter((b) => b.status === 'confirmed' || b.status === 'completed')
    .reduce((acc, b) => acc + b.totalPrice, 0);

  return (
    <div className="space-y-7 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4 pt-2">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#A95E76] font-semibold">
            Espace privé · {state.settings.brandName}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl text-zinc-900 mt-1">
            Gestion du studio
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onPublishCatalog && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handlePublish()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#EBCAD8] bg-[#FCF4F7] text-xs font-medium text-[#8F425D] hover:bg-[#F7E5EE] disabled:opacity-60 cursor-pointer transition-colors"
            >
              {syncedOk ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#1D6B42]" />
                  <span className="text-[#1D6B42]">Catalogue publié</span>
                </>
              ) : (
                <>
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{syncing ? 'Synchronisation…' : 'Publier en ligne'}</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onLock}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-black/10 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Déconnexion</span>
          </button>
        </div>
      </div>

      {syncError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-center justify-between gap-3"
        >
          <span>{syncError}</span>
          <button
            type="button"
            onClick={() => setSyncError(null)}
            className="font-semibold text-red-700 hover:underline cursor-pointer shrink-0"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Concise typographic stats strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-black/8 bg-white px-4 py-3.5">
          <p className="text-[11px] text-zinc-500">À valider</p>
          <p className="font-display text-3xl text-[#A95E76] leading-tight tabular-nums mt-0.5">
            {pendingCount + openChangesCount}
          </p>
        </div>
        <div className="rounded-2xl border border-black/8 bg-white px-4 py-3.5">
          <p className="text-[11px] text-zinc-500">RDV confirmés</p>
          <p className="font-display text-3xl text-zinc-900 leading-tight tabular-nums mt-0.5">
            {confirmedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-black/8 bg-white px-4 py-3.5">
          <p className="text-[11px] text-zinc-500">Clientes</p>
          <p className="font-display text-3xl text-zinc-900 leading-tight tabular-nums mt-0.5">
            {state.clients.length}
          </p>
        </div>
        <div className="rounded-2xl border border-black/8 bg-white px-4 py-3.5">
          <p className="text-[11px] text-zinc-500">CA confirmé / réalisé</p>
          <p className="font-display text-3xl text-zinc-900 leading-tight tabular-nums mt-0.5">
            {formatPrice(revenueConfirmed)}
          </p>
        </div>
      </div>

      {/* Admin Tabs */}
      <nav className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {[
          {
            id: 'requests',
            label: 'Validations',
            icon: CheckSquare,
            badge: pendingCount + openChangesCount,
          },
          { id: 'agenda', label: 'Agenda & Horaires', icon: Calendar, badge: 0 },
          { id: 'catalog', label: 'Catalogue & Règles', icon: Settings2, badge: 0 },
          { id: 'reviews', label: 'Avis vérifiés', icon: Star, badge: 0 },
          { id: 'crm', label: 'CRM Clientes', icon: Users, badge: 0 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as AdminTab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-zinc-900 text-white'
                  : 'bg-white border border-black/10 text-zinc-700 hover:bg-[#FAF2F5]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
                    active ? 'bg-[#E8B4C4] text-zinc-900' : 'bg-[#A95E76] text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Tab Content */}
      {tab === 'requests' && (
        <AdminRequestsTab
          bookings={state.bookings}
          onValidate={onValidateBooking}
          onDecline={onDeclineBooking}
          onResolveChangeRequest={onResolveChangeRequest}
        />
      )}

      {tab === 'agenda' && (
        <AdminAgendaTab
          bookings={state.bookings}
          schedule={state.settings.weeklySchedule}
          blockedPeriods={state.blockedPeriods}
          onValidate={onValidateBooking}
          onComplete={onCompleteBooking}
          onUpdateSchedule={onUpdateSchedule}
          onAddBlock={onAddBlock}
          onRemoveBlock={onRemoveBlock}
        />
      )}

      {tab === 'catalog' && (
        <AdminCatalogTab
          settings={state.settings}
          services={state.services}
          addons={state.addons}
          gallery={state.gallery}
          onUpsertService={onUpsertService}
          onDeleteService={onDeleteService}
          onDeleteCategory={onDeleteCategory}
          onUpsertAddon={onUpsertAddon}
          onDeleteAddon={onDeleteAddon}
          onUpsertGalleryItem={onUpsertGalleryItem}
          onDeleteGalleryItem={onDeleteGalleryItem}
          onUpdateSettings={onUpdateSettings}
          onResetDemoData={onResetDemoData}
        />
      )}

      {tab === 'reviews' && (
        <AdminReviewsTab
          reviews={state.reviews}
          onToggleVisible={onToggleReviewVisible}
          onReply={onReplyReview}
          onDelete={onDeleteReview}
        />
      )}

      {tab === 'crm' && (
        <AdminCRMTab
          clients={state.clients}
          bookings={state.bookings}
          loyaltyTarget={state.settings.loyaltyTarget}
          onUpdateClient={onUpdateClient}
        />
      )}
    </div>
  );
}
