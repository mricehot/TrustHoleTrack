-- Cadastro de novos usuários com aprovação do gestor.
-- Quem cria conta na tela de login entra com um profile SEM empresa: pelas políticas (RLS)
-- ele não enxerga nenhum dado até um gestor liberar. O gestor libera (ou recusa) pelo app.

-- 1. Todo usuário novo do Auth ganha um profile pendente (empresa_id nulo, papel técnico).
create or replace function public.criar_profile_novo_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists ao_criar_usuario_auth on auth.users;
create trigger ao_criar_usuario_auth after insert on auth.users
  for each row execute function public.criar_profile_novo_usuario();

-- 2. Gestor: lista quem pediu acesso.
create or replace function public.listar_solicitacoes_acesso()
returns table(id uuid, email text, nome text, criado_em timestamptz)
language plpgsql stable security definer set search_path = 'public', 'auth' as $$
begin
  if not public.eh_gestor() then raise exception 'somente gestor'; end if;
  return query
    select p.id, p.email, coalesce(u.raw_user_meta_data->>'nome', '')::text, p.criado_em
    from public.profiles p join auth.users u on u.id = p.id
    where p.empresa_id is null order by p.criado_em;
end $$;

-- 3. Gestor: libera o acesso (vincula à empresa dele e define o papel).
create or replace function public.liberar_usuario(p_usuario uuid, p_papel text default 'tecnico')
returns void language plpgsql security definer set search_path = 'public' as $$
declare v_emp uuid := public.empresa_do_usuario_atual();
begin
  if not public.eh_gestor() then raise exception 'somente gestor'; end if;
  if p_papel not in ('gestor', 'tecnico') then raise exception 'papel invalido'; end if;
  update public.profiles set empresa_id = v_emp, papel = p_papel where id = p_usuario and empresa_id is null;
  if not found then raise exception 'solicitacao nao encontrada'; end if;
end $$;

-- 4. Gestor: recusa (apaga a conta que ainda não foi liberada).
create or replace function public.recusar_solicitacao(p_usuario uuid)
returns void language plpgsql security definer set search_path = 'public', 'auth' as $$
begin
  if not public.eh_gestor() then raise exception 'somente gestor'; end if;
  if not exists (select 1 from public.profiles where id = p_usuario and empresa_id is null) then raise exception 'solicitacao nao encontrada'; end if;
  delete from public.profiles where id = p_usuario;
  delete from auth.users where id = p_usuario;
end $$;

revoke all on function public.listar_solicitacoes_acesso() from public, anon;
revoke all on function public.liberar_usuario(uuid, text) from public, anon;
revoke all on function public.recusar_solicitacao(uuid) from public, anon;
grant execute on function public.listar_solicitacoes_acesso() to authenticated;
grant execute on function public.liberar_usuario(uuid, text) to authenticated;
grant execute on function public.recusar_solicitacao(uuid) to authenticated;
