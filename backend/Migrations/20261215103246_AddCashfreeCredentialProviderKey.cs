using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AuthDemo.Migrations
{
    /// <inheritdoc />
    public partial class AddCashfreeCredentialProviderKey : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "UX_CashfreeCredentials_CmsActive",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.DropIndex(
                name: "UX_CashfreeCredentials_CmsVersion",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.DropIndex(
                name: "UX_CashfreeCredentials_HospitalActive",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.DropIndex(
                name: "UX_CashfreeCredentials_HospitalVersion",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.AddColumn<string>(
                name: "Provider",
                table: "CashfreeMerchantCredentials",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "Cashfree");

            migrationBuilder.CreateIndex(
                name: "UX_CashfreeCredentials_CmsActive",
                table: "CashfreeMerchantCredentials",
                columns: new[] { "MerchantType", "Provider", "Mode" },
                unique: true,
                filter: "[MerchantType] = 'CMS' AND [IsActive] = 1");

            migrationBuilder.CreateIndex(
                name: "UX_CashfreeCredentials_CmsVersion",
                table: "CashfreeMerchantCredentials",
                columns: new[] { "MerchantType", "Provider", "Mode", "Version" },
                unique: true,
                filter: "[MerchantType] = 'CMS'");

            migrationBuilder.CreateIndex(
                name: "UX_CashfreeCredentials_HospitalActive",
                table: "CashfreeMerchantCredentials",
                columns: new[] { "HospitalId", "Provider", "Mode" },
                unique: true,
                filter: "[MerchantType] = 'Hospital' AND [IsActive] = 1");

            migrationBuilder.CreateIndex(
                name: "UX_CashfreeCredentials_HospitalVersion",
                table: "CashfreeMerchantCredentials",
                columns: new[] { "HospitalId", "Provider", "Mode", "Version" },
                unique: true,
                filter: "[MerchantType] = 'Hospital'");

            migrationBuilder.AddCheckConstraint(
                name: "CK_CashfreeCredentials_Provider",
                table: "CashfreeMerchantCredentials",
                sql: "[Provider] = 'Cashfree'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "UX_CashfreeCredentials_CmsActive",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.DropIndex(
                name: "UX_CashfreeCredentials_CmsVersion",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.DropIndex(
                name: "UX_CashfreeCredentials_HospitalActive",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.DropIndex(
                name: "UX_CashfreeCredentials_HospitalVersion",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.DropCheckConstraint(
                name: "CK_CashfreeCredentials_Provider",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.DropColumn(
                name: "Provider",
                table: "CashfreeMerchantCredentials");

            migrationBuilder.CreateIndex(
                name: "UX_CashfreeCredentials_CmsActive",
                table: "CashfreeMerchantCredentials",
                columns: new[] { "MerchantType", "Mode" },
                unique: true,
                filter: "[MerchantType] = 'CMS' AND [IsActive] = 1");

            migrationBuilder.CreateIndex(
                name: "UX_CashfreeCredentials_CmsVersion",
                table: "CashfreeMerchantCredentials",
                columns: new[] { "MerchantType", "Mode", "Version" },
                unique: true,
                filter: "[MerchantType] = 'CMS'");

            migrationBuilder.CreateIndex(
                name: "UX_CashfreeCredentials_HospitalActive",
                table: "CashfreeMerchantCredentials",
                columns: new[] { "HospitalId", "Mode" },
                unique: true,
                filter: "[MerchantType] = 'Hospital' AND [IsActive] = 1");

            migrationBuilder.CreateIndex(
                name: "UX_CashfreeCredentials_HospitalVersion",
                table: "CashfreeMerchantCredentials",
                columns: new[] { "HospitalId", "Mode", "Version" },
                unique: true,
                filter: "[MerchantType] = 'Hospital'");
        }
    }
}
