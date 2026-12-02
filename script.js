// 初始化資料
let scheduleData = JSON.parse(localStorage.getItem("mySchedule")) || {};
let waivedCourses = JSON.parse(localStorage.getItem("myWaivedCourses")) || [
  "GE101",
  "大一英文"
];

// DOM 元素
const scheduleBody = document.getElementById("schedule-body");
const courseCodeInput = document.getElementById("course-code");
const courseNameInput = document.getElementById("course-name");
const courseDaySelect = document.getElementById("course-day");
const coursePeriodStart = document.getElementById("course-period-start");
const coursePeriodEnd = document.getElementById("course-period-end");

const btnAdd = document.getElementById("btn-add");
const btnDelete = document.getElementById("btn-delete");

const waiverInput = document.getElementById("waiver-input");
const btnAddWaiver = document.getElementById("btn-add-waiver");
const waiverList = document.getElementById("waiver-list");

// 當開始節次改變時，如果結束節次比開始節次小，自動同步過去
coursePeriodStart.addEventListener("change", () => {
  const startVal = parseInt(coursePeriodStart.value, 10);
  const endVal = parseInt(coursePeriodEnd.value, 10);
  if (endVal < startVal) {
    coursePeriodEnd.value = startVal;
  }
});

// 1. 渲染右側課表 (支援連續節次自動合併儲存格 rowspan)
function renderSchedule() {
  scheduleBody.innerHTML = "";
  // 記錄哪些格子已經被上方連續課程合併過
  const skipCells = new Set();

  for (let period = 1; period <= 7; period++) {
    const tr = document.createElement("tr");

    // 左側節次欄
    const periodTd = document.createElement("td");
    periodTd.className = "period-cell";
    periodTd.textContent = period;
    tr.appendChild(periodTd);

    // 星期一(1) 到 星期五(5)
    for (let day = 1; day <= 5; day++) {
      const key = `${day}-${period}`;

      // 若此格已被上方合併，直接跳過不產生 <td>
      if (skipCells.has(key)) continue;

      const td = document.createElement("td");
      td.className = "course-cell";
      const course = scheduleData[key];

      if (course) {
        // 計算這門課往下連續占了幾節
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
        `;
        td.title = "點擊刪除此整門課程";

        // 點擊課表格子直接刪除整門連續課程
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

// 移除整組連續課程（若有 groupId 則一併刪除同組所有節次）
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

// 2. 渲染已抵免清單
function renderWaivers() {
  waiverList.innerHTML = "";

  waivedCourses.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "waiver-tag";
    li.innerHTML = `
      <span>${escapeHTML(item)}</span>
      <button title="移除抵免紀錄">&times;</button>
    `;

    li.querySelector("button").addEventListener("click", () => {
      waivedCourses.splice(index, 1);
      saveAndRender();
    });

    waiverList.appendChild(li);
  });
}

// 3. 檢查是否已抵免
function checkIsWaived(code, name) {
  const cleanCode = code.trim().toLowerCase();
  const cleanName = name.trim().toLowerCase();

  return waivedCourses.some((waived) => {
    const w = waived.trim().toLowerCase();
    return (cleanCode && w === cleanCode) || (cleanName && w === cleanName);
  });
}

// 4. 點擊「加入」按鈕（支援單節或連續多節）
btnAdd.addEventListener("click", () => {
  const code = courseCodeInput.value.trim();
  const name = courseNameInput.value.trim();
  const day = courseDaySelect.value;
  const startP = parseInt(coursePeriodStart.value, 10);
  const endP = parseInt(coursePeriodEnd.value, 10);

  if (!code && !name) {
    alert("請輸入「科目代碼」或「課程名稱」！[cite: 2]");
    return;
  }

  if (endP < startP) {
    alert("結束節次不能小於開始節次喔！");
    return;
  }

  // 檢查是否已經抵免過
  if (checkIsWaived(code, name)) {
    alert(`⚠️ 無法加入！\n「${code} ${name}」已在你的【已抵免清單】中，避免重複修課。`);
    return;
  }

  // 檢查區間內是否有任何一節衝堂
  const conflictNames = [];
  for (let p = startP; p <= endP; p++) {
    const existing = scheduleData[`${day}-${p}`];
    if (existing && !conflictNames.includes(existing.name)) {
      conflictNames.push(existing.name);
    }
  }

  if (conflictNames.length > 0) {
    const overwrite = confirm(
      `星期${getDayText(day)}第 ${startP}～${endP} 節與「${conflictNames.join("、")}」衝堂，確定要覆蓋嗎？`
    );
    if (!overwrite) return;

    // 若決定覆蓋，先把原本衝堂的整門課清乾淨，避免殘留半截課程
    for (let p = startP; p <= endP; p++) {
      removeCourseGroup(day, p);
    }
  }

  // 產生唯一群組 ID，讓連上兩節或三節的課綁在一起
  const groupId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  for (let p = startP; p <= endP; p++) {
    scheduleData[`${day}-${p}`] = {
      code: code || "無代碼",
      name: name || code,
      groupId: groupId
    };
  }

  courseCodeInput.value = "";
  courseNameInput.value = "";
  saveAndRender();
});

// 5. 點擊「刪除」按鈕（依目前選擇的星期與節次範圍刪除）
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

// 6. 新增已抵免科目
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

// 儲存至 localStorage 並重新繪製畫面
function saveAndRender() {
  localStorage.setItem("mySchedule", JSON.stringify(scheduleData));
  localStorage.setItem("myWaivedCourses", JSON.stringify(waivedCourses));
  renderSchedule();
  renderWaivers();
}

function getDayText(day) {
  const map = { "1": "一", "2": "二", "3": "三", "4": "四", "5": "五" };
  return map[day] || day;
}

function escapeHTML(str) {
  return str.replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[m]));
}

// 初始載入渲染
saveAndRender();
