# Configuração de integrações

A tela de integrações agora utiliza um catálogo e contas reais de configuração. Não utiliza as contas fictícias do conjunto de pedidos de exemplo. O cadastro é salvo, pode ser editado e pausado, e não aparece como conectado sem uma validação positiva.

## Fluxo disponível

1. Escolher uma plataforma ou fornecedor.
2. Informar o nome da conta e os campos específicos daquele canal.
3. Conferir os dados e salvar a configuração.
4. Executar o teste de leitura, quando disponível, ou seguir as instruções de validação assistida.
5. Acompanhar a conta cadastrada, editar credenciais ou pausar a configuração.

É possível cadastrar várias contas por plataforma. O sistema evita repetir o mesmo identificador de conta com outro apelido. Para Digistore24, identifica a repetição da mesma chave; reconhecer a mesma conta usando chaves diferentes depende da etapa de identificação do coletor.

| Canal | Dados solicitados | Validação nesta entrega |
| --- | --- | --- |
| Cartpanda | Nome, slug e chave de API | Configuração salva; teste automático do conector ainda não habilitado. |
| ClickBank | Nome, nickname e chave com leitura de pedidos | Consulta GET à contagem de pedidos da API oficial. |
| Digistore24 | Nome e chave readonly | Consulta GET a getUserInfo e confirmação de resposta positiva. |
| BuyGoods | Identificador da conta e caixa existente para relatórios | Configuração da exportação agendada; recebimento automático da caixa ainda não habilitado. |
| ShipOffers | Referência da conta e endereço opcional do portal | Confirmação do tipo de acesso antes de solicitar as credenciais específicas. |
| RedRock | Referência da conta e endereço HTTPS do portal | Identificação do serviço e validação assistida antes de solicitar credenciais. |

Os endereços de portal cadastrados não são usados como endpoints de rede. Os testes de ClickBank e Digistore24 usam domínios e caminhos fixos e não seguem redirecionamentos. Nenhum teste altera pedidos.

## Estados

- **Aguardando validação:** configuração salva, sem comprovação atual de acesso.
- **Acesso validado:** resposta positiva ao teste de leitura. Não significa importação de pedidos funcionando.
- **Requer atenção:** acesso recusado, limite de consultas, resposta inválida ou falha de rede.
- **Pausada:** configuração retida sem autorização para iniciar coleta; retomar exige nova validação.

Não há uma opção que produza “Conectado” artificialmente. As frequências e janelas de histórico são preferências salvas. O agendador e a primeira coleta ainda não estão habilitados; `collectionEnabled` permanece falso e `lastSyncAt` permanece nulo. As outras telas continuam usando pedidos de exemplo.

## Credenciais e armazenamento

As chaves são enviadas somente ao backend local. As respostas retornam quais campos têm credenciais cadastradas, sem seus valores. Editar e deixar o campo vazio preserva a chave existente. O formulário não salva credenciais em localStorage, sessionStorage ou URLs.

O registro fica em `.local/integrations.json`, com as credenciais cifradas por AES-256-GCM, IV aleatório e associação criptográfica ao identificador da conta e do provedor. A chave fica em `.local/integrations.key`. Ambos estão em diretório ignorado pelo Git. A criptografia local não substitui permissões do sistema operacional: quem tiver acesso aos dois arquivos pode recuperar as credenciais. Não há auditoria de ACL do Windows nesta entrega.

Esta implementação deve rodar apenas no workspace local e com um único processo de backend escrevendo nessa configuração. Não exponha o servidor atual na rede. Antes de hospedagem compartilhada, implementar autenticação, autorização por workspace, banco com controle de concorrência e um gerenciador de segredos. Backups precisam preservar a chave e o registro juntos. Uma chave ausente ou inválida não é recriada para descriptografar registros existentes.

Testes de acesso em andamento não podem confirmar uma configuração que foi alterada ou pausada durante a consulta. O servidor não inclui chaves nem corpos de erro dos provedores nas mensagens retornadas ao usuário.

## Execução e verificação

Reinicie a prévia após esta atualização, pois há rotas e um módulo de interface novos:

```powershell
npm run preview:offline
```

O contrato da prévia passou para a versão 3. Uma execução antiga precisa ser encerrada com Ctrl+C antes de iniciar a nova. A compilação principal continua pelo fluxo `npm install` e `npm run dev` quando as dependências estiverem acessíveis.

Os testes locais usam credenciais fictícias e respostas HTTP controladas. Não são prova de funcionamento com contas reais. A consulta de leitura precisa ser executada pelo usuário com suas credenciais na tela. Testes de navegador e build Vue permanecem dependentes das ferramentas e do acesso ao npm.

## Referências oficiais utilizadas

- [ClickBank: autenticação atual com uma chave de API](https://support.clickbank.com/en/articles/10535397-clickbank-api-specifications)
- [ClickBank: leitura e contagem de pedidos](https://support.clickbank.com/en/articles/10535407-orders-api)
- [Digistore24: chaves, permissões readonly e cabeçalhos](https://dev.digistore24.com/hc/en-us/articles/32479630493585-API-basics)
- [Digistore24: referência de getUserInfo](https://www.digistore24.com/api/docs/index.html)
- [BuyGoods: exportação agendada por e-mail](https://buygoods.ticksy.com/article/19376/)
- [Cartpanda e ShipOffers: identificação por slug e token](https://help.cartpanda.com/hc/cartpanda/articles/1793200511-integracao-com-a-ship_offers)
