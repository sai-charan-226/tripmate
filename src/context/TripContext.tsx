import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  deleteSavedTrip,
  fetchSavedTrips,
  upsertLocalTrip,
} from '../services/api.ts';
import type { TravelPlanRecord, TripInputRequest } from '../types/travel.ts';

interface TripContextValue {
  savedTrips: TravelPlanRecord[];
  activeTrip: TravelPlanRecord | null;
  setActiveTrip: (trip: TravelPlanRecord | null) => void;
  refreshTrips: () => Promise<void>;
  registerTrip: (trip: TravelPlanRecord) => void;
  removeTrip: (threadId: string) => Promise<void>;
  prefillInput: Partial<TripInputRequest> | null;
  setPrefillInput: (input: Partial<TripInputRequest> | null) => void;
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  showIntro: boolean;
  setShowIntro: (show: boolean) => void;
}

const TripContext = createContext<TripContextValue | undefined>(undefined);

export function TripProvider({ children }: { children: React.ReactNode }) {
  const [savedTrips, setSavedTrips] = useState<TravelPlanRecord[]>([]);
  const [activeTrip, setActiveTrip] = useState<TravelPlanRecord | null>(null);
  const [prefillInput, setPrefillInput] =
    useState<Partial<TripInputRequest> | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [showIntro, setShowIntro] = useState(() => {
    try {
      return sessionStorage.getItem('tripmate_intro_seen_v2') !== '1';
    } catch {
      return true;
    }
  });

  const refreshTrips = useCallback(async () => {
    const trips = await fetchSavedTrips();
    setSavedTrips(trips);
  }, []);

  useEffect(() => {
    void refreshTrips();
  }, [refreshTrips]);

  const registerTrip = useCallback((trip: TravelPlanRecord) => {
    upsertLocalTrip(trip);
    setActiveTrip(trip);
    setSavedTrips((prev) => [
      trip,
      ...prev.filter((t) => t.threadId !== trip.threadId),
    ]);
  }, []);

  const removeTrip = useCallback(
    async (threadId: string) => {
      await deleteSavedTrip(threadId);
      setSavedTrips((prev) => prev.filter((t) => t.threadId !== threadId));
      if (activeTrip?.threadId === threadId) {
        setActiveTrip(null);
      }
    },
    [activeTrip],
  );

  return (
    <TripContext.Provider
      value={{
        savedTrips,
        activeTrip,
        setActiveTrip,
        refreshTrips,
        registerTrip,
        removeTrip,
        prefillInput,
        setPrefillInput,
        chatOpen,
        setChatOpen,
        showIntro,
        setShowIntro,
      }}
    >
      {children}
    </TripContext.Provider>
  );
}

export function useTripContext(): TripContextValue {
  const ctx = useContext(TripContext);
  if (!ctx) {
    throw new Error('useTripContext must be used inside TripProvider');
  }
  return ctx;
}
