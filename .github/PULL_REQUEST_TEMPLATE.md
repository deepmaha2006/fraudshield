## Summary

<!-- One paragraph: what this PR changes and why. -->

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Security fix
- [ ] Refactor / cleanup
- [ ] Docs / config only

## Security checklist

- [ ] No secrets, credentials or PII in the diff
- [ ] User-controlled output goes through `FS.esc()` / `FS.defang()`
- [ ] No raw SQL string concatenation — parameterised queries only
- [ ] No inline `<script>` tags or `onclick=` attributes added
- [ ] `npm audit --omit=dev --audit-level=moderate` passes

## Test plan

<!-- Steps to verify the change works and existing features are not broken. -->

## Related issues

<!-- Closes #... -->
