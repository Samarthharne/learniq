.PHONY: prod dev down build logs status scale-backend scale-judge db-backup clean venv

COMPOSE = docker compose -f docker-compose.prod.yml --env-file .env.production

# ═══════════════════════════════════════════════════════════════════════════
#  Production
# ═══════════════════════════════════════════════════════════════════════════

## Start all services in production mode
prod:
	@echo "Building executor image..."
	docker build -t code-judge-executor -f code-execution-api/Dockerfile.executor code-execution-api/
	@echo "Starting Learn-IQ production stack..."
	$(COMPOSE) up -d --build
	@echo ""
	@echo "╔═══════════════════════════════════════════════════════════╗"
	@echo "║  Learn-IQ is running at http://localhost                 ║"
	@echo "║  API docs:   http://localhost/api/docs/                  ║"
	@echo "║  Health:     http://localhost/health                     ║"
	@echo "╚═══════════════════════════════════════════════════════════╝"

## Build without starting
build:
	docker build -t code-judge-executor -f code-execution-api/Dockerfile.executor code-execution-api/
	$(COMPOSE) build

## Stop everything
down:
	$(COMPOSE) down

## Follow logs (all services)
logs:
	$(COMPOSE) logs -f

## Show running services
status:
	$(COMPOSE) ps

# ═══════════════════════════════════════════════════════════════════════════
#  Scaling
# ═══════════════════════════════════════════════════════════════════════════

## Scale backend to N replicas: make scale-backend N=5
scale-backend:
	$(COMPOSE) up -d --no-recreate --scale backend=$(N)

## Scale code-judge to N replicas: make scale-judge N=3
scale-judge:
	$(COMPOSE) up -d --no-recreate --scale code-judge=$(N)

# ═══════════════════════════════════════════════════════════════════════════
#  Database
# ═══════════════════════════════════════════════════════════════════════════

## Backup PostgreSQL
db-backup:
	@mkdir -p backups
	$(COMPOSE) exec postgres pg_dump -U $${POSTGRES_USER:-learniq} $${POSTGRES_DB:-learniq} \
		| gzip > backups/learniq_$$(date +%Y%m%d_%H%M%S).sql.gz
	@echo "Backup saved to backups/"

## Connect to PostgreSQL shell
db-shell:
	$(COMPOSE) exec postgres psql -U $${POSTGRES_USER:-learniq} $${POSTGRES_DB:-learniq}

## Connect to Redis CLI
redis-cli:
	$(COMPOSE) exec redis redis-cli

# ═══════════════════════════════════════════════════════════════════════════
#  Cleanup
# ═══════════════════════════════════════════════════════════════════════════

## Create / refresh the single project-level Python venv
venv:
	python3 -m venv venv
	venv/bin/pip install -q --upgrade pip
	venv/bin/pip install -r requirements.txt
	@echo "✓  venv ready — activate with: source venv/bin/activate"

## Stop everything and remove volumes (DESTRUCTIVE)
clean:
	$(COMPOSE) down -v --remove-orphans
	docker image prune -f

## Remove ALL executor containers (useful after crashes)
clean-executors:
	docker ps -a --filter "name=exec-" --format "{{.Names}}" | xargs -r docker rm -f
