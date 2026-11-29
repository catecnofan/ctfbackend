import test from "node:test";
import assert from "node:assert/strict";
import { accesoAbierto, mismoCodigo } from "../lib/miembro.js";

test("abre si pagó o si es miembro", () => {
    assert.equal(accesoAbierto({ pagado: true }), true);
    assert.equal(accesoAbierto({ miembro: true }), true);
    assert.equal(accesoAbierto({ pagado: false, miembro: false }), false);
    assert.equal(accesoAbierto(), false);
});

test("el código compara el texto entero", () => {
    assert.equal(mismoCodigo("alfa-1", "alfa-1"), true);
    assert.equal(mismoCodigo(" alfa-1 ", "alfa-1"), true);
    assert.equal(mismoCodigo("alfa-1", "alfa-2"), false);
    assert.equal(mismoCodigo("", "alfa-1"), false);
    assert.equal(mismoCodigo("alfa-1", ""), false);
});
