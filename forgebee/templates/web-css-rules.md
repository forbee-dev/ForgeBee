# Web CSS Rules

> Canonical text for the Web CSS rules section in agents and skills for web CSS.
> `scripts/check-shared-blocks.js` compares agents and skills with this file.

## Web CSS rules (web UI only)

- Use relative units (`rem`, `em`, `%`) for sizes and spacing. Use `px` only for borders and `max-width`. Leave the root font size at the browser default (or `100%`). Write media queries in `em`.
- Keep component styles in the component, or in the framework's scoped styling. Global files hold tokens, resets, and base element styles only.
- Theme a UI library through its theming API first (tokens, variables, theme config). Override a class only when the API has no setting: scope it to the component and add a WHY comment.
