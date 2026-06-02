import { describe, expect, it } from 'vitest';
import { createInvoice, validateFixedAwardOperation } from '../src/index.js';

const invoice = createInvoice({
  receiver: 'api-account',
  rewardAmount: '1.000 VIZ',
  invoiceId: 'v402_abc123',
  now: new Date('2026-06-02T18:00:00Z'),
});

const validOperation = {
  initiator: 'alice',
  receiver: 'api-account',
  reward_amount: '1.000 VIZ',
  max_energy: 500,
  custom_sequence: invoice.customSequence,
  memo: invoice.memo,
  beneficiaries: [],
};

describe('@viz402/core fixed_award validation', () => {
  it('accepts a matching fixed_award and returns payer from initiator', () => {
    const verified = validateFixedAwardOperation({
      invoice,
      operationName: 'fixed_award',
      operation: validOperation,
      txId: 'trx123',
      blockNum: 42,
    });

    expect(verified).toMatchObject({
      paid: true,
      invoiceId: 'v402_abc123',
      payer: 'alice',
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      customSequence: invoice.customSequence,
      memo: invoice.memo,
      txId: 'trx123',
      blockNum: 42,
      operation: 'fixed_award',
    });
  });

  it('does not require initiator to match anything in the invoice', () => {
    const verified = validateFixedAwardOperation({
      invoice,
      operationName: 'fixed_award',
      operation: { ...validOperation, initiator: 'someone-else' },
    });
    expect(verified.payer).toBe('someone-else');
  });

  it.each([
    ['receiver', { receiver: 'wrong' }, /receiver/],
    ['reward_amount', { reward_amount: '2.000 VIZ' }, /reward_amount/],
    ['custom_sequence', { custom_sequence: '999' }, /custom_sequence/],
    ['memo', { memo: 'viz402:other' }, /memo/],
  ])('rejects wrong %s', (_name, patch, message) => {
    expect(() => validateFixedAwardOperation({
      invoice,
      operationName: 'fixed_award',
      operation: { ...validOperation, ...patch },
    })).toThrow(message);
  });

  it('rejects a different operation type', () => {
    expect(() => validateFixedAwardOperation({
      invoice,
      operationName: 'transfer',
      operation: validOperation,
    })).toThrow(/fixed_award/);
  });
});
