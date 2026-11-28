# The same queries as probe-addon.cjs, through NI-VISA's visa64.dll (the VISA LabVIEW uses): the reference that
# Solder's own VISA is compared with. Usage, on Windows with NI-VISA installed:
#   powershell -ExecutionPolicy Bypass -File probe-nivisa.ps1 -VisaHost <host>
param([Parameter(Mandatory = $true)][string]$VisaHost)
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Runtime.InteropServices;
public static class Visa {
  [DllImport("visa64.dll")] public static extern int viOpenDefaultRM(out uint rm);
  [DllImport("visa64.dll")] public static extern int viOpen(uint rm, string name, uint mode, uint timeout, out uint vi);
  [DllImport("visa64.dll")] public static extern int viWrite(uint vi, byte[] buf, uint count, out uint ret);
  [DllImport("visa64.dll")] public static extern int viRead(uint vi, byte[] buf, uint count, out uint ret);
  [DllImport("visa64.dll")] public static extern int viClose(uint vi);
  [DllImport("visa64.dll")] public static extern int viGetAttribute(uint vi, uint attr, out uint value);
  [DllImport("visa64.dll")] public static extern int viSetAttribute(uint vi, uint attr, uint value);
}
"@
$VI_ATTR_TERMCHAR_EN = 0x3FFF0038; $VI_ATTR_TMO_VALUE = 0x3FFF001A; $VI_ATTR_TERMCHAR = 0x3FFF0018
$rm = 0; [void][Visa]::viOpenDefaultRM([ref]$rm)
foreach ($resource in @("TCPIP0::${VisaHost}::5025::SOCKET", "TCPIP0::${VisaHost}::inst0::INSTR")) {
  foreach ($case in @(@("*IDN?`n", $false), @("*IDN?`n", $true), @("*IDN?", $false))) {
    $text, $termChar = $case
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $vi = 0; $openStatus = [Visa]::viOpen($rm, $resource, 0, 2000, [ref]$vi)
    if ($openStatus -lt 0) { "{0}: open {1}" -f $resource, $openStatus; continue }
    $defaultTermEn = 0; [void][Visa]::viGetAttribute($vi, $VI_ATTR_TERMCHAR_EN, [ref]$defaultTermEn)
    $timeout = 0; [void][Visa]::viGetAttribute($vi, $VI_ATTR_TMO_VALUE, [ref]$timeout)
    if ($termChar) { [void][Visa]::viSetAttribute($vi, $VI_ATTR_TERMCHAR_EN, 1) }
    $bytes = [Text.Encoding]::ASCII.GetBytes($text); $count = 0
    $writeStatus = [Visa]::viWrite($vi, $bytes, $bytes.Length, [ref]$count)
    $buffer = New-Object byte[] 100; $got = 0
    $readStatus = [Visa]::viRead($vi, $buffer, 100, [ref]$got)
    $closeStatus = [Visa]::viClose($vi)
    $reply = [Text.Encoding]::ASCII.GetString($buffer, 0, $got) -replace "`n", "\n"
    "{0,-36} {1,-9} termchar={2,-5} (default {3}, tmo {4}) {5,5} ms write={6}/{7} read={8} `"{9}`" close={10}" -f $resource, ($text -replace "`n", "\n"), $termChar, $defaultTermEn, $timeout, $watch.ElapsedMilliseconds, $writeStatus, $count, $readStatus, $reply, $closeStatus
  }
}
