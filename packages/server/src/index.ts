import {
  createInvoice,
  decodePaymentHeader,
  extractOperationNameAndBody,
  isExpired,
  paymentRequiredResponse,
  validateFixedAwardOperation,
  type FixedAwardOperationLike,
  type Viz402Invoice,
  type Viz402PaymentProof,
  type Viz402PaymentRequiredResponse,
  type Viz402VerifiedPayment,
} from '@viz402/core';

export interface InvoiceStore {
  get(invoiceId: string): Promise<Viz402Invoice | undefined> | Viz402Invoice | undefined;
  put(invoice: Viz402Invoice): Promise<void> | void;
  isConsumed(invoiceId: string): Promise<boolean> | boolean;
  consume(invoiceId: string, payment: Viz402VerifiedPayment): Promise<void> | void;
}

export class MemoryInvoiceStore implements InvoiceStore {
  private invoices = new Map<string, Viz402Invoice>();
  private consumed = new Map<string, Viz402VerifiedPayment>();

  get(invoiceId: string): Viz402Invoice | undefined {
    return this.invoices.get(invoiceId);
  }

  put(invoice: Viz402Invoice): void {
    this.invoices.set(invoice.invoiceId, invoice);
  }

  isConsumed(invoiceId: string): boolean {
    return this.consumed.has(invoiceId);
  }

  consume(invoiceId: string, payment: Viz402VerifiedPayment): void {
    this.consumed.set(invoiceId, payment);
  }

  getConsumed(invoiceId: string): Viz402VerifiedPayment | undefined {
    return this.consumed.get(invoiceId);
  }
}

export interface ChainReader {
  getTransaction?(txId: string): Promise<unknown>;
  getAccountHistory?(account: string, from: number, limit: number): Promise<unknown>;
}

export interface CreatePaymentRequiredInput {
  receiver: string;
  rewardAmount: string;
  ttlSeconds?: number;
  now?: Date;
  resource?: { method: string; url: string; bodyHash?: string };
  store: InvoiceStore;
}

export async function createPaymentRequiredResponse(input: CreatePaymentRequiredInput): Promise<{ invoice: Viz402Invoice; response: Viz402PaymentRequiredResponse }> {
  const invoice = createInvoice({
    receiver: input.receiver,
    rewardAmount: input.rewardAmount,
    ttlSeconds: input.ttlSeconds,
    now: input.now,
    resource: input.resource,
  });
  await input.store.put(invoice);
  return { invoice, response: paymentRequiredResponse(invoice) };
}

export interface VerifyPaymentInput {
  paymentHeader?: string | null;
  proof?: Viz402PaymentProof;
  store: InvoiceStore;
  chain: ChainReader;
  now?: Date;
  historyLimit?: number;
}

export async function verifyPayment(input: VerifyPaymentInput): Promise<Viz402VerifiedPayment> {
  const proof = input.proof ?? (input.paymentHeader ? decodePaymentHeader(input.paymentHeader) : undefined);
  if (!proof) throw new Error('missing VIZ-402 payment proof');

  const invoice = await input.store.get(proof.invoice_id);
  if (!invoice) throw new Error('invoice not found');
  if (isExpired(invoice, input.now ?? new Date())) throw new Error('invoice expired');
  if (await input.store.isConsumed(invoice.invoiceId)) throw new Error('invoice already consumed');

  let verified: Viz402VerifiedPayment | undefined;
  if (proof.tx_id) {
    try {
      verified = await verifyByTransactionId({ invoice, txId: proof.tx_id, chain: input.chain });
    } catch (err) {
      // tx_id is only a lookup hint. If direct transaction lookup is unavailable
      // or does not contain a matching operation, fall back to receiver history.
      verified = undefined;
    }
  }
  if (!verified) {
    verified = await verifyByReceiverHistory({
      invoice,
      chain: input.chain,
      historyLimit: input.historyLimit,
    });
  }
  await input.store.consume(invoice.invoiceId, verified);
  return verified;
}

export async function verifyByTransactionId(input: { invoice: Viz402Invoice; txId: string; chain: ChainReader }): Promise<Viz402VerifiedPayment | undefined> {
  if (!input.chain.getTransaction) throw new Error('chain reader does not support getTransaction');
  const tx = await input.chain.getTransaction(input.txId);
  for (const candidate of findOperationCandidates(tx)) {
    try {
      return validateFixedAwardOperation({
        invoice: input.invoice,
        operationName: candidate.operationName,
        operation: candidate.operation,
        txId: input.txId,
        blockNum: candidate.blockNum,
      });
    } catch (err) {
      // Keep scanning: a transaction can contain multiple operations.
    }
  }
  throw new Error('matching fixed_award not found in transaction');
}

