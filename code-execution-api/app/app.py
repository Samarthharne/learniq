"""Code Execution API Service

A Flask-based microservice that securely executes user-submitted code in isolated
Docker containers. It maintains a pool of pre-started containers for fast execution
and validates code against test cases.

Features:
- Container pooling for instant code execution
- Support for Python, C++, and Java
- Resource limits (memory, CPU time, execution time)
- Test case validation with detailed results
- Health monitoring and automatic container recycling
"""

from flask import Flask, request, jsonify
import subprocess, os, json, threading, atexit, logging, socket, collections, time

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
app = Flask(__name__)

# Configuration constants
POOL_SIZE      = int(os.getenv("EXECUTOR_POOL_SIZE", "24"))  # Number of pre-started executor containers
EXECUTOR_IMAGE = "code-judge-executor"  # Docker image name for executing code
CONTAINER_MEM  = os.getenv("CONTAINER_MEMORY", "512m")  # Memory limit per container
CONTAINER_PIDS = os.getenv("CONTAINER_PIDS", "128")  # Max process IDs per container
EXEC_TIMEOUT   = int(os.getenv("CONTAINER_EXEC_TIMEOUT", "60"))  # Max seconds for code execution
_INSTANCE_ID   = socket.gethostname()[:12]  # Unique identifier for this service instance
SUPPORTED_LANGS = {"python", "cpp", "java"}  # Programming languages supported

# Task class for encapsulating execution requests
class Task:
    def __init__(self, data: dict):
        self.data: dict = data
        self.done: threading.Event = threading.Event() # can be set later on when execution is complete
        self.result: dict = {}
        self.status_code: int = 500


# WorkerQueue: per-container double-ended deque with work-stealing support
class WorkerQueue:
    def __init__(self, container: str):
        self.container = container
        self._deque = collections.deque()
        self._lock = threading.Lock()
        self.tasks_executed = 0
        self.tasks_stolen = 0

    def push(self, task):
        """Add task to the front (LIFO)."""
        with self._lock:
            self._deque.appendleft(task)

    def pop(self):
        """Remove and return task from front (LIFO), or None if empty."""
        with self._lock:
            return self._deque.popleft() if self._deque else None

    def steal(self):
        """Steal a task from the back (FIFO order), increment steal counter."""
        with self._lock:
            if not self._deque:
                return None
            task = self._deque.pop()
            self.tasks_stolen += 1
            return task

    def __len__(self):
        with self._lock:
            return len(self._deque)


