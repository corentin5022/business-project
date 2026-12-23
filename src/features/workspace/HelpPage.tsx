import type { ReactNode } from 'react'
import { ghostBtn } from '../../lib/ui'
import type { WorkspaceInfo } from '../../hooks/useData'
import { TOUR_EVENT } from './WelcomeTour'

function Item({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-xl bg-white p-4 shadow-sm dark:bg-slate-800">
      <summary className="cursor-pointer select-none font-medium marker:text-indigo-600">{title}</summary>
      <div className="mt-3 space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{children}</div>
    </details>
  )
}

export default function HelpPage({ info }: { info: NonNullable<WorkspaceInfo> }) {
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Aide</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Comment ça marche, en quelques lignes. Clique sur une question pour la lire.</p>
      <button className={ghostBtn + ' mt-3'} onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))}>Revoir la visite de bienvenue</button>

      <div className="mt-5 flex flex-col gap-3">
        <Item title="Assigner une tâche à quelqu'un" open>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Ouvre un projet, puis clique sur <strong>« + Tâche »</strong> (ou sur une tâche existante).</li>
            <li>Dans <strong>« Responsables »</strong>, clique sur le nom de chaque personne concernée : un nom coloré veut dire qu'elle est assignée.</li>
            <li>Clique sur <strong>« Enregistrer »</strong>. Les personnes assignées reçoivent une notification.</li>
          </ol>
          <p>Une personne n'apparaît dans la liste qu'après avoir créé son compte et rejoint l'espace avec le code d'invitation.</p>
        </Item>
        <Item title="Cocher sa part d'une tâche">
          <p>Dans une tâche, le bloc <strong>« Avancement par personne »</strong> montre chaque responsable. Chacun coche <em>sa</em> part (avec une note si besoin) : on voit qui l'a faite et quand. Quand tout le monde a coché, la tâche passe en « Terminé ». Le rond à gauche d'une tâche dans une liste coche aussi ta part.</p>
        </Item>
        <Item title="Le calendrier et les événements importants">
          <p>Le calendrier commence le <strong>4 janvier 2027</strong>. Clique sur un jour (ou sur « Événement important ») pour ajouter un rendu, un oral, une réunion… Il apparaît en orange avec une étoile pour toute l'équipe.</p>
        </Item>
        <Item title="Mon emploi du temps">
          <p>Dans <strong>« Mon profil »</strong>, colle le lien de ton emploi du temps (NetYpareo). Il n'est visible que par toi : les autres ne voient pas tes cours.</p>
        </Item>
        <Item title="Le chat">
          <p>Un canal général pour tout le monde, et un canal par projet. Écris <strong>@</strong> pour mentionner quelqu'un, il reçoit une notification ; <strong>@tous</strong> prévient toute l'équipe. « Suivre ce canal » te prévient de chaque nouveau message.</p>
          <p>Le bouton <strong>📊</strong> à côté de « Envoyer » crée un <strong>sondage</strong> (une date de réunion, un choix à trancher) : chacun clique sur son choix, les résultats se mettent à jour en direct. Son auteur ou un administrateur peut le clore.</p>
        </Item>
        <Item title="Les fichiers">
          <p>Les fichiers sont rangés dans le Google Drive du groupe, avec un dossier par projet. Tu peux créer des dossiers, déplacer par glisser-déposer et chercher un fichier. Les grosses images sont compressées à l'envoi (case à cocher en haut de la page) ; « Optimiser le stockage » libère de la place.</p>
        </Item>
        <Item title="Les notes">
          <p>Les notes se modifient à plusieurs en même temps, comme dans un document partagé. Après une réunion : sélectionne une phrase (ou place-toi sur la ligne) puis clique sur <strong>« ➕ Tâche »</strong> dans la barre du haut pour la transformer en tâche.</p>
        </Item>
        <Item title="Les pastilles rouges">
        <p>Elles comptent ce que les autres ont ajouté et que tu n'as pas encore vu : messages, publications, tâches qu'on t'attribue, événements, idées, fichiers, notes, nouveaux membres.</p>
        <p>La pastille disparaît dès que tu ouvres la page concernée, sur tous tes appareils. Pour le chat, il faut ouvrir la discussion.</p>
          <p>Une fois sur la page, ce qui est nouveau porte l'étiquette <strong>« Nouveau »</strong>. Le total s'affiche aussi sur l'icône de l'appli quand ton appareil le permet.</p>
      </Item>
        <Item title="Qui a lu mon message ?">
          <p>« Vu par » s'affiche sous le dernier message et sous les messages épinglés. Pour un autre message, touche l'œil <strong>👁️</strong> à côté de lui.</p>
        </Item>
        <Item title="Partager un lien depuis le téléphone">
          <p>Sur <strong>Android</strong>, avec l'appli installée : dans Instagram, Google ou une autre appli, « Partager » puis « BP ». Le lien arrive dans la zone de publication de l'Actualité ; il reste à toucher « Publier ». L'iPhone ne le permet pas : copie le lien puis colle-le.</p>
        </Item>
        <Item title="Les notifications">
          <p>La cloche regroupe tout. Dans <strong>« Notifications → Préférences »</strong>, choisis ce que tu reçois par e-mail et sur ton téléphone, et règle tes <strong>heures calmes</strong> (pas d'e-mail ni de notification téléphone la nuit). Pour les notifications sur iPhone, ajoute d'abord l'appli à l'écran d'accueil.</p>
        </Item>
        <Item title="Installer l'appli">
          <p>Sur ordinateur : télécharge l'appli Windows ou Mac depuis la bannière d'accueil. Sur téléphone : dans le navigateur, menu « Installer l'application » (ou « Sur l'écran d'accueil » sur iPhone).</p>
        </Item>
        <Item title="La charge de l'équipe">
          <p>Sur la page <strong>Équipe</strong>, chaque personne a une barre : tâches ouvertes, à rendre cette semaine, en retard. C'est utile pour répartir le travail équitablement.</p>
        </Item>
        <Item title="Dupliquer un projet">
          <p>Sur la page d'un projet, <strong>« Dupliquer »</strong> copie sa structure (tâches, sous-tâches, dépendances) vers un nouveau projet, sans les dates ni les responsables : pratique pour repartir d'une même trame.</p>
        </Item>
        <Item title="Absences et examens">
          <p>Dans le <strong>Calendrier</strong>, <strong>« Mes absences »</strong> te permet d'indiquer quand tu es peu disponible (examens, stage, vacances). L'équipe le voit dans le calendrier, sur l'accueil et sur la page Équipe, et un avertissement apparaît quand on t'assigne une tâche dont la deadline tombe pendant une absence.</p>
        </Item>
        <Item title="Boîte à idées">
          <p>Dans <strong>« Idées »</strong>, chacun propose une idée (nom du produit, cible, stratégie…) et l'équipe vote avec le pouce. <strong>« Retenir → tâche »</strong> transforme une idée en tâche du projet de ton choix.</p>
        </Item>
        <Item title="Je suis bloqué(e)">
          <p>Dans une tâche, la section <strong>« Blocage »</strong> permet de dire ce qui t'empêche d'avancer. L'équipe est prévenue, la tâche porte une étiquette « Bloquée » et apparaît sur l'accueil jusqu'à ce que tu cliques sur « C'est débloqué ».</p>
        </Item>
        <Item title="Tâches répétées">
          <p>Dans une tâche (avec une deadline), <strong>« Répéter »</strong> programme une récurrence : chaque semaine, toutes les 2 semaines ou chaque mois. Quand tu termines la tâche, la suivante est créée toute seule, avec les mêmes responsables.</p>
        </Item>
        <Item title="Ajouter une tâche en deux secondes">
          <p>Tape <strong>n</strong> n'importe où (ou clique sur <strong>« Nouvelle tâche »</strong> en haut ou dans le menu) : une petite fenêtre te demande le titre, le projet et la deadline.</p>
        </Item>
        <Item title="Me rappeler">
          <p>Dans une tâche, <strong>« Me rappeler »</strong> programme une notification rien que pour toi : dans 1 h, demain 9 h ou à l'heure de ton choix.</p>
        </Item>
        <Item title="Épingler un message">
          <p>Passe la souris sur un message du chat et clique sur <strong>📌</strong> : il reste affiché en haut du canal (une consigne, un lien, un code…).</p>
        </Item>
        <Item title="Le menu et les onglets">
          <p>Le menu s’ouvre en cliquant sur le <strong>logo</strong> en haut à gauche. Certaines pages sont rangées en onglets : <strong>Actualité</strong> avec Accueil, <strong>Gantt</strong> avec Calendrier, <strong>Idées</strong> avec Chat, <strong>Notes</strong> avec Fichiers, <strong>Bilan</strong> et <strong>Corbeille</strong> avec Équipe. Le <strong>Dossier BP</strong> est un onglet du projet « Business Project ».</p>
        </Item>
        <Item title="Répartir les tâches">
          <p>Dans un projet, l’onglet <strong>« Répartir »</strong> liste les tâches ouvertes : un clic sur un prénom attribue la tâche, un second clic la retire. Le compteur en haut montre la charge de chacun.</p>
        </Item>
        <Item title="Compte rendu de réunion">
          <p>Dans <strong>Notes</strong> (ou l’onglet Notes d’un projet), le bouton <strong>« Compte rendu de réunion »</strong> demande les présents, les décisions et les actions. Il crée la note, et chaque action devient une tâche, attribuée et datée.</p>
        </Item>
        <Item title="Être prévenu de l’Actualité">
          <p>Tu reçois une notification quand un collègue publie, ou commente une publication à toi (ou que tu as commentée). Tu peux la couper dans les préférences de notifications.</p>
        </Item>
        <Item title="Jalons sur le Gantt">
          <p>Dans le calendrier, quand tu crées un événement important, coche <strong>« Jalon »</strong> : il apparaît aussi sur le Gantt avec un ◆ (rendu du dossier, oral, dépôt…).</p>
        </Item>
        <Item title="Corbeille">
          <p>Une tâche, une note ou un projet supprimé va dans la <strong>Corbeille</strong> (onglet de la page Équipe) pendant 30 jours. Tu peux le <strong>restaurer</strong> en un clic. Tu ne vois que ce que tu as supprimé, les administrateurs voient tout. Les messages d'un canal de projet supprimé ne sont pas récupérables.</p>
        </Item>
        <Item title="Créer et assigner une tâche rapidement">
          <p>Dans <strong>« Mes tâches »</strong>, la barre du haut crée une tâche en quelques secondes : tape le titre, choisis le projet, clique sur <strong>Demain</strong>, <strong>Vendredi</strong>… pour la deadline, puis sur les prénoms de ceux qui s'en occupent. <strong>Entrée</strong> pour créer ; le projet et les responsables restent choisis pour en enchaîner plusieurs. La touche <strong>n</strong> ouvre le même formulaire depuis n'importe où.</p>
        </Item>
        <Item title="Ajouter une partie ou un jalon dans le Gantt">
          <p>Sur la page <strong>Gantt</strong>, le bouton <strong>« Partie »</strong> ajoute une barre (nom, début, fin, responsables, et « commence après » pour la relier à une autre). Le bouton <strong>« Jalon »</strong> pose une date clé (un rendu, un oral) qui apparaît aussi dans le calendrier.</p>
        </Item>
        <Item title="Archiver ou supprimer un projet">
          <p>Dans la liste des projets, clique sur les <strong>« … »</strong> à droite du nom. <strong>Archiver</strong> le cache sans rien perdre (retrouve-le sous « Archivés »). Un projet dont toutes les tâches sont terminées est aussi <strong>archivé tout seul</strong>, 14 jours après sa date de rendu (un projet sans date de rendu reste affiché). Si tu le désarchives, il le reste. Une case permet de compresser au passage les images du projet pour gagner de la place. <strong>Supprimer</strong> est réservé aux administrateurs et demande de cocher la confirmation.</p>
        </Item>
        <Item title="Publier dans le fil d'actualité">
          <p>Dans <strong>« Actualité »</strong>, écris dans <strong>« Quoi de neuf ? »</strong>, ajoute si tu veux un <strong>raccourci</strong> (l'aperçu s'affiche) ou une <strong>photo</strong>, puis <strong>Publier</strong>. Chacun peut aimer et commenter. Les photos sont rangées dans Fichiers, dossier <strong>Général › Publications</strong>.</p>
        </Item>
        <Item title="Raccourcis vers Canva, un document ou un Excel partagé">
          <p>Dans <strong>« Fichiers »</strong>, ouvre le dossier voulu puis <strong>« Ajouter un raccourci »</strong> : choisis Canva, document ou Excel et colle le lien de partage. Le raccourci se range comme un fichier ; <strong>Ouvrir ↗</strong> t'y emmène. Ça marche aussi pour un fichier trop lourd à envoyer. La page <strong>« Dossier BP », onglet « Raccourcis »</strong>, les réunit tous. Pour que l'équipe puisse modifier un document, autorise la modification au moment du partage.</p>
        </Item>
        <Item title="Vérifier que les notifications arrivent">
          <p>Clique sur la cloche, ouvre les préférences de notifications, active les notifications sur ton appareil puis <strong>« M'envoyer un test »</strong>. La page <strong>« Équipe »</strong> montre qui les a activées.</p>
        </Item>
        <Item title="Dossier Business Plan">
          <p>L’onglet <strong>« Dossier BP »</strong> du projet « Business Project » réunit tout pour préparer le rendu écrit (10 février) et la soutenance (17 février) :</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Échéances</strong> : compte à rebours, checklists des consignes (32 pages, police, sommaire…) et le <strong>modèle</strong> qui ajoute d’un clic les tâches du dossier dans « Business Project ».</li>
            <li><strong>Auto-évaluation</strong> : la grille de l'école, critère par critère. On voit le total sur 200, la note sur 20 et où gagner des points.</li>
            <li><strong>Carte d'identité</strong> et <strong>Chiffres clés</strong> : les infos du projet, remplies à plusieurs, qui s'enregistrent toutes seules.</li>
            <li><strong>Questions du jury</strong> : les questions probables et les réponses préparées.</li>
            <li><strong>Répétition d'oral</strong> : un chrono de 20 minutes qui montre qui parle combien de temps.</li>
          </ul>
        </Item>
        <Item title="Bilan">
          <p>La page <strong>« Bilan »</strong> résume le travail de l'équipe : tâches terminées, rendues dans les temps, deadlines repoussées, meilleure semaine. Sans classement individuel. Le bouton « Imprimer / PDF » en fait un document.</p>
        </Item>
        <Item title="Raccourcis clavier">
          <p>Tape <strong>g</strong> puis une lettre pour aller quelque part (par exemple <strong>g</strong> puis <strong>t</strong> = Mes tâches). Tape <strong>?</strong> pour voir la liste. Ça ne marche pas quand tu écris dans un champ.</p>
        </Item>
        <Item title="Retrouver quelque chose">
          <p>Le champ <strong>« Rechercher »</strong> en haut à gauche (raccourci Ctrl+K) cherche dans les tâches, messages, notes, fichiers et designs Canva.</p>
        </Item>
        {info.role === 'admin' && (
          <Item title="Pour les administrateurs">
            <ul className="list-disc space-y-1 pl-5">
              <li><strong>Inviter</strong> : Équipe → « Copier le message d’invitation » ou « Envoyer sur WhatsApp ». Le lien remplit le code tout seul. Quand l'équipe est au complet, clique sur « Changer le code » : l'ancien ne marche plus.</li>
              <li><strong>Nommer un deuxième administrateur</strong> : Équipe → liste des membres → « Nommer admin ». Il doit toujours en rester au moins un.</li>
              <li><strong>Sauvegardes</strong> : l'appli se sauvegarde toute seule chaque dimanche (les 8 dernières sont gardées). Équipe → « Sauvegardes » permet aussi d'en faire une tout de suite, de la télécharger, ou de la <strong>restaurer</strong> : « Restaurer… » montre ce qui peut être récupéré (tâches, messages, notes… supprimés par erreur) puis le remet, sans rien supprimer ni modifier de ce qui existe.</li>
            </ul>
          </Item>
        )}
      </div>
    </div>
  )
}
