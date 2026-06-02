import { describe, expect, it } from 'vitest';
import {
  createInvoice,
  createMemo,
  decodePaymentHeader,
  deriveCustomSequence,
  encodePaymentHeader,
  invoiceToRequirement,
  isExpired,
  validatePaymentRequirement,
} from '../src/index.js';

describe('@viz402/core invoice helpers', () => {
  it('creates a VIZ-402 fixed award invoice without max_energy', () => {
    const invoice = createInvoice({
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      invoiceId: 'v402_abc123',
      now: new Date('2026-06-02T18:00:00Z'),
      ttlSeconds: 300,
    });

    expect(invoice).toEqual({
      invoiceId: 'v402_abc123',
      scheme: 'viz-fixed-award',
      network: 'viz',
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      customSequence: deriveCustomSequence({ receiver: 'api-account', invoiceId: 'v402_abc123' }),
      memo: 'viz402:v402_abc123',
      expiresAt: '2026-06-02T18:05:00.000Z',
      resource: undefined,
    });

    const requirement = invoiceToRequirement(invoice) as Record<string, unknown>;
    expect(requirement.max_energy).toBeUndefined();
    validatePaymentRequirement(requirement);
  });

  it('roundtrips payment headers as base64url JSON', () => {
    const header = encodePaymentHeader({
      scheme: 'viz-fixed-award',
      network: 'viz',
      invoice_id: 'v402_abc123',
      tx_id: 'trx123',
    });

    expect(header).not.toContain('+');
    expect(header).not.toContain('/');
    expect(decodePaymentHeader(header)).toEqual({
      scheme: 'viz-fixed-award',
      network: 'viz',
      invoice_id: 'v402_abc123',
      tx_id: 'trx123',
    });
  });

  it('keeps custom_sequence as a JSON-safe uint64 string', () => {
    const customSequence = deriveCustomSequence({ receiver: 'api-account', invoiceId: 'v402_abc123' });
    expect(customSequence).toMatch(/^\d+$/);
    expect(BigInt(customSequence)).toBeLessThanOrEqual(BigInt(Number.MAX_SAFE_INTEGER));
  });

  it('rejects invalid memo ids and expired invoices', () => {
    expect(() => createMemo('bad id')).toThrow(/whitespace/);
    const invoice = createInvoice({
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      invoiceId: 'v402_old',
      now: new Date('2026-06-02T18:00:00Z'),
      ttlSeconds: 1,
    });
    expect(isExpired(invoice, new Date('2026-06-02T18:00:02Z'))).toBe(true);
  });
});
