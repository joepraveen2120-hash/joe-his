@echo off
echo Starting Joe HIS...

set JAVA_HOME=C:\Users\Joe\.p2\pool\plugins\org.eclipse.justj.openjdk.hotspot.jre.full.win32.x86_64_21.0.10.v20260205-0638\jre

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
echo Login: admin / admin123
echo.
pause
