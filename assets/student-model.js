// assets/student-model.js
// =====================================================
// UQU Academic Assistant - Student Model (v1.0)
// طبقة واحدة موحدة للتعامل مع بيانات الطالب في localStorage
// =====================================================

(function (window) {
  'use strict';

  var STORAGE_KEYS = {
    profile: 'uqu_profile_v2',
    plan: 'uqu_plan_v5',
    tasks: 'uqu_tasks_v1',
    gpa: 'uqu_gpa_v1'
  };

  function safeParse(json, fallback) {
    if (!json) return fallback;
    try {
      return JSON.parse(json);
    } catch (e) {
      console.warn('[UQUModel] JSON parse error:', e);
      return fallback;
    }
  }

  // ----------------- Profile -----------------

  function getProfile() {
    return safeParse(localStorage.getItem(STORAGE_KEYS.profile), null);
  }

  function saveProfile(profileObj) {
    if (!profileObj || typeof profileObj !== 'object') return;
    localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profileObj));
  }

  // ----------------- Plan State -----------------

  function getPlanState() {
    return safeParse(localStorage.getItem(STORAGE_KEYS.plan), null);
  }

  function savePlanState(planState) {
    if (!planState || typeof planState !== 'object') return;
    localStorage.setItem(STORAGE_KEYS.plan, JSON.stringify(planState));
  }

  function clearPlanState() {
    localStorage.removeItem(STORAGE_KEYS.plan);
  }

  // ----------------- Tasks (اختبارات / مهام عامة) -----------------

  function getTasks() {
    return safeParse(localStorage.getItem(STORAGE_KEYS.tasks), []);
  }

  function saveTasks(tasksArr) {
    if (!Array.isArray(tasksArr)) return;
    localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasksArr));
  }

  function addTask(task) {
    var tasks = getTasks();
    task.id = task.id || ('t-' + Date.now().toString(16));
    tasks.push(task);
    saveTasks(tasks);
    return task;
  }

  function removeTask(taskId) {
    var tasks = getTasks().filter(function (t) { return t.id !== taskId; });
    saveTasks(tasks);
  }

  // ----------------- GPA -----------------

  function getGpaState() {
    return safeParse(localStorage.getItem(STORAGE_KEYS.gpa), null);
  }

  function saveGpaState(gpaState) {
    if (!gpaState || typeof gpaState !== 'object') return;
    localStorage.setItem(STORAGE_KEYS.gpa, JSON.stringify(gpaState));
  }

  // ----------------- Helpers عامة -----------------

  function clearAllStudentData() {
    Object.keys(STORAGE_KEYS).forEach(function (k) {
      localStorage.removeItem(STORAGE_KEYS[k]);
    });
  }

  // نكشف كائن موحد على window
  window.UQUModel = {
    STORAGE_KEYS: STORAGE_KEYS,

    getProfile: getProfile,
    saveProfile: saveProfile,

    getPlanState: getPlanState,
    savePlanState: savePlanState,
    clearPlanState: clearPlanState,

    getTasks: getTasks,
    saveTasks: saveTasks,
    addTask: addTask,
    removeTask: removeTask,

    getGpaState: getGpaState,
    saveGpaState: saveGpaState,

    clearAllStudentData: clearAllStudentData
  };

})(window);
