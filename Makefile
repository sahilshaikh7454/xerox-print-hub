.PHONY: dev up check e2e production smoke
dev:
	npm run dev
up:
	docker compose -f docker-compose.dev.yml up -d --wait
	npx prisma migrate deploy
	npm run seed
check:
	npm run lint
	npm run typecheck
	npm test
e2e:
	npm run e2e
production:
	docker compose -f docker-compose.prod.yml up -d --build --wait
smoke:
	bash deploy/smoke-test.sh
