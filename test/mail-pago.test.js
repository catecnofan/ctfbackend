import test from "node:test";
import assert from "node:assert/strict";
import { htmlMailPago } from "../lib/mail-pago.js";

test("el mail de pago nombra la cuenta del sitio y el link de exclusivo", () => {
    const html = htmlMailPago({
        emailCuenta: "oskarfc27@gmail.com",
        medio: "paypal",
        orden: "ORDEN-1"
    });
    assert.match(html, /oskarfc27@gmail\.com/);
    assert.match(html, /PayPal/);
    assert.match(html, /exclusivo\.html/);
    assert.match(html, /ORDEN-1/);
    assert.match(html, /contacto@catecnofan\.com/);
    assert.match(html, /antes de iniciar un reclamo/);
    assert.match(html, /before opening a claim/);
    assert.match(html, /<strong>/);
});

test("escapa html del mail de la cuenta", () => {
    const html = htmlMailPago({ emailCuenta: "a<b>@x.com", medio: "uala" });
    assert.doesNotMatch(html, /<b>/);
    assert.match(html, /a&lt;b&gt;@x\.com/);
    assert.match(html, /Ualá/);
});

test("nombra Gumroad en el mail de pago", () => {
    const html = htmlMailPago({ emailCuenta: "a@x.com", medio: "gumroad", orden: "SALE-9" });
    assert.match(html, /Gumroad/);
    assert.match(html, /SALE-9/);
});
