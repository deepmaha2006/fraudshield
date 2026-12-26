# Rattle Language Skill

> Based on https://github.com/anthropics/rattle — Anthropic's research-preview Rust-like
> dependently-typed language with end-to-end formal verification down to x86 bytes.
> **Not production-ready. No security audit. Research only.**

## What is Rattle?

Rattle is Rust-like, with single ownership, borrows (`&` / `&mut`), structs, enums, pattern
matching, generics, traits, closures, and `async`. It adds **formal verification** via contracts
(`requires` / `ensures`) and proofs written in **AnTT**, a dependent type theory similar to Agda
or Lean. The goal: memory safety by default, scaling to functional correctness proofs, with 10×
faster debug builds than Rust and a fully-verified self-hosted O3 backend.

---

## Repository layout

```
rattle/        compiler, standard library, examples (source in .rt files)
antt/          AnTT proof assistant
x86-model/     formal x86-64 + Linux model in Lean & AnTT
skills/        AI-agent skill guides (antt/ and rattle/ sub-folders)
```

A crate layout:

```
src/           .rt (Rattle + contracts) or .rs (Rust dialect, no contracts)
specs/         AnTT definitions referenced by contracts
proofs/        AnTT proofs generated/written per compile target
lemmas/        importable sub-proofs
BUILD.bazel    build rules
```

---

## Build rules (Bazel)

```python
rattle_binary(name = "my_bin", deps = [":my_lib"])
rattle_library(name = "my_lib", srcs = ["src/lib.rt"],
    const_eval = False,   # True if thread_local! or const calls this lib
    o3 = False,           # True for optimized builds
    proved = True,        # False to skip proofs (no guarantees)
    axioms = [],          # e.g. ["Prim.Axiom.lem", "Prim.Axiom.ac"]
)
```

**Build commands:**
```bash
bazel build //pkg:name          # full verified build (fails if any proof fails)
bazel run //pkg:name.dev        # incremental dev; add -- --only PREFIX to scope
rattle build --unproved         # fastest; zero guarantees
rattle build --unproved --watch # watch mode
```

---

## Dialects

| Dialect | File / attribute | Overflow | Floats | Drop |
|---------|-----------------|----------|--------|------|
| Plain Rattle (default) | `.rt` | proof required | NaN proof required | linear by default |
| Rust dialect | `.rs` or `#![dialect(Rust)]` | panics | NaN allowed | Rust rules |

---

## Function attributes

| Attribute | Meaning |
|-----------|---------|
| _(none)_ | No UB or IO beyond arguments/statics. May panic or loop. |
| `#[never_panics]` | Never panics. |
| `#[total]` | Terminates (no starvation), never panics, no IO. |
| `#[unconfined]` | May exit or perform IO (e.g. `println!`). |
| `#[partial]` | Opts out of a crate-level `#![total]`. |

Crate defaults: `#![total]`, `#![never_panics]`.
Rust-dialect crates default to `#[unconfined]`.

---

## Contracts

```rattle
#[total]
pub fn max(x: u32, y: u32) -> u32
    ensures { result ≡ specs.larger x y }
{
    if x >= y { x } else { y }
}

#[total]
pub fn at(slice: &[u8], index: usize) -> u8
    requires { index < length slice.now }
    ensures  { specs.IsAt slice.now index result }
{
    unsafe { *slice.as_ptr().add(index) }
}
```

**Names available in contract clauses:**
- Parameters by name, `result` (in `ensures`)
- `specs` — crate's AnTT library
- `types` — generated defs (e.g. `types.LIMIT`)
- Prelude: numbers, lists, logic
- `ghost { from .. use .. };` for more imports

**Reference semantics:**
- `&T`: read with `x.now`
- `&mut T`: before with `x.old`, after borrow ends with `x.new`

---

## AnTT notation in contracts

| Symbol | Meaning |
|--------|---------|
| `≡` | equality |
| `×` | and (conjunction) |
| `⊎` | or (disjunction) |
| `→` | implies |
| `ℕ` | natural number type |
| `ℤ` | signed integer type |

**Type mapping (Rattle → AnTT):**
| Rattle type | AnTT |
|------------|------|
| `usize`, `u32`, `u64` | `ℕ` |
| `i32`, `i64` | `ℤ` |
| `bool` | `Bool` (use `≡ true` / `≡ false`) |
| `Vec<T>` | `List T` |
| `Option<T>` | `Option T` |
| `&[T]` | `List T` via `.now` |
| `String` | `List Char` |

---

## Proof obligations for operators

| Operation | Must prove |
|-----------|-----------|
| `a + b`, `a - b`, `a * b`, `-a` | No overflow |
| `a / b`, `a % b` | Divisor nonzero; quotient no overflow |
| `a << b`, `a >> b` | Shift amount ≥ 0 and < bit width |
| `a[i]` | `i < len(a)` |
| `&a[i..j]` | In bounds; character boundaries for strings |
| `n as u8` | Value fits (note: `usize` may be 32-bit) |
| Float arithmetic | Result is not NaN |

Use `wrapping_add` for intentional wrap. Use `std::num::MaybeNan<f64>` to allow NaN floats.

---

## Linear types and Drop

- **Linear (default):** consumed exactly once.
- **`Drop`:** affine; dropped automatically; optional `fn drop(&mut self)`.
- **`Copy`:** freely duplicated; no destructor.
- `#[derive(Drop)]` gives Rust-like behavior.
- Generic `T` needs `T: Drop` to be dropped.

