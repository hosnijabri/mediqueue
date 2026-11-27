@echo off
REM ============================================================================
REM MEDIQUEUE - Database Setup Script (Windows)
REM Run this script to create the database and apply schema + seed data
REM ============================================================================

setlocal enabledelayedexpansion

REM Default values
set DB_HOST=localhost
set DB_PORT=5432
set DB_NAME=mediqueue
set DB_USER=postgres
set DB_PASSWORD=postgres

REM Override with environment variables if set
if not "%DB_HOST%"=="" set DB_HOST=%DB_HOST%
if not "%DB_PORT%"=="" set DB_PORT=%DB_PORT%
if not "%DB_NAME%"=="" set DB_NAME=%DB_NAME%
if not "%DB_USER%"=="" set DB_USER=%DB_USER%
if not "%DB_PASSWORD%"=="" set DB_PASSWORD=%DB_PASSWORD%

echo ================================================================
echo  MEDIQUEUE Database Setup (Windows)
echo ================================================================
echo.
echo Configuration:
echo   Host: %DB_HOST%
echo   Port: %DB_PORT%
echo   Database: %DB_NAME%
echo   User: %DB_USER%
echo.

REM Check if psql is available
where psql >nul 2>nul
if %errorlevel% neq 0 (
    echo Error: psql not found. Please install PostgreSQL and add to PATH.
    echo You can download from: https://www.postgresql.org/download/windows/
    pause
    exit /b 1
)

REM Set password for psql
set PGPASSWORD=%DB_PASSWORD%

REM Function to run SQL file
REM Usage: call :run_sql "filename.sql" "Description"
:run_sql
set "file=%~1"
set "desc=%~2"
echo Running: %desc%
psql -h "%DB_HOST%" -p "%DB_PORT%" -U "%DB_USER%" -d "%DB_NAME%" -f "%file%" -v ON_ERROR_STOP=1
if %errorlevel% neq 0 (
    echo Error: %desc% failed
    pause
    exit /b 1
)
echo [OK] %desc% completed
echo.
goto :eof

REM Check if database exists, create if not
echo Checking database...
psql -h "%DB_HOST%" -p "%DB_PORT%" -U "%DB_USER%" -d "postgres" -t -A -c "SELECT 1 FROM pg_database WHERE datname='%DB_NAME%'" | find "1" >nul
if %errorlevel% equ 0 (
    echo Database '%DB_NAME%' already exists
) else (
    echo Creating database '%DB_NAME%'...
    psql -h "%DB_HOST%" -p "%DB_PORT%" -U "%DB_USER%" -d "postgres" -c "CREATE DATABASE %DB_NAME%;"
    echo [OK] Database created
)
echo.

REM Get script directory
set "SCRIPT_DIR=%~dp0"

REM Run schema
call :run_sql "%SCRIPT_DIR%schema.sql" "Database Schema"

REM Run seed data
call :run_sql "%SCRIPT_DIR%seed.sql" "Seed Data"

echo ================================================================
echo  Setup Complete!
echo ================================================================
echo.
echo Database '%DB_NAME%' is ready with:
echo   - 8 Departments
echo   - 16 Doctors
echo   - Doctor schedules
echo   - Hospital statistics
echo   - System settings
echo.
echo Connection string:
echo   postgresql://%DB_USER%:%DB_PASSWORD%@%DB_HOST%:%DB_PORT%/%DB_NAME%
echo.
pause