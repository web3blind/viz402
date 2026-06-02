# viz-js-lib Compatibility Notes

Verified from current `VIZ-Blockchain/viz-js-lib` source before implementation.

## Broadcast operation definition

`src/broadcast/operations.js` contains:

```js
{
  "roles": ["regular"],
  "operation": "fixed_award",
  "params": [
    "initiator",
    "receiver",
    "reward_amount",
    "max_energy",
    "custom_sequence",
    "memo",
    "beneficiaries"
  ]
}
```

## Generated method name

`src/broadcast/index.js` generates method names with `camelCase(operation.operation)`.

Therefore `fixed_award` becomes:

```ts
viz.broadcast.fixedAward(wif, initiator, receiver, reward_amount, max_energy, custom_sequence, memo, beneficiaries, callback)
viz.broadcast.fixedAwardWith(wif, options, callback)
```

`@viz402/client` supports both `fixedAward` and `fixedAwardWith`, plus a defensive `fixed_award` fallback.

## Serializer

`src/auth/serializer/src/operations.js` contains:

```js
const fixed_award = new Serializer("fixed_award", {
  initiator: string,
  receiver: string,
  reward_amount: asset,
  max_energy: uint16,
  custom_sequence: uint64,
  memo: string,
  beneficiaries: set(beneficiaries)
});
```

## Operation ID

VIZ protocol docs/source list `fixed_award_operation` as operation ID `60`, regular authority of `initiator`.

## Asset format note

This project treats `reward_amount` as an asset string passed to `viz-js-lib` and compared exactly during verification. Product examples use VIZ-style strings such as:

```text
1.000 VIZ
```

If live RPC/library behavior for a specific network requires a different asset symbol, app configuration should use the exact string accepted by that network/library.
