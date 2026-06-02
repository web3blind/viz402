import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { encodePaymentHeader } from '@viz402/core';
import { MemoryInvoiceStore } from '@viz402/server';
import { requireViz402 } from '../src/index.js';

describe('@viz402/express', () => {
  it('returns 402 without payment and then forwards payer after verification', async () => {
    const store = new MemoryInvoiceStore();
    const app = express();
    app.use(express.json());
    app.post('/api/analyze', requireViz402({
      receiver: 'api-account',
      rewardAmount: '1.000 VIZ',
      ttlSeconds: 300,
      now: () => new Date('2026-06-02T18:00:00Z'),
      store,
      chain: {
        async getTransaction(txId) {
          const invoice = [...(store as unknown as { invoices: Map<string, unknown> }).invoices.values()][0] as any;
          return {
            id: txId,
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
    }), (req, res) => {
      res.json({ ok: true, payer: req.viz402?.payer, body: req.body });
    });

    const first = await request(app)
      .post('/api/analyze')
      .send({ text: 'hello' })
      .expect(402);

    expect(first.body.accepts[0]).toMatchObject({
      scheme: 'viz-fixed-award',
      receiver: 'api-account',
      reward_amount: '1.000 VIZ',
    });
    expect(first.body.accepts[0].max_energy).toBeUndefined();

    const invoiceId = first.body.accepts[0].memo.replace('viz402:', '');
    const header = encodePaymentHeader({
      scheme: 'viz-fixed-award',
      network: 'viz',
      invoice_id: invoiceId,
      tx_id: 'trx123',
    });

    const second = await request(app)
      .post('/api/analyze')
      .set('X-VIZ402-PAYMENT', header)
      .send({ text: 'hello' })
      .expect(200);

    expect(second.body).toEqual({ ok: true, payer: 'alice', body: { text: 'hello' } });
  });
});
