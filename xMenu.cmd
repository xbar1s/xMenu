@echo off
setlocal
goto :launcher

::POWERSHELL_BEGIN
# Lagfixer by xbar1s
$ErrorActionPreference = 'Stop'
$RepositoryOwner = 'xbar1s'
$RepositoryName = 'xMenu'
$MaximumDownloadSize = 2GB

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Net.Http

function Write-Title {
    Clear-Host
    Write-Host ''
    Write-Host '  ==============================================' -ForegroundColor DarkCyan
    Write-Host '                    xMenu' -ForegroundColor Cyan
    Write-Host '                   by: ' -NoNewline -ForegroundColor Gray
    Write-Host 'xbar1s' -ForegroundColor Red
    Write-Host '  ==============================================' -ForegroundColor DarkCyan
    Write-Host ''
}

function Read-ArrowMenuChoice {
    param(
        [Parameter(Mandatory)][string]$Title,
        [Parameter(Mandatory)][string[]]$Options
    )

    $selectedIndex = 0
    while ($true) {
        Write-Title
        Write-Host $Title -ForegroundColor Cyan
        Write-Host ''
        for ($i = 0; $i -lt $Options.Count; $i++) {
            if ($i -eq $selectedIndex) {
                Write-Host "  > $($Options[$i])" -ForegroundColor Cyan
            }
            else {
                Write-Host "    $($Options[$i])" -ForegroundColor White
            }
        }
        Write-Host ''
        Write-Host 'Yukari/Asagi: gezin  Enter: sec' -ForegroundColor DarkGray

        $key = [Console]::ReadKey($true)
        switch ($key.Key) {
            'UpArrow' { $selectedIndex = ($selectedIndex - 1 + $Options.Count) % $Options.Count }
            'DownArrow' { $selectedIndex = ($selectedIndex + 1) % $Options.Count }
            'Enter' { return $selectedIndex }
        }
    }
}

function ConvertTo-DirectoryPath {
    param([Parameter(Mandatory)][string]$Path)

    $path = $Path.Trim()
    if ($path.Length -ge 2 -and $path[0] -eq '"' -and $path[$path.Length - 1] -eq '"') {
        $path = $path.Substring(1, $path.Length - 2).Trim()
    }
    if (-not [IO.Path]::IsPathRooted($path)) {
        throw 'Lutfen tam klasor yolunu yapistirin.'
    }

    $directory = [IO.Path]::GetFullPath($path)
    try {
        $item = Get-Item -LiteralPath $directory -Force -ErrorAction Stop
    }
    catch {
        throw "Klasor acilamadi: $($_.Exception.Message)"
    }
    if (-not $item.PSIsContainer) {
        throw "Girilen yol bir klasor degil: $directory"
    }
    return $directory
}

function Read-DirectoryPath {
    param([Parameter(Mandatory)][string]$Prompt)

    while ($true) {
        $path = (Read-Host $Prompt).Trim()
        if (-not $path) {
            return $null
        }
        try {
            return ConvertTo-DirectoryPath -Path $path
        }
        catch {
            Write-Host $_.Exception.Message -ForegroundColor Yellow
        }
    }
}

function Select-LarpDirectory {
    param([string]$Path)

    if ($PSBoundParameters.ContainsKey('Path')) {
        $directory = ConvertTo-DirectoryPath -Path $Path
    }
    else {
        $directory = Read-DirectoryPath -Prompt 'Larp klasor yolunu yapistirin (iptal icin bos Enter)'
    }
    if (-not $directory) {
        return $null
    }

    $nestedLarp = Join-Path $directory 'Larp'
    $selectedName = [IO.Path]::GetFileName($directory.TrimEnd([IO.Path]::DirectorySeparatorChar))
    if (-not [string]::Equals($selectedName, 'Larp', [StringComparison]::OrdinalIgnoreCase) -and
        [IO.Directory]::Exists($nestedLarp)) {
        $directory = $nestedLarp
    }
    return [IO.Path]::GetFullPath($directory)
}

