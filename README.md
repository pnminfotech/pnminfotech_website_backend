# PNM Rent Management Backend

This backend powers the static website checkout for buying Rent Management Software subscriptions through PhonePe Payment Gateway.

## How Static Frontend Connects to Backend

There are two deployment options.

### Option 1: Same Domain

Backend serves the static files and APIs together:

```text
https://pnminfotech.com/payment.html
https://pnminfotech.com/api/subscriptions/create-payment
```

In this mode, `js/payment.js` can call `/api/subscriptions/create-payment` directly.

### Option 2: Separate API Domain

Static site and backend are hosted separately:

```text
https://pnminfotech.com/payment.html
https://api.pnminfotech.com/api/subscriptions/create-payment
```

Add this before `js/payment.js` in `payment.html`:

```html
<script>
  window.PNM_API_BASE_URL = "https://api.pnminfotech.com";
</script>
<script src="js/payment.js"></script>
```

Set `CORS_ORIGIN=https://pnminfotech.com` in backend `.env`.

For the Bluehost frontend and Hostinger VPS production setup, follow
`DEPLOYMENT.md`. The API must run behind HTTPS at
`https://api.pnminfotech.com`, and production must use
`SERVE_STATIC_SITE=false`.

For local PhonePe sandbox testing, keep the public webhook on ngrok but return
the customer's browser directly to the local backend:

```env
APP_BASE_URL=https://your-ngrok-domain.ngrok-free.dev
PHONEPE_REDIRECT_BASE_URL=http://localhost:5000
FRONTEND_BASE_URL=http://localhost:5000
```

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy environment file:

```bash
cp .env.example .env
```

3. Add MongoDB Atlas URI, PhonePe credentials, webhook credentials, and optional mail credentials in `.env`.

4. Seed PNM Infotech promo code:

```bash
npm run seed:promo
```

5. Start backend:

```bash
npm run dev
```

## API Flow

1. Frontend submits subscription purchase.
2. Backend recalculates pricing.
3. Backend validates promo code from MongoDB Atlas.
4. Backend creates pending `subscription_orders` record.
5. Backend obtains a PhonePe OAuth token and creates a Standard Checkout order.
6. Customer completes payment on PhonePe.
7. PhonePe redirects the customer and sends a webhook.
8. Backend verifies the order status, amount, and webhook authorization.
9. Backend creates `subscriptions` record.
10. Backend sends confirmation email with Nodemailer.

## Important Environment Values

```env
MONGODB_URI=
PHONEPE_CLIENT_ID=
PHONEPE_CLIENT_SECRET=
PHONEPE_CLIENT_VERSION=
PHONEPE_WEBHOOK_USERNAME=
PHONEPE_WEBHOOK_PASSWORD=
MAIL_HOST=
MAIL_PORT=
MAIL_SECURE=
MAIL_USER=
MAIL_PASS=
MAIL_FROM=
```

## Promo Codes

Promo codes live in MongoDB Atlas collection `promo_codes`.

Initial promo:

```text
Code: PNMINFOTECH2026
Benefit: 2 extra months
Discount: none
```

## Email Notifications

Configure the `MAIL_*` values in `.env`, then verify SMTP before testing a
payment:

```bash
npm run test:mail
```

Verified successful payments send a subscription confirmation. Failed or
cancelled payments send a payment-not-completed email. Delivery timestamps are
stored on the order so redirect and webhook processing do not send duplicates.
Set `MAIL_ADMIN_TO` to receive a private copy of every customer payment email.

The frontend may show promo benefits, but backend validation decides the final value.
