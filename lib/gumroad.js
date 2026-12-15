const API_BASE = "https://api.gumroad.com/v2";
/** Permalink custom de la URL (/l/catecnofan) y el id corto que devuelve la API. */
const PRODUCT_PERMALINKS = new Set(["catecnofan", "wijhsp"]);
const PRODUCT_ID = "KP99jut-yoxW3K5gnWeOsA==";
const PRECIO_CENTAVOS = 600;

export function sellerIdEsperado() {
    return String(process.env.GUMROAD_SELLER_ID || "").trim();
}

export function accessTokenGumroad() {
    return String(process.env.GUMROAD_ACCESS_TOKEN || "").trim();
}

export function esPingDePrueba(body) {
    const t = body?.test;
    return t === true || t === "true" || t === "1";
}

export function saleIdDePing(body) {
    return String(body?.sale_id || body?.saleId || "").trim();
}

export function uidDePing(body) {
    if (!body || typeof body !== "object") return "";
    const directo = body["url_params[uid]"] ?? body.url_params_uid;
    if (directo != null && String(directo).trim()) return String(directo).trim();
    const nested = body.url_params;
    if (nested && typeof nested === "object" && nested.uid != null) {
        return String(nested.uid).trim();
    }
    if (typeof nested === "string") {
        try {
            const parsed = JSON.parse(nested);
            if (parsed?.uid) return String(parsed.uid).trim();
        } catch {
            /* ignore */
        }
    }
    return "";
}

export async function leerVentaGumroad(saleId, fetchImpl = fetch) {
    const token = accessTokenGumroad();
    if (!token) {
        const error = new Error("GUMROAD_ACCESS_TOKEN no configurada");
        error.status = 503;
        throw error;
    }
    const id = String(saleId || "").trim();
    if (!id) {
        const error = new Error("sale_id vacío");
        error.status = 400;
        throw error;
    }
    const url = `${API_BASE}/sales/${encodeURIComponent(id)}?access_token=${encodeURIComponent(token)}`;
    const res = await fetchImpl(url, { method: "GET" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false || !data?.sale) {
        const error = new Error(data?.message || "Gumroad no devolvió la venta");
        error.status = 502;
        throw error;
    }
    return data.sale;
}

export function productoGumroadOk(sale) {
    const permalink = String(sale?.product_permalink || "").trim();
    if (PRODUCT_PERMALINKS.has(permalink)) return true;
    const productId = String(sale?.product_id || "").trim();
    if (productId && productId === PRODUCT_ID) return true;
    const customId = String(sale?.url_params?.id || "").trim();
    if (customId === "catecnofan") return true;
    return false;
}

export function uidDeVentaGumroad(sale) {
    const nested = sale?.url_params;
    if (nested && typeof nested === "object" && nested.uid != null) {
        return String(nested.uid).trim();
    }
    return "";
}

/**
 * Confirma la venta contra la API de Gumroad (no alcanza con el ping).
 * El uid de Firebase viene del checkout (?uid=) y debe coincidir con la cuenta a acreditar.
 */
export function ventaGumroadValida(sale, uidEsperado) {
    const seller = sellerIdEsperado();
    if (!seller) return false;
    if (String(sale?.seller_id || "") !== seller) return false;
    if (!productoGumroadOk(sale)) return false;
    const uid = String(uidEsperado || "").trim();
    if (!uid) return false;
    const uidVenta = uidDeVentaGumroad(sale);
    if (uidVenta && uidVenta !== uid) return false;

    const refunded = sale?.refunded === true || sale?.refunded === "true";
    const partial = sale?.partially_refunded === true || sale?.partially_refunded === "true";
    const chargedback = sale?.chargedback === true || sale?.chargedback === "true";
    const disputed = sale?.disputed === true || sale?.disputed === "true";
    const revoked = sale?.access_revoked === true || sale?.access_revoked === "true";
    if (refunded || partial || chargedback || disputed || revoked) return false;

    // price: centavos USD según GET /v2/sales/:id (docs oficiales)
    const precio = Number(sale?.price);
    if (!Number.isFinite(precio) || precio < PRECIO_CENTAVOS) return false;

    const currency = String(sale?.currency || "usd").toLowerCase();
    if (currency && currency !== "usd") return false;

    return true;
}
