// 初始化資料（從 localStorage 讀取，若無則建立預設值）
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
const coursePeriodSelect = document.getElementById("course-period");

const btnAdd = document.getElementById("btn-add");
const btnDelete = document.getElementById("btn-delete");

const waiverInput = document.getElementById("waiver-input");
const btnAddWaiver = document.getElementById("btn-add-waiver");
const waiverList = document.getElementById("waiver-list");

// 1. 渲染右側課表 (1~7 節，星期一~五)
function renderSchedule() {
  scheduleBody.innerHTML = "";

  for (let period = 1; period <= 7; period++) {
    const tr = document.createElement("tr");

    // 左側節次欄
    const periodTd = document.createElement("td");
    periodTd.className = "period-cell";
    periodTd.textContent = period;
    tr.appendChild(periodTd);

    // 星期一(1) 到 星期五(5)
    for (let day = 1; day <= 5; day++) {
      const td = document.createElement("td");
      const key = `${day}-${period}`;
      td.className = "course-cell";

      if (scheduleData[key]) {
        td.classList.add("has-course");
        td.innerHTML = `
          <span class="cell-code">${escapeHTML(scheduleData[key].code)}</span>
          <span class="cell-name">${escapeHTML(scheduleData[key].name)}</span>
        `;
        td.title = "點擊刪除此課程";

        // 點擊課表格子直接刪除
        td.addEventListener("click", () => {
          if (confirm(`確定要刪除「${scheduleData[key].name}」嗎？`)) {
            delete scheduleData[key];
            saveAndRender();
          }
        });
      }

      tr.appendChild(td);
    }

    scheduleBody.appendChild(tr);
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

// 3. 檢查是否已抵免（比對代碼或名稱，不分大小寫）
function checkIsWaived(code, name) {
  const cleanCode = code.trim().toLowerCase();
  const cleanName = name.trim().toLowerCase();

  return waivedCourses.some((waived) => {
    const w = waived.trim().toLowerCase();
    return (cleanCode && w === cleanCode) || (cleanName && w === cleanName);
  });
}

// 4. 點擊「加入」按鈕
btnAdd.addEventListener("click", () => {
  const code = courseCodeInput.value.trim();
  const name = courseNameInput.value.trim();
  const day = courseDaySelect.value;
  const period = coursePeriodSelect.value;
  const key = `${day}-${period}`;

  if (!code && !name) {
    alert("請輸入「科目代碼」或「課程名稱」！[cite: 1]");
    return;
  }

  // 檢查是否已經抵免過
  if (checkIsWaived(code, name)) {
    alert(`⚠️ 無法加入！\n「${code} ${name}」已在你的【已抵免清單】中，避免重複修課。`);
    return;
  }

  // 檢查是否衝堂
  if (scheduleData[key]) {
    const overwrite = confirm(
      `星期${getDayText(day)}第 ${period} 節已有「${scheduleData[key].name}」，確定要覆蓋嗎？`
    );
    if (!overwrite) return;
  }

  // 寫入課表
  scheduleData[key] = {
    code: code || "無代碼",
    name: name || code
  };

  // 清空輸入框並更新畫面
  courseCodeInput.value = "";
  courseNameInput.value = "";
  saveAndRender();
});

// 5. 點擊「刪除」按鈕（依目前選擇的星期與節次刪除）
btnDelete.addEventListener("click", () => {
  const day = courseDaySelect.value;
  const period = coursePeriodSelect.value;
  const key = `${day}-${period}`;

  if (!scheduleData[key]) {
    alert(`星期${getDayText(day)}第 ${period} 節目前沒有課程可刪除喔！`);
    return;
  }

  const removedName = scheduleData[key].name;
  delete scheduleData[key];
  saveAndRender();
  alert(`已刪除：星期${getDayText(day)}第 ${period} 節「${removedName}」`);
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
