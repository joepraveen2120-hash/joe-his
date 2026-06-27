@echo off
echo Starting OHIF Viewer on http://localhost:3000
echo.
echo Prerequisites: Docker Desktop must be running.
echo.
cd /d %~dp0
docker compose up -d
echo.
echo OHIF Viewer starting... open http://localhost:3000 in your browser.
echo To stop: docker compose down
pause
