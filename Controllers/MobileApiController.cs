using KhoyaLedger.Data;
using KhoyaLedger.Models;
using KhoyaLedger.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace KhoyaLedger.Controllers;

[ApiController]
[Route("api/mobile")]
public class MobileApiController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly IMilkRateService _rateService;
    private readonly ISettlementService _settlementService;
    private readonly IStockService _stockService;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly MobileTokenService _tokenService;

    public MobileApiController(
        ApplicationDbContext db,
        IMilkRateService rateService,
        ISettlementService settlementService,
        IStockService stockService,
        UserManager<ApplicationUser> userManager,
        MobileTokenService tokenService)
    {
        _db = db;
        _rateService = rateService;
        _settlementService = settlementService;
        _stockService = stockService;
        _userManager = userManager;
        _tokenService = tokenService;
    }

    private MobileUserClaims CurrentUser =>
        (MobileUserClaims)HttpContext.Items["MobileUser"]!;

    [HttpGet("ping")]
    public IActionResult Ping() => Ok(new { status = "online", timestamp = DateTime.UtcNow });

    // ==================== AUTH & USERS ====================

    [HttpPost("auth/login")]
    public async Task<IActionResult> Login([FromBody] MobileLoginDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.UserName) || string.IsNullOrWhiteSpace(dto.Password))
            return BadRequest(new { message = "Username and password are required." });

        var user = await _userManager.FindByNameAsync(dto.UserName.Trim())
                   ?? await _userManager.FindByEmailAsync(dto.UserName.Trim());

        if (user == null || !user.IsActive)
            return Unauthorized(new { message = "Invalid username or password." });

        var valid = await _userManager.CheckPasswordAsync(user, dto.Password);
        if (!valid)
            return Unauthorized(new { message = "Invalid username or password." });

        var roles = await _userManager.GetRolesAsync(user);
        var role = roles.Contains("Owner") ? "Owner" : (roles.FirstOrDefault() ?? "Collector");

        var token = _tokenService.CreateToken(
            user.Id,
            user.UserName ?? dto.UserName,
            string.IsNullOrWhiteSpace(user.DisplayName) ? (user.UserName ?? "User") : user.DisplayName,
            role
        );

        return Ok(new
        {
            token,
            user = new
            {
                id = user.Id,
                userName = user.UserName,
                displayName = user.DisplayName,
                role
            }
        });
    }

    [MobileAuthorize]
    [HttpGet("auth/me")]
    public IActionResult Me()
    {
        var u = CurrentUser;
        return Ok(new { id = u.UserId, userName = u.UserName, displayName = u.DisplayName, role = u.Role });
    }

    [MobileAuthorize("Owner")]
    [HttpGet("auth/users")]
    public async Task<IActionResult> GetUsers()
    {
        var users = await _userManager.Users.OrderBy(u => u.UserName).ToListAsync();
        var result = new List<object>();
        foreach (var u in users)
        {
            var roles = await _userManager.GetRolesAsync(u);
            result.Add(new
            {
                u.Id,
                u.UserName,
                u.DisplayName,
                u.IsActive,
                role = roles.Contains("Owner") ? "Owner" : (roles.FirstOrDefault() ?? "Collector")
            });
        }
        return Ok(result);
    }

    [MobileAuthorize("Owner")]
    [HttpPost("auth/users")]
    public async Task<IActionResult> CreateUser([FromBody] CreateMobileUserDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.UserName) || string.IsNullOrWhiteSpace(dto.Password))
            return BadRequest(new { message = "Username and password are required." });

        var role = string.Equals(dto.Role, "Owner", StringComparison.OrdinalIgnoreCase) ? "Owner" : "Collector";
        var existing = await _userManager.FindByNameAsync(dto.UserName.Trim());
        if (existing != null)
            return BadRequest(new { message = $"User '{dto.UserName}' already exists." });

        var user = new ApplicationUser
        {
            UserName = dto.UserName.Trim(),
            Email = dto.UserName.Contains('@') ? dto.UserName.Trim() : $"{dto.UserName.Trim()}@khoya.local",
            DisplayName = string.IsNullOrWhiteSpace(dto.DisplayName) ? dto.UserName.Trim() : dto.DisplayName.Trim(),
            IsActive = true,
            EmailConfirmed = true
        };

        var res = await _userManager.CreateAsync(user, dto.Password);
        if (!res.Succeeded)
            return BadRequest(new { message = string.Join("; ", res.Errors.Select(e => e.Description)) });

        await _userManager.AddToRoleAsync(user, role);

        return Ok(new { user.Id, user.UserName, user.DisplayName, user.IsActive, role });
    }

    [MobileAuthorize("Owner")]
    [HttpDelete("auth/users/{id}")]
    public async Task<IActionResult> DeleteUser(string id)
    {
        if (CurrentUser.UserId == id)
            return BadRequest(new { message = "You cannot delete your own active account." });

        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound(new { message = "User not found." });

        user.IsActive = false;
        await _userManager.UpdateAsync(user);
        return Ok(new { message = "User deactivated." });
    }

    [MobileAuthorize]
    [HttpPost("auth/change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.CurrentPassword) || string.IsNullOrWhiteSpace(dto.NewPassword))
            return BadRequest(new { message = "Current and new password are required." });

        var user = await _userManager.FindByIdAsync(CurrentUser.UserId);
        if (user == null) return NotFound(new { message = "User not found." });

        var res = await _userManager.ChangePasswordAsync(user, dto.CurrentPassword, dto.NewPassword);
        if (!res.Succeeded)
            return BadRequest(new { message = string.Join("; ", res.Errors.Select(e => e.Description)) });

        return Ok(new { message = "Password changed successfully." });
    }

    [MobileAuthorize("Owner")]
    [HttpPost("auth/users/{id}/reset-password")]
    public async Task<IActionResult> ResetUserPassword(string id, [FromBody] ResetPasswordDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.NewPassword))
            return BadRequest(new { message = "New password is required." });

        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound(new { message = "User not found." });

        var token = await _userManager.GeneratePasswordResetTokenAsync(user);
        var res = await _userManager.ResetPasswordAsync(user, token, dto.NewPassword);
        if (!res.Succeeded)
            return BadRequest(new { message = string.Join("; ", res.Errors.Select(e => e.Description)) });

        return Ok(new { message = $"Password updated for {user.UserName}." });
    }

    // ==================== DASHBOARD (OWNER ONLY - P&L & FINANCIALS) ====================

    [MobileAuthorize("Owner")]
    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard()
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var todayCollections = await _db.MilkCollections
            .Where(c => c.CollectionDate == today)
            .ToListAsync();

        var morningLitres = todayCollections.Where(c => c.Shift == Shift.Morning).Sum(c => c.Litres);
        var eveningLitres = todayCollections.Where(c => c.Shift == Shift.Evening).Sum(c => c.Litres);
        var totalGross = todayCollections.Sum(c => c.GrossMilkValue);
        var pendingCollections = todayCollections.Count(c => c.Status == CollectionStatus.Pending);

        var activeFarmersList = await _db.Farmers.Where(f => f.IsActive).ToListAsync();
        var activeFarmers = activeFarmersList.Count;
        var totalAdvanceOutstanding = activeFarmersList.Sum(f => f.AdvanceBalance);
        var totalMilkPayable = activeFarmersList.Sum(f => f.MilkPayable);

        var khoyaStock = await _stockService.GetCurrentStockKgAsync();
        var totalReceivables = await _db.Sales.SumAsync(s => (decimal?)s.OutstandingAmount) ?? 0m;
        var totalSalesRevenue = await _db.Sales.SumAsync(s => (decimal?)s.TotalAmount) ?? 0m;
        var totalProductionCost = await _db.ProductionBatches.SumAsync(b => (decimal?)b.TotalCostRs) ?? 0m;
        var totalMilkSpend = await _db.MilkCollections.Where(c => c.Status == CollectionStatus.Posted).SumAsync(c => (decimal?)c.GrossMilkValue) ?? 0m;
        var estimatedNetProfit = Math.Round(totalSalesRevenue - totalMilkSpend - totalProductionCost, 2, MidpointRounding.AwayFromZero);

        var recentBatches = await _db.ProductionBatches
            .OrderByDescending(b => b.Id)
            .Take(3)
            .Select(b => new
            {
                b.Id,
                b.BatchNumber,
                b.BatchDate,
                b.MilkUsedLitres,
                b.KhoyaProducedKg,
                b.YieldPercent,
                b.CostPerKg,
                status = b.Status.ToString()
            })
            .ToListAsync();

        return Ok(new
        {
            date = today,
            morningLitres,
            eveningLitres,
            totalLitres = morningLitres + eveningLitres,
            totalGross,
            pendingCollections,
            activeFarmers,
            totalAdvanceOutstanding,
            totalMilkPayable,
            khoyaStock,
            totalReceivables,
            totalSalesRevenue,
            totalMilkSpend,
            totalProductionCost,
            estimatedNetProfit,
            recentBatches
        });
    }

    // ==================== FARMERS ====================

    [MobileAuthorize]
    [HttpGet("farmers")]
    public async Task<IActionResult> GetFarmers()
    {
        var isOwner = string.Equals(CurrentUser.Role, "Owner", StringComparison.OrdinalIgnoreCase);

        var farmers = await _db.Farmers
            .Where(f => f.IsActive)
            .OrderBy(f => f.FarmerCode)
            .Select(f => new
            {
                f.Id,
                f.FarmerCode,
                f.Name,
                f.Village,
                mobile = f.Mobile,
                milkType = f.MilkType.ToString(),
                advanceBalance = isOwner ? f.AdvanceBalance : 0m,
                milkPayable = isOwner ? f.MilkPayable : 0m
            })
            .ToListAsync();

        return Ok(farmers);
    }

    [MobileAuthorize("Owner")]
    [HttpPost("farmers")]
    public async Task<IActionResult> CreateFarmer([FromBody] CreateFarmerDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.FarmerCode) || string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Farmer code and name are required." });

        var code = dto.FarmerCode.Trim();
        var existing = await _db.Farmers.FirstOrDefaultAsync(f => f.FarmerCode == code);
        if (existing != null)
        {
            if (existing.IsActive)
                return BadRequest(new { message = $"Farmer code '{code}' already exists." });

            // Reactivate soft-deleted farmer with updated details
            if (!Enum.TryParse<MilkType>(dto.MilkType, true, out var reactivateMilkType))
                reactivateMilkType = MilkType.Buffalo;

            existing.Name = dto.Name.Trim();
            existing.Village = dto.Village?.Trim() ?? string.Empty;
            existing.Mobile = dto.Mobile?.Trim() ?? string.Empty;
            existing.MilkType = reactivateMilkType;
            existing.IsActive = true;
            existing.UpdatedAt = DateTimeOffset.UtcNow;
            await _db.SaveChangesAsync();

            return Ok(new
            {
                existing.Id,
                existing.FarmerCode,
                existing.Name,
                existing.Village,
                mobile = existing.Mobile,
                milkType = existing.MilkType.ToString(),
                existing.AdvanceBalance,
                existing.MilkPayable
            });
        }

        if (!Enum.TryParse<MilkType>(dto.MilkType, true, out var milkType))
            milkType = MilkType.Buffalo;

        var farmer = new Farmer
        {
            FarmerCode = dto.FarmerCode.Trim(),
            Name = dto.Name.Trim(),
            Village = dto.Village?.Trim() ?? string.Empty,
            Mobile = dto.Mobile?.Trim() ?? string.Empty,
            MilkType = milkType,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        _db.Farmers.Add(farmer);
        await _db.SaveChangesAsync();

        return Ok(new
        {
            farmer.Id,
            farmer.FarmerCode,
            farmer.Name,
            farmer.Village,
            mobile = farmer.Mobile,
            milkType = farmer.MilkType.ToString(),
            farmer.AdvanceBalance,
            farmer.MilkPayable
        });
    }

    [MobileAuthorize("Owner")]
    [HttpDelete("farmers/{id}")]
    public async Task<IActionResult> DeleteFarmer(int id)
    {
        var farmer = await _db.Farmers.FindAsync(id);
        if (farmer == null) return NotFound(new { message = "Farmer not found." });

        farmer.IsActive = false;
        farmer.UpdatedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync();
        return Ok(new { message = $"Farmer #{farmer.FarmerCode} removed." });
    }

    // ==================== MILK COLLECTION ====================

    [MobileAuthorize]
    [HttpGet("rate-preview")]
    public async Task<IActionResult> PreviewRate([FromQuery] string milkType, [FromQuery] decimal fat)
    {
        if (!Enum.TryParse<MilkType>(milkType, true, out var mType))
        {
            return BadRequest(new { message = "Invalid milk type. Must be Cow or Buffalo." });
        }

        var today = DateOnly.FromDateTime(DateTime.Today);
        var (slab, rate) = await _rateService.GetRateAsync(mType, fat, today);

        return Ok(new
        {
            rate,
            slabId = slab?.Id,
            isFlat = slab?.IsFlat ?? false,
            minFat = slab?.MinFat,
            maxFat = slab?.MaxFat
        });
    }

    [MobileAuthorize("Owner")]
    [HttpGet("rates")]
    public async Task<IActionResult> GetRates()
    {
        var slabs = await _db.MilkRateSlabs
            .OrderBy(s => s.MilkType)
            .ThenBy(s => s.IsFlat)
            .ThenBy(s => s.MinFat)
            .Select(s => new
            {
                s.Id,
                milkType = s.MilkType.ToString(),
                s.IsFlat,
                s.FlatRate,
                s.MinFat,
                s.MaxFat,
                s.Rate,
                s.EffectiveFrom
            })
            .ToListAsync();
        return Ok(slabs);
    }

    [MobileAuthorize("Owner")]
    [HttpPost("rates")]
    public async Task<IActionResult> CreateRate([FromBody] CreateRateSlabDto dto)
    {
        if (!Enum.TryParse<MilkType>(dto.MilkType, true, out var milkType))
            milkType = MilkType.Buffalo;

        var slab = new MilkRateSlab
        {
            MilkType = milkType,
            IsFlat = dto.IsFlat,
            FlatRate = dto.IsFlat ? dto.Rate : null,
            MinFat = dto.IsFlat ? null : dto.MinFat,
            MaxFat = dto.IsFlat ? null : dto.MaxFat,
            Rate = dto.IsFlat ? null : dto.Rate,
            EffectiveFrom = DateTime.UtcNow.Date,
            CreatedByUserId = CurrentUser.UserId
        };

        _db.MilkRateSlabs.Add(slab);
        await _db.SaveChangesAsync();
        return Ok(new { slab.Id });
    }

    [MobileAuthorize("Owner")]
    [HttpDelete("rates/{id}")]
    public async Task<IActionResult> DeleteRate(int id)
    {
        var slab = await _db.MilkRateSlabs.FindAsync(id);
        if (slab == null) return NotFound(new { message = "Rate slab not found." });
        _db.MilkRateSlabs.Remove(slab);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Rate slab deleted." });
    }

    [MobileAuthorize]
    [HttpPost("collections")]
    public async Task<IActionResult> SaveCollection([FromBody] MobileCollectionDto dto)
    {
        var farmer = await _db.Farmers.FindAsync(dto.FarmerId);
        if (farmer == null) return NotFound(new { message = "Farmer not found." });

        var isOwner = string.Equals(CurrentUser.Role, "Owner", StringComparison.OrdinalIgnoreCase);
        var autoPost = isOwner && dto.AutoPost;

        var date = dto.Date ?? DateOnly.FromDateTime(DateTime.Today);
        if (!Enum.TryParse<Shift>(dto.Shift, true, out var shift))
            shift = Shift.Morning;

        var (slab, rate) = await _rateService.GetRateAsync(farmer.MilkType, dto.Fat, date);
        var grossValue = _rateService.ComputeGrossValue(dto.Litres, rate);

        var todayCount = await _db.MilkCollections.CountAsync(c => c.CollectionDate == date);
        var receiptNumber = $"RC{date:yyyyMMdd}{(todayCount + 1):D4}";

        var collection = new MilkCollection
        {
            FarmerId = dto.FarmerId,
            CollectionDate = date,
            Shift = shift,
            Litres = dto.Litres,
            Fat = dto.Fat,
            SnfPercent = dto.Snf,
            AppliedRateId = slab?.Id,
            AppliedRate = rate,
            GrossMilkValue = grossValue,
            ReceiptNumber = receiptNumber,
            Status = autoPost ? CollectionStatus.Posted : CollectionStatus.Pending,
            PostedAt = autoPost ? DateTimeOffset.UtcNow : null,
            PostedByUserId = autoPost ? CurrentUser.UserId : null,
            CollectedByUserId = CurrentUser.UserId
        };

        _db.MilkCollections.Add(collection);

        if (autoPost)
        {
            farmer.MilkPayable = Math.Round(farmer.MilkPayable + grossValue, 2, MidpointRounding.AwayFromZero);
            farmer.UpdatedAt = DateTimeOffset.UtcNow;
        }

        await _db.SaveChangesAsync();

        return Ok(new
        {
            id = collection.Id,
            receiptNumber = collection.ReceiptNumber,
            grossValue = collection.GrossMilkValue,
            appliedRate = collection.AppliedRate,
            farmerName = farmer.Name,
            farmerCode = farmer.FarmerCode,
            litres = collection.Litres,
            fat = collection.Fat,
            shift = collection.Shift.ToString(),
            status = collection.Status.ToString()
        });
    }

    [MobileAuthorize("Owner")]
    [HttpPost("collections/{id}/post")]
    public async Task<IActionResult> PostCollection(int id)
    {
        var col = await _db.MilkCollections.Include(c => c.Farmer).FirstOrDefaultAsync(c => c.Id == id);
        if (col == null) return NotFound(new { message = "Collection not found." });
        if (col.Status == CollectionStatus.Posted) return Ok(new { message = "Already posted." });

        col.Status = CollectionStatus.Posted;
        col.PostedAt = DateTimeOffset.UtcNow;
        col.PostedByUserId = CurrentUser.UserId;
        if (col.Farmer != null)
        {
            col.Farmer.MilkPayable = Math.Round(col.Farmer.MilkPayable + col.GrossMilkValue, 2, MidpointRounding.AwayFromZero);
            col.Farmer.UpdatedAt = DateTimeOffset.UtcNow;
        }

        await _db.SaveChangesAsync();
        return Ok(new { id = col.Id, status = col.Status.ToString() });
    }

    [MobileAuthorize("Owner")]
    [HttpDelete("collections/{id}")]
    public async Task<IActionResult> DeleteCollection(int id)
    {
        var col = await _db.MilkCollections.Include(c => c.Farmer).FirstOrDefaultAsync(c => c.Id == id);
        if (col == null) return NotFound(new { message = "Collection not found." });

        var isSettled = await _db.SettlementCollections.AnyAsync(sc => sc.CollectionId == id);
        if (isSettled)
            return BadRequest(new { message = "Cannot delete: this collection is already included in a settlement." });

        if (col.Status == CollectionStatus.Posted && col.Farmer != null)
        {
            col.Farmer.MilkPayable = Math.Max(0m, Math.Round(col.Farmer.MilkPayable - col.GrossMilkValue, 2, MidpointRounding.AwayFromZero));
            col.Farmer.UpdatedAt = DateTimeOffset.UtcNow;
        }

        _db.MilkCollections.Remove(col);
        await _db.SaveChangesAsync();
        return Ok(new { message = $"Slip {col.ReceiptNumber} deleted." });
    }

    [MobileAuthorize]
    [HttpGet("collections/today")]
    public async Task<IActionResult> GetTodayCollections([FromQuery] string? shift)
    {
        var today = DateOnly.FromDateTime(DateTime.Today);
        var query = _db.MilkCollections
            .Include(c => c.Farmer)
            .Where(c => c.CollectionDate == today);

        if (!string.IsNullOrEmpty(shift) && Enum.TryParse<Shift>(shift, true, out var s))
            query = query.Where(c => c.Shift == s);

        var list = await query
            .OrderByDescending(c => c.Id)
            .Select(c => new
            {
                c.Id,
                c.ReceiptNumber,
                farmerCode = c.Farmer!.FarmerCode,
                farmerName = c.Farmer.Name,
                c.Litres,
                c.Fat,
                c.AppliedRate,
                grossValue = c.GrossMilkValue,
                shift = c.Shift.ToString(),
                status = c.Status.ToString()
            })
            .ToListAsync();

        return Ok(list);
    }

    // ==================== ADVANCES (OWNER ONLY) ====================

    [MobileAuthorize("Owner")]
    [HttpGet("advances")]
    public async Task<IActionResult> GetAdvances([FromQuery] int? farmerId)
    {
        var query = _db.Advances.Include(a => a.Farmer).AsQueryable();
        if (farmerId.HasValue) query = query.Where(a => a.FarmerId == farmerId.Value);

        var list = await query
            .OrderByDescending(a => a.Id)
            .Take(50)
            .Select(a => new
            {
                a.Id,
                a.FarmerId,
                farmerName = a.Farmer!.Name,
                farmerCode = a.Farmer.FarmerCode,
                a.TransactionDate,
                type = a.Type.ToString(),
                a.Amount,
                recoveryType = a.RecoveryType.ToString(),
                a.RecoveryValue,
                a.Notes
            })
            .ToListAsync();

        return Ok(list);
    }

    [MobileAuthorize("Owner")]
    [HttpPost("advances")]
    public async Task<IActionResult> CreateAdvance([FromBody] CreateAdvanceDto dto)
    {
        var farmer = await _db.Farmers.FindAsync(dto.FarmerId);
        if (farmer == null) return NotFound(new { message = "Farmer not found." });

        if (!Enum.TryParse<AdvanceType>(dto.Type, true, out var advType))
            advType = AdvanceType.Disbursement;

        if (!Enum.TryParse<RecoveryType>(dto.RecoveryType, true, out var recType))
            recType = RecoveryType.None;

        var advance = new Advance
        {
            FarmerId = dto.FarmerId,
            TransactionDate = DateOnly.FromDateTime(DateTime.Today),
            Type = advType,
            Amount = dto.Amount,
            RecoveryType = recType,
            RecoveryValue = dto.RecoveryValue,
            Notes = dto.Notes,
            PostedByUserId = CurrentUser.UserId,
            PostedAt = DateTimeOffset.UtcNow
        };

        _db.Advances.Add(advance);
        if (advType == AdvanceType.Disbursement)
            farmer.AdvanceBalance = Math.Round(farmer.AdvanceBalance + dto.Amount, 2, MidpointRounding.AwayFromZero);
        else if (advType == AdvanceType.DirectRepayment)
            farmer.AdvanceBalance = Math.Round(farmer.AdvanceBalance - dto.Amount, 2, MidpointRounding.AwayFromZero);

        farmer.UpdatedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync();

        return Ok(new
        {
            advance.Id,
            farmerBalance = farmer.AdvanceBalance
        });
    }

    [MobileAuthorize("Owner")]
    [HttpDelete("advances/{id}")]
    public async Task<IActionResult> DeleteAdvance(int id)
    {
        var adv = await _db.Advances.Include(a => a.Farmer).FirstOrDefaultAsync(a => a.Id == id);
        if (adv == null) return NotFound(new { message = "Advance entry not found." });

        if (adv.Farmer != null)
        {
            if (adv.Type == AdvanceType.Disbursement)
                adv.Farmer.AdvanceBalance = Math.Max(0m, Math.Round(adv.Farmer.AdvanceBalance - adv.Amount, 2, MidpointRounding.AwayFromZero));
            else if (adv.Type == AdvanceType.DirectRepayment)
                adv.Farmer.AdvanceBalance = Math.Round(adv.Farmer.AdvanceBalance + adv.Amount, 2, MidpointRounding.AwayFromZero);
            adv.Farmer.UpdatedAt = DateTimeOffset.UtcNow;
        }

        _db.Advances.Remove(adv);
        await _db.SaveChangesAsync();
        return Ok(new { message = "Advance entry deleted." });
    }

    // ==================== PRODUCTION & STOCK (OWNER ONLY) ====================

    [MobileAuthorize("Owner")]
    [HttpGet("batches")]
    public async Task<IActionResult> GetBatches()
    {
        var currentStock = await _stockService.GetCurrentStockKgAsync();
        var batches = await _db.ProductionBatches
            .OrderByDescending(b => b.Id)
            .Take(30)
            .Select(b => new
            {
                b.Id,
                b.BatchNumber,
                b.BatchDate,
                b.MilkUsedLitres,
                b.KhoyaProducedKg,
                b.YieldPercent,
                b.WoodCostRs,
                b.LabourCostRs,
                b.TransportCostRs,
                b.OtherCostRs,
                b.TotalCostRs,
                b.CostPerKg,
                status = b.Status.ToString()
            })
            .ToListAsync();

        return Ok(new { currentStock, batches });
    }

    [MobileAuthorize("Owner")]
    [HttpPost("batches")]
    public async Task<IActionResult> CreateAndPostBatch([FromBody] CreateBatchDto dto)
    {
        var date = dto.BatchDate ?? DateOnly.FromDateTime(DateTime.Today);
        var dayCount = await _db.ProductionBatches.CountAsync(b => b.BatchDate == date);
        var totalCost = Math.Round(dto.WoodCostRs + dto.LabourCostRs + dto.TransportCostRs + dto.OtherCostRs, 2, MidpointRounding.AwayFromZero);
        var costPerKg = dto.KhoyaProducedKg > 0 ? Math.Round(totalCost / dto.KhoyaProducedKg, 4, MidpointRounding.AwayFromZero) : 0m;
        var yieldPercent = dto.MilkUsedLitres > 0 ? Math.Round((dto.KhoyaProducedKg / dto.MilkUsedLitres) * 100m, 2, MidpointRounding.AwayFromZero) : 0m;

        var batch = new ProductionBatch
        {
            BatchNumber = $"B{date:yyyyMMdd}{(dayCount + 1):D3}",
            BatchDate = date,
            MilkUsedLitres = dto.MilkUsedLitres,
            KhoyaProducedKg = dto.KhoyaProducedKg,
            WoodCostRs = dto.WoodCostRs,
            LabourCostRs = dto.LabourCostRs,
            TransportCostRs = dto.TransportCostRs,
            OtherCostRs = dto.OtherCostRs,
            TotalCostRs = totalCost,
            CostPerKg = costPerKg,
            YieldPercent = yieldPercent,
            Status = BatchStatus.Posted,
            PostedAt = DateTimeOffset.UtcNow,
            PostedByUserId = CurrentUser.UserId
        };

        _db.ProductionBatches.Add(batch);
        await _db.SaveChangesAsync();

        await _stockService.PostProductionAsync(batch.Id, CurrentUser.UserId);
        var newStock = await _stockService.GetCurrentStockKgAsync();

        return Ok(new
        {
            batch.Id,
            batch.BatchNumber,
            batch.YieldPercent,
            batch.CostPerKg,
            currentStock = newStock
        });
    }

    [MobileAuthorize("Owner")]
    [HttpDelete("batches/{id}")]
    public async Task<IActionResult> DeleteBatch(int id)
    {
        var batch = await _db.ProductionBatches.FindAsync(id);
        if (batch == null) return NotFound(new { message = "Batch not found." });

        var hasSales = await _db.Sales.AnyAsync(s => s.BatchId == id);
        if (hasSales)
            return BadRequest(new { message = "Cannot delete: sales invoices are linked to this batch." });

        var movements = await _db.KhoyaStockMovements.Where(m => m.BatchId == id).ToListAsync();
        _db.KhoyaStockMovements.RemoveRange(movements);
        _db.ProductionBatches.Remove(batch);
        await _db.SaveChangesAsync();
        return Ok(new { message = $"Batch {batch.BatchNumber} deleted." });
    }

    // ==================== CUSTOMERS & SALES (OWNER ONLY) ====================

    [MobileAuthorize("Owner")]
    [HttpGet("customers")]
    public async Task<IActionResult> GetCustomers()
    {
        var customers = await _db.Customers
            .Where(c => c.IsActive)
            .OrderBy(c => c.Name)
            .Select(c => new
            {
                c.Id,
                c.Name,
                c.Mobile,
                c.Address
            })
            .ToListAsync();
        return Ok(customers);
    }

    [MobileAuthorize("Owner")]
    [HttpPost("customers")]
    public async Task<IActionResult> CreateCustomer([FromBody] CreateCustomerDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Customer name is required." });

        var customer = new Customer
        {
            Name = dto.Name.Trim(),
            Mobile = dto.Mobile?.Trim() ?? string.Empty,
            Address = dto.Address?.Trim() ?? string.Empty,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow
        };
        _db.Customers.Add(customer);
        await _db.SaveChangesAsync();
        return Ok(new { customer.Id, customer.Name, customer.Mobile, customer.Address });
    }

    [MobileAuthorize("Owner")]
    [HttpGet("sales")]
    public async Task<IActionResult> GetSales()
    {
        var sales = await _db.Sales
            .Include(s => s.Customer)
            .OrderByDescending(s => s.Id)
            .Take(30)
            .Select(s => new
            {
                s.Id,
                s.InvoiceNumber,
                s.SaleDate,
                customerName = s.Customer != null ? s.Customer.Name : "Walk-in",
                s.QuantityKg,
                s.PricePerKg,
                s.TotalAmount,
                amountReceived = s.PaidAmount,
                s.OutstandingAmount,
                status = s.Status.ToString(),
                deliveryStatus = s.DeliveryStatus.ToString()
            })
            .ToListAsync();
        return Ok(sales);
    }

    [MobileAuthorize("Owner")]
    [HttpPost("sales")]
    public async Task<IActionResult> CreateAndDispatchSale([FromBody] CreateSaleDto dto)
    {
        var currentStock = await _stockService.GetCurrentStockKgAsync();
        if (dto.QuantityKg > currentStock)
            return BadRequest(new { message = $"Insufficient stock. Available: {currentStock:F2} kg." });

        var batchId = dto.BatchId ?? await _db.ProductionBatches
            .Where(b => b.Status == BatchStatus.Posted)
            .OrderByDescending(b => b.Id)
            .Select(b => b.Id)
            .FirstOrDefaultAsync();

        if (batchId == 0)
            return BadRequest(new { message = "No posted production batch found. Create a Khoya batch first." });

        var date = dto.SaleDate ?? DateOnly.FromDateTime(DateTime.Today);
        var dayCount = await _db.Sales.CountAsync(s => s.SaleDate == date);
        var total = Math.Round(dto.QuantityKg * dto.PricePerKg, 2, MidpointRounding.AwayFromZero);

        var sale = new Sale
        {
            CustomerId = dto.CustomerId,
            BatchId = batchId,
            SaleDate = date,
            InvoiceNumber = $"INV{date:yyyyMMdd}{(dayCount + 1):D4}",
            QuantityKg = dto.QuantityKg,
            PricePerKg = dto.PricePerKg,
            TotalAmount = total,
            PaidAmount = 0m,
            OutstandingAmount = total,
            Status = SaleStatus.Pending
        };

        _db.Sales.Add(sale);
        await _db.SaveChangesAsync();

        await _stockService.PostSaleDispatchAsync(sale.Id, CurrentUser.UserId);

        return Ok(new
        {
            sale.Id,
            sale.InvoiceNumber,
            sale.TotalAmount,
            currentStock = await _stockService.GetCurrentStockKgAsync()
        });
    }

    [MobileAuthorize("Owner")]
    [HttpPost("sales/{id}/pay")]
    public async Task<IActionResult> PaySale(int id, [FromBody] PaymentDto dto)
    {
        var sale = await _db.Sales.FindAsync(id);
        if (sale == null) return NotFound(new { message = "Sale not found." });

        if (!Enum.TryParse<PaymentMode>(dto.Mode, true, out var mode))
            mode = PaymentMode.Cash;

        var payment = new SalePayment
        {
            SaleId = id,
            PaidDate = DateOnly.FromDateTime(DateTime.Today),
            Amount = dto.Amount,
            Mode = mode,
            Notes = dto.Notes,
            PostedByUserId = CurrentUser.UserId,
            PostedAt = DateTimeOffset.UtcNow
        };

        _db.SalePayments.Add(payment);
        sale.PaidAmount = Math.Round(sale.PaidAmount + dto.Amount, 2, MidpointRounding.AwayFromZero);
        sale.OutstandingAmount = Math.Max(0m, Math.Round(sale.TotalAmount - sale.PaidAmount, 2, MidpointRounding.AwayFromZero));
        sale.Status = sale.OutstandingAmount == 0m ? SaleStatus.FullyPaid : SaleStatus.PartiallyPaid;

        await _db.SaveChangesAsync();
        return Ok(new { sale.Id, amountReceived = sale.PaidAmount, sale.OutstandingAmount, status = sale.Status.ToString() });
    }

    [MobileAuthorize("Owner")]
    [HttpDelete("sales/{id}")]
    public async Task<IActionResult> DeleteSale(int id)
    {
        var sale = await _db.Sales.FindAsync(id);
        if (sale == null) return NotFound(new { message = "Sale not found." });

        var payments = await _db.SalePayments.Where(p => p.SaleId == id).ToListAsync();
        var movements = await _db.KhoyaStockMovements.Where(m => m.SaleId == id).ToListAsync();
        _db.SalePayments.RemoveRange(payments);
        _db.KhoyaStockMovements.RemoveRange(movements);
        _db.Sales.Remove(sale);
        await _db.SaveChangesAsync();
        return Ok(new { message = $"Invoice {sale.InvoiceNumber} deleted and stock restored." });
    }

    // ==================== SETTLEMENTS (OWNER ONLY) ====================

    [MobileAuthorize("Owner")]
    [HttpGet("settlements")]
    public async Task<IActionResult> GetSettlements()
    {
        var settlements = await _db.FarmerSettlements
            .Include(s => s.Farmer)
            .OrderByDescending(s => s.Id)
            .Take(30)
            .Select(s => new
            {
                s.Id,
                s.FarmerId,
                farmerName = s.Farmer!.Name,
                farmerCode = s.Farmer.FarmerCode,
                s.PeriodFrom,
                s.PeriodTo,
                s.GrossMilkValue,
                s.AdvanceRecovered,
                s.NetPayable,
                s.AmountPaid,
                s.OutstandingPayable,
                status = s.Status.ToString()
            })
            .ToListAsync();
        return Ok(settlements);
    }

    [MobileAuthorize("Owner")]
    [HttpGet("settlements/preview")]
    public async Task<IActionResult> PreviewSettlement([FromQuery] int farmerId, [FromQuery] DateOnly fromDate, [FromQuery] DateOnly toDate)
    {
        var draft = await _settlementService.CreateDraftAsync(farmerId, fromDate, toDate);
        var farmer = await _db.Farmers.FindAsync(farmerId);
        return Ok(new
        {
            farmerId,
            farmerName = farmer?.Name,
            farmerAdvanceBalance = farmer?.AdvanceBalance ?? 0m,
            collectionsCount = draft.SettlementCollections.Count,
            draft.PeriodFrom,
            draft.PeriodTo,
            draft.GrossMilkValue,
            draft.AdvanceRecovered,
            draft.NetPayable
        });
    }

    [MobileAuthorize("Owner")]
    [HttpPost("settlements/post")]
    public async Task<IActionResult> PostSettlement([FromBody] SettlementRequestDto dto)
    {
        var draft = await _settlementService.CreateDraftAsync(dto.FarmerId, dto.FromDate, dto.ToDate);
        draft.FarmerId = dto.FarmerId;
        _db.FarmerSettlements.Add(draft);
        await _db.SaveChangesAsync();

        await _settlementService.PostSettlementAsync(draft.Id, CurrentUser.UserId);
        return Ok(new
        {
            draft.Id,
            draft.GrossMilkValue,
            draft.AdvanceRecovered,
            draft.NetPayable,
            status = draft.Status.ToString()
        });
    }

    [MobileAuthorize("Owner")]
    [HttpPost("settlements/{id}/pay")]
    public async Task<IActionResult> PaySettlement(int id, [FromBody] PaymentDto dto)
    {
        if (!Enum.TryParse<PaymentMode>(dto.Mode, true, out var mode))
            mode = PaymentMode.Cash;

        await _settlementService.RecordPaymentAsync(id, dto.Amount, mode, CurrentUser.UserId, DateOnly.FromDateTime(DateTime.Today), dto.Notes);
        return Ok(new { message = "Payment recorded." });
    }
}

