# Business Project

L'espace de travail de l'équipe, inspiré de Microsoft Teams, avec une vraie gestion de projet : projets, tâches et deadlines, diagramme de Gantt, chat par canaux, fichiers (Google Drive), notes partagées, liens Canva, tableau de bord, recherche globale, notifications (dans l'appli, bureau, e-mail et téléphone).

- **Site / appli téléphone** : https://business-project-two-pi.vercel.app
- **Appli de bureau** : Windows (`.exe`) et Mac (`.dmg`), même code que le site.
- Pensé pour 5-6 personnes, jusqu'à fin avril 2027.

> Il faut **internet** : il n'y a pas de mode hors ligne. Si la connexion tombe, un bandeau rouge l'indique.

---

## 1. Installer l'appli

### Sur ordinateur Windows
1. Télécharge `Business-Project-…-win-x64.exe` (voir « Où trouver les installateurs » plus bas).
2. Double-clique dessus. Si Windows affiche « Windows a protégé votre ordinateur » : clique sur **Informations complémentaires**, puis **Exécuter quand même** (l'appli n'est pas signée, ce qui est normal pour un projet d'étudiants).
3. Suis l'installation. L'appli apparaît sur le bureau et dans le menu Démarrer.
4. Fermer la fenêtre **ne quitte pas** l'appli : elle reste dans la barre système (en bas à droite) pour continuer à t'envoyer des notifications. Pour quitter vraiment : clic droit sur son icône → **Quitter**.

### Sur Mac
1. Télécharge `Business-Project-…-mac-universal.dmg` (fonctionne sur les Mac Intel et Apple Silicon).
2. Ouvre le `.dmg` et glisse **Business Project** dans **Applications**.
3. **Premier lancement — important** : l'appli n'est pas signée par Apple, donc macOS refuse de l'ouvrir par un simple double-clic.
   - Dans **Applications**, fais un **clic droit** (ou Ctrl + clic) sur **Business Project** → **Ouvrir** → confirme **Ouvrir** dans la fenêtre d'avertissement. Il suffit de le faire une seule fois.
   - Si le bouton « Ouvrir » n'apparaît pas (macOS récents) : essaie de lancer l'appli, puis va dans **Réglages Système → Confidentialité et sécurité**, descends jusqu'au message sur « Business Project » et clique **Ouvrir quand même**.
   - Si macOS dit que l'appli est « endommagée » : ouvre l'app **Terminal** et tape `xattr -cr "/Applications/Business Project.app"`, puis relance.

### Sur téléphone (appli installable, « PWA »)
Ouvre https://business-project-two-pi.vercel.app dans le navigateur du téléphone, puis :

- **Android (Chrome)** : menu ⋮ → **Installer l'application** (ou **Ajouter à l'écran d'accueil**).
- **iPhone (Safari)** : bouton **Partager** → **Sur l'écran d'accueil** → **Ajouter**.
  **Important sur iPhone** : les notifications ne fonctionnent que si tu ouvres l'appli **depuis l'icône de l'écran d'accueil**, pas depuis Safari. Il faut donc d'abord l'ajouter à l'écran d'accueil, puis activer les notifications dans l'appli (Notifications → Préférences).

---

## 2. Premiers pas et inviter les membres

1. **Première personne** : crée ton compte (e-mail + mot de passe), puis **crée l'espace** : tu en deviens administrateur.
2. Va dans **Équipe** : le **code d'invitation** s'y affiche (bouton « Copier »).
3. **Les autres membres** : installent l'appli (ou ouvrent le site), cliquent sur **S'inscrire**, puis saisissent ce code pour rejoindre l'espace.
4. Chacun règle ses notifications dans **Notifications → Préférences** (canal par canal et type par type).

### Notifications par e-mail : les mettre en « non indésirable »
Les e-mails (rappels de deadline, récapitulatif) partent de l'adresse Gmail du groupe. **Au début, ils peuvent arriver dans les indésirables.** Chaque membre doit ouvrir un de ces messages dans les indésirables et cliquer sur **Non indésirable** (ou ajouter l'adresse à ses contacts). Ensuite, ils arrivent normalement.

### Tester les notifications
Dans **Notifications → Préférences**, clique 5 fois sur le titre de la page : un bouton caché « Envoyer une notification test » apparaît. Il envoie une notification sur chaque canal activé.

---

## 3. Ce que fait l'appli

| Section | À quoi ça sert |
| --- | --- |
| **Accueil** | Tes tâches du jour et de la semaine, les retards, les prochaines deadlines, derniers messages et fichiers. |
| **Projets** | Chaque projet : vue d'ensemble, kanban, liste, calendrier, Gantt, fichiers, notes, designs Canva. |
| **Tâches** | Responsables, début, deadline (date + heure), priorité, statut, sous-tâches, commentaires, dépendances, pièces jointes. Chaque changement de deadline est enregistré (qui, quand, ancienne → nouvelle date) et notifie l'équipe. |
| **Gantt** | Frise par projet ou globale, glisser-déposer pour déplacer/rallonger une tâche, zoom jour/semaine/mois. |
| **Chat** | Canal Général, canaux de projet et de sujet, réponses en fil, réactions, mentions `@prénom`, pièces jointes, messages non lus, message → tâche en un clic. |
| **Fichiers** | Stockés dans le Google Drive du groupe. **20 Mo maximum par fichier.** Aperçu des images dans l'appli. |
| **Notes** | Pages en texte enrichi que plusieurs personnes écrivent en même temps, sauvegarde automatique. |
| **Canva** | Colle un lien de design : aperçu intégré + bouton « Ouvrir dans Canva ». Le design doit être partagé en « Voir le lien ». |
| **Recherche** | Barre en haut du menu (ou **Ctrl+K** / **⌘K**) dans tâches, messages, fichiers, notes et designs. |
| **Équipe** | Code d'invitation, espace Drive utilisé, et pour les administrateurs : **Exporter les données**. |

Les rappels de deadline partent automatiquement **7 jours avant**, **48 h avant** et **le jour J à 8 h (heure de Paris)**, même si personne n'a l'appli ouverte.

---

## 4. Où trouver les installateurs

Le dépôt est **public** : pas besoin de compte pour télécharger.

- **Page de téléchargement (toutes les versions)** : https://github.com/corentin5022/business-project/releases/latest
- **Windows** : https://github.com/corentin5022/business-project/releases/latest/download/Business-Project-1.1.0-win-x64.exe
- **Mac** : https://github.com/corentin5022/business-project/releases/latest/download/Business-Project-1.1.0-mac-universal.dmg

(Les liens directs portent le numéro de version : après une nouvelle version, utilise la page « releases/latest ».)

**Fabriquer une nouvelle version** (par un administrateur) :
```powershell
git tag v1.0.1
git push --tags
```
Après quelques minutes, la **Release** `v1.0.1` contient le `.exe` et le `.dmg`.
Ou bien : **Actions → Installateurs bureau → Run workflow**, puis télécharger les fichiers en bas de la page de l'exécution (section **Artifacts**).

Sur ton propre ordinateur Windows : `npm run dist:win` (le `.exe` arrive dans `release/`).
L'appli de bureau charge ses fichiers localement : après une mise à jour du code, il faut donc **refabriquer** les installateurs. Le site et la version téléphone, eux, se mettent à jour tout seuls (voir plus bas).

---

## 5. Mettre à jour le site

Le site est hébergé sur **Vercel**, branché sur le dépôt GitHub. À chaque `git push` sur la branche `main`, Vercel reconstruit et publie le site automatiquement (environ 15 secondes). Les téléphones récupèrent la nouvelle version à l'ouverture suivante.

---

## 6. Pour les administrateurs : l'entretien

### Garder Supabase actif
Le projet Supabase gratuit se **met en pause après 7 jours sans activité** (vacances…). Une GitHub Action (`.github/workflows/keep-alive.yml`) l'interroge **tous les 3 jours** pour l'éviter. Elle est active dès que le dépôt est sur GitHub. Pour la vérifier : onglet **Actions → Garder Supabase actif → Run workflow** : le résultat doit être vert.
Si le projet a quand même été mis en pause : va sur supabase.com, ouvre le projet et clique **Restore project**.

### Connexion Google Drive
L'accès au Drive du groupe repose sur un « jeton » Google. L'application Google Cloud est passée en mode **Production** (décembre 2026) : le jeton **n'expire donc plus au bout de 7 jours**. Les pages exigées par Google sont en ligne :
- Page d'accueil : `https://business-project-two-pi.vercel.app/a-propos.html`
- Confidentialité : `https://business-project-two-pi.vercel.app/confidentialite.html`

Si les fichiers refusent un jour de s'envoyer (« Connexion Google impossible »), le jeton a été révoqué (changement de mot de passe du Gmail du groupe, ou accès retiré dans le compte Google). Pour en refaire un : `node scripts/google-auth.mjs supabase/google-client.json`, ouvrir le lien affiché avec le compte Gmail du groupe et accepter, puis envoyer le résultat à Supabase : `npx supabase secrets set --env-file supabase/secrets.google.env --project-ref cfkxhomuhmwwxynxprwx`.

### Fichiers orphelins
Si un projet ou un message est supprimé, ses fichiers sont mis à la **corbeille du Drive** automatiquement (au prochain envoi/suppression de fichier). Ils restent récupérables 30 jours dans la corbeille du Drive du groupe.

### Archive de fin de projet
**Équipe → Exporter les données** (administrateur) : crée dans le Drive du groupe, dossier `Business Project / Exports / Export <date>`, un `export.json` (tout) et des CSV pour Excel (`taches.csv`, `messages.csv`, `notes.csv`). À faire avant la fin du projet.

---

## 7. Pour développer (facultatif)

Prérequis : Node.js 22+.

```powershell
npm install
copy .env.example .env        # puis remplis les 3 valeurs publiques
npm run dev                   # site sur http://localhost:5173
npm run electron:dev          # appli de bureau branchée sur le site de dev
npm run build                 # vérification TypeScript + site de production
```

- `src/` : l'interface (React + TypeScript + Tailwind). `electron/` : l'appli de bureau.
- `supabase/migrations/` : la base de données, à exécuter **dans l'ordre** (0001 → 0013) dans l'éditeur SQL de Supabase.
- `supabase/functions/` : les fonctions serveur — `deliver` (e-mails + push) et `drive` (fichiers Google Drive, export).
- `.env` ne contient que des clés **publiques**. Les secrets (mot de passe Gmail, clés Google, clé privée des notifications) sont **uniquement** dans Supabase → *Edge Functions → Secrets*, et dans des fichiers `supabase/*.env` qui ne partent jamais sur GitHub.
- Secrets Supabase utilisés : `APP_URL`, `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`, `SMTP_USER`, `SMTP_PASS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`.

## Dépannage rapide

| Problème | Solution |
| --- | --- |
| « Connexion internet perdue » | Vérifie le réseau ; l'appli reprend toute seule. |
| Pas de notification sur iPhone | Ajoute l'appli à l'écran d'accueil, ouvre-la depuis l'icône, puis active les notifications dans l'appli. |
| Pas d'e-mail de rappel | Regarde les indésirables et clique « Non indésirable ». |
| Impossible d'envoyer un fichier | Taille > 20 Mo, ou connexion Google Drive à refaire (voir section 6). |
| Le site ne charge plus | Le projet Supabase est peut-être en pause (voir section 6). |
