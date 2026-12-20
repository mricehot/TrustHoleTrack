-- Imagens do tratamento (Relatório 2D: geral do realce, leque e tabela) compartilhadas na nuvem entre quem faz o relatório.
create table if not exists public.tratamento_imagens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references public.empresas(id),
  chave text not null check (char_length(chave) <= 200),
  path text not null,
  w integer, h integer,
  tipo text,
  usada_em timestamptz,
  atualizado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now(),
  unique (empresa_id, chave)
);
create trigger trg_preencher_empresa before insert on public.tratamento_imagens for each row execute function public.preencher_empresa_id();
alter table public.tratamento_imagens enable row level security;
create policy "somente empresa tratamento_imagens" on public.tratamento_imagens for all to authenticated
  using (empresa_id = (select public.empresa_do_usuario_atual()))
  with check (empresa_id = (select public.empresa_do_usuario_atual()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tratamento-imagens', 'tratamento-imagens', false, 15728640, array['image/png','image/jpeg'])
on conflict (id) do nothing;
create policy "tratamento img - ler da empresa" on storage.objects for select to authenticated
  using (bucket_id = 'tratamento-imagens' and (storage.foldername(name))[1] = (select public.empresa_do_usuario_atual())::text);
create policy "tratamento img - enviar da empresa" on storage.objects for insert to authenticated
  with check (bucket_id = 'tratamento-imagens' and (storage.foldername(name))[1] = (select public.empresa_do_usuario_atual())::text);
create policy "tratamento img - trocar da empresa" on storage.objects for update to authenticated
  using (bucket_id = 'tratamento-imagens' and (storage.foldername(name))[1] = (select public.empresa_do_usuario_atual())::text)
  with check (bucket_id = 'tratamento-imagens' and (storage.foldername(name))[1] = (select public.empresa_do_usuario_atual())::text);
create policy "tratamento img - apagar da empresa" on storage.objects for delete to authenticated
  using (bucket_id = 'tratamento-imagens' and (storage.foldername(name))[1] = (select public.empresa_do_usuario_atual())::text);
