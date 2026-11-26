$ErrorActionPreference = 'Stop'

Write-Host ''
Write-Host ' NightCamp Dual - publish to GitHub Releases' -ForegroundColor Yellow
Write-Host ' repo: nkungamazing-svg/night-duo'
Write-Host ''
Write-Host ' เปิดหน้า token: https://github.com/settings/tokens/new?scopes=repo&description=nightcamp-dual' -ForegroundColor Cyan
Write-Host ' ต้องติ๊ก scope: repo' -ForegroundColor Cyan
Write-Host ''

$secure = Read-Host ' วาง GitHub token (จะไม่ถูกบันทึกและไม่แสดงบนจอ)' -AsSecureString
if (-not $secure) { Write-Host ' ยกเลิก'; exit 1 }

$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

if (-not $token) { Write-Host ' token ว่าง'; exit 1 }

$env:GH_TOKEN = $token
Write-Host ''
Write-Host ' กำลัง build + อัปโหลด release...' -ForegroundColor Green

npm run publish:release
$code = $LASTEXITCODE
$env:GH_TOKEN = $null
Remove-Variable token

if ($code -ne 0) {
  Write-Host ''
  Write-Host " ล้มเหลว (exit $code) - ดูข้อความด้านบน" -ForegroundColor Red
  exit $code
}

Write-Host ''
Write-Host ' อัปโหลดเสร็จแล้ว!' -ForegroundColor Green
Write-Host ' ไปที่ https://github.com/nkungamazing-svg/night-duo/releases'
Write-Host ' แก้ Draft release แล้วกด Publish release (สำคัญ)'
Start-Process 'https://github.com/nkungamazing-svg/night-duo/releases'
