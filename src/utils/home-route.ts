import type { Href } from 'expo-router';

import type { KreyaUser } from '@/providers/session-provider';

export function homeRoute(user: KreyaUser): Href {
  if (user.role === 'admin') return '/admin';
  return user.role === 'creator' ? '/creator-dashboard' : '/client-home';
}

let pendingRoute: Href | null = null;

/** Page à rouvrir après la connexion (ex. un visiteur qui veut acheter un produit). */
export function setPendingRoute(route: Href) { pendingRoute = route; }

export function takeRouteAfterLogin(user: KreyaUser): Href {
  const route = pendingRoute ?? homeRoute(user);
  pendingRoute = null;
  return route;
}
