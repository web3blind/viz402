# Quickstart

This guide shows the shortest path from installation to a protected HTTP endpoint.

## 1. Install packages

For an Express API plus a Node client:

```bash
npm install @viz402/core @viz402/server @viz402/client @viz402/express viz-js-lib express
```

Install only the packages you need for lower-level integrations.

## 2. Protect an Express route

```ts
import express from 'express';
import viz from 'viz-js-lib';
import { requireViz402 } from '@viz402/express';
import { createVizJsChainReader, MemoryInvoiceStore } from '@viz402/server';

viz.config.set('websocket', 'https://api.viz.world/');

const app = express();
const store = new MemoryInvoiceStore();
const chain = createVizJsChainReader(viz);

app.use(express.json());

app.get('/api/paid', requireViz402({
  receiver: 'denis-skripnik',
  rewardAmount: '1.000 VIZ',
  store,
  chain,
}), (req, res) => {
  res.json({
    ok: true,
    payer: req.viz402?.payer,
    message: 'paid API result',
  });
});

app.listen(3000, () => {
  console.log('VIZ-402 API listening at http://127.0.0.1:3000/api/paid');
});
```

First request result:

```http
HTTP/1.1 402 Payment Required
Content-Type: application/json
```

```json
{
  "x402Version": 1,
  "accepts": [
    {
      "scheme": "viz-fixed-award",
      "network": "viz",
      "receiver": "denis-skripnik",
      "reward_amount": "1.000 VIZ",
      "custom_sequence": "123456789",
      "memo": "viz402:v402_...",
      "expires_at": "2026-06-02T18:30:00.000Z"
    }
  ]
}
```

## 3. Pay and retry from a Node client

```ts
import viz from 'viz-js-lib';
import { fetchWithViz402 } from '@viz402/client';

viz.config.set('websocket', 'https://api.viz.world/');

const response = await fetchWithViz402('http://127.0.0.1:3000/api/paid', {
  method: 'GET',
}, {
  payer: 'dream-world',
  regularWif: process.env.VIZ_REGULAR_WIF!,
  maxEnergy: 500,
  viz,
});

console.log(response.status);
console.log(await response.json());
```

Never put a real WIF/private key into frontend code or into a repository. In browser apps, the payer side must sign in a safe wallet/signing flow.

## 4. Run the repository example

From the repository root:

```bash
npm install
npm run build
VIZ402_RECEIVER=denis-skripnik VIZ402_REWARD_AMOUNT='1.000 VIZ' npm run live:get-api
```

Then open:

```text
http://127.0.0.1:4020/api/paid
```

You should receive a fresh `402` invoice. A client can then broadcast the matching VIZ `fixed_award` and retry with `X-VIZ402-PAYMENT`.
