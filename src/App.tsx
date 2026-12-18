import { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Footer } from './components/Footer.tsx';
import { Navbar } from './components/Navbar.tsx';
import { OpeningGraphic } from './components/OpeningGraphic.tsx';
import { TravelChatbot } from './components/TravelChatbot.tsx';
import { TripProvider } from './context/TripContext.tsx';
import { GOOGLE_MAPS_API_KEY, HAS_GOOGLE_MAPS_KEY } from './lib/googleMaps.ts';
import { AboutPage } from './pages/AboutPage.tsx';
import { BudgetDashboardPage } from './pages/BudgetDashboardPage.tsx';
import { ExplorePage } from './pages/ExplorePage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { PlannerPage } from './pages/PlannerPage.tsx';
import { PlanningDashboardPage } from './pages/PlanningDashboardPage.tsx';
import { SavedTripsPage } from './pages/SavedTripsPage.tsx';
import { TripResultsPage } from './pages/TripResultsPage.tsx';

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const appShell = (
    <BrowserRouter>
      <TripProvider>
        <div className="flex min-h-screen flex-col text-slate-900">
          {mapsQuotaExceeded && (
            <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}
          <OpeningGraphic />
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/planner" element={<PlannerPage />} />
              <Route path="/planning/:threadId" element={<PlanningDashboardPage />} />
              <Route path="/trip/:threadId" element={<TripResultsPage />} />
              <Route path="/budget" element={<BudgetDashboardPage />} />
              <Route path="/budget/:threadId" element={<BudgetDashboardPage />} />
              <Route path="/saved" element={<SavedTripsPage />} />
              <Route path="/about" element={<AboutPage />} />
            </Routes>
          </main>
          <Footer />
          <TravelChatbot />
        </div>
      </TripProvider>
    </BrowserRouter>
  );

  if (!HAS_GOOGLE_MAPS_KEY) {
    return appShell;
  }

  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN">
      {appShell}
    </APIProvider>
  );
}
