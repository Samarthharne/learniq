#!/bin/bash

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== Starting Learn-IQ Services ===${NC}"

# Function to handle cleanup on exit
cleanup() {
    echo -e "\n${RED}Stopping all services...${NC}"
    kill $(jobs -p)
    exit
}

trap cleanup SIGINT SIGTERM

# 1. Setup Backend
echo -e "\n${CYAN}[1/4] Setting up Backend...${NC}"
cd backend
if [ ! -d "venv" ]; then
    echo -e "${MAGENTA}Creating virtual environment for backend...${NC}"
    python3 -m venv venv
fi
source venv/bin/activate
echo -e "${MAGENTA}Installing backend dependencies...${NC}"
pip install -r requirements.txt | grep -v "already satisfied"
python3 app.py > ../backend.log 2>&1 &
BACKEND_PID=$!
deactivate
cd ..
echo -e "${GREEN}Backend started in background (PID: $BACKEND_PID)${NC}"

# 2. Setup Panel (Selenium Test Control Panel API)
echo -e "\n${CYAN}[2/4] Setting up Test Panel...${NC}"
cd selenium_tests
if [ ! -d "../venv" ]; then
    echo -e "${MAGENTA}Creating virtual environment for panel...${NC}"
    python3 -m venv ../venv
fi
source ../venv/bin/activate
echo -e "${MAGENTA}Installing panel dependencies...${NC}"
pip install -q -r requirements.txt | grep -v "already satisfied"
python3 panel.py --port 5050 > ../panel.log 2>&1 &
PANEL_PID=$!
deactivate
cd ..
echo -e "${GREEN}Test Panel API started in background (PID: $PANEL_PID) → http://localhost:5050${NC}"

# 2. Setup Code Execution API
echo -e "\n${CYAN}[3/4] Setting up Code Execution API...${NC}"
cd code-execution-api
if [ ! -d "venv" ]; then
    echo -e "${MAGENTA}Creating virtual environment for code-execution-api...${NC}"
    python3 -m venv venv
fi
source venv/bin/activate
echo -e "${MAGENTA}Installing code-execution-api dependencies...${NC}"
pip install -r requirements.txt | grep -v "already satisfied"

echo -e "${MAGENTA}Building Docker executor image (this handles isolation)...${NC}"
docker build -t code-judge-executor -f Dockerfile.executor .

PORT=8080 python3 app/app.py > ../code-execution.log 2>&1 &
CODE_EXEC_PID=$!
deactivate
cd ..
echo -e "${GREEN}Code Execution API started in background (PID: $CODE_EXEC_PID)${NC}"

# 3. Setup Frontend
echo -e "\n${CYAN}[4/4] Setting up Frontend...${NC}"
cd frontend
if [ ! -d "node_modules" ]; then
    echo -e "${MAGENTA}Installing frontend dependencies (this may take a while)...${NC}"
    npm install
fi
echo -e "${MAGENTA}Starting frontend...${NC}"
npm run dev &
FRONTEND_PID=$!
cd ..
echo -e "${GREEN}Frontend started (PID: $FRONTEND_PID)${NC}"

echo -e "\n${BLUE}=== All services are running ===${NC}"
echo -e "${CYAN}Backend:         http://localhost:8001${NC}"
echo -e "${CYAN}Code Execution:  http://localhost:8080${NC}"
echo -e "${CYAN}Frontend:        http://localhost:3000${NC}"
echo -e "${CYAN}Test Panel API:  http://localhost:5050  (UI at /tests)${NC}"
echo -e "${MAGENTA}Press Ctrl+C to stop all services${NC}"

# Wait for all background processes to finish
wait