function Select-VodkaDirectory {
    param([string]$Path)

    $appData = [Environment]::GetFolderPath([Environment+SpecialFolder]::ApplicationData)
    if (-not $appData) {
        throw 'Roaming AppData klasoru bulunamadi.'
    }

    $expectedDirectory = Join-Path $appData 'app.skuza.vodka'
    $expectedDirectory = [IO.Path]::GetFullPath($expectedDirectory)
    try {
        $expectedItem = Get-Item -LiteralPath $expectedDirectory -Force -ErrorAction Stop
    }
    catch {
        throw "Vodka klasorune erisilemiyor: $expectedDirectory. $($_.Exception.Message)"
    }
    if (-not $expectedItem.PSIsContainer) {
        throw "Vodka yolu bir klasor degil: $expectedDirectory"
    }

    if ($PSBoundParameters.ContainsKey('Path')) {
        $directory = ConvertTo-DirectoryPath -Path $Path
    }
    else {
        $directory = Read-DirectoryPath -Prompt 'AppData\Roaming\app.skuza.vodka klasor yolunu yapistirin (iptal icin bos Enter)'
    }
    if (-not $directory) {
        return $null
    }

    if (-not [string]::Equals($directory, $expectedDirectory, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Lutfen su klasor yolunu girin: $expectedDirectory"
    }
    return $directory
}

function Select-VodkaDirectoryFromMenu {
    while ($true) {
        Write-Title
        Write-Host 'Vodka klasorunu secin' -ForegroundColor Cyan
        Write-Host ''
        Write-Host '  1. Vodka Klasorunu sec' -ForegroundColor White
        Write-Host '  0. Geri' -ForegroundColor DarkGray
        Write-Host ''
        Write-Host 'Hedef: AppData\Roaming\app.skuza.vodka' -ForegroundColor Gray
        Write-Host ''
        $choice = Read-Host 'Seciminiz (veya Vodka klasor yolunu yapistirin)'

        switch ($choice) {
            '1' { return Select-VodkaDirectory }
            '0' { return $null }
            default {
                try {
                    return Select-VodkaDirectory -Path $choice
                }
                catch {
                    Write-Host $_.Exception.Message -ForegroundColor Yellow
                }
            }
        }
    }
}

function Get-RepositoryTree {
    $headers = @{
        'User-Agent' = 'xMenu-by-xbar1s'
        'Accept' = 'application/vnd.github+json'
    }
    $apiRoot = "https://api.github.com/repos/$RepositoryOwner/$RepositoryName"
    $repository = Invoke-RestMethod -Uri $apiRoot -Headers $headers
    $branch = [string]$repository.default_branch
    if (-not $branch) {
        throw 'GitHub deposunun varsayilan branch bilgisi alinamadi.'
    }

    $encodedBranch = [Uri]::EscapeDataString($branch)
    $tree = Invoke-RestMethod -Uri "$apiRoot/git/trees/$encodedBranch`?recursive=1" -Headers $headers
    if ($tree.truncated) {
        throw 'GitHub dosya agaci kesilmis. Kurulum guvenli sekilde durduruldu.'
    }

    return [pscustomobject]@{
        Branch = $branch
        Tree = $tree.tree
    }
}

function Get-RepositoryFiles {
    $repositoryTree = Get-RepositoryTree
    $files = [Collections.Generic.List[object]]::new()
    [long]$totalSize = 0
    foreach ($item in $repositoryTree.Tree) {
        if ($item.type -ne 'blob') { continue }
        $path = [string]$item.path
        $isLaunch = $path -ceq 'Larp/bin/launch.ps1'
        $isStreamline = $path.StartsWith('Larp/bin/streamline/', [StringComparison]::Ordinal)
        $isMfg = $path.StartsWith('Larp/mfg/', [StringComparison]::Ordinal)
        if (-not ($isLaunch -or $isStreamline -or $isMfg)) { continue }
        if ($item.mode -eq '120000') {
            throw "Repo'da sembolik baglanti var; yukleme durduruldu: $path"
        }

        $relativePath = $path.Substring(5).Replace('/', [IO.Path]::DirectorySeparatorChar)
        $totalSize += [long]$item.size
        if ($totalSize -gt $MaximumDownloadSize) {
            throw 'Repo dosyalarinin toplam boyutu 2 GB sinirini asiyor.'
        }
        $encodedPath = (($path -split '/') | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/'
        $encodedBranch = [Uri]::EscapeDataString($repositoryTree.Branch)
        $files.Add([pscustomobject]@{
            RelativePath = $relativePath
            RepositoryPath = $path
            Size = [long]$item.size
            DownloadUrl = "https://raw.githubusercontent.com/$RepositoryOwner/$RepositoryName/$encodedBranch/$encodedPath"
        })
    }

    if (-not ($files | Where-Object { $_.RepositoryPath -ceq 'Larp/bin/launch.ps1' })) {
        throw "Repo'da Larp/bin/launch.ps1 bulunamadi."
    }
    if (-not ($files | Where-Object { $_.RepositoryPath.StartsWith('Larp/bin/streamline/', [StringComparison]::Ordinal) })) {
        throw "Repo'da Larp/bin/streamline dosyalari bulunamadi."
    }
    if (-not ($files | Where-Object { $_.RepositoryPath.StartsWith('Larp/mfg/', [StringComparison]::Ordinal) })) {
        throw "Repo'da Larp/mfg dosyalari bulunamadi."
    }
    return ,$files
}

function Get-RepositorySaveFiles {
    $repositoryTree = Get-RepositoryTree
    $prefix = 'Save %100/'
    $files = [Collections.Generic.List[object]]::new()
    [long]$totalSize = 0

    foreach ($item in $repositoryTree.Tree) {
        if ($item.type -ne 'blob') { continue }
        $path = [string]$item.path
        if (-not $path.StartsWith($prefix, [StringComparison]::Ordinal)) { continue }
        if ($item.mode -eq '120000') {
            throw "Repo'da sembolik baglanti var; save yuklemesi durduruldu: $path"
        }

        $relativePath = $path.Substring($prefix.Length).Replace('/', [IO.Path]::DirectorySeparatorChar)
        $totalSize += [long]$item.size
        if ($totalSize -gt $MaximumDownloadSize) {
            throw 'Save dosyalarinin toplam boyutu 2 GB sinirini asiyor.'
        }
        $encodedPath = (($path -split '/') | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/'
        $encodedBranch = [Uri]::EscapeDataString($repositoryTree.Branch)
        $files.Add([pscustomobject]@{
            RelativePath = $relativePath
            RepositoryPath = $path
            Size = [long]$item.size
            DownloadUrl = "https://raw.githubusercontent.com/$RepositoryOwner/$RepositoryName/$encodedBranch/$encodedPath"
        })
    }

    if ($files.Count -eq 0) {
        throw "Repo'da 'Save %100' klasorunde indirilecek dosya bulunamadi."
    }
    return ,$files
}

function Get-RepositoryTurkishPatchFiles {
    $repositoryTree = Get-RepositoryTree
    $prefix = 'tr_yama/'
    $files = [Collections.Generic.List[object]]::new()
    [long]$totalSize = 0

    foreach ($item in $repositoryTree.Tree) {
        if ($item.type -ne 'blob') { continue }
        $path = [string]$item.path
        $isTranslationFile = $path.StartsWith($prefix, [StringComparison]::Ordinal)
        $isLoader = $path -ceq 'winmm.dll'
        if (-not ($isTranslationFile -or $isLoader)) { continue }
        if ($item.mode -eq '120000') {
            throw "Repo'da sembolik baglanti var; Turkce yama yuklemesi durduruldu: $path"
        }

        $relativePath = if ($isTranslationFile) {
            $path.Replace('/', [IO.Path]::DirectorySeparatorChar)
        }
        else {
            $path
        }
        $totalSize += [long]$item.size
        if ($totalSize -gt $MaximumDownloadSize) {
            throw 'Turkce yama dosyalarinin toplam boyutu 2 GB sinirini asiyor.'
        }
        $encodedPath = (($path -split '/') | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/'
        $encodedBranch = [Uri]::EscapeDataString($repositoryTree.Branch)
        $files.Add([pscustomobject]@{
            RelativePath = $relativePath
            RepositoryPath = $path
            Size = [long]$item.size
            DownloadUrl = "https://raw.githubusercontent.com/$RepositoryOwner/$RepositoryName/$encodedBranch/$encodedPath"
        })
    }

    if (-not ($files | Where-Object { $_.RepositoryPath -ceq 'winmm.dll' })) {
        throw "Repo'da winmm.dll bulunamadi."
    }
    if (-not ($files | Where-Object { $_.RepositoryPath -ceq 'tr_yama/tr_yama.ini' })) {
        throw "Repo'da tr_yama/tr_yama.ini bulunamadi."
    }
    return ,$files
}

function Get-TargetPath {
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][string]$RelativePath
    )

    $path = $RelativePath.Replace('/', '\')
    if ([IO.Path]::IsPathRooted($path) -or
        $path.Contains(':') -or
        ($path.Split('\') | Where-Object { $_ -in @('', '.', '..') })) {
        throw "Gecersiz hedef dosya yolu: $RelativePath"
    }

    $rootPath = [IO.Path]::GetFullPath($Root).TrimEnd([IO.Path]::DirectorySeparatorChar) +
        [IO.Path]::DirectorySeparatorChar
    $target = [IO.Path]::GetFullPath([IO.Path]::Combine($rootPath, $path))
    if (-not $target.StartsWith($rootPath, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Hedef klasorunun disina cikiyor: $RelativePath"
    }

    $binPath = [IO.Path]::GetFullPath([IO.Path]::Combine($Root, 'bin')).TrimEnd([IO.Path]::DirectorySeparatorChar)
    $probe = [IO.Path]::GetDirectoryName($target)
    while ($probe -and -not [string]::Equals(
        $probe.TrimEnd([IO.Path]::DirectorySeparatorChar),
        $rootPath.TrimEnd([IO.Path]::DirectorySeparatorChar),
        [StringComparison]::OrdinalIgnoreCase
    )) {
        if ([IO.File]::Exists($probe)) {
            throw "Hedef yolun bir parcasi dosya: $probe"
        }
        if ([IO.Directory]::Exists($probe)) {
            $attributes = (Get-Item -LiteralPath $probe -Force).Attributes
            if (($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
                if (-not [string]::Equals(
                    $probe.TrimEnd([IO.Path]::DirectorySeparatorChar),
                    $binPath,
                    [StringComparison]::OrdinalIgnoreCase
                )) {
                    throw "Hedef yolda junction veya sembolik baglanti var: $probe"
                }
                if (-not [IO.Directory]::Exists($probe)) {
                    throw "Larp\bin junction hedefi bulunamadi veya klasor degil: $probe"
                }
            }
        }
        $parent = [IO.Path]::GetDirectoryName($probe)
        if ($parent -eq $probe) { break }
        $probe = $parent
    }

    if ([IO.File]::Exists($target) -or [IO.Directory]::Exists($target)) {
        $attributes = (Get-Item -LiteralPath $target -Force).Attributes
        if (($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw "Hedef junction veya sembolik baglanti: $target"
        }
    }
    return $target
}

function Download-RepositoryFiles {
    param(
        [Parameter(Mandatory)][object[]]$Files,
        [Parameter(Mandatory)][string]$Stage
    )

    $client = [System.Net.Http.HttpClient]::new()
    $client.DefaultRequestHeaders.UserAgent.ParseAdd('xMenu-by-xbar1s')
    $client.Timeout = [TimeSpan]::FromMinutes(10)
    [long]$totalSize = ($Files | Measure-Object -Property Size -Sum).Sum
    [long]$totalReceived = 0

    try {
        foreach ($file in $Files) {
            $destination = Get-TargetPath -Root $Stage -RelativePath $file.RelativePath
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destination)) | Out-Null
            $response = $null
            $inputStream = $null
            $outputStream = $null
            try {
                $response = $client.GetAsync(
                    $file.DownloadUrl,
                    [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead
                ).GetAwaiter().GetResult()
                $null = $response.EnsureSuccessStatusCode()
                $inputStream = $response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
                $outputStream = [IO.File]::Open($destination, [IO.FileMode]::Create, [IO.FileAccess]::Write)
                $buffer = New-Object byte[] 65536
                [long]$fileReceived = 0

                while (($read = $inputStream.Read($buffer, 0, $buffer.Length)) -gt 0) {
                    $outputStream.Write($buffer, 0, $read)
                    $fileReceived += $read
                    $percent = if ($totalSize -gt 0) {
                        [int][Math]::Min(100, (($totalReceived + $fileReceived) * 100 / $totalSize))
                    }
                    else { 100 }
                    $status = '{0} ({1:N0}/{2:N0} KB)' -f $file.RelativePath, ($fileReceived / 1KB), ($file.Size / 1KB)
                    Write-Progress -Activity 'xMenu - Yukleniyor' -Status $status -PercentComplete $percent
                }

                $totalReceived += $fileReceived
                if ($fileReceived -ne $file.Size) {
                    throw "Indirilen dosyanin boyutu beklenenle eslesmiyor: $($file.RelativePath)"
                }
            }
            finally {
                if ($outputStream) { $outputStream.Dispose() }
                if ($inputStream) { $inputStream.Dispose() }
                if ($response) { $response.Dispose() }
            }
        }
    }
    finally {
        Write-Progress -Activity 'xMenu - Yukleniyor' -Completed
        $client.Dispose()
    }
}

function Add-DirectoryItems {
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][string]$RelativePath,
        [Parameter(Mandatory)][AllowEmptyCollection()][Collections.Generic.List[object]]$Items
    )

    $directory = Get-TargetPath -Root $Root -RelativePath $RelativePath
    if (-not [IO.Directory]::Exists($directory)) { return }
    $Items.Add([pscustomobject]@{ Type = 'Directory'; RelativePath = $RelativePath })

    foreach ($child in Get-ChildItem -LiteralPath $directory -Force) {
        if (($child.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw "Yedekleme hedefinde junction veya sembolik baglanti var: $($child.FullName)"
        }
        $childRelative = Join-Path $RelativePath $child.Name
        if ($child.PSIsContainer) {
            Add-DirectoryItems -Root $Root -RelativePath $childRelative -Items $Items
        }
        else {
            $Items.Add([pscustomobject]@{ Type = 'File'; RelativePath = $childRelative })
        }
    }
}

function Get-ExistingTargetItems {
    param([Parameter(Mandatory)][string]$Root)

    $items = [Collections.Generic.List[object]]::new()
    Add-DirectoryItems -Root $Root -RelativePath 'bin\streamline' -Items $items
    $launch = Get-TargetPath -Root $Root -RelativePath 'bin\launch.ps1'
    if ([IO.File]::Exists($launch)) {
        $items.Add([pscustomobject]@{ Type = 'File'; RelativePath = 'bin\launch.ps1' })
    }
    Add-DirectoryItems -Root $Root -RelativePath 'mfg' -Items $items
    return ,$items
}

function New-BackupArchive {
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][object[]]$Items
    )

    $backupPath = Join-Path $Root ("xMenu-Backup-{0}.zip" -f (Get-Date -Format 'yyyyMMdd-HHmmssfff'))
    $archive = $null
    try {
        $archive = [IO.Compression.ZipFile]::Open($backupPath, [IO.Compression.ZipArchiveMode]::Create)
        foreach ($item in $Items) {
            $target = Get-TargetPath -Root $Root -RelativePath $item.RelativePath
            $entryName = $item.RelativePath.Replace('\', '/')
            if ($item.Type -eq 'Directory') {
                $archive.CreateEntry("$entryName/") | Out-Null
            }
            else {
                [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                    $archive,
                    $target,
                    $entryName,
                    [IO.Compression.CompressionLevel]::Optimal
                ) | Out-Null
            }
        }
        $archive.Dispose()
        $archive = $null
        return $backupPath
    }
    catch {
        if ($archive) { $archive.Dispose() }
        if ([IO.File]::Exists($backupPath)) {
            Remove-Item -LiteralPath $backupPath -Force
        }
        throw
    }
}

function Remove-ScopedPath {
    param([Parameter(Mandatory)][string]$Path)

    if ([IO.Directory]::Exists($Path)) {
        Remove-Item -LiteralPath $Path -Recurse -Force
    }
    elseif ([IO.File]::Exists($Path)) {
        Remove-Item -LiteralPath $Path -Force
    }
}

function Install-LarpFiles {
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][string]$Stage,
        [Parameter(Mandatory)][object[]]$Files,
        [Parameter(Mandatory)][bool]$BackupEnabled
    )

    $items = Get-ExistingTargetItems -Root $Root
    $backupPath = $null
    if ($BackupEnabled -and $items.Count -gt 0) {
        $backupPath = New-BackupArchive -Root $Root -Items $items.ToArray()
    }

    $scopes = @('bin\streamline', 'bin\launch.ps1', 'mfg')
    $transaction = Join-Path $Root ('.xmenu-transaction-' + [Guid]::NewGuid().ToString('N'))
    $originalRoot = Join-Path $transaction 'original'
    [IO.Directory]::CreateDirectory($originalRoot) | Out-Null
    $moved = [Collections.Generic.List[string]]::new()
    $installed = [Collections.Generic.List[string]]::new()
    $preserveTransaction = $false

    try {
        foreach ($relativePath in $scopes) {
            $target = Get-TargetPath -Root $Root -RelativePath $relativePath
            if ([IO.Directory]::Exists($target) -or [IO.File]::Exists($target)) {
                $savedPath = Join-Path $originalRoot $relativePath
                [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($savedPath)) | Out-Null
                Move-Item -LiteralPath $target -Destination $savedPath
                $moved.Add($relativePath)
            }
        }

        foreach ($relativePath in $scopes) {
            $source = Get-TargetPath -Root $Stage -RelativePath $relativePath
            if (-not [IO.Directory]::Exists($source) -and -not [IO.File]::Exists($source)) {
                throw "Repo arsivinde beklenen hedef yok: $relativePath"
            }
            $target = Get-TargetPath -Root $Root -RelativePath $relativePath
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
            $installed.Add($relativePath)
            if ([IO.Directory]::Exists($source)) {
                Copy-Item -LiteralPath $source -Destination $target -Recurse -Force | Out-Null
            }
            else {
                [IO.File]::Copy($source, $target, $true)
            }
        }
    }
    catch {
        $installError = $_.Exception.Message
        $rollbackErrors = [Collections.Generic.List[string]]::new()
        for ($i = $installed.Count - 1; $i -ge 0; $i--) {
            try {
                Remove-ScopedPath -Path (Get-TargetPath -Root $Root -RelativePath $installed[$i])
            }
            catch {
                $rollbackErrors.Add($_.Exception.Message)
            }
        }
        for ($i = $moved.Count - 1; $i -ge 0; $i--) {
            $relativePath = $moved[$i]
            try {
                $savedPath = Join-Path $originalRoot $relativePath
                if ([IO.Directory]::Exists($savedPath) -or [IO.File]::Exists($savedPath)) {
                    $target = Get-TargetPath -Root $Root -RelativePath $relativePath
                    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
                    Move-Item -LiteralPath $savedPath -Destination $target
                }
            }
            catch {
                $rollbackErrors.Add($_.Exception.Message)
            }
        }
        if ($rollbackErrors.Count -gt 0) {
            $preserveTransaction = $true
            throw "Kurulum basarisiz oldu ve geri alma hatalari olustu. Kurtarma dosyalari: $transaction. $($rollbackErrors -join '; ')"
        }
        throw "Kurulum basarisiz oldu; eski dosyalar geri yuklendi. $installError"
    }
    finally {
        if (-not $preserveTransaction -and [IO.Directory]::Exists($transaction)) {
            Remove-Item -LiteralPath $transaction -Recurse -Force
        }
    }

    return [pscustomobject]@{ Count = $Files.Count; BackupPath = $backupPath }
}

function Read-BackupChoice {
    param([Parameter(Mandatory)][string]$Prompt)

    while ($true) {
        $answer = (Read-Host "$Prompt (E/H; Enter=E)").Trim().ToLowerInvariant()
        if (-not $answer -or $answer -match '^(e|evet|y|yes)$') {
            return $true
        }
        if ($answer -match '^(h|hayir|n|no)$') {
            return $false
        }
        Write-Host 'Lutfen E veya H girin.' -ForegroundColor Yellow
    }
}

function Start-Install {
    param([Parameter(Mandatory)][string]$Root)

    $stage = Join-Path ([IO.Path]::GetTempPath()) ('xMenu-stage-' + [Guid]::NewGuid().ToString('N'))
    [IO.Directory]::CreateDirectory($stage) | Out-Null
    try {
        Write-Host 'GitHub dosyalari listeleniyor...' -ForegroundColor Cyan
        $files = Get-RepositoryFiles
        Write-Host ("{0} dosya indiriliyor..." -f $files.Count) -ForegroundColor Cyan
        Download-RepositoryFiles -Files $files.ToArray() -Stage $stage

        Write-Host ''
        Write-Host ("Degistirilecek dosyalar ({0}):" -f $files.Count) -ForegroundColor Yellow
        foreach ($file in $files) {
            Write-Host "  xMenu\$($file.RelativePath)" -ForegroundColor Gray
        }
        Write-Host ''
        $backupEnabled = Read-BackupChoice -Prompt 'Degistirilecek performans dosyalari yedeklensin mi?'

        Write-Host 'Dosyalar degistiriliyor...' -ForegroundColor Cyan
        $result = Install-LarpFiles -Root $Root -Stage $stage -Files $files.ToArray() -BackupEnabled $backupEnabled
        Write-Host ("Tamamlandi: {0} repo dosyasi yerlestirildi." -f $result.Count) -ForegroundColor Green
        if ($result.BackupPath) {
            Write-Host "Yedek: $($result.BackupPath)" -ForegroundColor Green
        }
        elseif ($backupEnabled) {
            Write-Host 'Yedeklenecek eski hedef dosya yoktu.' -ForegroundColor Gray
        }
        else {
            Write-Host 'Kalici yedek olusturulmadi.' -ForegroundColor Gray
        }
    }
    finally {
        if ([IO.Directory]::Exists($stage)) {
            Remove-Item -LiteralPath $stage -Recurse -Force
        }
    }
}

function Install-SaveFiles {
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][string]$Stage,
        [Parameter(Mandatory)][object[]]$Files,
        [Parameter(Mandatory)][bool]$BackupEnabled,
        [string]$TargetLabel = 'Larp\data'
    )

    $dataPath = Get-TargetPath -Root $Root -RelativePath 'data'
    if ([IO.File]::Exists($dataPath)) {
        throw "$TargetLabel bir klasor degil; save yuklemesi durduruldu: $dataPath"
    }

    $existingItems = [Collections.Generic.List[object]]::new()
    Add-DirectoryItems -Root $Root -RelativePath 'data' -Items $existingItems
    $backupPath = $null
    if ($BackupEnabled -and $existingItems.Count -gt 0) {
        $backupPath = New-BackupArchive -Root $Root -Items $existingItems.ToArray()
    }

    $transaction = Join-Path $Root ('.xmenu-save-transaction-' + [Guid]::NewGuid().ToString('N'))
    $originalPath = Join-Path $transaction 'original\data'
    [IO.Directory]::CreateDirectory($transaction) | Out-Null
    $hadOriginal = $false
    $preserveTransaction = $false

    try {
        if ([IO.Directory]::Exists($dataPath)) {
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($originalPath)) | Out-Null
            Move-Item -LiteralPath $dataPath -Destination $originalPath
            $hadOriginal = $true
        }

        [IO.Directory]::CreateDirectory($dataPath) | Out-Null
        foreach ($file in $Files) {
            $source = Get-TargetPath -Root $Stage -RelativePath $file.RelativePath
            $destination = Get-TargetPath -Root $dataPath -RelativePath $file.RelativePath
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destination)) | Out-Null
            [IO.File]::Copy($source, $destination, $true)
        }
    }
    catch {
        $installError = $_.Exception.Message
        $rollbackErrors = [Collections.Generic.List[string]]::new()
        try {
            Remove-ScopedPath -Path $dataPath
        }
        catch {
            $rollbackErrors.Add($_.Exception.Message)
        }
        if ($hadOriginal) {
            try {
                Move-Item -LiteralPath $originalPath -Destination $dataPath
            }
            catch {
                $rollbackErrors.Add($_.Exception.Message)
            }
        }
        if ($rollbackErrors.Count -gt 0) {
            $preserveTransaction = $true
            throw "Save yuklemesi basarisiz oldu ve geri alma hatalari olustu. Kurtarma dosyalari: $transaction. $($rollbackErrors -join '; ')"
        }
        throw "Save yuklemesi basarisiz oldu; eski data klasoru geri yuklendi. $installError"
    }
    finally {
        if (-not $preserveTransaction -and [IO.Directory]::Exists($transaction)) {
            Remove-Item -LiteralPath $transaction -Recurse -Force
        }
    }

    return [pscustomobject]@{ Count = $Files.Count; BackupPath = $backupPath }
}

