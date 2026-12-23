---
name: woocommerce-cro
description: Use when changing a WooCommerce store to improve conversion, before the first edit — checkout, product pages, cart recovery, order bumps, or funnels.
version: 1.0.0
---

# WooCommerce Conversion

**Targets: WooCommerce 8.x+ / WordPress 6.x.** Assume the Cart and Checkout **blocks**, not the deprecated `[woocommerce_checkout]` shortcode. Customize through the block settings, the additional checkout fields API, the Store API (`woocommerce_store_api_register_endpoint_data`), and checkout block extensibility (`registerCheckoutBlock`, inner-block slots, checkout filters). `woocommerce_checkout_fields` and `form-checkout.php` overrides affect only the shortcode checkout. Assume HPOS: use the CRUD API (`wc_get_order`, `$order->get_*` / `set_*`), never order post meta. Use classic techniques only when triage confirms a shortcode checkout, and say so.

## Steps

1. Name the flow to optimize (product → cart → checkout → thank-you) and get the baseline conversion rate.
2. Detect block vs. classic checkout and block vs. classic product templates.
3. Try settings and block configuration first; write code only for what they cannot do.
4. Implement, then define how the change will be measured.

## CRO Checks

- Only required checkout fields; guest checkout on.
- Trust signals next to payment.
- Low-stock urgency only from real stock, never on backorder items.
- Free-shipping progress in the cart, read from the real threshold.
- Cross-sells and bumps at high-intent points, one bump maximum.
- Gateways ordered by local popularity; express pay (Apple/Google Pay) visible.
- Mobile: sticky CTA, no layout shift, tap targets ≥ 44px.

## Code Standards

PHP follows WPCS with the minimum docblock: one summary line, typed `@param` / `@return`. Escape every output (`esc_html`, `esc_attr`, `esc_url`, `wp_kses_post` for `get_price_html()` / `wc_price()`). Translate user-facing strings. Comments explain WHY only.

## Reference Library

Block checkout field and order-bump code, product-page hooks, cart threshold, classic fallbacks, gateway order, cross-sells: `${CLAUDE_PLUGIN_ROOT}/references/woocommerce-cro.md`.

## Verification

- [ ] Baseline metric recorded; measurement plan stated
- [ ] Change targets the checkout type the store actually runs
- [ ] All output escaped; strings translatable
- [ ] Checked on mobile width
- [ ] No WHAT-comments, no padded docblocks (P7)

<!-- web-css-rules -->
## Web CSS rules (web UI only)

- Use relative units (`rem`, `em`, `%`) for sizes and spacing. Use `px` only for borders and `max-width`. Leave the root font size at the browser default (or `100%`). Write media queries in `em`.
- Keep component styles in the component, or in the framework's scoped styling. Global files hold tokens, resets, and base element styles only.
- Theme a UI library through its theming API first (tokens, variables, theme config). Override a class only when the API has no setting: scope it to the component and add a WHY comment.

## Never
- Never change the checkout flow without a baseline conversion measurement.
- Never add friction to the purchase path.
- Never ship without a mobile check — most store traffic is mobile.
- Never show fake scarcity or fake social proof.

## Failure Modes

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| `woocommerce_checkout_fields` change has no effect | Store uses the Checkout block | Use block settings or the additional fields API |
| Product-page hook output missing | Block single-product template | Add a block or pattern to the template |
| Classic field removal ignored | Theme/plugin filter runs later | Raise priority, or use `woocommerce_default_address_fields` |
| Gateway order unchanged | Page cache serving stale checkout | Exclude cart/checkout from page cache |
| Order bump not charged | No server-side handler | Add the product in the order-processed hook |
| Urgency shows on backorder items | No `backorders_allowed()` check | Add the check |

## Related Guides

The work also covers one of these → load that skill too, or name the part that you leave open:
- Custom payment gateway → `wordpress-backend`.
- Headless checkout via Store/REST API → `wordpress-backend` and `nextjs-frontend`.
