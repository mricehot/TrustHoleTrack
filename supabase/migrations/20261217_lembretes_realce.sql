-- Lembrete atrelado a um realce (id do realce; o nome vem da lista de realces).
alter table public.lembretes add column if not exists realce_id text;
