# Server internals

`@viz402/server` contains the non-framework server pieces: invoice storage, chain readers, and payment verification.

## Install

```bash
npm install @viz402/server @viz402/core viz-js-lib
```

## Invoice storage

The server package defines this interface:

```ts
interface InvoiceStore {
  get(invoiceId: string): Promise<Viz402Invoice | undefined> | Viz402Invoice | undefined;
  put(invoice: Viz402Invoice): Promise<void> | void;
  isConsumed(invoiceId: string): Promise<boolean> | boolean;
  consume(invoiceId: string, payment: Viz402VerifiedPayment): Promise<void> | void;
}
```

`MemoryInvoiceStore` implements it for demos and tests.

For production, replace it with durable storage so that:

- created invoices survive process restarts;
- consumed invoice IDs cannot be replayed;
- multiple server processes share invoice state.

## Creating a payment-required response

```ts
import { createPaymentRequiredResponse, MemoryInvoiceStore } from '@viz402/server';

const store = new MemoryInvoiceStore();

const { invoice, response } = await createPaymentRequiredResponse({
  receiver: 'denis-skripnik',
  rewardAmount: '1.000 VIZ',
  ttlSeconds: 300,
  resource: { method: 'GET', url: '/api/paid' },
  store,
});
```

The `response` object is what an HTTP framework should send as status `402` JSON.

## Chain reader

The minimal chain reader shape is:

```ts
interface ChainReader {
  getTransaction?(txId: string): Promise<unknown>;
  getAccountHistory?(account: string, from: number, limit: number): Promise<unknown>;
}
```

A helper is provided for `viz-js-lib`:

```ts
import viz from 'viz-js-lib';
import { createVizJsChainReader } from '@viz402/server';

viz.config.set('websocket', 'https://api.viz.world/');
const chain = createVizJsChainReader(viz);
```

## Verification flow

```ts
import { verifyPayment } from '@viz402/server';

const verified = await verifyPayment({
  paymentHeader: req.header('X-VIZ402-PAYMENT'),
  store,
  chain,
  historyLimit: 100,
});
```

Verification checks:

- proof header is valid VIZ-402 base64url JSON;
- invoice exists;
- invoice is not expired;
- invoice has not already been consumed;
- VIZ chain contains a matching `fixed_award` operation;
- operation `receiver`, `reward_amount`, `custom_sequence`, and `memo` match the invoice exactly.

After successful verification, the invoice is consumed and cannot be reused.

## Transaction id and receiver history

If the payment proof includes `tx_id`, the server first tries to verify the transaction directly.

If direct lookup is unavailable or does not find a match, the server scans receiver account history. VIZ receiver history may expose a virtual `receive_award` row instead of the original `fixed_award`; in that case VIZ-402 treats history as a pointer and then verifies the original transaction when possible.

## Payer semantics

The payer is extracted from `fixed_award.initiator` after verification. It is not a required invoice precondition in the base protocol.
