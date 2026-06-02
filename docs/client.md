# Client integration

`@viz402/client` helps clients handle a VIZ-402 `402 Payment Required` response, broadcast a VIZ `fixed_award`, and retry the original request.

## Install

```bash
npm install @viz402/client viz-js-lib
```

## High-level fetch helper

```ts
import viz from 'viz-js-lib';
import { fetchWithViz402 } from '@viz402/client';

viz.config.set('websocket', 'https://api.viz.world/');

const response = await fetchWithViz402('https://api.example.com/api/paid', {
  method: 'GET',
}, {
  payer: 'dream-world',
  regularWif: process.env.VIZ_REGULAR_WIF!,
  maxEnergy: 500,
  viz,
});

console.log(await response.json());
```

`fetchWithViz402` does this:

1. Sends the original request.
2. If the response is not `402`, returns it unchanged.
3. If the response is VIZ-402, validates the first accepted requirement.
4. Broadcasts `fixed_award` through `viz-js-lib`.
5. Retries the original request with `X-VIZ402-PAYMENT`.

## Low-level payment helper

Use `payInvoice` when you want to manage the retry yourself.

```ts
import { encodePaymentHeader } from '@viz402/core';
import { payInvoice } from '@viz402/client';

const payment = await payInvoice({
  invoice: requirement,
  payer: 'dream-world',
  regularWif: process.env.VIZ_REGULAR_WIF!,
  maxEnergy: 500,
  viz,
});

const retry = await fetch(url, {
  headers: {
    'X-VIZ402-PAYMENT': encodePaymentHeader(payment.proof),
  },
});
```

## Payment proof header

The retry header is base64url JSON:

```json
{
  "scheme": "viz-fixed-award",
  "network": "viz",
  "invoice_id": "v402_...",
  "tx_id": "..."
}
```

`tx_id` is a lookup hint. The server still validates actual VIZ chain contents.

## VIZ broadcast method

The client supports these `viz-js-lib` shapes:

- `viz.broadcast.fixedAward(...)`
- `viz.broadcast.fixedAwardWith(...)`
- `viz.broadcast.fixed_award(...)` defensive fallback

The positional broadcast form is:

```ts
viz.broadcast.fixedAward(
  regularWif,
  payer,
  receiver,
  reward_amount,
  max_energy,
  custom_sequence,
  memo,
  beneficiaries,
  callback,
);
```

## Browser safety

Do not bundle a real WIF into frontend JavaScript. For browser usage, VIZ-402 should be combined with a wallet/signing flow where the user signs or broadcasts from their own environment.
