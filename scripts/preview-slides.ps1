$ErrorActionPreference = 'Stop'
$projectPath = Split-Path -Parent $PSScriptRoot
$presentationPath = Get-ChildItem -LiteralPath (Join-Path $projectPath 'docs') -Filter '*.pptx' -File | Select-Object -First 1
$outputPath = Join-Path $projectPath '.local/slides-preview'
New-Item -ItemType Directory -Path $outputPath -Force | Out-Null
$application = New-Object -ComObject PowerPoint.Application
$application.DisplayAlerts = 1
try {
    $presentation = $application.Presentations.Open($presentationPath.FullName, $true, $false, $false)
    try {
        foreach ($slide in $presentation.Slides) {
            $slide.Export((Join-Path $outputPath ('slide-' + $slide.SlideIndex + '.png')), 'PNG', 1280, 720)
        }
        Write-Output ($presentation.Slides.Count.ToString() + ' slides exported for visual review')
    } finally { $presentation.Close() }
} finally { $application.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($application) }
