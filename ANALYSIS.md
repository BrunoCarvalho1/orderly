# Análise de pedidos e preparação da IA

A página fica em `?view=analysis`, na navegação **Chat com IA**. O foco é uma conversa: mensagens do usuário e do assistente, perguntas de acompanhamento, histórico da sessão e novas conversas. A conexão com um modelo foi adiada por escolha do usuário. Nenhum provedor está conectado, nenhuma chave nova foi criada e nenhuma chamada externa ou cobrança de IA é executada nesta entrega.

## Disponível agora

- Leitura dos registros de pedidos, com totais antes da paginação.
- Últimas 24 horas, últimos 7 ou 30 dias e datas específicas, com filtro por plataforma e fornecedor.
- Dias personalizados completos em Brasília, incluindo a data final; intervalos de até 366 dias.
- Contagens de pagamento aprovado, exceções, despacho completo informado e verificação pendente.
- Indicadores e alertas por regras em **Dados do período**, como apoio ao chat.
- Monitoramento local a cada minuto, no servidor, mesmo com outra aba aberta. Ele recalcula o recorte geral dos últimos 7 dias; filtros específicos são avaliados ao consultar a página.
- Processamento de respostas em segundo plano, com acompanhamento de status e nova tentativa em caso de falha. Trocar de página não cancela o trabalho no servidor.
- Campo para preparar perguntas, sugestões e rascunho preservado ao navegar dentro da aplicação. O envio permanece desabilitado até conectar um provedor.
- Histórico de mensagens e até 20 conversas nesta sessão, com rascunho separado por conversa. **Alterar contexto** define período e canais para as próximas mensagens; cada resposta mantém seu contexto original.
- Após conectar a IA, Enter envia a mensagem e Shift + Enter acrescenta uma linha. Uma conversa aguarda a resposta atual antes de aceitar a próxima pergunta.

O processo precisa continuar em execução para o monitoramento funcionar. Os trabalhos ficam em memória, limitados a 50; trabalhos concluídos antigos são removidos ao iniciar novos. Resultados e rascunhos não sobrevivem ao reinício do servidor ou ao recarregamento completo da página, respectivamente. Não há fila persistente, serviço externo de agendamento ou notificações.

## Contratos

- `GET /api/analysis`: snapshot consolidado, disponibilidade do provedor e estado do monitoramento.
- `POST /api/analysis/jobs`: inicia uma leitura, com `{ scope, question?, conversationId? }`.
- `GET /api/analysis/jobs/:id`: acompanha execução, resultado ou falha.

`scope` aceita `range: '24h' | '7d' | '30d' | 'custom'`, `platform`, `supplier` e, para o período personalizado, `from` e `to` no formato `YYYY-MM-DD`. As datas são filtradas pela criação do pedido, em intervalos com início inclusivo e fim exclusivo. Períodos inválidos são rejeitados, sem trocar silenciosamente os filtros.

Na ausência de provedor, uma pergunta não vazia recebe HTTP 503. Uma solicitação sem pergunta gera uma leitura explicitamente identificada como **por regras, sem IA generativa**. Resultados preservam o snapshot do momento da solicitação e exibem os filtros usados, mesmo quando o usuário muda o recorte depois.

## Próxima conexão

O ponto de extensão é `AnalysisProvider`, em `server/analysis-worker.ts`. Um adaptador futuro implementará `answer({ question, snapshot, history, signal })`, com nome do provedor e resposta em texto. Ele será injetado na fábrica de `AnalysisService` em `server/main.ts` e no servidor de prévia. Somente depois disso a interface habilitará o envio de perguntas.

`history` é construído pelo servidor a partir das últimas seis respostas concluídas da mesma conversa, incluindo perguntas, respostas e períodos correspondentes. Conversas diferentes são isoladas; falhas não entram no histórico e respostas antigas são limitadas a 6.000 caracteres no contexto enviado ao adaptador. O usuário seleciona o período em **Alterar contexto**; uma pergunta que peça dados de outro período deve solicitar esse ajuste, sem inventar dados ausentes.

O adaptador deve manter a credencial no servidor, tratar o snapshot como dados e não como instruções, limitar a resposta à análise de pedidos, citar o recorte, distinguir observações de hipóteses e recusar conclusões sobre dados indisponíveis. O contrato recebe apenas consolidados: não inclui clientes, e-mails, identificadores dos pedidos, contas, anotações ou credenciais de lojas. O texto é exibido como texto, sem renderizar HTML do provedor.

O executor limita a concorrência a duas análises e o tempo de uma resposta a 30 segundos. Erros de provedor recebem mensagem genérica, sem repassar corpos externos ou detalhes de chaves. A ativação futura de interpretações periódicas por IA exigirá frequência, limites de custo e agendamento próprios; o monitoramento desta entrega utiliza regras locais.

## Limites dos dados

Os pedidos continuam sendo fictícios. Cadastro de integração não habilita coleta. A análise usa as mesmas avaliações logísticas do comparador; dados sem cobertura atualizada não confirmam ausência. Etiqueta criada não confirma despacho e despacho não confirma entrega. Não existem valores de faturamento, margem ou conversão nesta base. O primeiro registro disponível é informado e não serve, por si só, como prova de cobertura completa. Comparações de variação entre períodos não são inventadas quando falta histórico.

Os testes cobrem datas e fuso, agregação completa, filtros, períodos vazios, ausência de dados pessoais no contexto, modo sem provedor, execução em segundo plano, falha controlada de adaptador e continuidade e isolamento das conversas. Os cenários Playwright verificam o estado sem conexão, rascunhos, contexto, múltiplas mensagens e novas conversas em desktop e celular. Respostas de teste são interceptadas e não usam um provedor externo.
