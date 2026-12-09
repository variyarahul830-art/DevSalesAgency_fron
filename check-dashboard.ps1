$ErrorActionPreference = "Stop"
$front = "http://localhost:3100"
$src = Get-Content "$PSScriptRoot\src\app\admin\page.tsx" -Raw
$query = [regex]::Match($src, 'const QUERY = `(.*?)`;', 'Singleline').Groups[1].Value

$jar = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-WebRequest "$front/api/session/login" -Method Post -ContentType 'application/json' -Body '{"login":"9000000000","password":"Admin@12345"}' -WebSession $jar -UseBasicParsing | Out-Null

$from = "2026-01-01T00:00:00+05:30"; $to = "2026-12-31T23:59:59.999+05:30"
$approved = @{ _and = @(@{approval_status=@{_eq="approved"}}, @{approved_at=@{_gte=$from;_lte=$to}}, @{}) }
$vars = @{
  orders = $approved; pOrders = $approved
  created = @{ _and = @(@{order_date=@{_gte=$from;_lte=$to}}, @{}) }
  rejected = @{ _and = @(@{approval_status=@{_eq="rejected"}}, @{}) }
  toApprove = @{ _and = @(@{approval_status=@{_eq="pending"}}, @{}) }
  pays = @{ _and = @(@{payment_date=@{_gte=$from;_lte=$to}}, @{}) }
  pPays = @{ _and = @(@{payment_date=@{_gte=$from;_lte=$to}}, @{}) }
  items = @{ order = $approved }
  dues = @{ _and = @(@{amount_remaining=@{_gt=0}}, @{}) }
  recent = @{}
  newCust = @{ _and = @(@{created_at=@{_gte=$from;_lte=$to}}, @{}) }
  people = @{ role=@{_eq="salesperson"}; is_active=@{_eq=$true} }
  live = @{}
}
$body = @{ query = $query; variables = $vars } | ConvertTo-Json -Depth 12
$res = Invoke-RestMethod "$front/backend/graphql" -Method Post -ContentType 'application/json' -Body $body -WebSession $jar
if ($res.errors) { "GraphQL ERROR: " + $res.errors[0].message; exit 1 }
$d = $res.data
"dashboard query OK: sales rows=$($d.sales.Count) pays=$($d.pays.Count) items=$($d.items.Count) dues=$($d.dues.Count) recent=$($d.recent.Count) live=$($d.live.Count) people=$($d.people.aggregate.count) lowStock=$($d.lowStockAgg.aggregate.count)"
