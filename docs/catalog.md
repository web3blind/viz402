# Optional VIZ-402 Catalog Design

The catalog is not required for the core payment flow.

A future discovery repo can use one folder per service:

```text
viz402-catalog/
  services/
    market-agent/
      manifest.json
      README.md
    accessibility-auditor/
      manifest.json
      README.md
  schemas/
    manifest.schema.json
```

This prevents one PR from editing a single shared global JSON file and accidentally deleting other entries.

Services can also expose:

```text
/.well-known/viz402.json
```

The catalog crawler can validate both the PR manifest and the live `.well-known` manifest.

Catalog metadata may include VIZ account and human description, but delegation/social-capital mechanics are not part of base VIZ-402 payment verification.
