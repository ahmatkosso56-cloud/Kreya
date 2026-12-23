export const productCategories = [
  { id: 'business', label: 'Business' },
  { id: 'ia', label: 'Intelligence artificielle' },
  { id: 'informatique', label: 'Informatique' },
  { id: 'design', label: 'Design' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'langues', label: 'Langues' },
  { id: 'productivite', label: 'Productivité' },
  { id: 'finance', label: 'Finance' },
  { id: 'developpement-personnel', label: 'Développement personnel' },
  { id: 'entrepreneuriat', label: 'Entrepreneuriat' },
] as const;

export type ProductCategoryId = (typeof productCategories)[number]['id'];
export function categoryLabel(id: string) { return productCategories.find((item) => item.id === id)?.label ?? 'Autre'; }
