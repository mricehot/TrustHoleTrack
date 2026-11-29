alter table public.checklist_furos
  add column if not exists leste numeric,
  add column if not exists norte numeric,
  add column if not exists cota numeric,
  add column if not exists mergulho numeric;

create table if not exists public.furo_survey (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid,
  checklist_furo_id uuid not null references public.checklist_furos(id) on delete cascade,
  profundidade numeric not null check (profundidade >= 0),
  azimute numeric,
  mergulho numeric,
  criado_em timestamptz not null default now()
);
create index if not exists furo_survey_furo_idx on public.furo_survey(checklist_furo_id);
alter table public.furo_survey enable row level security;
create policy "furo_survey select" on public.furo_survey for select to authenticated using (empresa_id = (select public.empresa_do_usuario_atual()));
create policy "furo_survey insert" on public.furo_survey for insert to authenticated with check (empresa_id = (select public.empresa_do_usuario_atual()));
create policy "furo_survey update" on public.furo_survey for update to authenticated using (empresa_id = (select public.empresa_do_usuario_atual())) with check (empresa_id = (select public.empresa_do_usuario_atual()));
create policy "furo_survey delete" on public.furo_survey for delete to authenticated using (empresa_id = (select public.empresa_do_usuario_atual()));
create trigger trg_preencher_empresa before insert on public.furo_survey for each row execute function public.preencher_empresa_id();
