import { describe, expect, it, vi } from 'vitest';
import { decodePaymentHeader } from '@viz402/core';
import { fetchWithViz402, payInvoice } from '../src/index.js';

const invoice = {
  scheme: 'viz-fixed-award' as const,
  network: 'viz' as const,
  receiver: 'api-account',
  reward_amount: '1.000 VIZ',
  custom_sequence: '123456789',
  memo: 'viz402:v402_abc123',
  expires_at: '2026-06-02T18:30:00Z',
};

describe('@viz402/client', () => {
  it('pays an invoice through viz-js-lib fixedAward using client-side maxEnergy', async () => {
    const fixedAward = vi.fn((...args: unknown[]) => {
      const callback = args.at(-1) as (err: unknown, result: unknown) => void;
      callback(null, { id: 'trx123' });
    });

    const result = await payInvoice({
      invoice,
      payer: 'alice',
      regularWif: '[REDACTED]',
      maxEnergy: 500,
      beneficiaries: [],
      viz: { broadcast: { fixedAward } },
    });

    expect(fixedAward).toHaveBeenCalledWith(
      '[REDACTED]',
      'alice',
      'api-account',
      '1.000 VIZ',
      500,
      '123456789',
      'viz402:v402_abc123',
      [],
      expect.any(Function),
    );
    expect(result.proof).toEqual({
      scheme: 'viz-fixed-award',
      network: 'viz',
      invoice_id: 'v402_abc123',
      tx_id: 'trx123',
    });
  });

  it('retries the same request with only a payment header added', async () => {
    const fixedAward = vi.fn((...args: unknown[]) => {
      const callback = args.at(-1) as (err: unknown, result: unknown) => void;
      callback(null, { id: 'trx123' });
    });
    const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ input, init });
      if (calls.length === 1) {
        return new Response(JSON.stringify({ x402Version: 1, accepts: [invoice] }), { status: 402 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const response = await fetchWithViz402('https://api.example.test/analyze', {
      method: 'POST',
      body: JSON.stringify({ text: 'hello' }),
      headers: { 'Content-Type': 'application/json' },
    }, {
      payer: 'alice',
      regularWif: '[REDACTED]',
      maxEnergy: 777,
      viz: { broadcast: { fixedAward } },
      fetch: fetchMock as unknown as typeof fetch,
    });

    expect(response.status).toBe(200);
    expect(calls).toHaveLength(2);
    expect(calls[1].input).toBe(calls[0].input);
    expect(calls[1].init?.method).toBe('POST');
    expect(calls[1].init?.body).toBe(calls[0].init?.body);
    const headers = new Headers(calls[1].init?.headers);
    const proof = decodePaymentHeader(headers.get('X-VIZ402-PAYMENT')!);
    expect(proof).toEqual({
      scheme: 'viz-fixed-award',
      network: 'viz',
      invoice_id: 'v402_abc123',
      tx_id: 'trx123',
    });
  });

  it('supports fixedAwardWith when generated positional method is absent', async () => {
    const fixedAwardWith = vi.fn((wif: string, options: unknown, callback: (err: unknown, result: unknown) => void) => {
      callback(null, { transaction_id: 'trx456' });
    });

    const result = await payInvoice({
      invoice,
      payer: 'alice',
      regularWif: '[REDACTED]',
      maxEnergy: 500,
      viz: { broadcast: { fixedAwardWith } },
    });

    expect(fixedAwardWith).toHaveBeenCalledWith('[REDACTED]', {
      initiator: 'alice',
      receiver: 'api-account',
      reward_amount: '1.000 VIZ',
      max_energy: 500,
      custom_sequence: '123456789',
      memo: 'viz402:v402_abc123',
      beneficiaries: [],
    }, expect.any(Function));
    expect(result.txId).toBe('trx456');
  });
});
