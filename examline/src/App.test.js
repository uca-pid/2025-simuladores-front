import React from "react";
import { render } from "@testing-library/react";
import App from "./App";

jest.mock("react-router-dom", () => {
  const React = require("react");
  const matchesRoute = (routePath, pathname) => {
    const routeSegments = routePath.split("/");
    const pathSegments = pathname.split("/");
    return routeSegments.length === pathSegments.length &&
      routeSegments.every((segment, index) => segment.startsWith(":") || segment === pathSegments[index]);
  };

  return {
    BrowserRouter: ({ children }) => <>{children}</>,
    Routes: ({ children }) => {
      const pathname = globalThis.location.pathname;
      const matchedRoute = React.Children.toArray(children).find(route => matchesRoute(route.props.path, pathname));
      return matchedRoute ? matchedRoute.props.element : null;
    },
    Route: () => null,
    Navigate: ({ to }) => <>{`redirige a ${to}`}</>,
  };
});

let mockAuth;
jest.mock("./contexts/AuthContext", () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => mockAuth,
}));

beforeEach(() => {
  mockAuth = { isAuthenticated: true, isLoading: false, user: { id: 2, rol: "student" } };
});

jest.mock("./components/ScrollToTop", () => () => null);
jest.mock("./pages/Login", () => () => null);
jest.mock("./pages/Registro", () => () => null);
jest.mock("./pages/ForgotPassword", () => () => null);
jest.mock("./pages/ResetPassword", () => () => null);
jest.mock("./pages/Principal", () => () => null);
jest.mock("./pages/MisExamenes", () => () => null);
jest.mock("./pages/ExamCreator", () => () => null);
jest.mock("./pages/ExamView", () => () => null);
jest.mock("./pages/userSettings", () => () => null);
jest.mock("./pages/StudentExamPage", () => () => null);
jest.mock("./pages/StudentProgress", () => () => null);
jest.mock("./pages/ExamAttempt", () => () => "examen");
jest.mock("./pages/ProgrammingExamView", () => () => "examen de programación");
jest.mock("./pages/ExamWindows", () => () => null);
jest.mock("./pages/StudentInscriptions", () => () => null);
jest.mock("./pages/GradingPage", () => () => null);
jest.mock("./pages/SEBExamLauncher", () => () => null);
jest.mock("./pages/QuestionBank", () => () => null);
jest.mock("./pages/WindowInscriptions", () => () => null);
jest.mock("./pages/ExamPreview", () => () => null);

test("does not expose a student results page", () => {
  window.history.replaceState({}, "", "/exam-results/120?fromSEB=true");

  const { container } = render(<App />);

  expect(container.textContent).toBe("");
});

test.each([
  ["/exam-attempt/1?windowId=3", "examen"],
  ["/programming-exam/1?windowId=3", "examen de programación"],
])("%s es sólo para alumnos con sesión", (path, contenido) => {
  window.history.replaceState({}, "", path);

  mockAuth = { isAuthenticated: false, isLoading: false, user: null };
  const { container, rerender } = render(<App />);
  expect(container.textContent).toBe("redirige a /login");

  mockAuth = { isAuthenticated: true, isLoading: false, user: { id: 3, rol: "professor" } };
  rerender(<App />);
  expect(container.textContent).toBe("redirige a /principal");

  mockAuth = { isAuthenticated: true, isLoading: false, user: { id: 2, rol: "student" } };
  rerender(<App />);
  expect(container.textContent).toBe(contenido);
});
