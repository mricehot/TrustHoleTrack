-- Lembretes manuais da página Início (compartilhados com a equipe da empresa, como as anotações).
create table if not exists public.lembretes_manuais (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.empresas(id),
  projeto text not null default '',
  titulo text not null check (char_length(titulo) between 1 and 120),
  texto text not null default '' check (char_length(texto) <= 2000),
  prazo date,
  fixado boolean not null default false,
  feito boolean not null default false,
  feito_por text,
  feito_em timestamptz,
  criado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists lembretes_manuais_empresa_idx on public.lembretes_manuais(empresa_id, criado_em desc);
create trigger trg_preencher_empresa before insert on public.lembretes_manuais for each row execute function public.preencher_empresa_id();
alter table public.lembretes_manuais enable row level security;
create policy "somente empresa lembretes_manuais" on public.lembretes_manuais for all to authenticated
  using (empresa_id = (select public.empresa_do_usuario_atual()))
  with check (empresa_id = (select public.empresa_do_usuario_atual()));
alter publication supabase_realtime add table public.lembretes_manuais;
