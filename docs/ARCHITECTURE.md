# Architecture

## Vue d'ensemble

```
Commande Discord ──> bot/router ──> handlers/ ──┐
                                                ├──> services/ ──> state (mémoire) ──> data/state.json
Tâches de fond (polling, ladder, rappels) ──────┘         │
                                                          └──> API Riot
```

L'état vit en mémoire dans un unique process ; il est sauvegardé en JSON par `PersistenceService`. Il ne faut donc jamais lancer deux instances.

## Dossiers de `src/`

| Dossier | Responsabilité |
|---|---|
| `bot/` | Client Discord, slash commands, conversion interaction ↔ message |
| `handlers/` | Une fonction par commande : `(message, state, responses)` |
| `services/riot/` | Client de l'API Riot |
| `services/games/` | Détection, scoring et enregistrement des parties |
| `services/scoring/` | Barème : fonctions pures, sans accès au state ni au réseau |
| `services/config/` | Configuration modifiable à chaud |
| `services/*.ts` | Tâches de fond et persistance |
| `formatters/` | Construction des embeds Discord |
| `types/`, `constants/`, `utils/` | Types du domaine, textes, utilitaires |
| `tests/` | Tests et fixtures |

## Parcours d'une partie

1. `duo-game-finder` cherche les match IDs communs aux deux joueurs, puis garde les ranked solo/duo jouées dans la même équipe pendant le challenge.
2. Les parties sont triées par ordre chronologique : les séries en dépendent.
3. `game-data` convertit la réponse Riot en `GameData`.
4. `scoring/engine` calcule le score.
5. `game-recorder` enregistre la partie et `duo-stats` met à jour les totaux.

L'auto-poll, `/poll` et `/admin recalculate` passent tous par `recordGame`. **Toute évolution du scoring doit rester dans ce chemin unique**, sinon le direct et le recalcul divergent.

`recordGame` est synchrone : entre la vérification « déjà enregistrée ? » et l'écriture, aucun autre polling ne peut s'intercaler.

## API Riot

- Une erreur est toujours levée (`RiotApiError`), jamais transformée en liste vide. Le recalcul s'appuie dessus pour s'interrompre avant de modifier les scores.
- Une réponse 429 est réessayée jusqu'à trois fois, en respectant `Retry-After`.
- L'intervalle de polling dépend du nombre de duos (`services/polling-interval.ts`), de 30 s à 2 min jusqu'à 20 duos.
- Les rangs avant et après chaque partie sont stockés avec elle, car l'API ne donne que le rang actuel.

## Tests

`tests/fixtures/riot-api.ts` simule l'API Riot au niveau HTTP, au format réel de Match-v5. Pour tout ce qui touche aux parties, préférer cette simulation à un mock de `RiotApiService` : elle couvre aussi la lecture des réponses.