export async function verifyByReceiverHistory(input: { invoice: Viz402Invoice; chain: ChainReader; historyLimit?: number }): Promise<Viz402VerifiedPayment> {
  if (!input.chain.getAccountHistory) throw new Error('chain reader does not support getAccountHistory');
  const history = await input.chain.getAccountHistory(input.invoice.receiver, -1, input.historyLimit ?? 100);
  for (const candidate of findOperationCandidates(history)) {
    try {
      return validateFixedAwardOperation({
        invoice: input.invoice,
        operationName: candidate.operationName,
        operation: candidate.operation,
        txId: candidate.txId,
        blockNum: candidate.blockNum,
      });
    } catch (err) {
      // Ignore non-matching history entries.
    }

    // Receiver account history stores both regular and fixed awards as the
    // virtual operation receive_award. For fixed_award this history row has the
    // invoice identity and trx_id, but not the original reward_amount. Use it as
    // a discovery pointer, then validate the real fixed_award transaction.
    if (isMatchingReceiveAwardCandidate(candidate, input.invoice) && candidate.txId && input.chain.getTransaction) {
      try {
        const verified = await verifyByTransactionId({ invoice: input.invoice, txId: candidate.txId, chain: input.chain });
        if (verified) return verified;
      } catch (err) {
        // Keep scanning: transaction lookup may be temporarily unavailable.
      }
    }
  }
  throw new Error('matching fixed_award not found in receiver history');
}

function isMatchingReceiveAwardCandidate(candidate: OperationCandidate, invoice: Viz402Invoice): boolean {
  if (candidate.operationName !== 'receive_award') return false;
  const receiver = typeof candidate.operation.receiver === 'string' ? candidate.operation.receiver : undefined;
  const customSequence = normalizeHistoryUint64(candidate.operation.custom_sequence);
  const memo = typeof candidate.operation.memo === 'string' ? candidate.operation.memo : undefined;
  return receiver === invoice.receiver && customSequence === invoice.customSequence && memo === invoice.memo;
}

function normalizeHistoryUint64(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value);
  if (typeof value === 'string' && /^\d+$/.test(value)) return value;
  if (typeof value === 'bigint' && value >= BigInt(0)) return value.toString(10);
  return undefined;
}

export interface OperationCandidate {
  operationName: string;
  operation: FixedAwardOperationLike;
  txId?: string;
  blockNum?: number;
}

export interface VizJsApiLike {
  api: {
    getTransaction?: (txId: string, callback: (err: unknown, result: unknown) => void) => void;
    getTransactionAsync?: (txId: string) => Promise<unknown>;
    getAccountHistory?: (account: string, from: number, limit: number, callback: (err: unknown, result: unknown) => void) => void;
    getAccountHistoryAsync?: (account: string, from: number, limit: number) => Promise<unknown>;
  };
}

export function createVizJsChainReader(viz: VizJsApiLike): ChainReader {
  return {
    async getTransaction(txId: string): Promise<unknown> {
      if (viz.api.getTransactionAsync) return viz.api.getTransactionAsync(txId);
      if (viz.api.getTransaction) {
        return new Promise((resolve, reject) => {
          viz.api.getTransaction!(txId, (err, result) => err ? reject(err) : resolve(result));
        });
      }
      throw new Error('viz-js-lib api.getTransaction is not available');
    },
    async getAccountHistory(account: string, from: number, limit: number): Promise<unknown> {
      if (viz.api.getAccountHistoryAsync) return viz.api.getAccountHistoryAsync(account, from, limit);
      if (viz.api.getAccountHistory) {
        return new Promise((resolve, reject) => {
          viz.api.getAccountHistory!(account, from, limit, (err, result) => err ? reject(err) : resolve(result));
        });
      }
      throw new Error('viz-js-lib api.getAccountHistory is not available');
    },
  };
}

export function findOperationCandidates(value: unknown): OperationCandidate[] {
  const out: OperationCandidate[] = [];
  visit(value, {}, out, 0);
  return out;
}

function visit(value: unknown, meta: { txId?: string; blockNum?: number }, out: OperationCandidate[], depth: number): void {
  if (depth > 8) return;
  if (Array.isArray(value)) {
    const tuple = extractOperationNameAndBody(value);
    if (tuple) {
      out.push({ ...tuple, txId: meta.txId, blockNum: meta.blockNum });
      return;
    }
    // Common VIZ account history shape: [historyIndex, { op: ['fixed_award', {...}], trx_id, block }]
    if (value.length === 2 && typeof value[0] === 'number') {
      visit(value[1], meta, out, depth + 1);
      return;
    }
    for (const item of value) visit(item, meta, out, depth + 1);
    return;
  }
  if (isRecord(value)) {
    const nextMeta = {
      txId: typeof value.trx_id === 'string' ? value.trx_id : typeof value.tx_id === 'string' ? value.tx_id : typeof value.id === 'string' ? value.id : meta.txId,
      blockNum: typeof value.block === 'number' ? value.block : typeof value.block_num === 'number' ? value.block_num : meta.blockNum,
    };
    const direct = extractOperationNameAndBody(value);
    if (direct) {
      out.push({ ...direct, txId: nextMeta.txId, blockNum: nextMeta.blockNum });
    }
    if ('op' in value) visit(value.op, nextMeta, out, depth + 1);
    if ('operations' in value) visit(value.operations, nextMeta, out, depth + 1);
    if ('operation' in value && Array.isArray(value.operation)) visit(value.operation, nextMeta, out, depth + 1);
    return;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
