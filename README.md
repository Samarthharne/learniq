# 🎓 Learn IQ — Complete Project Overview

> **Learn IQ** is a full-stack **Learning Management System (LMS) with an integrated Online Judge (OJ)**. Think of it as a combination of **Google Classroom + LeetCode**, specifically designed for coding education. Teachers create classrooms, publish coding assignments, and monitor student performance in real-time. Students solve coding problems, submit code, and get instant automated verdicts.

---

## 📌 Table of Contents

1. [High-Level Architecture](#high-level-architecture)
2. [Frontend](#-service-1-frontend-react--vite--typescript)
3. [Backend](#-service-2-backend-flask--python)
4. [Code Execution Engine](#-service-3-code-execution-engine-the-online-judge)
5. [Nginx (Reverse Proxy)](#-service-4-nginx-reverse-proxy--load-balancer)
6. [PostgreSQL](#-service-5-postgresql-16)
7. [Redis](#-service-6-redis-7)
8. [Deployment Strategy](#-deployment-strategy)
9. [Security Summary](#-security-summary)
10. [Likely Professor Cross-Questions](#-likely-professor-cross-questions)

---

## 🏗️ High-Level Architecture

The system is made up of **6 distinct services**, each containerized independently:

```
[ Browser / Client ]
        │
        ▼
  ┌─────────────┐    Port 80 / 443
  │   NGINX      │◄──────────────────── All Traffic Enters Here
  │ (Reverse     │
  │  Proxy /     │
  │  Load Bal.)  │
  └──────┬───────┘
         │
    ┌────┼────────────┬────────────────┐
    ▼    ▼            ▼                ▼
┌────────┐  ┌──────────────┐  ┌──────────────┐
│Frontend│  │   Backend    │  │  Code Judge  │
│(React) │  │ (Flask API)  │  │ Microservice │
│ Nginx  │  │ Gunicorn +   │  │  (Flask +    │
│ Static │  │ Eventlet     │  │  Docker Pool)│
└────────┘  └──────┬───────┘  └──────┬───────┘
                   │                  │
          ┌────────┼────────┐         │ docker exec
          ▼        ▼        ▼         ▼
     ┌─────────┐ ┌──────┐ ┌─────────────────────┐
     │PostgreSQL│ │Redis │ │ Sandboxed Executor  │
     │ Database │ │Cache │ │  Containers (Pool   │
     │  (ORM)   │ │(Pub  │ │  of 24+ containers) │
     └─────────┘ │ Sub) │ └─────────────────────┘
                 └──────┘
```

---

## 🧩 Service 1: Frontend (React + Vite + TypeScript)

### Tech Stack

| Technology | Role |
|------------|------|
| **React 19** + **TypeScript** | Component-based UI with type safety |
| **Vite** | Build tool — fast HMR in dev, optimized bundle for prod |
| **Tailwind CSS v4** | Utility-first styling |
| **React Router v7** | Client-side SPA routing |
| **Socket.IO Client** | Real-time WebSocket connection to backend |
| **Monaco Editor** | Embedded VS Code editor in the browser |
| **Framer Motion** | Animations |

### Pages & Routes

| Route | Component | Description |
|-------|-----------|-------------|
| `/` | `Home` | Public landing page (Hero, Features, TechStack, UserRoles, TechnicalTrust) |
| `/login` | `Login.tsx` | JWT authentication |
| `/signup` | `Signup.tsx` | Role-based registration (`teacher` / `student`) |
| `/dashboard/*` | `Dashboard.tsx` | Role-aware dashboard (teacher view vs student view) |
| `/solve/:id` | `SolveAssignment.tsx` | Code editor + assignment solver |
| `/contest/:id` | `ContestPage.tsx` | Live competitive contest page |

### Key Design Decisions

- **`ProtectedRoute`** wraps every route — checks auth and role. Non-authenticated users hitting `/dashboard` are redirected to `/login`.
- **`AuthContext`** stores JWT token + user info in React context (global state, no Redux needed).
- **`ThemeProvider`** provides dark/light mode switching across the entire app.
- `Dashboard.tsx` conditionally renders the **Teacher Dashboard** or **Student Dashboard** based on `user.role`.

### Docker Build (Multi-Stage)

```dockerfile
# Stage 1: Node.js builds the React app → produces /dist
FROM node:20-alpine AS build
RUN npm run build

# Stage 2: Lightweight Nginx serves only the static files
FROM nginx:1.25-alpine
COPY --from=build /app/dist /usr/share/nginx/html
```

- Final image has **no Node.js** — just static HTML/JS/CSS served by Nginx.
- Runs as **2 replicas** behind the main Nginx load balancer.

---

## 🧩 Service 2: Backend (Flask + Python)

### Tech Stack

| Technology | Role |
|------------|------|
| **Flask** | Web framework |
| **Flask-SQLAlchemy** | ORM for database models |
| **Flask-JWT-Extended** | JWT auth — `Authorization: Bearer <token>` |
| **Flask-SocketIO** | WebSocket support (eventlet async mode) |
| **Gunicorn + Eventlet** | Production WSGI server with async green-thread workers |
| **Redis (via SocketIO)** | Message queue enabling real-time events across multiple replicas |
| **Flasgger (Swagger)** | Auto-generated API docs at `/api/docs/` |

### API Blueprint Structure (REST API)

All routes are Flask Blueprints under `/api/...`:

| Blueprint | Prefix | Key Endpoints |
|-----------|--------|---------------|
| `auth` | `/api/auth/` | `POST /register`, `POST /login`, `GET /me`, `PUT /profile` |
| `classrooms` | `/api/classrooms/` | CRUD for classrooms, enrol students |
| `batches` | `/api/batches/` | Create batches, join via 6-char code, manage students |
| `assignments` | `/api/assignments/` | CRUD assignments, session timer management |
| `testcases` | `/api/testcases/` | Create/edit test cases per assignment |
| `submissions` | `/api/submissions/` | `POST /run` (test), `POST /submit` (grade), view history |
| `contests` | `/api/contests/` | Create/join contests, leaderboards, real-time updates |
| `analytics` | `/api/analytics/` | Dashboard stats for teachers and students |
| `assistant` | `/api/assistant/` | Gemini AI proxy for chat + assignment generation |
| `dashboard` | `/api/dashboard/` | Aggregated data for dashboard widgets |

### Database Models (PostgreSQL)

10 SQLAlchemy models with proper foreign key cascades:

```
User ──────── Classroom ──────── Batch ──────── BatchStudent
               │                   │
               │             BatchAssignment
               │                   │
               └─────── Assignment ──────── TestCase
                              │   │
                         AssignmentSession    │
                              │         SubmissionResult
                         Submission ─────────┘
                              │
                     AssignmentUnlock

Contest ──── ContestProblem (→ Assignment)
       └──── ContestBatch   (→ Batch)
```

**Key design decisions in models:**

- `User.role` is either `"teacher"` or `"student"` — controls all authorization
- `Batch` has a unique 6-character `join_code` students use to self-enrol
- `AssignmentSession` tracks elapsed time **server-side** (prevents cheating with client-side timers)
- `Submission.replay_log` stores a keystroke log for the teacher's submission replay feature
- `AssignmentUnlock` allows teachers to grant extra attempts to specific students
- `Contest` has a computed `status` property: `upcoming` / `running` / `ended`

### Real-Time Events (Socket.IO)

After a student submits code, the backend emits WebSocket events:

| Event | Room | Recipient |
|-------|------|-----------|
| `submission_received` | `classroom_<id>` | Teacher sees verdict live on dashboard |
| `submission_received` | `user_<id>` | Student sees their own verdict |
| `leaderboard_updated` | `contest_<id>` | All contest participants update leaderboard |

> **Why Redis?** Redis is the pub/sub message queue between Gunicorn workers. Without it, a WebSocket event emitted by Worker A would never reach a client connected to Worker B.

### Gunicorn Configuration

```
Worker class:     eventlet (async green-threads)
Workers per replica:   3
Connections per worker: 1,000

3 workers × 1,000 connections × 3 replicas = 9,000 concurrent connections
```

- Worker recycling after 2,000 requests (prevents memory leaks)
- `preload_app = True` — app loaded once, then forked (shared memory via copy-on-write)

### Gemini AI Integration

The `/api/assistant/` routes are a **server-side proxy** to Google Gemini:

- **`/chat`** — General Q&A chatbot on the landing page
- **`/generate-assignment`** — Teachers describe a problem in plain English; Gemini returns a full assignment JSON (title, description, test cases with expected outputs)

> The `GEMINI_API_KEY` never reaches the browser — it's stored server-side as an environment variable.

---

## 🧩 Service 3: Code Execution Engine (The "Online Judge")

This is the most architecturally interesting service.

### The Problem It Solves

User-submitted code is **untrusted**. Running it directly would let students destroy the server (infinite loops, fork bombs, file system access, network access). The solution is **sandboxed Docker containers**.

### Architecture: Container Pool + Work-Stealing Scheduler

```
   POST /execute (code + test cases)
         │
         ▼
   Flask App (Gunicorn, 64 threads)
         │
         ▼
  WorkStealingScheduler
         │  (finds least-loaded queue)
         ▼
  WorkerQueue[exec-<id>-0]  ─── Worker Thread ─── docker exec -i exec-<id>-0  python3 executor.py
  WorkerQueue[exec-<id>-1]  ─── Worker Thread ─── docker exec -i exec-<id>-1  python3 executor.py
  WorkerQueue[exec-<id>-2]  ─── Worker Thread ─── docker exec -i exec-<id>-2  python3 executor.py
  ...
  WorkerQueue[exec-<id>-23] ─── Worker Thread ─── docker exec -i exec-<id>-23 python3 executor.py
```

**How it works (step-by-step):**

1. On startup, **24 executor containers** are pre-started (`exec-<hostname>-0` through `-23`)
2. Each container is a long-running sandboxed environment — it just **sleeps**, waiting for work
3. Code arrives → submitted to the **WorkStealingScheduler** → assigned to least-loaded queue
4. Per-container daemon thread picks up the task → runs `docker exec -i <container> python3 executor.py` (code is piped in via stdin)
5. Executor inside the container compiles/runs the code against all test cases → returns JSON via stdout
6. If a container crashes or times out → **automatically replaced** with a fresh one

### Container Security Constraints (per executor)

```bash
--network none                        # No internet access
--memory 256MB                        # Memory hard limit
--pids-limit 128                      # No fork bombs
--cap-drop ALL                        # No Linux capabilities
--security-opt no-new-privileges      # Cannot escalate privileges
--read-only                           # Read-only filesystem
--tmpfs /tmp/run:rw,nosuid,size=64m   # Only 64MB writable scratch space
```

### Two Docker Images

| Image | Base | Contents | Purpose |
|-------|------|----------|---------|
| `code-judge-executor` | Ubuntu 22.04 | Python3, G++, Java JDK, non-root `runner` user | The sandbox that runs untrusted code |
| `code-execution-api` | Python 3.11 slim | Flask, Docker CLI | The controller service that manages sandboxes |

> **Important:** The controller mounts `/var/run/docker.sock` (the host Docker socket) to manage sibling containers on the host. It is **not** Docker-in-Docker — these are sibling containers, not nested ones.

### Work-Stealing Algorithm

Each container has its own **deque (double-ended queue)**:

- New tasks pushed to the **front** (LIFO — fresh tasks served first for low latency)
- Idle containers **steal tasks from the back** of the busiest peer's queue (FIFO — oldest tasks stolen)
- Provides: automatic load balancing + good cache locality

### Supported Languages

| Language | Compilation | Execution |
|----------|-------------|-----------|
| **Python** | None (interpreted) | `python3 solution.py` |
| **C++** | `g++ -O2 solution.cpp -o solution` | `./solution` |
| **Java** | `javac Solution.java` | `java Solution` |

---

## 🧩 Service 4: Nginx (Reverse Proxy + Load Balancer)

All external traffic hits Nginx first. It is the system's "front door".

### Routing Logic

| URL Pattern | Forwards To | Notes |
|-------------|-------------|-------|
| `/api/auth/*` | Backend `:8001` | **5 req/s** rate limit (anti brute-force) |
| `/api/*` | Backend `:8001` | **30 req/s** rate limit |
| `/socket.io/*` | Backend `:8001` | WebSocket upgrade, 7-day timeout |
| `/judge/*` | Code Judge `:5000` | **10 req/s** rate limit, URL rewritten |
| `/` (catch-all) | Frontend `:80` | React SPA (served last) |

### Key Features

- **Rate limiting**: 3 zones — `auth` (5/s), `api` (30/s), `judge` (10/s)
- **`ip_hash` sticky sessions** on backend upstream — required so WebSocket (HTTP-polling fallback) stays on the same backend replica
- **Gzip compression** for JS, CSS, JSON
- **Security headers**: CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy
- **WebSocket support**: Proper `Upgrade` + `Connection` headers for `/socket.io/`
- **Docker DNS**: Uses `resolver 127.0.0.11` (Docker's embedded DNS) for service discovery across replicas

---

## 🧩 Service 5: PostgreSQL 16

- **Primary relational datastore** for all persistent data
- Custom `postgresql.conf` tuned for ~1,000 concurrent users
- SQLAlchemy connection pool: **20 connections × 3 workers × 3 replicas = 180 connections** (well under PostgreSQL's max of 500)
- `pool_pre_ping=True` — verifies connections before use (handles idle timeouts gracefully)
- Data persisted via Docker named volume `postgres_data`

---

## 🧩 Service 6: Redis 7

Serves three purposes:

| Purpose | Description |
|---------|-------------|
| **Socket.IO Message Queue** | Pub/Sub bridge so any backend replica can emit real-time events to any connected client |
| **Rate-limit State** | Shared state across processes |
| **Session Cache** | Fast key-value lookups |

**Configuration highlights:**
- `maxmemory 256mb` with `allkeys-lru` eviction (safe for a cache workload)
- `appendonly yes` + `appendfsync everysec` — durability with max 1-second data loss risk
- Data persisted via Docker named volume `redis_data`

---

## 🚀 Deployment Strategy

### Development

```bash
# Frontend — hot-reloading dev server
cd frontend && npm run dev         # http://localhost:5173

# Backend — Flask dev server
cd backend && python app.py        # http://localhost:8001

# Code Judge
cd code-execution-api && python app/app.py
```

### Production (Single Command)

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

This single command:
1. Builds all 4 custom Docker images (frontend, backend, code-judge, nginx)
2. Pulls `postgres:16-alpine` and `redis:7-alpine`
3. Wires everything together in 2 isolated Docker networks
4. Starts all services with health checks and `restart: unless-stopped`

### Network Isolation (Two Bridge Networks)

```
frontend-net:   Nginx ↔ Frontend
backend-net:    Nginx ↔ Backend ↔ Code-Judge ↔ PostgreSQL ↔ Redis
```

The frontend container has **zero access** to the database or Redis — it is completely isolated.

### Horizontal Scaling

```bash
# Scale backend to 5 replicas (on the fly, no downtime)
docker compose -f docker-compose.prod.yml up -d --scale backend=5

# Scale code judge to 3 replicas
docker compose -f docker-compose.prod.yml up -d --scale code-judge=3
```

### Resource Limits (per container)

| Service | CPU Limit | Memory Limit | Default Replicas |
|---------|-----------|--------------|------------------|
| Nginx | 2.0 cores | 512 MB | 1 |
| Frontend | 0.5 cores | 128 MB | 2 |
| Backend | 1.5 cores | 512 MB | **3** |
| Code Judge | 2.0 cores | 1 GB | **2** |
| PostgreSQL | 2.0 cores | 1 GB | 1 |
| Redis | 0.5 cores | 300 MB | 1 |

---

## 🔐 Security Summary

| Layer | Mechanism |
|-------|-----------|
| **Authentication** | JWT tokens (Bearer), 24-hour expiry in production |
| **Passwords** | Bcrypt hashing (`werkzeug.security`), enforced policy: uppercase + lowercase + digit + 8+ chars |
| **Code Execution** | Sandboxed Docker containers: no network, read-only FS, capped memory/PIDs, no Linux capabilities |
| **API** | Rate limiting (Nginx zones), CORS configuration, `@require_role` decorator per route |
| **Infrastructure** | Non-root users in all containers, Docker network isolation, `no-new-privileges` security option |

---

## 🎯 Likely Professor Cross-Questions

**Q: Why use WebSockets (Socket.IO) instead of polling?**
> Polling would require every student to repeatedly hit `/api/submissions/status` every second — that is N × freq requests/second. With WebSockets, the server pushes updates only when something changes. The teacher's dashboard sees submission verdicts appear instantly without refresh.

---

**Q: Why does the Code Judge need Docker — can't you just run `exec()` in Python?**
> Python's `subprocess` or `exec()` runs code with the same privileges as the server process. A student could read environment variables, access the filesystem, make network calls, or run an infinite loop that hangs the server. Docker containers provide kernel-level isolation with strict resource limits.

---

**Q: Why does the Code Judge mount `/var/run/docker.sock`? Is that Docker-in-Docker?**
> No. It mounts the host Docker socket so the code-judge service can issue `docker exec` commands against sibling containers that also run on the host. The executor containers are peers — not children — of the code-judge container. True Docker-in-Docker (DinD) would run a separate Docker daemon inside a container, which is heavier and more complex.

---

**Q: What happens if a student submits an infinite loop?**
> The `docker exec` call has a 60-second hard timeout (`subprocess.run(..., timeout=EXEC_TIMEOUT)`). When it expires, the container is force-removed (`docker rm -f`), a `504 Execution Timed Out` is returned to the student, and the work-stealing scheduler automatically starts a fresh replacement container.

---

**Q: How does the timed assignment timer work? Can students cheat?**
> The `AssignmentSession` model on the server tracks `elapsed_seconds` and `last_resumed_at`. Elapsed time is computed server-side: `(now - last_resumed_at) + previously_stored_elapsed`. The student's browser clock is irrelevant — only the server's clock matters. Students cannot manipulate time by changing their system clock.

---

**Q: How do real-time contest leaderboards work?**
> When a student submits during a contest, the backend emits a `leaderboard_updated` Socket.IO event to the `contest_<id>` room. All clients in that room (including the teacher and all contestants) receive this event and re-fetch the leaderboard via a REST call. Redis pub/sub ensures the event reaches clients connected to any backend replica, not just the one that processed the submission.

---

**Q: What is the work-stealing algorithm and why not use a simple round-robin queue?**
> Work stealing gives each container its own queue. Tasks are served LIFO (low latency). When a container's queue is empty, its idle thread steals from the busiest peer. This means: (1) no global queue lock contention, (2) good cache locality (container processes its own tasks), and (3) automatic rebalancing when one container is hot.

---

**Q: Why two separate Nginx instances?**
> There are two logically distinct Nginx roles. (1) The **outer Nginx** in `nginx/` handles all external traffic: reverse proxy, load balancing, rate limiting, SSL termination. (2) Each **frontend container** runs its own lightweight Nginx purely to serve the static React `dist/` files over HTTP. The outer Nginx proxies `/` requests to the inner frontend Nginx instances.

---

**Q: Why Flask over Django or FastAPI?**
> Flask's lightweight, explicit blueprint architecture made it easy to organise the 10 API modules independently. Flask-SocketIO integrates natively with Gunicorn + Eventlet for async WebSocket support. FastAPI would also be a valid choice (better async), but Flask's maturity and the team's existing familiarity made it the practical choice.

---

**Q: How does the platform scale to 1,000 concurrent users?**
> - **Nginx** handles up to `workers × 4,096` = ~32,768 simultaneous connections
> - **Backend**: 3 replicas × 3 workers × 1,000 green-threads = 9,000 concurrent connections
> - **Code Judge**: 2 replicas × 64 threads = 128 concurrent code executions, backed by 48 pre-warmed containers
> - **PostgreSQL**: Connection pool capped at 180 (20 conn × 3 workers × 3 replicas), well under PG's 500 limit
> - **Redis**: Handles the pub/sub fan-out at microsecond latency
> - All services have CPU + memory limits to prevent one service from starving another

---

*Generated: 2026-03-06 | Learn IQ Final Year Project*
