# Formations et outils créateur

## Présentation d’une formation

- `learning_outcomes` (« Ce que tu vas apprendre ») et `requirements` (« Prérequis ») : listes JSON de 8 points au maximum, de 3 à 160 caractères chacun. Le créateur les modifie depuis « Programme de la formation ». Un `PUT /v1/courses/:id` sans ces champs les garde tels quels.
- `GET /v1/course-outline?id=` (public) : objectifs, prérequis, modules et titres des leçons d’une formation publiée. Aucune vidéo n’y figure.

## Leçons en aperçu gratuit

- Le créateur active « Aperçu » sur une leçon : `PATCH /v1/courses/:id/modules/:moduleId/lessons/:lessonId` avec `{ isPreview }`.
- `GET /v1/course-lesson-preview?id=` (public) renvoie la leçon et un lien vidéo, seulement si la leçon est en aperçu et la formation en vente. L’écran `/lesson-preview` est accessible sans compte.

## Continuer d’apprendre

Comme sur Udemy, l’apprenant reprend là où il s’est arrêté (`src/utils/learning.ts`, `src/components/learning-cards.tsx`).

- **Carte « Continuer d’apprendre »** sur l’accueil et en haut de « Mes formations ». Elle choisit la formation en cours où une leçon a été terminée le plus récemment (sinon la première pas encore commencée) et ouvre directement sa prochaine leçon.
- **Semaine d’apprentissage** : un rond par jour du lundi au dimanche, le nombre de leçons de la semaine et la **série** de jours d’affilée avec au moins une leçon terminée. La série tient encore si la dernière leçon date d’hier. Les jours sont comptés à l’heure du téléphone.
- **« Mes formations »** est rangée : en cours (la plus récente d’abord), à commencer, terminées (avec un lien vers les certificats), puis les formations sans leçon.
- **Lecteur de leçon** : nom de la formation, « Leçon 2 sur 5 », barre de progression, leçons précédente et suivante.
- `GET /v1/course-progress` renvoie en plus `activity` : les dates des leçons terminées ces 60 derniers jours (500 au plus).

## Notes de leçon

- Sous chaque leçon, « Mes notes » permet à un inscrit (ou au créateur) de prendre des notes personnelles. Personne d’autre ne les lit, pas même le créateur.
- Si la leçon a une vidéo, la note garde le moment de la lecture (`positionSeconds`). Toucher ce moment remonte en haut de la page et relance la vidéo à cet endroit ; depuis la page « Mes notes » d’une formation, il ouvre la leçon avec `?at=` et la vidéo démarre au bon moment.
- Routes : `GET/POST /v1/lessons/:id/notes`, `PATCH/DELETE /v1/notes/:id` (l’auteur seulement, sinon 404), `GET /v1/courses/:id/notes` (toutes les notes de la formation, dans l’ordre du programme).
- Limites : 2000 caractères par note, 200 notes par leçon. Les notes sont effacées à la suppression du compte (migration 033).

## Questions-réponses sous les leçons

Comme sur Udemy, chaque leçon a ses questions (`src/server/lesson-qa-service.ts`, migration 028, écran `LessonQuestionsPanel` dans le lecteur).

- **Qui** : le créateur, les inscrits et les personnes qui ont un accès offert, avec les mêmes règles que pour ouvrir la leçon. Sans accès : 403.
- **Poser** : de 3 à 2000 caractères, au plus 10 questions par heure et par personne. Le créateur reçoit « Nouvelle question sur … », qui ouvre sa boîte.
- **Répondre** : le créateur et les autres apprenants. L’auteur de la question est prévenu ; une réponse du créateur est marquée « CRÉATEUR » et mise en avant.
- **Résoudre** : l’auteur de la question ou le créateur. Les questions ouvertes passent en premier.
- **Supprimer** : chacun ses messages ; le créateur peut tout supprimer dans sa formation. Les auteurs bloqués ne sont pas affichés.
- **Signaler** (migration 029) : toute question ou réponse écrite par quelqu’un d’autre peut être signalée à l’équipe Kreya (`lesson_question`, `lesson_answer`). L’admin la traite dans « Signalements » comme les autres contenus ; si le signalement est retenu, elle disparaît de la leçon et de la boîte du créateur, et son auteur est prévenu.
- **Boîte du créateur** (`/creator-questions`, bouton « Questions » du tableau de bord) : les questions encore ouvertes et sans réponse de sa part, les plus anciennes d’abord. Elles quittent la boîte dès qu’il répond ou les marque résolues.

Routes : `GET|POST /v1/lessons/:id/questions`, `PATCH|DELETE /v1/lessons/:id/questions/:questionId` (`{ resolved }`), `POST /v1/lessons/:id/questions/:questionId/answers`, `DELETE …/answers/:answerId`, `GET /v1/creator/questions`.

## Quiz des leçons

