import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/layout/Layout';
import Login from './pages/auth/Login';
import Dashboard from './pages/dashboard/Dashboard';
import Patients from './pages/patient/Patients';
import Appointments from './pages/appointment/Appointments';
import CheckIn from './pages/checkin/CheckIn';
import Triage from './pages/triage/Triage';
import Emergency from './pages/emergency/Emergency';
import OPD from './pages/opd/OPD';
import EMR from './pages/emr/EMR';
import Lab from './pages/lab/Lab';
import TestCatalogue from './pages/lab/TestCatalogue';
import QualityControl from './pages/lab/QualityControl';
import Radiology from './pages/radiology/Radiology';
import BloodBank from './pages/bloodbank/BloodBank';
import Pharmacy, { Medicines } from './pages/pharmacy/Pharmacy';
import ADT from './pages/adt/ADT';
import IPD from './pages/ipd/IPD';
import Nursing from './pages/nursing/Nursing';
import OT from './pages/ot/OT';
import ICU from './pages/icu/ICU';
import Billing from './pages/billing/Billing';
import Insurance from './pages/insurance/Insurance';
import Discharge from './pages/discharge/Discharge';
import MRD from './pages/mrd/MRD';
import FollowUp from './pages/followup/FollowUp';
import Reports from './pages/reports/Reports';
import Users from './pages/users/Users';
import Settings from './pages/settings/Settings';
import Departments from './pages/master/department/Departments';
import StaffDirectory from './pages/master/doctor/Doctors';
import Services from './pages/master/service/Services';
import Wards from './pages/master/ward/Wards';
import Payers from './pages/master/payer/Payers';
import InsurancePlans from './pages/master/insurance/InsurancePlans';
import Inventory from './pages/inventory/Inventory';
import RadiologyProcedureMaster from './pages/master/radiology/RadiologyProcedureMaster';

/** One frame for all pages, so that the menu and an open chat stay as they are on the way from page to page. */
function Page({ perm, children }) {
  const { user, hasPermission } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (perm && !hasPermission(perm)) return <Navigate to="/" replace />;
  return <Layout>{children}</Layout>;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Page><Dashboard /></Page>} />

          <Route path="/patients"     element={<Page perm="PATIENTS_VIEW"><Patients /></Page>} />
          <Route path="/emergency"    element={<Page perm="EMERGENCY_VIEW"><Emergency /></Page>} />
          <Route path="/appointments" element={<Page perm="APPOINTMENTS_VIEW"><Appointments /></Page>} />
          <Route path="/checkin"      element={<Page perm="CHECKIN_VIEW"><CheckIn /></Page>} />
          <Route path="/triage"       element={<Page perm="TRIAGE_VIEW"><Triage /></Page>} />
          <Route path="/opd"          element={<Page perm="OPD_VIEW"><OPD /></Page>} />
          <Route path="/emr"          element={<Page perm="EMR_VIEW"><EMR /></Page>} />
          <Route path="/lab"          element={<Page perm="LAB_VIEW"><Lab /></Page>} />
          <Route path="/lab/tests"    element={<Page perm="LAB_VIEW"><TestCatalogue /></Page>} />
          <Route path="/lab/quality"  element={<Page perm="LAB_VIEW"><QualityControl /></Page>} />
          <Route path="/radiology"    element={<Page perm="RADIOLOGY_VIEW"><Radiology /></Page>} />
          <Route path="/pharmacy"     element={<Page perm="PHARMACY_VIEW"><Pharmacy /></Page>} />
          <Route path="/blood-bank"   element={<Page perm="BLOODBANK_VIEW"><BloodBank /></Page>} />
          <Route path="/adt"          element={<Page perm="ADT_VIEW"><ADT /></Page>} />
          <Route path="/ipd"          element={<Page perm="IPD_VIEW"><IPD /></Page>} />
          <Route path="/nursing"      element={<Page perm="NURSING_VIEW"><Nursing /></Page>} />
          <Route path="/ot"           element={<Page perm="OT_VIEW"><OT /></Page>} />
          <Route path="/icu"          element={<Page perm="ICU_VIEW"><ICU /></Page>} />
          <Route path="/billing"      element={<Page perm="BILLING_VIEW"><Billing /></Page>} />
          <Route path="/insurance"    element={<Page perm="INSURANCE_VIEW"><Insurance /></Page>} />
          <Route path="/discharge"    element={<Page perm="DISCHARGE_VIEW"><Discharge /></Page>} />
          <Route path="/mrd"          element={<Page perm="MRD_VIEW"><MRD /></Page>} />
          <Route path="/followup"     element={<Page perm="DISCHARGE_VIEW"><FollowUp /></Page>} />
          <Route path="/reports"      element={<Page perm="REPORTS_VIEW"><Reports /></Page>} />
          <Route path="/users"        element={<Page perm="USERS_VIEW"><Users /></Page>} />
          <Route path="/settings"     element={<Page perm="SETTINGS_VIEW"><Settings /></Page>} />

          <Route path="/master/departments"     element={<Page perm="MASTERS_VIEW"><Departments /></Page>} />
          <Route path="/master/staff"            element={<Page perm="MASTERS_VIEW"><StaffDirectory /></Page>} />
          <Route path="/master/doctors"         element={<Navigate to="/master/staff" replace />} />
          <Route path="/master/services"        element={<Page perm="MASTERS_VIEW"><Services /></Page>} />
          <Route path="/master/wards"           element={<Page perm="MASTERS_VIEW"><Wards /></Page>} />
          <Route path="/master/payers"          element={<Page perm="MASTERS_VIEW"><Payers /></Page>} />
          <Route path="/master/insurance-plans" element={<Page perm="MASTERS_VIEW"><InsurancePlans /></Page>} />
          <Route path="/master/pharmacy"        element={<Page perm="MASTERS_VIEW"><Medicines /></Page>} />
          <Route path="/master/radiology-procedures" element={<Page perm="MASTERS_VIEW"><RadiologyProcedureMaster /></Page>} />
          <Route path="/inventory"              element={<Page perm="MASTERS_VIEW"><Inventory /></Page>} />

          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
