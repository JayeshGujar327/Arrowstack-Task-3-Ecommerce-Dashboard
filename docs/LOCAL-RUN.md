# Order analytics

Use a JDK 21, Maven, Node.js and PowerShell. From this task folder run each line in order.

```powershell
npm.cmd --prefix frontend install
npm.cmd --prefix frontend run build
mvn -f backend/pom.xml test
Set-Location backend
mvn spring-boot:run
```

Open http://127.0.0.1:8083. Stop with Ctrl+C. Rebuild after changing React code. Each project has separate accounts. Local H2 files are in backend/local-data. Keep them private. Restarting invalidates tokens. Use fictional data only.

## Test the project
Create a user with a test email and a unique test password of 10–72 ASCII characters. Sign out and sign in again. Try a wrong password. Check that /api/me requires a bearer token. The Spring test uses an isolated in-memory database and demonstrates both USER and ADMIN access. Public registration cannot choose ADMIN.
Enter a pending order for ₹250 and a paid one for ₹100. Confirm paid revenue is ₹100. Change the pending order to Paid and expect ₹350. Each account has its own simulated orders.
Record actual results and screenshots in docs before submitting.

## Optional MySQL
Create database arrowstack_orders on local MySQL and grant a dedicated local application account schema permissions on that database. In the backend PowerShell window use the following commands. Supply that app account when prompted.

```powershell
$credential = Get-Credential
$env:ARROW_DB_USER = $credential.UserName
$env:ARROW_DB_PASSWORD = $credential.GetNetworkCredential().Password
try {
    mvn spring-boot:run "-Dspring-boot.run.profiles=mysql"
} finally {
    Remove-Item Env:ARROW_DB_USER, Env:ARROW_DB_PASSWORD
    Remove-Variable credential
}
```

Flyway initializes the schema. H2 data does not transfer automatically. This is a localhost starter using Spring JDBC. Before deployment add persistent key management, login throttling, HTTPS and production monitoring.
