import {CutoverPage} from './features/guest/cutover';
import { SupervisorBoard } from './features/guest/board';
import { DutyPage } from './features/guest/duty';
import { AdmissionDesk, GuestOrder } from './features/guest/pages';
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

const previewOrders=import.meta.env.DEV||typeof window!=='undefined'&&window.location.origin==='https://dev.oborozuki-in.net';

export function App() {
  const { pathname } = useLocation();
  useLayoutEffect(syncPublicHead, [pathname]);
  return (
    <Routes>
      {previewOrders && <>
        <Route element={<ProtectedLayout area="password" />}><Route path="/account" element={<section className="portal-card"><h1>帳號權限</h1><p>目前帳號只有舊 POS 操作權限。請聯絡管理員核對店員角色及本人綁定。</p></section>} /></Route>
        <Route element={<ProtectedLayout area="desk" />}><Route path="/desk" element={<AdmissionDesk />} /></Route>
        <Route element={<ProtectedLayout area="staff" />}><Route path="/staff-portal/duty" element={<DutyPage />} /></Route>
        <Route path="/order/:group?" element={<GuestOrder />} />
      </>}
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedLayout area="password" />}><Route path="/change-password" element={<ChangePasswordPage />} /></Route>
      <Route path="/admin" element={<ProtectedLayout area="admin" />}>
        <Route index element={<Navigate to="users" replace />} />
        <Route path="users" element={<AccountsPage />} />
        <Route path="staff" element={<StaffManagementPage />} />
        <Route path="menu" element={<MenuManagementPage />} />
        {previewOrders&&<><Route path="cutover" element={<CutoverPage />} /><Route path="duty" element={<SupervisorBoard />} /></>}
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
