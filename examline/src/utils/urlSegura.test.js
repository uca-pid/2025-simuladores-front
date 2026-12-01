import { urlHttpSegura } from "./urlSegura";

describe("urlHttpSegura (ticket #52)", () => {
  it("acepta URLs http y https", () => {
    expect(urlHttpSegura("https://examline.example/salir")).toBe("https://examline.example/salir");
    expect(urlHttpSegura("http://localhost:3000/")).toBe("http://localhost:3000/");
  });

  it("rechaza javascript:, data: y otros esquemas", () => {
    for (const valor of ["javascript:alert(document.domain)", " JAVASCRIPT:alert(1)", "data:text/html,hola", "vbscript:x", "seb://algo"]) {
      expect(urlHttpSegura(valor)).toBeNull();
    }
  });

  it("rechaza valores vacíos, relativos o que no son texto", () => {
    for (const valor of [null, undefined, "", "   ", "/salir", "salir", 123]) {
      expect(urlHttpSegura(valor)).toBeNull();
    }
  });
});
