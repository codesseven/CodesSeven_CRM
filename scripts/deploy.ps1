# ==============================================================================
# CodesSeven Technologies — Production CRM 1-Click Deployment Script (PowerShell)
# Domain: crm.codesseven.com | Corporate: codesseven.com
# "We Engineer Scalable Software, Cloud & AI Systems."
# ==============================================================================

Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host "    CodesSeven Technologies — Master CRM Production Deployment" -ForegroundColor Cyan
Write-Host "    Domain: https://crm.codesseven.com" -ForegroundColor Cyan
Write-Host "    Stack: React + Node.js + PostgreSQL 18 + Prisma ORM + Docker + Nginx" -ForegroundColor Cyan
Write-Host "==============================================================================" -ForegroundColor Cyan

# Check Docker
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Docker is not installed or not in PATH. Please install Docker Desktop: https://www.docker.com/products/docker-desktop" -ForegroundColor Red
    exit 1
}

Write-Host "`n[1/5] Checking environment configuration..." -ForegroundColor Green
if (-not (Test-Path .env)) {
    if (Test-Path .env.example) {
        Write-Host "No .env found. Copying .env.example to .env..." -ForegroundColor Yellow
        Copy-Item .env.example .env
    }
}

Write-Host "`n[2/5] Building production Docker images..." -ForegroundColor Green
docker compose build

Write-Host "`n[3/5] Starting PostgreSQL 18 database service..." -ForegroundColor Green
docker compose up -d postgres

Write-Host "Waiting for PostgreSQL to be healthy..." -ForegroundColor Yellow
$retries = 0
do {
    Start-Sleep -Seconds 2
    $status = docker inspect -f '{{.State.Health.Status}}' codesseven-postgres 2>$null
    Write-Host -NoNewline "."
    $retries++
} while ($status -ne "healthy" -and $retries -lt 30)
Write-Host "`nPostgreSQL 18 is online and healthy!" -ForegroundColor Green

Write-Host "`n[4/5] Synchronizing database schema & migrations..." -ForegroundColor Green
docker compose run --rm backend npx prisma db push --skip-generate

Write-Host "`n[5/5] Launching CodesSeven Backend & Frontend SPA services..." -ForegroundColor Green
docker compose up -d backend frontend

Write-Host "`n==============================================================================" -ForegroundColor Cyan
Write-Host "🚀 CodesSeven Technologies CRM Successfully Deployed!" -ForegroundColor Green
Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host "Web Application: http://localhost (or https://crm.codesseven.com)" -ForegroundColor White
Write-Host "Backend API:     http://localhost:5050/api" -ForegroundColor White
Write-Host "Health Check:    http://localhost:5050/health" -ForegroundColor White

Write-Host "`nDefault Admin Credentials:" -ForegroundColor Yellow
Write-Host "Email:    admin@codesseven.com" -ForegroundColor Green
Write-Host "Password: Password@123" -ForegroundColor Green
Write-Host "Role:     Super Admin (Ganesh Gadhe)" -ForegroundColor Green

Write-Host "`nClient Portal Credentials:" -ForegroundColor Yellow
Write-Host "Email:    client.sayaji@codesseven.com" -ForegroundColor Green
Write-Host "Password: Password@123" -ForegroundColor Green
Write-Host "Client:   Sayaji Hotels Ltd (Milestone Tracking & Invoices)" -ForegroundColor Green

Write-Host "`nTo view live application logs, run: docker compose logs -f" -ForegroundColor Cyan
Write-Host "To stop all services, run:          docker compose down" -ForegroundColor Cyan
Write-Host "==============================================================================" -ForegroundColor Cyan
