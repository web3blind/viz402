# Testing guide

This guide covers local validation, package checks, and the live GET API demo.

## Local validation

From the repository root:

```bash
npm install
npm test
npm run typecheck
npm run build
```

Current test coverage includes:

- invoice creation and payment requirement formatting;
- payment header encoding/decoding;
- fixed-award operation validation;
- invoice storage and replay prevention;
- transaction/history verification paths;
- client payment and retry flow;
- Express middleware behavior.

## Package dry run

Before publishing, verify every npm package tarball includes the expected files:

```bash
npm pack --workspace @viz402/core --dry-run --json
npm pack --workspace @viz402/server --dry-run --json
npm pack --workspace @viz402/client --dry-run --json
npm pack --workspace @viz402/express --dry-run --json
```

Each package should include:

- `dist/` JavaScript and type files;
- `package.json`;
- `README.md`.

The package READMEs are synchronized from the root README by:

```bash
npm run sync:package-readmes
```

The package `prepack` scripts also run the sync step before packing or publishing.

## Live GET API demo

The repository includes a local server demo that returns a VIZ-402 invoice for a GET API.

```bash
npm run build
VIZ402_RECEIVER=denis-skripnik VIZ402_REWARD_AMOUNT='1.000 VIZ' npm run live:get-api
```

Open:

```text
http://127.0.0.1:4020/api/paid
```

Expected first response:

```http
HTTP/1.1 402 Payment Required
```

The JSON body contains the VIZ fixed-award requirement. After broadcasting a matching award, retry the same URL with the `X-VIZ402-PAYMENT` header.

## Manual VIZ test checklist

1. Start the live GET API demo.
2. Save the `accepts[0]` requirement from the `402` JSON.
3. Broadcast `fixed_award` from the payer account using:
   - payer/initiator: test account with regular authority;
   - receiver: the requirement receiver;
   - reward amount: exact `reward_amount` string;
   - max energy: payer-selected value;
   - custom sequence: exact `custom_sequence`;
   - memo: exact `memo`.
4. Retry the GET URL with `X-VIZ402-PAYMENT` containing the encoded proof.
5. Confirm the API returns success and exposes the verified payer.
6. Retry the same proof again and confirm replay protection rejects it.

Do not commit private keys, WIFs, `.env` files, or terminal logs that contain secrets.
