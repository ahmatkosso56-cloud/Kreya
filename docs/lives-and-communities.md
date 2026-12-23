# Lives et communautés

## Lives

Un créateur programme un live depuis « Mes lives » ou depuis l’onglet Agenda d’une de ses communautés.

- **Accès** : gratuit par défaut ; « faire payer la place » est une option ; ouvert à tous ou réservé aux membres d’une de ses communautés ; nombre de places facultatif.
- **Salle** : par défaut, une salle Jitsi Meet est créée (`https://meet.jit.si/Kreya-<identifiant aléatoire>`). Le créateur peut aussi coller un lien `https` (Zoom, Google Meet…). meet.jit.si peut demander à l’animateur de se connecter (Google, GitHub…) pour ouvrir la salle : il doit la tester avant.
- **Lien** : il n’est donné qu’aux inscrits, 15 minutes avant le début (60 pour l’animateur), et jusqu’à 30 minutes après la fin prévue.
- **Paiement** : un live payant passe par le même paiement que les produits (`itemType: 'live'`). La part du créateur devient retirable 3 jours après la fin du live, pas 7 jours après l’achat. Les codes promo ne s’appliquent pas aux lives.
- **Notifications** : annonce aux membres de la communauté, confirmation d’inscription, rappel moins d’une heure avant, changement d’horaire, annulation, replay disponible.
- **Replay** : après le début, le créateur peut ajouter un lien de replay ; les inscrits sont prévenus.
- **Annulation** : un live payant annulé n’est pas remboursé automatiquement. L’admin rembourse chaque paiement depuis « Paiements » (ce qui retire aussi la place), et renvoie l’argent chez le prestataire.

### Rappels

`POST /v1/cron/live-reminders`, avec `Authorization: Bearer <CRON_SECRET>`, à appeler toutes les 15 minutes. Chaque live reçoit un seul rappel.

### Routes

| Route | Rôle |
| --- | --- |
| `GET /v1/lives` | Agenda public ; `?scope=registered` pour mes inscriptions (connexion requise) |
| `GET /v1/lives/:id` | Détail d’un live ; le lien de la salle n’apparaît que pour les inscrits, à l’heure |
| `POST` / `DELETE /v1/lives/:id/registration` | S’inscrire à un live gratuit / libérer sa place |
| `GET` / `POST /v1/creator/lives` | Lives du créateur / programmer un live |
| `GET` / `PUT` / `PATCH /v1/creator/lives/:id` | Détail avec inscrits / modifier / `{ action: 'cancel' }` ou `{ action: 'replay', replayUrl }` |
| `GET /v1/groups/:id/lives` | Agenda d’une communauté |

## Communautés

La page d’une communauté a quatre onglets : Discussions, Agenda, Classement, Membres.

**Chargement** : `GET /v1/groups` envoie un aperçu de chaque communauté (3 messages, épinglés d’abord, et `postCount`) ; `GET /v1/groups/:id` envoie un groupe avec ses 200 derniers messages (`detailed: true`). L’app garde le groupe détaillé quand la liste se recharge, et le rafraîchissement automatique ne recharge que le groupe ouvert. Au-delà, `GET /v1/groups/:id/posts?before=<date>` envoie les 50 messages non épinglés précédents (`{ posts, hasMore }`), affichés par « Voir les messages plus anciens ».

Sans compte, on peut parcourir l’annuaire des communautés et lire une communauté publique (discussions, classement, membres) ; l’agenda, les groupes privés et toute écriture demandent un compte. « Rejoindre » ouvre la connexion puis ramène à la page.

### Salons, réactions et rôles (inspirés de Discord)

