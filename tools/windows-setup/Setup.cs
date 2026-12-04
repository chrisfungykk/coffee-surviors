using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;

internal static class CoffeeSetup
{
    private static string ProjectDirectory()
    {
        var dir = new DirectoryInfo(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location));
        if (dir.Name.Equals("release", StringComparison.OrdinalIgnoreCase))
        {
            dir = dir.Parent;
            if (dir != null && dir.Name.Equals("var", StringComparison.OrdinalIgnoreCase))
                dir = dir.Parent;
        }
        if (dir == null || !File.Exists(Path.Combine(dir.FullName, "Start-Coffee.cmd")) ||
            !File.Exists(Path.Combine(dir.FullName, "Start-Coffee.ps1")) ||
            !File.Exists(Path.Combine(dir.FullName, "scripts", "windows-environment.ps1")) ||
            !File.Exists(Path.Combine(dir.FullName, "standalone-schema.sql")))
            throw new InvalidOperationException("找不到 1.0 專案檔案。請從完整專案的 var\\release 開啟啟動器。");
        return dir.FullName;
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

    private static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        Console.WriteLine("Coffee RO 1.0  啟動中");
        if (args.Length != 0)
        {
            Console.Error.WriteLine("此啟動器需從現有專案執行。");
            return 2;
        }
        int result = 1;
        string stage = "尋找專案";
        try
        {
            var elapsed = Stopwatch.StartNew();
            string root = ProjectDirectory();
            Console.WriteLine("專案位置  " + root);
            stage = "環境檢查與安裝";
            Console.WriteLine(stage);
            result = Run(root, Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
                         @"-NoLogo -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows-environment.ps1", stage, elapsed);
            if (result == 0)
            {
                stage = "Start-Coffee.cmd 建置與啟動服務";
                Console.WriteLine(stage);
                result = Run(root, Path.Combine(Environment.SystemDirectory, "cmd.exe"),
                             @"/d /c .\Start-Coffee.cmd --environment-ready", stage, elapsed);
            }
            if (result == 0)
                Console.WriteLine("啟動完成。遊戲與管理後台網址顯示於上方。");
            else if (result == 3010 || result == 1641)
                Console.WriteLine("需要重新啟動 Windows。登入後會繼續安裝。");
            else
                Console.Error.WriteLine("{0}失敗（代碼 {1}）。請查看上方最後一個步驟的訊息。", stage, result);
        }
        catch (Exception error)
        {
            Console.Error.WriteLine("{0}失敗：{1}", stage, error.Message);
            result = 1;
        }
        if (!Console.IsInputRedirected)
        {
            Console.WriteLine("按 Enter 關閉。");
            Console.ReadLine();
        }
        return result;
    }
}
