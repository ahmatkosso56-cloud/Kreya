# Stockage Cloudflare R2

Kreya envoie les couvertures, photos de profil, produits digitaux et vidéos de leçon directement vers Cloudflare R2 avec une URL `PUT` signée. Le serveur confirme ensuite la taille et le type MIME avec `HeadObject` avant d’autoriser l’association au produit.

Variables serveur requises dans `.env.local` et dans les secrets EAS :

```env
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=kreya-assets
R2_PUBLIC_BASE_URL=https://media.example.com
```

| Type | Taille max. | Durée de l’URL d’envoi | Accès |
| --- | --- | --- | --- |
| Couverture, photo de profil | 10 Mo | 10 minutes | Public, demande `R2_PUBLIC_BASE_URL` |
| Produit (PDF, ZIP) | 100 Mo | 1 heure | Privé |
| Vidéo de leçon | 500 Mo | 3 heures | Privé, lecture par URL signée de 4 heures |

Chaque compte est limité à 60 envois par heure. Les fichiers et vidéos sont réservés aux créateurs.

Le domaine public sert uniquement les images. Les PDF, ZIP et vidéos restent privés avec une URI interne `r2://...`. Les URL signées utilisent le domaine S3 R2, pas le domaine public personnalisé.

## Politique CORS du bucket

Pour tester l’app Web locale, la politique CORS du bucket R2 doit autoriser exactement l’origine utilisée dans le navigateur. Si Expo tourne sur `http://localhost:8081`, il faut donc autoriser `http://localhost:8081`. Si Expo affiche une IP locale, par exemple `http://192.168.1.31:8081`, ajoute aussi cette origine.

Exemple de politique CORS pour le développement :

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:8081",
      "http://127.0.0.1:8081",
      "http://192.168.1.31:8081"
    ],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

À adapter quand le port ou l’adresse IP change. En production, remplace ces origines par le domaine officiel de l’app.

## Test d’intégration R2 réel

Le script suivant valide tout le parcours R2 :

```bash
node --env-file=.env.local scripts/test-r2-upload.mjs
```

Il vérifie :

- génération d’une URL `PUT` signée ;
- upload réel d’une couverture PNG ;
- upload réel d’un PDF privé ;
- confirmation serveur via `HeadObject` ;
- création d’un produit avec ces assets ;
- achat démo ;
- génération d’un lien `GET` signé ;
- téléchargement du PDF privé ;
- nettoyage de la base et suppression des objets R2 de test.

## Téléchargement privé

Le client ne reçoit jamais l’URL permanente du PDF/ZIP. Quand un utilisateur clique sur “Télécharger”, l’app appelle :

```txt
GET /v1/product-downloads?id=<productId>
Authorization: Bearer <token>
```

Le serveur vérifie que l’utilisateur est :

- le créateur du produit ;
- ou propriétaire du produit via `access_grants` ;
- ou propriétaire legacy via `library_items`.

Si l’accès est valide, le serveur renvoie une URL `GET` signée valable environ cinq minutes. Cette URL sert uniquement au téléchargement du fichier privé déjà stocké dans R2.
