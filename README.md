# Orderly — Analista de Pedidos

Implementação navegável de conciliação de pedidos, com identidade visual própria. Os 1.260 pedidos, os produtos, os rastreios e a falha da RedRock são fictícios. A tela de integrações permite cadastrar contas e executar os testes de leitura disponíveis; a coleta automática ainda não está habilitada.

## Abrir a interface compilada

```powershell
npm install
npm run preview:app
```

Abra http://127.0.0.1:4173. Essa opção compila o frontend Vue com os componentes shadcn-vue e o entrega junto à API local de prévia. Use Ctrl+C para encerrar.

## Abrir a prévia sem instalar dependências

Requer Node.js 22.15 ou superior. Na pasta deste projeto:

```powershell
npm run preview:offline
```

Abra http://127.0.0.1:4173. Quando existe `dist/index.html`, esse servidor entrega o frontend Vue compilado. Sem build, entrega a prévia independente em HTML/CSS/JavaScript usando a **mesma regra e serviço de aplicação**. A prévia independente permite avaliar a direção visual sem acesso ao registro npm; ela não utiliza os componentes Vue. Use Ctrl+C para encerrar.

## Executar a aplicação principal

```powershell
npm install
npm run dev
```

Frontend: http://127.0.0.1:5173. API NestJS: http://127.0.0.1:3001/api/health. A API aceita somente conexões locais. Depois de `npm run build`, `npm start` serve a API e o frontend compilado na porta 3001.

## Decisão de interface

Vue 3 + TypeScript + Vite, Tailwind CSS 4 e componentes gerados pelo CLI oficial shadcn-vue, apoiados em Reka UI. O código dos componentes está em `src/components/ui`, com tema verde próprio e ajustes de acessibilidade. O CLI é uma dependência de desenvolvimento; o código não usa Quasar. Consulte [SHADCN.md](SHADCN.md) para a organização, os componentes aplicados e como adicionar outros com `npm run ui:add -- accordion`.

O Quasar pode ser customizado e não foi descartado por um suposto problema intrínseco de desempenho. A escolha privilegia controle de tipografia, densidade, estados, espaçamento e composição dos fluxos. Não há benchmark que comprove ganho da nova stack.

A navegação prioriza:

- Visão geral com indicadores calculados a partir das mesmas regras da lista.
- Fila de exceções, filtros e paginação no servidor.
- Detalhe lateral com comparação entre venda e fornecedor, sem perder filtros.
- Estado de coleta separado do estado logístico.
- Equivalência explícita entre kit comercial e unidades físicas.
- Feedback de carregamento, erro, lista vazia, revisão e anotação.
- Componentes modais com gerenciamento de foco por Reka UI, navegação por teclado e redução de movimento.

As telas Vue são carregadas sob demanda. TanStack Query cuida do cache e preserva a página anterior durante consultas. A API devolve somente 10, 20 ou 50 registros por página. Gráficos usam SVG e fonte de sistema, sem dependência de rede externa. A tabela usa HTML semântico; virtualização só deve ser adicionada quando houver necessidade medida de renderizar muitas linhas simultaneamente.

## Organização

```text
src/                  Interface principal em Vue
shared/               Contratos e situações compartilhadas
server/reconcile.ts   Regra pura e determinística
server/service.ts     Consultas, indicadores, anotações e revisão
server/main.ts        API NestJS e entrega do frontend compilado
server/connectors/    Contratos para futuros coletores automáticos
preview/              Prévia independente para revisão visual
tests/                Testes de domínio e serviço, sem dependências
e2e/                  Cenários Playwright para a aplicação Vue
scripts/              Execução da prévia e suporte aos testes locais
```

## O que está implementado

A aba **Chat com IA** prioriza perguntas e respostas em uma conversa, com histórico da sessão, novas conversas e seleção de contexto por período e canal. Indicadores por regras ficam em **Dados do período**. A conexão com um provedor ficou preparada para depois; o envio de mensagens aguarda essa conexão. Consulte [ANALYSIS.md](ANALYSIS.md) para o processamento em segundo plano, os contratos e os limites dos dados.

