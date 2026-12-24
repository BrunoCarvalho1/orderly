export type ProviderId = 'cartpanda' | 'buygoods' | 'clickbank' | 'digistore24' | 'jvzoo' | 'shipoffers' | 'redrock'
export type IntegrationState = 'pending_validation' | 'access_verified' | 'requires_attention' | 'paused'
export interface IntegrationField { key: string; label: string; type: 'text' | 'password' | 'email' | 'url'; required: boolean; placeholder: string; help: string }
export interface IntegrationProvider {
  id: ProviderId; name: string; kind: 'sales' | 'supplier'; method: string; description: string
  docsUrl: string; testAvailable: boolean; setupHelp: string; fields: IntegrationField[]
}
export interface IntegrationAccount {
  id: string; providerId: ProviderId; name: string; status: IntegrationState; settings: Record<string, string>
  configuredSecrets: string[]; frequencyMinutes: number; historyDays: number; createdAt: string; updatedAt: string
  lastCheckAt: string | null; lastVerifiedAt: string | null; lastCheckMessage: string
  lastSyncAt: null; collectionEnabled: false; revision: number
}
export interface IntegrationInput { providerId: string; name: string; settings: Record<string, string>; secrets?: Record<string, string>; frequencyMinutes: number; historyDays: number }
export interface IntegrationOverview { providers: IntegrationProvider[]; accounts: IntegrationAccount[]; warning?: string }
export const integrationStates: Record<IntegrationState, { label: string; tone: string }> = {
  pending_validation: { label: 'Aguardando validação', tone: 'warning' },
  access_verified: { label: 'Acesso validado', tone: 'success' },
  requires_attention: { label: 'Requer atenção', tone: 'danger' },
  paused: { label: 'Pausada', tone: 'neutral' },
}
const apiKey: IntegrationField = { key: 'apiKey', label: 'Chave de API', type: 'password', required: true, placeholder: 'Cole a chave de acesso', help: 'Prefira uma chave com acesso somente de leitura. Ela não será exibida novamente.' }
export const integrationProviders: IntegrationProvider[] = [
  { id: 'cartpanda', name: 'Cartpanda', kind: 'sales', method: 'API', description: 'Pedidos e informações da sua loja Cartpanda.', docsUrl: 'https://dev.cartpanda.com/', testAvailable: false,
    setupHelp: 'Copie o slug da loja e o token no painel Cartpanda. A validação automática deste conector ainda precisa ser habilitada; salvar mantém a conta pendente.',
    fields: [{ key: 'shopSlug', label: 'Identificador da loja (slug)', type: 'text', required: true, placeholder: 'minha-loja', help: 'Informe apenas o nome antes de .mycartpanda.com, sem endereço completo.' }, apiKey] },
  { id: 'buygoods', name: 'BuyGoods', kind: 'sales', method: 'Relatório agendado', description: 'Prepare o recebimento automático dos relatórios de pedidos.', docsUrl: 'https://buygoods.ticksy.com/article/19376/', testAvailable: false,
    setupHelp: 'No painel BuyGoods, configure a exportação agendada e inclua o identificador dos pedidos. Use uma caixa de e-mail da sua equipe; o recebimento automático dessa caixa ainda precisa ser habilitado no Orderly.',
    fields: [{ key: 'accountReference', label: 'Identificador da conta BuyGoods', type: 'text', required: true, placeholder: 'ID da conta ou oferta', help: 'Use a referência que identifica sua conta no painel.' }, { key: 'reportEmail', label: 'E-mail que receberá os relatórios', type: 'email', required: true, placeholder: 'pedidos@suaempresa.com', help: 'Informe uma caixa existente sob controle da sua equipe. Este cadastro não cria uma caixa de e-mail.' }] },
  { id: 'clickbank', name: 'ClickBank', kind: 'sales', method: 'API', description: 'Valide a chave e o acesso de leitura aos pedidos.', docsUrl: 'https://support.clickbank.com/en/articles/10535395-how-to-create-clickbank-api-keys', testAvailable: true,
    setupHelp: 'Crie uma chave com a permissão Orders/Tickets Read e informe o nickname da conta vendedora. O teste faz uma consulta de contagem de pedidos na API oficial.',
    fields: [{ key: 'nickname', label: 'Nickname da conta vendedora', type: 'text', required: true, placeholder: 'suanick', help: 'É o identificador da conta que vende os produtos.' }, apiKey] },
  { id: 'digistore24', name: 'Digistore24', kind: 'sales', method: 'API', description: 'Autorize o acesso de leitura à sua conta Digistore24.', docsUrl: 'https://help.digistore24.com/hc/en-us/articles/23658595845009-Create-API-key', testAvailable: true,
    setupHelp: 'Na visão de vendedor, abra configurações de acesso à conta e gere uma chave readonly. O teste consulta os dados básicos da conta, sem modificar pedidos.', fields: [apiKey] },
  { id: 'jvzoo', name: 'JVZoo', kind: 'sales', method: 'API', description: 'Prepare o acesso às transações da sua conta JVZoo.', docsUrl: 'https://www.jvzoo.com/docs/', testAvailable: false,
    setupHelp: 'Gere uma chave de API nas configurações de aplicações da JVZoo e informe a referência da conta vendedora. O teste de acesso e a coleta deste conector ainda precisam ser implementados; salvar mantém a conta pendente.',
    fields: [{ key: 'accountReference', label: 'Identificador da conta JVZoo', type: 'text', required: true, placeholder: 'ID da conta vendedora', help: 'Use a referência da conta no painel JVZoo para distinguir suas operações.' }, apiKey] },
  { id: 'shipoffers', name: 'ShipOffers', kind: 'supplier', method: 'Configuração assistida', description: 'Cadastre a conta que recebe e despacha seus pedidos.', docsUrl: 'https://www.shipoffers.com/hub', testAvailable: false,
    setupHelp: 'Confirme com o representante ShipOffers o tipo de acesso concedido à sua conta. Os dados de autenticação serão solicitados quando o conector correspondente estiver habilitado.',
    fields: [{ key: 'accountReference', label: 'Código da conta ou loja', type: 'text', required: true, placeholder: 'Referência fornecida pela ShipOffers', help: 'Identificador utilizado no relacionamento com o fornecedor.' }, { key: 'portalUrl', label: 'Endereço do painel (opcional)', type: 'url', required: false, placeholder: 'https://…', help: 'Somente para identificar seu painel; nenhum acesso é feito a este endereço.' }] },
  { id: 'redrock', name: 'RedRock', kind: 'supplier', method: 'Configuração assistida', description: 'Identifique o fornecedor e o portal da sua operação.', docsUrl: '', testAvailable: false,
    setupHelp: 'Informe o portal exato e a referência da conta. O formato de acesso precisa ser confirmado com esse fornecedor antes de solicitar credenciais e ativar a coleta.',
    fields: [{ key: 'accountReference', label: 'Código da conta ou cliente', type: 'text', required: true, placeholder: 'Sua referência no fornecedor', help: 'Utilizado para distinguir contas e operações.' }, { key: 'portalUrl', label: 'Endereço do painel', type: 'url', required: true, placeholder: 'https://painel.seufornecedor.com', help: 'Identifica qual serviço RedRock sua equipe utiliza. Este endereço não é acessado automaticamente.' }] },
]
export function providerById(id: string) { return integrationProviders.find(p => p.id === id) }
