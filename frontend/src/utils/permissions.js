// Who may write what, where one permission is not enough. The server has the same lists:
// IpdController, NursingController, OtController, the inventory controllers and MedicineController.

export const WARD_WRITE    = ['IPD_CREATE', 'IPD_EDIT', 'NURSING_CREATE', 'NURSING_EDIT', 'EMR_CREATE', 'EMR_EDIT'];
export const DOCTOR_WRITE  = ['IPD_CREATE', 'IPD_EDIT', 'EMR_CREATE', 'EMR_EDIT'];
export const NURSING_WRITE = ['NURSING_CREATE', 'NURSING_EDIT'];
export const OT_WRITE      = ['OT_CREATE', 'OT_EDIT'];
export const OT_REQUEST    = ['OT_CREATE', 'OT_EDIT', ...DOCTOR_WRITE];
export const STOCK_CREATE  = ['MASTERS_CREATE', 'PHARMACY_CREATE'];
export const STOCK_EDIT    = ['MASTERS_EDIT', 'PHARMACY_EDIT'];
