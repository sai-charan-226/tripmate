import type { TravelStyle } from '../types/travel.ts';

export interface DestinationPreset {
  id: string;
  name: string;
  region: string;
  image?: string;
  accentGradient: string;
  typicalDays: number;
  typicalBudgetInr: number;
  bestSeason: string;
  style: TravelStyle;
  summary: string;
  highlights: string[];
  samplePrompt: string;
}

export const HERO_PANORAMA_IMAGE =
  '/src/assets/images/hero_travel_panorama_1797308581859.jpg';

export const POPULAR_DESTINATIONS: DestinationPreset[] = [
  {
    id: 'goa',
    name: 'Goa',
    region: 'West Coast, India',
    image: '/src/assets/images/dest_goa_beaches_1797308580344.jpg',
    accentGradient: 'from-blue-600 to-indigo-600',
    typicalDays: 5,
    typicalBudgetInr: 25000,
    bestSeason: 'Nov – Mar',
    style: 'Relaxation',
    summary:
      'Golden coastlines, Portuguese heritage quarters, spice plantations, and vibrant coastal seafood.',
    highlights: ['Palolem & Vagator Beaches', 'Fontainhas Latin Quarter', 'Dudhsagar Spice Trail'],
    samplePrompt:
      'Plan a 5-day trip from Vijayawada to Goa for 2 people within ₹25,000. I enjoy beaches, sightseeing, adventure, and local food.',
  },
  {
    id: 'kerala',
    name: 'Kerala Backwaters',
    region: 'Alleppey & Munnar, India',
    image: '/src/assets/images/dest_kerala_backwaters_1797308581599.jpg',
    accentGradient: 'from-sky-600 to-violet-600',
    typicalDays: 5,
    typicalBudgetInr: 32000,
    bestSeason: 'Oct – Feb',
    style: 'Family',
    summary:
      'Emerald backwater lagoons, misty Western Ghats tea estates, and traditional spice kitchens.',
    highlights: ['Alleppey Houseboat Cruise', 'Munnar Tea Hills', 'Fort Kochi Walk'],
    samplePrompt:
      'Plan a 5-day family trip from Bengaluru to Kochi and Alleppey for 4 people within ₹45,000 focusing on backwaters, nature, and local cuisine.',
  },
  {
    id: 'jaipur',
    name: 'Jaipur',
    region: 'Rajasthan, India',
    image: '/src/assets/images/dest_jaipur_palace_1797308582455.jpg',
    accentGradient: 'from-indigo-600 to-purple-600',
    typicalDays: 4,
    typicalBudgetInr: 22000,
    bestSeason: 'Oct – Mar',
    style: 'Cultural',
    summary:
      'Pink sandstone forts, royal observatories, bustling Johari bazaars, and authentic Rajasthani thalis.',
    highlights: ['Amber Fort Sunrise', 'Hawa Mahal & City Palace', 'Johari Bazaar Food Walk'],
    samplePrompt:
      'Plan a 4-day cultural trip from Delhi to Jaipur for 2 people within ₹22,000 with heritage forts, photography, and street food.',
  },
  {
    id: 'manali',
    name: 'Manali & Solang',
    region: 'Himachal Pradesh, India',
    image: '/src/assets/images/dest_manali_himalayas_1797308581391.jpg',
    accentGradient: 'from-blue-700 to-cyan-600',
    typicalDays: 5,
    typicalBudgetInr: 28000,
    bestSeason: 'Mar – Jun / Dec',
    style: 'Adventure',
    summary:
      'Pine-lined Himalayan valleys, Atal Tunnel mountain passes, river cafés, and alpine trekking trails.',
    highlights: ['Solang Valley Adventure', 'Old Manali Cafés', 'Atal Tunnel & Sissu'],
    samplePrompt:
      'Plan a 5-day adventure trip from Delhi to Manali for 2 people within ₹28,000 with mountain treks, local cafés, and sightseeing.',
  },
  {
    id: 'bali',
    name: 'Bali Coast',
    region: 'Ubud & Nusa Penida, Indonesia',
    image: '/src/assets/images/dest_bali_coast_1797308581973.jpg',
    accentGradient: 'from-violet-600 to-blue-600',
    typicalDays: 6,
    typicalBudgetInr: 85000,
    bestSeason: 'Apr – Oct',
    style: 'Luxury',
    summary:
      'Terraced emerald rice fields, dramatic limestone sea cliffs, temple sunsets, and serene wellness retreats.',
    highlights: ['Nusa Penida Cliff Cove', 'Ubud Rice Terraces', 'Uluwatu Sunset'],
    samplePrompt:
      'Plan a 6-day relaxation and sightseeing trip from Mumbai to Bali for 2 people within ₹85,000 with beaches, temples, and cliffside sunsets.',
  },
  {
    id: 'andaman',
    name: 'Andaman Islands',
    region: 'Port Blair & Havelock, India',
    accentGradient: 'from-blue-600 to-violet-700',
    typicalDays: 5,
    typicalBudgetInr: 48000,
    bestSeason: 'Nov – Apr',
    style: 'Budget',
    summary:
      'Coral reef snorkelling, turquoise lagoons at Radhanagar Beach, and historic island landmarks.',
    highlights: ['Radhanagar Beach', 'Elephant Beach Snorkelling', 'Cellular Jail Light Show'],
    samplePrompt:
      'Plan a 5-day trip from Chennai to Andaman Islands for 2 people within ₹48,000 with beaches, snorkelling, and island ferries.',
  },
];