function Start-InstallSave {
    param(
        [Parameter(Mandatory)][string]$Root,
        [string]$TargetLabel = 'Larp\data'
    )

    $stage = Join-Path ([IO.Path]::GetTempPath()) ('xMenu-save-stage-' + [Guid]::NewGuid().ToString('N'))
    [IO.Directory]::CreateDirectory($stage) | Out-Null
    try {
        Write-Host "GitHub deposundaki 'Save %100' dosyalari listeleniyor..." -ForegroundColor Cyan
        $files = Get-RepositorySaveFiles
        Write-Host ("{0} save dosyasi indiriliyor..." -f $files.Count) -ForegroundColor Cyan
        Download-RepositoryFiles -Files $files.ToArray() -Stage $stage

        Write-Host ''
        Write-Host ("{0} klasoru {1} repo dosyasiyla degistirilecek." -f $TargetLabel, $files.Count) -ForegroundColor Yellow
        $backupEnabled = Read-BackupChoice -Prompt 'Mevcut save dosyalari yedeklensin mi?'

        Write-Host "$TargetLabel klasoru degistiriliyor..." -ForegroundColor Cyan
        $result = Install-SaveFiles -Root $Root -Stage $stage -Files $files.ToArray() -BackupEnabled $backupEnabled -TargetLabel $TargetLabel
        Write-Host ("Tamamlandi: {0} save dosyasi {1} klasorune yerlestirildi." -f $result.Count, $TargetLabel) -ForegroundColor Green
        if ($result.BackupPath) {
            Write-Host "Yedek: $($result.BackupPath)" -ForegroundColor Green
        }
        elseif ($backupEnabled) {
            Write-Host 'Yedeklenecek eski save dosyasi yoktu.' -ForegroundColor Gray
        }
        else {
            Write-Host 'Save yedegi olusturulmadi.' -ForegroundColor Gray
        }
    }
    finally {
        if ([IO.Directory]::Exists($stage)) {
            Remove-Item -LiteralPath $stage -Recurse -Force
        }
    }
}

