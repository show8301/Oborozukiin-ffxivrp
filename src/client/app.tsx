import { Link, Route, Routes } from "react-router";
import { ChangePasswordPage, LoginPage } from "./features/auth/pages";
import { OwnStaffPage } from "./features/staff/own-page";
import { PublicStaffDetailPage, PublicStaffPage } from "./features/staff/public-pages";
import { AboutPage } from "./pages/public/about";
import { HomePage } from "./pages/public/home";

export function App() {
  return (
    <>
      <header>
        <nav aria-label="網站導覽">
          <Link to="/">朧月館</Link>
          <Link to="/about">關於本院</Link>
          <Link to="/staff">店員介紹</Link>
          <Link to="/staff-portal">店員專區</Link>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/staff" element={<PublicStaffPage />} />
          <Route path="/staff/:id" element={<PublicStaffDetailPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/change-password" element={<ChangePasswordPage />} />
          <Route path="/staff-portal" element={<OwnStaffPage />} />
          <Route path="*" element={<h1>找不到此頁</h1>} />
        </Routes>
      </main>
    </>
  );
}
