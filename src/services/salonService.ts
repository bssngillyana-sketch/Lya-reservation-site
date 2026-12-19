import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Appointment,
  AppointmentStatus,
  AvailabilitySlot,
  ClientProfile,
  FIELD_LIMITS,
  NailService,
  Stylist,
} from '../types';
import {
  DEFAULT_SERVICES,
  DEFAULT_STYLISTS,
  generateDemoDates,
  minutesToTime,
  timeToMinutes,
} from '../data/catalogDefaults';

function sanitizeStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function subscribePublicAvailability(
  onData: (slots: AvailabilitySlot[]) => void,
): () => void {
  const path = 'availability';
  const q = query(collection(db, path), orderBy('date', 'asc'), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: AvailabilitySlot[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AvailabilitySlot, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeMyAppointments(
  uid: string,
  onData: (appointments: Appointment[]) => void,
): () => void {
  const path = 'appointments';
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Appointment[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Appointment, 'id'>),
        }))
        .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeAllAppointmentsAdmin(
  onData: (appointments: Appointment[]) => void,
): () => void {
  const path = 'appointments';
  const q = query(collection(db, path), orderBy('date', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Appointment[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Appointment, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeServices(onData: (services: NailService[]) => void): () => void {
  const path = 'services';
  const q = query(collection(db, path), limit(40));
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData(DEFAULT_SERVICES);
        return;
      }
      const list: NailService[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<NailService, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeStylists(onData: (stylists: Stylist[]) => void): () => void {
  const path = 'stylists';
  const q = query(collection(db, path), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData(DEFAULT_STYLISTS);
        return;
      }
      const list: Stylist[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Stylist, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeClientsAdmin(onData: (clients: ClientProfile[]) => void): () => void {
  const path = 'clients';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ClientProfile[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ClientProfile, 'id'>),
        }))
        .sort((a, b) => b.totalSpent - a.totalSpent);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export interface CreateBookingPayload {
  userId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  services: NailService[];
  stylist: Stylist;
  date: string;
  startTime: string;
  notes: string;
}

export async function createAtomicBooking(payload: CreateBookingPayload): Promise<string> {
  const appointmentId = generateSafeId('apt');
  const durationMin = Math.min(
    360,
    Math.max(15, payload.services.reduce((sum, s) => sum + s.durationMin, 0)),
  );
  const totalPrice = Math.min(
    2000,
    Math.max(5, payload.services.reduce((sum, s) => sum + s.price, 0)),
  );
  const endMinutes = timeToMinutes(payload.startTime) + durationMin;
  const endTime = minutesToTime(endMinutes);

  const boundedServices = payload.services.slice(0, FIELD_LIMITS.maxServicesPerBooking);
  const now = serverTimestamp();

  const appointmentData = {
    userId: sanitizeStr(payload.userId, 128),
    clientName: sanitizeStr(payload.clientName, FIELD_LIMITS.nameMax),
    clientEmail: sanitizeStr(payload.clientEmail, FIELD_LIMITS.emailMax),
    clientPhone: sanitizeStr(payload.clientPhone, FIELD_LIMITS.phoneMax),
    serviceIds: boundedServices.map((s) => sanitizeStr(s.id, FIELD_LIMITS.idMax)),
    serviceNames: boundedServices.map((s) => sanitizeStr(s.name, FIELD_LIMITS.nameMax)),
    stylistId: sanitizeStr(payload.stylist.id, FIELD_LIMITS.idMax),
    stylistName: sanitizeStr(payload.stylist.name, 80),
    date: payload.date,
    startTime: payload.startTime,
    endTime,
    durationMin,
    totalPrice,
    status: 'confirmed' as AppointmentStatus,
    notes: sanitizeStr(payload.notes || '', FIELD_LIMITS.notesMax),
    createdAt: now,
    updatedAt: now,
  };

  const availabilityData = {
    appointmentId,
    stylistId: appointmentData.stylistId,
    date: appointmentData.date,
    startTime: appointmentData.startTime,
    endTime: appointmentData.endTime,
    durationMin: appointmentData.durationMin,
    status: 'confirmed' as AppointmentStatus,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'appointments', appointmentId), appointmentData);
    batch.set(doc(db, 'availability', appointmentId), availabilityData);
    await batch.commit();
    return appointmentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `appointments/${appointmentId}`);
  }
}

export async function cancelAppointmentAtomic(appointmentId: string): Promise<void> {
  const now = serverTimestamp();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'appointments', appointmentId), {
      status: 'cancelled',
      updatedAt: now,
    });
    batch.update(doc(db, 'availability', appointmentId), {
      status: 'cancelled',
      updatedAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `appointments/${appointmentId}`);
  }
}

export async function updateAppointmentAdminAtomic(
  appointmentId: string,
  updates: {
    status?: AppointmentStatus;
    stylistId?: string;
    stylistName?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
    notes?: string;
  },
): Promise<void> {
  const now = serverTimestamp();
  const aptUpdate: Record<string, unknown> = { updatedAt: now };
  const slotUpdate: Record<string, unknown> = { updatedAt: now };

  if (updates.status) {
    aptUpdate.status = updates.status;
    slotUpdate.status = updates.status;
  }
  if (updates.stylistId && updates.stylistName) {
    aptUpdate.stylistId = sanitizeStr(updates.stylistId, FIELD_LIMITS.idMax);
    aptUpdate.stylistName = sanitizeStr(updates.stylistName, 80);
    slotUpdate.stylistId = aptUpdate.stylistId;
  }
  if (updates.date) {
    aptUpdate.date = updates.date;
    slotUpdate.date = updates.date;
  }
  if (updates.startTime && updates.endTime) {
    aptUpdate.startTime = updates.startTime;
    aptUpdate.endTime = updates.endTime;
    slotUpdate.startTime = updates.startTime;
    slotUpdate.endTime = updates.endTime;
  }
  if (typeof updates.notes === 'string') {
    aptUpdate.notes = sanitizeStr(updates.notes, FIELD_LIMITS.notesMax);
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'appointments', appointmentId), aptUpdate);
    if (Object.keys(slotUpdate).length > 1) {
      batch.update(doc(db, 'availability', appointmentId), slotUpdate);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `appointments/${appointmentId}`);
  }
}

