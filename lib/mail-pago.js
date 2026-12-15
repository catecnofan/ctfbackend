const DESTINO_AVISO = "franciscoponzone93@gmail.com";
const FROM_DEFAULT = "CaTecnoFan <onboarding@resend.dev>";

function fromEmail() {
    return process.env.RESEND_FROM || process.env.RESEND_FROM_EMAIL || FROM_DEFAULT;
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function medioTexto(medio) {
    const m = String(medio || "").toLowerCase();
    if (m === "paypal") return "PayPal";
    if (m === "uala") return "Ualá";
    if (m === "gumroad") return "Gumroad";
    return medio || "pago";
}

export function htmlMailPago({ emailCuenta, medio, orden }) {
    const cuenta = escapeHtml(emailCuenta || "");
    const via = escapeHtml(medioTexto(medio));
    const ref = escapeHtml(orden || "");
    const monto = String(medio || "").toLowerCase() === "gumroad" ? "6 USD" : "5 USD";
    return `
      <p><strong>Si las descargas no se desbloquearon automáticamente, por favor, antes de iniciar un reclamo, escribinos a <a href="mailto:contacto@catecnofan.com">contacto@catecnofan.com</a> para que podamos resolverlo de inmediato.</strong></p>
      <p><strong>If the downloads did not unlock automatically, please email us at <a href="mailto:contacto@catecnofan.com">contacto@catecnofan.com</a> before opening a claim so we can resolve it right away.</strong></p>
      <h2>Pago confirmado — Descargas exclusivas</h2>
      <p>Recibimos tu pago de <strong>${monto}</strong> (${via}).</p>
      <p>El acceso quedó vinculado a la cuenta del sitio con la que pagaste:</p>
      <p><strong>${cuenta}</strong></p>
      <p>Entrá a <a href="https://catecnofan.com/exclusivo.html">catecnofan.com/exclusivo.html</a> con ese mismo mail. Si ves candados, recargá la página (Ctrl+F5).</p>
      ${ref ? `<p>Referencia: ${ref}</p>` : ""}
      <p>— CaTecnoFan</p>
    `;
}

export async function enviarMailResend({ to, subject, html, bcc }, fetchImpl = fetch) {
    const key = process.env.RESEND_API_KEY || "";
    if (!key) {
        const error = new Error("RESEND_API_KEY no configurada");
        error.status = 503;
        throw error;
    }
    const body = {
        from: fromEmail(),
        to: Array.isArray(to) ? to : [to],
        subject,
        html
    };
    if (bcc) body.bcc = Array.isArray(bcc) ? bcc : [bcc];
    const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
    });
    if (!res.ok) {
        const detalle = await res.text().catch(() => "");
        const error = new Error(`Resend no envió el mail (${res.status}) ${detalle}`.trim());
        error.status = 502;
        throw error;
    }
    return true;
}

/**
 * Envía el mail de pago confirmado una sola vez.
 * Nunca debe tirar abajo el cobro: el caller envuelve en try/catch.
 */
export async function avisarPagoSiCorresponde(db, uid, { medio, orden } = {}, fetchImpl = fetch) {
    const ref = db.collection("exclusivo_acceso").doc(uid);
    const snap = await ref.get();
    const data = snap.exists ? (snap.data() || {}) : {};
    if (data.pagado !== true) return false;
    if (data.mailEnviado === true) return false;

    const { authAdmin } = await import("./firebase.js");
    const user = await authAdmin().getUser(uid);
    const email = String(user.email || "").trim();
    if (!email) return false;

    await enviarMailResend({
        to: email,
        bcc: DESTINO_AVISO,
        subject: "CaTecnoFan — pago confirmado, acceso exclusivo activo",
        html: htmlMailPago({ emailCuenta: email, medio: medio || data.medio, orden: orden || data.orden })
    }, fetchImpl);

    await ref.set({
        mailEnviado: true,
        mailEnviadoEn: new Date().toISOString()
    }, { merge: true });
    return true;
}
