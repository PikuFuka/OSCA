<p align="center">
  <img src="docs/assets/banner.svg" alt="OSCA Senior Citizen ID &amp; Management System" width="100%" />
</p>

<p align="center">
  Web application for the Office of Senior Citizens Affairs (OSCA) of Pagsanjan, Laguna to manage senior citizen records, application approvals, dual-sided digital ID design and batch printing, and Excel reporting — running fully offline on the office LAN.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Laravel-12-FF2D20?style=for-the-badge&logo=laravel&logoColor=white" alt="Laravel 12" />
  <img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3-0F172A?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/MySQL-MariaDB-4479A1?style=for-the-badge&logo=mysql&logoColor=white" alt="MySQL" />
  <img src="https://img.shields.io/badge/PHP-8.2%E2%80%938.4-777BB4?style=for-the-badge&logo=php&logoColor=white" alt="PHP 8.2-8.4" />
  <img src="https://img.shields.io/badge/Node.js-20.19%2B%20%7C%2022.12%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
</p>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center">
  <img src="docs/assets/generate-member-id.jpg" alt="OSCA Management — Members &amp; Generate Member ID" width="100%" />
</p>

## Table of Contents

- [Staff Guide (For Non-Technical Users)](#staff-guide-for-non-technical-users)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Detailed Setup](#detailed-setup)
- [Transfer & Update Procedures](#transfer--update-procedures)
- [Production Deployment on the Office LAN](#production-deployment-on-the-office-lan)
- [Offline Operation Architecture](#offline-operation-architecture)
- [Seeded Accounts & Roles](#seeded-accounts--roles)
- [CLI Commands](#cli-commands)
- [Troubleshooting](#troubleshooting)
- [License & Contact](#license--contact)

---

## Staff Guide (For Non-Technical Users)

> **Not an IT person or developer?** You only need this section. Everything below [Tech Stack](#tech-stack) is for IT setup and maintenance.

### 1. Opening the System

- **On the main office server (Windows, multi-PC LAN mode):** Open `OSCA\APP` and double-click **`start-lan.bat`**. This starts multi-threaded XAMPP Apache, MySQL, and the background export worker so multiple staff computers can work at the same time without slowing each other down.
- **On a single development PC (Windows):** Double-click `OSCA\APP\start.bat`. Keep the minimized command windows open while you work.
- **On another computer in the office:** Make sure you are connected to the same office Wi-Fi or LAN cable, open Chrome, Edge, or Firefox, and type the office link given by IT (for example, `http://192.168.1.100:8000/app`). You do not need to install anything on your computer.
- **Multitasking tip:** Hold `Ctrl` and click any sidebar item (such as **For Approvals**, **Members**, or **Batch Print**) to open multiple screens side by side in separate browser tabs. Heavy Excel exports and database backups run in the bottom-right task bar so you can keep working while they finish.
- **No internet required:** Once running, the system works completely offline on the office network.

### 2. Signing In

1. Enter your assigned **email and password** (or **OSCA ID** for senior citizen portal accounts).
2. If it is your first time logging in, the system will ask you to create a new personal password.
3. Always sign out when you finish using a shared office computer.

### 3. Common Office Tasks

| What you want to do | Where to go in the app |
| :--- | :--- |
| Find, add, or update a senior citizen record | **Member Registry** (filter by barangay, age bracket, or status) |
| Review new registrations or profile change requests | **Approvals** |
| Design, preview, or print Senior Citizen IDs | **ID Studio** or **Batch Print** |
| Add a member photo from another office PC | Click **Upload Photo** in the member form (live webcam only works on the main server PC or over HTTPS) |
| Download Excel lists (masterlist, centenarians, deceased, new) | **Reports** |
| Save a copy of the office database | **System Logs -> Backup -> Export Database** |

### 4. Quick Fixes Before Calling IT

- **The page will not load ("This site can't be reached"):** Check that the main server computer is turned on and that `start.bat` (or the server window) is still running.
- **The page looks outdated after an update:** Press `Ctrl+F5` on your keyboard to refresh.
- **You forgot your password or cannot access a page:** Ask an **Administrator** to reset your account or check your role.
- **Moving to a new PC or installing updates:** Hand this page to your IT person and point them to [Transfer & Update Procedures](#transfer--update-procedures).

---

## Features

- **Member Registry**: Searchable senior citizen database with filters for all 16 barangays, pension status, age brackets, and verification state.
- **Dual-Sided Digital ID Studio**: Interactive card builder with drag-and-drop labels, QR code generation, front/back preview, and multi-card batch printing.
- **Offline AI Camera Capture**: Live camera capture with client-side background removal (`@mediapipe` selfie segmentation) hosted locally without internet access.
- **Application Approval Workflow**: Review queue for pending registrations, uploaded documents, and profile change requests before committing changes to the registry.
- **Audited Reporting & Excel Exports**: One-click Excel exports for audited masterlists, centenarians rosters, deceased records, and newly registered seniors.
- **Account Management & RBAC**: Role-based access control for Administrators, Staff, Print Station operators, and Senior Citizen self-service portal accounts.
- **Audit Logs & Backups**: Activity log for record edits, ID prints, and deletions, paired with in-app SQL database export and import.

---

## Tech Stack

[![Tech Stack](https://skillicons.dev/icons?i=laravel,php,react,ts,vite,tailwind,mysql)](https://skillicons.dev)

---

## Architecture

```mermaid
flowchart LR
  subgraph dev["Development Mode (Two Ports)"]
    U1["Browser"] --> V["Vite Dev Server :3000"]
    V -->|"/api proxy"| L1["Laravel API :8000"]
  end

  subgraph lan["Production / LAN Mode (Multi-Threaded Apache :8000)"]
    U2["Office LAN Browsers"] --> L2["XAMPP Apache :8000 (backend/public)"]
    L2 -->|"/app"| SPA["Built React SPA (backend/public/app)"]
    L2 -->|"/api"| API["Laravel REST API"]
    Q["Laravel Queue Worker (php artisan queue:work)"]
  end

  subgraph data["Local Data Layer"]
    DB[("MySQL / MariaDB :3306")]
    FS["Local Storage (backend/storage/app/public & private)"]
  end

  L1 --> DB
  L1 --> FS
  API --> DB
  API --> FS
  Q --> DB
  Q --> FS
```

- **Development Mode**: Vite serves the React SPA at `http://localhost:3000` (or `3001` if busy) and proxies `/api` to Laravel at `http://127.0.0.1:8000`, alongside the background queue worker (`npm run queue`). On Windows, double-clicking `APP\start.bat` checks dependencies, starts `npm run dev`, and opens the browser.
- **Production / LAN Mode (XAMPP Apache)**: Running `npm run build:frontend` compiles the SPA into `backend/public/app` (**git-ignored** — must be rebuilt after every fresh clone, transfer, or `git pull`). Serving `backend/public` through **XAMPP Apache** on port `8000` (`APP\start-lan.bat` or `npm run apache:setup`) handles concurrent requests from multiple office PCs in parallel, while `php artisan queue:work` builds Excel reports and SQL backups in the background without blocking the UI.

---

## Quick Start

> First-time setup requires internet access to download Composer and npm packages. After `vendor/`, `node_modules/`, and `backend/public/app` exist, the app runs completely offline. On macOS/Linux, replace `copy` with `cp`.

```bash
git clone https://github.com/PikuFuka/OSCA.git
cd OSCA
npm install

cd backend
composer install
copy .env.example .env
php artisan key:generate

cd ../frontend
npm install
copy .env.example .env
cd ..
```

Start MySQL in XAMPP, create the `osca_db` database (`utf8mb4_unicode_ci`), verify `backend/.env` credentials, then run:

```bash
cd backend
php artisan migrate --seed
php artisan storage:link
cd ..
npm run dev
```

Open `http://localhost:3000` and sign in with `admin@osca.gov.ph` / `admin123`.

---

## Detailed Setup

### Prerequisites

| Requirement | Minimum / Version | Notes |
| :--- | :--- | :--- |
| **Hardware** | Intel Core i3 / AMD Ryzen 3+, 4 GB RAM (8 GB recommended), 2 GB free disk | |
| **OS** | Windows 10 / 11 recommended | `APP\start.bat` and `scripts/mysql-start.cjs` are Windows-only; macOS/Linux use manual commands. |
| **XAMPP / PHP** | PHP `8.2` – `8.4` (XAMPP 8.2.x recommended) | Laravel 12 requires PHP `^8.2`; locked `phpoffice/phpspreadsheet 1.30.x` does not support PHP 8.5 yet. [Download XAMPP](https://www.apachefriends.org/download.html) |
| **Node.js** | `20.19+` or `22.12+` (Node 22 LTS recommended; Node 24 works) | Node 18 is not supported. [Download Node.js](https://nodejs.org/) |
| **Composer** | `2.x` | [Download Composer](https://getcomposer.org/download/) |
| **Git** | Optional | Required only for Git clones/updates. [Download Git](https://git-scm.com/downloads) |
| **Browser** | Current Chrome, Edge, or Firefox | Live camera capture requires `localhost` or HTTPS. Over plain HTTP on the office LAN, use the photo upload button instead. |

Verify installed tools:

```bash
php -v          # PHP 8.2.x, 8.3.x, or 8.4.x
node -v         # v20.19+ or v22.12+
npm -v
composer -V     # Composer 2.x
```

### Required PHP Extensions

Ensure these extensions are uncommented in `C:\xampp\php\php.ini` (and confirm with `php -m`):

```ini
extension=curl
extension=fileinfo
extension=gd
extension=mbstring
extension=openssl
extension=pdo_mysql
extension=zip
```

Built-in/default XAMPP extensions also required: `ctype`, `dom`, `iconv`, `libxml`, `simplexml`, `xml`, `xmlreader`, `xmlwriter`, `zlib`. If you edit `php.ini`, restart Apache and MySQL in the XAMPP Control Panel.

### Step-by-Step Configuration

1. **Install dependencies and copy environment files** (see [Quick Start](#quick-start)).
   - `composer install` must run on PHP 8.2–8.4.
2. **Create the MySQL database**:
   - Start **Apache** and **MySQL** in XAMPP.
   - In `http://localhost/phpmyadmin` (or MySQL CLI), run:
     ```sql
     CREATE DATABASE osca_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
     ```
3. **Configure `backend/.env`**:
   ```dotenv
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=osca_db
   DB_USERNAME=root
   DB_PASSWORD=
   ```
   Defaults match a stock XAMPP setup (`root` with an empty password). Set `DB_PASSWORD` if your MySQL account has one, or supply a `DB_URL` connection string.
4. **Migrate, seed, and link storage** (from `backend/`):
   ```bash
   php artisan migrate --seed
   php artisan storage:link
   ```
   To override default seeded credentials, set `ADMIN_PASSWORD`, `STAFF_PASSWORD`, and `PRINT_PASSWORD` in `backend/.env` before running `migrate --seed`. On macOS/Linux, also run:
   ```bash
   chmod -R 775 storage bootstrap/cache
   ```
5. **Configure `frontend/.env`**:
   - Keep `VITE_API_URL=http://127.0.0.1:8000/api` for local development.
   - For a LAN backend, set it to the server's API URL without a trailing slash (e.g., `VITE_API_URL=http://192.168.1.100:8000/api`).
   - `GEMINI_API_KEY` is optional and can be left empty.
6. **Launch development servers** (from project root):
   ```bash
   npm run dev
   ```
   | Service | Address |
   | :--- | :--- |
   | Laravel API | `http://127.0.0.1:8000` |
   | Vite Dev Server | `http://localhost:3000` |
   | MySQL | `127.0.0.1:3306` (auto-started if XAMPP is at `C:\xampp\mysql\bin\mysqld.exe`) |

   If XAMPP is installed elsewhere, start MySQL from the XAMPP Control Panel first. On Windows, you can also double-click `APP\start.bat`.

### Verify Installation

1. Open `http://127.0.0.1:8000/api/seniors/next-id` — it should return JSON.
2. Open `http://localhost:3000` and log in with `admin@osca.gov.ph` / `admin123` (you will be prompted to set a new password).
3. Optional test suites:
   ```bash
   cd backend && php artisan test
   cd ../frontend && npm run test
   ```

---

## Transfer & Update Procedures

> **Never overwrite the target device's `backend/.env`**, live MySQL database, or `backend/storage/app/public/` when copying code updates.
> **Remember:** `backend/public/app` is git-ignored and must be rebuilt with `npm run build:frontend` after every clone, transfer, or `git pull`.

### Migrating Data Between Machines

| Item | Source | Destination | How to Migrate |
| :--- | :--- | :--- | :--- |
| **Database** | MySQL `osca_db` | MySQL `osca_db` | Export `.sql` via phpMyAdmin, in-app Backup view, or `mysqldump -u root osca_db > osca_backup.sql`; import on target. |
| **Photos & Documents** | `backend/storage/app/public/` | `backend/storage/app/public/` | Copy folder intact, then run `php artisan storage:link` in `backend/`. |
| **Environment** | `backend/.env` | `backend/.env` | Copy DB credentials manually; match `APP_KEY` if encrypted tokens must stay valid. |

<details>
<summary><strong>Updating an Existing Installation from a Laptop (USB / Shared Folder or Git)</strong></summary>

#### Via USB / Shared Folder
1. **On your laptop**: test changes and run `npm run build:frontend`. Copy the updated project files plus the built `backend/public/app` (and `backend/storage/app/public/` only if you added/changed uploads). Do **not** copy `backend/.env`.
2. **On the target device**:
   - Have users sign out and stop `php artisan serve`, Vite, or queue workers.
   - Back up the database (in-app Backup screen or phpMyAdmin), `backend/.env`, and `backend/storage/app/public/`.
   - Copy the updated code into the OSCA folder while keeping the target's `backend/.env`, MySQL database, and `backend/storage/app/public/`.
   - If dependencies changed:
     ```bash
     npm install
     cd backend && composer install --no-dev --optimize-autoloader && cd ..
     ```
   - If migrations were added (from `backend/`):
     ```bash
     php artisan migrate --force
     php artisan optimize:clear
     ```
   - If you did not copy `backend/public/app`, run `npm run build:frontend` from root.
   - Restart OSCA (`APP\start.bat` for dev, or `php artisan serve --host=0.0.0.0 --port=8000` in `backend/` for LAN).
   - Press `Ctrl+F5` on each browser to load the new bundle.

#### Via Git
On the laptop:
```bash
git add .
git commit -m "Update OSCA website"
git push origin main
```

On the target device (from project root):
```bash
git pull origin main
npm install
npm run build:frontend
cd backend
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan optimize:clear
```
Review `backend/.env` after pulling; do not replace it with a laptop copy. Migrate database/storage separately using the table above if needed.

</details>

<details>
<summary><strong>Method A: Full Transfer via USB Flash Drive / ZIP (Offline / Air-Gapped)</strong></summary>

1. **Clean transient folders on the old device** (from project root, saves gigabytes and avoids symlink issues):
   ```bash
   rd /s /q node_modules
   rd /s /q frontend\node_modules
   rd /s /q backend\vendor
   rd /s /q backend\public\app
   rd /s /q backend\public\storage
   ```
   Do **not** delete `backend/storage/app/public/` or `backend/.env`.
   > **Air-gapped target?** Skip the `rd` commands above so `node_modules/`, `frontend/node_modules/`, and `backend/vendor/` are copied along with the project, then skip `composer install` and `npm install` below. Works best when both PCs run Windows (native binaries like `esbuild` and `onnxruntime` are OS-specific).
2. **Export database**: export `osca_db` to `osca_db.sql` via `http://localhost/phpmyadmin` or the in-app Backup view (`System Logs -> Backup -> Export Database`) and place it in the project root. Keep `backend/storage/app/public/` intact.
3. **Copy** the `OSCA/` folder to the new computer (e.g., `C:\Users\<YourUsername>\Desktop\PROJECTS\OSCA`).
4. **Initialize on the new device** (with XAMPP, Node.js, and Composer installed):
   - Start XAMPP MySQL & Apache, create `osca_db` in phpMyAdmin, and import `osca_db.sql`.
   - Backend setup (from project root):
     ```bash
     cd backend
     composer install
     copy .env.example .env
     php artisan key:generate
     php artisan migrate
     php artisan storage:link
     ```
     Re-enter DB credentials in `backend/.env`.
   - Frontend setup and production build:
     ```bash
     cd ../frontend
     npm install
     copy .env.example .env
     npm run build
     ```
   - Start from root with `cd .. && npm run dev` (or serve on LAN — see below).

</details>

<details>
<summary><strong>Method B: Full Transfer via Git Repository</strong></summary>

1. **On the source device**:
   ```bash
   git add .
   git commit -m "Update OSCA system"
   git push origin main
   mysqldump -u root osca_db > osca_backup.sql
   ```
   Copy `osca_backup.sql` and `backend/storage/app/public/` to a USB or shared drive.
2. **On the target device**:
   ```bash
   git clone https://github.com/PikuFuka/OSCA.git
   cd OSCA
   npm install
   cd backend && composer install && copy .env.example .env && php artisan key:generate
   ```
   - Create `osca_db` in phpMyAdmin and import `osca_backup.sql`.
   - Copy uploaded files into `backend/storage/app/public/` and run `php artisan storage:link`.
   - Install frontend dependencies, copy `.env`, and build the git-ignored SPA:
     ```bash
     cd ../frontend && npm install && copy .env.example .env && npm run build
     ```
   - Start from root with `cd .. && npm run dev` (or serve on LAN — see below).

</details>

---

## Production Deployment on the Office LAN

> **Why XAMPP Apache instead of `php artisan serve`?** On Windows, `php artisan serve` is single-threaded — one slow Excel export or SQL backup blocks every other PC on the LAN. XAMPP Apache uses a multi-threaded worker pool so multiple staff PCs can work concurrently.

1. **Build the frontend** (from project root — outputs to git-ignored `backend/public/app`; rebuild after every frontend change):
   ```bash
   npm run build:frontend
   ```
2. **Update `backend/.env`**:
   ```dotenv
   APP_ENV=production
   APP_DEBUG=false
   APP_URL=http://YOUR_SERVER_LAN_IP:8000
   ```
   Example: `APP_URL=http://192.168.1.100:8000`. Keep `DB_*` pointed at MySQL and include every `host:port` used by staff in `SANCTUM_STATEFUL_DOMAINS`.
3. **Run the automated XAMPP Apache + Queue Worker launcher** (recommended on Windows):
   - Double-click **`APP\start-lan.bat`** (or run `npm run serve:lan` from the project root).
   - This runs `scripts/apache-setup.ps1` (configuring `C:\xampp\apache\conf\extra\httpd-osca.conf` on port `8000` — template at `backend/deploy/xampp-vhost.conf.example`), starts MySQL and multi-threaded Apache, launches `php artisan queue:work` for non-blocking exports/backups, and prints the LAN URL.
   - *Manual fallback (non-Windows / single-user testing):* run `php artisan serve --host=0.0.0.0 --port=8000` and `php artisan queue:work` in separate terminals inside `backend/`.
4. **Open firewall**: In Windows Firewall, allow inbound TCP on port `8000` for Private networks.
5. **Access**:
   - Server: `http://localhost:8000/app`
   - Other office PCs: `http://192.168.1.100:8000/app`
   - Views are URL-synced (`#/approvals`, `#/registry`, `#/batch-print`, `#/reports/centenarians`), so staff can open multiple browser tabs side by side and refresh without losing their place.

---

## Offline Operation Architecture

The system runs in air-gapped environments with zero internet access once installed and built:

- **Self-Hosted AI Camera**: MediaPipe selfie segmentation models (`.tflite`), SIMD binaries, and WASM files are bundled under `frontend/public/mediapipe/selfie_segmentation/`. No CDN requests are made.
- **Self-Hosted Fonts**: Inter `.woff2` font files are bundled locally. No Google Fonts requests are made.
- **Local Compute & Storage**: PDF printing, canvas rendering, Excel exports, and MySQL queries execute entirely on the host machine.

---

## Seeded Accounts & Roles

Running `php artisan db:seed` (or `php artisan migrate --seed`) creates:

| Role | Email / Identifier | Default Password | Permissions |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin@osca.gov.ph` | `admin123` | Full access (Registry, Approvals, Accounts, System Logs, Database Backup) |
| **Staff Member** | `staff@osca.gov.ph` | `staff123` | Operations (Registry, Approvals, Registration, Batch Print, Reports) |
| **Print Station** | `print@osca.gov.ph` | `print123` | Staff role scoped to batch ID printing (opens Batch Print on login) |
| **Senior Citizen** | OSCA ID (e.g., `24-0001`) | Set upon registration | Personal portal (View Status, Digital ID Review, Update Request) |

> **Security Warning:** Change default administrator and staff passwords immediately in production. Seeded accounts have `force_password_change` enabled and require a new password on first login. To override defaults non-interactively before seeding, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `STAFF_*`, and `PRINT_*` in `backend/.env`.

---

## CLI Commands

| Scope | Command | Purpose |
| :--- | :--- | :--- |
| **Root** | `npm run dev` | Start MySQL, Laravel API (`:8000`), queue worker, and Vite (`:3000`) concurrently |
| **Root** | `npm run mysql` | Start XAMPP MySQL only (`scripts/mysql-start.cjs`) |
| **Root** | `npm run backend` | Start Laravel API only (`php artisan serve`) |
| **Root** | `npm run queue` | Start background queue worker (`php artisan queue:work`) |
| **Root** | `npm run frontend` | Start Vite dev server only |
| **Root** | `npm run build:frontend` | Build React SPA into `backend/public/app` |
| **Root** | `npm run apache:setup` | Configure XAMPP Apache vhost on port `8000` (`scripts/apache-setup.ps1`) |
| **Root** | `npm run serve:lan` | Launch multi-threaded Apache + MySQL + Queue Worker for Office LAN (`APP/start-lan.ps1`) |
| **Root** | `npm run deploy:apache` | Alias of `build:frontend` |
| **Backend** (`cd backend`) | `php artisan serve` | Run local Laravel server at `127.0.0.1:8000` |
| **Backend** (`cd backend`) | `php artisan migrate` | Run database migrations |
| **Backend** (`cd backend`) | `php artisan db:seed` | Seed default admin, staff, and print accounts |
| **Backend** (`cd backend`) | `php artisan storage:link` | Create public symlink for uploaded files |
| **Backend** (`cd backend`) | `php artisan queue:work` | Process queued report/backup jobs (optional) |
| **Backend** (`cd backend`) | `php artisan test` | Run PHPUnit backend tests |
| **Frontend** (`cd frontend`) | `npm run dev` | Start Vite dev server at `http://localhost:3000` |
| **Frontend** (`cd frontend`) | `npm run build` | Build production assets to `../backend/public/app` |
| **Frontend** (`cd frontend`) | `npm run test` | Run Vitest unit tests once |
| **Frontend** (`cd frontend`) | `npm run test:watch` | Run Vitest in watch mode |

---

## Troubleshooting

<details>
<summary><strong>Common Issues & Fixes (13 items)</strong></summary>

1. **`php` or `composer` is not recognized**
   Add `C:\xampp\php` and Composer's bin directory (usually `C:\ProgramData\ComposerSetup\bin`) to your Windows `PATH`.
2. **Uploaded photos or documents return 404 / broken image**
   Run `php artisan storage:link` inside `backend/`.
3. **Database connection refused (`SQLSTATE[HY000] [2002]`)**
   Start MySQL in the XAMPP Control Panel and verify port `3306` and credentials in `backend/.env`.
4. **Port 3000 is already in use**
   Vite automatically picks `3001` or `3002`, or you can configure a custom port in `frontend/vite.config.ts`.
5. **Browser shows 503 / 404 on `/app`**
   The git-ignored frontend bundle has not been built yet. Run `npm run build:frontend` from the project root.
6. **App shows stale UI after an update**
   Hard-refresh with `Ctrl+F5`. If it persists, run `npm run build:frontend` and hard-refresh again.
7. **API calls fail with 401 after login, or downloads open a login page**
   Sign out and sign back in. In dev, verify `frontend/.env` has `VITE_API_URL=http://127.0.0.1:8000/api` and `backend/.env` lists dev origins in `SANCTUM_STATEFUL_DOMAINS`.
8. **Vite fails with a Node.js version error**
   Install Node.js `20.19+` or `22.12+` (Node 22 LTS recommended; Node 18 is unsupported), delete `frontend/node_modules`, and run `npm install`.
9. **Composer fails with `phpoffice/phpspreadsheet ... requires php < 8.5`**
   Switch XAMPP to PHP 8.2, 8.3, or 8.4 and re-run `composer install`.
10. **Excel export fails with a `ZipArchive` or GD error**
    Uncomment `extension=zip` and `extension=gd` in `C:\xampp\php\php.ini`, restart Apache/MySQL, and confirm with `php -m`.
11. **Live camera preview is blank from another PC**
    Browsers restrict camera access to `localhost` or HTTPS. Over plain HTTP on the LAN, use the photo upload button in the member form, or serve over HTTPS.
12. **`npm run dev` cannot find MySQL on macOS / Linux or a custom XAMPP path**
    `scripts/mysql-start.cjs` expects `C:\xampp`. Start MySQL manually, then run `npm run backend` and `npm run frontend` in separate terminals.
13. **Database backup reports `mysqldump` is unavailable**
    Add `C:\xampp\mysql\bin` to Windows `PATH`, or use the in-app Backup view (falls back to a PHP-generated SQL dump).

</details>

---

## License & Contact

- **License:** [TODO: license]
- **Maintainer:** [TODO: maintainer contact]

<p align="center">
  <img src="docs/assets/footer.svg" alt="OSCA Pagsanjan Footer" width="100%" />
</p>
