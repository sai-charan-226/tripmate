import { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bus, Car, Plane, Ship, TrainFront } from 'lucide-react';
import { useTripContext } from '../context/TripContext.tsx';
import { TransportFleetStrip, TransportLogoMark } from './TransportLogo.tsx';

const INTRO_STORAGE_KEY = 'tripmate_intro_seen_v2';

export function OpeningGraphic() {
  const { showIntro, setShowIntro } = useTripContext();

  const dismiss = () => {
    try {
      sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // Ignore storage failure
    }
    setShowIntro(false);
  };

  useEffect(() => {
    if (!showIntro) return;
    const timer = setTimeout(() => {
      dismiss();
    }, 3000);
    return () => clearTimeout(timer);
  }, [showIntro]);

  return (
    <AnimatePresence>
      {showIntro && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            scale: 1.02,
            transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
          }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-violet-950 text-white"
          aria-label="TripMate AI opening animation"
        >
          {/* Ambient radial glow */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(59,130,246,0.22),transparent_60%)]" />

          {/* Animated multi-corridor orbital & transit paths */}
          <svg
            viewBox="0 0 900 520"
            className="pointer-events-none absolute h-full w-full max-w-6xl opacity-65"
            fill="none"
          >
            {/* Outer orbital ring */}
            <motion.circle
              cx="450"
              cy="260"
              r="185"
              stroke="url(#orbitGrad1)"
              strokeWidth="1.2"
              strokeDasharray="6 7"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 0.65, rotate: 20 }}
              transition={{ duration: 2.2, ease: 'easeOut' }}
            />
            <motion.circle
              cx="450"
              cy="260"
              r="245"
              stroke="url(#orbitGrad2)"
              strokeWidth="1"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 0.35 }}
              transition={{ duration: 1.5, ease: 'easeOut', delay: 0.1 }}
            />

            {/* Airway curved arc */}
            <motion.path
              d="M 70 165 Q 450 30 830 140"
              stroke="url(#airGrad)"
              strokeWidth="2"
              strokeDasharray="5 5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
            />

            {/* Rail track line */}
            <motion.path
              d="M 60 285 L 840 285"
              stroke="url(#railGrad)"
              strokeWidth="1.5"
              strokeDasharray="10 6"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 0.55 }}
              transition={{ duration: 1.3, delay: 0.15 }}
            />

            {/* Highway & Sea wave */}
            <motion.path
              d="M 80 390 Q 300 350 450 385 T 820 375"
              stroke="url(#seaGrad)"
              strokeWidth="1.8"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 0.6 }}
              transition={{ duration: 1.5, delay: 0.2 }}
            />

            <defs>
              <linearGradient id="orbitGrad1" x1="0" y1="0" x2="900" y2="520">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="100%" stopColor="#A78BFA" />
              </linearGradient>
              <linearGradient id="orbitGrad2" x1="900" y1="0" x2="0" y2="520">
                <stop offset="0%" stopColor="#93C5FD" />
                <stop offset="100%" stopColor="#C4B5FD" />
              </linearGradient>
              <linearGradient id="airGrad" x1="70" y1="165" x2="830" y2="140">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#C084FC" />
              </linearGradient>
              <linearGradient id="railGrad" x1="60" y1="285" x2="840" y2="285">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="100%" stopColor="#818CF8" />
              </linearGradient>
              <linearGradient id="seaGrad" x1="80" y1="390" x2="820" y2="375">
                <stop offset="0%" stopColor="#22D3EE" />
                <stop offset="100%" stopColor="#818CF8" />
              </linearGradient>
            </defs>
          </svg>

          {/* Animated Gliding Vehicles Layer */}
          <div className="pointer-events-none absolute inset-0 mx-auto max-w-5xl">
            {/* Plane gliding across upper sky arc */}
            <motion.div
              initial={{ x: '-12vw', y: '22vh', opacity: 0, rotate: -12 }}
              animate={{ x: '84vw', y: '12vh', opacity: [0, 1, 1, 0], rotate: 6 }}
              transition={{ duration: 2.6, ease: [0.22, 1, 0.36, 1] }}
              className="absolute left-0 top-0 flex items-center gap-2 text-sky-300"
            >
              <div className="h-0.5 w-14 bg-gradient-to-r from-transparent to-sky-300/80" />
              <Plane className="h-7 w-7 drop-shadow-[0_0_12px_rgba(56,189,248,0.65)]" />
            </motion.div>

            {/* Train gliding across middle rail line */}
            <motion.div
              initial={{ x: '-10vw', opacity: 0 }}
              animate={{ x: '82vw', opacity: [0, 0.95, 0.95, 0] }}
              transition={{ duration: 2.4, delay: 0.25, ease: 'easeInOut' }}
              className="absolute left-0 top-[52%] flex items-center gap-1.5 text-blue-300"
            >
              <div className="h-0.5 w-10 bg-gradient-to-r from-transparent to-blue-400/70" />
              <TrainFront className="h-6 w-6 drop-shadow-[0_0_10px_rgba(96,165,250,0.55)]" />
            </motion.div>

            {/* Bus & Car cruising from right to left along highway */}
            <motion.div
              initial={{ x: '92vw', opacity: 0 }}
              animate={{ x: '6vw', opacity: [0, 0.95, 0.95, 0] }}
              transition={{ duration: 2.5, delay: 0.35, ease: 'easeInOut' }}
              className="absolute left-0 top-[68%] flex items-center gap-4 text-violet-300"
            >
              <Car className="h-5 w-5" />
              <Bus className="h-6 w-6" />
            </motion.div>

            {/* Ship sailing along bottom sea corridor */}
            <motion.div
              initial={{ x: '10vw', opacity: 0, y: 4 }}
              animate={{
                x: '76vw',
                opacity: [0, 0.9, 0.9, 0],
                y: [4, -3, 3, -2],
              }}
              transition={{ duration: 2.7, delay: 0.2, ease: 'easeInOut' }}
              className="absolute left-0 bottom-[16%] text-cyan-300"
            >
              <Ship className="h-6 w-6 drop-shadow-[0_0_10px_rgba(34,211,238,0.5)]" />
            </motion.div>
          </div>

          {/* Center Hero Brand Lockup */}
          <div className="relative z-10 flex flex-col items-center px-6 text-center">
            <TransportLogoMark size="xl" animated className="mb-6" />

            <motion.h1
              initial={{ y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.55, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="font-display text-4xl font-bold tracking-tight sm:text-6xl"
            >
              TripMate AI
            </motion.h1>

            <motion.p
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.32 }}
              className="mt-3 max-w-lg text-sm text-blue-100/85 sm:text-base"
            >
              Your Smart AI Travel Companion — orchestrating flights, rail, intercity buses, ferries, stays, and INR budgets.
            </motion.p>

            <div className="mt-5">
              <TransportFleetStrip dark animated />
            </div>

            {/* Subtle loading progress bar */}
            <div className="mt-7 h-1 w-48 overflow-hidden rounded-full bg-white/15">
              <motion.div
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: 2.85, ease: 'linear' }}
                className="h-full bg-gradient-to-r from-sky-400 via-blue-400 to-violet-400"
              />
            </div>

            <motion.button
              type="button"
              onClick={dismiss}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.45 }}
              className="mt-6 rounded-xl border border-white/25 bg-white/10 px-5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              Enter Workspace
            </motion.button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
