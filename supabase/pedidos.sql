-- =====================================================================
-- Venda por cliente (pedidos). Para quem já rodou o schema.sql antes.
-- Rode no Supabase: SQL Editor > New query > Run. Pode rodar de novo.
-- =====================================================================
create table if not exists public.pedidos (
  id         uuid primary key default gen_random_uuid(),
  data       date not null default (now() at time zone 'America/Sao_Paulo')::date,
  numero     int  not null,
  cliente    text,
  created_at timestamptz not null default now()
);
create index if not exists pedidos_data_idx on public.pedidos (data);

alter table public.vendas add column if not exists pedido_id uuid references public.pedidos(id) on delete cascade;
create index if not exists vendas_pedido_idx on public.vendas (pedido_id);

alter table public.pedidos enable row level security;
drop policy if exists "permitidos_tudo" on public.pedidos;
create policy "permitidos_tudo" on public.pedidos for all to authenticated
  using (public.usuario_permitido()) with check (public.usuario_permitido());

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pedidos'
  ) then
    alter publication supabase_realtime add table public.pedidos;
  end if;
end $$;
