# Persistance

L'état du bot (joueurs, duos, parties, développeurs, configuration) vit en mémoire et est enregistré dans `data/state.json`. Code : [persistence.service.ts](../src/services/persistence.service.ts).

> **`data/state.json` contient la clé API Riot en clair** si elle a été définie avec `/key set`. Le dossier `data/` est ignoré par git : ne pas partager ce fichier tel quel.

## Quand l'état est enregistré

- toutes les 5 minutes ;
- à l'arrêt propre du bot (`SIGINT` ou `SIGTERM`, donc Ctrl+C et `pm2 stop`).

Après un crash ou un `kill -9`, on perd au plus les 5 dernières minutes. Les parties récentes sont retrouvées par le polling suivant ; une inscription faite dans cet intervalle est à refaire.

## Protection des données

Chaque sauvegarde copie d'abord le fichier précédent dans `state.json.backup`, écrit le nouvel état dans `state.json.tmp`, puis le renomme. Un crash pendant l'écriture laisse donc `state.json` intact.

Au démarrage :

| Situation | Comportement |
|---|---|
| Aucun `state.json` | Démarrage avec un état vide |
| `state.json` illisible | Chargement du backup |
| `state.json` et backup illisibles | **Le bot refuse de démarrer**, pour ne pas écraser des données récupérables |

## Interventions manuelles

Toujours arrêter le bot avant de toucher au fichier : la prochaine sauvegarde écraserait la modification.

```bash
# Restaurer le backup
cp data/state.json.backup data/state.json

# Archiver une édition terminée et repartir de zéro
mkdir -p backups
mv data/state.json "backups/state-$(date +%F).json"
```

Le backup ne remonte qu'à la sauvegarde précédente, soit 5 minutes. Pendant un challenge, une copie quotidienne de `data/state.json` hors du serveur reste recommandée.
