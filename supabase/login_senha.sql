-- =====================================================================
-- Login com senha: só e-mails de usuarios_permitidos conseguem criar conta.
-- Rode no Supabase: SQL Editor > New query > Run. Pode rodar de novo.
-- (Também está no final do schema.sql.)
-- =====================================================================
create or replace function public.bloquear_cadastro_nao_liberado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.usuarios_permitidos where lower(email) = lower(new.email)
  ) then
    raise exception 'nao_liberado: % nao esta em usuarios_permitidos', new.email;
  end if;
  return new;
end;
$$;

drop trigger if exists so_liberados_criam_conta on auth.users;
create trigger so_liberados_criam_conta
  before insert on auth.users
  for each row execute function public.bloquear_cadastro_nao_liberado();
