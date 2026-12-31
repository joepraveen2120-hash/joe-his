import Form from '../../components/module/Form';
import { PageHead, Problem, Spinner } from '../../components/module/ui';
import { useLoad, useSave } from '../../components/module/hooks';
import { age, isoDate, options, personName, words } from '../../components/module/format';
import { normalizePhone, phoneError } from '../../utils/validation';

const PHONES = ['phone', 'alternatePhone', 'emergencyContactPhone'];
const phone = (name, label, required) => ({ name, label, required, inputMode: 'numeric', placeholder: required ? '10-digit mobile number' : 'Optional', check: value => phoneError(value, required) });

const fieldsWith = payers => [
  { type: 'heading', label: 'Patient' },
  { name: 'title', label: 'Title', type: 'select', options: ['Mr', 'Mrs', 'Ms', 'Dr', 'Prof', 'Baby', 'Master'] },
  { name: 'firstName', label: 'First name', required: true, maxLength: 50 }, { name: 'middleName', label: 'Middle name', maxLength: 50 }, { name: 'lastName', label: 'Last name', required: true, maxLength: 50 },
  { name: 'gender', label: 'Gender', type: 'select', required: true, options: options(['MALE', 'FEMALE', 'OTHER']) },
  { name: 'dateOfBirth', label: 'Date of birth', type: 'date', required: true, max: isoDate(), hint: v => v.dateOfBirth && v.dateOfBirth <= isoDate() && `Age: ${age(v.dateOfBirth)}` },
  { name: 'bloodGroup', label: 'Blood group', type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
  { name: 'maritalStatus', label: 'Marital status', type: 'select', options: options(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED', 'SEPARATED']) },
  { name: 'nationality', label: 'Nationality', maxLength: 50 }, { name: 'status', label: 'Status', type: 'select', required: true, options: options(['ACTIVE', 'INACTIVE', 'DECEASED']) },
  { type: 'heading', label: 'Contact' },
  phone('phone', 'Phone number', true), phone('alternatePhone', 'Alternate number'), { name: 'email', label: 'Email', type: 'email', span: 2, maxLength: 100, placeholder: 'patient@email.com' },
  { type: 'heading', label: 'Address' },
  { name: 'addressLine1', label: 'House, building, street', span: 2, maxLength: 200 }, { name: 'addressLine2', label: 'Area, landmark', span: 2, maxLength: 200 },
  { name: 'city', label: 'City', maxLength: 50 }, { name: 'state', label: 'State', maxLength: 50 }, { name: 'country', label: 'Country', maxLength: 50 }, { name: 'zipCode', label: 'PIN code', maxLength: 10, placeholder: '600001' },
  { type: 'heading', label: 'Emergency contact' },
  { name: 'emergencyContactName', label: 'Name', maxLength: 100, span: 2 }, { name: 'emergencyContactRelationship', label: 'Relationship', type: 'select', options: ['Spouse', 'Parent', 'Child', 'Sibling', 'Friend', 'Guardian', 'Other'] },
  phone('emergencyContactPhone', 'Phone number'),
  { type: 'heading', label: 'Insurance' },
  { name: 'payerId', label: 'Insurer or payer', type: 'select', numeric: true, span: 2, placeholder: 'None, pays cash', options: payers.map(p => ({ value: p.id, label: p.payerType === 'INSURANCE' ? p.payerName : `${p.payerName} (${words(p.payerType).toLowerCase()})` })) },
  { name: 'insurancePolicyNumber', label: 'Policy number', maxLength: 50 }, { name: 'insuranceMemberId', label: 'Member ID', maxLength: 50 }, { name: 'insuranceValidityDate', label: 'Valid until', type: 'date' },
];

/** Registers a patient, or changes the one with this id. */
export default function PatientForm({ id, place }) {
  const old = useLoad(id ? `/patients/${id}` : null), payers = useLoad('/payers/active');
  const { busy, save } = useSave();
  const leave = () => place.go({ new: null, edit: null, phone: null });
  const ready = (payers.data || payers.error) && (!id || old.data);

  const submit = async ({ payerId, ...patient }) => {
    const body = { ...patient, insurancePayer: payerId ? { id: payerId } : null };
    PHONES.forEach(name => { body[name] = body[name] && normalizePhone(body[name]); });
    const saved = await save(id ? 'put' : 'post', id ? `/patients/${id}` : '/patients', body, p => (id ? 'Patient updated' : `Patient registered. MRN ${p.mrn}`));
    if (saved) place.go({ new: null, edit: null, phone: null, id: saved.id }, true);
    return saved;
  };

  return (
    <>
      <PageHead back={{ label: id ? 'Patient' : 'Patients', go: leave }} title={id ? 'Edit patient' : 'New patient'} sub={id ? old.data && `${personName(old.data)} · ${old.data.mrn}` : 'The MRN is given when you register the patient'} />
      <div className="page-body">
        {old.error && <Problem text={old.error} onRetry={old.reload} />}
        {!ready ? !old.error && <Spinner /> : (
          <section className="card card-pad" style={{ maxWidth: 1180 }}>
            <Form columns={4} keep busy={busy} onSubmit={submit} onCancel={leave} submitTone="primary" submitLabel={id ? 'Update patient' : 'Register patient'} fields={fieldsWith(payers.data || [])}
              initial={id ? { ...old.data, payerId: old.data.insurancePayer?.id } : { title: 'Mr', gender: 'MALE', nationality: 'Indian', country: 'India', status: 'ACTIVE', phone: place.param('phone') }}
              change={(values, name) => (PHONES.includes(name) ? { [name]: normalizePhone(values[name].replace(/\D/g, '')) } : null)} />
          </section>
        )}
      </div>
    </>
  );
}
