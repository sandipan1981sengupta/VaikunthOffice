using System.Collections.Concurrent;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.UI.Infrastructure;

/// <summary>Live co-authoring: people who have the same file open see each other (who is where) and get each
/// other's changes as they type (Pages and Slides text merges letter by letter through vk-live.js). Only people who can open the file may join its room. The server keeps
/// nothing: changes still reach the file through the editors' normal saves.</summary>
[Authorize]
public sealed class CoeditHub(IDocumentService documents) : Hub
{
    private sealed record Seat(Guid DocId, Guid UserId, string Name, string Initials, string Color, string Where);

    private static readonly ConcurrentDictionary<string, Seat> Seats = new();
    private static readonly SemaphoreSlim JoinGate = new(1, 1);
    private static readonly string[] Colors = ["#E0245E", "#0EA5E9", "#22A35A", "#F59E0B", "#7C5CFF", "#14B8A6", "#C2410C", "#DB2777"];

    private static string Room(Guid docId) => "doc:" + docId.ToString("N");

    /// <summary>Joins the file's room. Answers the people already there.</summary>
    public async Task<object[]> Join(Guid docId)
    {
        var user = Context.User!;
        if (user.IsSuperAdmin()) throw new HubException("Super admins have no files.");
        var doc = await documents.GetAsync(user.TenantId(), user.UserId(), docId);
        if (doc is null) throw new HubException("You can't open this file.");
        var color = Colors[Math.Abs(user.UserId().GetHashCode()) % Colors.Length];
        var seat = new Seat(docId, user.UserId(), user.DisplayName(), user.Initials(), color, "");
        object[] already;
        // one join at a time, so two people opening together never both think they are first (the first seeds the live copy)
        await JoinGate.WaitAsync();
        try
        {
            already = Seats.Where(s => s.Key != Context.ConnectionId && s.Value.DocId == docId).Select(s => View(s.Key, s.Value)).ToArray();
            Seats[Context.ConnectionId] = seat;
        }
        finally { JoinGate.Release(); }
        await Groups.AddToGroupAsync(Context.ConnectionId, Room(docId));
        await Clients.OthersInGroup(Room(docId)).SendAsync("joined", View(Context.ConnectionId, seat));
        return already;
    }

    /// <summary>Where the person is: the slide they look at (and the object they have picked).</summary>
    public Task Where(string where)
    {
        if (!Seats.TryGetValue(Context.ConnectionId, out var seat)) return Task.CompletedTask;
        seat = seat with { Where = (where ?? "").Length > 200 ? where![..200] : where ?? "" };
        Seats[Context.ConnectionId] = seat;
        return Clients.OthersInGroup(Room(seat.DocId)).SendAsync("where", Context.ConnectionId, seat.Where);
    }

    /// <summary>A change (one slide, the slide order, or the deck's look) for everyone else in the room.</summary>
    public Task Op(string op)
    {
        if (!Seats.TryGetValue(Context.ConnectionId, out var seat)) throw new HubException("Join the file first.");
        return Clients.OthersInGroup(Room(seat.DocId)).SendAsync("op", Context.ConnectionId, op);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        if (Seats.TryRemove(Context.ConnectionId, out var seat))
            await Clients.OthersInGroup(Room(seat.DocId)).SendAsync("left", Context.ConnectionId);
        await base.OnDisconnectedAsync(exception);
    }

    private static object View(string id, Seat s) => new { id, name = s.Name, initials = s.Initials, color = s.Color, where = s.Where, userId = s.UserId };
}
