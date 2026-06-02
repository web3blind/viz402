# VIZ-402 Security Notes

## Boundary

VIZ-402 verifies payment. It is not an authentication, session, subscription, or delegation protocol.

## Required checks

A server must verify all of these before granting access:

- operation is `fixed_award`;
- receiver matches the API account;
- reward amount matches;
- custom sequence matches;
- memo matches;
- invoice has not expired;
- invoice has not already been consumed;
- transaction/history data comes from VIZ RPC, not only from the client header.

## `initiator`

`initiator` is not a precondition in base VIZ-402. The first valid matching award pays the invoice. The server extracts `initiator` and forwards it as `payer` for app-specific use.

If an app wants account proof later, it should implement that outside base VIZ-402 by asking the payer account to sign a challenge.

## Replay protection

Invoices are one-time by default. A server must store consumed invoice IDs. Reusing the same valid `fixed_award` for another request must fail unless the application explicitly builds a higher-level model outside base VIZ-402.

## Header trust

`X-VIZ402-PAYMENT` is a pointer, not proof by itself. `tx_id` speeds up lookup but does not replace operation validation.

## Private keys

Private keys/WIFs belong only on the payer side. Server packages never need payer private keys. Examples use `[REDACTED]` placeholders.
