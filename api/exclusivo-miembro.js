import { cors, errorHttp } from "../lib/http.js";
import { usuarioDeToken, dbAdmin } from "../lib/firebase.js";
import {
    accesoAbierto,
    canalDeGoogle,
    leerCodigoMiembro,
    miembroEnLista,
    miembroEnYoutube,
    mismoCodigo
} from "../lib/miembro.js";

export default async function handler(req, res) {
    if (cors(req, res)) return;
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Método no permitido" });
    }
    try {
        const usuario = await usuarioDeToken(req.headers.authorization);
        const db = dbAdmin();
        const accesoRef = db.collection("exclusivo_acceso").doc(usuario.uid);
        const acceso = await accesoRef.get();
        if (accesoAbierto(acceso.data())) {
            return res.status(200).json({ desbloqueado: true, miembro: true });
        }

        const body = req.body || {};
        const canal = body.accessToken ? await canalDeGoogle(body.accessToken) : null;
        const porYoutube = canal?.id
            ? (await miembroEnYoutube(canal.id)) || (await miembroEnLista(db, canal.id))
            : false;
        const porCodigo = mismoCodigo(body.codigo, await leerCodigoMiembro(db));

        if (!porYoutube && !porCodigo) {
            const error = new Error(canal
                ? "Ese canal de YouTube no figura como miembro."
                : "El código no coincide.");
            error.status = 403;
            throw error;
        }

        await accesoRef.set({
            pagado: false,
            miembro: true,
            uid: usuario.uid,
            youtubeChannelId: canal?.id || acceso.data()?.youtubeChannelId || "",
            youtubeNombre: canal?.nombre || "",
            medio: porYoutube ? "youtube" : "codigo",
            actualizado: new Date().toISOString()
        }, { merge: true });
        return res.status(200).json({ desbloqueado: true, miembro: true });
    } catch (err) {
        console.error("exclusivo-miembro:", err.message);
        return errorHttp(res, err);
    }
}
