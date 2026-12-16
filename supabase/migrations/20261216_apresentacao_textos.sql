-- Texto do último slide da apresentação (dificuldades, oportunidades, próximos passos): guardado na nuvem para não sumir ao trocar de período, projeto ou aparelho.
create table if not exists public.apresentacao_textos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.empresas(id),
  chave text not null check (char_length(chave) <= 200),
  dif text not null default '' check (char_length(dif) <= 4000),
  acoes text not null default '' check (char_length(acoes) <= 4000),
  passos text not null default '' check (char_length(passos) <= 4000),
  atualizado_em timestamptz not null default now(),
  unique (empresa_id, chave)
);
create trigger trg_preencher_empresa before insert on public.apresentacao_textos for each row execute function public.preencher_empresa_id();
alter table public.apresentacao_textos enable row level security;
create policy "somente empresa apresentacao_textos" on public.apresentacao_textos for all to authenticated
  using (empresa_id = (select public.empresa_do_usuario_atual()))
  with check (empresa_id = (select public.empresa_do_usuario_atual()));

-- Motivo de cada realce parado (id do realce -> texto), mostrado no slide "Frentes paradas".
alter table public.apresentacao_textos add column if not exists motivos jsonb not null default '{}'::jsonb;
