# 📅 학교 시간표 웹 앱

사용자별로 시간표를 저장하고 관리할 수 있는 웹 애플리케이션입니다.

## ✨ 주요 기능

- 🔐 **회원가입/로그인**: 개인 계정으로 시간표 관리
- 📅 **시간표 등록**: 과목명, 요일, 시간, 강의실 입력
- 🎨 **자동 색상**: 과목별로 다른 색상 자동 지정
- 💾 **영구 저장**: 데이터베이스에 안전하게 저장
- 👨‍💼 **관리자 기능**: 모든 사용자 시간표 조회

## 🚀 설치 및 실행 방법

### 1. Node.js 설치 (필수)
- [Node.js 공식 사이트](https://nodejs.org)에서 LTS 버전 다운로드 및 설치

### 2. 의존성 설치
```bash
npm install
```

### 3. 서버 실행
**Windows**: `start.bat` 파일을 더블클릭하거나:
```bash
npm start
```

### 4. 브라우저에서 접속
- http://localhost:3000/login.html

## 👤 기본 관리자 계정

| 항목 | 값 |
|------|-----|
| ID | admin |
| 비밀번호 | admin123 |

관리자 계정으로 로그인하면 모든 사용자의 시간표를 조회할 수 있습니다.

## 📁 파일 구조

```
timetable_app/
├── package.json       # 의존성 정보
├── README.md          # 이 파일
├── start.bat          # Windows 실행 스크립트
├── index.html         # 메인 시간표 페이지
├── login.html         # 로그인 페이지
├── register.html      # 회원가입 페이지
├── admin.html         # 관리자 대시보드
├── style.css          # 스타일시트
├── script.js          # 프론트엔드 로직
└── server/
    ├── server.js      # Express 서버
    ├── database.js    # SQLite 설정
    └── timetable.db   # 데이터베이스 (자동 생성)
```

## 🛠️ 기술 스택

- **Frontend**: HTML, CSS, JavaScript (Vanilla)
- **Backend**: Node.js, Express.js
- **Database**: SQLite (sql.js)

## 📝 사용 방법

1. 회원가입 페이지에서 계정 생성
2. 로그인 후 시간표 페이지로 이동
3. 과목명, 요일, 시간, 강의실 입력 후 "수업 추가하기" 클릭
4. 수업 블록에 마우스를 올리면 삭제 버튼 표시

## ⚠️ 주의사항

- 서버를 종료하면 웹앱에 접속할 수 없습니다
- 데이터는 `server/timetable.db` 파일에 저장됩니다
- 이 파일을 백업하면 데이터를 보존할 수 있습니다

---
Made with ❤️
