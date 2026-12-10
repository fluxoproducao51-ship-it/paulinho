# Espetinho do Paulinho

Web app (celular primeiro) para o carrinho de espetinho: lançar vendas e compras, ver o estoque, saber quando e quanto repor e acompanhar a meta de lucro do mês.

- **Front-end:** Vite + React + TypeScript + Tailwind
- **Dados:** Supabase (Postgres + login com e-mail e senha), sincroniza entre aparelhos em tempo real
- **Offline:** todo lançamento aparece na hora e fica guardado no aparelho; sobe para a nuvem quando a internet voltar (PWA, dá para instalar na tela inicial)

## Telas

| Aba | O que faz |
|---|---|
| **Início** | Lucro do mês, % da meta, quanto falta, lucro hoje/médio/necessário por dia, projeção, plano de hoje, itens para repor, resultado e caixa |
| **Vender** | Venda por cliente: monta o pedido com − e +, toca em **Finalizar** e já parte para o próximo. Aba **Clientes** com o histórico do dia (total por cliente, ticket médio) e **Fechamento** para digitar o dia todo de uma vez |
| **Estoque** | Em estoque, situação (Acabou / Repor hoje / Repor logo / OK), quantos pacotes comprar e quanto custa. Gera a lista de compras para o WhatsApp e pré-preenche a compra |
| **Compras** | Registrar compra com vários itens (valor sugerido = pacotes × preço do pacote, opção de atualizar o preço do pacote), histórico por dia com editar/excluir |
| **Mais** | Produtos, Configurações, Histórico de vendas, Backup (JSON e CSV), Zerar lançamentos de teste, tema claro/escuro, sair |

As regras de cálculo estão em [`src/lib/calc.ts`](src/lib/calc.ts) e os critérios de aceite da especificação viraram testes em [`src/lib/calc.test.ts`](src/lib/calc.test.ts) (`npm test`). Dinheiro é sempre somado em centavos inteiros. Cada venda grava o preço e o custo do momento, então mudar preços depois não altera o histórico.

## Como colocar no ar

### 1. Banco (Supabase, projeto `paulinho`)

1. Abra o projeto no Supabase → **SQL Editor** → **New query**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**. Isso cria as tabelas, a segurança e os dados iniciais (18 produtos + a compra de 10/12/2026). Pode rodar de novo sem duplicar nada.
2. Libere os e-mails que vão usar o app (o seu e o do seu irmão), rodando no SQL Editor:
   ```sql
   insert into public.usuarios_permitidos (email) values
     ('email-1@exemplo.com'),
     ('email-2@exemplo.com')
   on conflict do nothing;
   ```
   Só esses e-mails conseguem criar conta, ler ou gravar dados.
3. **Authentication → Sign In / Providers → Email:** desligue **Confirm email** e salve. Assim a conta funciona na hora, sem e-mail de confirmação.
4. Se você já rodou o `schema.sql` antes, rode também [`supabase/login_senha.sql`](supabase/login_senha.sql) (bloqueia criação de conta para e-mails não liberados) e [`supabase/pedidos.sql`](supabase/pedidos.sql) (venda por cliente).
5. Crie o login de cada pessoa em **Authentication → Users → Add user → Create new user**: e-mail (o mesmo liberado no passo 2), senha e marque **Auto Confirm User**. No app é só **Entrar** com esse e-mail e senha.

### 2. Site (Vercel)

1. Em [vercel.com/new](https://vercel.com/new) importe o repositório `paulinho` (framework: Vite, já detectado).
2. Não precisa de variáveis de ambiente: a URL e a chave pública do projeto já estão no código ([`src/lib/supabase.ts`](src/lib/supabase.ts)). Para usar outro projeto, defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (ou os nomes `NEXT_PUBLIC_...`).
3. Deploy. No celular, abra o site e use **Adicionar à tela de início**.

### Rodar no computador

```bash
npm install
npm run dev
```

Para testar sem Supabase (dados iniciais só no navegador): `npm run demo`.
