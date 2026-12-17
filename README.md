KYRVOXA
--------------------------------------------------

A Multi-Tenant Website Uptime Monitoring Platform

Built with Python, FastAPI, PostgreSQL, Redis, Celery, and React.

KYRVOXA helps users monitor website availability, track response times, manage incidents, view monitoring analytics, configure webhook alerts, and publish public status pages.

It demonstrates practical backend engineering concepts including multi-tenant architecture, asynchronous task processing, database concurrency control, incident lifecycle management, caching, security validation, automated testing, observability, and production deployment.

IMPORTANT NOTE
--------------------------------------------------

KYRVOXA is a personal portfolio and learning project built to practise backend engineering. It is not a commercial service.

Other unrelated products also use the name "KYRVOXA", and this project is not affiliated with them.

Please do not enter real or sensitive data into the demo deployment.

GitHub Repository:
https://github.com/vineelkoushik/KYRVOXA

Live Application:
https://kyrvoxa-api.up.railway.app/app


FEATURES
--------------------------------------------------

1. Authentication and Multi-Tenancy

- User registration and login
- JWT-based authentication
- Argon2 password hashing
- Workspace-based tenant isolation
- Admin and Member roles
- Workspace membership management
- Workspace plan management
- Role-based workspace authorization
- Secure refresh-token cookie handling for production authentication

2. Website Monitoring

- Create, view, update, and delete monitors
- Support for HTTP GET and HEAD requests
- Configurable monitoring intervals and request timeouts
- Configurable expected HTTP status codes
- Manual check-now functionality
- Monitor states: Unknown, Up, and Down
- Monitoring history and response-time analytics
- Public visibility toggle for individual monitors
- Workspace-scoped monitor management
- Automatic background monitoring

3. Subscription Plan Limits

Free Plan:
- Maximum 3 monitors
- Minimum check interval of 60 seconds

Pro Plan:
- Maximum 20 monitors
- Minimum check interval of 30 seconds

These are application-level plan limits.

Real payment processing and subscription billing are not implemented.

4. Incident Management

- Incident creation after three consecutive monitoring failures
- Automatic monitor state transitions
- Consecutive failure tracking
- Incident recovery and resolution
- Prevention of duplicate open incidents for the same monitor
- Incident listing and management
- Incident lifecycle tracking

5. Alerts and Notifications

- Discord webhook alert channels
- Notifications when incidents open and resolve
- Alert delivery history
- Duplicate successful alert prevention
- Retry handling with exponential backoff
- Webhook URL validation
- Asynchronous alert delivery

6. Public Status Pages

- Public HTML status pages
- Public JSON status endpoints
- Monitor visibility controls, including hiding monitor data and incident history when disabled
- Workspace-slug-based public status page URLs
- 24-hour, 7-day, and 30-day uptime statistics
- Redis caching
- Cache invalidation when public monitor data changes

7. Monitoring Analytics

- Uptime percentage calculations
- Successful and failed check statistics
- Response-time history
- Average, minimum, and maximum response times
- Monitoring result history
- Dashboard activity visualization
- Time-window-based monitoring statistics

8. Overview Dashboard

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

9. Observability

- Prometheus application metrics
- Grafana integration
- NGINX reverse proxy
- Application health endpoint
- Security response headers
- Monitoring and application metrics


TECHNOLOGY STACK
--------------------------------------------------

Backend:
Python, FastAPI

Frontend:
React, Vite

Database:
PostgreSQL 16

ORM:
SQLAlchemy

Database Migrations:
Alembic

Authentication:
JWT, Argon2

Background Tasks:
Celery Worker, Celery Beat

Message Broker and Caching:
Redis 7

HTTP Requests:
HTTPX

Metrics:
Prometheus

Monitoring Dashboards:
Grafana

Reverse Proxy:
NGINX

Containerization:
Docker, Docker Compose

Testing:
Pytest, pytest-cov

Deployment:
Railway


SYSTEM ARCHITECTURE
--------------------------------------------------

KYRVOXA uses an API-driven architecture with asynchronous background monitoring.

Client
  |
  v
React Dashboard
  |
  v
FastAPI API
  |
  +-------------------+-------------------+
  |                   |                   |
  v                   v                   v
