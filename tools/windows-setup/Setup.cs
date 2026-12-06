using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Drawing;
using System.Text;
using System.Windows.Forms;

[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.7.2")]

internal static class CoffeeSetup
{
    private static string DefaultInstallFolder()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Coffee 2.0");
    }

    private static string InstallFolder(string folder)
    {
        if (string.IsNullOrWhiteSpace(folder)) throw new IOException("請輸入要存放遊戲的安裝位置。");
        string full = Path.GetFullPath(folder.Trim());
        string root = full.TrimEnd(Path.DirectorySeparatorChar);
        if (root.Length == 0 || root.Equals(Path.GetPathRoot(full).TrimEnd(Path.DirectorySeparatorChar), StringComparison.OrdinalIgnoreCase))
            throw new IOException("請選擇遊戲資料夾，例如 D:\\Games\\Coffee 2.0，不要直接選磁碟根目錄。");
        CheckDirectory(root);
        if (File.Exists(root)) throw new IOException("安裝位置必須是資料夾，不能選擇檔案。");
        if (Directory.Exists(root) && !IsGame(root))
        {
            string self = Path.GetFullPath(Assembly.GetExecutingAssembly().Location);
            foreach (string file in Directory.GetFileSystemEntries(root))
                if (!file.Equals(self, StringComparison.OrdinalIgnoreCase))
                    throw new IOException("這個位置已有其他檔案。請使用新的遊戲資料夾，或選擇原本的 Coffee 2.0 安裝資料夾。");
        }
        return root;
    }

    private static Form SetupWindow(string initialFolder)
    {
        var form = new Form {
            Text = "Coffee 2.0 安裝程式", ClientSize = new Size(650, 355),
            StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false, MinimizeBox = false, BackColor = Color.White,
            Font = new Font("Microsoft JhengHei", 10F), AutoScaleMode = AutoScaleMode.Dpi
        };
        var title = new Label { Text = "安裝 Coffee 2.0", AutoSize = true, Location = new Point(26, 22), Font = new Font(form.Font.FontFamily, 18F, FontStyle.Bold), ForeColor = Color.FromArgb(36, 54, 83) };
        var explanation = new Label { Text = "遊戲、素材與管理後台已包含在這個 EXE。\r\n不需要先下載程式碼，也不用準備來源資料夾。", AutoSize = false, Size = new Size(598, 52), Location = new Point(28, 70) };
        var label = new Label { Text = "安裝位置（遊戲會存放在這裡）", AutoSize = true, Location = new Point(28, 134) };
        var folder = new TextBox { Name = "install-folder", Text = initialFolder, Location = new Point(28, 164), Size = new Size(472, 28), TabIndex = 0 };
        var browse = new Button { Name = "browse-folder", Text = "變更位置…", Location = new Point(510, 162), Size = new Size(110, 32), TabIndex = 1 };
        var note = new Label { Text = "資料夾不存在時會自動建立。更新舊版時，請改選原本的遊戲資料夾。\r\n按「開始安裝」後，程式會解壓檔案、檢查必要元件，並啟動服務。", AutoSize = false, Size = new Size(598, 52), Location = new Point(28, 204), ForeColor = Color.FromArgb(80, 95, 120) };
        var error = new Label { Name = "destination-error", AutoSize = false, Size = new Size(598, 38), Location = new Point(28, 260), ForeColor = Color.DarkRed };
        var install = new Button { Name = "start-install", Text = "開始安裝", Location = new Point(384, 308), Size = new Size(118, 34), TabIndex = 2, BackColor = Color.FromArgb(53, 93, 177), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
        var cancel = new Button { Text = "取消", Location = new Point(512, 308), Size = new Size(108, 34), DialogResult = DialogResult.Cancel, TabIndex = 3 };
        form.Controls.AddRange(new Control[] { title, explanation, label, folder, browse, note, error, install, cancel });
        form.AcceptButton = install;
        form.CancelButton = cancel;
        browse.Click += delegate {
            using (var picker = new FolderBrowserDialog())
            {
                picker.Description = "選擇存放遊戲的資料夾。新安裝會使用 Coffee 2.0 子資料夾；更新時請選原遊戲資料夾。";
                picker.SelectedPath = Directory.Exists(folder.Text) ? folder.Text : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                if (picker.ShowDialog(form) != DialogResult.OK) return;
                string selected = picker.SelectedPath;
                folder.Text = IsGame(selected) || Path.GetFileName(selected).Equals("Coffee 2.0", StringComparison.OrdinalIgnoreCase)
                    ? selected : Path.Combine(selected, "Coffee 2.0");
            }
        };
        folder.TextChanged += delegate { error.Text = ""; };
        install.Click += delegate {
            try { form.Tag = InstallFolder(folder.Text); form.DialogResult = DialogResult.OK; }
            catch (Exception problem) { error.Text = problem.Message; folder.Focus(); }
        };
        return form;
    }


    private static bool IsGame(string folder)
    {
        return File.Exists(Path.Combine(folder, "Start-Coffee.cmd")) &&
               File.Exists(Path.Combine(folder, "standalone-schema.sql")) &&
               File.Exists(Path.Combine(folder, "reference", "main.js"));
    }

    private static void CheckDirectory(string path)
    {
        for (DirectoryInfo d = new DirectoryInfo(path); d != null; d = d.Parent)
            if (d.Exists && (d.Attributes & FileAttributes.ReparsePoint) != 0)
                throw new IOException("請選擇實際的安裝目錄：" + d.FullName);
    }

    private static string Destination(string root, string relative)
    {
        if (relative.IndexOf(':') >= 0 || relative.IndexOf('\\') >= 0 ||
            Array.Exists(relative.Split('/'), part => part.Length == 0 || part == "." || part == ".."))
            throw new InvalidDataException("套件內的路徑無效：" + relative);
        string path = Path.GetFullPath(Path.Combine(root, relative.Replace('/', Path.DirectorySeparatorChar)));
        if (!path.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("套件內的路徑無效：" + relative);
        return path;
    }

    private static string ExtendedPath(string path)
    {
        if (path.StartsWith(@"\\?\")) return path;
        return path.StartsWith(@"\\") ? @"\\?\UNC\" + path.Substring(2) : @"\\?\" + path;
    }

    private static void Install(string root)
    {
        root = ExtendedPath(root);
        CheckDirectory(root);
        Directory.CreateDirectory(root);
        if (!IsGame(root))
        {
            string self = ExtendedPath(Assembly.GetExecutingAssembly().Location);
            foreach (string existing in Directory.GetFileSystemEntries(root))
                if (!existing.Equals(self, StringComparison.OrdinalIgnoreCase))
                    throw new IOException("請選擇空資料夾，或含有 Start-Coffee.cmd 的既有遊戲目錄。");
        }
        string stage = Destination(root, ".coffee-install-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(stage);
        var committed = new List<string>();
        var createdDirectories = new Stack<string>();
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
                }
                foreach (var entry in zip.Entries)
                {
                    if (entry.Name.Length == 0) continue;
                    string rel = entry.FullName, temp = Destination(stage, "new/" + rel);
                    if (!File.Exists(temp)) continue;
                    string file = Destination(root, rel);
                    var missing = new Stack<string>();
                    for (string dir = Path.GetDirectoryName(file); !Directory.Exists(dir); dir = Path.GetDirectoryName(dir))
                        missing.Push(dir);
                    while (missing.Count > 0)
                    {
                        string dir = missing.Pop();
                        Directory.CreateDirectory(dir);
                        createdDirectories.Push(dir);
                    }
                    if (File.Exists(file))
                    {
                        string backup = Destination(stage, "old/" + rel);
                        Directory.CreateDirectory(Path.GetDirectoryName(backup));
                        File.Replace(temp, file, backup);
                    }
                    else File.Move(temp, file);
                    committed.Add(rel);
                }
                // Retire known release files during an upgrade. Preserve local edits.
                var retired = zip.GetEntry("scripts/obsolete-files.sha256");
                if (retired != null)
                using (var reader = new StreamReader(retired.Open()))
                using (var hash = System.Security.Cryptography.SHA256.Create())
                {
                    string line;
                    while ((line = reader.ReadLine()) != null)
                    {
                        string[] parts = line.Split(new char[] {' '}, 3);
                        if (parts.Length != 3 || parts[1] != "T") continue;
                        string rel = parts[2];
                        if (!(rel.StartsWith("admin/") || rel.StartsWith("scripts/") || rel.StartsWith("docs/"))
                            || zip.GetEntry(rel) != null) continue;
                        string file = Destination(root, rel);
                        if (!File.Exists(file)) continue;
                        CheckDirectory(Path.GetDirectoryName(file));
                        if ((File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) continue;
                        byte[] bytes = File.ReadAllBytes(file);
                        int length = 0;
                        for (int i=0; i<bytes.Length; i++) {
                            if (bytes[i]==13 && i+1<bytes.Length && bytes[i+1]==10) continue;
                            bytes[length++] = bytes[i];
                        }
                        string digest = BitConverter.ToString(hash.ComputeHash(bytes,0,length)).Replace("-","");
                        if (!digest.Equals(parts[0],StringComparison.OrdinalIgnoreCase)) continue;
                        string backup = Destination(stage, "old/" + rel);
                        Directory.CreateDirectory(Path.GetDirectoryName(backup));
                        File.Move(file, backup);
                        committed.Add(rel);
                    }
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
                    if (File.Exists(backup) && !File.Exists(file)) File.Move(backup, file);
                    else if (File.Exists(backup)) File.Replace(backup, file, null);
                    else File.Delete(file);
                }
                while (createdDirectories.Count > 0)
                {
                    string dir = createdDirectories.Pop();
                    if (Directory.GetFileSystemEntries(dir).Length == 0) Directory.Delete(dir);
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

    private static int Run(string root, string program, string arguments, string stage, Stopwatch elapsed)
    {
        var info = new ProcessStartInfo(program, arguments) { WorkingDirectory = root, UseShellExecute = false };
        using (var process = Process.Start(info))
        {
            while (!process.WaitForExit(10000))
                Console.WriteLine("  {0}仍在執行，啟動至今 {1} 秒。", stage, (int)elapsed.Elapsed.TotalSeconds);
            return process.ExitCode;
        }
    }

    [STAThread]
    private static int Main(string[] args)
    {
        AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling", false);
        AppContext.SetSwitch("Switch.System.IO.BlockLongPaths", false);
        Console.OutputEncoding = new UTF8Encoding(false);
        bool extract = args.Length == 2 && args[0] == "--extract";
        bool install = args.Length == 2 && args[0] == "--install";
        if (args.Length != 0 && !extract && !install) return 2;
        bool started = false;
        try
        {
            string folder;
            if (args.Length == 0)
            {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                using (var window = SetupWindow(DefaultInstallFolder()))
                {
                    if (window.ShowDialog() != DialogResult.OK) return 0;
                    folder = (string)window.Tag;
                }
            }
            else folder = args[1];
            string root = InstallFolder(folder);
            started = true;
            Console.WriteLine("正在安裝 Coffee 2.0 到 " + root);
            Console.WriteLine("正在解開 EXE 內含的遊戲檔案。不需要另外選擇來源檔案。");
            Install(root);
            if (extract) return 0;
            if (args.Length == 0) Environment.SetEnvironmentVariable("COFFEE_OPEN_ADMIN", "1");
            var elapsed = Stopwatch.StartNew();
            Console.WriteLine("正在檢查必要軟體。");
            int result = Run(root, Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
                             @"-NoLogo -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows-environment.ps1", "環境檢查", elapsed);
            if (result == 0)
                result = Run(root, Path.Combine(Environment.SystemDirectory, "cmd.exe"),
                             @"/d /c .\Start-Coffee.cmd --environment-ready", "啟動服務", elapsed);
            if (result == 0) Console.WriteLine("啟動完成。遊戲與後台網址顯示於上方。");
            else if (result == 3010 || result == 1641) Console.WriteLine("請重新啟動 Windows。登入後會繼續安裝。");
            else Console.Error.WriteLine("啟動失敗，代碼 " + result + "。請查看上方的錯誤訊息。");
            return result;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine("安裝失敗：" + error.Message);
            return 1;
        }
        finally
        {
            if (args.Length == 0 && started && !Console.IsInputRedirected)
            {
                Console.WriteLine("按 Enter 關閉。");
                Console.ReadLine();
            }
        }
    }
}
