# CodesSeven Technologies — Production CRM Deployment Guide
**Target Domain**: `crm.codesseven.com` | **Corporate Website**: `codesseven.com`  
**Brand**: CodesSeven Technologies — *"We Engineer Scalable Software, Cloud & AI Systems."*

---

## 1. System Architecture Overview
The application consists of a decoupled 3-tier architecture:
- **Frontend**: Single-Page Application (SPA) built with React 18, Vite, TypeScript, Tailwind CSS, Lucide icons, and Recharts.
- **Backend API**: REST API service built with Node.js, Express, TypeScript, Prisma ORM, PDFKit, and Nodemailer.
- **Database**: PostgreSQL (v14+; local development tested on PostgreSQL 18.0) with relational integrity, foreign key cascading, and sequence trackers for atomic ID generation.
- **Brand Storage**: Dedicated brand asset repository housing original logos, letterheads, and banners.

---

## ⚡ 2. Turnkey 1-Click Docker Deployment (Recommended)

The easiest and fastest way to host CodesSeven CRM on any cloud VPS (Ubuntu, Debian, AWS EC2, DigitalOcean, Hetzner, etc.):

### Step 1: Clone or Copy Repository to your VPS
```bash
git clone <your-repo-url> codesseven-crm
cd codesseven-crm
```

### Step 2: Run the Automated Deployment Script
```bash
# On Linux / macOS VPS:
chmod +x scripts/deploy.sh
./scripts/deploy.sh

# Or directly with Docker Compose:
docker compose up -d --build
```

### Step 3: Seed Real Production Data (Optional if first time)
```bash
docker compose run --rm backend npm run prisma:seed
```

### Step 4: Configure Free SSL with Certbot
Point DNS A-record `crm.codesseven.com` to your VPS IP address, then run:
```bash
apt update && apt install -y certbot python3-certbot-nginx
certbot --nginx -d crm.codesseven.com
```

Your CRM is immediately live at `https://crm.codesseven.com`!

---

## 3. Infrastructure Prerequisites

```
                      +-----------------------+
                      |   Cloudflare / DNS    |
                      |   crm.codesseven.com  |
                      +-----------+-----------+
                                  |
                                  v
                      +-----------------------+
                      |     NGINX / ALB       |
                      |  SSL Termination 443  |
                      +-----+-----------+-----+
                            |           |
             /api requests  |           | /* Static Files
                            v           v
               +---------------+     +------------------+
               |  Node.js API  |     |   React Build    |
               | (Port 5050)   |     |  (Vercel/Static) |
               +-------+-------+     +------------------+
                       |
                       v
               +---------------+
               | PostgreSQL 18 |
               +---------------+
```

---

## 2. Infrastructure Prerequisites
- **Node.js**: `v20.x` or `v22.x` LTS (tested on Node v24.16.0)
- **PostgreSQL**: PostgreSQL 14+ (managed RDS, Supabase, Neon, or self-hosted)
- **Domain & DNS**: Access to DNS zone records for `codesseven.com`
- **SSL Certificate**: Let's Encrypt or Cloudflare Full SSL
- **Process Manager**: PM2 (for bare-metal/VPS) or Docker

---

## 3. Environment Variables Configuration

### Backend (`backend/.env`)
```env
# Application
PORT=5050
NODE_ENV=production
APP_URL=https://crm.codesseven.com
API_BASE_URL=https://crm.codesseven.com/api

# PostgreSQL Connection String
DATABASE_URL="postgresql://<db_user>:<db_password>@<db_host>:5432/codesseven_crm?schema=public&sslmode=prefer"

# JWT Security Secrets (Generate via `openssl rand -hex 64`)
JWT_ACCESS_SECRET="<generate_64_byte_hex_secret>"
JWT_REFRESH_SECRET="<generate_64_byte_hex_secret>"
JWT_ACCESS_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_IN="7d"

# Corporate Brand Assets
BRAND_NAME="CodesSeven Technologies"
BRAND_TAGLINE="We Engineer Scalable Software, Cloud & AI Systems."
BRAND_WEBSITE="https://codesseven.com"
BRAND_CRM_URL="https://crm.codesseven.com"
BRAND_ASSETS_DIR="../brand-assets"

# Email Configuration (Resend or SMTP)
EMAIL_PROVIDER="resend" # or "smtp"
RESEND_API_KEY="re_AwzFRBJ3_..."
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER="codesseven.official@gmail.com"
SMTP_PASS="<google_app_password>"
EMAIL_FROM="CodesSeven CRM <info@codesseven.com>"

# Official WhatsApp Business Cloud API
WHATSAPP_API_ENABLED="true"
WHATSAPP_PHONE_NUMBER_ID="<meta_phone_number_id>"
WHATSAPP_ACCESS_TOKEN="<meta_system_user_token>"
WHATSAPP_BUSINESS_ACCOUNT_ID="<meta_business_account_id>"
WHATSAPP_VERIFY_TOKEN="<random_custom_token>"
WHATSAPP_API_VERSION="v21.0"

# Storage
UPLOAD_DIR="./uploads"
STORAGE_DIR="./storage"
```

