const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

// 데이터베이스 파일 경로
const dbPath = path.join(__dirname, 'timetable.db');

let db = null;

// 현재 주의 월요일 날짜 구하기 (YYYY-MM-DD)
function getWeekStart(date = new Date()) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // 일요일이면 -6, 아니면 1
    d.setDate(diff);
    return d.toISOString().split('T')[0];
}

// 요일 코드를 숫자로 변환
function getDayNumber(dayCode) {
    const days = { 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5 };
    return days[dayCode] || 0;
}

// 오늘 요일 코드 구하기
function getTodayCode() {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[new Date().getDay()];
}

// 데이터베이스 초기화 (비동기)
async function initializeDatabase() {
    const SQL = await initSqlJs();

    // 기존 DB 파일이 있으면 로드, 없으면 새로 생성
    if (fs.existsSync(dbPath)) {
        const fileBuffer = fs.readFileSync(dbPath);
        db = new SQL.Database(fileBuffer);
    } else {
        db = new SQL.Database();
    }

    // 사용자 테이블
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            password TEXT NOT NULL,
            nickname TEXT NOT NULL,
            is_admin INTEGER DEFAULT 0
        )
    `);

    // 시간표 테이블
    db.run(`
        CREATE TABLE IF NOT EXISTS schedules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL UNIQUE,
            schedule_json TEXT NOT NULL DEFAULT '[]',
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

    // 수강 체크 테이블 (주간 체크 기록)
    db.run(`
        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            course_name TEXT NOT NULL,
            day TEXT NOT NULL,
            week_start TEXT NOT NULL,
            checked INTEGER DEFAULT 0,
            UNIQUE(user_id, course_name, day, week_start)
        )
    `);

    // 과목별 누적 통계 테이블
    db.run(`
        CREATE TABLE IF NOT EXISTS attendance_stats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            course_name TEXT NOT NULL,
            total_checked INTEGER DEFAULT 0,
            total_missed INTEGER DEFAULT 0,
            UNIQUE(user_id, course_name)
        )
    `);

    // 게시판 테이블
    db.run(`
        CREATE TABLE IF NOT EXISTS board_posts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            is_anonymous INTEGER DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

    // 댓글 테이블
    db.run(`
        CREATE TABLE IF NOT EXISTS board_comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            post_id INTEGER NOT NULL,
            user_id TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (post_id) REFERENCES board_posts(id),
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

    // 기본 관리자 계정 생성 (없으면)
    const adminResult = db.exec("SELECT id FROM users WHERE id = 'admin'");
    if (adminResult.length === 0) {
        db.run("INSERT INTO users (id, password, nickname, is_admin) VALUES (?, ?, ?, ?)",
            ['admin', 'admin123', '관리자', 1]);
        console.log('기본 관리자 계정 생성됨: admin / admin123');
    }

    saveDatabase();
    return db;
}

// 데이터베이스 파일로 저장
function saveDatabase() {
    if (db) {
        const data = db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(dbPath, buffer);
    }
}

