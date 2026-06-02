# Express integration

`@viz402/express` provides `requireViz402(options)`, an Express middleware for protected routes.

## Install

```bash
npm install @viz402/express @viz402/server viz-js-lib express
```

## Middleware options

```ts
interface RequireViz402Options {
  receiver: string;
  rewardAmount: string;
  chain: ChainReader;
  store?: InvoiceStore;
  ttlSeconds?: number;
  historyLimit?: number;
  now?: () => Date;
}
```

- `receiver` — VIZ account that receives the fixed award.
- `rewardAmount` — exact asset string that must appear in the verified operation, for example `1.000 VIZ`.
- `chain` — implementation that can read VIZ transactions and/or receiver history.
- `store` — invoice storage. Defaults to `MemoryInvoiceStore`, which is useful for demos but not durable across restarts.
- `ttlSeconds` — invoice lifetime. Default comes from `@viz402/core` invoice creation.
- `historyLimit` — number of recent receiver-history rows to scan when direct transaction lookup is absent or insufficient.
- `now` — test hook for deterministic expiry checks.

## Full example

```ts
import express from 'express';
import viz from 'viz-js-lib';
import { requireViz402 } from '@viz402/express';
import { createVizJsChainReader, MemoryInvoiceStore } from '@viz402/server';

viz.config.set('websocket', 'https://api.viz.world/');

const app = express();
const store = new MemoryInvoiceStore();
const chain = createVizJsChainReader(viz);

app.get('/api/paid', requireViz402({
  receiver: 'denis-skripnik',
  rewardAmount: '1.000 VIZ',
  store,
  chain,
  ttlSeconds: 300,
}), (req, res) => {
  res.json({
    ok: true,
    payer: req.viz402?.payer,
    txId: req.viz402?.txId,
  });
});

app.listen(3000);
```

## Request lifecycle

### Request without payment header

The middleware creates an invoice, stores it, and responds with `402`:

```json
{
  "x402Version": 1,
  "accepts": [
    {
      "scheme": "viz-fixed-award",
      "network": "viz",
      "receiver": "denis-skripnik",
      "reward_amount": "1.000 VIZ",
      "custom_sequence": "...",
      "memo": "viz402:v402_...",
      "expires_at": "..."
    }
  ]
}
```

### Request with payment header

The middleware decodes `X-VIZ402-PAYMENT`, loads the invoice, verifies the VIZ operation, consumes the invoice, and sets:

```ts
req.viz402 = {
  paid: true,
  invoiceId: 'v402_...',
  payer: 'dream-world',
  receiver: 'denis-skripnik',
  rewardAmount: '1.000 VIZ',
  customSequence: '...',
  memo: 'viz402:v402_...',
  txId: '...',
  operation: 'fixed_award',
};
```

The protected route can use `req.viz402.payer` for logging, personalization, or app-specific account policy.

## Production notes

- Replace `MemoryInvoiceStore` with durable storage before using a multi-process server or restarting between invoice creation and payment retry.
- Keep payer private keys on the payer/client side. The API server does not need them.
- VIZ-402 verifies payment, not login identity. Add separate auth/challenge logic if your product needs authenticated accounts.
