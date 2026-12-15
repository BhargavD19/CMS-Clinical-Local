import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider } from '../components/ToastProvider';
import PharmacyBilling from './PharmacyBilling';

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => 'application/json' },
  json: async () => body,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});

describe('PharmacyBilling dynamic Cashfree checkout integration', () => {
  const originalFetch = global.fetch;
  const originalAbortTimeout = AbortSignal.timeout;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('pharmacistToken', 'test-pharmacist-token');
    localStorage.setItem('token', 'test-pharmacist-token');
    localStorage.setItem('hospitalId', '1');
    localStorage.setItem('branchId', '1');
    localStorage.setItem('pharmacistRole', 'Pharmacist');
    if (!AbortSignal.timeout) {
      AbortSignal.timeout = () => new AbortController().signal;
    }
    if (!globalThis.crypto) globalThis.crypto = {};
    if (!globalThis.crypto.randomUUID) {
      globalThis.crypto.randomUUID = () => '22222222-2222-4222-8222-222222222222';
    }
    jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
    );
    jest.spyOn(window.navigator, 'platform', 'get').mockReturnValue('Win32');
  });

  afterEach(() => {
    global.fetch = originalFetch;
    AbortSignal.timeout = originalAbortTimeout;
    jest.restoreAllMocks();
  });

  test('renders dynamic Cashfree option and completes pending pharmacy ledger payment via Cashfree UPI QR', async () => {
    let billState = {
      id: 205,
      billingId: 205,
      invoiceNumber: 'BILL-205',
      appointmentId: 22,
      patientId: 14,
      patientName: 'Sita',
      billingType: 'Pharmacy',
      totalAmount: 600,
      paidAmount: 0,
      outstandingAmount: 600,
      status: 'Pending',
      paymentMode: 'Cashfree',
      createdAt: '2026-12-10T10:00:00Z',
    };

    global.fetch = jest.fn(async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      const method = (init.method || 'GET').toUpperCase();

      if (url.includes('/api/hospital-payments/gateway-status')) {
        return jsonResponse({ enabled: true, mode: 'Test', paymentLinksEnabled: true });
      }
      if (url.includes('/api/Billing/pharmacy') && method === 'GET') {
        return jsonResponse([billState]);
      }
      if (url.includes('/api/Billing/appointments') && !url.includes('/prescription') && !url.includes('/dispensed-medicines')) {
        return jsonResponse([]);
      }
      if (url.includes('/api/pharmacy/medicines')) {
        return jsonResponse([]);
      }
      if (url.includes('/api/Billing/205')) {
        return jsonResponse(billState);
      }
      if (url.includes('/api/Billing/appointments/22/dispensed-medicines')) {
        return jsonResponse({
          appointmentId: 22,
          dispensedMedicines: [
            {
              prescriptionItemId: 301,
              medicineName: 'Azithromycin 500mg',
              dispensedQuantity: 6,
              unitPrice: 100,
              lineTotal: 600,
            },
          ],
        });
      }
      if (url.includes('/api/hospital-payments/bills/205/orders')) {
        return jsonResponse({
          billingId: 205,
          outstandingAmount: billState.outstandingAmount,
          reservedAmount: 0,
          availableAmount: billState.outstandingAmount,
          orders: [],
          paymentLinks: [],
        });
      }
      if (url.includes('/api/hospital-payments/qrs') && !url.includes('/reconcile') && method === 'POST') {
        return jsonResponse({
          localOrderId: 'qr-rx-205',
          mode: 'Test',
          amount: 600,
          status: 'QrIssued',
          action: 'custom',
          data: { url: null, payload: { qrcode: 'iVBORw0KGgoAAAANSUhEUg==' } },
        });
      }
      if (url.includes('/api/hospital-payments/qrs/orders/qr-rx-205/reconcile') && method === 'POST') {
        billState = {
          ...billState,
          paidAmount: 600,
          outstandingAmount: 0,
          status: 'Paid',
          paymentMode: 'Cashfree',
        };
        return jsonResponse({
          localOrderId: 'qr-rx-205',
          status: 'Paid',
          paymentConfirmed: true,
        });
      }
      if (url.includes('/api/InvoiceSettings') || url.includes('/api/Billing/payment-instructions')) {
        return jsonResponse({}, 403);
      }
      return jsonResponse([]);
    });

    render(
      <ToastProvider>
        <PharmacyBilling />
      </ToastProvider>
    );

    expect(await screen.findByText(/Cashfree \(Test · UPI QR \/ Card \/ Link\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Cashfree Test active/i)).toBeInTheDocument();
    const payCashfreeBtn = await screen.findByRole('button', { name: /Pay with Cashfree/i });
    fireEvent.click(payCashfreeBtn);

    const dialog = await screen.findByRole('dialog', { name: /Invoice payment/i });
    expect(within(dialog).getByText('BILL-205')).toBeInTheDocument();

    const generateQrBtn = within(dialog).getByRole('button', { name: 'Generate UPI QR' });
    await waitFor(() => expect(generateQrBtn).toBeEnabled());
    fireEvent.click(generateQrBtn);
    expect(await within(dialog).findByAltText(/Cashfree UPI QR/i)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Refresh payment status/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Invoice payment/i })).not.toBeInTheDocument();
    });
    expect(await screen.findByText(/payment completed via Cashfree/i)).toBeInTheDocument();
  });

  test('opens Cashfree checkout automatically after verifying dispensing & generating a Pharmacy bill', async () => {
    let createdBill = null;

    global.fetch = jest.fn(async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      const method = (init.method || 'GET').toUpperCase();

      if (url.includes('/api/hospital-payments/gateway-status')) {
        return jsonResponse({ enabled: true, mode: 'Test', paymentLinksEnabled: true });
      }
      if (url.includes('/api/Billing/pharmacy') && method === 'GET') {
        return jsonResponse(createdBill ? [createdBill] : []);
      }
      if (url.includes('/api/Billing/appointments') && !url.includes('/prescription') && !url.includes('/dispensed-medicines')) {
        return jsonResponse([
          { appointmentId: 30, patientId: 18, patientName: 'Karthik', doctorName: 'Dr. Nair', branchId: 1 },
        ]);
      }
      if (url.includes('/api/pharmacy/medicines')) {
        return jsonResponse([
          { id: 77, name: 'Paracetamol 650mg', sellingPrice: 25, gstPercentage: 0, quantity: 50 },
        ]);
      }
      if (url.includes('/api/Billing/appointments/30/prescription')) {
        return jsonResponse({
          prescriptionId: 90,
          patientId: 18,
          medicines: [
            { prescriptionItemId: 501, medicineId: 77, medicineName: 'Paracetamol 650mg', prescribedQuantity: 4, sellingPrice: 25, gstPercentage: 0 },
          ],
        });
      }
      if (url.includes('/api/Billing/appointments/30/dispensed-medicines')) {
        return jsonResponse({
          appointmentId: 30,
          dispensedMedicines: [
            { prescriptionItemId: 501, medicineId: 77, medicineName: 'Paracetamol 650mg', dispensedQuantity: 4, unitPrice: 25, totalAmount: 100 },
          ],
        });
      }
      if (url.includes('/api/pharmacy/prescriptions/90/dispense')) {
        return jsonResponse({ ok: true });
      }
      if (url.includes('/api/Billing/pharmacy') && method === 'POST') {
        createdBill = {
          id: 309,
          billingId: 309,
          invoiceNumber: 'BILL-309',
          appointmentId: 30,
          patientId: 18,
          patientName: 'Karthik',
          billingType: 'Pharmacy',
          totalAmount: 100,
          paidAmount: 0,
          outstandingAmount: 100,
          status: 'Pending',
          medicines: [
            { prescriptionItemId: 501, medicineId: 77, medicineName: 'Paracetamol 650mg', dispensedQuantity: 4, unitPrice: 25, totalAmount: 100 },
          ],
        };
        return jsonResponse(createdBill);
      }
      if (url.includes('/api/Billing/309')) {
        return jsonResponse(createdBill);
      }
      if (url.includes('/api/hospital-payments/bills/309/orders')) {
        return jsonResponse({
          billingId: 309,
          outstandingAmount: 100,
          reservedAmount: 0,
          availableAmount: 100,
          orders: [],
          paymentLinks: [],
        });
      }
      if (url.includes('/api/InvoiceSettings') || url.includes('/api/Billing/payment-instructions')) {
        return jsonResponse({}, 403);
      }
      return jsonResponse([]);
    });

    render(
      <ToastProvider>
        <PharmacyBilling />
      </ToastProvider>
    );

    const apptSelect = await screen.findByLabelText(/Patient \/ Appointment/i);
    await waitFor(() => expect(screen.getByRole('option', { name: /Karthik/i })).toBeInTheDocument());
    fireEvent.change(apptSelect, { target: { value: '30' } });

    await waitFor(() => expect(screen.getByText('Paracetamol 650mg')).toBeInTheDocument());
    const generateBtn = screen.getByRole('button', { name: /Verify Dispensing & Generate Bill/i });
    await waitFor(() => expect(generateBtn).toBeEnabled());
    fireEvent.click(generateBtn);

    const dialog = await screen.findByRole('dialog', { name: /Invoice payment/i });
    expect(within(dialog).getByText('BILL-309')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(dialog).getByText(/Pay Full \(₹100\.00\)/i)).toBeInTheDocument();
    });
  });

  test('supports split Cash partial payment followed by Cashfree balance payment and history verification in Pharmacy Billing', async () => {
    let billState = {
      id: 410,
      billingId: 410,
      invoiceNumber: 'BILL-410',
      appointmentId: 45,
      patientId: 22,
      patientName: 'Radha',
      billingType: 'Pharmacy',
      totalAmount: 600,
      paidAmount: 0,
      outstandingAmount: 600,
      status: 'Pending',
      paymentMode: 'Cashfree',
      createdAt: '2026-12-14T06:00:00Z',
    };
    const payments = [];

    global.fetch = jest.fn(async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      const method = (init.method || 'GET').toUpperCase();

      if (url.includes('/api/hospital-payments/gateway-status')) {
        return jsonResponse({ enabled: true, mode: 'Test', paymentLinksEnabled: true });
      }
      if (url.includes('/api/Billing/pharmacy') && method === 'GET') {
        return jsonResponse([billState]);
      }
      if (url.includes('/api/Billing/appointments') && !url.includes('/dispensed-medicines')) {
        return jsonResponse([]);
      }
      if (url.includes('/api/pharmacy/medicines')) {
        return jsonResponse([]);
      }
      if (url.includes('/api/Billing/appointments/45/dispensed-medicines')) {
        return jsonResponse({
          appointmentId: 45,
          dispensedMedicines: [{ prescriptionItemId: 601, medicineName: 'Cefixime 200mg', dispensedQuantity: 6, unitPrice: 100, lineTotal: 600 }],
        });
      }
      if (url.includes('/api/Billing/410/payments') && method === 'GET') {
        return jsonResponse({ billId: 410, payments });
      }
      if (url.includes('/api/Billing/410/payment') && method === 'PATCH') {
        const body = JSON.parse(init.body);
        billState = { ...billState, paidAmount: 200, outstandingAmount: 400, status: 'PartiallyPaid', paymentMode: 'Cash' };
        payments.unshift({ id: 701, billingId: 410, amount: 200, paymentMethod: 'Cash', referenceNumber: body.referenceNumber, status: 'Paid', createdAt: '2026-12-14T09:05:07.4589519' });
        return jsonResponse({ billId: 410, amount: 200, totalAmount: 600, paidAmount: 200, outstandingAmount: 400, status: 'PartiallyPaid', paymentMode: 'Cash', referenceNumber: body.referenceNumber });
      }
      if (url.includes('/api/Billing/410') && method === 'GET') {
        return jsonResponse(billState);
      }
      if (url.includes('/api/hospital-payments/bills/410/orders')) {
        return jsonResponse({ billingId: 410, outstandingAmount: billState.outstandingAmount, reservedAmount: 0, availableAmount: billState.outstandingAmount, orders: [], paymentLinks: [] });
      }
      if (url.includes('/api/hospital-payments/qrs') && !url.includes('/reconcile') && method === 'POST') {
        return jsonResponse({ localOrderId: 'qr-rx-410', mode: 'Test', amount: 400, status: 'QrIssued', action: 'custom', data: { url: null, payload: { qrcode: 'iVBORw0KGgoAAAANSUhEUg==' } } });
      }
      if (url.includes('/api/hospital-payments/qrs/orders/qr-rx-410/reconcile') && method === 'POST') {
        billState = { ...billState, paidAmount: 600, outstandingAmount: 0, status: 'Paid', paymentMode: 'Mixed' };
        payments.unshift({ id: 702, billingId: 410, amount: 400, paymentMethod: 'Cashfree', referenceNumber: 'CF-RX-400', status: 'Paid', createdAt: '2026-12-14T06:12:00Z' });
        return jsonResponse({ localOrderId: 'qr-rx-410', status: 'Paid', paymentConfirmed: true });
      }
      if (url.includes('/api/InvoiceSettings') || url.includes('/api/Billing/payment-instructions')) {
        return jsonResponse({}, 403);
      }
      return jsonResponse([]);
    });

    render(
      <ToastProvider>
        <PharmacyBilling />
      </ToastProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Record payment/i }));
    const manualDialog = await screen.findByRole('dialog', { name: /Record manual payment/i });
    const amountInput = within(manualDialog).getByLabelText('Amount received');
    await waitFor(() => expect(amountInput).toHaveValue(600));
    fireEvent.change(amountInput, { target: { value: '200' } });
    fireEvent.change(within(manualDialog).getByLabelText('Payment notes (optional)'), { target: { value: 'Counter cash 200' } });
    fireEvent.click(within(manualDialog).getByRole('button', { name: 'Record payment' }));

    const partialBadges = await screen.findAllByText('Partially Paid');
    expect(partialBadges.length).toBeGreaterThanOrEqual(1);
    partialBadges.forEach((badge) => expect(badge).toHaveClass('is-partial'));
    expect(screen.getByText(/Paid:\s*₹200\.00/i)).toBeInTheDocument();
    expect(screen.getByText(/Due:\s*₹400\.00/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Pay Balance \(Cashfree\)/i }));
    const checkoutDialog = await screen.findByRole('dialog', { name: /Invoice payment/i });
    await waitFor(() => expect(within(checkoutDialog).getByLabelText('Amount to pay')).toHaveValue(400));
    fireEvent.click(within(checkoutDialog).getByRole('button', { name: 'Generate UPI QR' }));
    expect(await within(checkoutDialog).findByAltText(/Cashfree UPI QR/i)).toBeInTheDocument();
    fireEvent.click(within(checkoutDialog).getByRole('button', { name: /Refresh payment status/i }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Invoice payment/i })).not.toBeInTheDocument());
    expect(await screen.findByText(/payment completed via Cashfree/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Payment history/i }));
    expect(await screen.findByText('Counter cash 200')).toBeInTheDocument();
    expect(screen.getByText('CF-RX-400')).toBeInTheDocument();
    expect(screen.getByText('14/12/2026, 02:35:07 PM IST')).toBeInTheDocument();
  });

  test('shows dynamic Record payment and Pay with Cashfree card for an existing appointment invoice (BILL-4019) and updates dynamically after partial Cash collection', async () => {
    let existingBill = {
      id: 4019,
      billingId: 4019,
      invoiceNumber: 'BILL-4019',
      appointmentId: 3017,
      patientId: 2017,
      patientName: 'Haripriya',
      billingType: 'Pharmacy',
      totalAmount: 234.53,
      paidAmount: 0,
      outstandingAmount: 234.53,
      status: 'Pending',
      paymentMode: 'Cashfree',
      createdAt: '2026-12-14T07:32:42Z',
    };

    global.fetch = jest.fn(async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      const method = (init.method || 'GET').toUpperCase();

      if (url.includes('/api/hospital-payments/gateway-status')) {
        return jsonResponse({ enabled: true, mode: 'Test', paymentLinksEnabled: true });
      }
      if (url.includes('/api/Billing/pharmacy') && method === 'GET') {
        return jsonResponse([existingBill]);
      }
      if (url.includes('/api/Billing/appointments') && !url.includes('/prescription') && !url.includes('/dispensed-medicines')) {
        return jsonResponse([{ appointmentId: 3017, patientId: 2017, patientName: 'Haripriya', doctorName: 'Doctor', branchId: 1 }]);
      }
      if (url.includes('/api/pharmacy/medicines')) {
        return jsonResponse([{ id: 77, name: 'Amoxicillin', sellingPrice: 46.906, gstPercentage: 5, quantity: 50 }]);
      }
      if (url.includes('/api/Billing/appointments/3017/prescription')) {
        return jsonResponse({
          prescriptionId: 190,
          patientId: 2017,
          medicines: [{ prescriptionItemId: 801, medicineId: 77, medicineName: 'Amoxicillin', prescribedQuantity: 5, sellingPrice: 46.906, gstPercentage: 5 }],
        });
      }
      if (url.includes('/api/Billing/appointments/3017/dispensed-medicines')) {
        return jsonResponse({
          appointmentId: 3017,
          dispensedMedicines: [{ prescriptionItemId: 801, medicineId: 77, medicineName: 'Amoxicillin', dispensedQuantity: 5, unitPrice: 46.906, lineTotal: 234.53 }],
        });
      }
      if (url.includes('/api/Billing/4019/payment') && method === 'PATCH') {
        const body = JSON.parse(init.body);
        existingBill = { ...existingBill, paidAmount: body.amount, outstandingAmount: Number((234.53 - body.amount).toFixed(2)), status: 'PartiallyPaid', paymentMode: 'Cash' };
        return jsonResponse({ ...existingBill, billId: 4019, amount: body.amount });
      }
      if (url.includes('/api/Billing/4019') && method === 'GET') {
        return jsonResponse(existingBill);
      }
      if (url.includes('/api/hospital-payments/bills/4019/orders')) {
        return jsonResponse({ billingId: 4019, outstandingAmount: existingBill.outstandingAmount, reservedAmount: 0, availableAmount: existingBill.outstandingAmount, orders: [], paymentLinks: [] });
      }
      if (url.includes('/api/InvoiceSettings') || url.includes('/api/Billing/payment-instructions')) {
        return jsonResponse({}, 403);
      }
      return jsonResponse([]);
    });

    render(
      <ToastProvider>
        <PharmacyBilling />
      </ToastProvider>
    );

    const apptSelect = await screen.findByLabelText(/Patient \/ Appointment/i);
    await waitFor(() => expect(screen.getByRole('option', { name: /Haripriya/i })).toBeInTheDocument());
    fireEvent.change(apptSelect, { target: { value: '3017' } });

    const actionCard = await screen.findByRole('region', { name: /Payment actions for BILL-4019/i });
    expect(within(actionCard).getByText(/Haripriya — BILL-4019/i)).toBeInTheDocument();
    expect(within(actionCard).getByRole('button', { name: /Record payment/i })).toBeInTheDocument();
    expect(within(actionCard).getByRole('button', { name: /Pay with Cashfree/i })).toBeInTheDocument();
    expect(within(actionCard).getByRole('button', { name: /View Bill/i })).toBeInTheDocument();
    expect(within(actionCard).getByRole('button', { name: /Print Bill/i })).toBeInTheDocument();
    expect(within(actionCard).getByRole('button', { name: /Payment history/i })).toBeInTheDocument();

    fireEvent.click(within(actionCard).getByRole('button', { name: /Record payment/i }));
    const manualDialog = await screen.findByRole('dialog', { name: /Record manual payment/i });
    const amountInput = within(manualDialog).getByLabelText('Amount received');
    await waitFor(() => expect(amountInput).toHaveValue(234.53));
    fireEvent.change(amountInput, { target: { value: '100' } });
    fireEvent.click(within(manualDialog).getByRole('button', { name: 'Record payment' }));

    await waitFor(() => expect(within(actionCard).getByText('Partially Paid')).toBeInTheDocument());
    expect(within(actionCard).getByText(/Paid:\s*₹100\.00/i)).toBeInTheDocument();
    expect(within(actionCard).getByText(/Due:\s*₹134\.53/i)).toBeInTheDocument();
    expect(within(actionCard).getByRole('button', { name: /Pay Balance \(Cashfree\)/i })).toBeInTheDocument();
  });

  test('opens ManualPaymentModal automatically when creating a Pharmacy bill with Cash even if catalogue GST differs from saved zero-GST total', async () => {
    let createdBill = null;

    global.fetch = jest.fn(async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      const method = (init.method || 'GET').toUpperCase();

      if (url.includes('/api/hospital-payments/gateway-status')) {
        return jsonResponse({ enabled: true, mode: 'Test', paymentLinksEnabled: true });
      }
      if (url.includes('/api/Billing/pharmacy') && method === 'GET') {
        return jsonResponse(createdBill ? [createdBill] : []);
      }
      if (url.includes('/api/Billing/appointments') && !url.includes('/prescription') && !url.includes('/dispensed-medicines')) {
        return jsonResponse([{ appointmentId: 40, patientId: 25, patientName: 'Divya', doctorName: 'Dr. Rao', branchId: 1 }]);
      }
      if (url.includes('/api/pharmacy/medicines')) {
        return jsonResponse([{ id: 88, name: 'Cetirizine 10mg', sellingPrice: 50, gstPercentage: 12, quantity: 30 }]);
      }
      if (url.includes('/api/Billing/appointments/40/prescription')) {
        return jsonResponse({
          prescriptionId: 95,
          patientId: 25,
          medicines: [{ prescriptionItemId: 505, medicineId: 88, medicineName: 'Cetirizine 10mg', prescribedQuantity: 4, sellingPrice: 50, gstPercentage: 12 }],
        });
      }
      if (url.includes('/api/Billing/appointments/40/dispensed-medicines')) {
        return jsonResponse({
          appointmentId: 40,
          dispensedMedicines: [{ prescriptionItemId: 505, medicineId: 88, medicineName: 'Cetirizine 10mg', dispensedQuantity: 4, unitPrice: 50, totalAmount: 200 }],
        });
      }
      if (url.includes('/api/pharmacy/prescriptions/95/dispense')) {
        return jsonResponse({ ok: true });
      }
      if (url.includes('/api/Billing/pharmacy') && method === 'POST') {
        createdBill = {
          id: 411,
          billingId: 411,
          invoiceNumber: 'BILL-411',
          appointmentId: 40,
          patientId: 25,
          patientName: 'Divya',
          billingType: 'Pharmacy',
          totalAmount: 200,
          paidAmount: 0,
          outstandingAmount: 200,
          status: 'Pending',
          paymentMode: 'Cash',
          medicines: [{ prescriptionItemId: 505, medicineId: 88, medicineName: 'Cetirizine 10mg', dispensedQuantity: 4, unitPrice: 50, totalAmount: 200 }],
        };
        return jsonResponse(createdBill);
      }
      if (url.includes('/api/Billing/411')) {
        return jsonResponse(createdBill);
      }
      if (url.includes('/api/hospital-payments/bills/411/orders')) {
        return jsonResponse({ billingId: 411, outstandingAmount: 200, reservedAmount: 0, availableAmount: 200, orders: [], paymentLinks: [] });
      }
      if (url.includes('/api/InvoiceSettings') || url.includes('/api/Billing/payment-instructions')) {
        return jsonResponse({}, 403);
      }
      return jsonResponse([]);
    });

    render(
      <ToastProvider>
        <PharmacyBilling />
      </ToastProvider>
    );

    const apptSelect = await screen.findByLabelText(/Patient \/ Appointment/i);
    await waitFor(() => expect(screen.getByRole('option', { name: /Divya/i })).toBeInTheDocument());
    fireEvent.change(apptSelect, { target: { value: '40' } });

    await waitFor(() => expect(screen.getByText('Cetirizine 10mg')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/Payment method/i), { target: { value: 'Cash' } });

    const generateBtn = screen.getByRole('button', { name: /Verify Dispensing & Generate Bill/i });
    await waitFor(() => expect(generateBtn).toBeEnabled());
    fireEvent.click(generateBtn);

    const manualDialog = await screen.findByRole('dialog', { name: /Record manual payment/i });
    expect(within(manualDialog).getByText(/BILL-411 — Divya/i)).toBeInTheDocument();
    await waitFor(() => expect(within(manualDialog).getByLabelText('Amount received')).toHaveValue(200));
  });
});