function Show-GuideRows {
    param(
        [Parameter(Mandatory)][string]$GuidePath,
        [Parameter(Mandatory)][string]$Title,
        [Parameter(Mandatory)][string[]]$Patterns
    )

    if (-not [IO.File]::Exists($GuidePath)) {
        throw "Olası Hatalar.md bulunamadi: $GuidePath"
    }

    $lines = [IO.File]::ReadAllLines($GuidePath, [Text.Encoding]::UTF8)
    $matchedRows = [Collections.Generic.List[string]]::new()
    foreach ($line in $lines) {
        if ($line -notmatch '^\|') { continue }
        if ($line -match '\bIntel\b') { continue }
        foreach ($pattern in $Patterns) {
            if ($line -match $pattern) {
                $matchedRows.Add($line)
                break
            }
        }
    }

    Write-Title
    Write-Host $Title -ForegroundColor Cyan
    Write-Host ''
    if ($matchedRows.Count -eq 0) {
        Write-Host 'Bu VRAM grubu icin Olası Hatalar.md dosyasinda cozum satiri yok.' -ForegroundColor Yellow
    }
    else {
        foreach ($line in $matchedRows) {
            $cells = $line.Trim('|').Split('|') | ForEach-Object { $_.Trim() }
            Write-Host '----------------------------------------------' -ForegroundColor DarkGray
            foreach ($cell in $cells) {
                if ($cell) {
                    Write-Host "  $cell" -ForegroundColor White
                }
            }
        }
        Write-Host '----------------------------------------------' -ForegroundColor DarkGray
    }
    Write-Host ''
    [void](Read-Host 'Hata secimlerine donmek icin Enter')
}

