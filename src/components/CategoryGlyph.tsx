import {
  Backpack,
  BookOpen,
  CreditCard,
  CupSoda,
  Headphones,
  KeyRound,
  Laptop,
  Package,
  Smartphone,
  Wallet,
  Watch,
} from 'lucide-react';
import type { ItemCategory } from '../types';

export function CategoryIcon({
  category,
  className = 'w-5 h-5',
}: {
  category: ItemCategory;
  className?: string;
}) {
  switch (category) {
    case 'Phone':
      return <Smartphone className={className} />;
    case 'Wallet':
      return <Wallet className={className} />;
    case 'ID Card':
      return <CreditCard className={className} />;
    case 'Keys':
      return <KeyRound className={className} />;
    case 'Bag':
      return <Backpack className={className} />;
    case 'Laptop':
      return <Laptop className={className} />;
    case 'Earphones':
      return <Headphones className={className} />;
    case 'Book':
      return <BookOpen className={className} />;
    case 'Bottle':
      return <CupSoda className={className} />;
    case 'Watch':
      return <Watch className={className} />;
    default:
      return <Package className={className} />;
  }
}
