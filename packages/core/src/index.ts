import { createHash, randomBytes } from 'node:crypto';

export const VIZ402_VERSION = 1 as const;
export const VIZ402_SCHEME = 'viz-fixed-award' as const;
export const VIZ402_NETWORK = 'viz' as const;

export type Viz402Scheme = typeof VIZ402_SCHEME;
export type Viz402Network = typeof VIZ402_NETWORK;

export interface Viz402ResourceBinding {
  method: string;
  url: string;
  bodyHash?: string;
}

export interface Viz402Invoice {
  invoiceId: string;
  scheme: Viz402Scheme;
  network: Viz402Network;
  receiver: string;
  rewardAmount: string;
  customSequence: string;
  memo: string;
  expiresAt: string;
  resource?: Viz402ResourceBinding;
}

export interface Viz402PaymentRequirement {
  scheme: Viz402Scheme;
  network: Viz402Network;
  receiver: string;
  reward_amount: string;
  custom_sequence: string;
  memo: string;
  expires_at: string;
}

export interface Viz402PaymentRequiredResponse {
  x402Version: 1;
  accepts: Viz402PaymentRequirement[];
}

export interface Viz402PaymentProof {
  scheme: Viz402Scheme;
  network: Viz402Network;
  invoice_id: string;
  tx_id?: string;
}

export interface FixedAwardOperationLike {
  initiator?: unknown;
  receiver?: unknown;
  reward_amount?: unknown;
  max_energy?: unknown;
  custom_sequence?: unknown;
  memo?: unknown;
  beneficiaries?: unknown;
}

export interface Viz402VerifiedPayment {
  paid: true;
  invoiceId: string;
  payer: string;
  receiver: string;
  rewardAmount: string;
  customSequence: string;
  memo: string;
  txId?: string;
  blockNum?: number;
  operation: 'fixed_award';
  rawOperation?: unknown;
}

export interface CreateInvoiceInput {
  receiver: string;
  rewardAmount: string;
  ttlSeconds?: number;
  invoiceId?: string;
  now?: Date;
  resource?: Viz402ResourceBinding;
}

export function createInvoice(input: CreateInvoiceInput): Viz402Invoice {
  const now = input.now ?? new Date();
  const ttlSeconds = input.ttlSeconds ?? 300;
  const invoiceId = input.invoiceId ?? `v402_${randomBytes(16).toString('hex')}`;
  const memo = createMemo(invoiceId);
  return {
    invoiceId,
    scheme: VIZ402_SCHEME,
    network: VIZ402_NETWORK,
    receiver: input.receiver,
    rewardAmount: input.rewardAmount,
    customSequence: deriveCustomSequence({ receiver: input.receiver, invoiceId }),
    memo,
    expiresAt: new Date(now.getTime() + ttlSeconds * 1000).toISOString(),
    resource: input.resource,
  };
}

export function createMemo(invoiceId: string): string {
  if (!invoiceId || /\s/.test(invoiceId)) {
    throw new Error('invoiceId must be non-empty and contain no whitespace');
  }
  return `viz402:${invoiceId}`;
}

export function deriveCustomSequence(input: { receiver: string; invoiceId: string }): string {
  const digest = createHash('sha256')
    .update(`viz402:${input.receiver}:${input.invoiceId}`)
    .digest();
  // VIZ exposes custom_sequence as uint64, but public JSON-RPC clients parse
  // account-history numbers as JavaScript numbers. Keep generated invoice
  // sequences inside Number.MAX_SAFE_INTEGER so receiver-history verification
  // remains exact in browser/node clients.
  const value = digest.readBigUInt64BE(0) % BigInt('9007199254740992');
  return value.toString(10);
}

export function invoiceToRequirement(invoice: Viz402Invoice): Viz402PaymentRequirement {
  return {
    scheme: invoice.scheme,
    network: invoice.network,
    receiver: invoice.receiver,
    reward_amount: invoice.rewardAmount,
    custom_sequence: invoice.customSequence,
    memo: invoice.memo,
    expires_at: invoice.expiresAt,
  };
}

export function paymentRequiredResponse(invoice: Viz402Invoice): Viz402PaymentRequiredResponse {
  return {
    x402Version: VIZ402_VERSION,
    accepts: [invoiceToRequirement(invoice)],
  };
}

export function encodePaymentHeader(proof: Viz402PaymentProof): string {
  validatePaymentProof(proof);
  const json = JSON.stringify(proof);
  return Buffer.from(json, 'utf8').toString('base64url');
}

