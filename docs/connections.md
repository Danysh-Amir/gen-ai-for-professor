# Live connections

| Provider | How the customer connects | What syncs | Where it lands |
| --- | --- | --- | --- |
| Shopify | "Continue to Shopify": approve read-only access on Shopify's own page (OAuth) | Orders, refunds, return reasons, tracking numbers (last 60 days, then changes) | Two uploads waiting in Uploads (orders, returns), columns already matched; the customer confirms and answers the data checks |
| WooCommerce | "Continue to WooCommerce": approve in the store's WordPress admin (`/wc-auth/v1/authorize`); keys are posted to `/api/connect/woocommerce/callback` | Orders, refunds and reasons, tracking from the Shipment Tracking plugin | Same as Shopify |
| Leopards | Paste API key + API password (API Settings > API Management); checked live with `getAllCities` before saving | Parcel status for tracking numbers from the store | Updates each order's delivery outcome (delivered, refused, returned) and recalculates |
| PostEx | Paste API token (Settings > Developer Guide); checked live with `get-operational-city` | Same | Same |

Credentials are stored encrypted in Supabase Vault (`connections.secret_id`); customers can't select that column, and only
security-definer functions that check `auth.uid()` read or change it. Disconnecting deletes the secret.

## Switching on Shopify sign-in

1. Create a free Shopify Partner account and an app in the Dev Dashboard.
2. Allowed redirect URL: `https://<site>/api/connect/shopify/callback`. Scopes: `read_orders,read_products,read_returns`.
3. Request protected customer data access (orders contain customer data).
4. In Vercel, set `SHOPIFY_API_KEY` and `SHOPIFY_API_SECRET`, then redeploy.
5. Test on a free development store. For other merchants' stores: custom distribution install link (one store), or App Store review for any store.

Until step 4 is done, Shopify shows "Setting up" on the Connections page.

Optional: `LEOPARDS_API_BASE` (for example Leopards' staging API) and `POSTEX_API_BASE` override the courier endpoints.
