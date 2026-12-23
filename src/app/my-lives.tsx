import { Redirect, type Href } from 'expo-router';

/** Lien des e-mails d’achat : l’agenda ouvert sur mes inscriptions. */
export default function MyLivesScreen() {
  return <Redirect href={'/lives?tab=registered' as Href} />;
}