function Show-BreakpointErrors {
    param([Parameter(Mandatory)][string]$GuidePath)

    while ($true) {
        Write-Title
        Write-Host 'ENGINE BREAKPOINT / ASSERTION - CRASH OFFSET SECIN' -ForegroundColor Cyan
        Write-Host ''
        Write-Host '  1. +0x3e42541 - Baslik ekranindan sonra crash (eksik ttdb_graphics.ttpf)' -ForegroundColor White
        Write-Host '  2. +0x247af2d - Cozunurluk degisikliginden sonra acilista crash' -ForegroundColor White
        Write-Host '  3. +0x2219650 - Series S boot ekraninda crash (native DLAA)' -ForegroundColor White
        Write-Host '  4. +0x2237178 / +0x2237320 - Paket mount hatasi' -ForegroundColor White
        Write-Host '  5. +0x1ce6e13 / +0x29defb1 - Bozuk veya eksik RPF dosyasi' -ForegroundColor White
        Write-Host '  6. Offset listede yok - Genel tani bilgisi' -ForegroundColor White
        Write-Host '  0. Onceki menu' -ForegroundColor DarkGray
        Write-Host ''
        $choice = Read-Host 'Seciminiz'

        switch ($choice) {
            { $_ -in '1', '2', '3', '4', '5', '6' } {
                try {
                    $patterns = switch ($choice) {
                        '1' { @('\+0x3e42541') }
                        '2' { @('\+0x247af2d') }
                        '3' { @('\+0x2219650') }
                        '4' { @('\+0x2237178') }
                        '5' { @('\+0x1ce6e13') }
                        '6' { @('-2147483645') }
                    }
                    Show-GuideRows -GuidePath $GuidePath -Title 'CRASH OFFSET COZUMU' -Patterns $patterns
                }
                catch {
                    Write-Host ''
                    Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
                }
            }
            '0' { return }
            default {
                Write-Host 'Gecersiz secim.' -ForegroundColor Yellow
                Start-Sleep -Seconds 1
            }
        }
    }
}

