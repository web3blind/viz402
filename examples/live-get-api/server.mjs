import express from 'express';
import viz from 'viz-js-lib';
import {
  createPaymentRequiredResponse,
  createVizJsChainReader,
  MemoryInvoiceStore,
  verifyPayment,
} from '../../packages/server/dist/index.js';

const PORT = Number(process.env.PORT || 4020);
const VIZ_NODE = process.env.VIZ_NODE || 'https://api.viz.world/';
const RECEIVER = process.env.VIZ402_RECEIVER || 'denis-skripnik';
const REWARD_AMOUNT = process.env.VIZ402_REWARD_AMOUNT || '1.000 VIZ';
const TTL_SECONDS = Number(process.env.VIZ402_TTL_SECONDS || 3600);
const HISTORY_LIMIT = Number(process.env.VIZ402_HISTORY_LIMIT || 200);

viz.config.set('websocket', VIZ_NODE);
const chain = createVizJsChainReader(viz);
const store = new MemoryInvoiceStore();
const app = express();

app.disable('x-powered-by');

app.get('/', (_req, res) => {
  res.type('text/plain').send([
    'VIZ-402 live manual test',
    '',
    `Receiver: ${RECEIVER}`,
    `Reward amount: ${REWARD_AMOUNT}`,
    '',
    'Open /api/paid to get a fresh HTTP 402 payment requirement.',
  ].join('\n'));
});

app.get('/health', async (_req, res) => {
  try {
    const dgp = await new Promise((resolve, reject) => {
      viz.api.getDynamicGlobalProperties((err, result) => err ? reject(err) : resolve(result));
    });
    res.json({ ok: true, node: VIZ_NODE, head_block_number: dgp.head_block_number, time: dgp.time });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

app.get('/api/paid', async (req, res) => {
  try {
    const paymentHeader = req.header('X-VIZ402-PAYMENT');
    const invoiceId = typeof req.query.invoice_id === 'string' ? req.query.invoice_id : undefined;

    if (!paymentHeader && !invoiceId) {
      const { invoice, response } = await createPaymentRequiredResponse({
        receiver: RECEIVER,
        rewardAmount: REWARD_AMOUNT,
        ttlSeconds: TTL_SECONDS,
        resource: { method: 'GET', url: req.originalUrl },
        store,
      });
      const baseUrl = absoluteUrl(req);
      const checkUrl = `${baseUrl}/api/paid?invoice_id=${encodeURIComponent(invoice.invoiceId)}`;
      res.status(402).json({
        ...response,
        manual_test: {
          account_to_award: RECEIVER,
          reward_amount: REWARD_AMOUNT,
          custom_sequence: invoice.customSequence,
          memo: invoice.memo,
          check_url: checkUrl,
          note: 'After broadcasting fixed_award with these exact fields, open check_url.',
        },
      });
      return;
    }

    const verified = await verifyPayment({
      paymentHeader,
      proof: invoiceId ? { scheme: 'viz-fixed-award', network: 'viz', invoice_id: invoiceId } : undefined,
      store,
      chain,
      historyLimit: HISTORY_LIMIT,
    });

    res.json({
      ok: true,
      message: 'VIZ-402 payment verified. This is the protected GET API result.',
      viz402: verified,
      protected_data: {
        demo: 'Hello from paid VIZ-402 GET API',
        receiver: RECEIVER,
        reward_amount: REWARD_AMOUNT,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err) {
    res.status(402).json({
      x402Version: 1,
      ok: false,
      pending: true,
      error: String(err?.message || err),
      hint: 'If you already awarded, wait a few seconds for the block, then refresh the same check_url.',
    });
  }
});

function absoluteUrl(req) {
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const host = req.get('x-forwarded-host') || req.get('host');
  return `${proto}://${host}`;
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`VIZ-402 live GET test listening on http://127.0.0.1:${PORT}`);
  console.log(`Receiver: ${RECEIVER}`);
  console.log(`Reward amount: ${REWARD_AMOUNT}`);
  console.log(`VIZ node: ${VIZ_NODE}`);
});
