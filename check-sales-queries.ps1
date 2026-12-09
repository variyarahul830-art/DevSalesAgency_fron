$ErrorActionPreference = "Stop"
$front = "http://localhost:3100"
$jar = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-WebRequest "$front/api/session/login" -Method Post -ContentType 'application/json' -Body '{"login":"9000000001","password":"Sales@12345"}' -WebSession $jar -UseBasicParsing | Out-Null

function Query($file) {
  $src = [IO.File]::ReadAllText((Join-Path $PSScriptRoot "src\app\sales\$file"))
  [regex]::Match($src, 'const QUERY = `(.*?)`;', 'Singleline').Groups[1].Value
}
function Run($name, $file, $vars) {
  $body = @{ query = (Query $file); variables = $vars } | ConvertTo-Json -Depth 6
  $res = Invoke-RestMethod "$front/backend/graphql" -Method Post -ContentType 'application/json' -Body $body -WebSession $jar
  if ($res.errors) { "FAIL  $name : " + $res.errors[0].message } else { "ok    $name" }
}

$from = "2026-01-01T00:00:00+05:30"
Run "Home"          "page.tsx"            @{ from = $from }
Run "Customers"     "customers\page.tsx"  @{ from = $from }
Run "Orders list"   "orders\page.tsx"     @{}
Run "New order"     "orders\new\page.tsx" @{}
$firstOrder = (Invoke-RestMethod "$front/backend/graphql" -Method Post -ContentType 'application/json' -Body (@{query='{ orders(limit:1) { id } }'} | ConvertTo-Json) -WebSession $jar).data.orders[0].id
Run "Order detail"  "orders\[id]\page.tsx" @{ id = [int]$firstOrder }