### Frontend (`frontend/.env.production`)
```env
VITE_API_BASE_URL="https://crm.codesseven.com/api"
VITE_BRAND_NAME="CodesSeven Technologies"
VITE_BRAND_TAGLINE="We Engineer Scalable Software, Cloud & AI Systems."
```

---

## 4. Database Setup & Seeding

1. Connect to PostgreSQL server and create database:
   ```sql
   CREATE DATABASE codesseven_crm;
   ```
2. Generate Prisma client & apply database schema:
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma db push
   ```
3. Seed master data (43 industries, catalog, templates, system settings, starter users):
   ```bash
   npm run prisma:seed
   ```
   *Initial accounts created:*
   - Super Admin: `admin@codesseven.com` | `Password@123`
   - Operations Admin: `operations@codesseven.com` | `Password@123`
   - Sales Manager: `sales@codesseven.com` | `Password@123`
   - Employee: `employee@codesseven.com` | `Password@123`
   - Accounts: `accounts@codesseven.com` | `Password@123`
   - Client Portal: `client@hotelakshaypalace.com` | `Password@123`

---

## 5. Backend Production Build & PM2 Process Management

1. Build backend TypeScript:
   ```bash
   cd backend
   npm run build
   ```
2. Launch using PM2 with auto-restart and cluster mode:
   ```bash
   npm install -g pm2
   pm2 start dist/server.js --name "codesseven-crm-api" -i max --env production
   pm2 save
   pm2 startup
   ```

---

## 6. Frontend Build & Static Deployment

### Option A: Cloud Hosting (Vercel / Netlify / Cloudflare Pages)
1. Set Root Directory to `frontend`.
2. Build command: `npm run build`.
3. Output directory: `dist`.
4. Configure SPA rewrite rule in `vercel.json` or `_redirects`:
   ```json
   {
     "rewrites": [
       { "source": "/api/(.*)", "destination": "https://api.crm.codesseven.com/api/$1" },
       { "source": "/(.*)", "destination": "/index.html" }
     ]
   }
   ```

### Option B: Self-Hosted Nginx Reverse Proxy
Install Nginx and place the following configuration at `/etc/nginx/sites-available/crm.codesseven.com`:

```nginx
server {
    listen 80;
    server_name crm.codesseven.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name crm.codesseven.com;

    ssl_certificate /etc/letsencrypt/live/crm.codesseven.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/crm.codesseven.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    root /var/www/codesseven-crm/frontend/dist;
    index index.html;

    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Frontend SPA routing
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Backend API Proxy
    location /api/ {
        proxy_pass http://127.0.0.1:5050;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        client_max_body_size 50M;
    }

    # Brand assets & uploaded media
    location /brand-assets/ {
        alias /var/www/codesseven-crm/brand-assets/;
        expires 30d;
        add_header Cache-Control "public, no-transform";
    }

    location /storage/ {
        alias /var/www/codesseven-crm/backend/storage/;
        expires 7d;
    }
}
```

Enable configuration and reload Nginx:
```bash
ln -s /etc/nginx/sites-available/crm.codesseven.com /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
```

---

## 7. Meta WhatsApp Cloud API Setup

1. In Meta App Dashboard, navigate to **WhatsApp > Configuration**:
   - Set **Callback URL**: `https://crm.codesseven.com/api/integrations/whatsapp/webhook`
   - Set **Verify Token**: `<WHATSAPP_VERIFY_TOKEN from .env>`
   - Subscribe to webhook fields: `messages`, `message_deliveries`.
2. Generate Permanent System User Access Token:
   - Assign `whatsapp_business_messaging` and `whatsapp_business_management` permissions.
   - Paste token into `backend/.env` under `WHATSAPP_ACCESS_TOKEN`.
3. Submit Message Templates in WhatsApp Manager:
   - `lead_welcome_message`
   - `proposal_quote_ready`
   - `invoice_due_alert`
   - `payment_received_confirmation`

---

## 8. Automated Backups & Disaster Recovery

### Automated Nightly PostgreSQL Dumps (Cron)
Add a crontab entry on the database server:
```bash
0 2 * * * PGPASSWORD="<db_pass>" pg_dump -U postgres -h localhost -F c -b -v -f "/backups/codesseven_crm_$(date +\%F).dump" codesseven_crm
```

### In-App Relational JSON Snapshot
Super Admins can trigger instant relational snapshots directly from the UI or via API:
- Endpoint: `POST https://crm.codesseven.com/api/backups`
- Files stored in: `backend/storage/backups/`
- Contains complete serialized snapshot of Users, Leads, Clients, Quotations, Invoices, Payments, Milestones, and Settings.
