# PulseBoard

**A multi-tenant website uptime monitoring platform built with Python, FastAPI, PostgreSQL, Redis, Celery, and React.**

PulseBoard helps users monitor website availability, track response times, manage incidents, view monitoring analytics, configure webhook alerts, and publish public status pages.

It demonstrates practical backend engineering concepts including multi-tenant architecture, asynchronous task processing, database concurrency control, incident lifecycle management, caching, security validation, and production deployment.

## Features

### 1. Authentication and Multi-Tenancy

- User registration and login
- JWT-based authentication
- Argon2 password hashing
- Workspace-based tenant isolation
- Admin and Member roles
- Workspace membership management
- Workspace plan management

### 2. Website Monitoring

- Create, view, update, and delete monitors
- Support for HTTP GET and HEAD requests
- Configurable monitoring intervals and request timeouts
- Configurable expected HTTP status codes
- Manual check-now functionality
- Monitor states: Unknown, Up, and Down
- Monitoring history and response-time analytics
- Workspace-scoped monitor management

### 3. Subscription Plan Limits

| Plan | Maximum Monitors | Minimum Check Interval |
|---|---:|---:|
| Free | 3 | 60 seconds |
| Pro | 20 | 30 seconds |

These are application-level plan limits. Real payment processing and subscription billing are not implemented.

### 4. Incident Management

- Incident creation after three consecutive monitoring failures
- Automatic monitor state transitions
- Consecutive failure tracking
- Incident recovery and resolution
- Prevention of duplicate open incidents for the same monitor
- Incident listing and management

### 5. Alerts and Notifications

- Discord webhook alert channels
- Notifications when incidents open and resolve
- Alert delivery history
- Duplicate successful alert prevention
- Retry handling with exponential backoff
- Webhook URL validation

### 6. Public Status Pages

- Public HTML status pages
- Public JSON status endpoints
- Monitor visibility controls
- 24-hour, 7-day, and 30-day uptime statistics
- Redis caching
- Cache invalidation when public monitor data changes

### 7. Monitoring Analytics

- Uptime percentage calculations
- Successful and failed check statistics
- Response-time history
- Average, minimum, and maximum response times
- Monitoring result history
- Dashboard activity visualization

### 8. Overview Dashboard

- Total monitor count
- Operational monitor count
- Active incident count
- Average response time
- Monitoring activity chart
- 24-hour, 7-day, and 30-day activity periods
- Current service health summary
- Recent monitor overview
- Workspace-aware dashboard data
- Admin and Member dashboard access

### 9. Observability

- Prometheus application metrics
- Grafana dashboards
- NGINX reverse proxy
- Application health endpoint
- Security response headers

## Technology Stack

| Component | Technology |
|---|---|
| Backend | Python, FastAPI |
| Frontend | React, Vite |
| Database | PostgreSQL 16 |
| ORM | SQLAlchemy |
| Database Migrations | Alembic |
| Authentication | JWT, Argon2 |
| Background Tasks | Celery |
| Message Broker | Redis 7 |
| Caching | Redis |
| HTTP Requests | HTTPX |
| Metrics | Prometheus |
| Dashboards | Grafana |
| Reverse Proxy | NGINX |
| Containerization | Docker, Docker Compose |
| Testing | Pytest, pytest-cov |
| Deployment | Railway |

## System Architecture

PulseBoard uses an API-driven architecture with asynchronous background monitoring.

```text
                    Client
                      |
                      v
              React Dashboard
                      |
                      v
               FastAPI API
                      |
       +--------------+--------------+
       |              |              |
       v              v              v
  PostgreSQL        Redis        Prometheus
       |              |              |
       |              v              v
       |       Celery Worker       Grafana
       |              |
       |        HTTP Checks
       |              |
       +<------ Monitoring Results
                      |
                 NGINX Proxy
```

The application separates user-facing API operations from scheduled monitoring and background task execution.

## Background Monitoring Workflow

PulseBoard uses Celery Worker and Celery Beat to execute monitoring tasks asynchronously.

1. Celery Beat triggers the monitor dispatcher every 10 seconds.
2. The dispatcher selects active monitors whose next check time is due.
3. PostgreSQL `SELECT FOR UPDATE SKIP LOCKED` prevents concurrent dispatchers from claiming the same monitor rows.
4. The dispatcher updates the next check time and queues monitoring tasks.
5. Celery workers execute HTTP checks against configured websites.
6. Monitoring results are saved in PostgreSQL.
7. The monitor state machine updates monitor states and manages incidents.
8. Alert tasks deliver Discord webhook notifications when incidents open or resolve.

The dispatcher processes batches of up to 100 monitors.

### Scheduled Cleanup

Celery Beat schedules a daily cleanup task at midnight UTC.

Monitoring results older than 30 days are deleted.

## Database Design

PulseBoard uses SQLAlchemy models with Alembic-managed database migrations.

### Database Tables

1. `users` — user accounts and password hashes
2. `workspaces` — tenant and plan information
3. `memberships` — user-to-workspace relationships and roles
4. `monitors` — website monitoring configuration and current state
5. `monitor_results` — individual monitoring check results
6. `incidents` — outage and recovery records
7. `alert_channels` — workspace webhook configurations
8. `alert_log` — alert delivery attempts and outcomes

### Database Design Decisions

