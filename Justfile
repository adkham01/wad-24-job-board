default:
  @just --list

build:
  docker compose build

up:
  docker compose up --build

down:
  docker compose down

logs:
  docker compose logs --follow
