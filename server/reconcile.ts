import type { Assessment, Coverage, Fulfillment, ProductMapping, Sale, OrderStatus } from '../shared/types.js'
import { statusMeta } from '../shared/types.js'

export function referenceKey(sale: Pick<Sale, 'platform' | 'accountId' | 'externalId'>) {
  return JSON.stringify([sale.platform, sale.accountId, sale.externalId])
}

/** Pure, deterministic reconciliation. Absence is actionable only with fresh, complete coverage. */
export function reconcile(sale: Sale, records: Fulfillment[], mapping: ProductMapping | undefined, coverage: Coverage, now = new Date()): Assessment {
  const ageHours = Math.max(0, (now.getTime() - Date.parse(sale.paidAt)) / 3_600_000)
  const matching = [...new Map(records.filter(f => f.platform === sale.platform && f.accountId === sale.accountId && f.salesOrderId === sale.externalId && f.supplier === sale.supplier).map(f => [f.id, f])).values()]
  const shipments = [...new Map(matching.flatMap(f => f.shipments).map(s => [s.id, s])).values()]
  const validMapping = mapping && mapping.platform === sale.platform && mapping.accountId === sale.accountId && mapping.salesSku === sale.sku && mapping.supplier === sale.supplier && mapping.unitsPerSale > 0 ? mapping : undefined
  const expectedUnits = validMapping ? sale.quantity * validMapping.unitsPerSale : null
  const receivedUnits = matching.flatMap(f => f.items).reduce((sum, item) => sum + item.quantity, 0)
  const dispatchedUnits = shipments.filter(s => s.dispatchedAt).flatMap(s => s.items).reduce((sum, item) => sum + item.quantity, 0)
  const result = (status: OrderStatus, reason: string, nextAction: string): Assessment => ({ status, severity: statusMeta[status].severity, reason, nextAction, expectedUnits, receivedUnits, dispatchedUnits, ageHours: Math.round(ageHours * 10) / 10, fulfillmentIds: matching.map(f => f.id), shipments })

  if (sale.payment !== 'paid') return result('excluded', 'Pagamento pendente ou reembolsado. O pedido não entra no indicador de conciliação.', 'Nenhuma ação de envio prevista nesta comparação.')
  const collected = Date.parse(coverage.lastSuccessAt)
  const fresh = coverage.available && Number.isFinite(collected) && collected <= now.getTime() + 60_000 && now.getTime() - collected <= coverage.maxAgeMinutes * 60_000
  const paid = Date.parse(sale.paidAt)
  if (!fresh || !(paid >= Date.parse(coverage.from) && paid <= Date.parse(coverage.to))) return result('unverified', 'A coleta do fornecedor está desatualizada ou não cobre a data deste pedido. Não é possível confirmar ausência.', 'Restabelecer a coleta e conferir novamente antes de cobrar o fornecedor.')
  if (!validMapping) return result('unmapped', 'O SKU da venda não possui equivalência válida no fornecedor.', 'Vincular o SKU e a quantidade física esperada antes de validar os itens.')
  if (!matching.length) {
    if (ageHours <= validMapping.integrationHours) return result('pending', 'O pedido está dentro da janela de recebimento pelo fornecedor.', 'Aguardar a próxima coleta automática.')
    return result('missing', `Pedido pago há ${Math.floor(ageHours)}h, não encontrado em uma coleta completa do fornecedor.`, 'Conferir a integração e o identificador da venda no fornecedor.')
  }
  const wrongSku = matching.some(f => f.items.some(i => i.sku !== validMapping.supplierSku)) || shipments.some(s => s.items.some(i => i.sku !== validMapping.supplierSku))
  if (wrongSku || receivedUnits !== expectedUnits || dispatchedUnits > expectedUnits!) return result('mismatch', 'SKU ou quantidade recebida no fornecedor difere da equivalência cadastrada.', 'Comparar os itens de origem e destino antes de solicitar qualquer reenvio.')
  if (dispatchedUnits === expectedUnits) return result('shipped', 'O fornecedor informou despacho para todas as unidades. A entrega não foi verificada com a transportadora.', 'Acompanhar a movimentação dos rastreios na transportadora.')
  if (dispatchedUnits > 0) return result('partial', `${dispatchedUnits} de ${expectedUnits} unidades com despacho informado.`, 'Conferir os volumes restantes e o prazo combinado com o fornecedor.')
  const receivedAt = Math.min(...matching.map(f => Date.parse(f.receivedAt)))
  const processingHours = (now.getTime() - receivedAt) / 3_600_000
  if (processingHours > validMapping.shippingHours) return result('late', `Prazo de ${validMapping.shippingHours}h corridas após o recebimento ultrapassado sem despacho completo.`, 'Verificar estoque ou retenção operacional com o fornecedor.')
  if (shipments.some(s => s.tracking)) return result('tracking', 'Código de rastreio disponível, sem confirmação de despacho.', 'Aguardar o despacho; a criação da etiqueta não comprova postagem.')
  return result('processing', 'Pedido recebido com SKU e quantidade esperados, dentro do prazo de despacho.', 'Aguardar atualização logística automática.')
}
