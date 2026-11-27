#!/bin/bash
# ============================================================================
-- MEDIQUEUE - Database Setup Script
# Run this script to create the database and apply schema + seed data
# ============================================================================

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Default values
DB_HOST=${DB_HOST:-localhost}
DB_PORT=${DB_PORT:-5432}
DB_NAME=${DB_NAME:-mediqueue}
DB_USER=${DB_USER:-postgres}
DB_PASSWORD=${DB_PASSWORD:-postgres}

echo -e "${GREEN}================================================${NC}"
echo -e "${GREEN}  MEDIQUEUE Database Setup${NC}"
echo -e "${GREEN}================================================${NC}"
echo ""
echo "Configuration:"
echo "  Host: $DB_HOST"
echo "  Port: $DB_PORT"
echo "  Database: $DB_NAME"
echo "  User: $DB_USER"
echo ""

# Check if psql is available
if ! command -v psql &> /dev/null; then
    echo -e "${RED}Error: psql not found. Please install PostgreSQL client tools.${NC}"
    exit 1
fi

# Export password for psql
export PGPASSWORD="$DB_PASSWORD"

# Function to run SQL file
run_sql() {
    local file=$1
    local description=$2
    echo -e "${YELLOW}Running: $description${NC}"
    if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -f "$file" -v ON_ERROR_STOP=1; then
        echo -e "${GREEN}✓ $description completed${NC}"
    else
        echo -e "${RED}✗ $description failed${NC}"
        exit 1
    fi
    echo ""
}

# Check if database exists, create if not
echo -e "${YELLOW}Checking database...${NC}"
if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "postgres" -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1; then
    echo -e "${GREEN}Database '$DB_NAME' already exists${NC}"
else
    echo -e "${YELLOW}Creating database '$DB_NAME'...${NC}"
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "postgres" -c "CREATE DATABASE $DB_NAME;"
    echo -e "${GREEN}✓ Database created${NC}"
fi
echo ""

# Run schema
run_sql "$(dirname "$0")/schema.sql" "Database Schema"

# Run seed data
run_sql "$(dirname "$0")/seed.sql" "Seed Data"

echo -e "${GREEN}================================================${NC}"
echo -e "${GREEN}  Setup Complete!${NC}"
echo -e "${GREEN}================================================${NC}"
echo ""
echo "Database '$DB_NAME' is ready with:"
echo "  - 8 Departments"
echo "  - 16 Doctors"
echo "  - Doctor schedules"
echo "  - Hospital statistics"
echo "  - System settings"
echo ""
echo "Connection string:"
echo "  postgresql://$DB_USER:$DB_PASSWORD@$DB_HOST:$DB_PORT/$DB_NAME"