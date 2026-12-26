# FraudShield Engine — Rattle Port

This directory contains the FraudShield detection engine rewritten in
[Rattle](https://github.com/anthropics/rattle), Anthropic's research-preview
Rust-like language with end-to-end formal verification.

> **Research only.** Rattle is not production-ready and has not been security
> audited. Do not deploy this code.

## Why Rattle?

The three engine modules contain subtle security-critical logic:

| Module | Key invariant |
|--------|--------------|
| `netguard` | Every IP classified as public really is public (SSRF prevention) |
| `probe` | Redirect chain is bounded by `MAX_HOPS = 8`; body reads bounded by `MAX_BODY = 1.5 MiB` |
| `rdap` | Cache TTL arithmetic cannot overflow; loop indices are in-bounds |

Rattle contracts (`requires` / `ensures`) and AnTT proofs make these
invariants machine-checked rather than test-covered.

## Layout

```
src/
  main.rt       JSON-over-stdio entry point
  netguard.rt   IP-block classification + DNS SSRF guard
  probe.rt      DNS, TLS, and HTTP probes
  rdap.rt       RDAP domain lookup with TTL cache
specs/
  Netguard.antt AnTT definitions for IP-block logic
  Probe.antt    AnTT definitions for probe data types
  Rdap.antt     AnTT definitions for RDAP cache
proofs/
  Lib.antt      Default tactic (auto)
  Netguard.antt Proofs for netguard
  Rdap.antt     Proofs for RDAP TTL and loops
BUILD.bazel
```

## Building

```bash
# Install Rattle: see https://github.com/anthropics/rattle/tree/main/rattle
# Then:

bazel run //fraudshield-backend/rattle:engine.dev

# Full verified build:
bazel build //fraudshield-backend/rattle:engine

# Fast / unverified (no guarantees):
rattle build --unproved
```

## Using the skill

The `.claude/skills/rattle.md` skill in this repo teaches Claude how to write,
prove, and iterate on Rattle code. Invoke it with `/rattle` in Claude Code.

## Status

| File | Contracts | Proofs |
|------|-----------|--------|
| `netguard.rt` | `in_block`, `is_private_ipv4`, `is_private_v4`, `is_private_v6`, `is_private_ip` | `Netguard.antt` |
| `rdap.rt` | TTL constants, `tld_lookup` loop, `parse_decimal` loop | `Rdap.antt` |
| `probe.rt` | `probe_http` hop-count bound | partial |
| `main.rt` | I/O dispatcher | — |

Remaining goals are marked with `?` placeholders and will show up as open goals
when you run `bazel run .../engine.dev`.
