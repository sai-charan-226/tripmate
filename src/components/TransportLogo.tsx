import { motion } from 'motion/react';
import { Bus, Car, Plane, Ship, TrainFront } from 'lucide-react';

interface TransportLogoMarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<TransportLogoMarkProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
  xl: 'h-20 w-20 rounded-3xl',
};

/**
 * Custom multi-vehicle vector emblem combining Air (Plane), Rail (Train),
 * Road (Car/Coach), and Water (Ship) silhouettes in a unified transit crest.
 */
export function TransportLogoMark({
  size = 'md',
  animated = false,
  className = '',
}: TransportLogoMarkProps) {
  return (
    <motion.span
      initial={animated ? { scale: 0.8, rotate: -6, opacity: 0 } : false}
      animate={animated ? { scale: 1, rotate: 0, opacity: 1 } : false}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-sm shadow-blue-600/25 ${SIZE_CLASSES[size]} ${className}`}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-[82%] w-[82%]"
        aria-hidden="true"
      >
        {/* Subtle cross-route guide lines */}
        <path
          d="M6 24H42M24 6V42"
          stroke="white"
          strokeOpacity="0.22"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Top-left: Airplane */}
        <motion.path
          d="M19.5 9.5L15 13.2L10.5 11.8L9.2 13L12.8 15.2L11.4 17.8L9 17.5L8 18.6L11.2 19.8L12.4 22.8L13.5 21.8L13.2 19.4L15.8 18L18 21.6L19.2 20.3L17.8 15.8L21.5 11.4C22.1 10.7 22 9.7 21.3 9.2C20.7 8.8 20 8.9 19.5 9.5Z"
          fill="white"
          initial={animated ? { x: -4, y: 4, opacity: 0 } : false}
          animate={animated ? { x: 0, y: 0, opacity: 1 } : false}
          transition={{ duration: 0.45, delay: 0.12 }}
        />

        {/* Top-right: High-Speed Train */}
        <motion.g
          initial={animated ? { x: 4, opacity: 0 } : false}
          animate={animated ? { x: 0, opacity: 1 } : false}
          transition={{ duration: 0.45, delay: 0.2 }}
        >
          <rect
            x="27.5"
            y="8.5"
            width="11"
            height="11.5"
            rx="3.2"
            stroke="white"
            strokeWidth="1.7"
          />
          <path
            d="M28.2 14.5H37.8M30.3 17.2H31.2M34.8 17.2H35.7M29.5 20.2L27.5 22.4M36.5 20.2L38.5 22.4"
            stroke="white"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </motion.g>

        {/* Bottom-left: Car / Coach */}
        <motion.g
          initial={animated ? { x: -4, opacity: 0 } : false}
          animate={animated ? { x: 0, opacity: 1 } : false}
          transition={{ duration: 0.45, delay: 0.28 }}
        >
          <path
            d="M8.5 34.5L10.3 30.2C10.6 29.4 11.4 28.9 12.2 28.9H18.8C19.6 28.9 20.4 29.4 20.7 30.2L22.5 34.5V38.2C22.5 38.8 22 39.2 21.4 39.2H20.3C19.7 39.2 19.2 38.8 19.2 38.2V37.2H11.8V38.2C11.8 38.8 11.3 39.2 10.7 39.2H9.6C9 39.2 8.5 38.8 8.5 38.2V34.5Z"
            stroke="white"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <circle cx="11.5" cy="34.8" r="1.1" fill="#93C5FD" />
          <circle cx="19.5" cy="34.8" r="1.1" fill="#93C5FD" />
        </motion.g>

        {/* Bottom-right: Ferry / Ship */}
        <motion.g
          initial={animated ? { y: 4, opacity: 0 } : false}
          animate={animated ? { y: 0, opacity: 1 } : false}
          transition={{ duration: 0.45, delay: 0.36 }}
        >
          <path
            d="M29.5 31.8V28.4C29.5 27.9 29.9 27.5 30.4 27.5H35.6C36.1 27.5 36.5 27.9 36.5 28.4V31.8M26.8 33.2L33 30.8L39.2 33.2L37.5 37.8H28.5L26.8 33.2Z"
            stroke="white"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M26.5 40.2C28.2 39.2 29.8 39.2 31.3 40.2C32.8 41.2 34.4 41.2 36 40.2C37.2 39.4 38.4 39.4 39.5 40.2"
            stroke="#BAE6FD"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </motion.g>
      </svg>
    </motion.span>
  );
}

interface TransportFleetStripProps {
  dark?: boolean;
  animated?: boolean;
}

const FLEET_MODES = [
  { label: 'Flights', Icon: Plane, color: 'text-sky-400' },
  { label: 'Trains', Icon: TrainFront, color: 'text-blue-400' },
  { label: 'Buses', Icon: Bus, color: 'text-violet-400' },
  { label: 'Cars', Icon: Car, color: 'text-indigo-400' },
  { label: 'Ferries', Icon: Ship, color: 'text-cyan-400' },
];

export function TransportFleetStrip({
  dark = false,
  animated = false,
}: TransportFleetStripProps) {
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-3 text-xs ${
        dark ? 'text-slate-200' : 'text-slate-600'
      }`}
    >
      {FLEET_MODES.map(({ label, Icon, color }, idx) => (
        <motion.span
          key={label}
          initial={animated ? { opacity: 0, y: 8 } : false}
          animate={animated ? { opacity: 1, y: 0 } : false}
          transition={{ duration: 0.35, delay: 0.35 + idx * 0.08 }}
          className="inline-flex items-center gap-1.5"
        >
          <Icon className={`h-3.5 w-3.5 ${dark ? color : 'text-blue-600'}`} />
          <span>{label}</span>
          {idx < FLEET_MODES.length - 1 && (
            <span
              className={`ml-1.5 ${dark ? 'text-white/25' : 'text-slate-300'}`}
              aria-hidden="true"
            >
              ·
            </span>
          )}
        </motion.span>
      ))}
    </div>
  );
}
