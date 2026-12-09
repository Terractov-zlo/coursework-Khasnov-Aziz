$ErrorActionPreference = 'Stop'
$projectPath = Split-Path -Parent $PSScriptRoot
$docsPath = Join-Path $projectPath 'docs'
$temporaryPath = Join-Path $env:LOCALAPPDATA 'InternetShopCoursework/documents'
New-Item -ItemType Directory -Path $temporaryPath -Force | Out-Null
$wordApp = New-Object -ComObject Word.Application
$wordApp.Visible = $false
$wordApp.DisplayAlerts = 0
try {
    $files = Get-ChildItem -LiteralPath $docsPath -Filter '*.docx' -File | Where-Object { -not $_.Name.StartsWith('~$') }
    foreach ($file in $files) {
        $temporaryDocx = Join-Path $temporaryPath ('report-' + $file.Length + '.docx')
        Copy-Item -LiteralPath $file.FullName -Destination $temporaryDocx -Force
        $document = $wordApp.Documents.Open($temporaryDocx, $false, $false)
        try {
            $document.Fields.Update() | Out-Null
            foreach ($toc in $document.TablesOfContents) {
                $toc.Update()
                $toc.Range.Font.Name = 'Times New Roman'
                $toc.Range.Font.Size = 12
                $toc.Range.ParagraphFormat.LineSpacingRule = 0
                $toc.Range.ParagraphFormat.SpaceBefore = 0
                $toc.Range.ParagraphFormat.SpaceAfter = 0
            }
            $document.Repaginate()
            foreach ($toc in $document.TablesOfContents) { $toc.UpdatePageNumbers() }
            $document.Repaginate()
            $count = $document.ComputeStatistics(2)
            $document.Save()
            Copy-Item -LiteralPath $temporaryDocx -Destination $file.FullName -Force
            $pages = @()
            for ($i = 1; $i -le $count; $i++) {
                $start = $document.GoTo(1,1,$i).Start
                if ($i -lt $count) { $end = $document.GoTo(1,1,($i+1)).Start } else { $end = $document.Content.End }
                $pages += [pscustomobject]@{ page=$i; text=$document.Range($start,$end).Text }
            }
            $pages | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath (Join-Path $docsPath ($file.BaseName+'.pages.json')) -Encoding UTF8
            Write-Output ($file.Name + ': ' + $count + ' pages')
        } finally { $document.Close(0) }
    }
} finally { $wordApp.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($wordApp) }
