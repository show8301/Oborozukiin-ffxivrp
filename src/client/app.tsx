import { Route, Routes } from "react-router";
import { ChangePasswordPage, LoginPage } from "./features/auth/pages";
import { OwnStaffPage } from "./features/staff/own-page";
import { PublicStaffDetailPage } from "./features/staff/public-pages";
import { DesignSite } from "./pages/public/design-site";

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />
      <Route path="/staff-portal" element={<OwnStaffPage />} />
      <Route path="/staff/:id" element={<PublicStaffDetailPage />} />
      <Route path="/*" element={<DesignSite />} />
    </Routes>
  );
}
