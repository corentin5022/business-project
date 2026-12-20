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
          <p>Un canal général pour tout le monde, et un canal par projet. Écris <strong>@</strong> pour mentionner quelqu'un, il reçoit une notification. « Suivre ce canal » te prévient de chaque nouveau message.</p>
        </Item>
        <Item title="Les fichiers">
          <p>Les fichiers sont rangés dans le Google Drive du groupe, avec un dossier par projet. Tu peux créer des dossiers, déplacer par glisser-déposer et chercher un fichier. Les grosses images sont compressées à l'envoi (case à cocher en haut de la page) ; « Optimiser le stockage » libère de la place.</p>
        </Item>
        <Item title="Les notes">
          <p>Les notes se modifient à plusieurs en même temps, comme dans un document partagé.</p>
        </Item>
        <Item title="Les notifications">
          <p>La cloche regroupe tout. Dans <strong>« Notifications → Préférences »</strong>, choisis ce que tu reçois par e-mail et sur ton téléphone. Pour les notifications sur iPhone, ajoute d'abord l'appli à l'écran d'accueil.</p>
        </Item>
        <Item title="Installer l'appli">
          <p>Sur ordinateur : télécharge l'appli Windows ou Mac depuis la bannière d'accueil. Sur téléphone : dans le navigateur, menu « Installer l'application » (ou « Sur l'écran d'accueil » sur iPhone).</p>
        </Item>
        <Item title="Retrouver quelque chose">
          <p>Le champ <strong>« Rechercher »</strong> en haut à gauche (raccourci Ctrl+K) cherche dans les tâches, messages, notes, fichiers et designs Canva.</p>
        </Item>
        {info.role === 'admin' && (
          <Item title="Pour les administrateurs">
            <ul className="list-disc space-y-1 pl-5">
              <li><strong>Inviter</strong> : Équipe → code d'invitation, à donner à chaque camarade. Quand l'équipe est au complet, clique sur « Changer le code » : l'ancien ne marche plus.</li>
              <li><strong>Nommer un deuxième administrateur</strong> : Équipe → liste des membres → « Nommer admin ». Il doit toujours en rester au moins un.</li>
              <li><strong>Sauvegardes</strong> : l'appli se sauvegarde toute seule chaque dimanche (les 8 dernières sont gardées). Équipe → « Sauvegardes » permet aussi d'en faire une tout de suite, de la télécharger, ou de la <strong>restaurer</strong> : « Restaurer… » montre ce qui peut être récupéré (tâches, messages, notes… supprimés par erreur) puis le remet, sans rien supprimer ni modifier de ce qui existe.</li>
            </ul>
          </Item>
        )}
      </div>
    </div>
  )
}
