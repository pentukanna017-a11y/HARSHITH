import type { AgentName, CampusZone, ItemCategory } from '../types';

export function getCategoryNameColor(category: ItemCategory): string {
  switch (category) {
    case 'Phone':
      return 'text-blue-700 dark:text-blue-300';
    case 'Wallet':
      return 'text-amber-700 dark:text-amber-300';
    case 'ID Card':
      return 'text-cyan-700 dark:text-cyan-300';
    case 'Keys':
      return 'text-orange-700 dark:text-orange-300';
    case 'Bag':
      return 'text-violet-700 dark:text-violet-300';
    case 'Laptop':
      return 'text-indigo-700 dark:text-indigo-300';
    case 'Earphones':
      return 'text-sky-700 dark:text-sky-300';
    case 'Book':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'Bottle':
      return 'text-teal-700 dark:text-teal-300';
    case 'Watch':
      return 'text-rose-700 dark:text-rose-300';
    case 'Other':
    default:
      return 'text-fuchsia-700 dark:text-fuchsia-300';
  }
}

export function getZoneNameColor(zone: CampusZone): string {
  switch (zone) {
    case 'Library':
      return 'text-blue-700 dark:text-blue-300';
    case 'Main Gate':
      return 'text-indigo-700 dark:text-indigo-300';
    case 'Cafeteria':
      return 'text-amber-700 dark:text-amber-300';
    case 'Auditorium':
      return 'text-rose-700 dark:text-rose-300';
    case 'Sports Ground':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'Hostel Block':
      return 'text-violet-700 dark:text-violet-300';
    case 'Lab Building':
      return 'text-cyan-700 dark:text-cyan-300';
    case 'Parking Lot':
    default:
      return 'text-teal-700 dark:text-teal-300';
  }
}

export function getAgentNameColor(agent: AgentName): string {
  switch (agent) {
    case 'Intake agent':
      return 'text-sky-300';
    case 'Vision agent':
      return 'text-violet-300';
    case 'Matching agent':
      return 'text-cyan-300';
    case 'Verification agent':
      return 'text-amber-300';
    case 'Notification agent':
      return 'text-rose-300';
    case 'Recovery agent':
      return 'text-indigo-300';
    case 'Reward agent':
    default:
      return 'text-emerald-300';
  }
}

const PERSON_NAME_PALETTE = [
  'text-amber-600 dark:text-amber-400',
  'text-sky-600 dark:text-sky-400',
  'text-orange-600 dark:text-orange-400',
  'text-indigo-700 dark:text-indigo-400',
  'text-emerald-700 dark:text-emerald-400',
  'text-violet-700 dark:text-violet-400',
  'text-cyan-700 dark:text-cyan-400',
  'text-rose-700 dark:text-rose-400',
];

export function getPersonNameColor(index: number): string {
  return PERSON_NAME_PALETTE[index % PERSON_NAME_PALETTE.length];
}
