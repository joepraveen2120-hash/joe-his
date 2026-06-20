import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import PrivateRoute from './components/PrivateRoute';
import Layout from './components/layout/Layout';
import Login from './pages/auth/Login';
import Dashboard from './pages/dashboard/Dashboard';
import Patients from './pages/patient/Patients';
import Appointments from './pages/appointment/Appointments';
import CheckIn from './pages/checkin/CheckIn';
import Triage from './pages/triage/Triage';
import OPD from './pages/opd/OPD';
import EMR from './pages/emr/EMR';
import Lab from './pages/lab/Lab';
import Radiology from './pages/radiology/Radiology';
import Pharmacy from './pages/pharmacy/Pharmacy';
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
import Users from './pages/users/Users';
import Departments from './pages/master/department/Departments';
import StaffDirectory from './pages/master/doctor/Doctors';
import Services from './pages/master/service/Services';
import Wards from './pages/master/ward/Wards';
import Payers from './pages/master/payer/Payers';
import InsurancePlans from './pages/master/insurance/InsurancePlans';
import PharmacyMaster from './pages/pharmacy/Pharmacy';
import Inventory from './pages/inventory/Inventory';
import RadiologyProcedureMaster from './pages/master/radiology/RadiologyProcedureMaster';

function Guard({ perm, children }) {
  const { hasPermission } = useAuth();
  return hasPermission(perm)
    ? <Layout>{children}</Layout>
    : <Navigate to="/" replace />;
}

const P = ({ children }) => (
  <PrivateRoute><Layout>{children}</Layout></PrivateRoute>
);

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<P><Dashboard /></P>} />

          <Route path="/patients"     element={<Guard perm="PATIENTS_VIEW"><Patients /></Guard>} />
          <Route path="/appointments" element={<Guard perm="APPOINTMENTS_VIEW"><Appointments /></Guard>} />
          <Route path="/checkin"      element={<Guard perm="CHECKIN_VIEW"><CheckIn /></Guard>} />
          <Route path="/triage"       element={<Guard perm="TRIAGE_VIEW"><Triage /></Guard>} />
          <Route path="/opd"          element={<Guard perm="OPD_VIEW"><OPD /></Guard>} />
          <Route path="/emr"          element={<Guard perm="EMR_VIEW"><EMR /></Guard>} />
          <Route path="/lab"          element={<Guard perm="LAB_VIEW"><Lab /></Guard>} />
          <Route path="/radiology"    element={<Guard perm="RADIOLOGY_VIEW"><Radiology /></Guard>} />
          <Route path="/pharmacy"     element={<Guard perm="PHARMACY_VIEW"><Pharmacy /></Guard>} />
          <Route path="/adt"          element={<Guard perm="ADT_VIEW"><ADT /></Guard>} />
          <Route path="/ipd"          element={<Guard perm="IPD_VIEW"><IPD /></Guard>} />
          <Route path="/nursing"      element={<Guard perm="NURSING_VIEW"><Nursing /></Guard>} />
          <Route path="/ot"           element={<Guard perm="OT_VIEW"><OT /></Guard>} />
          <Route path="/icu"          element={<Guard perm="ICU_VIEW"><ICU /></Guard>} />
          <Route path="/billing"      element={<Guard perm="BILLING_VIEW"><Billing /></Guard>} />
          <Route path="/insurance"    element={<Guard perm="INSURANCE_VIEW"><Insurance /></Guard>} />
          <Route path="/discharge"    element={<Guard perm="DISCHARGE_VIEW"><Discharge /></Guard>} />
          <Route path="/mrd"          element={<Guard perm="MRD_VIEW"><MRD /></Guard>} />
          <Route path="/followup"     element={<Guard perm="DISCHARGE_VIEW"><FollowUp /></Guard>} />
          <Route path="/users"        element={<Guard perm="USERS_VIEW"><Users /></Guard>} />

          <Route path="/master/departments"     element={<Guard perm="MASTERS_VIEW"><Departments /></Guard>} />
          <Route path="/master/staff"            element={<Guard perm="MASTERS_VIEW"><StaffDirectory /></Guard>} />
          <Route path="/master/doctors"         element={<Navigate to="/master/staff" replace />} />
          <Route path="/master/services"        element={<Guard perm="MASTERS_VIEW"><Services /></Guard>} />
          <Route path="/master/wards"           element={<Guard perm="MASTERS_VIEW"><Wards /></Guard>} />
          <Route path="/master/payers"          element={<Guard perm="MASTERS_VIEW"><Payers /></Guard>} />
          <Route path="/master/insurance-plans" element={<Guard perm="MASTERS_VIEW"><InsurancePlans /></Guard>} />
          <Route path="/master/pharmacy"        element={<Guard perm="MASTERS_VIEW"><PharmacyMaster /></Guard>} />
          <Route path="/master/radiology-procedures" element={<Guard perm="MASTERS_VIEW"><RadiologyProcedureMaster /></Guard>} />
          <Route path="/inventory"              element={<Guard perm="MASTERS_VIEW"><Inventory /></Guard>} />

          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
