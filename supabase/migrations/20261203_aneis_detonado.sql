alter table public.aneis add column if not exists detonado boolean not null default false, add column if not exists detonado_em timestamptz, add column if not exists detonado_por text;
