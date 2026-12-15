using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AuthDemo.Migrations
{
    /// <inheritdoc />
    public partial class AllowSandboxPatientAppointmentMerchantNull : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_PatientAppointmentPayment_CashfreeContext",
                table: "PatientAppointmentPayments");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PatientAppointmentPayment_CashfreeContext",
                table: "PatientAppointmentPayments",
                sql: "[Provider] IS NULL OR [Provider] <> 'Cashfree' OR ([CashfreeCredentialId] IS NOT NULL AND [CashfreeCredentialId] > 0 AND [HospitalId] > 0 AND [PatientId] > 0 AND [AppointmentId] > 0 AND [BranchId] IS NOT NULL AND [BranchId] > 0 AND [BillingId] IS NOT NULL AND [BillingId] > 0 AND [Mode] IN ('Test', 'Live') AND [Currency] = 'INR' AND [Amount] > 0 AND ([Mode] = 'Test' OR ([ProviderMerchantAccountId] IS NOT NULL AND LEN([ProviderMerchantAccountId]) > 0)) AND [RazorpayCredentialId] IS NULL AND [RazorpayOrderId] IS NULL AND [RazorpayPaymentId] IS NULL)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_PatientAppointmentPayment_CashfreeContext",
                table: "PatientAppointmentPayments");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PatientAppointmentPayment_CashfreeContext",
                table: "PatientAppointmentPayments",
                sql: "[Provider] IS NULL OR [Provider] <> 'Cashfree' OR ([CashfreeCredentialId] IS NOT NULL AND [CashfreeCredentialId] > 0 AND [HospitalId] > 0 AND [PatientId] > 0 AND [AppointmentId] > 0 AND [BranchId] IS NOT NULL AND [BranchId] > 0 AND [BillingId] IS NOT NULL AND [BillingId] > 0 AND [Mode] IN ('Test', 'Live') AND [Currency] = 'INR' AND [Amount] > 0 AND [ProviderMerchantAccountId] IS NOT NULL AND LEN([ProviderMerchantAccountId]) > 0 AND [RazorpayCredentialId] IS NULL AND [RazorpayOrderId] IS NULL AND [RazorpayPaymentId] IS NULL)");
        }
    }
}
