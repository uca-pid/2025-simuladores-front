import { sanitizarHtmlDocx } from "./sanitizarHtmlDocx";

const enlace = (html) => {
  const div = document.createElement("div");
  div.innerHTML = sanitizarHtmlDocx(html);
  return div.querySelector("a");
};

describe("sanitizarHtmlDocx (ticket #51)", () => {
  it("saca el href javascript: de un hipervínculo del .docx", () => {
    const a = enlace('<p><a href="javascript:alert(document.domain)">consigna</a></p>');
    expect(a).not.toBeNull();
    expect(a.getAttribute("href")).toBeNull();
    expect(a.textContent).toBe("consigna");
  });

  it("saca otros esquemas peligrosos aunque vengan con mayúsculas o espacios", () => {
    for (const href of [" JavaScript:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:msgbox(1)"]) {
      expect(enlace(`<a href="${href}">x</a>`).getAttribute("href")).toBeNull();
    }
  });

  it("mantiene los enlaces http, https y mailto y los abre en otra pestaña sin acceso a la app", () => {
    for (const href of ["https://docs.python.org/3/", "http://example.org/", "mailto:profe@example.org"]) {
      const a = enlace(`<a href="${href}">x</a>`);
      expect(a.getAttribute("href")).toBe(href);
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    }
  });

  it("saca scripts y handlers de eventos", () => {
    const html = sanitizarHtmlDocx('<p onclick="alert(1)">hola</p><script>alert(2)</script><img src="x" onerror="alert(3)">');
    expect(html).not.toMatch(/script|onclick|onerror/i);
    expect(html).toContain("hola");
  });

  it("conserva el formato normal de la consigna", () => {
    const html = sanitizarHtmlDocx("<h1>Ejercicio</h1><p><strong>Leer</strong> el archivo</p><ul><li>uno</li></ul><table><tr><td>a</td></tr></table>");
    expect(html).toContain("<h1>Ejercicio</h1>");
    expect(html).toContain("<strong>Leer</strong>");
    expect(html).toContain("<li>uno</li>");
    expect(html).toContain("<td>a</td>");
  });
});
