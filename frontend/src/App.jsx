import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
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
import Doctors from './pages/master/doctor/Doctors';
import Services from './pages/master/service/Services';
import Wards from './pages/master/ward/Wards';
import Payers from './pages/master/payer/Payers';
import InsurancePlans from './pages/master/insurance/InsurancePlans';
import PharmacyMaster from './pages/pharmacy/Pharmacy';

const P = ({ children }) => (
  <PrivateRoute><Layout>{children}</Layout></PrivateRoute>
);

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/"                        element={<P><Dashboard /></P>} />
          <Route path="/patients"                element={<P><Patients /></P>} />
          <Route path="/appointments"            element={<P><Appointments /></P>} />
          <Route path="/checkin"                 element={<P><CheckIn /></P>} />
          <Route path="/triage"                  element={<P><Triage /></P>} />
          <Route path="/opd"                     element={<P><OPD /></P>} />
          <Route path="/emr"                     element={<P><EMR /></P>} />
          <Route path="/lab"                     element={<P><Lab /></P>} />
          <Route path="/radiology"               element={<P><Radiology /></P>} />
          <Route path="/pharmacy"                element={<P><Pharmacy /></P>} />
          <Route path="/adt"                     element={<P><ADT /></P>} />
          <Route path="/ipd"                     element={<P><IPD /></P>} />
          <Route path="/nursing"                 element={<P><Nursing /></P>} />
          <Route path="/ot"                      element={<P><OT /></P>} />
          <Route path="/icu"                     element={<P><ICU /></P>} />
          <Route path="/billing"                 element={<P><Billing /></P>} />
          <Route path="/insurance"               element={<P><Insurance /></P>} />
          <Route path="/discharge"               element={<P><Discharge /></P>} />
          <Route path="/mrd"                     element={<P><MRD /></P>} />
          <Route path="/followup"                element={<P><FollowUp /></P>} />
          <Route path="/users"                   element={<P><Users /></P>} />
          <Route path="/master/departments"      element={<P><Departments /></P>} />
          <Route path="/master/doctors"          element={<P><Doctors /></P>} />
          <Route path="/master/services"         element={<P><Services /></P>} />
          <Route path="/master/wards"            element={<P><Wards /></P>} />
          <Route path="/master/payers"           element={<P><Payers /></P>} />
          <Route path="/master/insurance-plans"  element={<P><InsurancePlans /></P>} />
          <Route path="/master/pharmacy"         element={<P><PharmacyMaster /></P>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