function Install-TurkishPatchFiles {
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][string]$Stage,
        [Parameter(Mandatory)][object[]]$Files
    )

    $modsPath = Get-TargetPath -Root $Root -RelativePath 'mods'
    if ([IO.File]::Exists($modsPath)) {
        throw "mods bir klasor degil; Turkce yama yuklemesi durduruldu: $modsPath"
    }

    $translationPath = Get-TargetPath -Root $Root -RelativePath 'mods\tr_yama'
    $loaderPath = Get-TargetPath -Root $Root -RelativePath 'mods\winmm.dll'
    if ([IO.File]::Exists($translationPath)) {
        throw "mods\tr_yama bir klasor degil: $translationPath"
    }
    if ([IO.Directory]::Exists($loaderPath)) {
        throw "mods\winmm.dll bir dosya degil: $loaderPath"
    }

    $existingItems = [Collections.Generic.List[object]]::new()
    Add-DirectoryItems -Root $Root -RelativePath 'mods\tr_yama' -Items $existingItems
    if ([IO.File]::Exists($loaderPath)) {
        $existingItems.Add([pscustomobject]@{ Type = 'File'; RelativePath = 'mods\winmm.dll' })
    }
    $backupPath = $null
    if ($existingItems.Count -gt 0) {
        $backupPath = New-BackupArchive -Root $Root -Items $existingItems.ToArray()
    }

    $stagedTranslation = Get-TargetPath -Root $Stage -RelativePath 'tr_yama'
    $stagedLoader = Get-TargetPath -Root $Stage -RelativePath 'winmm.dll'
    if (-not [IO.Directory]::Exists($stagedTranslation) -or -not [IO.File]::Exists($stagedLoader)) {
        throw "Indirilen Turkce yama arsivinde tr_yama klasoru veya winmm.dll eksik."
    }

    $scopes = @('mods\tr_yama', 'mods\winmm.dll')
    $transaction = Join-Path $Root ('.xmenu-turkish-transaction-' + [Guid]::NewGuid().ToString('N'))
    $originalRoot = Join-Path $transaction 'original'
    [IO.Directory]::CreateDirectory($transaction) | Out-Null
    $moved = [Collections.Generic.List[string]]::new()
    $installed = [Collections.Generic.List[string]]::new()
    $hadModsDirectory = [IO.Directory]::Exists($modsPath)
    $preserveTransaction = $false

    try {
        foreach ($relativePath in $scopes) {
            $target = Get-TargetPath -Root $Root -RelativePath $relativePath
            if ([IO.Directory]::Exists($target) -or [IO.File]::Exists($target)) {
                $savedPath = Join-Path $originalRoot $relativePath
                [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($savedPath)) | Out-Null
                Move-Item -LiteralPath $target -Destination $savedPath
                $moved.Add($relativePath)
            }
        }

        [IO.Directory]::CreateDirectory($modsPath) | Out-Null
        foreach ($relativePath in $scopes) {
            $sourceRelativePath = $relativePath.Substring(5)
            $source = Get-TargetPath -Root $Stage -RelativePath $sourceRelativePath
            $target = Get-TargetPath -Root $Root -RelativePath $relativePath
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
            $installed.Add($relativePath)
            if ([IO.Directory]::Exists($source)) {
                Copy-Item -LiteralPath $source -Destination $target -Recurse -Force | Out-Null
            }
            else {
                [IO.File]::Copy($source, $target, $true)
            }
        }
    }
    catch {
        $installError = $_.Exception.Message
        $rollbackErrors = [Collections.Generic.List[string]]::new()
        for ($i = $installed.Count - 1; $i -ge 0; $i--) {
            try {
                Remove-ScopedPath -Path (Get-TargetPath -Root $Root -RelativePath $installed[$i])
            }
            catch {
                $rollbackErrors.Add($_.Exception.Message)
            }
        }
        for ($i = $moved.Count - 1; $i -ge 0; $i--) {
            $relativePath = $moved[$i]
            try {
                $savedPath = Join-Path $originalRoot $relativePath
                if ([IO.Directory]::Exists($savedPath) -or [IO.File]::Exists($savedPath)) {
                    $target = Get-TargetPath -Root $Root -RelativePath $relativePath
                    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
                    Move-Item -LiteralPath $savedPath -Destination $target
                }
            }
            catch {
                $rollbackErrors.Add($_.Exception.Message)
            }
        }
        if ($rollbackErrors.Count -gt 0) {
            $preserveTransaction = $true
            throw "Turkce yama yuklemesi basarisiz oldu ve geri alma hatalari olustu. Kurtarma dosyalari: $transaction. $($rollbackErrors -join '; ')"
        }
        if (-not $hadModsDirectory -and [IO.Directory]::Exists($modsPath) -and
            -not (Get-ChildItem -LiteralPath $modsPath -Force | Select-Object -First 1)) {
            Remove-Item -LiteralPath $modsPath -Force
        }
        throw "Turkce yama yuklemesi basarisiz oldu; eski mod dosyalari geri yuklendi. $installError"
    }
    finally {
        if (-not $preserveTransaction -and [IO.Directory]::Exists($transaction)) {
            Remove-Item -LiteralPath $transaction -Recurse -Force
        }
    }

    return [pscustomobject]@{ Count = $Files.Count; BackupPath = $backupPath }
}

