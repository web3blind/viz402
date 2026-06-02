import { describe, expect, it } from 'vitest';
import { encodePaymentHeader } from '@viz402/core';
import {
  createPaymentRequiredResponse,
  createVizJsChainReader,
  findOperationCandidates,
  MemoryInvoiceStore,
  verifyPayment,
} from '../src/index.js';

describe('@viz402/server', () => {
  it('creates 402 payment requirements and stores the invoice', async () => {
    const store = new MemoryInvoiceStore();
    const { invoice, response } = await createPaymentRequiredResponse({
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      now: new Date('2026-06-02T18:00:00Z'),
      ttlSeconds: 300,
      store,
    });

    expect(await store.get(invoice.invoiceId)).toEqual(invoice);
    expect(response).toEqual({
      x402Version: 1,
      accepts: [{
        scheme: 'viz-fixed-award',
        network: 'viz',
        receiver: 'api-account',
        reward_amount: '1.000 VIZ',
        custom_sequence: invoice.customSequence,
        memo: invoice.memo,
        expires_at: invoice.expiresAt,
      }],
    });
  });

  it('verifies by tx_id, consumes invoice, and exposes payer from initiator', async () => {
    const store = new MemoryInvoiceStore();
    const { invoice } = await createPaymentRequiredResponse({
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      now: new Date('2026-06-02T18:00:00Z'),
      ttlSeconds: 300,
      store,
    });
    const header = encodePaymentHeader({
      scheme: 'viz-fixed-award',
      network: 'viz',
      invoice_id: invoice.invoiceId,
      tx_id: 'trx123',
    });

    const verified = await verifyPayment({
      paymentHeader: header,
      now: new Date('2026-06-02T18:01:00Z'),
      store,
      chain: {
        async getTransaction(txId) {
          expect(txId).toBe('trx123');
          return {
            id: 'trx123',
            block_num: 42,
            operations: [['fixed_award', {
              initiator: 'alice',
              receiver: 'api-account',
              reward_amount: '1.000 VIZ',
              max_energy: 500,
              custom_sequence: invoice.customSequence,
              memo: invoice.memo,
              beneficiaries: [],
            }]],
          };
        },
      },
    });

    expect(verified.payer).toBe('alice');
    expect(verified.txId).toBe('trx123');
    await expect(verifyPayment({
      paymentHeader: header,
      now: new Date('2026-06-02T18:01:00Z'),
      store,
      chain: { async getTransaction() { throw new Error('should not be called'); } },
    })).rejects.toThrow(/already consumed/);
  });

  it('falls back to receiver history when tx_id is absent', async () => {
    const store = new MemoryInvoiceStore();
    const { invoice } = await createPaymentRequiredResponse({
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      now: new Date('2026-06-02T18:00:00Z'),
      ttlSeconds: 300,
      store,
    });

    const verified = await verifyPayment({
      proof: {
        scheme: 'viz-fixed-award',
        network: 'viz',
        invoice_id: invoice.invoiceId,
      },
      now: new Date('2026-06-02T18:01:00Z'),
      store,
      chain: {
        async getAccountHistory(account, from, limit) {
          expect(account).toBe('api-account');
          expect(from).toBe(-1);
          expect(limit).toBe(100);
          return [[1001, {
            trx_id: 'history-trx',
            block: 99,
            op: ['fixed_award', {
              initiator: 'bob',
              receiver: 'api-account',
              reward_amount: '1.000 VIZ',
              max_energy: 1000,
              custom_sequence: invoice.customSequence,
              memo: invoice.memo,
              beneficiaries: [],
            }],
          }]];
        },
      },
    });

    expect(verified).toMatchObject({ payer: 'bob', txId: 'history-trx', blockNum: 99 });
  });

  it('rejects expired invoices before chain lookup', async () => {
    const store = new MemoryInvoiceStore();
    const { invoice } = await createPaymentRequiredResponse({
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      now: new Date('2026-06-02T18:00:00Z'),
      ttlSeconds: 1,
      store,
    });

    await expect(verifyPayment({
      proof: { scheme: 'viz-fixed-award', network: 'viz', invoice_id: invoice.invoiceId },
      now: new Date('2026-06-02T18:00:02Z'),
      store,
      chain: { async getAccountHistory() { throw new Error('should not be called'); } },
    })).rejects.toThrow(/expired/);
  });

  it('extracts candidates from transaction and account history shapes', () => {
    expect(findOperationCandidates({ operations: [['fixed_award', { initiator: 'alice' }]], id: 'trx' })).toHaveLength(1);
    expect(findOperationCandidates([[1, { trx_id: 'trx', op: ['fixed_award', { initiator: 'bob' }] }]])[0]).toMatchObject({
      operationName: 'fixed_award',
      txId: 'trx',
    });
  });

  it('wraps callback-style viz-js-lib read APIs', async () => {
    const reader = createVizJsChainReader({
      api: {
        getTransaction(txId, callback) {
          callback(null, { id: txId });
        },
        getAccountHistory(account, from, limit, callback) {
          callback(null, { account, from, limit });
        },
      },
    });

    await expect(reader.getTransaction!('trx123')).resolves.toEqual({ id: 'trx123' });
    await expect(reader.getAccountHistory!('api-account', -1, 10)).resolves.toEqual({
      account: 'api-account',
      from: -1,
      limit: 10,
    });
  });

  it('treats tx_id as hint and falls back to receiver history', async () => {
    const store = new MemoryInvoiceStore();
    const { invoice } = await createPaymentRequiredResponse({
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      now: new Date('2026-06-02T18:00:00Z'),
      ttlSeconds: 300,
      store,
    });

    const verified = await verifyPayment({
      proof: {
        scheme: 'viz-fixed-award',
        network: 'viz',
        invoice_id: invoice.invoiceId,
        tx_id: 'bad-or-unavailable',
      },
      now: new Date('2026-06-02T18:01:00Z'),
      store,
      chain: {
        async getTransaction() {
          throw new Error('temporary tx lookup failure');
        },
        async getAccountHistory() {
          return [[1, { trx_id: 'history-trx', op: ['fixed_award', {
            initiator: 'fallback-payer',
            receiver: 'api-account',
            reward_amount: '1.000 VIZ',
            max_energy: 500,
            custom_sequence: invoice.customSequence,
            memo: invoice.memo,
            beneficiaries: [],
          }] }]];
        },
      },
    });

    expect(verified.payer).toBe('fallback-payer');
  });

  it('uses receiver receive_award history as a pointer to the original fixed_award transaction', async () => {
    const store = new MemoryInvoiceStore();
    const { invoice } = await createPaymentRequiredResponse({
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      now: new Date('2026-06-02T18:00:00Z'),
      ttlSeconds: 300,
      store,
    });

    const verified = await verifyPayment({
      proof: {
        scheme: 'viz-fixed-award',
        network: 'viz',
        invoice_id: invoice.invoiceId,
      },
      now: new Date('2026-06-02T18:01:00Z'),
      store,
      chain: {
        async getAccountHistory() {
          return [[952, {
            trx_id: 'fixed-award-trx',
            block: 99,
            op: ['receive_award', {
              initiator: 'dream-world',
              receiver: 'api-account',
              custom_sequence: Number(invoice.customSequence),
              memo: invoice.memo,
              shares: '0.999989 SHARES',
            }],
          }]];
        },
        async getTransaction(txId) {
          expect(txId).toBe('fixed-award-trx');
          return {
            transaction_id: txId,
            block_num: 99,
            operations: [['fixed_award', {
              initiator: 'dream-world',
              receiver: 'api-account',
              reward_amount: '1.000 VIZ',
              max_energy: 3000,
              custom_sequence: invoice.customSequence,
              memo: invoice.memo,
              beneficiaries: [],
            }]],
          };
        },
      },
    });

    expect(verified).toMatchObject({ payer: 'dream-world', txId: 'fixed-award-trx', blockNum: 99 });
  });
});
