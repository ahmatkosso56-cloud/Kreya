import { AiTask, AiTone } from '@/types/ai';

function subject(brief: string) {
  const cleaned = brief.trim().replace(/\s+/g, ' ');
  return cleaned.length > 70 ? `${cleaned.slice(0, 67)}…` : cleaned;
}

const toneLead: Record<AiTone, string> = {
  direct: 'Passe à l’action avec une méthode claire et concrète.',
  warm: 'Avance sereinement, étape par étape, avec un accompagnement pensé pour toi.',
  premium: 'Une expérience structurée et exigeante pour obtenir un résultat remarquable.',
};

export function generateAiContent(task: AiTask, brief: string, tone: AiTone = 'warm') {
  const topic = subject(brief) || 'ton expertise';

  if (task === 'title') {
    return [
      `${topic} : la méthode simple pour passer à l’action`,
      `Maîtriser ${topic} en 7 étapes concrètes`,
      `Le guide pratique de ${topic} pour débutants ambitieux`,
      `${topic} sans stress : de l’idée au premier résultat`,
      `Objectif ${topic} : ton plan d’action complet`,
    ].join('\n');
  }

  if (task === 'description') {
    return `${toneLead[tone]}\n\nCette ressource t’aide à maîtriser ${topic} sans jargon inutile. Tu découvriras un parcours pratique, des exemples adaptés au terrain et des actions simples à appliquer immédiatement.\n\nÀ la fin, tu auras une méthode claire, un plan réaliste et la confiance nécessaire pour obtenir tes premiers résultats.`;
  }

  if (task === 'course-plan') {
    return `PLAN DE FORMATION — ${topic.toLocaleUpperCase('fr')}\n\nModule 1 — Comprendre les fondamentaux\n• Leçon 1 : Le résultat visé et les erreurs à éviter\n• Leçon 2 : Les outils essentiels pour démarrer\n\nModule 2 — Construire sa méthode\n• Leçon 1 : Préparer un plan simple et réaliste\n• Leçon 2 : Passer de la théorie à la première action\n\nModule 3 — Obtenir un résultat concret\n• Leçon 1 : Mesurer ce qui fonctionne\n• Leçon 2 : Corriger, améliorer et accélérer\n\nModule 4 — Aller plus loin\n• Leçon 1 : Créer une routine durable\n• Leçon 2 : Plan d’action des 30 prochains jours`;
  }

  return `✨ Tu veux progresser sur ${topic} ?\n\nJ’ai préparé une ressource pratique pour t’aider à avancer sans perdre de temps. Pas de théorie compliquée : une méthode claire, des exemples concrets et des actions que tu peux appliquer dès aujourd’hui.\n\n🎯 Ton objectif : obtenir un premier résultat rapidement.\n📱 Accessible directement depuis ton téléphone.\n\nÉcris « KREYA » en commentaire ou découvre l’offre maintenant. 🚀`;
}
