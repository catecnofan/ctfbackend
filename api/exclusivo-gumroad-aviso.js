import { waitUntil } from "@vercel/functions";
import { dbAdmin } from "../lib/firebase.js";
import {
    esPingDePrueba,
    leerVentaGumroad,
    saleIdDePing,
    sellerIdEsperado,
    uidDePing,
    uidDeVentaGumroad,
    ventaGumroadValida
} from "../lib/gumroad.js";
import { avisarPagoSiCorresponde } from "../lib/mail-pago.js";

/**
 * Acredita una sola vez por sale_id. Si la venta ya está COMPLETED
 * (misma u otra cuenta), no vuelve a escribir acceso.
 */
async function acreditarVentaUnaVez(db, { saleId, uid, monto, sale }) {
    const ordenRef = db.collection("exclusivo_ordenes").doc(saleId);
    const accesoRef = db.collection("exclusivo_acceso").doc(uid);
    let acredito = false;

    await db.runTransaction(async (tx) => {
        const ordenSnap = await tx.get(ordenRef);
        if (ordenSnap.exists) {
            const data = ordenSnap.data() || {};
            const estado = String(data.estado || "").toUpperCase();
            if (estado === "COMPLETED") {
                return;
            }
            if (data.uid && String(data.uid) !== String(uid)) {
                return;
            }
        }

        const ahora = new Date().toISOString();
        tx.set(accesoRef, {
            pagado: true,
            uid,
            orden: saleId,
            monto,
            medio: "gumroad",
            actualizado: ahora
        }, { merge: true });
        tx.set(ordenRef, {
            uid,
            monto,
            medio: "gumroad",
            estado: "COMPLETED",
            sale_id: saleId,
            product_permalink: sale.product_permalink || "catecnofan",
            revisado: ahora,
            creado: ordenSnap.exists
                ? (ordenSnap.data()?.creado || ahora)
                : ahora
        }, { merge: true });
        acredito = true;
    });

    return acredito;
}

export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Método no permitido" });
    }
    const body = req.body || {};
    const saleId = saleIdDePing(body);
    if (!saleId) {
        return res.status(200).json({ ok: true });
    }
    if (esPingDePrueba(body)) {
        return res.status(200).json({ ok: true, test: true });
    }
    const sellerPing = String(body.seller_id || "").trim();
    if (!sellerIdEsperado() || sellerPing !== sellerIdEsperado()) {
        return res.status(200).json({ ok: true });
    }
    let uid = uidDePing(body);
    try {
        const db = dbAdmin();
        const ordenRef = db.collection("exclusivo_ordenes").doc(saleId);
        const guardada = await ordenRef.get();
        if (guardada.exists) {
            const data = guardada.data() || {};
            if (String(data.estado || "").toUpperCase() === "COMPLETED") {
                return res.status(200).json({ ok: true });
            }
            if (uid && data.uid && String(data.uid) !== String(uid)) {
                return res.status(200).json({ ok: true });
            }
        }

        const sale = await leerVentaGumroad(saleId);
        if (!uid) {
            uid = uidDeVentaGumroad(sale);
        }
        if (!uid) {
            return res.status(200).json({ ok: true });
        }
        if (!ventaGumroadValida(sale, uid)) {
            return res.status(200).json({ ok: true });
        }

        const monto = (Number(sale.price) / 100).toFixed(2);
        const acredito = await acreditarVentaUnaVez(db, { saleId, uid, monto, sale });
        if (acredito) {
            waitUntil(
                avisarPagoSiCorresponde(db, uid, { medio: "gumroad", orden: saleId })
                    .catch((mailErr) => console.error("mail pago gumroad:", mailErr.message))
            );
        }
        return res.status(200).json({ ok: true });
    } catch (err) {
        console.error("exclusivo-gumroad-aviso:", err.message);
        return res.status(500).json({ error: "Reintento" });
    }
}
