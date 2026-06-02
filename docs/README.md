# VIZ-402 documentation

This folder contains developer documentation for VIZ-402: an HTTP `402 Payment Required` flow backed by the VIZ `fixed_award` operation.

## Start here

- [Quickstart](quickstart.md) — install packages and run the first protected API.
- [Protocol draft](protocol.md) — wire format, headers, invoice fields, and verification rules.
- [Express integration](express.md) — protect Express routes with `requireViz402`.
- [Client integration](client.md) — pay a 402 response and retry the request.
- [Server internals](server.md) — invoice storage, chain readers, and verification flow.
- [Security notes](security.md) — trust boundaries, replay protection, and private-key rules.
- [viz-js-lib compatibility](viz-js-lib-compatibility.md) — exact VIZ operation method and parameter notes.
- [Testing guide](testing.md) — unit tests, dry-run package checks, and the live GET API example.
- [Release and npm publishing](release.md) — how GitHub releases can publish packages to npm.
- [Optional catalog design](catalog.md) — future service discovery design.

## Package map

- `@viz402/core` — protocol constants, invoices, payment header encoding/decoding, and fixed-award validation.
- `@viz402/server` — invoice store interface, in-memory store, chain reader, and payment verification.
- `@viz402/client` — `fetchWithViz402`, invoice payment, and `viz-js-lib` broadcast wrapper.
- `@viz402/express` — Express middleware that returns `402` and verifies paid retries.

## Minimal flow

1. Server receives a protected request without `X-VIZ402-PAYMENT`.
2. Server creates and stores an invoice.
3. Server responds with HTTP `402` and one accepted VIZ fixed-award requirement.
4. Client broadcasts `fixed_award` from the payer account to the API receiver account.
5. Client retries the same request with `X-VIZ402-PAYMENT`.
6. Server verifies the VIZ operation on-chain, consumes the invoice, and lets the request through.

## Important boundary

VIZ-402 verifies that a matching VIZ award was paid. It does not authenticate a web user, create a session, or prove long-term account ownership. If an application needs identity proof, it should add a separate challenge/signature step outside the base payment protocol.
