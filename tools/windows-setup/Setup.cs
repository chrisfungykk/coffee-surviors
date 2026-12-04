using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Windows.Forms;

internal static class CoffeeSetup
{
    private const string FolderName = "Coffee Surviors 1.0";

    private static bool IsGame(string folder)
    {
        return File.Exists(Path.Combine(folder, "Start-Coffee.cmd")) &&
               File.Exists(Path.Combine(folder, "standalone-schema.sql")) &&
               File.Exists(Path.Combine(folder, "reference", "main.js")) &&
               (File.Exists(Path.Combine(folder, "tools", "windows-setup", "Setup.cs")) ||
                (File.Exists(Path.Combine(folder, "client", "build", "main-B5fPZH1M.js")) &&
                 !File.Exists(Path.Combine(folder, "server.py"))));
    }

    private const string InstallerPath = "release/Coffee-1.0-Setup.exe";

    private static string SuggestFolder()
    {
        var directory = new DirectoryInfo(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location));
        if (IsGame(directory.FullName)) return directory.FullName;
        if (directory.Name.Equals("release", StringComparison.OrdinalIgnoreCase) &&
            directory.Parent != null && IsGame(directory.Parent.FullName))
            return directory.Parent.FullName;
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), FolderName);
    }

    private static void CheckDirectory(string path)
    {
        for (DirectoryInfo d = new DirectoryInfo(path); d != null; d = d.Parent)
            if (d.Exists && (d.Attributes & FileAttributes.ReparsePoint) != 0)
                throw new IOException("請選擇實際的安裝目錄：" + d.FullName);
    }

    private static string Destination(string root, string relative)
    {
        string path = Path.GetFullPath(Path.Combine(root, relative.Replace('/', Path.DirectorySeparatorChar)));
        if (!path.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("套件內的路徑無效：" + relative);
        return path;
    }

    private static void Install(string root)
    {
        CheckDirectory(root);
        Directory.CreateDirectory(root);
        if (Directory.GetFileSystemEntries(root).Length != 0 && !IsGame(root))
            throw new IOException("請選擇空資料夾，或含有 Start-Coffee.cmd 的既有遊戲目錄。");
        string stage = Destination(root, ".coffee-install-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(stage);
        var staged = new List<string>();
        var committed = new List<string>();
        bool keepBackup = false;
        try
        {
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("coffee.zip"))
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read))
            {
                foreach (var entry in zip.Entries)
                {
                    if (entry.Name.Length == 0) continue;
                    var rel = entry.FullName;
                    string file = Destination(root, rel);
                    if (string.Equals(rel, ".env", StringComparison.OrdinalIgnoreCase) ||
                        rel.StartsWith("var/", StringComparison.OrdinalIgnoreCase) ||
                        rel.StartsWith("release/", StringComparison.OrdinalIgnoreCase) ||
                        rel.StartsWith(".git/", StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("套件含有使用者資料：" + rel);
                    CheckDirectory(Path.GetDirectoryName(file));
                    if (File.Exists(file) && (File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0)
                        throw new IOException("檔案指向其他位置：" + file);
                    if (rel.StartsWith("patches/", StringComparison.OrdinalIgnoreCase) && File.Exists(file)) continue;
                    string temp = Destination(stage, "new/" + rel);
                    Directory.CreateDirectory(Path.GetDirectoryName(temp));
                    using (var output = File.Create(temp))
                    using (var input = entry.Open()) input.CopyTo(output);
                    staged.Add(rel);
                }

                string source = Assembly.GetExecutingAssembly().Location;
                string installer = Destination(root, InstallerPath);
                CheckDirectory(Path.GetDirectoryName(installer));
                if (!source.Equals(installer, StringComparison.OrdinalIgnoreCase))
                {
                    if (File.Exists(installer) && (File.GetAttributes(installer) & FileAttributes.ReparsePoint) != 0)
                        throw new IOException("安裝檔指向其他位置：" + installer);
                    string temp = Destination(stage, "new/" + InstallerPath);
                    Directory.CreateDirectory(Path.GetDirectoryName(temp));
                    File.Copy(source, temp);
                    staged.Add(InstallerPath);
                }
                foreach (string rel in staged)
                {
                    string temp = Destination(stage, "new/" + rel);
                    string file = Destination(root, rel);
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    if (File.Exists(file))
                    {
                        string backup = Destination(stage, "old/" + rel);
                        Directory.CreateDirectory(Path.GetDirectoryName(backup));
                        File.Replace(temp, file, backup);
                    }
                    else File.Move(temp, file);
                    committed.Add(rel);
                }
            }
        }
        catch
        {
            try
            {
                committed.Reverse();
                foreach (string rel in committed)
                {
                    string file = Destination(root, rel), backup = Destination(stage, "old/" + rel);
                    if (File.Exists(backup)) File.Replace(backup, file, null);
                    else File.Delete(file);
                }
            }
            catch (Exception error)
            {
                keepBackup = true;
                throw new IOException("更新中斷，原始檔案保留在 " + stage, error);
            }
            throw;
        }
        finally
        {
            if (!keepBackup && Path.GetDirectoryName(stage) == root && Directory.Exists(stage))
                Directory.Delete(stage, true);
        }
    }

    [STAThread]
    private static int Main(string[] args)
    {
        try
        {
            bool unpackOnly = args.Length == 2 && args[0] == "--extract";
            if (args.Length != 0 && !unpackOnly) return 2;
            string folder = unpackOnly ? args[1] : SuggestFolder();
            if (!unpackOnly)
            {
                var choice = MessageBox.Show("安裝或更新到下列目錄，然後啟動遊戲服務？\n\n" + folder +
                    "\n\n選「否」可選擇既有的遊戲目錄。", "咖啡版 RO 1.0",
                    MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
                if (choice == DialogResult.Cancel) return 1;
                if (choice == DialogResult.No)
                    using (var picker = new FolderBrowserDialog())
                    {
                        picker.Description = "選擇原本的遊戲目錄，或新安裝的空資料夾";
                        if (picker.ShowDialog() != DialogResult.OK) return 1;
                        folder = picker.SelectedPath;
                    }
            }
            folder = Path.GetFullPath(folder);
            if (folder.TrimEnd(Path.DirectorySeparatorChar).Equals(
                    Path.GetPathRoot(folder).TrimEnd(Path.DirectorySeparatorChar), StringComparison.OrdinalIgnoreCase))
                throw new IOException("請選擇遊戲資料夾。");
            folder = folder.TrimEnd(Path.DirectorySeparatorChar);
            Install(folder);
            if (!unpackOnly)
                Process.Start(new ProcessStartInfo(Path.Combine(folder, "Start-Coffee.cmd"))
                    { WorkingDirectory = folder, UseShellExecute = true });
            return 0;
        }
        catch (Exception error)
        {
            if (args.Length == 0) MessageBox.Show(error.Message, "咖啡版 RO 安裝失敗", MessageBoxButtons.OK, MessageBoxIcon.Error);
            else Console.Error.WriteLine(error);
            return 1;
        }
    }
}
