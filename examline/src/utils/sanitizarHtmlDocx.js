import DOMPurify from "dompurify";

// Esquemas permitidos en los enlaces de una consigna (ticket #51)
const ESQUEMAS_PERMITIDOS = /^(?:https?|mailto):/i;

/**
 * Limpia el HTML que genera mammoth a partir de un .docx de consigna antes de
 * insertarlo con dangerouslySetInnerHTML (ticket #51). mammoth no sanitiza:
 * un hipervínculo con href="javascript:..." llegaba tal cual al DOM.
 *
 * - DOMPurify saca scripts, handlers (onclick...) y URLs peligrosas.
 * - En los enlaces sólo se permiten http:, https: y mailto:; los demás pierden
 *   el href (incluidos los relativos y los anclas, que en una consigna no
 *   tienen a dónde apuntar).
 * - Los enlaces se abren en otra pestaña, sin acceso a esta (noopener).
 */
export function sanitizarHtmlDocx(html) {
  const purify = DOMPurify(window);
  purify.addHook("afterSanitizeAttributes", (nodo) => {
    if (nodo.tagName !== "A") return;
    const href = nodo.getAttribute("href");
    if (!href || !ESQUEMAS_PERMITIDOS.test(href.trim())) {
      nodo.removeAttribute("href");
      return;
    }
    nodo.setAttribute("target", "_blank");
    nodo.setAttribute("rel", "noopener noreferrer");
  });
  return purify.sanitize(html || "", { ADD_ATTR: ["target"] });
}