- **Salons** : « général » existe toujours (un message sans `channel_id` y appartient). Le propriétaire et les modérateurs créent jusqu’à 10 autres salons, avec une icône ; le nom passe en minuscules avec des tirets. Un salon « annonces » (`staffOnly`) n’accepte que les messages de l’équipe. Supprimer un salon renvoie ses messages dans « général ».
- **Réactions** : 👍 😂 🔥 👏 🙏 🎉, une fois chacune par membre ; un second clic la retire. Elles ne rapportent pas de points (le « J’aime » si).
- **Rôles** : propriétaire, modérateur, membre. Le propriétaire nomme ou retire les modérateurs. Les modérateurs épinglent, suppriment des messages, gèrent les salons et retirent des membres (pas d’autres modérateurs). Seul le propriétaire accepte les demandes d’adhésion.
- **Retirer ou bannir** : un membre retiré peut revenir (ou refaire une demande) ; un membre banni ne peut plus rejoindre ni demander, jusqu’à ce que l’équipe lève le bannissement (`GET /v1/groups/:id/bans`, `DELETE /v1/groups/:id/bans/:userId`, `DELETE /v1/groups/:id/members/:userId?ban=1`).
- **Messages** : l’auteur modifie son message (`PATCH /v1/groups/:id/posts/:postId` avec `{ content }`, mention « modifié ») ; l’auteur, le propriétaire et les modérateurs le suppriment ; les autres peuvent le signaler.
- **Annonces** : un message dans un salon d’annonces envoie une notification à tous les membres, sauf son auteur. Les notifications de groupe (annonces, lives) sont créées en une requête et les push partent par lots de 100.
- **Non lus** : l’app retient, sur l’appareil, le dernier message vu dans chaque salon et affiche un compteur rouge sur les autres. Le fil se recharge toutes les 20 secondes tant que la page est ouverte et l’application au premier plan (pas encore de temps réel).

| Route | Rôle |
| --- | --- |
| `POST /v1/groups/:id/channels` | Créer un salon `{ name, emoji?, staffOnly? }` |
| `DELETE /v1/groups/:id/channels/:channelId` | Supprimer un salon |
| `POST /v1/groups/:id/posts` | Publier `{ content, channelId? }` |
| `POST /v1/groups/:id/posts/:postId/reactions` | Ajouter ou retirer `{ emoji }` |
| `GET /v1/groups/:id/members` | Membres, rôle, points et niveau |
| `PATCH` / `DELETE /v1/groups/:id/members/:userId` | `{ role: 'moderator' \| 'member' }` / retirer du groupe |

### Mentions « @ »

En tapant « @ » dans un message, une modification ou un commentaire, l’app propose les membres de la communauté (`useMentionDraft` et `MentionSuggestions` dans `src/components/community/mentions.tsx`). Le texte garde « @Nom complet » ; l’app envoie aussi la liste des personnes citées (`mentions`, des identifiants).

- Le serveur ne garde que les **membres du groupe** (animateur compris), sans l’auteur, dont « @Nom » figure bien dans le texte et finit le mot (« @Awa » ne cite pas « Awa Diop »). Au plus 10 par message. La liste est enregistrée dans `community_posts.mentions` et `community_comments.mentions` (migration 027).
- Chaque personne citée reçoit une notification « … te mentionne dans … » qui ouvre le message. Une modification ne prévient que les personnes ajoutées. Un commentaire ne prévient pas deux fois l’auteur du message (il reçoit déjà « a commenté »). Une annonce prévient déjà tous les membres : pas de notification de mention en plus.
- Dans le fil, les mentions sont surlignées ; un message qui me cite a un bandeau jaune « On te mentionne dans ce message ».
- Les notifications de commentaire ouvrent maintenant la page du message, plus seulement la communauté.

### Points et classement

- **Points** : publication 2 points, commentaire 1 point, « J’aime » reçu d’un autre membre 1 point. Les points se recalculent à chaque affichage ; rien n’est stocké.
- **Niveaux** : 9 paliers, de Nouveau (0 point) à Icône (33 015 points), définis dans `src/constants/community-levels.ts`.
- **Classement** : 7 jours, 30 jours ou depuis le début ; visible de tous dans un groupe public, des membres seulement dans un groupe privé. `GET /v1/groups/:id/leaderboard?period=7d|30d|all`.
- **Épingler** : le propriétaire et les modérateurs épinglent jusqu’à 3 publications (`PATCH /v1/groups/:id/posts/:postId` avec `{ pinned }`).

## Communautés premium

