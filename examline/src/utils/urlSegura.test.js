import { urlArchivoCloudinary, urlHttpSegura } from "./urlSegura";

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

describe("urlArchivoCloudinary", () => {
  it("acepta sólo links https de Cloudinary", () => {
    const link = "https://api.cloudinary.com/v1_1/demo/raw/download?public_id=student-answer-files%2F7-1-2.pdf";
    expect(urlArchivoCloudinary(link)).toBe(link);
    expect(urlArchivoCloudinary("https://docs.google.com/document/d/abc/edit")).toBeNull();
    expect(urlArchivoCloudinary("https://evilcloudinary.com/archivo.pdf")).toBeNull();
    expect(urlArchivoCloudinary("http://res.cloudinary.com/demo/raw/upload/x.pdf")).toBeNull();
    expect(urlArchivoCloudinary("javascript:alert(1)")).toBeNull();
  });
});