- Unique constraints prevent duplicate user/workspace memberships.
- A partial unique index permits only one unresolved incident per monitor.
- Monitoring history is associated with both monitor and workspace.
- `SKIP LOCKED` supports concurrent dispatch without multiple dispatchers claiming the same monitor.
- Alembic manages schema changes through versioned migrations.

## Tenant Isolation

Each workspace owns its monitors, monitoring results, incidents, and alert channels.

Authenticated workspace operations use the `X-Workspace-ID` request header.

The backend verifies workspace membership and role permissions before allowing access.

Monitoring results also contain a workspace ID, allowing analytics and history queries to enforce tenant boundaries.

## Uptime Calculation

PulseBoard calculates uptime using successful monitoring checks divided by total monitoring checks within the selected time window.

```text
Uptime Percentage =
    (Successful Checks / Total Monitoring Checks) * 100
```

The application calculates:

- 24-hour uptime
- 7-day uptime
- 30-day uptime

The API returns total checks, successful checks, failed checks, and uptime percentage.

If no checks exist in a time window, the uptime percentage is returned as null.

## API Overview

Interactive API documentation is available through Swagger UI.

| API Prefix | Functionality |
|---|---|
| `/auth` | Registration, login, and current-user information |
| `/workspace` | Workspace membership and plan management |
| `/monitors` | Monitor CRUD, manual checks, history, and analytics |
| `/incidents` | Incident listing and details |
| `/alert-channels` | Webhook channel management |
| `/dashboard` | Workspace-scoped dashboard activity |
| `/status` | Public HTML and JSON status pages |
| `/health` | Application health check |
| `/metrics` | Prometheus application metrics |

## Local Setup

### Prerequisites

- Docker
- Docker Compose
- Git

### Step 1: Clone the Repository

```bash
git clone https://github.com/vineelkoushik/PulseBoard.git
cd PulseBoard
```

### Step 2: Configure Environment Variables

```bash
cp .env.example .env
```

Review `.env` and configure a secure JWT secret. Keep environment files and credentials private.

Example environment settings:

```env
DATABASE_URL=postgresql+psycopg://pulseboard:pulseboard@db:5432/pulseboard
REDIS_URL=redis://redis:6379/0
JWT_SECRET=replace-this-with-a-random-secret
ENV=development
CORS_ORIGINS=http://localhost:5173
```

### Step 3: Build and Start Services

```bash
docker compose up --build -d
```

### Step 4: Apply Database Migrations

```bash
docker compose exec api alembic upgrade head
```

The database schema is now initialized.

## Application URLs

| Service | URL |
|---|---|
| FastAPI | http://localhost:8000 |
| Swagger UI | http://localhost:8000/docs |
| ReDoc | http://localhost:8000/redoc |
| Health Check | http://localhost:8000/health |
| Prometheus | http://localhost:9090 |
| Grafana | http://localhost:3000 |
| NGINX Reverse Proxy | http://localhost:8081 |

The NGINX configuration blocks external access to `/metrics`.

Prometheus scrapes the API metrics internally.

## Security

PulseBoard includes application-level security controls:

- JWT secret validation
- Argon2 password hashing
- Login rate limiting using Redis
- Workspace membership and role validation
- Tenant-scoped database queries
- Monitor URL validation to reject localhost, private, and non-public IP destinations
- DNS resolution checks to identify unsafe monitor destinations
- Discord webhook hostname and HTTPS validation
- HTTP redirects disabled for monitoring and webhook requests
- CORS restricted to configured origins
- Security response headers
- NGINX blocks public access to the metrics endpoint
- Production configuration rejects known default JWT secrets

### Security Limitation

DNS validation and the subsequent HTTP connection are separate operations.

DNS rebinding and time-of-check/time-of-use risks require additional network-level protections in a production environment.

## Testing

PulseBoard uses Pytest for automated testing.

Run the complete test suite:

```bash
pytest -v
```

Measure application code coverage:

```bash
pytest --cov=app --cov-report=term-missing
```

### Latest Recorded Verification

- Backend tests: 156 passed
- Frontend production build: Successful
- Dashboard activity API: 24h, 7d, and 30d requests returned HTTP 200
- Railway API deployment: Active
- Admin production dashboard: Verified
- Member production dashboard: Verified

Test counts and coverage may change as the codebase evolves.

## Production Deployment

PulseBoard's production application is deployed on Railway.

Production application:

https://pulseboard-api-production.up.railway.app/app

The production deployment serves the React dashboard and FastAPI backend.

The application includes a separate Docker Compose production configuration for a production-style self-hosted deployment.

## Known Limitations

- The current deployment targets a single-region monitoring architecture.
- Multi-region monitoring is not implemented.
- Real subscription billing and payment processing are not implemented.
- Alert delivery currently supports Discord webhooks.
- DNS validation requires additional network-level protections against DNS rebinding and TOCTOU risks.

## Project Goals

PulseBoard was built to demonstrate practical backend engineering concepts, including:

- REST API development with FastAPI
- Multi-tenant application architecture
- Authentication and authorization
- Relational database design
- Asynchronous background processing
- Distributed task scheduling
- Transaction locking and concurrency control
- Incident lifecycle management
- Webhook delivery and retries
- SSRF protection
- Caching and cache invalidation
- Automated testing
- Observability
- Production deployment

## License

This project is currently maintained as a personal portfolio and learning project.