Comme les communautés payantes de Skool, un créateur peut vendre l’accès à une communauté (`visibility: 'premium'`, migration 032). Le paiement est unique, adapté au Mobile Money : pas d’abonnement.

- **Créer** : « Premium » dans « Nouveau groupe », avec un prix de 500 à 5 000 000 FCFA (comptes créateurs seulement). L’écran affiche la part du créateur après la commission (`src/constants/commission.ts`, partagé avec le serveur).
- **Avant d’acheter** : la page montre la description, le prix et l’animateur, sans les messages (comme un groupe privé). La communauté apparaît avec son prix dans l’annuaire, sur la boutique du créateur et dans la recherche.
- **Payer** : `itemType: 'community'` dans `/v1/payments/intents`. Le serveur fixe le prix ; pas de code promo. Le paiement réussi ajoute le membre (`community_members.payment_id`) et crée un `access_grant`. La part du créateur est retirable après 7 jours, comme une vente classique.
- **Revenir** : quitter la communauté garde l’accès payé (`hasPaidAccess`) : « Revenir dans la communauté » la rejoint sans repayer.
- **Refus** : son propre groupe, un groupe déjà rejoint ou déjà payé (`ALREADY_OWNED`), une personne bannie (`BANNED`).
- **Remboursement** : depuis l’admin, il retire l’accès et le membre ; il faudra repayer pour revenir.

## Messages privés

Comme sur Skool ou Discord, deux personnes peuvent s’écrire en privé (`src/server/message-service.ts`, migration 031, écrans `/messages` et `/conversation/:id`).

- **Qui peut écrire à qui** : tout le monde peut écrire à un créateur (bouton « Écrire à … » sur sa boutique). Entre clients, il faut partager une communauté (bouton ✉ dans l’onglet « Membres »). Une fois la conversation ouverte, les deux peuvent répondre. Jamais si l’un a bloqué l’autre, ni si le compte n’est plus actif.
- **Une conversation par paire** (`direct_conversations`, `user_a < user_b`). `GET /v1/messages?with=<userId>` retrouve celle qui existe.
- **Non lus et « Vu »** : chaque personne a sa date de lecture. La boîte affiche le nombre de non lus, l’en-tête des accueils un badge, et la conversation « Vu » sous ton dernier message quand l’autre l’a lu.
- **Notification** : « Nouveau message de … » seulement si le destinataire avait tout lu, pour ne pas l’inonder. Elle ouvre la conversation.
- **Mise à jour** : la conversation se recharge toutes les 8 secondes quand elle est ouverte ; 50 messages par page, « Voir les messages plus anciens » pour remonter.
- **Limites** : 2000 caractères par message, 20 messages par minute et 500 par jour et par personne.
- **Sécurité** : un appui long sur un message reçu permet de le signaler (`direct_message`). Seules les deux personnes de la conversation peuvent le signaler ; l’admin le voit dans « Signalements », et un message masqué disparaît de la conversation. Celui qui bloque ne voit plus la conversation dans sa boîte.

Routes : `GET|POST /v1/messages` (`{ userId, content }` démarre ou reprend), `GET /v1/messages/:id?before=<date>`, `POST /v1/messages/:id` (`{ content }`).

## Recherche globale

L’onglet « Explorer » cherche partout. Au-dessus des formations et produits (`GET /v1/catalog`), il affiche les **créateurs**, les **communautés publiques** et les **prochains lives publics** qui correspondent (`GET /v1/search?q=`, `src/server/search-service.ts`, composant `GlobalSearchResults`).

- Ouvert sans compte, à partir de 2 lettres, 6 résultats au plus par type.
- **Sans accents ni majuscules** (`src/server/search-text.ts`) : « aicha » trouve « Aïcha », « elegance » trouve « Élégance ». La recherche du catalogue suit la même règle. `%`, `_` et `\` sont échappés : ils ne servent pas de jokers.
- Jamais de groupe privé, de live réservé à une communauté ni de contenu restreint par la modération. Les personnes que j’ai bloquées n’apparaissent pas.

## Tests

`node tests/run.mjs lives-community` et `node tests/run.mjs community-discord` rejouent ces scénarios sur la base en mémoire.
