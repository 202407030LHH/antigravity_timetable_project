const express = require('express');
const session = require('express-session');
const cors = require('cors');
const path = require('path');
const { initializeDatabase, userQueries, scheduleQueries, attendanceQueries, boardQueries, getTodayCode } = require('./database');

const app = express();
const PORT = 3000;

// 미들웨어 설정
app.use(cors({
    origin: true,
    credentials: true
}));
app.use(express.json());
app.use(express.static(path.join(__dirname, '..'))); // 정적 파일 제공

// 세션 설정
app.use(session({
    secret: 'timetable-secret-key-2024',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false, // HTTPS가 아니면 false
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24시간
    }
}));

// 인증 미들웨어
const requireAuth = (req, res, next) => {
    if (req.session && req.session.user) {
        next();
    } else {
        res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
    }
};

const requireAdmin = (req, res, next) => {
    if (req.session && req.session.user && req.session.user.is_admin) {
        next();
    } else {
        res.status(403).json({ success: false, message: '관리자 권한이 필요합니다.' });
    }
};

// ============ API 라우트 ============

// 회원가입
app.post('/api/register', (req, res) => {
    const { id, password, nickname } = req.body;

    if (!id || !password || !nickname) {
        return res.status(400).json({ success: false, message: '모든 필드를 입력해주세요.' });
    }

    if (id.length < 3) {
        return res.status(400).json({ success: false, message: '아이디는 3자 이상이어야 합니다.' });
    }

    if (password.length < 4) {
        return res.status(400).json({ success: false, message: '비밀번호는 4자 이상이어야 합니다.' });
    }

    const result = userQueries.register(id, password, nickname);
    if (result.success) {
        res.json({ success: true, message: '회원가입이 완료되었습니다.' });
    } else {
        res.status(400).json(result);
    }
});

// 로그인
app.post('/api/login', (req, res) => {
    const { id, password } = req.body;

    if (!id || !password) {
        return res.status(400).json({ success: false, message: '아이디와 비밀번호를 입력해주세요.' });
    }

    const result = userQueries.login(id, password);
    if (result.success) {
        req.session.user = result.user;
        res.json({ success: true, user: result.user });
    } else {
        res.status(401).json(result);
    }
});

// 로그아웃
app.post('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ success: false, message: '로그아웃 실패' });
        }
        res.json({ success: true, message: '로그아웃 되었습니다.' });
    });
});

// 현재 사용자 정보
app.get('/api/me', (req, res) => {
    if (req.session && req.session.user) {
        res.json({ success: true, user: req.session.user });
    } else {
        res.json({ success: false, user: null });
    }
});

// 내 시간표 조회
app.get('/api/schedule', requireAuth, (req, res) => {
    const schedule = scheduleQueries.getSchedule(req.session.user.id);
    res.json({ success: true, schedule });
});

// 시간표 저장
app.post('/api/schedule', requireAuth, (req, res) => {
    const { schedule } = req.body;
    const result = scheduleQueries.saveSchedule(req.session.user.id, schedule);
    res.json(result);
});

// ============ 수강 체크 API ============

// 오늘 수업 목록 + 체크 상태
app.get('/api/attendance/today', requireAuth, (req, res) => {
    const dayCode = req.query.day || getTodayCode();
    const classes = attendanceQueries.getTodayClasses(req.session.user.id, dayCode);
    res.json({ success: true, classes, today: dayCode });
});

// 이번 주 전체 수업 + 체크 상태
app.get('/api/attendance/weekly', requireAuth, (req, res) => {
    const classes = attendanceQueries.getWeeklyClasses(req.session.user.id);
    res.json({ success: true, classes });
});

// 수업 체크/언체크 토글
app.post('/api/attendance/check', requireAuth, (req, res) => {
    const { courseName, day } = req.body;

    if (!courseName || !day) {
        return res.status(400).json({ success: false, message: '과목명과 요일이 필요합니다.' });
    }

    const result = attendanceQueries.toggleCheck(req.session.user.id, courseName, day);
    res.json(result);
});

// 과목별 통계
app.get('/api/attendance/stats', requireAuth, (req, res) => {
    const stats = attendanceQueries.getStats(req.session.user.id);
    res.json({ success: true, stats });
});

