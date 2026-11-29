import { timingSafeEqual } from "crypto";

export function accesoAbierto(data) {
    if (!data) return false;
    return data.pagado === true || data.miembro === true;
}

export function mismoCodigo(ingresado, guardado) {
    const a = Buffer.from(String(ingresado || "").trim(), "utf8");
    const b = Buffer.from(String(guardado || "").trim(), "utf8");
    if (!a.length || a.length !== b.length) return false;
    return timingSafeEqual(a, b);
}

export async function leerCodigoMiembro(db) {
    const snap = await db.collection("exclusivo_config").doc("codigo").get();
    const valor = String(snap.exists ? snap.data()?.valor || "" : "");
    if (valor.trim()) return valor.trim();
    return String(process.env.EXCLUSIVO_CODIGO || "").trim();
}

export async function miembroEnLista(db, channelId) {
    const id = String(channelId || "").trim();
    if (!id) return false;
    const snap = await db.collection("youtube_miembros").doc(id).get();
    return snap.exists && snap.data()?.activo !== false;
}

export async function canalDeGoogle(accessToken, fetchImpl = fetch) {
    const token = String(accessToken || "").trim();
    if (!token) return null;
    const res = await fetchImpl("https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true", {
        headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json().catch(() => ({}));
    const canal = data.items?.[0];
    if (!res.ok || !canal?.id) {
        const error = new Error("No se pudo leer el canal de YouTube");
        error.status = 401;
        throw error;
    }
    return { id: canal.id, nombre: String(canal.snippet?.title || "") };
}

async function tokenCreador(fetchImpl) {
    const id = process.env.YOUTUBE_CLIENT_ID || "";
    const secret = process.env.YOUTUBE_CLIENT_SECRET || "";
    const refresh = process.env.YOUTUBE_REFRESH_TOKEN || "";
    if (!id || !secret || !refresh) return "";
    const res = await fetchImpl("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            client_id: id,
            client_secret: secret,
            refresh_token: refresh,
            grant_type: "refresh_token"
        })
    });
    const data = await res.json().catch(() => ({}));
    return String(data.access_token || "");
}

export async function miembroEnYoutube(channelId, fetchImpl = fetch) {
    const id = String(channelId || "").trim();
    if (!id) return false;
    const token = await tokenCreador(fetchImpl);
    if (!token) return false;
    const url = `https://www.googleapis.com/youtube/v3/members?part=snippet&mode=all_current&filterByMemberChannelId=${encodeURIComponent(id)}&maxResults=1`;
    const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json().catch(() => ({}));
    return res.ok && Array.isArray(data.items) && data.items.length > 0;
}
