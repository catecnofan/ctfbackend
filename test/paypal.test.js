import test from "node:test";
import assert from "node:assert/strict";
import { capturarOrdenPaypal } from "../lib/paypal.js";

process.env.PAYPAL_CLIENT_ID = "id-prueba";
process.env.PAYPAL_CLIENT_SECRET = "secret-prueba";

function respuesta(data, ok = true) {
    return {
        ok,
        json: async () => data
    };
}

test("si el capture no trae la cuenta, se confirma con la orden de PayPal", async () => {
    const urls = [];
    const fetchImpl = async (url) => {
        urls.push(String(url));
        if (String(url).includes("/v1/oauth2/token")) {
            return respuesta({ access_token: "t", expires_in: 3600 });
        }
        if (String(url).includes("/capture")) {
            return respuesta({ status: "COMPLETED", purchase_units: [] });
        }
        return respuesta({
            status: "COMPLETED",
            purchase_units: [{
                custom_id: "usuario-1",
                payments: { captures: [{ status: "COMPLETED", amount: { currency_code: "USD", value: "5.00" } }] }
            }]
        });
    };
    const data = await capturarOrdenPaypal("ORDEN-1", "usuario-1", fetchImpl);
    assert.equal(data.purchase_units[0].custom_id, "usuario-1");
    assert.ok(urls.some((item) => item.includes("/capture")));
    assert.ok(urls.some((item) => item.endsWith("/v2/checkout/orders/ORDEN-1")));
});

test("no acredita una orden de otra cuenta", async () => {
    const fetchImpl = async (url) => {
        if (String(url).includes("/v1/oauth2/token")) {
            return respuesta({ access_token: "t", expires_in: 3600 });
        }
        if (String(url).includes("/capture")) {
            return respuesta({ status: "COMPLETED" });
        }
        return respuesta({
            status: "COMPLETED",
            purchase_units: [{
                custom_id: "otro",
                payments: { captures: [{ status: "COMPLETED", amount: { currency_code: "USD", value: "5.00" } }] }
            }]
        });
    };
    await assert.rejects(() => capturarOrdenPaypal("ORDEN-2", "usuario-1", fetchImpl), (err) => err.status === 402);
});
