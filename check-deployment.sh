#!/bin/bash

echo "=== Checking deployment status ==="
echo ""

echo "1. Current git commit:"
git log --oneline -1

echo ""
echo "2. ProfilePoolManager.php - checking for new logging:"
grep -n "ProfilePool: job.*requesting profile" src/Service/Browserless/ProfilePoolManager.php

echo ""
echo "3. Container status:"
docker-compose ps browserless

echo ""
echo "4. Last restart time:"
docker inspect container_browserless_worker --format='{{.State.StartedAt}}'

echo ""
echo "=== If logging line is found but not in logs, restart container: ==="
echo "docker-compose restart browserless"
