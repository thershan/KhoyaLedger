using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace KhoyaLedger.Services;

public record MobileUserClaims(string UserId, string UserName, string DisplayName, string Role, long Exp);

public class MobileTokenService
{
    private readonly byte[] _keyBytes;

    public MobileTokenService(IConfiguration config)
    {
        var secret = config["MobileAuth:Secret"] ?? "KhoyaLedger-Local-Secret-Key-2026-ChangeInProd!";
        _keyBytes = SHA256.HashData(Encoding.UTF8.GetBytes(secret));
    }

    public string CreateToken(string userId, string userName, string displayName, string role, int validDays = 30)
    {
        var claims = new MobileUserClaims(
            userId,
            userName,
            displayName,
            role,
            DateTimeOffset.UtcNow.AddDays(validDays).ToUnixTimeSeconds()
        );
        var payloadJson = JsonSerializer.Serialize(claims);
        var payloadB64 = Base64UrlEncode(Encoding.UTF8.GetBytes(payloadJson));
        var sig = ComputeHmac(payloadB64);
        return $"{payloadB64}.{sig}";
    }

    public MobileUserClaims? ValidateToken(string? token)
    {
        if (string.IsNullOrWhiteSpace(token)) return null;
        var parts = token.Split('.');
        if (parts.Length != 2) return null;

        var expectedSig = ComputeHmac(parts[0]);
        if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(parts[1]),
                Encoding.UTF8.GetBytes(expectedSig)))
        {
            return null;
        }

        try
        {
            var json = Encoding.UTF8.GetString(Base64UrlDecode(parts[0]));
            var claims = JsonSerializer.Deserialize<MobileUserClaims>(json);
            if (claims == null) return null;
            if (DateTimeOffset.UtcNow.ToUnixTimeSeconds() > claims.Exp) return null;
            return claims;
        }
        catch
        {
            return null;
        }
    }

    private string ComputeHmac(string data)
    {
        using var hmac = new HMACSHA256(_keyBytes);
        return Base64UrlEncode(hmac.ComputeHash(Encoding.UTF8.GetBytes(data)));
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        switch (s.Length % 4)
        {
            case 2: s += "=="; break;
            case 3: s += "="; break;
        }
        return Convert.FromBase64String(s);
    }
}

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public class MobileAuthorizeAttribute : Attribute, IAsyncActionFilter
{
    public string? RequiredRole { get; }

    public MobileAuthorizeAttribute(string? requiredRole = null)
    {
        RequiredRole = requiredRole;
    }

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var tokenService = context.HttpContext.RequestServices.GetRequiredService<MobileTokenService>();
        var authHeader = context.HttpContext.Request.Headers.Authorization.ToString();
        var token = authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
            ? authHeader["Bearer ".Length..].Trim()
            : null;

        var claims = tokenService.ValidateToken(token);
        if (claims == null)
        {
            context.Result = new UnauthorizedObjectResult(new { message = "Please sign in to continue." });
            return;
        }

        if (!string.IsNullOrEmpty(RequiredRole) &&
            !string.Equals(claims.Role, RequiredRole, StringComparison.OrdinalIgnoreCase))
        {
            context.Result = new ObjectResult(new { message = "Owner permission required." }) { StatusCode = 403 };
            return;
        }

        context.HttpContext.Items["MobileUser"] = claims;
        await next();
    }
}
