import { waitUntil } from "@vercel/functions";
import { cors, errorHttp } from "../lib/http.js";
import { usuarioDeToken, dbAdmin } from "../lib/firebase.js";
import { archivoPublicable } from "../lib/archivos.js";
import { capturarOrdenPaypal } from "../lib/paypal.js";
import { leerOrdenUala } from "../lib/uala.js";
import { leerVentaGumroad, ventaGumroadValida } from "../lib/gumroad.js";
import { pagoAcreditado } from "../lib/pago.js";
import { avisarPagoSiCorresponde } from "../lib/mail-pago.js";

async function marcarPago(db, uid, orden, medio) {
    await db.collection("exclusivo_acceso").doc(uid).set({
        pagado: true,
        uid,
        orden,
        medio,
        actualizado: new Date().toISOString()
    }, { merge: true });
    waitUntil(
        avisarPagoSiCorresponde(db, uid, { medio, orden })
            .catch((mailErr) => console.error("mail pago estado:", mailErr.message))
    );
}

async function completarPaypalPendiente(db, uid) {
    const snap = await db.collection("exclusivo_ordenes").where("uid", "==", uid).get();
    for (const doc of snap.docs) {
        const data = doc.data() || {};
        if (data.medio !== "paypal") continue;
        if (String(data.estado || "").toUpperCase() === "COMPLETED") {
            await marcarPago(db, uid, doc.id, "paypal");
            return true;
        }
        try {
            await capturarOrdenPaypal(doc.id, uid);
            await marcarPago(db, uid, doc.id, "paypal");
            await doc.ref.set({
                estado: "COMPLETED",
                revisado: new Date().toISOString()
            }, { merge: true });
            return true;
        } catch (err) {
            console.error("paypal pendiente:", err.message);
        }
    }
    return false;
}

async function completarUalaPendiente(db, uid) {
    const snap = await db.collection("exclusivo_ordenes").where("uid", "==", uid).get();
    for (const doc of snap.docs) {
        const data = doc.data() || {};
        if (data.medio !== "uala") continue;
        if (pagoAcreditado(data.estado)) {
            await marcarPago(db, uid, doc.id, "uala");
            return true;
        }
        try {
            const orden = await leerOrdenUala(doc.id);
            if (orden.external_reference !== uid) continue;
            if (pagoAcreditado(orden.status)) {
                await marcarPago(db, uid, doc.id, "uala");
                await doc.ref.set({
                    estado: orden.status,
                    revisado: new Date().toISOString()
                }, { merge: true });
                return true;
            }
        } catch (err) {
            console.error("uala pendiente:", err.message);
        }
    }
    return false;
}

async function completarGumroadPendiente(db, uid) {
    const snap = await db.collection("exclusivo_ordenes").where("uid", "==", uid).get();
    for (const doc of snap.docs) {
        const data = doc.data() || {};
        if (data.medio !== "gumroad") continue;
        if (String(data.estado || "").toUpperCase() === "COMPLETED") {
            await marcarPago(db, uid, doc.id, "gumroad");
            return true;
        }
        try {
            const sale = await leerVentaGumroad(doc.id);
            if (!ventaGumroadValida(sale, uid)) continue;
            await marcarPago(db, uid, doc.id, "gumroad");
            await doc.ref.set({
                estado: "COMPLETED",
                monto: (Number(sale.price) / 100).toFixed(2),
                revisado: new Date().toISOString()
            }, { merge: true });
            return true;
        } catch (err) {
            console.error("gumroad pendiente:", err.message);
        }
    }
    return false;
}

function listarArchivos(snap) {
    return snap.docs
        .map((doc) => archivoPublicable(doc.data() || {}))
        .filter(Boolean);
}

export default async function handler(req, res) {
    if (cors(req, res)) return;
    if (req.method !== "GET" && req.method !== "POST") {
        return res.status(405).json({ error: "Método no permitido" });
    }
    try {
        const usuario = await usuarioDeToken(req.headers.authorization);
        const db = dbAdmin();
        const acceso = await db.collection("exclusivo_acceso").doc(usuario.uid).get();
        let pagado = acceso.exists && acceso.data().pagado === true;
        if (!pagado) {
            pagado = await completarPaypalPendiente(db, usuario.uid);
        }
        if (!pagado) {
            pagado = await completarUalaPendiente(db, usuario.uid);
        }
        if (!pagado) {
            pagado = await completarGumroadPendiente(db, usuario.uid);
        }
        if (!pagado) {
            return res.status(200).json({ pagado: false, archivos: [] });
        }
        const snap = await db.collection("exclusivo_archivos").get();
        return res.status(200).json({ pagado: true, archivos: listarArchivos(snap) });
    } catch (err) {
        console.error("exclusivo-estado:", err.message);
        return errorHttp(res, err);
    }
}
