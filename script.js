document.addEventListener('DOMContentLoaded', async () => {
    const classForm = document.getElementById('classForm');
    const timetableGrid = document.querySelector('.timetable-grid');
    const userNicknameEl = document.getElementById('userNickname');

    let schedule = [];
    let currentUser = null;

    // 로그인 확인
    try {
        const response = await fetch('/api/me', { credentials: 'include' });
        const data = await response.json();

        if (!data.success || !data.user) {
            window.location.href = 'login.html';
            return;
        }

        currentUser = data.user;
        userNicknameEl.textContent = `${currentUser.nickname}님 환영합니다`;

        // 시간표 로드
        await loadSchedule();
    } catch (error) {
        console.error('Auth check failed:', error);
        window.location.href = 'login.html';
        return;
    }

    // 시간표 로드 함수
    async function loadSchedule() {
        try {
            const response = await fetch('/api/schedule', { credentials: 'include' });
            const data = await response.json();

            if (data.success) {
                schedule = data.schedule || [];
                renderSchedule();
            }
        } catch (error) {
            console.error('Failed to load schedule:', error);
        }
    }

    // 시간표 저장 함수
    async function saveSchedule() {
        try {
            await fetch('/api/schedule', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ schedule })
            });
        } catch (error) {
            console.error('Failed to save schedule:', error);
        }
    }

    // Form Submit Handler
    classForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const courseName = document.getElementById('courseName').value.trim();
        const day = document.getElementById('day').value;
        const room = document.getElementById('room').value.trim();
        const startTime = parseInt(document.getElementById('startTime').value);
        const endTime = parseInt(document.getElementById('endTime').value);

        // Validation
        if (startTime >= endTime) {
            alert('종료 시간은 시작 시간보다 늦어야 합니다.');
            return;
        }

        // Check for overlaps
        if (isOverlapping(day, startTime, endTime)) {
            alert('해당 시간에 이미 수업이 있습니다.');
            return;
        }

        const newClass = {
            id: Date.now().toString(),
            courseName,
            day,
            room,
            startTime,
            endTime,
            color: generateColor(courseName)
        };

        schedule.push(newClass);
        await saveSchedule();
        renderSchedule();

        classForm.reset();
    });

    function isOverlapping(day, start, end) {
        return schedule.some(item => {
            if (item.day !== day) return false;

            const existingStart = parseInt(item.startTime);
            const existingEnd = parseInt(item.endTime);
            const newStart = parseInt(start);
            const newEnd = parseInt(end);

            // Touching is allowed (e.g. End 12:00 and Start 12:00)
            return (newStart < existingEnd && newEnd > existingStart);
        });
    }

    function renderSchedule() {
        document.querySelectorAll('.class-block').forEach(el => el.remove());

        schedule.forEach(item => {
            createClassBlock(item);
        });
    }

    function createClassBlock(item) {
        const startCellSelector = `.grid-cell[data-day="${item.day}"][data-time="${item.startTime}"]`;
        const cell = document.querySelector(startCellSelector);

        if (cell) {
            const duration = item.endTime - item.startTime;
            const block = document.createElement('div');
            block.className = 'class-block';
            block.style.backgroundColor = item.color;
            block.style.height = `calc(100% * ${duration} + ${duration - 1} * 1px)`;
            block.style.zIndex = '10';

            block.innerHTML = `
                <div class="class-title">${item.courseName}</div>
                <div class="class-room">${item.room}</div>
                <button class="delete-btn" onclick="deleteClass('${item.id}')">×</button>
            `;

            cell.appendChild(block);
        }
    }

    // Delete function
    window.deleteClass = async (id) => {
        if (confirm('이 수업을 삭제하시겠습니까?')) {
            schedule = schedule.filter(item => item.id !== id);
            await saveSchedule();
            renderSchedule();
        }
    };

    // Logout function
    window.logout = async () => {
        await fetch('/api/logout', { method: 'POST', credentials: 'include' });
        window.location.href = 'login.html';
    };

    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-btn')) {
            e.stopPropagation();
        }
    });

    function generateColor(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = str.charCodeAt(i) + ((hash << 5) - hash);
        }

        const h = Math.abs(hash) % 360;
        const s = 60 + (Math.abs(hash) % 20);
        const l = 40 + (Math.abs(hash) % 20);

        return `hsl(${h}, ${s}%, ${l}%)`;
    }
});
