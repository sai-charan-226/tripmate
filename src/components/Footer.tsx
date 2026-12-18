import { Link } from 'react-router-dom';
import { useTripContext } from '../context/TripContext.tsx';
import { TransportFleetStrip, TransportLogoMark } from './TransportLogo.tsx';

export function Footer() {
  const { setShowIntro } = useTripContext();

  return (
    <footer className="border-t border-slate-200/80 bg-white/90">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-center">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 font-display text-base font-bold text-slate-900"
            >
              <TransportLogoMark size="sm" />
              <span>TripMate AI</span>
            </Link>
            <p className="mt-2 max-w-md text-sm text-slate-600">
              Your Smart AI Travel Companion. Multi-agent itinerary design, transparent INR budget forecasting, and verified travel research.
            </p>
            <div className="mt-3">
              <TransportFleetStrip />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600">
            <Link to="/explore" className="hover:text-slate-900">
              Explore
            </Link>
            <Link to="/planner" className="hover:text-slate-900">
              AI Planner
            </Link>
            <Link to="/budget" className="hover:text-slate-900">
              Budget Analytics
            </Link>
            <Link to="/saved" className="hover:text-slate-900">
              Saved Trips
            </Link>
            <Link to="/about" className="hover:text-slate-900">
              About
            </Link>
            <button
              type="button"
              onClick={() => setShowIntro(true)}
              className="text-blue-700 hover:underline"
            >
              Replay Opening Animation
            </button>
          </div>
        </div>

        <div className="mt-8 flex flex-col justify-between gap-3 border-t border-slate-200/70 pt-6 text-xs text-slate-500 sm:flex-row">
          <span>
            © {new Date().getFullYear()} TripMate AI. Estimates and research recommendations should be verified prior to booking.
          </span>
          <span>Multi-Agent Travel Planning Platform</span>
        </div>
      </div>
    </footer>
  );
}
