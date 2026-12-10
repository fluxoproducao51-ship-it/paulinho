-- Adiciona o carvão (insumo) e a compra de 10/12/2026: 5 sacos x R$ 9,00 = R$ 45,00.
-- Para quem já rodou o schema.sql antes. Pode rodar de novo sem duplicar.
insert into public.produtos (nome, tipo, preco_pacote, unidades_por_pacote, ordem)
select 'Carvão', 'Insumo', 9.00, 1, 19
where not exists (select 1 from public.produtos where nome = 'Carvão');

insert into public.compras (data, produto_id, pacotes, valor_pago)
select date '2026-12-10', p.id, 5, 45.00
from public.produtos p
where p.nome = 'Carvão'
  and not exists (select 1 from public.compras c where c.produto_id = p.id and c.data = date '2026-12-10');