# WorkStealingScheduler: manages per-container queues and daemon worker threads
class WorkStealingScheduler:
    def __init__(self):
        self.queues: dict = {}  # container name -> WorkerQueue
        self.ready_events: dict = {}  # container name -> threading.Event
        self._lock = threading.Lock()
        self.total_steals = 0

    def register(self, container: str):
        """Register a new container with a dedicated worker queue and daemon thread."""
        with self._lock:
            q = WorkerQueue(container)
            self.queues[container] = q
            self.ready_events[container] = threading.Event()
            self.ready_events[container].set()  # Start ready

        # Start daemon worker thread for this container
        t = threading.Thread(target=self._worker_loop, args=(container,), daemon=True)
        t.start()

    def submit(self, data: dict) -> Task:
        """Submit a task to the least-loaded queue."""
        task = Task(data)
        with self._lock:
            if not self.queues:
                task.result = {"error": "No executors available"}
                task.status_code = 503
                task.done.set()
                return task
            # Find queue with minimum length
            least_loaded = min(self.queues.values(), key=len)
        least_loaded.push(task)
        return task

    def container_replacing(self, container: str):
        """Called when container is about to be replaced — pauses its worker."""
        with self._lock:
            if container in self.ready_events:
                self.ready_events[container].clear()

    def container_replaced(self, container: str):
        """Called when container replacement is complete — resumes its worker."""
        with self._lock:
            if container in self.ready_events:
                self.ready_events[container].set()

    def _replace_and_signal(self, container: str):
        """Replace a dead container and resume its worker."""
        self.container_replacing(container)
        if _start_container(container):
            self.container_replaced(container)
            logger.info(f"[scheduler] replaced {container}")
        else:
            logger.error(f"[scheduler] could not replace {container}")

    def _get_task(self, container: str):
        """Try to pop from own queue; otherwise steal from busiest peer."""
        q = self.queues[container]
        task = q.pop()
        if task:
            return task

        # Steal from busiest peer
        with self._lock:
            others = [self.queues[c] for c in self.queues if c != container]
        if not others:
            return None

        busiest = max(others, key=len)
        if len(busiest) == 0:
            return None

        task = busiest.steal()
        if task:
            with self._lock:
                self.total_steals += 1
        return task

    def _worker_loop(self, container: str):
        """Daemon worker loop: wait for ready, get/steal tasks, execute, repeat."""
        while True:
            self.ready_events[container].wait()
            task = self._get_task(container)
            if task:
                self._execute_task(container, self.queues[container], task)
            else:
                time.sleep(0.001)

    def _execute_task(self, container: str, q: WorkerQueue, task: Task):
        """Execute a task in the container."""
        try:
            if not _is_alive(container):
                threading.Thread(target=self._replace_and_signal, args=(container,), daemon=True).start()
                task.result = {"error": "Executor reset in progress — please retry"}
                task.status_code = 503
                task.done.set()
                return

            logger.info(f"[exec] {task.data.get('language')} on {container}")
            proc = subprocess.run(
                ["docker", "exec", "-i", container, "python3", "executor.py"],
                input=json.dumps(task.data), text=True, capture_output=True, timeout=EXEC_TIMEOUT)

            if proc.returncode != 0:
                logger.error(f"Executor error on {container}: {proc.stderr}")
                threading.Thread(target=self._replace_and_signal, args=(container,), daemon=True).start()
                task.result = {"error": "Execution environment error — please retry"}
                task.status_code = 500
                task.done.set()
                return

            try:
                task.result = json.loads(proc.stdout)
                task.status_code = 200
            except json.JSONDecodeError:
                logger.error(f"Bad executor output: {proc.stdout!r}")
                task.result = {"error": "Invalid output from executor"}
                task.status_code = 500

        except subprocess.TimeoutExpired:
            subprocess.run(["docker", "rm", "-f", container], capture_output=True)
            threading.Thread(target=self._replace_and_signal, args=(container,), daemon=True).start()
            task.result = {"error": "Execution timed out"}
            task.status_code = 504
        except Exception as e:
            logger.error(f"Unexpected error in _execute_task: {e}", exc_info=True)
            task.result = {"error": "Internal server error"}
            task.status_code = 500
        finally:
            q.tasks_executed += 1
            task.done.set()

    def get_stats(self):
        """Return scheduler statistics."""
        with self._lock:
            containers_stats = {}
            for name, q in self.queues.items():
                containers_stats[name] = {
                    "queue_depth": len(q),
                    "tasks_executed": q.tasks_executed,
                    "tasks_stolen": q.tasks_stolen,
                    "ready": self.ready_events[name].is_set()
                }
            queued_tasks = sum(len(q) for q in self.queues.values())
            pool_available = sum(1 for evt in self.ready_events.values() if evt.is_set())
            return {
                "algorithm": "work-stealing",
                "total_steals": self.total_steals,
                "queued_tasks": queued_tasks,
                "pool_available": pool_available,
                "containers": containers_stats
            }


# Global state for container pool management
_scheduler: WorkStealingScheduler = None
_all_containers: list = []  # Track all containers for cleanup


def _start_container(name: str) -> bool:
    """Start a new isolated Docker container for code execution.
    
    Creates a Docker container with strict security and resource constraints:
    - No network access (--network none)
    - Limited memory (256MB default)
    - Limited process count (128 max)
    - No special capabilities (--cap-drop ALL)
    - Read-only filesystem with tmpfs for temporary files
    - Non-privileged execution
    
    Args:
        name (str): Container name identifier (e.g., 'exec-instance-0')
        
    Returns:
        bool: True if container started successfully, False otherwise
    """
    try:
        subprocess.run(["docker", "rm", "-f", name], capture_output=True, timeout=10)
        subprocess.run([
            "docker", "run", "-d", "--name", name, "--network", "none",
            "--memory", CONTAINER_MEM, "--pids-limit", CONTAINER_PIDS,
            "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
            "--read-only", "--tmpfs", "/tmp/run:rw,nosuid,exec,size=64m,uid=1000,gid=1000",
            EXECUTOR_IMAGE, "sleep", "infinity",
        ], check=True, capture_output=True, timeout=30)
        logger.info(f"[pool] started {name}")
        return True
    except Exception as e:
        logger.error(f"[pool] failed to start {name}: {e}")
        return False


def _is_alive(name: str) -> bool:
    """Check if a Docker container is currently running.
    
    Uses docker inspect to query the container's running state.
    
    Args:
        name (str): Container name to check
        
    Returns:
        bool: True if container is running, False otherwise
    """
    r = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", name],
                       capture_output=True, text=True, timeout=5)
    return r.returncode == 0 and r.stdout.strip() == "true"


def _init_scheduler():
    """Initialize the work-stealing scheduler on service startup.

    Creates POOL_SIZE Docker containers, each with a dedicated WorkerQueue and
    daemon worker thread. Each container is named with the instance ID for
    multi-instance deployments. Called once when the application starts.

    The pool size may be smaller than POOL_SIZE if some containers fail to start.
    """
    global _scheduler
    _scheduler = WorkStealingScheduler()
    logger.info(f"[scheduler] initialising {POOL_SIZE} containers (instance={_INSTANCE_ID})…")
    for i in range(POOL_SIZE):
        name = f"exec-{_INSTANCE_ID}-{i}"
        _all_containers.append(name)
        if _start_container(name):
            _scheduler.register(name)
    stats = _scheduler.get_stats()
    logger.info(f"[scheduler] ready — {stats['pool_available']}/{POOL_SIZE} available")