// 사용자 관련 함수들
const userQueries = {
    // 회원가입
    register: (id, password, nickname) => {
        try {
            // 중복 체크
            const existing = db.exec(`SELECT id FROM users WHERE id = '${id}'`);
            if (existing.length > 0 && existing[0].values.length > 0) {
                return { success: false, message: '이미 존재하는 아이디입니다.' };
            }

            db.run("INSERT INTO users (id, password, nickname) VALUES (?, ?, ?)",
                [id, password, nickname]);
            db.run("INSERT INTO schedules (user_id, schedule_json) VALUES (?, ?)",
                [id, '[]']);
            saveDatabase();
            return { success: true };
        } catch (error) {
            return { success: false, message: error.message };
        }
    },

    // 로그인
    login: (id, password) => {
        const result = db.exec(`SELECT * FROM users WHERE id = '${id}' AND password = '${password}'`);
        if (result.length > 0 && result[0].values.length > 0) {
            const row = result[0].values[0];
            const columns = result[0].columns;
            const user = {};
            columns.forEach((col, i) => user[col] = row[i]);
            return { success: true, user: { id: user.id, nickname: user.nickname, is_admin: user.is_admin } };
        }
        return { success: false, message: '아이디 또는 비밀번호가 올바르지 않습니다.' };
    },

    // 사용자 정보 조회
    getUser: (id) => {
        const result = db.exec(`SELECT id, nickname, is_admin FROM users WHERE id = '${id}'`);
        if (result.length > 0 && result[0].values.length > 0) {
            const row = result[0].values[0];
            return { id: row[0], nickname: row[1], is_admin: row[2] };
        }
        return null;
    },

    // 모든 사용자 조회 (관리자용)
    getAllUsers: () => {
        const result = db.exec("SELECT id, nickname FROM users WHERE is_admin = 0");
        if (result.length > 0) {
            return result[0].values.map(row => ({ id: row[0], nickname: row[1] }));
        }
        return [];
    }
};

// 시간표 관련 함수들
const scheduleQueries = {
    // 시간표 조회
    getSchedule: (userId) => {
        const result = db.exec(`SELECT schedule_json FROM schedules WHERE user_id = '${userId}'`);
        if (result.length > 0 && result[0].values.length > 0) {
            return JSON.parse(result[0].values[0][0]);
        }
        return [];
    },

    // 시간표 저장
    saveSchedule: (userId, scheduleData) => {
        const scheduleJson = JSON.stringify(scheduleData);
        const existing = db.exec(`SELECT id FROM schedules WHERE user_id = '${userId}'`);

        if (existing.length > 0 && existing[0].values.length > 0) {
            db.run(`UPDATE schedules SET schedule_json = ? WHERE user_id = ?`, [scheduleJson, userId]);
        } else {
            db.run(`INSERT INTO schedules (user_id, schedule_json) VALUES (?, ?)`, [userId, scheduleJson]);
        }
        saveDatabase();
        return { success: true };
    }
};

