# VIZ-402 Protocol Draft v0.1

VIZ-402 is intentionally close to the x402 flow while using VIZ `fixed_award` as the payment rail.

## Flow

### 1. Original request

```http
POST /api/analyze
Content-Type: application/json

{"text":"hello"}
```

### 2. Payment required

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
      "receiver": "api-account",
      "reward_amount": "1.000 VIZ",
      "custom_sequence": "123456789",
      "memo": "viz402:v402_abc123",
      "expires_at": "2026-06-02T18:30:00Z"
    }
  ]
}
```

`max_energy` is not part of the requirement. It is selected by the payer's client when broadcasting `fixed_award`.

### 3. Client broadcasts `fixed_award`

Using `viz-js-lib` generated broadcast method:

```ts
viz.broadcast.fixedAward(
  regularWif,
  initiator,
  receiver,
  reward_amount,
  max_energy,
  custom_sequence,
  memo,
  beneficiaries,
  callback,
);
```

`initiator` is the VIZ account paying/giving the fixed award.

### 4. Retry same request

```http
POST /api/analyze
Content-Type: application/json
X-VIZ402-PAYMENT: <base64url-json>

{"text":"hello"}
```

Decoded header:

```json
{
  "scheme": "viz-fixed-award",
  "network": "viz",
  "invoice_id": "v402_abc123",
  "tx_id": "..."
}
```

`tx_id` is only a lookup hint. The server must still verify chain contents.

### 5. Server verification

Server accepts only a verified `fixed_award` where:

```text
operation == fixed_award
receiver == requirement.receiver
reward_amount == requirement.reward_amount
custom_sequence == requirement.custom_sequence
memo == requirement.memo
invoice is not expired
invoice is not consumed
```

After verification, server exposes:

```ts
req.viz402 = {
  paid: true,
  invoiceId: 'v402_abc123',
  payer: 'alice', // fixed_award.initiator
  receiver: 'api-account',
  rewardAmount: '1.000 VIZ',
  customSequence: '123456789',
  memo: 'viz402:v402_abc123',
  txId: '...',
  operation: 'fixed_award',
};
```

The app decides what to do with `payer`. VIZ-402 itself does not authenticate the user.
