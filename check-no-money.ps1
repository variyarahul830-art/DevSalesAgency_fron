$ErrorActionPreference = "Stop"
$front = "http://localhost:3100"
function Login($u, $p) {
  $j = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  Invoke-WebRequest "$front/api/session/login" -Method Post -ContentType 'application/json' -Body (@{login=$u;password=$p} | ConvertTo-Json) -WebSession $j -UseBasicParsing | Out-Null
  $j
}
$sales = Login '9000000001' 'Sales@12345'
$admin = Login '9000000000' 'Admin@12345'

function Gql($jar, $q, $vars) {
  $r = Invoke-RestMethod "$front/backend/graphql" -Method Post -ContentType 'application/json' -Body (@{query=$q; variables=$vars} | ConvertTo-Json -Depth 6) -WebSession $jar
  if ($r.errors) { "denied: " + $r.errors[0].message } else { "allowed" }
}
function Status($jar, $method, $path, $body) {
  try { $a = @{ Uri="$front/backend/$path"; Method=$method; WebSession=$jar; UseBasicParsing=$true; ContentType='application/json' }; if ($body) { $a.Body = ($body | ConvertTo-Json) }; (Invoke-WebRequest @a).StatusCode }
  catch { $_.Exception.Response.StatusCode.value__ }
}
function Query($file) {
  $src = [IO.File]::ReadAllText((Join-Path $PSScriptRoot "src\app\sales\$file"))
  [regex]::Match($src, 'const QUERY = `(.*?)`;', 'Singleline').Groups[1].Value
}

"--- salesperson screens still work ---"
$from = "2026-01-01T00:00:00+05:30"
$orderId = (Invoke-RestMethod "$front/backend/graphql" -Method Post -ContentType 'application/json' -Body (@{query='{ orders(limit:1) { id } }'} | ConvertTo-Json) -WebSession $sales).data.orders[0].id
"Home:        " + (Gql $sales (Query "page.tsx") @{ from = $from })
"Customers:   " + (Gql $sales (Query "customers\page.tsx") @{ from = $from })
"Orders:      " + (Gql $sales (Query "orders\page.tsx") @{})
"New order:   " + (Gql $sales (Query "orders\new\page.tsx") @{})
"Order page:  " + (Gql $sales (Query "orders\[id]\page.tsx") @{ id = [int]$orderId })

"--- salesperson must NOT see money ---"
"payments table:     " + (Gql $sales '{ payments { amount } }' @{})
"order_balances:     " + (Gql $sales '{ order_balances { amount_remaining } }' @{})
"orders.payment_status: " + (Gql $sales '{ orders { payment_status } }' @{})
"record payment (expect 403): HTTP " + (Status $sales Post "payments" @{ orderId=[int]$orderId; amount=1; method="cash" })

"--- admin still can ---"
"admin payments:     " + (Gql $admin '{ payments(limit:1) { amount } }' @{})