PostgreSQL           Redis             Prometheus
  |                   |                   |
  |                   v                   v
  |             Celery Worker           Grafana
  |                   |
  |              HTTP Checks
  |                   |
  +<---------- Monitoring Results
  |
  v
NGINX Reverse Proxy

The application separates user-facing API operations from scheduled monitoring and background task execution.

PostgreSQL stores application data and monitoring results.

Redis provides message broker and caching functionality.

Celery Worker executes monitoring and background tasks.

Celery Beat schedules recurring monitoring dispatch and cleanup tasks.

Prometheus collects application metrics, while Grafana provides metrics visualization.


BACKGROUND MONITORING WORKFLOW
--------------------------------------------------

KYRVOXA uses Celery Worker and Celery Beat to execute monitoring tasks asynchronously.

1. Celery Beat triggers the monitor dispatcher every 10 seconds.

2. The dispatcher selects active monitors whose next check time is due.

3. PostgreSQL SELECT FOR UPDATE SKIP LOCKED prevents concurrent dispatchers from claiming the same monitor rows.

4. The dispatcher updates the next check time and queues monitoring tasks.

5. Celery workers execute HTTP checks against configured websites.

6. Monitoring results are saved in PostgreSQL.

7. The monitor state machine updates monitor states and manages incidents.

8. Alert tasks deliver Discord webhook notifications when incidents open or resolve.

The dispatcher processes batches of up to 100 monitors.

SCHEDULED CLEANUP
--------------------------------------------------

Celery Beat schedules a daily cleanup task at midnight UTC.

Monitoring results older than 30 days are deleted.

This prevents monitoring history from growing indefinitely.


DATABASE DESIGN
--------------------------------------------------

KYRVOXA uses SQLAlchemy models with Alembic-managed database migrations.

DATABASE TABLES

1. users
   User accounts and password hashes.

2. workspaces
   Tenant and plan information.

3. memberships
   User-to-workspace relationships and roles.

4. monitors
   Website monitoring configuration and current state.

5. monitor_results
   Individual monitoring check results.

6. incidents
   Outage and recovery records.

7. alert_channels
   Workspace webhook configurations.

8. alert_log
   Alert delivery attempts and outcomes.

DATABASE DESIGN DECISIONS

- Unique constraints prevent duplicate user/workspace memberships.
- A partial unique index permits only one unresolved incident per monitor.
- Monitoring history is associated with both monitor and workspace.
- SELECT FOR UPDATE SKIP LOCKED supports concurrent dispatch without multiple dispatchers claiming the same monitor.
- Alembic manages schema changes through versioned migrations.


TENANT ISOLATION
--------------------------------------------------

Each workspace owns its monitors, monitoring results, incidents, and alert channels.

Authenticated workspace operations use the X-Workspace-ID request header.

The backend verifies workspace membership and role permissions before allowing access.

Monitoring results also contain a workspace ID, allowing analytics and history queries to enforce tenant boundaries.

Workspace-scoped queries help prevent users from accessing data belonging to other workspaces.


UPTIME CALCULATION
--------------------------------------------------

KYRVOXA calculates uptime using successful monitoring checks divided by total monitoring checks within the selected time window.

Uptime Percentage =
    (Successful Checks / Total Monitoring Checks) * 100

The application calculates:

- 24-hour uptime
- 7-day uptime
- 30-day uptime

The API returns total checks, successful checks, failed checks, and uptime percentage.

If no checks exist in a time window, the uptime percentage is returned as null.


API OVERVIEW
--------------------------------------------------

Interactive API documentation is available through Swagger UI.

API Prefix          Functionality

/auth               Registration, login, and current-user information

/workspace          Workspace membership and plan management

/monitors           Monitor CRUD, manual checks, history, and analytics

/incidents          Incident listing and details

/alert-channels     Webhook channel management

/dashboard          Workspace-scoped dashboard activity

/status/{slug}      Public status HTML page
/status/{slug}/json  Public status JSON endpoint

/health             Application health check

/metrics            Prometheus application metrics


LOCAL SETUP
--------------------------------------------------

PREREQUISITES

- Docker
- Docker Compose
- Git

STEP 1: CLONE THE REPOSITORY

git clone https://github.com/vineelkoushik/KYRVOXA.git

cd KYRVOXA

STEP 2: CONFIGURE ENVIRONMENT VARIABLES

cp .env.example .env

