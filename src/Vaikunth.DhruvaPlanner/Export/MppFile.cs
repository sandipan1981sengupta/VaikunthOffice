using MPXJ.Net;

namespace Vaikunth.DhruvaPlanner.Export;

/// <summary>Opens a Microsoft Project .mpp file (Project 98 to 2021 and later) with MPXJ and hands back the same plan as
/// Project XML, so one reader handles both. Saving .mpp isn't offered: no free library can write it, so export stays Project XML,
/// which Microsoft Project opens.</summary>
public static class MppFile
{
    public static byte[] ToProjectXml(byte[] mpp)
    {
        var dir = Path.Combine(Path.GetTempPath(), "vk-mpp-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        var src = Path.Combine(dir, "plan.mpp");
        var dst = Path.Combine(dir, "plan.xml");
        try
        {
            File.WriteAllBytes(src, mpp);
            ProjectFile? project;
            try { project = new UniversalProjectReader().Read(src); }
            catch (Exception ex) when (ex.Message.Contains("password", StringComparison.OrdinalIgnoreCase) || ex.GetType().Name.Contains("Password"))
            { throw new FormatException("This .mpp file is protected with a password. Remove the password in Microsoft Project (File › Info › Protect), save it, and bring it in again."); }
            catch (Exception ex) when (ex is not FormatException)
            { throw new FormatException("This .mpp file couldn't be read (" + ex.Message + "). If it opens in Microsoft Project, save it as XML there and bring that in instead."); }
            if (project is null) throw new FormatException("This file isn't a Microsoft Project plan.");
            new UniversalProjectWriter(FileFormat.MSPDI).Write(project, dst);
            return File.ReadAllBytes(dst);
        }
        finally
        {
            try { Directory.Delete(dir, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }
}
