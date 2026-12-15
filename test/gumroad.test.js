import test from "node:test";
import assert from "node:assert/strict";
import {
    esPingDePrueba,
    saleIdDePing,
    uidDePing,
    ventaGumroadValida
} from "../lib/gumroad.js";

process.env.GUMROAD_SELLER_ID = "p1cGjPMM8cxHhxY2L2R3gA==";

test("extrae uid de url_params anidados o con corchetes", () => {
    assert.equal(uidDePing({ "url_params[uid]": "firebase-uid-1" }), "firebase-uid-1");
    assert.equal(uidDePing({ url_params: { uid: "firebase-uid-2" } }), "firebase-uid-2");
    assert.equal(uidDePing({}), "");
});

test("detecta ping de prueba", () => {
    assert.equal(esPingDePrueba({ test: "true" }), true);
    assert.equal(esPingDePrueba({ test: true }), true);
    assert.equal(esPingDePrueba({ sale_id: "x" }), false);
});

test("sale_id desde el ping", () => {
    assert.equal(saleIdDePing({ sale_id: "SALE-1" }), "SALE-1");
    assert.equal(saleIdDePing({}), "");
});

test("valida venta solo si seller, producto, precio y estado son correctos", () => {
    const base = {
        seller_id: "p1cGjPMM8cxHhxY2L2R3gA==",
        product_permalink: "wijhsp",
        product_id: "KP99jut-yoxW3K5gnWeOsA==",
        price: 600,
        currency: "usd",
        refunded: false,
        chargedback: false,
        disputed: false,
        access_revoked: false,
        url_params: { id: "catecnofan", uid: "uid-1" }
    };
    assert.equal(ventaGumroadValida(base, "uid-1"), true);
    assert.equal(ventaGumroadValida({ ...base, price: 690 }, "uid-1"), true);
    assert.equal(ventaGumroadValida({ ...base, price: 500 }, "uid-1"), false);
    assert.equal(ventaGumroadValida({ ...base, seller_id: "otro" }, "uid-1"), false);
    assert.equal(
        ventaGumroadValida({
            ...base,
            product_permalink: "otro",
            product_id: "x",
            url_params: { id: "otro", uid: "uid-1" }
        }, "uid-1"),
        false
    );
    assert.equal(ventaGumroadValida({ ...base, refunded: true }, "uid-1"), false);
    assert.equal(ventaGumroadValida({ ...base, partially_refunded: true }, "uid-1"), false);
    assert.equal(ventaGumroadValida(base, ""), false);
    assert.equal(ventaGumroadValida(base, "otro-uid"), false);
});
