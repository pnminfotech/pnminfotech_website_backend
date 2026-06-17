import { config } from "../config.js";

let tokenCache = null;

async function readJson(response, fallbackMessage) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.message || fallbackMessage);
  }
  return data;
}

function requestOptions(options = {}) {
  return {
    ...options,
    signal: AbortSignal.timeout(15000)
  };
}

async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache && tokenCache.expiresAt > now + 60) {
    return tokenCache.value;
  }

  const body = new URLSearchParams({
    client_id: config.phonepe.clientId,
    client_version: config.phonepe.clientVersion,
    client_secret: config.phonepe.clientSecret,
    grant_type: "client_credentials"
  });

  const response = await fetch(config.phonepe.authUrl, requestOptions({
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  }));
  const data = await readJson(response, "PhonePe authorization failed.");

  tokenCache = {
    value: data.access_token,
    expiresAt: Number(data.expires_at || now + 300)
  };
  return tokenCache.value;
}

function authorizationHeader(token) {
  return `O-Bearer ${token}`;
}

export async function createPhonePePayment(order) {
  const token = await getAccessToken();
  const payload = {
    merchantOrderId: order.txnid,
    amount: Math.round(Number(order.amount) * 100),
    expireAfter: 1200,
    paymentFlow: {
      type: "PG_CHECKOUT",
      message: order.checkoutType === "gateway_test"
        ? "PNM Payment Gateway Live Test"
        : "Rent Management Software Subscription",
      merchantUrls: {
        redirectUrl: `${config.paymentRedirectBaseUrl.replace(/\/$/, "")}/api/phonepe/redirect?merchantOrderId=${encodeURIComponent(order.txnid)}`
      }
    },
    metaInfo: {
      udf1: String(order._id),
      udf2: String(order.planYears),
      udf3: String(order.serviceMonths),
      udf4: order.promoCode || ""
    }
  };

  const response = await fetch(config.phonepe.payUrl, requestOptions({
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authorizationHeader(token)
    },
    body: JSON.stringify(payload)
  }));
  const data = await readJson(response, "PhonePe payment initiation failed.");

  if (!data.redirectUrl) {
    throw new Error("PhonePe did not return a checkout URL.");
  }
  return data;
}

export async function getPhonePeOrderStatus(merchantOrderId) {
  const token = await getAccessToken();
  const url = `${config.phonepe.statusBaseUrl.replace(/\/$/, "")}/${encodeURIComponent(merchantOrderId)}/status?details=true`;
  const response = await fetch(url, requestOptions({
    headers: {
      "Content-Type": "application/json",
      Authorization: authorizationHeader(token)
    }
  }));
  return readJson(response, "Unable to verify PhonePe payment status.");
}
