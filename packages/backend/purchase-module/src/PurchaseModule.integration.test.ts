/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Integração real contra Postgres: migrations no schema `purchase` (duas vezes), número sequencial sob concorrência,
 * aprovação, envio, recebimento parcial com rateio e divergência, portas de estoque e contas (com falha e reenvio
 * idempotente), nota repetida, a caminho, custo médio, sugestão, NF-e, relatórios e atraso. Sem
 * `DRIZZLE_TEST_DATABASE_URL`/`DATABASE_URL`, a suíte é pulada. Cada execução usa empresas novas.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { SQL } from 'bun'
import {
  createOrderSchema,
  createSupplierItemSchema,
  createSupplierSchema,
  listOrdersQuerySchema,
  receiveSchema,
  type DemandRow,
  type PayableRequest,
  type StockReceiptPort,
} from '@adatechnology/purchase-contracts'
import { drizzle } from 'drizzle-orm/bun-sql'
import { migrate } from 'drizzle-orm/bun-sql/migrator'

import { SAMPLE_NFE } from './testing/nfeFixture'
import type { PurchaseDatabase } from './database.types'
import { createPurchaseModule, type PurchaseModule } from './PurchaseModule'
import { runPurchaseMigrations } from './runMigrations'

const databaseUrl = process.env.DRIZZLE_TEST_DATABASE_URL ?? process.env.DATABASE_URL
const describeWithDatabase = databaseUrl === undefined ? describe.skip : describe

type StockCall = Parameters<StockReceiptPort['receive']>[0]

