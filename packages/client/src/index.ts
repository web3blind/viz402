import {
  decodePaymentHeader,
  encodePaymentHeader,
  validatePaymentRequirement,
  type Viz402PaymentProof,
  type Viz402PaymentRequiredResponse,
  type Viz402PaymentRequirement,
} from '@viz402/core';

export interface VizBroadcastLike {
  fixedAward?: (...args: unknown[]) => unknown;
  fixedAwardWith?: (...args: unknown[]) => unknown;
  fixed_award?: (...args: unknown[]) => unknown;
}

export interface VizLike {
  broadcast: VizBroadcastLike;
}

export interface PayInvoiceInput {
  invoice: Viz402PaymentRequirement;
  payer: string;
  regularWif: string;
  maxEnergy: number;
  viz: VizLike;
  beneficiaries?: unknown[];
}

export interface PayInvoiceResult {
  proof: Viz402PaymentProof;
  txId?: string;
  signedTransaction?: unknown;
}

export async function parsePaymentRequired(response: Response): Promise<Viz402PaymentRequiredResponse | null> {
  if (response.status !== 402) return null;
  const body = await response.clone().json() as unknown;
  if (!isPaymentRequiredResponse(body)) throw new Error('invalid VIZ-402 payment required response');
  return body;
}

export async function payInvoice(input: PayInvoiceInput): Promise<PayInvoiceResult> {
  validatePaymentRequirement(input.invoice);
  const beneficiaries = input.beneficiaries ?? [];
  const callbackResult = await callFixedAward(input.viz.broadcast, [
    input.regularWif,
    input.payer,
    input.invoice.receiver,
    input.invoice.reward_amount,
    input.maxEnergy,
    input.invoice.custom_sequence,
    input.invoice.memo,
    beneficiaries,
  ]);

  const txId = extractTxId(callbackResult);
  return {
    proof: {
      scheme: input.invoice.scheme,
      network: input.invoice.network,
      invoice_id: extractInvoiceId(input.invoice.memo),
      tx_id: txId,
    },
    txId,
    signedTransaction: callbackResult,
  };
}

export interface FetchWithViz402Options {
  payer: string;
  regularWif: string;
  maxEnergy: number;
  viz: VizLike;
  fetch?: typeof fetch;
}

export async function fetchWithViz402(input: RequestInfo | URL, init: RequestInit = {}, options: FetchWithViz402Options): Promise<Response> {
  const fetchImpl = options.fetch ?? fetch;
  const first = await fetchImpl(input, init);
  if (first.status !== 402) return first;

  const paymentRequired = await parsePaymentRequired(first);
  if (!paymentRequired || paymentRequired.accepts.length === 0) return first;
  const invoice = paymentRequired.accepts[0];
  const payment = await payInvoice({
    invoice,
    payer: options.payer,
    regularWif: options.regularWif,
    maxEnergy: options.maxEnergy,
    viz: options.viz,
  });
  const retryInit = cloneRequestInitWithPayment(init, payment.proof);
  return fetchImpl(input, retryInit);
}

export function decodeViz402PaymentHeader(header: string): Viz402PaymentProof {
  return decodePaymentHeader(header);
}

function cloneRequestInitWithPayment(init: RequestInit, proof: Viz402PaymentProof): RequestInit {
  const headers = new Headers(init.headers ?? {});
  headers.set('X-VIZ402-PAYMENT', encodePaymentHeader(proof));
  return { ...init, headers };
}

async function callFixedAward(broadcast: VizBroadcastLike, positionalArgs: unknown[]): Promise<unknown> {
  const fn = broadcast.fixedAward ?? broadcast.fixed_award;
  if (fn) {
    return new Promise((resolve, reject) => {
      fn.call(broadcast, ...positionalArgs, (err: unknown, result: unknown) => err ? reject(err) : resolve(result));
    });
  }
  if (broadcast.fixedAwardWith) {
    const [wif, initiator, receiver, reward_amount, max_energy, custom_sequence, memo, beneficiaries] = positionalArgs;
    return new Promise((resolve, reject) => {
      broadcast.fixedAwardWith!.call(broadcast, wif, {
        initiator,
        receiver,
        reward_amount,
        max_energy,
        custom_sequence,
        memo,
        beneficiaries,
      }, (err: unknown, result: unknown) => err ? reject(err) : resolve(result));
    });
  }
  throw new Error('viz-js-lib broadcast.fixedAward/fixedAwardWith method not found');
}

function extractTxId(result: unknown): string | undefined {
  if (!isRecord(result)) return undefined;
  for (const key of ['id', 'tx_id', 'trx_id', 'transaction_id']) {
    const value = result[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return undefined;
}

function extractInvoiceId(memo: string): string {
  if (!memo.startsWith('viz402:')) throw new Error('invoice memo must start with viz402:');
  return memo.slice('viz402:'.length);
}

function isPaymentRequiredResponse(value: unknown): value is Viz402PaymentRequiredResponse {
  if (!isRecord(value) || value.x402Version !== 1 || !Array.isArray(value.accepts)) return false;
  value.accepts.forEach(validatePaymentRequirement);
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
