export function archivoPublicable(data) {
    const url = String(data?.url || data?.link || data?.enlace || data?.href || "").trim();
    if (!/^https:\/\//i.test(url)) return null;
    return {
        titulo: String(data.titulo || data.nombre || data.title || "Archivo"),
        detalle: String(data.detalle || data.descripcion || data.description || ""),
        url
    };
}
