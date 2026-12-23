// Textes légaux affichés dans l’app. À compléter avec l’identité de la société
// et à faire relire par un juriste avant la mise en production.
export const legalEntity = {
  name: 'Kreya',
  contactEmail: 'support@kreya.app',
  updatedAt: '23 décembre 2026',
};

export type LegalDocumentId = 'conditions' | 'confidentialite';
export type LegalSection = { title: string; paragraphs: string[] };
export type LegalDocument = { title: string; intro: string; sections: LegalSection[] };

export const legalDocuments: Record<LegalDocumentId, LegalDocument> = {
  conditions: {
    title: 'Conditions d’utilisation et de vente',
    intro: `Ces conditions s’appliquent à toute personne qui utilise ${legalEntity.name}, pour acheter ou pour vendre. En créant un compte, tu les acceptes.`,
    sections: [
      {
        title: 'Le service',
        paragraphs: [
          `${legalEntity.name} permet à des créateurs de vendre des produits numériques (guides, modèles, fichiers) et des formations vidéo, et d’animer des communautés. ${legalEntity.name} fournit la plateforme et encaisse les paiements pour le compte des créateurs. Chaque créateur reste responsable de ce qu’il vend.`,
        ],
      },
      {
        title: 'Ton compte',
        paragraphs: [
          'Tu dois avoir au moins 18 ans, ou l’accord d’un parent, pour payer sur Kreya. Les informations de ton compte doivent être exactes et ton mot de passe doit rester secret.',
          'Tu peux supprimer ton compte à tout moment depuis « Sécurité du compte ». Kreya peut suspendre un compte qui ne respecte pas ces conditions.',
        ],
      },
      {
        title: 'Achats',
        paragraphs: [
          'Le prix affiché au moment du paiement est le prix final. Tu peux payer par Mobile Money, carte bancaire ou cryptomonnaie selon ton pays. L’accès au contenu s’ouvre dès que le prestataire de paiement confirme le paiement.',
          'Un contenu numérique est disponible immédiatement : en le téléchargeant ou en commençant une formation, tu demandes à en profiter tout de suite. Si un contenu ne correspond pas à sa description ou ne fonctionne pas, contacte le support : un remboursement peut être accordé après vérification. Un contenu remboursé n’est plus accessible.',
        ],
      },
      {
        title: 'Vendre sur Kreya',
        paragraphs: [
          'Le créateur garantit qu’il détient les droits sur ce qu’il publie et que son contenu respecte la loi : pas de contenu volé, trompeur, haineux, violent ou réservé aux adultes.',
          'Kreya prélève une commission de 12 % sur chaque vente, codes promo déduits. La part du créateur devient retirable 7 jours après le paiement, pour couvrir les éventuels remboursements. Chaque retrait est vérifié par l’équipe Kreya avant l’envoi.',
          'L’accès à une communauté premium est payé une fois et reste valable tant que la communauté existe, même si le membre la quitte puis revient. L’animateur peut retirer ou bannir un membre qui ne respecte pas les règles ; un bannissement ne donne pas droit à lui seul à un remboursement.',
          'En cas de remboursement, la part du créateur est reprise sur son solde. Si son solde ne suffit pas, le montant est déduit de ses prochaines ventes.',
        ],
      },
      {
        title: 'Signalements et modération',
        paragraphs: [
          'Chacun peut signaler un contenu ou un comportement. L’équipe Kreya peut masquer un contenu, retirer un produit de la vente ou suspendre un compte qui enfreint ces conditions.',
        ],
      },
      {
        title: 'Assistant IA',
        paragraphs: [
          'L’assistant IA propose des textes à partir de ce que tu décris. Relis-les avant de les publier : tu restes responsable de ce que tu publies.',
        ],
      },
      {
        title: 'Responsabilité et changements',
        paragraphs: [
          'Kreya fait de son mieux pour que le service reste disponible, sans pouvoir garantir qu’il ne sera jamais interrompu. Ces conditions peuvent évoluer ; tu seras prévenu des changements importants.',
          `Pour toute question : ${legalEntity.contactEmail}.`,
        ],
      },
    ],
  },
  confidentialite: {
    title: 'Politique de confidentialité',
    intro: 'Cette page explique quelles données Kreya collecte, pourquoi, avec qui elles sont partagées et comment les supprimer.',
    sections: [
      {
        title: 'Données collectées',
        paragraphs: [
          'Ton compte : nom, adresse e-mail, mot de passe (enregistré sous forme chiffrée, jamais en clair), téléphone et photo si tu les ajoutes.',
          'Tes achats et ventes : contenus achetés, paiements, numéro Mobile Money utilisé, codes promo. Pour les créateurs : boutique, contenus, wallet et coordonnées de retrait, enregistrées chiffrées.',
          'Ton utilisation : appareils connectés, préférences de notification, favoris, messages dans les communautés, vues des contenus pour les statistiques des créateurs.',
        ],
      },
      {
        title: 'Pourquoi',
        paragraphs: [
          'Pour faire fonctionner ton compte, encaisser et verser les paiements, ouvrir l’accès aux contenus achetés, envoyer les e-mails et notifications utiles, prévenir la fraude et respecter nos obligations comptables. Kreya ne vend pas tes données.',
        ],
      },
      {
        title: 'Avec qui elles sont partagées',
        paragraphs: [
          'Avec les prestataires qui font tourner le service, uniquement pour ce besoin : les prestataires de paiement (PayDunya, CinetPay, Flutterwave et passerelles carte ou crypto), l’hébergement de la base de données, le stockage des fichiers (Cloudflare R2), l’envoi d’e-mails et les notifications sur téléphone.',
          'Quand un créateur utilise l’assistant IA, le sujet qu’il écrit est envoyé à Anthropic (Claude) pour rédiger le texte.',
          'Le créateur dont tu achètes un contenu voit ton nom, ce que tu as acheté chez lui et le montant payé, et peut exporter cette liste. Il ne voit ni ton e-mail ni ton numéro.',
          'Les avis que tu laisses sont publics. Sur la page d’un contenu, ils affichent ton nom ; sur la boutique du créateur, seulement ton prénom.',
          'Tes messages privés ne sont lus que par la personne à qui tu écris. Si l’un de ses messages est signalé, l’équipe Kreya peut lire ce message pour vérifier le signalement.',
          'Les questions et réponses que tu écris sous une leçon sont visibles, avec ton nom, par le créateur et les autres personnes inscrites à la formation.',
          'Tes notes de leçon sont privées : ni le créateur ni les autres apprenants ne peuvent les lire. Elles sont effacées si tu supprimes ton compte.',
          'Si tu obtiens un certificat de réussite, ton nom, le titre de la formation et la date sont visibles par toute personne qui a le lien du certificat.',
          'Quand tu t’inscris à un live, son animateur voit ton nom. Les lives se déroulent dans une salle Jitsi Meet (ou l’outil choisi par l’animateur) : ce que tu y montres ou dis est vu par les autres participants.',
          'Dans une communauté, les autres membres voient ton nom, ton rôle, tes publications, tes réactions, ton niveau et tes points. Dans une communauté publique, ces informations sont visibles par tout le monde, même sans compte Kreya.',
        ],
      },
      {
        title: 'Durée de conservation',
        paragraphs: [
          'Tes données sont gardées tant que ton compte existe. Quand tu le supprimes, ton nom, ton e-mail, ta photo et tes préférences sont effacés. Les paiements et écritures comptables sont conservés sans ton nom pendant la durée exigée par la loi.',
        ],
      },
      {
        title: 'Tes droits',
        paragraphs: [
          'Tu peux consulter et corriger tes informations depuis ton profil, et supprimer ton compte depuis « Sécurité du compte ». Pour toute autre demande (copie de tes données, opposition) :',
          legalEntity.contactEmail,
        ],
      },
      {
        title: 'Sécurité',
        paragraphs: [
          'Les connexions sont chiffrées, les fichiers achetés ne sont accessibles que par des liens temporaires, et chaque action sensible de l’équipe est enregistrée dans un journal.',
        ],
      },
    ],
  },
};