public class MobileLoginDto
{
    public string UserName { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

public class CreateMobileUserDto
{
    public string UserName { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string? DisplayName { get; set; }
    public string Role { get; set; } = "Collector";
}

public class ChangePasswordDto
{
    public string CurrentPassword { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}

public class ResetPasswordDto
{
    public string NewPassword { get; set; } = string.Empty;
}

public class CreateFarmerDto
{
    public string FarmerCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Village { get; set; }
    public string? Mobile { get; set; }
    public string MilkType { get; set; } = "Buffalo";
}

public class CreateCustomerDto
{
    public string Name { get; set; } = string.Empty;
    public string? Mobile { get; set; }
    public string? Address { get; set; }
}

public class MobileCollectionDto
{
    public int FarmerId { get; set; }
    public decimal Litres { get; set; }
    public decimal Fat { get; set; }
    public decimal? Snf { get; set; }
    public string Shift { get; set; } = "Morning";
    public DateOnly? Date { get; set; }
    public bool AutoPost { get; set; } = true;
}

public class CreateAdvanceDto
{
    public int FarmerId { get; set; }
    public string Type { get; set; } = "Disbursement";
    public decimal Amount { get; set; }
    public string RecoveryType { get; set; } = "None";
    public decimal? RecoveryValue { get; set; }
    public string? Notes { get; set; }
}

public class CreateBatchDto
{
    public DateOnly? BatchDate { get; set; }
    public decimal MilkUsedLitres { get; set; }
    public decimal KhoyaProducedKg { get; set; }
    public decimal WoodCostRs { get; set; }
    public decimal LabourCostRs { get; set; }
    public decimal TransportCostRs { get; set; }
    public decimal OtherCostRs { get; set; }
}

public class CreateSaleDto
{
    public int CustomerId { get; set; }
    public int? BatchId { get; set; }
    public DateOnly? SaleDate { get; set; }
    public decimal QuantityKg { get; set; }
    public decimal PricePerKg { get; set; }
}

public class PaymentDto
{
    public decimal Amount { get; set; }
    public string Mode { get; set; } = "Cash";
    public string? Notes { get; set; }
}

public class SettlementRequestDto
{
    public int FarmerId { get; set; }
    public DateOnly FromDate { get; set; }
    public DateOnly ToDate { get; set; }
}

public class CreateRateSlabDto
{
    public string MilkType { get; set; } = "Buffalo";
    public bool IsFlat { get; set; }
    public decimal? MinFat { get; set; }
    public decimal? MaxFat { get; set; }
    public decimal Rate { get; set; }
}
