# Architecture de paiement Kreya

## Portée

Kreya prépare trois familles de paiement : Mobile Money, carte bancaire et crypto. Les opérateurs disponibles varient selon le pays et doivent être confirmés dans les tableaux de bord marchands avant l’activation production.

La règle importante : l’application mobile ne parle jamais directement à une API qui demande une clé secrète. Elle demande au serveur Kreya de créer un paiement, puis le serveur reçoit le webhook signé du prestataire.

## Parcours business

1. Le client choisit un produit ou une formation payante.
2. `POST /v1/payments/intents` crée une commande et un paiement en attente.
3. En mode `demo`, l’écran de paiement confirme via `POST /v1/payments/demo-confirm`. Ce mode est refusé en production sauf si `PAYMENTS_ALLOW_DEMO=true`, car il donne du contenu sans encaisser.
4. En mode réel, Kreya appelle l’adaptateur configuré et retourne une URL de checkout hébergée.
5. Le prestataire envoie un webhook à `POST /v1/payments/webhooks/:provider`.
6. Le serveur vérifie le webhook, confirme le paiement, débloque le contenu, inscrit l’apprenant au cours si nécessaire, crédite le wallet créateur et enregistre la commission plateforme.

Le contenu n’est jamais débloqué depuis un simple retour navigateur ou une capture d’écran. Seule la confirmation serveur déclenche l’accès.

## Modes de paiement

`PAYMENTS_MODE` contrôle l’activation :

- `demo` : mode par défaut, aucun débit réel.
- `auto` : utilise le provider attaché à la méthode choisie dans `src/data/payment-countries.ts`.
- `paydunya`, `cinetpay`, `flutterwave`, `card_gateway`, `crypto_gateway` : force un provider pour tous les paiements.

Pour l’instant, les vrais providers sont préparés mais doivent être testés avec les identifiants marchands avant déploiement.

## Providers préparés

### PayDunya

Variables :

- `PAYDUNYA_MASTER_KEY`
- `PAYDUNYA_PRIVATE_KEY`
- `PAYDUNYA_PUBLIC_KEY`
- `PAYDUNYA_TOKEN`

Checkout préparé : `https://app.paydunya.com/api/v1/checkout-invoice/create`.

### CinetPay

Variables :

- `CINETPAY_API_KEY`
- `CINETPAY_SITE_ID`

Checkout préparé : `https://api-checkout.cinetpay.com/v2/payment`.

### Flutterwave

Variables :

- `FLUTTERWAVE_SECRET_KEY`
- `FLUTTERWAVE_WEBHOOK_SECRET`

Checkout préparé : `https://api.flutterwave.com/v3/payments`.

### Carte bancaire et crypto

Des passerelles génériques sont prévues pour éviter de figer le choix avant signature contractuelle :

- `CARD_GATEWAY_CHECKOUT_URL`
- `CARD_GATEWAY_SECRET_KEY`
- `CARD_GATEWAY_WEBHOOK_SECRET`
- `CRYPTO_GATEWAY_CHECKOUT_URL`
- `CRYPTO_GATEWAY_SECRET_KEY`
- `CRYPTO_GATEWAY_WEBHOOK_SECRET`

Ces adaptateurs attendent une réponse contenant une URL de paiement (`checkoutUrl`, `paymentUrl`, `link` ou `url`).

## Routes serveur

- `GET /v1/payments` : historique de l’acheteur
- `POST /v1/payments/intents`
- `GET /v1/payments/status/:reference`
- `POST /v1/payments/demo-confirm`
- `POST /v1/payments/webhooks/:provider`
- `GET|POST /v1/cron/release-funds` : en-tête `Authorization: Bearer <CRON_SECRET>`

Le backend recalcule toujours le prix, la devise, le créateur, la commission et le contenu depuis la base. Les montants envoyés par le client sont seulement indicatifs.

## Webhooks

Le webhook démo utilise `DEMO_WEBHOOK_SECRET` avec une signature HMAC SHA-256 dans `X-Kreya-Signature`.

Les webhooks réels sont isolés dans `src/server/payment-providers.ts` :

- Flutterwave : l’en-tête `verif-hash` doit correspondre à `FLUTTERWAVE_WEBHOOK_SECRET`, puis Kreya relit la transaction par l’API Flutterwave.
- CinetPay : la notification n’est pas signée. Elle déclenche seulement une relecture de la transaction par l’API CinetPay.
- PayDunya : le champ `hash` doit correspondre au SHA-512 de `PAYDUNYA_MASTER_KEY`, puis Kreya relit la facture par l’API PayDunya.
- Passerelles carte et crypto : `X-Kreya-Signature` contient le HMAC SHA-256 (hexadécimal) du corps brut. Corps attendu : `reference`, `status`, `amount`, `currency` et, si connu, `fee`.

Un secret absent entraîne un refus `401`, jamais une acceptation. Le statut annoncé par Flutterwave, CinetPay ou PayDunya n’est jamais cru sur parole.

Ces vérifications ont été testées avec des réponses simulées uniquement. Avant production, tester un paiement sandbox de bout en bout avec chaque prestataire.

## Codes promo

Un créateur crée ses codes dans « Codes promo » : une réduction de 1 à 90 %, sur tous ses contenus ou sur un seul, avec une durée et un nombre d’utilisations facultatifs.

- `GET|POST /v1/creator/promo-codes`, `PATCH /v1/creator/promo-codes/:id` (activer ou désactiver).
- `POST /v1/promo-codes/check` : prix réduit affiché avant le paiement.
- `POST /v1/payments/intents` accepte `promoCode`. Le serveur revalide le code et recalcule le prix ; le montant envoyé par l’app est ignoré.

La commission de 12 % et la part du créateur sont calculées sur le prix réduit. Le paiement garde le code, la réduction et le prix d’origine dans `metadata`. Un client utilise un code une seule fois. Un paiement en attente réserve une utilisation pendant une heure, pour ne pas dépasser la limite.

## Remboursements

Un admin rembourse depuis l’écran Paiements. Kreya retire l’accès au contenu et reprend la part du créateur : sur ses ventes en sécurisation, sinon sur son solde, sinon sous forme de dette déduite des prochaines ventes.

Kreya n’envoie pas l’argent : le virement au client se fait dans le tableau de bord du prestataire.

## PostgreSQL et wallet

Après paiement confirmé, le serveur :

- met `payments` et `orders` à jour ;
- crée ou met à jour `purchases` ;
- ajoute `access_grants` ;
- ajoute l’élément dans la bibliothèque produit ou l’inscription cours ;
- crée la commission plateforme ;
- inscrit la part du créateur dans `wallet_entries`, en sécurisation pendant 7 jours, puis retirable.

Le wallet doit rester un journal comptable : les écritures sont ajoutées, jamais réécrites. Les remboursements créent une écriture inverse.

## Checklist avant déploiement réel

- Laisser `PAYMENTS_MODE=demo` tant que les comptes marchands ne sont pas prêts.
- Remplir les variables du provider choisi dans `.env.local` ou dans EAS secrets.
- Configurer `PAYMENTS_PUBLIC_BASE_URL` avec l’URL publique HTTPS.
- Déclarer les URLs webhook dans PayDunya/CinetPay/Flutterwave.
- Faire un test sandbox : checkout → webhook → contenu débloqué → wallet crédité.
- Vérifier les frais provider et la commission plateforme.
- Renseigner les secrets webhook et `CRON_SECRET`, puis planifier l’appel quotidien à `/v1/cron/release-funds`.
- Ne jamais exposer les clés dans `EXPO_PUBLIC_*`.
