import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router';
import { syncPublicHead } from './public-head';
import { PayrollPage } from './features/payroll/pages';
import { RecordsPage } from './features/pos/records-page';
import { PosPage } from './features/pos/pages';
import { SchedulesPage } from './features/schedules/pages';
import { MenuManagementPage } from "./features/menu/pages";
import { ProtectedLayout } from "./layouts/protected";
import { AccountsPage, StaffManagementPage } from "./features/admin/pages";
import { Navigate, Route, Routes } from "react-router";
import { ChangePasswordPage, LoginPage } from "./features/auth/pages";
import { OwnStaffPage } from "./features/staff/own-page";
import { PublicStaffDetailPage } from "./features/staff/public-pages";
import { DesignSite } from "./pages/public/design-site";

export function App() {
  const { pathname } = useLocation();
  useLayoutEffect(syncPublicHead, [pathname]);
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedLayout area="password" />}><Route path="/change-password" element={<ChangePasswordPage />} /></Route>
      <Route path="/admin" element={<ProtectedLayout area="admin" />}>
        <Route index element={<Navigate to="users" replace />} />
        <Route path="users" element={<AccountsPage />} />
        <Route path="staff" element={<StaffManagementPage />} />
        <Route path="menu" element={<MenuManagementPage />} />
        <Route path="orders" element={<RecordsPage />} />
        <Route path="schedules" element={<SchedulesPage admin />} />
        <Route path="*" element={<><h1>找不到管理頁面</h1><p>請由導覽選擇已開放功能。</p></>} />
      </Route>
      <Route element={<ProtectedLayout area="staff" />}><Route path="/staff-portal" element={<OwnStaffPage />} /><Route path="/staff-portal/schedules" element={<SchedulesPage />} /></Route>
      <Route element={<ProtectedLayout area="pos" />}><Route path="/pos" element={<PosPage />} /></Route>
      <Route element={<ProtectedLayout area="payroll" />}><Route path="/payroll" element={<PayrollPage />} /></Route>
      <Route path="/staff/:id" element={<PublicStaffDetailPage />} />
      <Route path="/*" element={<DesignSite />} />
    </Routes>
  );
}
