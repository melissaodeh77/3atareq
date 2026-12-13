# API walkthrough with PowerShell

Start the backend from the workspace root. Run index setup and seed the illustrative catalog first. Create a development cashier through the seed command or an administrator. The cashier needs the Academy assignment. [Local setup](backend-local-setup.md) · [Development seeding](backend-testing.md)

The requests below create a development account and record development receipts. Choose an unused customer email, a password of at least 12 characters and your seeded cashier credentials. Guarded calls use bearer tokens. The browser client uses the refresh cookie separately.

```powershell
$api = 'http://localhost:3000/api/v1'
$customerEmail = Read-Host 'New development customer email'
$customerSecret = [Net.NetworkCredential]::new('', (Read-Host 'Customer password' -AsSecureString)).Password
$staffEmail = Read-Host 'Development staff email'
$staffSecret = [Net.NetworkCredential]::new('', (Read-Host 'Staff password' -AsSecureString)).Password

function Send-ApiJson {
  param($Method, $Route, $AuthContext, $Body)
  Invoke-RestMethod -Method $Method -Uri ($api + $Route) -Headers $AuthContext -ContentType 'application/json' -Body ($Body | ConvertTo-Json -Depth 8)
}

$account = Send-ApiJson POST '/auth/register' @{} @{ email = $customerEmail; password = $customerSecret; nickname = 'Nour' }
$staffAccount = Send-ApiJson POST '/auth/login' @{} @{ email = $staffEmail; password = $staffSecret }
$customerAuth = @{ Authorization = 'Bearer ' + $account.accessToken }
$staffAuth = @{ Authorization = 'Bearer ' + $staffAccount.accessToken }

Send-ApiJson PATCH '/customers/me/onboarding' $customerAuth @{
  favoriteDrink = 'cappuccino'; cookieExperience = 'never'; recommendations = $true
} | Out-Null

function Add-Visit {
  param([string]$Cookie)
  $issued = Send-ApiJson POST '/customers/me/purchase-tokens' $customerAuth @{}
  Send-ApiJson POST '/staff/purchase-tokens/resolve' $staffAuth @{
    branchId = 'academy'; code = $issued.fallbackCode
  } | Out-Null
  $items = @(@{ productId = 'cappuccino'; quantity = 1 })
  if ($Cookie) { $items += @{ productId = $Cookie; quantity = 1 } }
  $requestHeaders = $staffAuth.Clone()
  $requestHeaders['Idempotency-Key'] = [Guid]::NewGuid().ToString('N')
  Send-ApiJson POST '/staff/purchases' $requestHeaders @{
    branchId = 'academy'; code = $issued.qrPayload; items = $items
  }
}

foreach ($visit in 1..3) { Add-Visit | Out-Null }
$suggestion = (Invoke-RestMethod ($api + '/customers/me/recommendations') -Headers $customerAuth).active
$events = '/customers/me/recommendations/' + $suggestion.id + '/events'
Send-ApiJson POST $events $customerAuth @{
  type = 'impression'; surface = 'home'; key = [Guid]::NewGuid().ToString('N'); visibleMs = 1200; visibleRatio = 0.9
} | Out-Null
Send-ApiJson POST $events $customerAuth @{
  type = 'clicked'; surface = 'details'; key = [Guid]::NewGuid().ToString('N')
} | Out-Null
$receipt = Add-Visit $suggestion.cookie
Send-ApiJson POST '/customers/me/feedback' $customerAuth @{
  purchaseId = $receipt.id; productId = $suggestion.cookie; rating = 2
  reasons = @(@{ code = 'texture'; sentiment = 'improvement' })
} | Out-Null

Invoke-RestMethod ($api + '/customers/me/purchase-attributions') -Headers $customerAuth
Invoke-RestMethod ($api + '/customers/me/taste-profile') -Headers $customerAuth
Invoke-RestMethod ($api + '/customers/me/certificate-progress') -Headers $customerAuth
```

The flow records four eligible receipts, one matching first-cookie association and one review. Eleven more eligible staff-recorded purchases reach the certificate milestone. Use a fresh code and a new idempotency key for each new purchase. To verify the same purchase retry, save and reuse its original key and body.

Open `GET /customers/me/certificates` after the fifteenth eligible receipt. Refund that receipt through the authorized staff endpoint to observe certificate revocation, then record another valid receipt to observe restoration under the same certificate identity. [Purchase routes](purchase-api.md) · [Engagement routes](backend-recommendation-engine.md)
