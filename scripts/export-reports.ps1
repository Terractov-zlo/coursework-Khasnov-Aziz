$ErrorActionPreference = 'Stop'
$projectPath = Split-Path -Parent $PSScriptRoot
$docsPath = Join-Path $projectPath 'docs'
$temporaryPath = Join-Path $env:LOCALAPPDATA 'InternetShopCoursework/documents'
New-Item -ItemType Directory -Path $temporaryPath -Force | Out-Null
$layoutPath = Join-Path $projectPath '.local/report-layout'
New-Item -ItemType Directory -Path $layoutPath -Force | Out-Null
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
            $tableLayout = @()
            foreach ($table in $document.Tables) {
                $rows = @()
                $bodyTextX=$null
                foreach ($row in $table.Rows) {
                    $first = $document.Range($row.Range.Start, ($row.Range.Start + 1))
                    $last = $document.Range(($row.Range.End - 1), $row.Range.End)
                    $rows += [pscustomobject]@{startPage=$first.Information(3); endPage=$last.Information(3)}
                    if ($null -eq $bodyTextX -and $row.Cells.Count -gt 1) {
                        $precedingWidth=0
                        foreach ($bodyCell in $row.Cells) {
                            if ($bodyCell.Range.ParagraphFormat.Alignment -eq 0) {
                                $bodyText=$document.Range($bodyCell.Range.Start,($bodyCell.Range.Start+1))
                                $bodyTextX=$bodyText.Information(5)-$precedingWidth
                                break
                            }
                            $precedingWidth+=$bodyCell.Width
                        }
                    }
                }
                $caption = $document.Range(($table.Range.Start - 2), ($table.Range.Start - 1))
                $tableLayout += [pscustomobject]@{caption=$table.Title; captionPage=$caption.Information(3); rows=$rows; leftIndentPoints=$table.Rows.LeftIndent; cellPaddingPoints=$table.LeftPadding; pageLeftPoints=$document.PageSetup.LeftMargin; firstBodyTextX=$bodyTextX}
            }
            $tableLayout | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $layoutPath ($file.BaseName+'.json')) -Encoding UTF8
            $figureLayout = @()
            foreach ($picture in $document.InlineShapes) {
                $imageRange=$picture.Range.Paragraphs.Item(1).Range
                $captionRange=$document.Range($imageRange.End,$document.Content.End).Paragraphs.Item(1).Range
                $noteRange=$document.Range($captionRange.End,$document.Content.End).Paragraphs.Item(1).Range
                $figureLayout += [pscustomobject]@{
                    caption=$captionRange.Text.Trim()
                    note=$noteRange.Text.Trim()
                    imagePage=$picture.Range.Information(3)
                    captionStartPage=$document.Range($captionRange.Start,($captionRange.Start+1)).Information(3)
                    captionEndPage=$document.Range(($captionRange.End-1),$captionRange.End).Information(3)
                    noteStartPage=$document.Range($noteRange.Start,($noteRange.Start+1)).Information(3)
                    noteEndPage=$document.Range(($noteRange.End-1),$noteRange.End).Information(3)
                }
            }
            $figureLayout | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $layoutPath ($file.BaseName+'.figures.json')) -Encoding UTF8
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
