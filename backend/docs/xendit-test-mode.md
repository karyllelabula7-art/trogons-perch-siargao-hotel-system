# Xendit test-mode setup

Xendit is an optional checkout provider for room reservations and food orders. PayMongo remains the default when `PAYMENT_PROVIDER` is unset, and previously created PayMongo checkouts keep their existing provider association.

## Required configuration

Create a Xendit **test-mode** secret API key with permission to create and retrieve Payment Sessions. Configure these values in the protected PHP/Apache environment, not in application files, source control, or chat:

- `PAYMENT_PROVIDER=xendit`
- `XENDIT_MODE=test`
- `XENDIT_SECRET_KEY` — the Xendit test-mode secret API key
- `XENDIT_WEBHOOK_TOKEN` — the callback verification token configured for the Xendit webhook
- `BOOKING_PUBLIC_BASE_URL` — the public HTTPS origin and app path, for example `https://your-temporary-tunnel.example/trogons-perch-booking-system`

The base URL must be a publicly reachable HTTPS URL. Xendit requires HTTPS return URLs, so `http://localhost/...` will not work. During local testing, expose the local app through an HTTPS tunnel and open the site using that same tunnel URL. Configure the tunnel host as trusted only if the application needs to use its forwarded client IP.

After changing Apache environment settings, restart Apache and check **Admin → System Status**. The online-payments component should report **Ready** and **Mode: test**.

## Webhook configuration

Register this public webhook URL in the Xendit test-mode dashboard:

`https://<public-host>/<app-path>/backend/api/public/xendit-webhook.php`

Subscribe to `payment_session.completed` and `payment_session.expired`. Copy the dashboard's callback verification token into `XENDIT_WEBHOOK_TOKEN`. The endpoint checks the `X-Callback-Token`, retrieves the session from Xendit, and matches its reference, amount, and currency before updating an order or reservation. Do not mark a payment as paid based only on the browser return.

## Database and supported methods

Apply [031_menu_order_payment_provider.sql](../migrations/031_menu_order_payment_provider.sql) before enabling the provider. Existing online food orders are tagged as PayMongo; new online orders record the active provider. New Xendit checkout sessions support **GCash** and **debit/credit cards** only. The checkout uses Xendit's hosted page; the app does not receive or store card numbers. Card orders below PHP 20 must use GCash or cash on delivery.

To switch new checkouts back to PayMongo, set `PAYMENT_PROVIDER=paymongo` (or remove that variable), then restart Apache. Keep provider credentials available while there are pending transactions for that provider.

## Test-mode boundaries

Do not use live API keys or real payment details for local preparation. Production requires a verified Xendit account, activated payment channels, production credentials, a deployed HTTPS domain, and `APP_ENVIRONMENT=production` with `XENDIT_MODE=live`. Refunds recorded in the admin screens are bookkeeping records; they do not issue an automatic refund through Xendit.
