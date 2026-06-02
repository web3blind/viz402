# VIZ-402

VIZ-402 is an experimental HTTP `402 Payment Required` flow for the VIZ blockchain.
It is inspired by x402, but the payment rail is a native VIZ `fixed_award` operation.

The project is intentionally small and decentralized:

- no custody;
- no mandatory facilitator;
- no server-side payer private keys;
- VIZ blockchain RPC is the source of truth.

## Status

Developer preview: `0.1.0`.

The core payment flow has been tested against a live VIZ transaction. The API and protocol may still change while the draft matures.

## How it works

1. A client requests a protected HTTP API resource.
2. The server replies with `402 Payment Required` and a VIZ fixed-award requirement.
3. The client broadcasts a VIZ `fixed_award` operation.
4. The client retries the same request with `X-VIZ402-PAYMENT`.
5. The server verifies the payment on-chain and exposes the discovered payer to the application.

A payment satisfies an invoice only when the verified operation matches:

```text
receiver + reward_amount + custom_sequence + memo
```

The payer/initiator is not part of the invoice requirement. It is extracted from the verified `fixed_award` operation.

## Packages

- `@viz402/core` — invoice, header, and operation validation helpers.
- `@viz402/server` — invoice storage and on-chain verification helpers.
- `@viz402/client` — client-side retry flow and `viz-js-lib` broadcast wrapper.
- `@viz402/express` — Express middleware.

## Install

```bash
npm install @viz402/core @viz402/server @viz402/client @viz402/express
```

For low-level usage, install only the packages you need.

## Express example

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
  receiver: 'api-account',
  rewardAmount: '1.000 VIZ',
  store,
  chain,
}), (req, res) => {
  res.json({
    ok: true,
    payer: req.viz402?.payer,
    result: 'paid API result',
  });
});

app.listen(3000);
```

## Client example

```ts
import viz from 'viz-js-lib';
import { fetchWithViz402 } from '@viz402/client';

const response = await fetchWithViz402('https://api.example.com/api/paid', {
  method: 'GET',
}, {
  payer: 'alice',
  regularWif: process.env.VIZ_REGULAR_WIF!,
  maxEnergy: 500,
  viz,
});

console.log(await response.json());
```

Never put a real WIF/private key in frontend code or in a repository. Keep payer signing keys on the payer side.

## Protocol notes

VIZ account history may show a receiver-side virtual operation named `receive_award` instead of the original `fixed_award` operation. VIZ-402 treats `receive_award` only as a pointer:

1. find `receive_award` by `receiver`, `custom_sequence`, and `memo`;
2. read its transaction id;
3. fetch the original transaction;
4. verify the actual `fixed_award` body, including exact `reward_amount`.

`custom_sequence` is generated within JavaScript's `Number.MAX_SAFE_INTEGER` range so standard JSON-RPC responses can be compared without precision loss.

See also:

- [`docs/README.md`](docs/README.md)
- [`docs/quickstart.md`](docs/quickstart.md)
- [`docs/protocol.md`](docs/protocol.md)
- [`docs/express.md`](docs/express.md)
- [`docs/client.md`](docs/client.md)
- [`docs/server.md`](docs/server.md)
- [`docs/testing.md`](docs/testing.md)
- [`docs/release.md`](docs/release.md)
- [`docs/security.md`](docs/security.md)
- [`docs/viz-js-lib-compatibility.md`](docs/viz-js-lib-compatibility.md)
- [`docs/catalog.md`](docs/catalog.md)

## Development

```bash
npm install
npm test
npm run typecheck
npm run build
```

Run the manual local GET API example:

```bash
npm run build
VIZ402_RECEIVER=denis-skripnik VIZ402_REWARD_AMOUNT='1.000 VIZ' npm run live:get-api
```

Then open `http://127.0.0.1:4020/api/paid` to get a fresh payment requirement.

## License

MIT
