# Revisão de UX e consistência — Orderly

O nome, a estrutura das páginas e a direção visual aprovados foram preservados. A revisão concentrou-se nos fluxos, nos retornos das ações e nas situações que poderiam produzir informação ambígua.

## Correções aplicadas

| Ponto encontrado | Ajuste |
| --- | --- |
| Um produto abria uma busca por texto, podendo trazer outros SKUs ou contas. | O atalho utiliza SKU, plataforma, fornecedor e conta exatos. |
| Contadores de produtos não acompanhavam o período; os canais contavam pagos e abriam todos os pagamentos. | Período compartilhado entre páginas, consultas consistentes e filtro explícito de pagamento aprovado nos canais. |
| Recebimentos em atraso eram contados de maneira diferente em telas distintas. | Um conjunto compartilhado define os recebimentos conferidos em listas e equivalências. |
| Fontes sem dados verificáveis podiam parecer ter taxa de 0%. | Ausência de base de cálculo é exibida como “—”. |
| Pedidos sem pagamento aprovado exibiam tempo desde pagamento. | A indicação passa a ser “—”, com o motivo. |
| A saúde do conector podia continuar igual depois que a cobertura expirava. | A situação exibida é recalculada a partir da disponibilidade e da idade da coleta. |
| SKUs sem vínculo podiam passar despercebidos na página de produtos. | Aviso com quantidade de pedidos afetados e acesso à fila correspondente. |
| Ordenação ativa ficava pouco evidente. | Seletor visível, cabeçalhos ordenáveis e ordenação preservada no endereço. |
| Atalhos deixavam filtros pouco perceptíveis. | Filtros ativos são apresentados em chips removíveis. |
| Endereços inválidos podiam deixar seletores sem valor ou paginação incoerente. | Normalização compartilhada dos filtros e ajuste para a página efetivamente devolvida pelo servidor. |
| Fechar e reabrir um pedido descartava texto em edição. | Rascunhos são separados por pedido e preservados na sessão; há alternativa em memória se o armazenamento do navegador estiver bloqueado. |
| Uma tentativa repetida após falha de conexão podia duplicar anotações. | Cada tentativa recebe um identificador estável, reutilizado na repetição; o servidor retorna a mesma anotação confirmada. |
| Uma falha ao gravar o arquivo podia deixar a alteração confirmada apenas em memória. | O estado só é atualizado depois da gravação bem-sucedida. Históricos ilegíveis são preservados e bloqueiam novas gravações. |
| Respostas demoradas ou de uma tela anterior podiam produzir estados confusos. | Timeout, cancelamento de consultas, proteção contra respostas antigas e ações de salvamento vinculadas ao pedido original. |
| Atualizações removiam o contexto ou permitiam ações em uma lista anterior. | Dados anteriores são preservados durante a consulta e ações sobre resultados provisórios são bloqueadas. |
| Sucesso e erro tinham apresentação semelhante. | Feedback distinto; erros permanecem até serem dispensados, e formulários mostram o erro junto da ação. |
| Menu móvel não continha o foco nem isolava o conteúdo ao fundo. | Diálogo modal, fechamento por Escape, bloqueio de rolagem e retorno de foco. |
| Ícones, textos de apoio e áreas de toque tinham legibilidade ou dimensões reduzidas. | Ajustes de contraste, tipografia, foco visível e alvos maiores em telas de toque. |
| A prévia poderia carregar código novo contra um servidor antigo. | Verificação do contrato da prévia, com orientação para reiniciar o servidor. |

## Animações e comportamento

- Entrada de página com deslocamento curto e opacidade; saída rápida sem aceitar novos cliques na página anterior.
- Hover e pressionamento consistentes em botões, linhas de navegação, indicadores e ações.
- Indicador de atualização sem deslocar a tabela; botões de salvamento exibem processamento e bloqueiam cliques repetidos.
- Abertura e fechamento de diálogos com transições curtas.
- Respeito a `prefers-reduced-motion`, sem exigir animação para compreender o estado.
- Botão “voltar” fecha o detalhe e recupera o contexto; endereço do pedido pode ser reaberto.
- Rascunho é diferente de anotação confirmada. Revisão é diferente de resolução logística.

## Validação e limites

Os testes locais verificam domínio, indicadores, filtros exatos, persistência, falhas de escrita, repetição de tentativas, timeout, cancelamento, endereços e rascunhos. A sintaxe dos scripts e o balanceamento das tags dos componentes foram verificados estaticamente. Isso não substitui compilação Vue, teste visual ou auditoria de acessibilidade no navegador.

Os cenários Playwright incluem busca vazia, filtros, histórico do navegador, rascunhos, falha ao reavaliar e foco do menu móvel. Permanecem pendentes de execução: este ambiente não resolve `registry.npmjs.org` e bloqueia o acesso ao servidor local com `ETIMEDOUT`. Não há comprovação de desempenho visual ou conformidade WCAG nesta revisão.

Continuam como dependências da etapa de produção: conectores reais, autenticação, banco, agendamento e alertas, calendários de SLA, pedidos com vários SKUs e relações entre front e upsell. O modelo atual compara uma linha/kit de um SKU. Os prazos da demonstração são em horas corridas. Os filtros de período utilizam a data de criação do pedido, agora explicitada na interface.

## Visualizar a atualização

Se a prévia estiver aberta, encerre o processo anterior com Ctrl+C na janela em que ela foi iniciada e execute:

```powershell
npm run preview:offline
```

Abra http://127.0.0.1:4173. A compilação principal continua disponível pelo fluxo `npm install`, `npm run dev` e `npm run build` quando o registro npm estiver acessível.
