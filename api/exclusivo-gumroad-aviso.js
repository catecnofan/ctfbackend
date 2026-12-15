import { waitUntil } from "@vercel/functions";
import { dbAdmin } from "../lib/firebase.js";
import {
    esPingDePrueba,
    leerVentaGumroad,
    saleIdDePing,
    sellerIdEsperado,
    uidDePing,
    ventaGumroadValida
} from "../lib/gumroad.js";
import { avisarPagoSiCorresponde } from "../lib/mail-pago.js";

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
    const uid = uidDePing(body);
    if (!uid) {
        return res.status(200).json({ ok: true });
    }
    try {
        const db = dbAdmin();
        const ordenRef = db.collection("exclusivo_ordenes").doc(saleId);
        const guardada = await ordenRef.get();
        if (guardada.exists) {
            const data = guardada.data() || {};
            if (String(data.estado || "").toUpperCase() === "COMPLETED" && data.uid === uid) {
                return res.status(200).json({ ok: true });
            }
        }

        const sale = await leerVentaGumroad(saleId);
        if (!ventaGumroadValida(sale, uid)) {
            await ordenRef.set({
                uid,
                medio: "gumroad",
                estado: "RECHAZADA",
                revisado: new Date().toISOString()
            }, { merge: true });
            return res.status(200).json({ ok: true });
        }

        const monto = (Number(sale.price) / 100).toFixed(2);
        await db.collection("exclusivo_acceso").doc(uid).set({
            pagado: true,
            uid,
            orden: saleId,
            monto,
            medio: "gumroad",
            actualizado: new Date().toISOString()
        });
        await ordenRef.set({
            uid,
            monto,
            medio: "gumroad",
            estado: "COMPLETED",
            sale_id: saleId,
            product_permalink: sale.product_permalink || "catecnofan",
            revisado: new Date().toISOString(),
            creado: guardada.exists ? (guardada.data()?.creado || new Date().toISOString()) : new Date().toISOString()
        }, { merge: true });
        waitUntil(
            avisarPagoSiCorresponde(db, uid, { medio: "gumroad", orden: saleId })
                .catch((mailErr) => console.error("mail pago gumroad:", mailErr.message))
        );
        return res.status(200).json({ ok: true });
    } catch (err) {
        console.error("exclusivo-gumroad-aviso:", err.message);
        return res.status(500).json({ error: "Reintento" });
    }
}
