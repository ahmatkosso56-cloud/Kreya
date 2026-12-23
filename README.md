# Kreya

Kreya est une plateforme mobile-first pour créateurs africains : produits digitaux, formations, communautés, paiements, wallet créateur, retraits et administration plateforme.

## Démarrage local

```bash
npm install
cp .env.example .env.local
npm run db:migrate
npm run web
```

`npm run db:migrate` est aussi à relancer après chaque mise à jour qui ajoute un fichier dans `database/migrations`.

### Essayer sans base ni clés

```bash
npm run dev:local
```

Lance l’app et l’API sur une base PostgreSQL en mémoire, avec des données de démonstration. Rien n’est conservé après l’arrêt. Les clés sont fictives : la vraie base n’est pas touchée, mais l’envoi de fichiers ne marche pas. Mot de passe des comptes : `Kreya-demo-2026`.

| Compte | Rôle |
| --- | --- |
| `mariam@kreya.test` | Apprenante |
| `aicha@kreya.test` | Créatrice |
| `fatou@kreya.test` | Seconde créatrice (communauté publique, live en cours) |
| `admin@kreya.test` | Admin |

Ne jamais commiter `.env.local`.

## Scripts utiles

```bash
npm run web
npm run android
npm run ios
npm run db:migrate
npm run lint
npm run typecheck
npm run test:api        # tous les scénarios API, sur une base en mémoire
npm run wallet:release  # rend retirables les ventes de plus de 7 jours
```

Les ventes deviennent aussi retirables quand le créateur ouvre son wallet. En production, planifier un appel quotidien à `POST /v1/cron/release-funds` avec l’en-tête `Authorization: Bearer <CRON_SECRET>`, et un appel toutes les 15 minutes à `POST /v1/cron/live-reminders` (rappel une heure avant chaque live), avec le même en-tête.

## Documents techniques

- `docs/payment-architecture.md`
- `docs/cloud-storage.md`
- `docs/email-architecture.md`
- `docs/ai-assistant.md`
- `docs/courses-and-creator-tools.md`
- `docs/lives-and-communities.md`

## Variables importantes

- `DATABASE_URL`
- `AUTH_JWT_SECRET`
- `WALLET_ENCRYPTION_KEY`
- `ADMIN_EMAILS`
- `CRON_SECRET`
- `EXPO_PUBLIC_APP_URL` (liens partagés)
- `ANTHROPIC_API_KEY` (assistant IA)
- `PAYMENTS_MODE` et `PAYMENTS_ALLOW_DEMO`
- `EMAIL_PROVIDER`
- `R2_*`

Garder `PAYMENTS_MODE=demo` et `EMAIL_PROVIDER=demo` tant que les providers réels n’ont pas été testés.

## Avant la publication sur les stores

- Les textes de [src/constants/legal.ts](src/constants/legal.ts) (conditions et confidentialité) sont une base : compléter l’identité de la société et l’adresse de contact, puis les faire relire par un juriste.
- La suppression de compte se trouve dans « Sécurité du compte », comme l’exigent Google Play et l’App Store. Indiquer ce chemin dans les fiches des stores.