---

## Invariants and models

```rattle
struct Counter {
    n: u64,
    ghost even: { n % 2 ≡ 0 },
}

impl Model for Counter {
    ghost Value = { ℕ };
    ghost Count = { λ self. self.n };
}
```

---

## Proofs

```antt
-- proofs/max-needs.antt
import ThisTarget
open mod (this_target {𝓁})

pub val max-needs : needs.max-needs {𝓁} =
  λ known. grind_qf {}
```

**Tactics:**
- `grind_qf {}` — arithmetic + equalities (quantifier-free)
- `auto` — general purpose (needs import)
- `elim` — works like `match` on proof branches
- `?` — placeholder; build reports what's needed

**Default tactic setup** (`proofs/Lib.antt`):
```antt
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
```

**`prove!` macro** (share a fact within a function):
```rattle
prove! { x < 256 };
// later reference as known.prove
```

---

## Loops

```rattle
let mut i: usize = 0;
loop {
    // invariant: i ≤ length slice.now
    // measure:   length slice.now - i
    if i >= slice.len() { break; }
    process(slice[i]);
    i = i + 1;   // proof: no overflow since i < len ≤ usize::MAX
}
```

Loop invariants live in `proofs/Invariants.antt`.

---

## Async / await

```rattle
#[unconfined]
async fn fetch(url: &str) -> Result<Vec<u8>, Error>
    requires { specs.IsValidUrl url.now }
{
    let resp = http_get(url).await?;
    // ...
}
```

`async` blocks can carry the same attributes/clauses as `async fn`.
Futures are polled via `&pin mut`.

---

## Unsafe and inline assembly

```rattle
unsafe fn raw_copy(src: *const u8, dst: *mut u8, len: usize) {
    // separation-logic proof required
}

asm fn fast_sum(ptr: *const u32, len: usize) -> u64
    requires { len ≤ specs.MAX_LANES }
    ensures  { result ≡ specs.sum_range ptr.now len }
{
    // verified against contract
}
```

---

## Common anti-patterns from Rust that fail in Rattle

| Rust pattern | Problem | Alternative |
|-------------|---------|-------------|
| Iterator chains | Hard to verify | Explicit loops with invariants |
| Closures capturing `&mut` | Borrow complexity | Pass state explicitly |
| `dyn Trait` | Type erasure | Generics |
| `Cell` / `RefCell` | Interior mutability | Leveled mutexes |
| Match guards | Proof complexity | Separate `if` after match |
| `println!` without `#[unconfined]` | Requires IO permission | Add `#[unconfined]` |
| Raw pointer arithmetic | Needs hand proof | Mark `unsafe`, write separation logic |

---

## Workflow

1. Write specs in `specs/` (AnTT definitions).
2. Write Rattle source in `src/*.rt` with `requires`/`ensures` contracts.
3. Set `default_tactic` in `proofs/Lib.antt`.
4. Run `bazel run //pkg:name.dev -- --only MyFn`.
5. Read open goals; copy names exactly from the output.
6. Write loop invariants first, then remaining goals.
7. If a goal can't be proved, check if `ensures` on a callee is too weak, or add a lemma.
8. Done when `bazel build //pkg:name` exits 0.

---

## Converting JavaScript/TypeScript to Rattle

When porting JS/TS code:

1. **Map types**: `number` → `u64`/`f64`, `string` → `String`, `boolean` → `bool`,
   arrays → `Vec<T>`, `null/undefined` → `Option<T>`.
2. **Replace callbacks/Promises**: use `async fn` with `#[unconfined]`.
3. **Replace dynamic dispatch**: replace duck-typed objects with structs + traits.
4. **Replace `try/catch`**: use `Result<T, E>` and `?` operator.
5. **Add contracts**: every function that was implicitly safe needs an explicit
   `requires`/`ensures` or at minimum `#[never_panics]`.
6. **Add overflow proofs**: every arithmetic operation on integers needs
   range reasoning — use `prove!` to establish bounds first.
7. **Add bounds proofs**: every `a[i]` needs `i < a.len()` in scope.
8. **Mark IO**: functions that call network/filesystem need `#[unconfined]`.
9. **Mark total**: pure deterministic functions get `#[total]`.

---

## FraudShield conversion guide

The FraudShield project uses three engine modules. Their Rattle equivalents live in
`fraudshield-backend/rattle/`:

| JS file | Rattle file | Key concern |
|---------|------------|-------------|
| `engine/netguard.js` | `src/netguard.rt` | IP-block logic, bit arithmetic overflow proofs |
| `engine/probe.js` | `src/probe.rt` | Async DNS/TLS/HTTP, `#[unconfined]` |
| `engine/rdap.js` | `src/rdap.rt` | Async HTTP caching, `#[unconfined]` |

Build: `bazel run //fraudshield-backend/rattle:engine.dev`

---

## References

- Main guide: `rattle/docs/GUIDE.md`
- Syntax reference: `rattle/docs/REFERENCE.md`
- Hand proofs: `rattle/docs/BY_HAND.md`
- Threat model: `rattle/docs/THREAT_MODEL.md`
- AnTT primer: `antt/docs/primer.md`
- Repo: https://github.com/anthropics/rattle