Comme sur Udemy, le créateur peut ajouter un quiz à choix multiples à n’importe quelle leçon (`src/server/lesson-quiz-service.ts`, migration 030, éditeur `/lesson-quiz-editor`, carte `LessonQuizCard` dans le lecteur).

- **Créer** : depuis le constructeur de formation, « ＋ Ajouter un quiz » sous chaque leçon. Jusqu’à 20 questions, de 2 à 6 réponses chacune, une bonne réponse et une explication facultative. Enregistrer sans question retire le quiz.
- **Qui** : les mêmes personnes que pour les questions-réponses (créateur, inscrits, accès offerts).
- **Secret des réponses** : les apprenants ne reçoivent ni la bonne réponse ni l’explication avant d’avoir répondu à toutes les questions. Le serveur corrige.
- **Réussir** : 70 % de bonnes réponses (`QUIZ_PASS_PERCENT`). La leçon est alors cochée pour l’apprenant, ce qui peut délivrer son certificat. Le créateur peut s’entraîner sans que rien ne soit coché.
- **Notes** : meilleure note, dernière note et nombre d’essais par apprenant (`lesson_quiz_results`). Il faut 5 secondes entre deux essais. Modifier les questions remet les notes à zéro ; réenregistrer le même quiz les garde.
- **Programme** : la fiche de la formation indique les leçons qui ont un quiz.

Routes : `GET|PUT /v1/lessons/:id/quiz` (`{ questions: [{ prompt, options, correctIndex, explanation }] }`), `POST /v1/lessons/:id/quiz/attempts` (`{ answers: [index, …] }`).

## Certificats de réussite

- Délivré automatiquement quand l’apprenant coche la dernière leçon (`POST /v1/course-progress` renvoie alors `certificate`). Il faut être inscrit ou avoir un accès valide ; le créateur n’en reçoit pas sur ses propres formations.
- Pour une formation terminée avant cette fonction : `POST /v1/certificates` avec `{ courseId }`.
- Le certificat garde le nom de l’apprenant, le titre de la formation et le nom du créateur du jour de sa délivrance (table `course_certificates`).
- `GET /v1/certificates/:id` et l’écran `/certificate/:id` sont publics, pour qu’un recruteur puisse vérifier le certificat. Ils ne montrent que ce qui est imprimé dessus.
- Un remboursement de la formation supprime le certificat. La suppression du compte aussi.

## Mes clients

- `GET /v1/creator/customers` : toute personne qui a obtenu un produit ou rejoint une formation du créateur, avec ses contenus, le total payé par devise et les dates.
- L’e-mail et le téléphone des clients ne sont jamais transmis au créateur, comme l’annonce la politique de confidentialité. Les comptes supprimés n’apparaissent plus.
- L’export CSV est fait dans l’app (séparateur `;`, BOM UTF-8 pour Excel, cellules protégées contre les formules). Sur le web il télécharge un fichier ; sur téléphone il ouvre le partage.

## Trophées

- `GET /v1/creator/trophies` calcule 9 paliers à partir des données existantes (ventes, clients, contenus publiés, avis, apprenants certifiés). Rien n’est stocké : ajouter un palier revient à l’ajouter à la liste `milestones` de `src/server/creator-insights-service.ts`.

## Premiers pas du créateur

Sur le tableau de bord, la carte « Tes premiers pas » guide un nouveau créateur en 5 étapes : écrire sa bio (20 caractères au moins), publier un produit ou une formation, ouvrir une communauté, programmer un live, puis trouver un premier client. Chaque étape se coche toute seule d'après les données réelles (`GET /v1/creator/onboarding`). La prochaine étape est mise en avant ; la dernière partage le lien de la boutique. Le créateur peut masquer la carte (réglage gardé sur l'appareil), et elle disparaît quand tout est fait.

## Boutique publique

La page `/shop/<lien>` est la vitrine que le créateur partage. Elle est ouverte à tous, sans compte, et chargée par `GET /v1/shops/:slug` (`getPublicShop` dans `src/server/creator-shop-service.ts`).

- **En-tête** : photo, nom, badge « Profil vérifié », date d’arrivée sur Kreya, bio, liens et bouton de partage.
- **Chiffres** : clients différents (produits achetés ou formations suivies, sans le créateur lui-même), membres de ses communautés publiques et note moyenne de ses contenus publiés. Un créateur sans client montre ses lives à venir, et un créateur sans communauté publique montre son nombre de contenus.
- **Sections**, avec des filtres en haut : prochains lives publics (pas ceux réservés à une communauté, au plus 6), formations (modules, leçons, apprenants, note), produits (couverture, catégorie, ventes, note) et communautés publiques.
- **Avis** : les 4 derniers avis qui ont un commentaire, avec le **prénom seulement** et le titre du contenu.
- Si la personne est connectée, l’API lit sa session pour lui dire si elle est déjà inscrite aux lives.

Rien n’affiche l’e-mail d’un client. Les brouillons, les contenus archivés ou restreints par la modération et les groupes privés n’apparaissent pas.

