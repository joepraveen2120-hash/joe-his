// Accepts: 10-digit, +91 prefix, spaces/dashes stripped
// Valid examples: 9876543210, +919876543210, +91 98765 43210, 091-98765-43210
export function isValidPhone(val) {
  if (!val || !val.trim()) return false;
  const digits = val.replace(/[\s\-().+]/g, '');
  // Strip country code: 91 prefix on 12-digit, 0 prefix on 11-digit
  const normalized =
    digits.length === 12 && digits.startsWith('91') ? digits.slice(2) :
    digits.length === 11 && digits.startsWith('0')  ? digits.slice(1) :
    digits;
  return /^[6-9]\d{9}$/.test(normalized);
}

export function phoneError(val, required = true) {
  if (!val || !val.trim()) return required ? 'Phone number is required' : null;
  if (!isValidPhone(val)) return 'Enter a valid 10-digit mobile number';
  return null;
}

// Normalize on blur: strip everything except digits, enforce 10-digit display
export function normalizePhone(val) {
  if (!val) return '';
  const digits = val.replace(/[\s\-().+]/g, '');
  const normalized =
    digits.length === 12 && digits.startsWith('91') ? digits.slice(2) :
    digits.length === 11 && digits.startsWith('0')  ? digits.slice(1) :
    digits;
  return normalized.slice(0, 10);
}
