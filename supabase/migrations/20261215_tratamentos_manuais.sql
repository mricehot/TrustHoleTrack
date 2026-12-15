-- Tratamentos registrados à mão (feitos fora do sistema / sem leque no checklist). Entram nos totais de tratados do fechamento e da apresentação.
create table if not exists public.tratamentos_manuais (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.empresas(id),
  projeto text not null default '',
  realce text not null default '' check (char_length(realce) <= 120),
  leque text not null default '' check (char_length(leque) <= 120),
  qtd integer not null default 1 check (qtd >= 1 and qtd <= 500),
  data date not null,
  metragem numeric not null default 0 check (metragem >= 0),
  tratado_por text not null default '' check (char_length(tratado_por) <= 60),
  observacao text not null default '' check (char_length(observacao) <= 400),
  criado_por text,
  criado_em timestamptz not null default now()
);
create index if not exists tratamentos_manuais_empresa_data_idx on public.tratamentos_manuais(empresa_id, data desc);
create trigger trg_preencher_empresa before insert on public.tratamentos_manuais for each row execute function public.preencher_empresa_id();
alter table public.tratamentos_manuais enable row level security;
create policy "somente empresa tratamentos_manuais" on public.tratamentos_manuais for all to authenticated
  using (empresa_id = (select public.empresa_do_usuario_atual()))
  with check (empresa_id = (select public.empresa_do_usuario_atual()));
alter publication supabase_realtime add table public.tratamentos_manuais;
