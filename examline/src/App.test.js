import React from "react";
import { render, screen } from "@testing-library/react";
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
    Navigate: () => null,
  };
});

jest.mock("./contexts/AuthContext", () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    user: { id: 2, rol: "student" },
  }),
}));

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
jest.mock("./pages/ExamAttempt", () => () => null);
jest.mock("./pages/ProgrammingExamView", () => () => null);
jest.mock("./pages/ExamWindows", () => () => null);
jest.mock("./pages/StudentInscriptions", () => () => null);
jest.mock("./pages/GradingPage", () => () => null);
jest.mock("./pages/SEBExamLauncher", () => () => null);
jest.mock("./pages/QuestionBank", () => () => null);
jest.mock("./pages/WindowInscriptions", () => () => null);
jest.mock("./pages/ExamPreview", () => () => null);
jest.mock("./pages/ExamResults", () => () => require("react").createElement("div", null, "Resultados del intento de prueba"));

test("routes student results opened from SEB to the results page", () => {
  window.history.replaceState({}, "", "/exam-results/120?fromSEB=true");

  render(<App />);

  expect(screen.getByText("Resultados del intento de prueba")).toBeTruthy();
});