def _destroy_pool():
    """Clean up all containers on service shutdown.
    
    Called via atexit handler when the Flask application terminates.
    Forces removal of all containers tracked in _all_containers.
    """
    logger.info("[pool] shutting down…")
    for n in _all_containers:
        subprocess.run(["docker", "rm", "-f", n], capture_output=True, timeout=10)


_init_scheduler()
atexit.register(_destroy_pool) # automatically clean up containers on shutdown


@app.route("/health", methods=["GET"])
def health_check():
    """Health check endpoint for load balancers and monitoring.

    Returns service status, version information, and current scheduler state.
    Used to verify the service is alive and how many containers are available.

    Returns:
        tuple: JSON response with health status (200 OK)
               - status: "healthy" if running
               - service: Service name identifier
               - version: API version
               - pool_available: Number of containers ready for execution
               - pool_size: Total configured pool size
               - queued_tasks: Number of tasks currently queued
               - total_steals: Total work-stealing operations performed
    """
    stats = _scheduler.get_stats()
    return jsonify({"status": "healthy", "service": "code-judge-engine",
                    "version": "4.0.0", "pool_available": stats["pool_available"],
                    "pool_size": POOL_SIZE, "queued_tasks": stats["queued_tasks"],
                    "total_steals": stats["total_steals"]}), 200


@app.route("/execute", methods=["POST"])
def execute_code():
    """Execute code and validate against test cases.

    Main endpoint that receives user code, compiles/runs it, and tests it
    against provided test cases. The code runs in an isolated Docker container
    with strict resource limits.

    Expected JSON payload:
        {
            "sourceCode" or "code": "<source code string>",
            "language": "python|cpp|java",
            "testCases": [
                {"input": "...", "expectedOutput": "..."},
                ...
            ],
            "memory_limit": 256  (optional, MB)
        }

    Returns:
        tuple: JSON response with execution results
            Success (200):
            {
                "totalTests": <count>,
                "passedTests": <count>,
                "results": [
                    {
                        "testCase": <num>,
                        "status": "Accepted|Wrong Answer|Runtime Error|...",
                        "expected": "...",
                        "actual": "...",
                        "error": null or <error message>
                    },
                    ...
                ]
            }

            Error responses:
            - 400: Invalid JSON or missing sourceCode/language
            - 503: No containers available or executor reset
            - 504: Execution timeout (>60 seconds)
            - 500: Internal server error
    """
    # Basic data validation
    data = request.get_json()
    if not data:
        return jsonify({"error": "Invalid JSON payload"}), 400
    source = data.get("sourceCode")
    lang = data.get("language", "").lower()
    if not source or not lang:
        return jsonify({"error": "Missing sourceCode or language"}), 400
    if lang not in SUPPORTED_LANGS:
        return jsonify({"error": f"Unsupported language: {lang}"}), 400

    # Submit task to the work-stealing scheduler
    task = _scheduler.submit(data)
    completed = task.done.wait(timeout=90)
    if not completed:
        return jsonify({"error": "All executors busy — try again shortly"}), 503
    return jsonify(task.result), task.status_code


@app.route("/stats", methods=["GET"])
def scheduler_stats():
    """Retrieve detailed scheduler statistics.

    Returns per-container metrics and overall work-stealing statistics.

    Returns:
        tuple: JSON response with scheduler stats (200 OK)
               - algorithm: "work-stealing"
               - total_steals: Total number of successful work-stealing operations
               - queued_tasks: Current number of tasks in all queues
               - pool_available: Number of containers ready for execution
               - containers: Dict mapping container name to its stats
                - queue_depth: Tasks in this container's queue
                 - tasks_executed: Total tasks executed by this container
                 - tasks_stolen: Total tasks stolen from this container
                 - ready: Whether this container's worker is active
    """
    return jsonify(_scheduler.get_stats()), 200


@app.errorhandler(404)
def not_found(e):
    """Handle 404 Not Found errors.
    
    Called when a request is made to an undefined endpoint.
    
    Returns:
        tuple: JSON error response (404)
    """
    return jsonify({"error": "Endpoint not found"}), 404

@app.errorhandler(500)
def internal_error(e):
    """Handle 500 Internal Server Error.
    
    Called when an unhandled exception occurs during request processing.
    
    Returns:
        tuple: JSON error response (500)
    """
    return jsonify({"error": "Internal server error"}), 500

if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)
