-- =====================================================================
-- Espetinho do Paulinho — schema + dados iniciais
-- Rode este arquivo inteiro no Supabase: SQL Editor > New query > Run.
-- Pode rodar de novo sem problema (não duplica dados).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Quem pode usar o app (login por e-mail mágico)
-- ---------------------------------------------------------------------
create table if not exists public.usuarios_permitidos (
  email text primary key
);

create or replace function public.usuario_permitido()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.usuarios_permitidos
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------------------------------------------------------------------
-- Configurações (um único registro, id = 1)
-- ---------------------------------------------------------------------
create table if not exists public.configuracoes (
  id                 int primary key default 1 check (id = 1),
  meta_lucro_mensal  numeric(12,2) not null default 2500,
  dias_trabalho_mes  int           not null default 20 check (dias_trabalho_mes > 0),
  preco_base_espetos numeric(12,2) not null default 6,
  margem_desejada    numeric(5,4)  not null default 0.5 check (margem_desejada >= 0 and margem_desejada < 1),
  dias_entre_compras int           not null default 3 check (dias_entre_compras > 0),
  updated_at         timestamptz   not null default now()
);

-- ---------------------------------------------------------------------
-- Produtos
-- ---------------------------------------------------------------------
create table if not exists public.produtos (
  id                  uuid primary key default gen_random_uuid(),
  nome                text not null,
  tipo                text not null check (tipo in ('Espeto', 'Bebida', 'Insumo')),
  preco_pacote        numeric(12,2) not null check (preco_pacote >= 0),
  unidades_por_pacote int  not null check (unidades_por_pacote > 0),
  preco_venda         numeric(12,2),
  proporcao_venda     int check (proporcao_venda is null or proporcao_venda >= 0),
  ativo               boolean not null default true,
  ordem               int not null default 0,
  created_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Compras
-- ---------------------------------------------------------------------
create table if not exists public.compras (
  id         uuid primary key default gen_random_uuid(),
  data       date not null default (now() at time zone 'America/Sao_Paulo')::date,
  produto_id uuid not null references public.produtos(id) on delete restrict,
  pacotes    numeric(10,3) not null check (pacotes > 0),
  valor_pago numeric(12,2) not null check (valor_pago >= 0),
  created_at timestamptz not null default now()
);
create index if not exists compras_data_idx on public.compras (data);

-- ---------------------------------------------------------------------
-- Pedidos (cada cliente atendido)
-- ---------------------------------------------------------------------
create table if not exists public.pedidos (
  id         uuid primary key default gen_random_uuid(),
  data       date not null default (now() at time zone 'America/Sao_Paulo')::date,
  numero     int  not null,
  cliente    text,
  created_at timestamptz not null default now()
);
create index if not exists pedidos_data_idx on public.pedidos (data);

-- ---------------------------------------------------------------------
-- Vendas (preço e custo gravados no momento da venda)
-- ---------------------------------------------------------------------
create table if not exists public.vendas (
  id             uuid primary key default gen_random_uuid(),
  data           date not null default (now() at time zone 'America/Sao_Paulo')::date,
  produto_id     uuid not null references public.produtos(id) on delete restrict,
  quantidade     int  not null check (quantidade > 0),
  preco_unitario numeric(12,2) not null,
  custo_unitario numeric(12,4) not null,
  created_at     timestamptz not null default now()
);
create index if not exists vendas_data_idx on public.vendas (data);
alter table public.vendas add column if not exists pedido_id uuid references public.pedidos(id) on delete cascade;
create index if not exists vendas_pedido_idx on public.vendas (pedido_id);

-- ---------------------------------------------------------------------
-- Segurança: só e-mails da tabela usuarios_permitidos leem e gravam
-- ---------------------------------------------------------------------
alter table public.usuarios_permitidos enable row level security;
alter table public.configuracoes       enable row level security;
alter table public.produtos            enable row level security;
alter table public.compras             enable row level security;
alter table public.vendas              enable row level security;
alter table public.pedidos             enable row level security;

do $$
declare t text;
begin
  foreach t in array array['configuracoes', 'produtos', 'compras', 'pedidos', 'vendas'] loop
    execute format('drop policy if exists "permitidos_tudo" on public.%I', t);
    execute format(
      'create policy "permitidos_tudo" on public.%I for all to authenticated
         using (public.usuario_permitido()) with check (public.usuario_permitido())', t);
  end loop;
end $$;

drop policy if exists "ver_proprio_email" on public.usuarios_permitidos;
create policy "ver_proprio_email" on public.usuarios_permitidos
  for select to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- Atualização em tempo real entre aparelhos
do $$
declare t text;
begin
  foreach t in array array['configuracoes', 'produtos', 'compras', 'pedidos', 'vendas'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- Dados iniciais (só entram se as tabelas estiverem vazias)
-- =====================================================================
insert into public.configuracoes (id) values (1) on conflict (id) do nothing;

insert into public.produtos (nome, tipo, preco_pacote, unidades_por_pacote, preco_venda, proporcao_venda, ordem)
select * from (values
  ('Espeto de carne',          'Espeto',  3.50,  1, null::numeric, 30,   1),
  ('Kafta',                    'Espeto',  3.00,  1, null,          10,   2),
  ('Linguiça',                 'Espeto',  3.00,  1, null,          10,   3),
  ('Frango',                   'Espeto',  3.00,  1, null,          10,   4),
  ('Coração',                  'Espeto',  3.00,  1, null,          20,   5),
  ('Medalhão',                 'Espeto', 35.99, 10, null,          10,   6),
  ('Queijo coalho',            'Espeto', 22.99,  7, null,           7,   7),
  ('Pão de alho',              'Espeto', 17.50,  5, null,          10,   8),
  ('Coca-Cola 200ml',          'Bebida', 25.08, 12, 4.00,          24,   9),
  ('Brahma lata 350ml',        'Bebida', 59.22, 18, 5.00,          18,  10),
  ('Skol lata',                'Bebida', 38.28, 12, 5.00,          24,  11),
  ('Guaraná Antarctica lata',  'Bebida', 33.49, 12, 5.00,          12,  12),
  ('Água mineral',             'Bebida', 11.88, 12, 2.50,          12,  13),
  ('Refri 2L (copo 440ml)',    'Bebida', 22.14, 24, 4.00,          24,  14),
  ('Papel alumínio',           'Insumo',  8.69,  1, null,        null::int, 15),
  ('Papel toalha',             'Insumo',  2.99,  1, null,          null, 16),
  ('Copo 440ml (pct 50)',      'Insumo', 14.99, 50, null,          null, 17),
  ('Canudo (pct)',             'Insumo',  9.99,  1, null,          null, 18),
  ('Carvão',                   'Insumo',  9.00,  1, null,          null, 19)
) as v(nome, tipo, preco_pacote, unidades_por_pacote, preco_venda, proporcao_venda, ordem)
where not exists (select 1 from public.produtos);

insert into public.compras (data, produto_id, pacotes, valor_pago)
select date '2026-12-10', p.id, v.pacotes, v.valor
from (values
  ('Papel alumínio',          2,  17.38),
  ('Coca-Cola 200ml',         2,  50.16),
  ('Brahma lata 350ml',       1,  59.22),
  ('Skol lata',               2,  76.56),
  ('Guaraná Antarctica lata', 1,  33.49),
  ('Papel toalha',            3,   8.97),
  ('Copo 440ml (pct 50)',     1,  14.99),
  ('Canudo (pct)',            1,   9.99),
  ('Água mineral',            1,  11.88),
  ('Refri 2L (copo 440ml)',   1,  22.14),
  ('Espeto de carne',        30, 105.00),
  ('Kafta',                  10,  30.00),
  ('Linguiça',               10,  30.00),
  ('Frango',                 10,  30.00),
  ('Coração',                20,  60.00),
  ('Medalhão',                1,  35.99),
  ('Queijo coalho',           1,  22.99),
  ('Pão de alho',             2,  35.00),
  ('Carvão',                   5,  45.00)
) as v(nome, pacotes, valor)
join public.produtos p on p.nome = v.nome
where not exists (select 1 from public.compras);

-- =====================================================================
-- Só e-mails liberados conseguem criar conta (login com senha)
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

-- =====================================================================
-- IMPORTANTE: libere os e-mails que vão usar o app (troque abaixo e rode)
-- =====================================================================
-- insert into public.usuarios_permitidos (email) values
--   ('email-do-paulinho@exemplo.com'),
--   ('email-do-irmao@exemplo.com')
-- on conflict do nothing;
