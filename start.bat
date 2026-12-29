@echo off
echo Starting Joe HIS...

set JAVA_HOME=C:\Users\Joe\.p2\pool\plugins\org.eclipse.justj.openjdk.hotspot.jre.full.win32.x86_64_21.0.10.v20260205-0638\jre

if defined SPRING_DATASOURCE_PASSWORD goto start
if not defined HIS_SETTINGS_FILE set "HIS_SETTINGS_FILE=%USERPROFILE%\.joe-his\settings.properties"
findstr /b /c:"spring.datasource.password=" "%HIS_SETTINGS_FILE%" >nul 2>&1
if not errorlevel 1 goto start

echo First start on this computer: the database password has to be set once.
call D:\maven\apache-maven-3.9.6\bin\mvn.cmd -q -f D:\joe-his\backend\pom.xml spring-boot:run "-Dspring-boot.run.arguments=--setup-database"
findstr /b /c:"spring.datasource.password=" "%HIS_SETTINGS_FILE%" >nul 2>&1
if not errorlevel 1 goto start
echo.
echo The database password is not set, so the server cannot start. Run start.bat again.
pause
exit /b 1

:start
echo Starting Backend (port 8081)...
start "Joe HIS - Backend" powershell -NoExit -Command "cd D:\joe-his\backend; $env:JAVA_HOME='C:\Users\Joe\.p2\pool\plugins\org.eclipse.justj.openjdk.hotspot.jre.full.win32.x86_64_21.0.10.v20260205-0638\jre'; & 'D:\maven\apache-maven-3.9.6\bin\mvn.cmd' spring-boot:run"

echo Starting Frontend (port 5173)...
start "Joe HIS - Frontend" powershell -NoExit -Command "cd D:\joe-his\frontend; npm run dev"

echo.
echo Both servers are starting...
echo Backend:  http://localhost:8081
echo Frontend: http://localhost:5173
echo.
echo Wait 60 seconds then open: http://localhost:5173
echo.
pause
