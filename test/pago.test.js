import test from "node:test";
import assert from "node:assert/strict";
import { mismoMonto, montoValido, pagoAcreditado, pagoDevuelto, paypalCobrado, textoMonto } from "../lib/pago.js";
import { archivoPublicable } from "../lib/archivos.js";

test("acredita aprobado y procesado", () => {
    assert.equal(pagoAcreditado("APPROVED"), true);
    assert.equal(pagoAcreditado("PROCESSED"), true);
    assert.equal(pagoAcreditado("PROCCESED"), true);
    assert.equal(pagoAcreditado("PENDING"), false);
    assert.equal(pagoAcreditado("REJECTED"), false);
});

test("una devolución no queda paga", () => {
    assert.equal(pagoDevuelto("REFUNDED"), true);
    assert.equal(pagoAcreditado("REFUNDED"), false);
});

test("PayPal acredita solo cinco dólares de esa cuenta", () => {
    const orden = {
        status: "COMPLETED",
        purchase_units: [{
            custom_id: "usuario-1",
            payments: { captures: [{ status: "COMPLETED", amount: { currency_code: "USD", value: "5.00" } }] }
        }]
    };
    assert.equal(paypalCobrado(orden, "usuario-1"), true);
    assert.equal(paypalCobrado(orden, "otro"), false);
    assert.equal(paypalCobrado({ ...orden, purchase_units: [{ ...orden.purchase_units[0], custom_id: "" }] }, "usuario-1"), false);
    assert.equal(paypalCobrado({
        status: "APPROVED",
        purchase_units: [{ custom_id: "usuario-1", amount: { currency_code: "USD", value: "5.00" } }]
    }, "usuario-1"), false);
});

test("el monto de cinco dólares entra en el rango de Ualá", () => {
    assert.equal(textoMonto(1625 * 5), "8125.00");
    assert.equal(montoValido("8125.00"), true);
    assert.equal(montoValido(50), false);
    assert.equal(mismoMonto("8125.00", 8125), true);
    assert.equal(mismoMonto("8125.00", 100), false);
});

test("el archivo se publica con url, link o enlace https", () => {
    assert.equal(archivoPublicable({ titulo: "UFC 4", url: "https://ejemplo.com/a" }).url, "https://ejemplo.com/a");
    assert.equal(archivoPublicable({ nombre: "UFC 4", link: "https://ejemplo.com/b" }).titulo, "UFC 4");
    assert.equal(archivoPublicable({ titulo: "x", enlace: "https://ejemplo.com/c" }).url, "https://ejemplo.com/c");
    assert.equal(archivoPublicable({ titulo: "x", url: "http://inseguro.com" }), null);
    assert.equal(archivoPublicable({ titulo: "x" }), null);
});
