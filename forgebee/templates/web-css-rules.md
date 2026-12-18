# Web CSS Rules

> Canonical text for the Web CSS rules section in agents that write web CSS.
> `scripts/check-shared-blocks.js` compares agents with this file.

## Web CSS rules (web UI only)

- Use relative units (`rem`, `em`, `%`) for sizes and spacing. Use `px` only for borders, `max-width`, and the base font size.
- Keep component styles in the component, or in the framework's scoped styling. Global files hold tokens, resets, and base element styles only.
- Theme a UI library through its theming API (tokens, variables, theme config). Never override its internal classes.
