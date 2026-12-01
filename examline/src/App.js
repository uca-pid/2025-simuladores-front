import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider , useAuth } from "./contexts/AuthContext";
import { ProfessorRoute, StudentRoute, AuthenticatedRoute } from "./components/ProtectedRoute";
import ScrollToTop from "./components/ScrollToTop";
import Login from "./pages/Login";
import Registro from "./pages/Registro";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Principal from "./pages/Principal";
import MisExamenes from "./pages/MisExamenes";
import ExamCreator from "./pages/ExamCreator";
import ExamView from "./pages/ExamView";
import UserSettingsPage from "./pages/userSettings";
import StudentExamPage from "./pages/StudentExamPage";
import StudentProgress from "./pages/StudentProgress";
import ExamAttempt from "./pages/ExamAttempt";
import ProgrammingExamView from "./pages/ProgrammingExamView";
import ExamWindows from "./pages/ExamWindows";
import StudentInscriptions from "./pages/StudentInscriptions";
import GradingPage from "./pages/GradingPage";
import ExamResults from "./pages/ExamResults";
import SEBExamLauncher from "./pages/SEBExamLauncher";
import QuestionBank from "./pages/QuestionBank";
import WindowInscriptions from "./pages/WindowInscriptions";
import ExamPreview from "./pages/ExamPreview";
import "./styles/base.css";
import { GAMIFICATION_ENABLED } from "./config/features";


// Wrapper para login/registro: redirige si ya está logueado
function AuthRedirect({ children }) {
  const { user } = useAuth();

  if (user) {
    return user.rol === "professor" ? <Navigate to="/principal" /> : <Navigate to="/student-exam" />;
  }

  return children;
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <ScrollToTop />
        <Routes>
          {/* Login y registro */}
          <Route path="/login" element={
            <AuthRedirect>
              <Login />
            </AuthRedirect>
          } />
          <Route path="/registro" element={
            <AuthRedirect>
              <Registro />
            </AuthRedirect>
          } />
          <Route path="/forgot-password" element={
            <AuthRedirect>
              <ForgotPassword />
            </AuthRedirect>
          } />
          <Route path="/reset-password/:token" element={
            <AuthRedirect>
              <ResetPassword />
            </AuthRedirect>
          } />

          <Route path="/principal" element={
            <ProfessorRoute>
              <Principal />
            </ProfessorRoute>
          } />
          <Route path="/mis-examenes" element={
            <ProfessorRoute>
              <MisExamenes />
            </ProfessorRoute>
          } />
          <Route path="/exam-creator" element={
            <ProfessorRoute>
              <ExamCreator />
            </ProfessorRoute>
          } />
          <Route path="/examen/:examId" element={
            <ProfessorRoute>
              <ExamView />
            </ProfessorRoute>
          } />
          <Route path="/student-exam" element={
            <StudentRoute>
              <StudentExamPage />
            </StudentRoute>
          } />
          {GAMIFICATION_ENABLED && (
          <Route path="/student-progress" element={
            <StudentRoute>
              <StudentProgress />
            </StudentRoute>
          } />
          )}
          <Route path="/seb-exam-launcher" element={
            <StudentRoute>
              <SEBExamLauncher />
            </StudentRoute>
          } />
          {/* Vista previa dentro de SEB: se autoriza con el token corto del .seb de prueba, sin sesión */}
          <Route path="/exam-preview/:examId/:previewToken" element={<ExamPreview />} />
          <Route path="/exam-preview/:examId" element={<ExamPreview />} />
          <Route path="/exam-attempt/:examId/seb/:sebWindowId/:sebExchangeCode" element={<ExamAttempt />} />
          <Route path="/exam-attempt/:examId" element={
            
              <ExamAttempt />
            
          } />
          <Route path="/programming-exam/:examId/seb/:sebWindowId/:sebExchangeCode" element={<ProgrammingExamView />} />
          <Route path="/programming-exam/:examId" element={
            
              <ProgrammingExamView />
           
          } />
          <Route path="/exam-windows" element={
            <ProfessorRoute>
              <ExamWindows />
            </ProfessorRoute>
          } />
          <Route path="/question-bank" element={
            <ProfessorRoute>
              <QuestionBank />
            </ProfessorRoute>
          } />
          <Route path="/exam-windows/:windowId/inscriptions" element={
            <ProfessorRoute>
              <WindowInscriptions />
            </ProfessorRoute>
          } />
          <Route path="/exam-windows/:windowId/results" element={
            <ProfessorRoute>
              <GradingPage />
            </ProfessorRoute>
          } />
          <Route path="/exam-windows/:windowId/results/:attemptId" element={
            <ProfessorRoute>
              <GradingPage />
            </ProfessorRoute>
          } />
          <Route path="/student-inscriptions" element={
            <StudentRoute>
              <StudentInscriptions />
            </StudentRoute>
          } />
          <Route path="/exam-results/:attemptId" element={
            <StudentRoute>
              <ExamResults />
            </StudentRoute>
          } />
          <Route path="/user-settings" element={
            <AuthenticatedRoute>
              <UserSettingsPage />
            </AuthenticatedRoute>
          } />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;





