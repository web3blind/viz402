# Live GET API test for VIZ-402

Temporary manual test app for the VIZ blockchain.

Default receiver:

```text
denis-skripnik
```

Default reward amount:

```text
0.001 VIZ
```

Run locally:

```bash
npm run build
npm run live:get-api
```

Open:

```text
http://127.0.0.1:4020/api/paid
```

The first request returns HTTP 402 with:

- receiver;
- reward amount;
- custom sequence;
- memo;
- browser-friendly `check_url`.

Make a VIZ `fixed_award` to the receiver with exactly the given `reward_amount`, `custom_sequence`, and `memo`, then open `check_url`.

This helper accepts `?invoice_id=...` for manual browser testing. The base protocol still uses `X-VIZ402-PAYMENT` on retry.
