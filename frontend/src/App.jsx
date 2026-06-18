import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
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
import Doctors from './pages/master/doctor/Doctors';
import Services from './pages/master/service/Services';
import Wards from './pages/master/ward/Wards';
import Payers from './pages/master/payer/Payers';
import InsurancePlans from './pages/master/insurance/InsurancePlans';
import PharmacyMaster from './pages/pharmacy/Pharmacy';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Layout><Dashboard /></Layout>} />
          <Route path="/patients" element={<Layout><Patients /></Layout>} />
          <Route path="/appointments" element={<Layout><Appointments /></Layout>} />
          <Route path="/checkin" element={<Layout><CheckIn /></Layout>} />
          <Route path="/triage" element={<Layout><Triage /></Layout>} />
          <Route path="/opd" element={<Layout><OPD /></Layout>} />
          <Route path="/emr" element={<Layout><EMR /></Layout>} />
          <Route path="/lab" element={<Layout><Lab /></Layout>} />
          <Route path="/radiology" element={<Layout><Radiology /></Layout>} />
          <Route path="/pharmacy" element={<Layout><Pharmacy /></Layout>} />
          <Route path="/adt" element={<Layout><ADT /></Layout>} />
          <Route path="/ipd" element={<Layout><IPD /></Layout>} />
          <Route path="/nursing" element={<Layout><Nursing /></Layout>} />
          <Route path="/ot" element={<Layout><OT /></Layout>} />
          <Route path="/icu" element={<Layout><ICU /></Layout>} />
          <Route path="/billing" element={<Layout><Billing /></Layout>} />
          <Route path="/insurance" element={<Layout><Insurance /></Layout>} />
          <Route path="/discharge" element={<Layout><Discharge /></Layout>} />
          <Route path="/mrd" element={<Layout><MRD /></Layout>} />
          <Route path="/followup" element={<Layout><FollowUp /></Layout>} />
          <Route path="/users" element={<Layout><Users /></Layout>} />
          <Route path="/master/departments"     element={<Layout><Departments /></Layout>} />
          <Route path="/master/doctors"         element={<Layout><Doctors /></Layout>} />
          <Route path="/master/services"        element={<Layout><Services /></Layout>} />
          <Route path="/master/wards"           element={<Layout><Wards /></Layout>} />
          <Route path="/master/payers"          element={<Layout><Payers /></Layout>} />
          <Route path="/master/insurance-plans" element={<Layout><InsurancePlans /></Layout>} />
          <Route path="/master/pharmacy"        element={<Layout><PharmacyMaster /></Layout>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
