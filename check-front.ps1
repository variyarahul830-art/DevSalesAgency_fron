$ErrorActionPreference = "Stop"
$front = "http://localhost:3100"
for ($i = 0; $i -lt 30; $i++) { try { Invoke-WebRequest "$front/login" -UseBasicParsing -TimeoutSec 5 | Out-Null; break } catch { Start-Sleep 2 } }

$jar = New-Object Microsoft.PowerShell.Commands.WebRequestSession
"1) login page:                 HTTP " + (Invoke-WebRequest "$front/login" -UseBasicParsing).StatusCode
"2) /admin without login:       redirected to " + (Invoke-WebRequest "$front/admin" -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue).Headers.Location

$login = Invoke-WebRequest "$front/api/session/login" -Method Post -ContentType 'application/json' -Body '{"login":"9000000000","password":"Admin@12345"}' -WebSession $jar -UseBasicParsing
"3) admin login:                HTTP $($login.StatusCode), cookie set: " + ($login.Headers['Set-Cookie'] -match 'HttpOnly')
"4) /admin with login:          HTTP " + (Invoke-WebRequest "$front/admin" -WebSession $jar -UseBasicParsing).StatusCode

$q = '{"query":"{ customer_balances { business_name total_outstanding } }"}'
"5) graphql via front->backend: " + (Invoke-RestMethod "$front/backend/graphql" -Method Post -ContentType 'application/json' -Body $q -WebSession $jar | ConvertTo-Json -Compress)
try { Invoke-RestMethod "$front/backend/graphql" -Method Post -ContentType 'application/json' -Body $q | Out-Null; "6) graphql without cookie: unexpected success" } catch { "6) graphql without cookie:    HTTP " + $_.Exception.Response.StatusCode.value__ }
try { Invoke-RestMethod "$front/backend/graphql" -Method Post -ContentType 'application/json' -Body $q -WebSession $jar -Headers @{Origin="http://evil.example"} | Out-Null; "7) foreign origin: unexpected success" } catch { "7) foreign origin POST:         HTTP " + $_.Exception.Response.StatusCode.value__ }
"8) order PDF via proxy:        HTTP " + (Invoke-WebRequest "$front/backend/orders/1/pdf" -WebSession $jar -UseBasicParsing).StatusCode

$jar2 = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-WebRequest "$front/api/session/login" -Method Post -ContentType 'application/json' -Body '{"login":"9000000001","password":"Sales@12345"}' -WebSession $jar2 -UseBasicParsing | Out-Null
"9) salesperson opening /admin: redirected to " + (Invoke-WebRequest "$front/admin" -WebSession $jar2 -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue).Headers.Location

foreach ($p in '/admin','/admin/orders','/admin/orders/1','/admin/payments','/admin/customers','/admin/customers/1','/admin/salespeople','/admin/tracking','/admin/tracking/2','/admin/purchases','/admin/purchases/1','/admin/products') {
  $r = Invoke-WebRequest "$front$p" -WebSession $jar -UseBasicParsing -ErrorAction SilentlyContinue
  "page $p -> HTTP " + $(if ($r) { $r.StatusCode } else { "ERROR" })
}
foreach ($p in '/sales','/sales/customers','/sales/orders','/sales/orders/new','/sales/orders/1') {
  $r = Invoke-WebRequest "$front$p" -WebSession $jar2 -UseBasicParsing -ErrorAction SilentlyContinue
  "page $p -> HTTP " + $(if ($r) { $r.StatusCode } else { "ERROR" })
}
"manifest -> HTTP " + (Invoke-WebRequest "$front/manifest.webmanifest" -UseBasicParsing).StatusCode