export async function saveServiceAdmin(service: NailService): Promise<void> {
  const cleanId = sanitizeStr(service.id, FIELD_LIMITS.idMax);
  try {
    await setDoc(doc(db, 'services', cleanId), {
      id: cleanId,
      name: sanitizeStr(service.name, FIELD_LIMITS.nameMax),
      category: service.category,
      description: sanitizeStr(service.description, FIELD_LIMITS.descMax),
      durationMin: Math.min(240, Math.max(15, Number(service.durationMin))),
      price: Math.min(500, Math.max(5, Number(service.price))),
      imageKey: sanitizeStr(service.imageKey || 'glazed_pearl', 120),
      popular: Boolean(service.popular),
      active: Boolean(service.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `services/${cleanId}`);
  }
}

export async function toggleServiceActiveAdmin(
  serviceId: string,
  active: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'services', serviceId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `services/${serviceId}`);
  }
}

export async function deleteServiceAdmin(serviceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'services', serviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `services/${serviceId}`);
  }
}

export async function saveClientProfileAdmin(client: ClientProfile): Promise<void> {
  const cleanId = sanitizeStr(client.id, 128);
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'clients', cleanId), {
      id: cleanId,
      name: sanitizeStr(client.name, FIELD_LIMITS.nameMax),
      email: sanitizeStr(client.email, FIELD_LIMITS.emailMax),
      phone: sanitizeStr(client.phone, FIELD_LIMITS.phoneMax),
      preferredShape: sanitizeStr(client.preferredShape, 50),
      favoriteShade: sanitizeStr(client.favoriteShade, 80),
      notes: sanitizeStr(client.notes, FIELD_LIMITS.clientNotesMax),
      visitsCount: Math.max(0, Math.min(1000, Number(client.visitsCount))),
      totalSpent: Math.max(0, Math.min(100000, Number(client.totalSpent))),
      lastVisitDate: sanitizeStr(client.lastVisitDate, 10),
      createdAt: client.createdAt || now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clients/${cleanId}`);
  }
}

export async function seedInitialStudioDataAdmin(adminUid: string): Promise<number> {
  try {
    const existingApt = await getDocs(query(collection(db, 'appointments'), limit(1)));
    const batch = writeBatch(db);
    let writes = 0;

    // Seed core catalog services & stylists so Firestore has live editable docs
    for (const svc of DEFAULT_SERVICES) {
      batch.set(doc(db, 'services', svc.id), {
        ...svc,
        updatedAt: serverTimestamp(),
      });
      writes++;
    }

    for (const sty of DEFAULT_STYLISTS) {
      batch.set(doc(db, 'stylists', sty.id), {
        ...sty,
        updatedAt: serverTimestamp(),
      });
      writes++;
    }

    if (existingApt.empty) {
      const dates = generateDemoDates();
      const demoBookings = [
        {
          id: 'apt_demo_01',
          clientName: 'Chloé Delacroix',
          clientEmail: 'chloe.delacroix@example.fr',
          clientPhone: '06 42 18 90 12',
          serviceIds: ['svc_glazed_pearl'],
          serviceNames: ['Glazed Pearl & BIAB'],
          stylistId: 'sty_iara',
          stylistName: 'Lya Moreau',
          date: dates[0],
          startTime: '10:00',
          endTime: '11:15',
          durationMin: 75,
          totalPrice: 65,
          status: 'completed' as AppointmentStatus,
          notes: 'Forme amande courte, base rose laiteux.',
        },
        {
          id: 'apt_demo_02',
          clientName: 'Inès Benali',
          clientEmail: 'ines.benali@example.fr',
          clientPhone: '06 81 33 45 09',
          serviceIds: ['svc_aura_3d'],
          serviceNames: ['Aura Blush & Gouttes 3D'],
          stylistId: 'sty_iara',
          stylistName: 'Lya Moreau',
          date: dates[0],
          startTime: '14:00',
          endTime: '15:30',
          durationMin: 90,
          totalPrice: 78,
          status: 'checked_in' as AppointmentStatus,
          notes: 'Effet aura pêche & chrome léger.',
        },
        {
          id: 'apt_demo_03',
          clientName: 'Margaux Laurent',
          clientEmail: 'margaux.laurent@example.fr',
          clientPhone: '07 60 11 22 48',
          serviceIds: ['svc_micro_french', 'svc_depose_soin'],
          serviceNames: ['Micro-French Parisienne', 'Dépose Douce & Kératine'],
          stylistId: 'sty_lena',
          stylistName: 'Léna Valmont',
          date: dates[0],
          startTime: '16:00',
          endTime: '17:30',
          durationMin: 90,
          totalPrice: 83,
          status: 'confirmed' as AppointmentStatus,
          notes: 'Dépose d’une pose extérieure.',
        },
        {
          id: 'apt_demo_04',
          clientName: 'Salomé Girard',
          clientEmail: 'salome.girard@example.fr',
          clientPhone: '06 15 92 04 77',
          serviceIds: ['svc_gelx_amande'],
          serviceNames: ['Extensions Gel-X Sur-Mesure'],
          stylistId: 'sty_camille',
          stylistName: 'Camille Roche',
          date: dates[1],
          startTime: '11:00',
          endTime: '12:30',
          durationMin: 90,
          totalPrice: 75,
          status: 'confirmed' as AppointmentStatus,
          notes: 'Longueur moyenne, teinte Milky Pink.',
        },
        {
          id: 'apt_demo_05',
          clientName: 'Éléonore Meyer',
          clientEmail: 'eleonore.meyer@example.fr',
          clientPhone: '06 74 50 18 33',
          serviceIds: ['svc_biab_nude', 'svc_pedicure_spa'],
          serviceNames: ['Gainage BIAB Naturel', 'Beauté des Pieds & Semi'],
          stylistId: 'sty_lena',
          stylistName: 'Léna Valmont',
          date: dates[2],
          startTime: '10:30',
          endTime: '12:30',
          durationMin: 120,
          totalPrice: 114,
          status: 'confirmed' as AppointmentStatus,
          notes: 'Duo mains et pieds avant départ en week-end.',
        },
      ];

      for (const b of demoBookings) {
        const now = serverTimestamp();
        batch.set(doc(db, 'appointments', b.id), {
          userId: adminUid,
          clientName: b.clientName,
          clientEmail: b.clientEmail,
          clientPhone: b.clientPhone,
          serviceIds: b.serviceIds,
          serviceNames: b.serviceNames,
          stylistId: b.stylistId,
          stylistName: b.stylistName,
          date: b.date,
          startTime: b.startTime,
          endTime: b.endTime,
          durationMin: b.durationMin,
          totalPrice: b.totalPrice,
          status: b.status,
          notes: b.notes,
          createdAt: now,
          updatedAt: now,
        });
        batch.set(doc(db, 'availability', b.id), {
          appointmentId: b.id,
          stylistId: b.stylistId,
          date: b.date,
          startTime: b.startTime,
          endTime: b.endTime,
          durationMin: b.durationMin,
          status: b.status,
          createdAt: now,
          updatedAt: now,
        });
        writes += 2;
      }

      const demoClients = [
        {
          id: 'cli_chloe',
          name: 'Chloé Delacroix',
          email: 'chloe.delacroix@example.fr',
          phone: '06 42 18 90 12',
          preferredShape: 'Amande courte',
          favoriteShade: 'Glazed Milk Rose',
          notes: 'Cliente fidèle toutes les 3 semaines. Préfère le thé blanc.',
          visitsCount: 8,
          totalSpent: 520,
          lastVisitDate: dates[0],
        },
        {
          id: 'cli_ines',
          name: 'Inès Benali',
          email: 'ines.benali@example.fr',
          phone: '06 81 33 45 09',
          preferredShape: 'Amande moyenne',
          favoriteShade: 'Aura Pêche & Chrome',
          notes: 'Adore les finitions 3D transparentes.',
          visitsCount: 5,
          totalSpent: 390,
          lastVisitDate: dates[0],
        },
        {
          id: 'cli_margaux',
          name: 'Margaux Laurent',
          email: 'margaux.laurent@example.fr',
          phone: '07 60 11 22 48',
          preferredShape: 'Carré arrondi court',
          favoriteShade: 'Micro-French Milky',
          notes: 'Cuticules sensibles, privilégier embout doux.',
          visitsCount: 4,
          totalSpent: 278,
          lastVisitDate: dates[0],
        },
      ];

      for (const c of demoClients) {
        const now = serverTimestamp();
        batch.set(doc(db, 'clients', c.id), {
          ...c,
          createdAt: now,
          updatedAt: now,
        });
        writes++;
      }
    }

    await batch.commit();
    return writes;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appointments');
  }
}