// 수강 체크 관련 함수들
const attendanceQueries = {
    // 오늘 수업 목록 + 체크 상태 조회
    getTodayClasses: (userId, dayCode = null) => {
        const today = dayCode || getTodayCode();
        const weekStart = getWeekStart();

        // 시간표에서 오늘 요일 수업 가져오기
        const schedule = scheduleQueries.getSchedule(userId);
        const todayClasses = schedule.filter(item => item.day === today);

        // 각 수업의 체크 상태 확인
        return todayClasses.map(cls => {
            const result = db.exec(`
                SELECT checked FROM attendance 
                WHERE user_id = '${userId}' 
                AND course_name = '${cls.courseName}' 
                AND day = '${cls.day}' 
                AND week_start = '${weekStart}'
            `);
            const checked = result.length > 0 && result[0].values.length > 0
                ? result[0].values[0][0] === 1
                : false;
            return { ...cls, checked };
        });
    },

    // 이번 주 모든 수업 체크 상태 조회
    getWeeklyClasses: (userId) => {
        const weekStart = getWeekStart();
        const schedule = scheduleQueries.getSchedule(userId);

        return schedule.map(cls => {
            const result = db.exec(`
                SELECT checked FROM attendance 
                WHERE user_id = '${userId}' 
                AND course_name = '${cls.courseName}' 
                AND day = '${cls.day}' 
                AND week_start = '${weekStart}'
            `);
            const checked = result.length > 0 && result[0].values.length > 0
                ? result[0].values[0][0] === 1
                : false;
            return { ...cls, checked };
        });
    },

    // 수업 체크/언체크 토글
    toggleCheck: (userId, courseName, day) => {
        const weekStart = getWeekStart();

        // 현재 상태 확인
        const result = db.exec(`
            SELECT id, checked FROM attendance 
            WHERE user_id = '${userId}' 
            AND course_name = '${courseName}' 
            AND day = '${day}' 
            AND week_start = '${weekStart}'
        `);

        let newChecked;
        if (result.length > 0 && result[0].values.length > 0) {
            // 기존 레코드 업데이트
            const currentChecked = result[0].values[0][1];
            newChecked = currentChecked === 1 ? 0 : 1;
            db.run(`UPDATE attendance SET checked = ? WHERE user_id = ? AND course_name = ? AND day = ? AND week_start = ?`,
                [newChecked, userId, courseName, day, weekStart]);
        } else {
            // 새 레코드 생성 (체크됨 상태로)
            newChecked = 1;
            db.run(`INSERT INTO attendance (user_id, course_name, day, week_start, checked) VALUES (?, ?, ?, ?, ?)`,
                [userId, courseName, day, weekStart, 1]);
        }

        saveDatabase();
        return { success: true, checked: newChecked === 1 };
    },

    // 과목별 통계 조회
    getStats: (userId) => {
        const schedule = scheduleQueries.getSchedule(userId);
        const uniqueCourses = [...new Set(schedule.map(s => s.courseName))];

        return uniqueCourses.map(courseName => {
            const result = db.exec(`
                SELECT total_checked, total_missed FROM attendance_stats 
                WHERE user_id = '${userId}' AND course_name = '${courseName}'
            `);

            if (result.length > 0 && result[0].values.length > 0) {
                return {
                    courseName,
                    totalChecked: result[0].values[0][0],
                    totalMissed: result[0].values[0][1],
                    total: 16
                };
            }
            return { courseName, totalChecked: 0, totalMissed: 0, total: 16 };
        });
    },

    // 주간 초기화 (매주 일요일 실행)
    weeklyReset: () => {
        const lastWeekStart = getWeekStart(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));

        // 지난 주 데이터 기반으로 통계 업데이트
        const users = userQueries.getAllUsers();

        users.forEach(user => {
            const schedule = scheduleQueries.getSchedule(user.id);

            schedule.forEach(cls => {
                const result = db.exec(`
                    SELECT checked FROM attendance 
                    WHERE user_id = '${user.id}' 
                    AND course_name = '${cls.courseName}' 
                    AND day = '${cls.day}' 
                    AND week_start = '${lastWeekStart}'
                `);

                const checked = result.length > 0 && result[0].values.length > 0
                    ? result[0].values[0][0] === 1
                    : false;

                // 통계 업데이트
                const statsResult = db.exec(`
                    SELECT id FROM attendance_stats 
                    WHERE user_id = '${user.id}' AND course_name = '${cls.courseName}'
                `);

                if (statsResult.length > 0 && statsResult[0].values.length > 0) {
                    if (checked) {
                        db.run(`UPDATE attendance_stats SET total_checked = total_checked + 1 
                            WHERE user_id = ? AND course_name = ?`, [user.id, cls.courseName]);
                    } else {
                        db.run(`UPDATE attendance_stats SET total_missed = total_missed + 1 
                            WHERE user_id = ? AND course_name = ?`, [user.id, cls.courseName]);
                    }
                } else {
                    db.run(`INSERT INTO attendance_stats (user_id, course_name, total_checked, total_missed) 
                        VALUES (?, ?, ?, ?)`, [user.id, cls.courseName, checked ? 1 : 0, checked ? 0 : 1]);
                }
            });
        });

        saveDatabase();
        return { success: true };
    },

    // 관리자용: 사용자별 수강 현황
    getUserAttendance: (userId) => {
        const weeklyClasses = attendanceQueries.getWeeklyClasses(userId);
        const stats = attendanceQueries.getStats(userId);

        const checked = weeklyClasses.filter(c => c.checked);
        const unchecked = weeklyClasses.filter(c => !c.checked);

        return { checked, unchecked, stats };
    }
};