// 주간 초기화 (수동 트리거용)
app.post('/api/attendance/weekly-reset', requireAdmin, (req, res) => {
    const result = attendanceQueries.weeklyReset();
    res.json(result);
});

// ============ 게시판 API ============

// 모든 게시글 조회
app.get('/api/board/posts', requireAuth, (req, res) => {
    const posts = boardQueries.getAllPosts();

    // 각 게시글의 댓글 개수 추가
    const postsWithComments = posts.map(post => ({
        ...post,
        commentCount: boardQueries.getCommentCount(post.id)
    }));

    res.json({ success: true, posts: postsWithComments });
});

// 특정 게시글 조회
app.get('/api/board/posts/:postId', requireAuth, (req, res) => {
    const { postId } = req.params;
    const post = boardQueries.getPost(postId);

    if (!post) {
        return res.status(404).json({ success: false, message: '게시글을 찾을 수 없습니다.' });
    }

    const isAdmin = req.session.user.is_admin === 1;
    const comments = boardQueries.getComments(postId, isAdmin);

    res.json({ success: true, post, comments });
});

// 게시글 작성
app.post('/api/board/posts', requireAuth, (req, res) => {
    const { title, content, isAnonymous } = req.body;

    if (!title || !content) {
        return res.status(400).json({ success: false, message: '제목과 내용을 입력해주세요.' });
    }

    const postId = boardQueries.createPost(req.session.user.id, title, content, isAnonymous);
    res.json({ success: true, postId });
});

// 게시글 삭제 (관리자 또는 작성자)
app.delete('/api/board/posts/:postId', requireAuth, (req, res) => {
    const { postId } = req.params;
    const post = boardQueries.getPost(postId);

    if (!post) {
        return res.status(404).json({ success: false, message: '게시글을 찾을 수 없습니다.' });
    }

    // 관리자이거나 작성자인 경우에만 삭제 가능
    if (req.session.user.is_admin !== 1 && post.user_id !== req.session.user.id) {
        return res.status(403).json({ success: false, message: '삭제 권한이 없습니다.' });
    }

    const result = boardQueries.deletePost(postId);
    res.json(result);
});

// 댓글 작성
app.post('/api/board/posts/:postId/comments', requireAuth, (req, res) => {
    const { postId } = req.params;
    const { content } = req.body;

    if (!content) {
        return res.status(400).json({ success: false, message: '댓글 내용을 입력해주세요.' });
    }

    const result = boardQueries.createComment(postId, req.session.user.id, content);
    res.json(result);
});

// ============ 관리자 API ============

// 모든 사용자 목록
app.get('/api/admin/users', requireAdmin, (req, res) => {
    const users = userQueries.getAllUsers();
    res.json({ success: true, users });
});

// 특정 사용자 시간표 조회
app.get('/api/admin/schedule/:userId', requireAdmin, (req, res) => {
    const { userId } = req.params;
    const schedule = scheduleQueries.getSchedule(userId);
    const user = userQueries.getUser(userId);
    res.json({ success: true, schedule, user });
});

// 특정 사용자 수강 현황 조회
app.get('/api/admin/attendance/:userId', requireAdmin, (req, res) => {
    const { userId } = req.params;
    const attendance = attendanceQueries.getUserAttendance(userId);
    const user = userQueries.getUser(userId);
    res.json({ success: true, ...attendance, user });
});

// 주간 자동 초기화 체크 (서버 시작 시 일요일이면 실행)
function checkWeeklyReset() {
    const today = new Date();
    if (today.getDay() === 0) { // 일요일
        console.log('📅 주간 초기화 실행 중...');
        attendanceQueries.weeklyReset();
        console.log('✅ 주간 초기화 완료');
    }
}

// 데이터베이스 초기화 및 서버 시작 (비동기)
async function startServer() {
    await initializeDatabase();

    // 주간 초기화 체크
    checkWeeklyReset();

    app.listen(PORT, () => {
        console.log(`🚀 서버가 http://localhost:${PORT} 에서 실행 중입니다.`);
        console.log(`📝 로그인 페이지: http://localhost:${PORT}/login.html`);
        console.log(`✅ 수강 체크: http://localhost:${PORT}/attendance.html`);
        console.log(`👤 관리자 계정: admin / admin123`);
    });
}

startServer();