function Start-InstallTurkishPatch {
    param([Parameter(Mandatory)][string]$Root)

    $stage = Join-Path ([IO.Path]::GetTempPath()) ('xMenu-turkish-stage-' + [Guid]::NewGuid().ToString('N'))
    [IO.Directory]::CreateDirectory($stage) | Out-Null
    try {
        Write-Host "GitHub deposundaki 'tr_yama' ve winmm.dll dosyalari listeleniyor..." -ForegroundColor Cyan
        $files = Get-RepositoryTurkishPatchFiles
        Write-Host ("{0} Turkce yama dosyasi indiriliyor..." -f $files.Count) -ForegroundColor Cyan
        Download-RepositoryFiles -Files $files.ToArray() -Stage $stage

        Write-Host ''
        Write-Host ("mods\tr_yama ve mods\winmm.dll {0} repo dosyasiyla guncellenecek." -f $files.Count) -ForegroundColor Yellow
        $result = Install-TurkishPatchFiles -Root $Root -Stage $stage -Files $files.ToArray()
        Write-Host ("Tamamlandi: {0} Turkce yama dosyasi mods klasorune yerlestirildi." -f $result.Count) -ForegroundColor Green
        if ($result.BackupPath) {
            Write-Host "Onceki mod dosyalarinin yedegi: $($result.BackupPath)" -ForegroundColor Green
        }
        else {
            Write-Host 'Onceki mod dosyasi bulunmadigi icin yedek olusturulmadi.' -ForegroundColor Gray
        }
    }
    finally {
        if ([IO.Directory]::Exists($stage)) {
            Remove-Item -LiteralPath $stage -Recurse -Force
        }
    }
}

function Show-AllErrors {
    Start-Process -FilePath 'https://github.com/xbar1s/xMenu/blob/main/Hatalar/Hatalar.md'
}

