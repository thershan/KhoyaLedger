using KhoyaLedger.Data;
using KhoyaLedger.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace KhoyaLedger.Services;

public static class SeedData
{
    public static async Task InitializeAsync(IServiceProvider services)
    {
        var roleManager = services.GetRequiredService<RoleManager<IdentityRole>>();
        var userManager = services.GetRequiredService<UserManager<ApplicationUser>>();
        var db = services.GetRequiredService<ApplicationDbContext>();

        // Create roles
        foreach (var role in new[] { "Owner", "Collector" })
        {
            if (!await roleManager.RoleExistsAsync(role))
                await roleManager.CreateAsync(new IdentityRole(role));
        }

        // Create owner user
        var ownerEmail = "owner@khoya";
        var ownerUser = await userManager.FindByNameAsync(ownerEmail);
        if (ownerUser == null)
        {
            ownerUser = new ApplicationUser
            {
                UserName = ownerEmail,
                Email = ownerEmail,
                DisplayName = "मालक (Owner)",
                IsActive = true,
                EmailConfirmed = true
            };
            var result = await userManager.CreateAsync(ownerUser, "Owner@123");
            if (result.Succeeded)
                await userManager.AddToRoleAsync(ownerUser, "Owner");
        }

        // Create default collector user
        var collectorEmail = "collector@khoya";
        var collectorUser = await userManager.FindByNameAsync(collectorEmail);
        if (collectorUser == null)
        {
            collectorUser = new ApplicationUser
            {
                UserName = collectorEmail,
                Email = collectorEmail,
                DisplayName = "संकलक (Collector)",
                IsActive = true,
                EmailConfirmed = true
            };
            var result = await userManager.CreateAsync(collectorUser, "Collector@123");
            if (result.Succeeded)
                await userManager.AddToRoleAsync(collectorUser, "Collector");
        }

        // Demo farmer
        if (!await db.Farmers.AnyAsync(f => f.FarmerCode == "F001"))
        {
            db.Farmers.Add(new Farmer
            {
                FarmerCode = "F001",
                Name = "राम पाटील",
                Village = "Shirpur",
                Mobile = "9999999999",
                MilkType = MilkType.Buffalo,
                IsActive = true,
                AdvanceBalance = 0m,
                MilkPayable = 0m,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });
        }

        // Seed default fat-based rate slabs for Buffalo and Cow if none exist
        if (!await db.MilkRateSlabs.AnyAsync(s => !s.IsFlat))
        {
            var effFrom = new DateTime(2024, 1, 1, 0, 0, 0, DateTimeKind.Utc);
            var creatorId = ownerUser?.Id ?? string.Empty;
            db.MilkRateSlabs.AddRange(
                // Buffalo fat slabs
                new MilkRateSlab { MilkType = MilkType.Buffalo, IsFlat = false, MinFat = 0m, MaxFat = 4.99m, Rate = 38m, EffectiveFrom = effFrom, CreatedByUserId = creatorId },
                new MilkRateSlab { MilkType = MilkType.Buffalo, IsFlat = false, MinFat = 5.0m, MaxFat = 5.99m, Rate = 44m, EffectiveFrom = effFrom, CreatedByUserId = creatorId },
                new MilkRateSlab { MilkType = MilkType.Buffalo, IsFlat = false, MinFat = 6.0m, MaxFat = 6.99m, Rate = 52m, EffectiveFrom = effFrom, CreatedByUserId = creatorId },
                new MilkRateSlab { MilkType = MilkType.Buffalo, IsFlat = false, MinFat = 7.0m, MaxFat = 7.99m, Rate = 60m, EffectiveFrom = effFrom, CreatedByUserId = creatorId },
                new MilkRateSlab { MilkType = MilkType.Buffalo, IsFlat = false, MinFat = 8.0m, MaxFat = 15.0m, Rate = 68m, EffectiveFrom = effFrom, CreatedByUserId = creatorId },
                // Cow fat slabs
                new MilkRateSlab { MilkType = MilkType.Cow, IsFlat = false, MinFat = 0m, MaxFat = 3.49m, Rate = 28m, EffectiveFrom = effFrom, CreatedByUserId = creatorId },
                new MilkRateSlab { MilkType = MilkType.Cow, IsFlat = false, MinFat = 3.5m, MaxFat = 4.49m, Rate = 34m, EffectiveFrom = effFrom, CreatedByUserId = creatorId },
                new MilkRateSlab { MilkType = MilkType.Cow, IsFlat = false, MinFat = 4.5m, MaxFat = 5.49m, Rate = 40m, EffectiveFrom = effFrom, CreatedByUserId = creatorId },
                new MilkRateSlab { MilkType = MilkType.Cow, IsFlat = false, MinFat = 5.5m, MaxFat = 15.0m, Rate = 46m, EffectiveFrom = effFrom, CreatedByUserId = creatorId }
            );
        }

        // Demo customer
        if (!await db.Customers.AnyAsync(c => c.Name == "रमेश व्यापारी"))
        {
            db.Customers.Add(new Customer
            {
                Name = "रमेश व्यापारी",
                Mobile = "8888888888",
                Address = "Main Market, Shirpur",
                IsActive = true,
                OpeningReceivable = 0m,
                CreatedAt = DateTimeOffset.UtcNow
            });
        }

        await db.SaveChangesAsync();
    }
}