describeWithDatabase('purchase-module (integração Postgres real)', () => {
  let sql: SQL
  let db: PurchaseDatabase
  let module: PurchaseModule
  let standalone: PurchaseModule
  const companyId = crypto.randomUUID()
  const otherCompany = crypto.randomUUID()
  const buyer = 'user-buyer'
  const manager = 'user-manager'
  const flour = crypto.randomUUID()
  const eggs = crypto.randomUUID()
  const stockCalls: StockCall[] = []
  const stockKeys = new Set<string>()
  let failStock = false
  const payables: PayableRequest[] = []
  const dispatched: string[] = []
  const posted: unknown[] = []
  const late: unknown[] = []
  let demand: DemandRow[] = []
  let now = new Date('2026-11-28T13:00:00Z')

  beforeAll(async () => {
    sql = new SQL(databaseUrl!)
    db = drizzle({ client: sql }) as unknown as PurchaseDatabase
    await runPurchaseMigrations({ db, migrate: migrate as never })
    await runPurchaseMigrations({ db, migrate: migrate as never })
    module = createPurchaseModule({
      db,
      config: {
        approvalThresholdFor: () => '500.00',
        companyNameFor: () => 'Restaurante Teste',
        priceToleranceCents: 1,
      },
      providers: {
        clock: { now: () => now },
        catalog: {
          async findItems({ companyId: company, itemRefs }) {
            if (company !== companyId) return []
            const catalog = [
              { itemRef: flour, name: 'Farinha', unit: 'kg' as const },
              { itemRef: eggs, name: 'Ovo', unit: 'un' as const },
            ]
            return catalog.filter((item) => itemRefs.includes(item.itemRef))
          },
        },
        stock: {
          async receive(call) {
            if (failStock) throw new Error('estoque fora do ar')
            if (stockKeys.has(call.sourceKey)) return
            stockKeys.add(call.sourceKey)
            stockCalls.push(call)
          },
        },
        payables: {
          async createPayable(request) {
            payables.push(request)
            return { payableRef: `expense:${request.sourceRef}` }
          },
        },
        dispatch: {
          channels: ['whatsapp'],
          async dispatch(params) {
            dispatched.push(params.text)
            return { messageRef: 'wamid.1' }
          },
        },
        demand: { getDemand: async () => demand },
      },
      hooks: {
        onReceiptPosted: (event) => {
          posted.push(event)
        },
        onOrdersLate: (event) => {
          late.push(event)
        },
      },
    })
    standalone = createPurchaseModule({ db, providers: { clock: { now: () => now } } })
  })

  afterAll(async () => {
    await sql?.close()
  })

  async function supplier(name: string, extra: Record<string, unknown> = {}) {
    return module.useCases.suppliers.create({
      companyId,
      input: createSupplierSchema.parse({ name, whatsapp: '+55 11 99999-0000', paymentTermDays: [30, 60], ...extra }),
    })
  }

  test('fornecedor, item com conversão e documento único por empresa', async () => {
    const moinho = await supplier('Moinho', { document: '12.345.678/0001-90', leadTimeDays: 3 })
    expect(moinho.document).toBe('12345678000190')
    await expect(supplier('Outro', { document: '12345678000190' })).rejects.toMatchObject({
      code: 'PURCHASE_SUPPLIER_DOCUMENT_TAKEN',
    })
    const item = await module.useCases.suppliers.createItem({
      companyId,
      supplierId: moinho.id,
      input: createSupplierItemSchema.parse({
        itemRef: flour,
        itemName: 'Farinha 25 kg',
        supplierSku: 'F25',
        purchaseUnit: 'saco',
        unitsPerPurchase: '25',
        lastPrice: '80',
      }),
    })
    expect(item.stockUnit).toBe('kg')
    await expect(
      module.useCases.suppliers.createItem({
        companyId,
        supplierId: moinho.id,
        input: createSupplierItemSchema.parse({ itemRef: 'nao-existe', itemName: 'X', purchaseUnit: 'un' }),
      }),
    ).rejects.toMatchObject({ code: 'PURCHASE_ITEM_NOT_FOUND' })
    await expect(module.useCases.suppliers.get({ companyId: otherCompany, id: moinho.id })).rejects.toMatchObject({
      code: 'PURCHASE_SUPPLIER_NOT_FOUND',
    })
  })

  test('número sequencial por empresa sob concorrência; previsão padrão pelo prazo', async () => {
    const atacado = await supplier('Atacado Num', { leadTimeDays: 2 })
    const input = createOrderSchema.parse({
      supplierId: atacado.id,
      lines: [{ itemName: 'Detergente', purchaseUnit: 'cx', quantity: '1', unitPrice: '30' }],
    })
    const created = await Promise.all(
      Array.from({ length: 5 }, () => module.useCases.orders.create({ companyId, input })),
    )
    const numbers = created.map((order) => order.number).sort((a, b) => a - b)
    expect(new Set(numbers).size).toBe(5)
    expect(numbers[4]! - numbers[0]!).toBe(4)
    expect(created[0]?.expectedAt).toBe('2026-11-30')
    expect(created[0]?.paymentTermDays).toEqual([30, 60])
  })

  test('fluxo completo: aprovação acima do limite, envio, recebimento parcial, retry e fechamento', async () => {
    const moinho = (
      await module.useCases.suppliers.list({
        companyId,
        query: { page: 1, pageSize: 20, sort: 'name', order: 'asc', search: 'Moinho' },
      })
    ).data[0]!
    const [item] = (
      await module.useCases.suppliers.listItems({ companyId, query: { page: 1, pageSize: 20, supplierId: moinho.id } })
    ).data
    const draft = await module.useCases.orders.create({
      companyId,
      actorId: buyer,
      input: createOrderSchema.parse({
        supplierId: moinho.id,
        expectedAt: '2026-12-01',
        freight: '10',
        lines: [
          { supplierItemId: item!.id, quantity: '6' },
          {
            itemRef: eggs,
            itemName: 'Ovos bandeja 30',
            purchaseUnit: 'bandeja',
            unitsPerPurchase: '30',
            quantity: '2',
            unitPrice: '18',
          },
        ],
      }),
    })
    expect(draft.total).toBe('526.00')
    expect(draft.lines[1]?.stockUnit).toBe('un')

    const pending = await module.useCases.orders.submit({ companyId, actorId: buyer, id: draft.id })
    expect(pending.status).toBe('pending_approval')
    await expect(module.useCases.orders.approve({ companyId, actorId: buyer, id: draft.id })).rejects.toMatchObject({
      code: 'PURCHASE_SELF_APPROVAL',
    })
    const approved = await module.useCases.orders.approve({ companyId, actorId: manager, id: draft.id })
    expect(approved.status).toBe('approved')

    const sent = await module.useCases.orders.send({
      companyId,
      actorId: buyer,
      id: draft.id,
      input: { channel: 'whatsapp', withPrices: false },
    })
    expect(sent.order.status).toBe('sent')
    expect(dispatched.at(-1)).toContain('• 6 saco — Farinha 25 kg (cód. F25)')
    await expect(
      module.useCases.orders.send({ companyId, id: draft.id, input: { channel: 'email', withPrices: false } }),
    ).rejects.toMatchObject({ code: 'PURCHASE_DISPATCH_UNAVAILABLE' })

    // A caminho: 6 sacos × 25 kg e 2 bandejas × 30 un.
    const incoming = await module.useCases.insights.incoming({ companyId, itemRefs: [flour, eggs] })
    expect(incoming.find((row) => row.itemRef === flour)).toMatchObject({
      quantity: '150.0000',
      unit: 'kg',
      nextExpectedAt: '2026-12-01',
    })

    // Recebimento parcial: 4 sacos a preço diferente, estoque fora do ar.
    failStock = true
    const flourLine = sent.order.lines[0]!
    const eggLine = sent.order.lines[1]!
    const first = await module.useCases.receipts.receive({
      companyId,
      actorId: buyer,
      orderId: draft.id,
      input: receiveSchema.parse({
        invoiceNumber: '1001',
        freight: '10',
        idempotencyKey: 'recv-1',
        lines: [
          { orderLineId: flourLine.id, quantity: '4', unitPrice: '82', batchCode: 'L1', expiresAt: '2027-05-01' },
          { orderLineId: eggLine.id, quantity: '2' },
        ],
      }),
    })
    expect(first.total).toBe('374.00')
    expect(first.lines[0]?.divergence).toBe('price')
    // 4 × 82 = 328 + 9,01 do frete (328 de 364) = 337,01 / 100 kg
    expect(first.lines[0]?.landedUnitCost).toBe('3.3701')
    expect(first.stockStatus).toBe('failed')
    expect(first.payableStatus).toBe('done')
    expect(payables.at(-1)?.installments).toEqual([
      { number: 1, dueDate: '2026-12-28', amount: '187.00' },
      { number: 2, dueDate: '2027-01-27', amount: '187.00' },
    ])

    // Reenvio do mesmo POST devolve o mesmo recebimento.
    const again = await module.useCases.receipts.receive({
      companyId,
      orderId: draft.id,
      input: receiveSchema.parse({ idempotencyKey: 'recv-1', lines: [{ orderLineId: flourLine.id, quantity: '4' }] }),
    })
    expect(again.id).toBe(first.id)

    failStock = false
    const retried = await module.useCases.receipts.retry({ companyId, actorId: buyer, id: first.id })
    expect(retried.stockStatus).toBe('done')
    expect(stockCalls.filter((call) => call.sourceKey.includes(first.id))).toHaveLength(2)
    expect(stockCalls.find((call) => call.itemRef === flour)).toMatchObject({
      quantity: '100.0000',
      unit: 'kg',
      batchCode: 'L1',
    })
    await module.useCases.receipts.retry({ companyId, id: first.id })
    expect(stockCalls.filter((call) => call.sourceKey.includes(first.id))).toHaveLength(2)

    const partial = await module.useCases.orders.get({ companyId, id: draft.id })
    expect(partial.status).toBe('partially_received')
    expect(partial.lines[0]?.pendingQuantity).toBe('2.0000')
    expect(partial.paymentStatus).toBe('open')
    await expect(module.useCases.orders.cancel({ companyId, id: draft.id, reason: 'x' })).rejects.toMatchObject({
      code: 'PURCHASE_INVALID_TRANSITION',
    })

    // Último preço do item atualizado pelo recebimento.
    expect((await module.useCases.suppliers.getItem({ companyId, id: item!.id })).lastPrice).toBe('82.0000')
    expect(posted).toHaveLength(1)

    const closed = await module.useCases.orders.close({ companyId, id: draft.id, reason: 'Fornecedor sem estoque' })
    expect(closed.status).toBe('closed')
    expect(closed.lines[0]?.canceledQuantity).toBe('2.0000')
    expect(await module.useCases.insights.incoming({ companyId, itemRefs: [flour] })).toEqual([])

    // Pagamento vindo do financeiro.
    const paidOne = await module.useCases.receipts.recordPayment({
      companyId,
      payableRef: `expense:purchase-receipt:${first.id}`,
      installmentNumber: 1,
      paidAmount: '187.00',
      paidAt: '2026-12-28',
    })
    expect(paidOne.paymentStatus).toBe('partial')
    const paidAll = await module.useCases.receipts.recordPayment({
      companyId,
      receiptId: first.id,
      installmentNumber: 2,
      paidAmount: '187.00',
      paidAt: '2027-01-27',
    })
    expect(paidAll.paymentStatus).toBe('paid')
  })

  test('recebimento sem pedido, nota repetida, parcelas informadas e custo médio', async () => {
    now = new Date('2026-11-28T15:00:00Z')
    const feira = await supplier('Feira', { paymentTermDays: [0] })
    const key = '35261112345678000190550010000099991000999999'
    const receipt = await module.useCases.receipts.receive({
      companyId,
      input: receiveSchema.parse({
        supplierId: feira.id,
        invoiceKey: key,
        installments: [
          { dueDate: '2026-12-10', amount: '60.00' },
          { dueDate: '2026-12-05', amount: '40.00' },
        ],
        lines: [{ itemRef: flour, itemName: 'Farinha avulsa', purchaseUnit: 'kg', quantity: '20', unitPrice: '5' }],
      }),
    })
    expect(receipt.orderId).toBeNull()
    expect(payables.at(-1)?.installments.map((item) => item.dueDate)).toEqual(['2026-12-05', '2026-12-10'])
    await expect(
      module.useCases.receipts.receive({
        companyId,
        input: receiveSchema.parse({
          supplierId: feira.id,
          invoiceKey: key,
          lines: [{ itemName: 'X', purchaseUnit: 'un', quantity: '1' }],
        }),
      }),
    ).rejects.toMatchObject({ code: 'PURCHASE_INVOICE_ALREADY_RECEIVED' })
    await expect(
      module.useCases.receipts.receive({
        companyId,
        input: receiveSchema.parse({
          supplierId: feira.id,
          installments: [{ dueDate: '2026-12-05', amount: '1.00' }],
          lines: [{ itemName: 'X', purchaseUnit: 'un', quantity: '1', unitPrice: '2' }],
        }),
      }),
    ).rejects.toMatchObject({ code: 'PURCHASE_INSTALLMENTS_MISMATCH' })
    // Item do catálogo sem cadastro no fornecedor ganha o cadastro (para preço e sugestão).
    const items = await module.useCases.suppliers.listItems({
      companyId,
      query: { page: 1, pageSize: 20, supplierId: feira.id },
    })
    expect(items.data[0]).toMatchObject({ itemRef: flour, lastPrice: '5.0000' })

    const [cost] = await module.useCases.insights.itemCosts({ companyId, itemRefs: [flour] })
    expect(cost?.lastCost).toBe('5.0000')
    // (100 kg × 3,3701 + 20 kg × 5) / 120 kg
    expect(cost?.averageCost).toBe('3.6418')
  })

  test('sugestão agrupa pelo preferido e vira rascunho', async () => {
    demand = [
      {
        itemRef: flour,
        itemName: 'Farinha',
        stockUnit: 'kg',
        neededQuantity: '60',
        onHandQuantity: '10',
        minimumQuantity: null,
      },
    ]
    const suggestion = await module.useCases.insights.suggestion({ companyId, query: {} })
    expect(suggestion.groups[0]?.supplierName).toBe('Moinho')
    expect(suggestion.groups[0]?.lines[0]?.suggestedQuantity).toBe('2.0000')
    const drafts = await module.useCases.insights.ordersFromSuggestion({ companyId, input: {} })
    expect(drafts).toHaveLength(1)
    expect(drafts[0]?.lines[0]).toMatchObject({ quantity: '2.0000', unitPrice: '82.0000' })
    expect((await standalone.useCases.insights.suggestion({ companyId, query: {} })).hasDemandSource).toBe(false)
  })

  test('prévia da NF-e casa fornecedor pelo CNPJ e item pelo código', async () => {
    const preview = await module.useCases.nfe.preview({ companyId, xml: SAMPLE_NFE })
    const moinho = (
      await module.useCases.suppliers.list({
        companyId,
        query: { page: 1, pageSize: 20, sort: 'name', order: 'asc', search: 'Moinho' },
      })
    ).data[0]!
    expect(preview.supplierId).toBe(moinho.id)
    expect(preview.lines[0]).toMatchObject({
      supplierSku: 'F25',
      itemRef: flour,
      unitsPerPurchase: '25.0000',
      batchCode: 'L77',
    })
    expect(preview.lines[1]?.supplierItemId).toBeNull()
    expect(preview.installments).toHaveLength(2)
    await expect(module.useCases.nfe.preview({ companyId, xml: '<x/>' })).rejects.toMatchObject({
      code: 'PURCHASE_NFE_INVALID',
    })
  })

  test('relatórios de gasto e desempenho; atraso avisado uma vez por dia', async () => {
    const bySupplier = await module.useCases.reports.spend({
      companyId,
      query: { from: '2026-11-01', to: '2026-11-30', groupBy: 'supplier' },
    })
    expect(bySupplier.total).toBe('474.00')
    expect(bySupplier.rows[0]?.label).toBe('Moinho')
    const file = await module.useCases.reports.exportSpend({
      companyId,
      query: { from: '2026-11-01', to: '2026-11-30', groupBy: 'month' },
      format: 'csv',
    })
    expect(String(file.body)).toContain('2026-11')
    const performance = await module.useCases.reports.supplierPerformance({
      companyId,
      query: { from: '2026-11-01', to: '2026-11-30' },
    })
    expect(performance.rows.find((row) => row.supplierName === 'Moinho')).toMatchObject({
      onTimeCount: 1,
      divergentLineCount: 1,
    })

    const atacado = await supplier('Atrasado')
    const order = await module.useCases.orders.create({
      companyId,
      input: createOrderSchema.parse({
        supplierId: atacado.id,
        expectedAt: '2026-11-29',
        lines: [{ itemName: 'Guardanapo', purchaseUnit: 'fardo', quantity: '1', unitPrice: '10' }],
      }),
    })
    await module.useCases.orders.submit({ companyId, id: order.id })
    now = new Date('2026-12-02T13:00:00Z')
    const scan = await module.useCases.jobs.scanLateOrders({ companyId })
    expect(scan.orders).toBeGreaterThanOrEqual(1)
    expect((await module.useCases.jobs.scanLateOrders({ companyId })).orders).toBe(0)
    const lateList = await module.useCases.orders.list({
      companyId,
      query: listOrdersQuerySchema.parse({ late: 'true' }),
    })
    expect(lateList.data.some((row) => row.id === order.id && row.isLate)).toBe(true)
    now = new Date('2026-11-28T13:00:00Z')
  })

  test('sozinho (sem portas): recebimento só registrado', async () => {
    const solo = await standalone.useCases.suppliers.create({
      companyId: otherCompany,
      input: createSupplierSchema.parse({ name: 'Solo' }),
    })
    const receipt = await standalone.useCases.receipts.receive({
      companyId: otherCompany,
      input: receiveSchema.parse({
        supplierId: solo.id,
        lines: [{ itemRef: 'qualquer-coisa', itemName: 'Pano', purchaseUnit: 'pct', quantity: '3', unitPrice: '4' }],
      }),
    })
    expect(receipt).toMatchObject({ stockStatus: 'skipped', payableStatus: 'skipped', total: '12.00' })
  })
})
