import { formatMoney } from '@/data/payment-countries';

export type Product = {
  id: string;
  title: string;
  creator: string;
  category: string;
  price: number;
  currency?: string;
  rating: number;
  students: number;
  accent: string;
  softAccent: string;
  emoji: string;
  description: string;
  coverUri?: string | null;
};

export const products: Product[] = [
  {
    id: 'business-mobile',
    title: 'Lance ton business depuis ton téléphone',
    creator: 'Aïcha Digital',
    category: 'Business',
    price: 12500,
    rating: 4.9,
    students: 326,
    accent: '#164C3A',
    softAccent: '#DDEEE6',
    emoji: '📱',
    description:
      'Une méthode claire pour choisir ton offre, trouver tes premiers clients et vendre avec les outils que tu as déjà.',
  },
  {
    id: 'design-canva',
    title: 'Canva : 50 templates qui vendent',
    creator: 'Moussa Créatif',
    category: 'Design',
    price: 7500,
    rating: 4.8,
    students: 184,
    accent: '#3976C4',
    softAccent: '#E5EFFB',
    emoji: '✦',
    description:
      'Des modèles prêts à personnaliser pour tes réseaux sociaux, tes promotions et tes pages de vente.',
  },
  {
    id: 'ia-pratique',
    title: 'L’IA pratique pour gagner 2h par jour',
    creator: 'Nadia Tech',
    category: 'Intelligence artificielle',
    price: 18000,
    rating: 4.7,
    students: 91,
    accent: '#8C4B84',
    softAccent: '#F2E5F0',
    emoji: '◈',
    description:
      'Apprends à automatiser les tâches répétitives et à produire de meilleurs contenus sans jargon technique.',
  },
];

export function formatPrice(price: number, currency = 'XOF') {
  return price === 0 ? 'Gratuit' : formatMoney(price, currency);
}