- Conciliação por plataforma + conta + identificador original.
- Kit de um SKU convertido para quantidade física esperada.
- Conferência de SKU e quantidade, vários volumes, despacho parcial e etiqueta sem confirmação de postagem.
- Bloqueio de alertas de ausência quando a coleta não está atualizada ou não cobre a data do pedido.
- Prazo de recebimento de 2h e de despacho de 48h corridas nos vínculos fictícios.
- Histórico visual dos marcos disponíveis, listagem de rastreios e próxima ação sugerida.
- Anotações e revisão persistidas em `.local/demo-workspace.json`. Revisar não modifica a avaliação logística.

O botão **Reavaliar pedidos** compara os dados locais novamente. Não faz coleta externa. Integrações exibem explicitamente que nenhuma conta real está conectada. A demonstração envelhece naturalmente: após 30 minutos sem atualização, a cobertura simulada da ShipOffers também passa a ser considerada desatualizada; reiniciar o processo cria um cenário novo.

## Próximas entregas de produção

A tela de integrações foi atualizada para cadastrar e gerenciar contas, com credenciais cifradas e testes de leitura para ClickBank e Digistore24. Consulte `INTEGRATIONS.md` para os campos, os estados e os limites de cada canal. Salvar uma configuração ainda não inicia coleta nem substitui os pedidos de exemplo.

1. Identificar as contas prioritárias, o portal exato da RedRock, o volume e a frequência necessária.
2. Validar APIs e relatórios disponíveis por conta. Na BuyGoods, verificar exportação agendada por e-mail antes de recorrer a navegador automatizado.
3. Implementar adaptadores de leitura, paginação, recuperação de histórico, idempotência e cobertura completa. O método de acesso de cada conector é uma proposta até essa validação.
4. Adicionar PostgreSQL, migrações, autenticação, permissões e armazenamento de credenciais protegido.
5. Executar coletas em segundo plano com agendamento, tentativas e alertas de falha. **Não há agendador ou envio de alertas em execução nesta entrega.**
6. Estender o contrato atual de uma linha/kit para pedidos com vários SKUs, relações entre front e upsell e correspondências ambíguas. Adicionar vínculo editável, calendários e fusos por operação.
7. Validar cada integração nova por cenário e continuar monitorando vendas. Um pedido recebido não garante todas as variações.

A IA fica para depois da coleta confiável, consultando informações autorizadas e explicando as evidências. Ela não participa das decisões determinísticas desta versão.

## Validação

A revisão de interação e consistência está documentada em `UX_REVIEW.md`. Depois de alterar a prévia, reinicie `npm run preview:offline`: o servidor sem dependências não faz recarga automática dos arquivos de backend. A interface informa quando encontra um servidor antigo incompatível.

```powershell
npm test
npm run build
npm run test:e2e
```

`npm test` não precisa instalar pacotes. Os testes cobrem ausência com dados completos, coleta antiga, contas distintas, kits, SKU incorreto, duplicatas de leitura, vários volumes, prazos, exclusão de reembolsos, consistência dos indicadores, paginação e persistência das anotações.

Build e Playwright precisam das dependências instaladas. Os testes de navegador usam Chrome desktop e viewport móvel sobre o frontend compilado, na porta 4181. Os cenários de cadastro interceptam a API para não salvar credenciais de teste no workspace real.

## Referências da decisão

- [shadcn-vue: componentes editáveis](https://www.shadcn-vue.com/docs/introduction)
- [Vue: boas práticas de desempenho](https://vuejs.org/guide/best-practices/performance)
- [BuyGoods: exportação de pedidos e agendamento](https://buygoods.ticksy.com/article/19376/)
- [Cartpanda: eventos e webhooks](https://help.cartpanda.com/hc/cartpanda/articles/1793200527-integracao-via-s2_s-tracking-e-webhooks)
