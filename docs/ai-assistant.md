# Assistant IA

L'assistant aide les créateurs à rédiger des titres, une description de vente, un plan de formation ou un post pour les réseaux. Il utilise Claude, l'IA d'Anthropic, par le SDK officiel `@anthropic-ai/sdk`.

## Parcours

1. L'écran `src/app/ai-assistant.tsx` envoie le type de texte, le ton et le sujet à `POST /v1/ai/generate`.
2. Le serveur (`src/server/ai-service.ts`) vérifie que l'utilisateur est créateur ou admin, valide la demande (sujet de 3 à 2 000 caractères) et applique la limite horaire.
3. Il appelle Claude avec des consignes fixes. Le sujet du créateur est placé entre balises `<sujet>` et traité comme une description, pas comme une instruction.
4. Chaque appel est enregistré dans `ai_generations` (modèle, jetons consommés), ce qui sert à la limite et au suivi des coûts.

La clé ne quitte jamais le serveur. L'application ne parle jamais directement à Anthropic.

## Réglages

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Clé API Anthropic, côté serveur uniquement | aucune |
| `AI_MODEL` | Modèle utilisé | `claude-opus-5-6` |
| `AI_GENERATIONS_PER_HOUR` | Appels par créateur et par heure | 30 |
| `AI_ASSISTANT_DISABLED` | `true` coupe l'IA sans redéployer le code | vide |

En local, au lieu d'une clé : `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`. En production, utiliser une clé API dans les secrets du serveur.

Le modèle `claude-opus-5-6` demande une conservation des données de 30 jours chez Anthropic. Si l'organisation Anthropic est en conservation zéro, mettre `AI_MODEL=claude-opus-5-5`.

## Comportement

- Effort `low` : les textes sont courts, une réflexion légère suffit et la réponse arrive plus vite.
- Repli serveur `fallbacks: "default"` : si le modèle décline une demande à tort, l'API la relance sur un modèle de secours dans le même appel.
- Refus définitif : réponse `422 AI_REFUSED`, l'écran invite à reformuler.
- Panne, clé absente ou réseau coupé : réponse `503 AI_UNAVAILABLE`. L'écran affiche alors une proposition de base tirée des modèles intégrés (`src/utils/ai-generator.ts`), signalée comme telle.
- Limite atteinte : réponse `429 TOO_MANY_GENERATIONS`.

## Tests

`npm run test:api` lance `tests/ai-assistant.mjs` contre une fausse API Anthropic : aucun appel réel, rien n'est facturé. Le scénario vérifie l'accès, la validation, les consignes envoyées, le repli, le refus, la panne et la limite horaire.