function Invoke-Installer {
    $larpDirectory = $null
    while ($true) {
        Write-Title
        if ($larpDirectory) {
            Write-Host "Larp klasoru: $larpDirectory" -ForegroundColor Green
            Write-Host ''
        }

        if ($larpDirectory) {
            Write-Host '  1. Performans dosyalarini indir' -ForegroundColor White
            Write-Host '  2. %100 Save dosyasi' -ForegroundColor White
            Write-Host '  3. Turkce yama' -ForegroundColor White
            Write-Host '  4. Tum hatalar' -ForegroundColor White
        }
        else {
            Write-Host '  1. Larp klasorunu sec' -ForegroundColor White
        }
        Write-Host '  0. Geri' -ForegroundColor DarkGray
        Write-Host ''
        $prompt = if ($larpDirectory) { 'Seciminiz' } else { 'Seciminiz (veya Larp klasor yolunu yapistirin)' }
        $choice = Read-Host $prompt

        switch ($choice) {
            '1' {
                if (-not $larpDirectory) {
                    try {
                        $selectedDirectory = Select-LarpDirectory
                        if ($selectedDirectory) {
                            $larpDirectory = $selectedDirectory
                        }
                    }
                    catch {
                        Write-Host $_.Exception.Message -ForegroundColor Red
                        [void](Read-Host 'Devam etmek icin Enter')
                    }
                }
                else {
                    try {
                        Start-Install -Root $larpDirectory
                    }
                    catch {
                        Write-Host ''
                        Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
                    }
                    [void](Read-Host 'Ana menuye donmek icin Enter')
                }
            }
            '2' {
                if (-not $larpDirectory) { continue }
                try {
                    Start-InstallSave -Root $larpDirectory
                }
                catch {
                    Write-Host ''
                    Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
                }
                [void](Read-Host 'Ana menuye donmek icin Enter')
            }
            '3' {
                if (-not $larpDirectory) { continue }
                try {
                    Start-InstallTurkishPatch -Root $larpDirectory
                }
                catch {
                    Write-Host ''
                    Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
                }
                [void](Read-Host 'Ana menuye donmek icin Enter')
            }
            '4' {
                if (-not $larpDirectory) { continue }
                try {
                    Show-AllErrors
                }
                catch {
                    Write-Host ''
                    Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
                }
                [void](Read-Host 'Ana menuye donmek icin Enter')
            }
            '0' { return }
            default {
                if (-not $larpDirectory) {
                    try {
                        $selectedDirectory = Select-LarpDirectory -Path $choice
                        if ($selectedDirectory) {
                            $larpDirectory = $selectedDirectory
                        }
                    }
                    catch {
                        Write-Host $_.Exception.Message -ForegroundColor Red
                        [void](Read-Host 'Devam etmek icin Enter')
                    }
                }
                else {
                    Write-Host 'Gecersiz secim.' -ForegroundColor Yellow
                    Start-Sleep -Seconds 1
                }
            }
        }
    }
}

function Invoke-VodkaInstaller {
    try {
        $vodkaDirectory = Select-VodkaDirectoryFromMenu
        if (-not $vodkaDirectory) {
            return $false
        }
    }
    catch {
        Write-Host ''
        Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
        [void](Read-Host 'Ana menuye donmek icin Enter')
        return $false
    }

    while ($true) {
        Write-Title
        Write-Host "Vodka klasoru: $vodkaDirectory" -ForegroundColor Green
        Write-Host ''
        Write-Host '  1. %100 Save dosyasi' -ForegroundColor White
        Write-Host '  2. Turkce yama' -ForegroundColor White
        Write-Host '  3. Tum hatalar' -ForegroundColor White
        Write-Host '  0. Geri' -ForegroundColor DarkGray
        Write-Host ''
        $choice = Read-Host 'Seciminiz'

        switch ($choice) {
            '1' {
                try {
                    Start-InstallSave -Root $vodkaDirectory -TargetLabel 'app.skuza.vodka\data'
                }
                catch {
                    Write-Host ''
                    Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
                }
                [void](Read-Host 'Ana menuye donmek icin Enter')
            }
            '2' {
                try {
                    Start-InstallTurkishPatch -Root $vodkaDirectory
                }
                catch {
                    Write-Host ''
                    Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
                }
                [void](Read-Host 'Ana menuye donmek icin Enter')
            }
            '3' {
                try {
                    Show-AllErrors
                }
                catch {
                    Write-Host ''
                    Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
                }
                [void](Read-Host 'Ana menuye donmek icin Enter')
            }
            '0' { return $false }
            default {
                Write-Host 'Gecersiz secim.' -ForegroundColor Yellow
                Start-Sleep -Seconds 1
            }
        }
    }
}

function Invoke-LauncherSelection {
    while ($true) {
        $choice = Read-ArrowMenuChoice -Title 'Hangi baslaticiyi kullaniyorsunuz?' -Options @('Larp', 'Vodka', 'Cikis')

        switch ($choice) {
            0 {
                Invoke-Installer
            }
            1 {
                if (Invoke-VodkaInstaller) {
                    return
                }
            }
            2 { return }
        }
    }
}

try {
    Invoke-LauncherSelection
}
catch {
    Write-Host ''
    Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
::POWERSHELL_END

:launcher
title xMenu by xbar1s
color 0B
set "LAGFIXER_SELF=%~f0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "$identity=[Security.Principal.WindowsIdentity]::GetCurrent(); $principal=[Security.Principal.WindowsPrincipal]::new($identity); if(-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){try{$arguments='/d /c '+[char]34+[char]34+$env:LAGFIXER_SELF+[char]34+[char]34; Start-Process -FilePath $env:ComSpec -ArgumentList $arguments -Verb RunAs | Out-Null; exit 10}catch{Write-Host 'Yonetici izni alinamadi veya UAC istegi reddedildi.' -ForegroundColor Red; exit 1}}"
set "ELEVATION_RESULT=%ERRORLEVEL%"
if "%ELEVATION_RESULT%"=="10" exit /b 0
if not "%ELEVATION_RESULT%"=="0" (
    echo xMenu yonetici izni olmadan baslatilamadi.
    pause
    exit /b %ELEVATION_RESULT%
)
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "$text=[IO.File]::ReadAllText($env:LAGFIXER_SELF); $begin=$text.IndexOf('::POWERSHELL_BEGIN'); $end=$text.IndexOf('::POWERSHELL_END'); if($begin -lt 0 -or $end -le $begin){throw 'Embedded script markers missing.'}; $newline=$text.IndexOf([Environment]::NewLine,$begin); if($newline -lt 0){throw 'Embedded script is empty.'}; $code=$text.Substring($newline+[Environment]::NewLine.Length,$end-$newline-[Environment]::NewLine.Length); Invoke-Expression $code"
set "RESULT=%ERRORLEVEL%"
echo.
if "%RESULT%"=="0" (
    echo Islem tamamlandi.
) else (
    echo Islem hata koduyla sonlandi: %RESULT%
)
pause
exit /b %RESULT%