export function decodePaymentHeader(header: string): Viz402PaymentProof {
  if (!header) throw new Error('payment header is empty');
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'));
  } catch (err) {
    throw new Error('payment header is not valid base64url JSON');
  }
  validatePaymentProof(parsed);
  return parsed;
}

export function validatePaymentRequirement(value: unknown): asserts value is Viz402PaymentRequirement {
  const req = requireRecord(value, 'payment requirement');
  requireLiteral(req.scheme, VIZ402_SCHEME, 'scheme');
  requireLiteral(req.network, VIZ402_NETWORK, 'network');
  requireString(req.receiver, 'receiver');
  requireString(req.reward_amount, 'reward_amount');
  requireUint64String(req.custom_sequence, 'custom_sequence');
  requireString(req.memo, 'memo');
  requireIsoDate(req.expires_at, 'expires_at');
}

export function validatePaymentProof(value: unknown): asserts value is Viz402PaymentProof {
  const proof = requireRecord(value, 'payment proof');
  requireLiteral(proof.scheme, VIZ402_SCHEME, 'scheme');
  requireLiteral(proof.network, VIZ402_NETWORK, 'network');
  requireString(proof.invoice_id, 'invoice_id');
  if ('tx_id' in proof && proof.tx_id !== undefined) requireString(proof.tx_id, 'tx_id');
}

export function isExpired(invoice: Viz402Invoice, now = new Date()): boolean {
  return new Date(invoice.expiresAt).getTime() <= now.getTime();
}

export function validateFixedAwardOperation(input: {
  invoice: Viz402Invoice;
  operationName?: unknown;
  operation: FixedAwardOperationLike;
  txId?: string;
  blockNum?: number;
}): Viz402VerifiedPayment {
  if (input.operationName !== undefined && input.operationName !== 'fixed_award') {
    throw new Error(`operation must be fixed_award, got ${String(input.operationName)}`);
  }
  const op = input.operation;
  const payer = requireString(op.initiator, 'initiator');
  const receiver = requireString(op.receiver, 'receiver');
  const rewardAmount = requireString(op.reward_amount, 'reward_amount');
  const customSequence = normalizeUint64(op.custom_sequence, 'custom_sequence');
  const memo = requireString(op.memo, 'memo');

  if (receiver !== input.invoice.receiver) throw new Error('fixed_award receiver does not match invoice');
  if (rewardAmount !== input.invoice.rewardAmount) throw new Error('fixed_award reward_amount does not match invoice');
  if (customSequence !== input.invoice.customSequence) throw new Error('fixed_award custom_sequence does not match invoice');
  if (memo !== input.invoice.memo) throw new Error('fixed_award memo does not match invoice');

  return {
    paid: true,
    invoiceId: input.invoice.invoiceId,
    payer,
    receiver,
    rewardAmount,
    customSequence,
    memo,
    txId: input.txId,
    blockNum: input.blockNum,
    operation: 'fixed_award',
    rawOperation: input.operation,
  };
}

export function extractOperationNameAndBody(entry: unknown): { operationName: string; operation: FixedAwardOperationLike } | null {
  if (Array.isArray(entry) && typeof entry[0] === 'string' && isRecord(entry[1])) {
    return { operationName: entry[0], operation: entry[1] as FixedAwardOperationLike };
  }
  if (isRecord(entry)) {
    if (typeof entry.type === 'string' && isRecord(entry.value)) {
      return { operationName: entry.type, operation: entry.value as FixedAwardOperationLike };
    }
    if (typeof entry.operation === 'string') {
      return { operationName: entry.operation, operation: entry as FixedAwardOperationLike };
    }
  }
  return null;
}

export function normalizeUint64(value: unknown, field: string): string {
  if (typeof value === 'bigint') {
    if (value < 0n) throw new Error(`${field} must be uint64`);
    return value.toString(10);
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${field} number must be a safe non-negative integer`);
    return String(value);
  }
  if (typeof value === 'string') {
    requireUint64String(value, field);
    return value;
  }
  throw new Error(`${field} must be uint64 string, bigint, or safe integer`);
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${label} must be an object`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireLiteral(value: unknown, expected: string, field: string): void {
  if (value !== expected) throw new Error(`${field} must be ${expected}`);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`${field} must be a non-empty string`);
  return value;
}

function requireUint64String(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new Error(`${field} must be a uint64 decimal string`);
  const n = BigInt(value);
  if (n < 0n || n > 18446744073709551615n) throw new Error(`${field} is outside uint64 range`);
  return value;
}

function requireIsoDate(value: unknown, field: string): void {
  const dateValue = requireString(value, field);
  if (Number.isNaN(new Date(dateValue).getTime())) throw new Error(`${field} must be a valid ISO date`);
}
