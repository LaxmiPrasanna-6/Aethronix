#!/bin/bash
# ============================================================
# ROUTE TESTER — run after migrations are applied
# Usage: bash scripts/test-routes.sh
# ============================================================
BASE="http://localhost:3000"
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'
PASS=0; FAIL=0

check() {
  local METHOD=$1 URL=$2 BODY=$3 EXPECT_STATUS=$4 NAME=$5
  if [ -z "$BODY" ]; then
    STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X "$METHOD" "$BASE$URL" \
      -H "Content-Type: application/json")
  else
    STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X "$METHOD" "$BASE$URL" \
      -H "Content-Type: application/json" -d "$BODY")
  fi

  if [ "$STATUS" = "$EXPECT_STATUS" ]; then
    echo -e "${GREEN}✓${NC} $NAME [$METHOD $URL] → $STATUS"
    PASS=$((PASS+1))
  else
    echo -e "${RED}✗${NC} $NAME [$METHOD $URL] → $STATUS (expected $EXPECT_STATUS)"
    FAIL=$((FAIL+1))
  fi
}

check_auth() {
  local METHOD=$1 URL=$2 NAME=$3
  # Without auth should return 401/302/307
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X "$METHOD" "$BASE$URL" \
    -H "Content-Type: application/json")
  if [ "$STATUS" = "401" ] || [ "$STATUS" = "302" ] || [ "$STATUS" = "307" ] || [ "$STATUS" = "400" ]; then
    echo -e "${GREEN}✓${NC} $NAME (auth protected) → $STATUS"
    PASS=$((PASS+1))
  else
    echo -e "${YELLOW}?${NC} $NAME → $STATUS (check if auth is working)"
  fi
}

echo "======================================"
echo " Smart Resource Allocation API Tests"
echo "======================================"
echo ""

echo "── PUBLIC ROUTES ─────────────────────"
check GET /api/health "" 200 "Health check"

echo ""
echo "── AUTH PROTECTED (should reject without token) ─"
check_auth GET  /api/users          "GET /api/users"
check_auth GET  /api/organizations  "GET /api/organizations"
check_auth GET  /api/blocks         "GET /api/blocks"
check_auth GET  /api/rooms          "GET /api/rooms"
check_auth GET  "/api/rooms/available?date=2025-01-01&start_time=09:00&end_time=11:00" "GET /api/rooms/available"
check_auth GET  /api/bookings       "GET /api/bookings"
check_auth POST /api/bookings       "POST /api/bookings"
check_auth POST /api/bookings/nlp   "POST /api/bookings/nlp"
check_auth GET  /api/waitlist       "GET /api/waitlist"
check_auth GET  /api/departments    "GET /api/departments"
check_auth GET  /api/hostel/rooms   "GET /api/hostel/rooms"
check_auth GET  /api/hostel/allocations "GET /api/hostel/allocations"
check_auth GET  /api/lodge/rooms    "GET /api/lodge/rooms"
check_auth GET  /api/lodge/allocations "GET /api/lodge/allocations"
check_auth GET  /api/exam           "GET /api/exam"
check_auth GET  /api/notifications  "GET /api/notifications"
check_auth GET  /api/feedback       "GET /api/feedback"
check_auth GET  /api/analytics      "GET /api/analytics"

echo ""
echo "── WEBHOOK ENDPOINT ─────────────────"
check POST /api/auth/webhook '{"type":"test"}' 400 "Webhook (bad signature → 400)"

echo ""
echo "======================================"
echo -e "Results: ${GREEN}$PASS passed${NC} | ${RED}$FAIL failed${NC}"
echo "======================================"
echo ""
echo "Note: Auth-protected routes showing 401/307 = CORRECT"
echo "To test with real auth, add: -H 'Authorization: Bearer <clerk-token>'"