// 게시판 관련 함수들
const boardQueries = {
    // 모든 게시글 조회 (최신순)
    getAllPosts: () => {
        const result = db.exec(`
            SELECT p.id, p.user_id, p.title, p.content, p.is_anonymous, p.created_at, u.nickname
            FROM board_posts p
            JOIN users u ON p.user_id = u.id
            ORDER BY p.id DESC
        `);

        if (result.length > 0 && result[0].values.length > 0) {
            return result[0].values.map(row => ({
                id: row[0],
                user_id: row[1],
                title: row[2],
                content: row[3],
                is_anonymous: row[4] === 1,
                created_at: row[5],
                nickname: row[6],
                author: row[4] === 1 ? '익명' : row[6] // 익명이면 '익명', 아니면 닉네임
            }));
        }
        return [];
    },

    // 특정 게시글 조회
    getPost: (postId) => {
        const result = db.exec(`
            SELECT p.id, p.user_id, p.title, p.content, p.is_anonymous, p.created_at, u.nickname
            FROM board_posts p
            JOIN users u ON p.user_id = u.id
            WHERE p.id = ${postId}
        `);

        if (result.length > 0 && result[0].values.length > 0) {
            const row = result[0].values[0];
            return {
                id: row[0],
                user_id: row[1],
                title: row[2],
                content: row[3],
                is_anonymous: row[4] === 1,
                created_at: row[5],
                nickname: row[6],
                author: row[4] === 1 ? '익명' : row[6]
            };
        }
        return null;
    },

    // 게시글 작성
    createPost: (userId, title, content, isAnonymous) => {
        const createdAt = new Date().toISOString();
        db.run(`INSERT INTO board_posts (user_id, title, content, is_anonymous, created_at) VALUES (?, ?, ?, ?, ?)`,
            [userId, title, content, isAnonymous ? 1 : 0, createdAt]);
        saveDatabase();

        // 방금 생성된 게시글 ID 가져오기
        const result = db.exec(`SELECT last_insert_rowid()`);
        return result[0].values[0][0];
    },

    // 게시글 삭제 (관리자용)
    deletePost: (postId) => {
        // 댓글도 함께 삭제
        db.run(`DELETE FROM board_comments WHERE post_id = ?`, [postId]);
        db.run(`DELETE FROM board_posts WHERE id = ?`, [postId]);
        saveDatabase();
        return { success: true };
    },

    // 댓글 조회
    getComments: (postId, isAdmin = false) => {
        const result = db.exec(`
            SELECT c.id, c.user_id, c.content, c.created_at, u.nickname
            FROM board_comments c
            JOIN users u ON c.user_id = u.id
            WHERE c.post_id = ${postId}
            ORDER BY c.id ASC
        `);

        if (result.length > 0 && result[0].values.length > 0) {
            return result[0].values.map(row => ({
                id: row[0],
                user_id: row[1],
                content: row[2],
                created_at: row[3],
                nickname: row[4],
                // 관리자면 "익명(user_id)", 일반 사용자면 "익명"
                author: isAdmin ? `익명(${row[1]})` : '익명'
            }));
        }
        return [];
    },

    // 댓글 작성 (항상 익명)
    createComment: (postId, userId, content) => {
        const createdAt = new Date().toISOString();
        db.run(`INSERT INTO board_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)`,
            [postId, userId, content, createdAt]);
        saveDatabase();
        return { success: true };
    },

    // 댓글 개수 조회
    getCommentCount: (postId) => {
        const result = db.exec(`SELECT COUNT(*) FROM board_comments WHERE post_id = ${postId}`);
        if (result.length > 0 && result[0].values.length > 0) {
            return result[0].values[0][0];
        }
        return 0;
    }
};

module.exports = {
    initializeDatabase,
    userQueries,
    scheduleQueries,
    attendanceQueries,
    boardQueries,
    getWeekStart,
    getTodayCode
};
