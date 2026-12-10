document.addEventListener("DOMContentLoaded", () => {
  // 初始化資料
  let scheduleData = JSON.parse(localStorage.getItem("mySchedule")) || {};
  let waivedCourses = JSON.parse(localStorage.getItem("myWaivedCourses")) || [
    "GE101",
    "大一英文"
  ];
  let geCandidates = JSON.parse(localStorage.getItem("myGeCandidates")) || [
    {
      id: "ge-demo-1",
      code: "GEC2015",
      name: "心理學與生活",
      day: "3",
      start: 3,
      end: 4,
      campus: "民生校區"
    },
    {
      id: "ge-demo-2",
      code: "GEC3042",
      name: "電影賞析",
      day: "5",
      start: 2,
      end: 3,
      campus: "屏商校區"
    }
  ];

  // 主面板 DOM 元素
  const scheduleBody = document.getElementById("schedule-body");
  const courseCodeInput = document.getElementById("course-code");
  const courseNameInput = document.getElementById("course-name");
  const courseDaySelect = document.getElementById("course-day");
  const coursePeriodStart = document.getElementById("course-period-start");
  const coursePeriodEnd = document.getElementById("course-period-end");
  const courseCampusSelect = document.getElementById("course-campus");

  const btnAdd = document.getElementById("btn-add");
  const btnDelete = document.getElementById("btn-delete");

  const waiverInput = document.getElementById("waiver-input");
  const btnAddWaiver = document.getElementById("btn-add-waiver");
  const waiverList = document.getElementById("waiver-list");

  // 右側通識候選 DOM 元素
  const geCodeInput = document.getElementById("ge-code");
  const geNameInput = document.getElementById("ge-name");
  const geDaySelect = document.getElementById("ge-day");
  const geStartSelect = document.getElementById("ge-start");
  const geEndSelect = document.getElementById("ge-end");
  const geCampusSelect = document.getElementById("ge-campus");
  const btnAddGe = document.getElementById("btn-add-ge");
  const geList = document.getElementById("ge-list");
  const geCount = document.getElementById("ge-count");

  // 同步結束節次不小於開始節次
  coursePeriodStart.addEventListener("change", () => {
    const s = parseInt(coursePeriodStart.value, 10);
    if (parseInt(coursePeriodEnd.value, 10) < s) coursePeriodEnd.value = s;
  });

  geStartSelect.addEventListener("change", () => {
    const s = parseInt(geStartSelect.value, 10);
    if (parseInt(geEndSelect.value, 10) < s) geEndSelect.value = s;
  });

  // 1. 渲染中間黃色課表
  function renderSchedule() {
    scheduleBody.innerHTML = "";
    const skipCells = new Set();

    for (let period = 1; period <= 7; period++) {
      const tr = document.createElement("tr");

      const periodTd = document.createElement("td");
      periodTd.className = "period-cell";
      periodTd.textContent = period;
      tr.appendChild(periodTd);

      for (let day = 1; day <= 5; day++) {
        const key = `${day}-${period}`;
        if (skipCells.has(key)) continue;

        const td = document.createElement("td");
        td.className = "course-cell";
        const course = scheduleData[key];

        if (course) {
          let span = 1;
          if (course.groupId) {
            for (let nextP = period + 1; nextP <= 7; nextP++) {
              const nextCourse = scheduleData[`${day}-${nextP}`];
              if (nextCourse && nextCourse.groupId === course.groupId) {
                span++;
                skipCells.add(`${day}-${nextP}`);
              } else {
                break;
              }
            }
          }

          if (span > 1) {
            td.rowSpan = span;
          }

          td.classList.add("has-course");
          td.innerHTML = `
            <span class="cell-code">${escapeHTML(course.code)}</span>
            <span class="cell-name">${escapeHTML(course.name)}</span>
            ${span > 1 ? `<span class="cell-span-badge">(連上 ${span} 節)</span>` : ""}
            ${course.campus ? `<span class="cell-campus-badge">${escapeHTML(course.campus)}</span>` : ""}
          `;
          td.title = "點擊刪除此整門課程";

          td.addEventListener("click", () => {
            if (confirm(`確定要刪除「${course.name}」嗎？`)) {
              removeCourseGroup(day, period);
              saveAndRender();
            }
          });
        }

        tr.appendChild(td);
      }

      scheduleBody.appendChild(tr);
    }
  }

  // 移除整組連續課程
  function removeCourseGroup(day, targetPeriod) {
    const target = scheduleData[`${day}-${targetPeriod}`];
    if (!target) return;

    if (target.groupId) {
      for (let p = 1; p <= 7; p++) {
        const item = scheduleData[`${day}-${p}`];
        if (item && item.groupId === target.groupId) {
          delete scheduleData[`${day}-${p}`];
        }
      }
    } else {
      delete scheduleData[`${day}-${targetPeriod}`];
    }
  }

  // 共用的加入課表函式
  function tryAddCourseToSchedule({ code, name, day, startP, endP, campus }) {
    if (!code && !name) {
      alert("請輸入「科目代碼」或「課程名稱」！[cite: 5]");
      return false;
    }

    if (endP < startP) {
      alert("結束節次不能小於開始節次喔！");
      return false;
    }

    if (checkIsWaived(code, name)) {
      alert(`⚠️ 無法加入！\n「${code} ${name}」已在你的【已抵免清單】中，避免重複修課。`);
      return false;
    }

    const conflictNames = getConflicts(day, startP, endP);

    if (conflictNames.length > 0) {
      const overwrite = confirm(
        `星期${getDayText(day)}第 ${startP}～${endP} 節與「${conflictNames.join("、")}」衝堂，確定要覆蓋嗎？`
      );
      if (!overwrite) return false;

      for (let p = startP; p <= endP; p++) {
        removeCourseGroup(day, p);
      }
    }

    const groupId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    for (let p = startP; p <= endP; p++) {
      scheduleData[`${day}-${p}`] = {
        code: code || "無代碼",
        name: name || code,
        campus: campus || "",
        groupId: groupId
      };
    }

    saveAndRender();
    return true;
  }

  // 取得某時段內衝堂的課程名稱陣列
  function getConflicts(day, startP, endP) {
    const conflicts = [];
    for (let p = startP; p <= endP; p++) {
      const existing = scheduleData[`${day}-${p}`];
      if (existing && !conflicts.includes(existing.name)) {
        conflicts.push(existing.name);
      }
    }
    return conflicts;
  }

  // 2. 渲染已抵免清單
  function renderWaivers() {
    waiverList.innerHTML = "";

    waivedCourses.forEach((item, index) => {
      const li = document.createElement("li");
      li.className = "waiver-tag";
      li.innerHTML = `
        <span>${escapeHTML(item)}</span>
        <button type="button" title="移除抵免紀錄">&times;</button>
      `;

      li.querySelector("button").addEventListener("click", () => {
        waivedCourses.splice(index, 1);
        saveAndRender();
      });

      waiverList.appendChild(li);
    });
  }

  // 3. 渲染右側「通識候選清單」
  function renderGeCandidates() {
    if (!geList) return;
    geList.innerHTML = "";
    if (geCount) geCount.textContent = geCandidates.length;

    if (geCandidates.length === 0) {
      geList.innerHTML = `<div style="font-size:12px;color:#666;text-align:center;padding:12px;">目前還沒有收藏任何通識課程</div>`;
      return;
    }

    geCandidates.forEach((ge, index) => {
      const isAlreadyInSchedule = Object.values(scheduleData).some(
        (c) => c.name === ge.name && c.code === (ge.code || "無代碼")
      );

      const conflicts = getConflicts(ge.day, ge.start, ge.end).filter(
        (cName) => cName !== ge.name
      );

      let statusHtml = "";
      if (isAlreadyInSchedule) {
        statusHtml = `<div class="ge-status-badge ge-status-ok">✓ 已排入目前課表</div>`;
      } else if (conflicts.length > 0) {
        statusHtml = `<div class="ge-status-badge ge-status-conflict">⚠️ 與「${escapeHTML(conflicts.join("、"))}」衝堂</div>`;
      } else {
        statusHtml = `<div class="ge-status-badge ge-status-ok">🟢 空堂，可直接排入</div>`;
      }

      const timeLabel =
        Number(ge.start) === Number(ge.end)
          ? `星期${getDayText(ge.day)} 第 ${ge.start} 節`
          : `星期${getDayText(ge.day)} 第 ${ge.start}～${ge.end} 節`;

      const card = document.createElement("div");
      card.className = "ge-item-card";
      card.innerHTML = `
        <div class="ge-item-top">
          <div>
            <div class="ge-item-title">${escapeHTML(ge.name)}</div>
            <div class="ge-item-code">代碼：${ge.code ? escapeHTML(ge.code) : "無代碼"}</div>
          </div>
          <button type="button" class="ge-del-btn" title="刪除此候選通識">&times;</button>
        </div>
        <div class="ge-item-meta">
          <span>🕒 ${timeLabel}</span>
          ${ge.campus ? `<span class="ge-campus-pill">${escapeHTML(ge.campus)}</span>` : ""}
        </div>
        ${statusHtml}
        <button type="button" class="ge-apply-btn ${isAlreadyInSchedule ? "is-scheduled" : ""}">
          ${isAlreadyInSchedule ? "↺ 重新排入課表" : "＋ 排入課表"}
        </button>
      `;

      card.querySelector(".ge-del-btn").addEventListener("click", () => {
        geCandidates.splice(index, 1);
        saveAndRender();
      });

      card.querySelector(".ge-apply-btn").addEventListener("click", () => {
        tryAddCourseToSchedule({
          code: ge.code,
          name: ge.name,
          day: ge.day,
          startP: Number(ge.start),
          endP: Number(ge.end),
          campus: ge.campus
        });
      });

      geList.appendChild(card);
    });
  }

  function checkIsWaived(code, name) {
    const cleanCode = (code || "").trim().toLowerCase();
    const cleanName = (name || "").trim().toLowerCase();

    return waivedCourses.some((waived) => {
      const w = waived.trim().toLowerCase();
      return (cleanCode && w === cleanCode) || (cleanName && w === cleanName);
    });
  }

  // 主面板「加入」按鈕
  btnAdd.addEventListener("click", () => {
    const added = tryAddCourseToSchedule({
      code: courseCodeInput.value.trim(),
      name: courseNameInput.value.trim(),
      day: courseDaySelect.value,
      startP: parseInt(coursePeriodStart.value, 10),
      endP: parseInt(coursePeriodEnd.value, 10),
      campus: courseCampusSelect.value
    });

    if (added) {
      courseCodeInput.value = "";
      courseNameInput.value = "";
    }
  });

  // 主面板「刪除」按鈕
  btnDelete.addEventListener("click", () => {
    const day = courseDaySelect.value;
    const startP = parseInt(coursePeriodStart.value, 10);
    const endP = parseInt(coursePeriodEnd.value, 10);
    const minP = Math.min(startP, endP);
    const maxP = Math.max(startP, endP);

    let deletedCount = 0;
    for (let p = minP; p <= maxP; p++) {
      if (scheduleData[`${day}-${p}`]) {
        removeCourseGroup(day, p);
        deletedCount++;
      }
    }

    if (deletedCount === 0) {
      alert(`星期${getDayText(day)}該時段目前沒有課程可刪除喔！`);
      return;
    }

    saveAndRender();
  });

  // 新增已抵免科目
  btnAddWaiver.addEventListener("click", () => {
    const val = waiverInput.value.trim();
    if (!val) return;

    if (!waivedCourses.includes(val)) {
      waivedCourses.push(val);
      waiverInput.value = "";
      saveAndRender();
    } else {
      alert("此科目已經在抵免清單中了！");
    }
  });

  // 新增通識到右側候選清單
  if (btnAddGe) {
    btnAddGe.addEventListener("click", () => {
      const code = geCodeInput.value.trim();
      const name = geNameInput.value.trim();
      const day = geDaySelect.value;
      const start = parseInt(geStartSelect.value, 10);
      const end = parseInt(geEndSelect.value, 10);
      const campus = geCampusSelect.value;

      if (!name) {
        alert("請輸入「通識名稱」再加入候選清單！");
        geNameInput.focus();
        return;
      }
      if (end < start) {
        alert("通識結束節次不能小於開始節次喔！");
        return;
      }

      geCandidates.push({
        id: `ge-${Date.now()}`,
        code,
        name,
        day,
        start,
        end,
        campus
      });

      geCodeInput.value = "";
      geNameInput.value = "";
      saveAndRender();
    });
  }

  function saveAndRender() {
    localStorage.setItem("mySchedule", JSON.stringify(scheduleData));
    localStorage.setItem("myWaivedCourses", JSON.stringify(waivedCourses));
    localStorage.setItem("myGeCandidates", JSON.stringify(geCandidates));
    renderSchedule();
    renderWaivers();
    renderGeCandidates();
  }

  function getDayText(day) {
    const map = { "1": "一", "2": "二", "3": "三", "4": "四", "5": "五" };
    return map[day] || day;
  }

  function escapeHTML(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[m]));
  }

  // 初始載入渲染
  saveAndRender();
});