Review .env and configure a secure JWT secret.

Keep environment files and credentials private.

Example environment settings:

DATABASE_URL=postgresql+psycopg://pulseboard:pulseboard@db:5432/pulseboard

REDIS_URL=redis://redis:6379/0

JWT_SECRET=replace-this-with-a-random-secret

ENV=development

CORS_ORIGINS=http://localhost:5173

STEP 3: BUILD AND START SERVICES

docker compose up --build -d

STEP 4: APPLY DATABASE MIGRATIONS

docker compose exec api alembic upgrade head

The database schema is now initialized.

The application services can be checked using Docker Compose.


APPLICATION URLS
--------------------------------------------------

FastAPI:
http://localhost:8000

Swagger UI:
http://localhost:8000/docs

ReDoc:
http://localhost:8000/redoc

Health Check:
http://localhost:8000/health

Prometheus:
http://localhost:9090

Grafana:
http://localhost:3000

NGINX Reverse Proxy:
http://localhost:8081

The NGINX configuration blocks external access to the metrics endpoint.

Prometheus scrapes the API metrics internally.


SECURITY
--------------------------------------------------

KYRVOXA includes application-level security controls.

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

SECURITY LIMITATION

DNS validation and the subsequent HTTP connection are separate operations.

DNS rebinding and time-of-check/time-of-use risks require additional network-level protections in a production environment.


TESTING
--------------------------------------------------

KYRVOXA uses Pytest for automated testing.

RUN THE COMPLETE TEST SUITE

pytest -v

MEASURE APPLICATION CODE COVERAGE

pytest --cov=app --cov-report=term-missing

LATEST RECORDED VERIFICATION

- Backend tests: 156 passed (latest previously recorded full-suite run)
- Production login and refresh flow: Verified after refresh-cookie path fix
- Incident creation and recovery: Verified in production
- Discord DOWN and RECOVERED notifications: Confirmed received
- Public status JSON: Verified with monitor uptime and incident history
- Public monitor visibility enabled/disabled behavior: Verified
- Frontend production build: Successful
- Dashboard activity API: 24h, 7d, and 30d requests returned HTTP 200
- Railway API deployment: Active
- Admin production dashboard: Verified
- Member production dashboard: Verified

Test counts and coverage may change as the codebase evolves.


PRODUCTION DEPLOYMENT
--------------------------------------------------

KYRVOXA's production application is deployed on Railway.

Production Application:

https://kyrvoxa-api.up.railway.app/app

The production deployment serves the KYRVOXA-branded React dashboard and FastAPI backend.

The application also includes a separate Docker Compose production configuration for a production-style self-hosted deployment.


PRODUCTION FEATURE VERIFICATION
--------------------------------------------------

The following production behaviors have been manually verified:

- Login and refresh-token flow after correcting the refresh cookie path to /auth
- Failed HTTP check returning status 500 opens an incident after the configured failure threshold
- Discord DOWN notification is delivered when an incident opens
- Restoring the monitor to HTTP 200 resolves the incident
- Discord RECOVERED notification is delivered when the incident resolves
- Public status endpoint returns workspace status, public monitor state, uptime statistics, and recent incidents
- Disabling a monitor's public visibility removes it from public monitor data and public incident history; overall status becomes UNKNOWN when no public monitors remain
- Re-enabling public visibility allows the monitor to appear on the public status page again

These are feature-level production checks and do not replace a full independent security audit or load test.


KNOWN LIMITATIONS
--------------------------------------------------

- The current deployment targets a single-region monitoring architecture.
- Multi-region monitoring is not implemented.
- Real subscription billing and payment processing are not implemented.
- Alert delivery currently supports Discord webhooks.
- DNS validation requires additional network-level protections against DNS rebinding and TOCTOU risks.


PROJECT GOALS
--------------------------------------------------

KYRVOXA was built to demonstrate practical backend engineering concepts, including:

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


DISCLAIMER
--------------------------------------------------

KYRVOXA is a portfolio project.

It has no paid plans, real billing, or service guarantees.

The public demo may be changed, restarted, or taken offline at any time.

KYRVOXA is a personal portfolio project and is not affiliated with or endorsed by unrelated products or services using similar names.


LICENSE
--------------------------------------------------

This project is currently maintained as a personal portfolio and learning project.
