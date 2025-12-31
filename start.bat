@echo off
chcp 65001 > nul
echo.
echo ========================================
echo   📅 학교 시간표 앱 서버 시작
echo ========================================
echo.

:: Node.js 설치 확인
where node > nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js가 설치되어 있지 않습니다!
    echo.
    echo Node.js를 먼저 설치해주세요:
    echo https://nodejs.org
    echo.
    pause
    exit /b 1
)

:: node_modules 확인
if not exist "node_modules" (
    echo 📦 의존성 패키지 설치 중...
    call npm install
    echo.
)

echo 🚀 서버를 시작합니다...
echo.
echo ========================================
echo   접속 주소: http://localhost:3000/login.html
echo   관리자 계정: admin / admin123
echo ========================================
echo.
echo 서버를 종료하려면 이 창을 닫거나 Ctrl+C를 누르세요.
echo.

node server/server.js

pause
