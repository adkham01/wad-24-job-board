# Run `just` to list the commands.

default:
  @just --list

# Install backend and frontend dependencies
install:
  cd backend && npm ci
  cd frontend && npm ci

# Start the API with file watching on port 3000
dev-backend:
  cd backend && npm run dev

# Start Angular on port 4200, proxying /api to the backend
dev-frontend:
  cd frontend && npm start

# Lint both projects
lint:
  cd backend && npm run lint
  cd frontend && npm run lint

# Run backend and frontend tests once
test:
  cd backend && npm test
  cd frontend && npm run test:ci

# Run every check: lint, type checks, tests, and production builds
check:
  cd backend && npm run check
  cd frontend && npm run check

# Build the container image
build:
  docker compose build

# Build and start the app at http://localhost:3000
up:
  docker compose up --build --detach
  @echo "App: http://localhost:${APP_PORT:-3000}"

# Stop the app; the SQLite volume is kept
down:
  docker compose down

# Follow the app logs
logs:
  docker compose logs --follow

# Show container status, including the health check
ps:
  docker compose ps

# Stop the app and DELETE the SQLite volume
reset-data:
  docker compose down --volumes

# Remove build output and local SQLite data (dependencies are kept)
clean:
  rm -rf backend/dist backend/public backend/data frontend/dist frontend/.angular
