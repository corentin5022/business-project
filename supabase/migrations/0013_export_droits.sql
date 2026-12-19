-- L'export (Edge Function « drive ») lit les données avec le rôle « service_role » : il lui faut un droit de lecture explicite.
grant select on public.workspaces, public.workspace_members, public.profiles, public.projects, public.tasks,
  public.task_assignees, public.subtasks, public.task_comments, public.task_deadline_history, public.task_dependencies,
  public.channels, public.messages, public.message_reactions, public.notes, public.canva_links, public.files
  to service_role;
