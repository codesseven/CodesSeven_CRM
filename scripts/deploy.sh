#!/usr/bin/env bash
# ==============================================================================
# CodesSeven Technologies — Production CRM 1-Click Deployment Script
# Domain: crm.codesseven.com | Corporate: codesseven.com
# "We Engineer Scalable Software, Cloud & AI Systems."
# ==============================================================================

set -e

CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${CYAN}"
echo "=============================================================================="
echo "    CodesSeven Technologies — Master CRM Production Deployment"
echo "    Domain: https://crm.codesseven.com"
echo "    Stack: React + Node.js + PostgreSQL 18 + Prisma ORM + Docker + Nginx"
echo "=============================================================================="
echo -e "${NC}"

# Check Docker
if ! command -v docker &> /dev/null; then
    echo -e "${RED}[ERROR] Docker is not installed. Please install Docker first: https://get.docker.com${NC}"
    exit 1
fi

# Check Docker Compose
if docker compose version &> /dev/null; then
    DOCKER_COMPOSE="docker compose"
elif command -v docker-compose &> /dev/null; then
    DOCKER_COMPOSE="docker-compose"
else
    echo -e "${RED}[ERROR] Docker Compose is not installed.${NC}"
    exit 1
fi

echo -e "${GREEN}[1/5] Checking environment configuration...${NC}"
if [ ! -f .env ]; then
    if [ -f .env.example ]; then
        echo -e "${YELLOW}No .env found. Creating from .env.example...${NC}"
        cp .env.example .env
    fi
fi

echo -e "${GREEN}[2/5] Building production Docker images...${NC}"
$DOCKER_COMPOSE build

echo -e "${GREEN}[3/5] Starting PostgreSQL 18 database service...${NC}"
$DOCKER_COMPOSE up -d postgres

echo -e "${YELLOW}Waiting for PostgreSQL to be healthy...${NC}"
until [ "`docker inspect -f {{.State.Health.Status}} codesseven-postgres 2>/dev/null`"=="healthy" ]; do
    sleep 2
    echo -n "."
done
echo ""
echo -e "${GREEN}PostgreSQL 18 is online and healthy!${NC}"

echo -e "${GREEN}[4/5] Synchronizing database schema & migrations...${NC}"
$DOCKER_COMPOSE run --rm backend npx prisma db push --skip-generate

echo -e "${GREEN}[5/5] Launching CodesSeven Backend & Frontend SPA services...${NC}"
$DOCKER_COMPOSE up -d backend frontend

echo ""
echo -e "${CYAN}==============================================================================${NC}"
echo -e "${GREEN}🚀 CodesSeven Technologies CRM Successfully Deployed!${NC}"
echo -e "${CYAN}==============================================================================${NC}"
echo -e "Web Application: ${GREEN}http://localhost${NC} (or https://crm.codesseven.com)"
echo -e "Backend API:     ${GREEN}http://localhost:5050/api${NC}"
echo -e "Health Check:    ${GREEN}http://localhost:5050/health${NC}"
echo ""
echo -e "${YELLOW}Default Admin Credentials:${NC}"
echo -e "Email:    ${GREEN}admin@codesseven.com${NC}"
echo -e "Password: ${GREEN}Password@123${NC}"
echo -e "Role:     ${GREEN}Super Admin (Ganesh Gadhe)${NC}"
echo ""
echo -e "${YELLOW}Client Portal Credentials:${NC}"
echo -e "Email:    ${GREEN}client.sayaji@codesseven.com${NC}"
echo -e "Password: ${GREEN}Password@123${NC}"
echo -e "Client:   ${GREEN}Sayaji Hotels Ltd (Milestone Tracking & Invoices)${NC}"
echo ""
echo -e "${CYAN}To view live application logs, run:${NC} ${GREEN}$DOCKER_COMPOSE logs -f${NC}"
echo -e "${CYAN}To stop all services, run:${NC}          ${GREEN}$DOCKER_COMPOSE down${NC}"
echo -e "${CYAN}==============================================================================${NC}"
