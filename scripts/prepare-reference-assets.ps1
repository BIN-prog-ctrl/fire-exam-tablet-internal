Add-Type -AssemblyName System.Drawing

$projectRoot = Split-Path -Parent $PSScriptRoot
$workspaceRoot = Split-Path -Parent $projectRoot
$assetRoot = Join-Path $projectRoot 'public\assets'
$desktopRoot = [Environment]::GetFolderPath('Desktop')
$loginSource = Get-ChildItem -Path $desktopRoot -Recurse -Filter 'IMG_9874.PNG' | Select-Object -First 1
$examSource = Join-Path $workspaceRoot 'exam_answer_card_compact_spacing.png'

if (-not $loginSource) {
    throw 'Cannot find IMG_9874.PNG beneath the current user Desktop.'
}

New-Item -ItemType Directory -Force -Path $assetRoot | Out-Null

function Export-Crop {
    param(
        [Parameter(Mandatory = $true)][string]$Source,
        [Parameter(Mandatory = $true)][int]$X,
        [Parameter(Mandatory = $true)][int]$Y,
        [Parameter(Mandatory = $true)][int]$Width,
        [Parameter(Mandatory = $true)][int]$Height,
        [Parameter(Mandatory = $true)][string]$Destination
    )

    $image = [System.Drawing.Image]::FromFile($Source)
    $bitmap = New-Object System.Drawing.Bitmap $Width, $Height
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.DrawImage($image, (New-Object System.Drawing.Rectangle 0, 0, $Width, $Height), (New-Object System.Drawing.Rectangle $X, $Y, $Width, $Height), [System.Drawing.GraphicsUnit]::Pixel)
    $bitmap.Save($Destination, [System.Drawing.Imaging.ImageFormat]::Png)
    $graphics.Dispose()
    $bitmap.Dispose()
    $image.Dispose()
}

# Crops are taken directly from the supplied references; they are used only as the login illustration,
# the header emblem, and the candidate portrait. The interface itself is rendered by React/CSS.
Export-Crop -Source $loginSource.FullName -X 360 -Y 235 -Width 700 -Height 675 -Destination (Join-Path $assetRoot 'login-illustration.png')
Export-Crop -Source $loginSource.FullName -X 485 -Y 52 -Width 128 -Height 122 -Destination (Join-Path $assetRoot 'fire-emblem.png')
Export-Crop -Source $examSource -X 990 -Y 87 -Width 65 -Height 84 -Destination (Join-Path $assetRoot 'candidate-photo.png')
