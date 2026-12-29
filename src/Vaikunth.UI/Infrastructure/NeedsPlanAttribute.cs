using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.DependencyInjection;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.UI.Infrastructure;

/// <summary>
/// Only for clients whose plan has this: "smart", "approvals", "compliance", "brand" or "ai". Others go back to the home page,
/// which says why; a page's own script gets the reason as JSON.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class NeedsPlanAttribute(string what) : Attribute, IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var http = context.HttpContext;
        if (http.User.IsSuperAdmin() || (await http.RequestServices.GetRequiredService<PlanDesk>().ForTenantAsync(http.User.TenantId())).Has(what)) { await next(); return; }
        var page = HttpMethods.IsGet(http.Request.Method) && (http.Request.Headers["X-Partial"] == "1" || http.Request.Headers.Accept.ToString().Contains("text/html", StringComparison.OrdinalIgnoreCase));
        context.Result = page
            ? new RedirectResult("/?blocked=" + what)
            : new JsonResult(new { ok = false, error = "Your company's plan doesn't have " + PlanExtras.NameOf(what) + "." }) { StatusCode = 403 };
    }
}
