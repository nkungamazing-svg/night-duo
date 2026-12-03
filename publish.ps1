$ErrorActionPreference = 'Stop'

Write-Host ''
Write-Host ' NightCamp Dual - publish to GitHub Releases' -ForegroundColor Yellow
Write-Host ' repo: nkungamazing-svg/night-duo'
Write-Host ''

# ใช้ credential ที่ Git Credential Manager เก็บไว้แล้วก่อน (ปกติมีอยู่เพราะเคย push)
$token = $null
try {
  $cred = "protocol=https`nhost=github.com`n`n" | git credential fill 2>$null
  $passwordLine = $cred | Where-Object { $_ -like 'password=*' } | Select-Object -First 1
  if ($passwordLine) { $token = $passwordLine.Substring(9) }
} catch {
  $token = $null
}

if (-not $token) {
  Write-Host ' ไม่พบ credential ของ GitHub ในเครื่อง' -ForegroundColor Yellow
  Write-Host ' เปิดหน้า token: https://github.com/settings/tokens/new?scopes=repo&description=nightcamp-dual' -ForegroundColor Cyan
  $secure = Read-Host ' วาง GitHub token (จะไม่ถูกบันทึกและไม่แสดงบนจอ)' -AsSecureString
  if (-not $secure) { Write-Host ' ยกเลิก'; exit 1 }
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

if (-not $token) { Write-Host ' token ว่าง'; exit 1 }

$env:GH_TOKEN = $token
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
Write-Host ' กำลังประกาศใน Discord (ถ้าตั้งค่าไว้)...' -ForegroundColor Cyan
npm run announce 2>&1 | ForEach-Object { Write-Host "   $_" }
if ($LASTEXITCODE -ne 0) { Write-Host '   (ข้าม: ยังไม่ได้ตั้งค่า Discord announce)' -ForegroundColor Yellow }

Write-Host ''
Write-Host ' อัปโหลดเสร็จแล้ว! ตรวจ draft release ได้ที่:' -ForegroundColor Green
Write-Host ' https://github.com/nkungamazing-svg/night-duo/releases'
Start-Process 'https://github.com/nkungamazing-svg/night-duo/releases'
