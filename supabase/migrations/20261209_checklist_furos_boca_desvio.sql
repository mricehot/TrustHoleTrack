-- Diferença da boca do furo (levantado − projeto), vinda da Conferência de Bocas. Planta e 3D são calculados na tela.
alter table public.checklist_furos
  add column if not exists boca_dx numeric,
  add column if not exists boca_dy numeric,
  add column if not exists boca_dz numeric,
  add column if not exists boca_em timestamptz;
