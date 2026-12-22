# DuoQ Tracker

Bot Discord qui organise un challenge DuoQ sur League of Legends : il détecte les parties ranked jouées par chaque duo, les score et tient le classement.

Utilisé en conditions réelles fin 2025 : un mois de challenge, 16 joueurs.

## Principe

Chaque duo associe un **Noob** et un **Carry**. Le bot interroge l'API Riot en continu ; dès que deux partenaires terminent une ranked solo/duo ensemble, il calcule le score et le publie dans le channel tracker.

Le score combine KDA (pondéré selon le rôle), résultat, séries, bonus spéciaux, prise de risque et un multiplicateur anti-smurf. Barème complet : [docs/SCORING.md](docs/SCORING.md).

## Démarrage

Prérequis : Node.js 22 ou plus, un [bot Discord](https://discord.com/developers/applications) et une [clé API Riot](https://developer.riotgames.com/).

```bash
npm install
cp .env.example .env   # puis renseigner les valeurs
npm run deploy         # enregistre les slash commands
npm run dev            # lance le bot avec rechargement automatique
```

Puis, dans Discord :

```
/setup channels general:#general tracker:#tracker dev:#dev
/setup event start-date:1/11/2025 start-h:20:00 end-date:30/11/2025 end-h:23:59
/setup status
```

Les heures sont exprimées en heure de Paris.

## Commandes

| Commande | Rôle |
|---|---|
| `/register` | S'inscrire (Riot ID, rôle, champion principal, peak elo) |
| `/link` | Former un duo |
| `/unregister` | Se désinscrire |
| `/ladder`, `/profile`, `/history` | Classement, profil, historique |

Réservées à la permission « Gérer le serveur » :

| Commande | Rôle |
|---|---|
| `/setup channels`, `event`, `status` | Configurer le challenge |
| `/poll` | Vérifier les parties sans attendre le polling automatique |
| `/add-points` | Ajuster les points d'une équipe |
| `/admin recalculate` | Rejouer tout l'historique avec le barème actuel |
| `/admin set-initial-rank` | Corriger le rang de départ d'un joueur |
| `/key set`, `/key show` | Gérer la clé API Riot (réponse privée) |
| `/dev …` | Développeurs notifiés et état du bot |
| `/test` | Afficher un exemple de chaque message |

Le classement est publié chaque jour à 19 h (heure de Paris).

## Production

```bash
npm ci
npm run build
pm2 start ecosystem.config.cjs
```

L'état est enregistré dans `data/state.json` : voir [docs/PERSISTENCE.md](docs/PERSISTENCE.md).

## Développement

| Script | Effet |
|---|---|
| `npm run check` | Typage, lint, format et tests : ce que vérifie la CI |
| `npm test` | Tests |
| `npm run test:coverage` | Couverture |
| `npm run format` | Formatage |

Organisation du code : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Limites connues

- `/setup reset` n'est pas implémentée. Pour une nouvelle édition, arrêter le bot et archiver `data/state.json`.
- Une clé Riot de développement expire toutes les 24 h ; le bot prévient par message privé les développeurs ajoutés avec `/dev add`.
- Si deux duos se retrouvent dans la même partie, elle n'est comptabilisée que pour le premier traité.
- `/admin recalculate` ne conserve pas les points attribués avec `/add-points`.

## Licence

MIT
