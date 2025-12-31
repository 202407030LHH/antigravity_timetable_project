#!/bin/bash
echo ""
echo "========================================"
echo "  📅 학교 시간표 앱 서버 시작"
echo "========================================"
echo ""

# Node.js 설치 확인
if ! command -v node &> /dev/null; then
    echo "❌ Node.js가 설치되어 있지 않습니다!"
    echo ""
    echo "Node.js를 먼저 설치해주세요:"
    echo "https://nodejs.org"
    exit 1
fi

# node_modules 확인
if [ ! -d "node_modules" ]; then
    echo "📦 의존성 패키지 설치 중..."
    npm install
    echo ""
fi

echo "🚀 서버를 시작합니다..."
echo ""
echo "========================================"
echo "  접속 주소: http://localhost:3000/login.html"
echo "  관리자 계정: admin / admin123"
echo "========================================"
echo ""
echo "서버를 종료하려면 Ctrl+C를 누르세요."
echo ""

node server/server.js
