const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

// 데이터베이스 파일 경로
const dbPath = path.join(__dirname, 'timetable.db');

let db = null;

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

module.exports = {
    initializeDatabase,
    userQueries,
    scheduleQueries
};
