using KhoyaLedger.Data;
using KhoyaLedger.Models;
using KhoyaLedger.Services;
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

    public MobileApiController(
        ApplicationDbContext db,
        IMilkRateService rateService,
        ISettlementService settlementService,
        IStockService stockService)
    {
        _db = db;
        _rateService = rateService;
        _settlementService = settlementService;
        _stockService = stockService;
    }

    [HttpGet("ping")]
    public IActionResult Ping() => Ok(new { status = "online", timestamp = DateTime.UtcNow });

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
            recentBatches
        });
    }

    // ==================== FARMERS ====================

    [HttpGet("farmers")]
    public async Task<IActionResult> GetFarmers()
    {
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
                f.AdvanceBalance,
                f.MilkPayable
            })
            .ToListAsync();

        return Ok(farmers);
    }

    [HttpPost("farmers")]
    public async Task<IActionResult> CreateFarmer([FromBody] CreateFarmerDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.FarmerCode) || string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { message = "Farmer code and name are required." });

        var exists = await _db.Farmers.AnyAsync(f => f.FarmerCode == dto.FarmerCode.Trim());
        if (exists)
            return BadRequest(new { message = $"Farmer code '{dto.FarmerCode}' already exists." });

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

    // ==================== MILK COLLECTION ====================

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
            isFlat = slab?.IsFlat ?? false
        });
    }

    [HttpPost("collections")]
    public async Task<IActionResult> SaveCollection([FromBody] MobileCollectionDto dto)
    {
        var farmer = await _db.Farmers.FindAsync(dto.FarmerId);
        if (farmer == null) return NotFound(new { message = "Farmer not found." });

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
            Status = dto.AutoPost ? CollectionStatus.Posted : CollectionStatus.Pending,
            PostedAt = dto.AutoPost ? DateTimeOffset.UtcNow : null,
            PostedByUserId = dto.AutoPost ? "mobile-app" : null,
            CollectedByUserId = "mobile-app"
        };

        _db.MilkCollections.Add(collection);

        if (dto.AutoPost)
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

    [HttpPost("collections/{id}/post")]
    public async Task<IActionResult> PostCollection(int id)
    {
        var col = await _db.MilkCollections.Include(c => c.Farmer).FirstOrDefaultAsync(c => c.Id == id);
        if (col == null) return NotFound(new { message = "Collection not found." });
        if (col.Status == CollectionStatus.Posted) return Ok(new { message = "Already posted." });

        col.Status = CollectionStatus.Posted;
        col.PostedAt = DateTimeOffset.UtcNow;
        col.PostedByUserId = "mobile-app";
        if (col.Farmer != null)
        {
            col.Farmer.MilkPayable = Math.Round(col.Farmer.MilkPayable + col.GrossMilkValue, 2, MidpointRounding.AwayFromZero);
            col.Farmer.UpdatedAt = DateTimeOffset.UtcNow;
        }

        await _db.SaveChangesAsync();
        return Ok(new { id = col.Id, status = col.Status.ToString() });
    }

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
                c.GrossMilkValue,
                shift = c.Shift.ToString(),
                status = c.Status.ToString()
            })
            .ToListAsync();

        return Ok(list);
    }

    // ==================== ADVANCES ====================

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
            PostedByUserId = "mobile-app",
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

    // ==================== PRODUCTION & STOCK ====================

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
            PostedByUserId = "mobile-app"
        };

        _db.ProductionBatches.Add(batch);
        await _db.SaveChangesAsync();

        await _stockService.PostProductionAsync(batch.Id, "mobile-app");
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

    // ==================== CUSTOMERS & SALES ====================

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

        await _stockService.PostSaleDispatchAsync(sale.Id, "mobile-app");

        return Ok(new
        {
            sale.Id,
            sale.InvoiceNumber,
            sale.TotalAmount,
            currentStock = await _stockService.GetCurrentStockKgAsync()
        });
    }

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
            PostedByUserId = "mobile-app",
            PostedAt = DateTimeOffset.UtcNow
        };

        _db.SalePayments.Add(payment);
        sale.PaidAmount = Math.Round(sale.PaidAmount + dto.Amount, 2, MidpointRounding.AwayFromZero);
        sale.OutstandingAmount = Math.Max(0m, Math.Round(sale.TotalAmount - sale.PaidAmount, 2, MidpointRounding.AwayFromZero));
        sale.Status = sale.OutstandingAmount == 0m ? SaleStatus.FullyPaid : SaleStatus.PartiallyPaid;

        await _db.SaveChangesAsync();
        return Ok(new { sale.Id, amountReceived = sale.PaidAmount, sale.OutstandingAmount, status = sale.Status.ToString() });
    }

    // ==================== SETTLEMENTS ====================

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

    [HttpPost("settlements/post")]
    public async Task<IActionResult> PostSettlement([FromBody] SettlementRequestDto dto)
    {
        var draft = await _settlementService.CreateDraftAsync(dto.FarmerId, dto.FromDate, dto.ToDate);
        draft.FarmerId = dto.FarmerId;
        _db.FarmerSettlements.Add(draft);
        await _db.SaveChangesAsync();

        await _settlementService.PostSettlementAsync(draft.Id, "mobile-app");
        return Ok(new
        {
            draft.Id,
            draft.GrossMilkValue,
            draft.AdvanceRecovered,
            draft.NetPayable,
            status = draft.Status.ToString()
        });
    }

    [HttpPost("settlements/{id}/pay")]
    public async Task<IActionResult> PaySettlement(int id, [FromBody] PaymentDto dto)
    {
        if (!Enum.TryParse<PaymentMode>(dto.Mode, true, out var mode))
            mode = PaymentMode.Cash;

        await _settlementService.RecordPaymentAsync(id, dto.Amount, mode, "mobile-app", DateOnly.FromDateTime(DateTime.Today), dto.Notes);
        return Ok(new { message = "Payment recorded." });
    }
}

public class CreateFarmerDto
{
    public string FarmerCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Village { get; set; }
    public string? Mobile { get; set; }
    public string MilkType { get; set; } = "Buffalo";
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
