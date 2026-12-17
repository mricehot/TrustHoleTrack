-- Produção por equipe: equipe que fez o azimute do furo (perfilagem e topografia já tinham).
alter table public.checklist_furos add column if not exists equipe_azimute_id uuid references public.equipes(id) on delete set null;
