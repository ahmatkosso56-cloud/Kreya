# Emails transactionnels Kreya

## Objectif

Les emails Kreya sont centralisés dans `src/server/email-service.ts`. L’app mobile ne reçoit jamais de clé email : seuls les endpoints serveur Expo envoient les emails.

## Modes

`EMAIL_PROVIDER` contrôle l’envoi :

- `demo` : mode local par défaut. Aucun email réel n’est envoyé, le serveur log seulement le destinataire et le sujet.
- `disabled` : désactive complètement les emails.
- `resend` : envoi via Resend HTTP API avec `RESEND_API_KEY`.
- `generic_http` : envoi vers un provider HTTP compatible avec `EMAIL_HTTP_ENDPOINT` et optionnellement `EMAIL_HTTP_API_KEY`.

## Variables

- `EMAIL_PROVIDER`
- `EMAIL_FROM`
- `EMAIL_REPLY_TO`
- `EMAIL_PUBLIC_BASE_URL`
- `RESEND_API_KEY`
- `EMAIL_HTTP_ENDPOINT`
- `EMAIL_HTTP_API_KEY`

`EMAIL_PUBLIC_BASE_URL` doit pointer vers l’URL publique de l’app/API en production pour générer les liens de vérification email et mot de passe oublié.

Les liens envoyés ouvrent `/verify-email?token=…` et `/reset-password?token=…` sur cette URL.

## Emails branchés

- vérification email après inscription ;
- renvoi de vérification email ;
- mot de passe oublié ;
- confirmation d’achat client ;
- notification de vente au créateur ;
- demande de retrait reçue ;
- notification admin pour nouvelle demande de retrait ;
- retrait approuvé, refusé ou payé.

## Sécurité

- Les tokens ne sont jamais stockés en clair : seuls les hashes sont sauvegardés.
- En production, les tokens ne doivent pas être renvoyés dans les réponses API.
- Un échec email ne doit pas annuler un paiement ou un retrait déjà validé.
- Ne jamais mettre `RESEND_API_KEY` ou une clé provider dans `EXPO_PUBLIC_*`.
