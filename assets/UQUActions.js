// ================================================================
// UQU CORE ACTIONS LAYER
// (Shared between Chat / Dashboard / Plan / GPA)
// ================================================================
(function () {
  'use strict';

  // ------------------------------------------------------------
  // 0. Helpers + Storage
  // ------------------------------------------------------------

  const storage = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) {
        console.warn('[UQUActions] Storage get error', e);
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        console.warn('[UQUActions] Storage set error', e);
      }
    }
  };

  const KEYS = {
    PROFILE: 'uqu_profile_v2',
    PLAN: 'uqu_plan_v5'
    // ممكن لاحقاً تضيف: TASKS, GPA_DATA ...الخ
  };

  function pad2(n) {
    return n.toString().padStart(2, '0');
  }

  function parseTimeToMinutes(t) {
    const [h, m] = (t || '00:00').split(':').map(Number);
    return h * 60 + m;
  }

  function minutesToTime(mins) {
    mins = Math.max(0, mins);
    const h = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    return pad2(h) + ':' + pad2(m);
  }

  function formatISODate(d) {
    return (
      d.getFullYear() +
      '-' +
      pad2(d.getMonth() + 1) +
      '-' +
      pad2(d.getDate())
    );
  }

  function uuid(prefix = 'uqu') {
    return (
      prefix +
      '-' +
      Math.random().toString(16).slice(2) +
      '-' +
      Date.now().toString(16)
    );
  }

  // خريطة الأيام بالعربي → index
  const dayIndex = {
    'الأحد': 0,
    'الاثنين': 1,
    'الإثنين': 1,
    'الثلاثاء': 2,
    'الأربعاء': 3,
    'الخميس': 4,
    'الجمعة': 5,
    'السبت': 6
  };

  const dayNames = [
    'الأحد',
    'الإثنين',
    'الثلاثاء',
    'الأربعاء',
    'الخميس',
    'الجمعة',
    'السبت'
  ];

  function addDays(base, days) {
    const d = new Date(base);
    d.setDate(d.getDate() + days);
    return d;
  }

  // ============================================================
  // 1. GPA CALCULATOR FROM PROFILE COURSES
  // ============================================================
  //
  // يعتمد على:
  //   profile.courses = [{ currentScore, creditHours, ... }]
  // ويحوله إلى معدل من 5 باستخدام مقياس تقريبي.

  if (!window.UQUGpaCalculator) {
    window.UQUGpaCalculator = {
      // تحويل درجة من 100 → نقاط من 5 (تقدير تقريبي)
      scoreToPoints(score) {
        const s = Number(score) || 0;
        if (s >= 95) return 5.0;
        if (s >= 90) return 4.75;
        if (s >= 85) return 4.5;
        if (s >= 80) return 4.0;
        if (s >= 75) return 3.5;
        if (s >= 70) return 3.0;
        if (s >= 65) return 2.5;
        if (s >= 60) return 2.0;
        return 1.0; // راسب أو منخفض
      },

      // حساب الـ GPA من قائمة مواد في البروفايل
      calculateFromCourses(courses) {
        const list = Array.isArray(courses) ? courses : [];

        let totalHours = 0;
        let totalPoints = 0;

        list.forEach((c) => {
          const score = c.currentScore ?? c.finalScore ?? null;
          if (score == null) return;

          const hours = Number(c.creditHours) || 3; // افتراضي ٣ ساعات
          const points = this.scoreToPoints(score);

          totalHours += hours;
          totalPoints += points * hours;
        });

        const gpa = totalHours > 0 ? totalPoints / totalHours : 0;

        return {
          gpa,           // المعدل من 5
          hours: totalHours,
          points: totalPoints
        };
      }
    };
  }

  // ============================================================
  // 2. PLAN GENERATOR (من البروفايل → uqu_plan_v5)
  // ============================================================

  if (!window.UQUPlanGenerator) {
    window.UQUPlanGenerator = {
      // حساب مقدار التقدم في كل جلسة حسب الصعوبة + سرعة التعلم
      calculateProgressPerSession(difficulty, speed) {
        let base = 5; // متوسط
        if (difficulty === 'easy') base = 8;
        if (difficulty === 'hard') base = 3;

        if (speed === 'fast') base *= 1.2;
        if (speed === 'slow') base *= 0.8;

        return Math.round(base * 10) / 10;
      },

      // فترات افتراضية لو الطالب ما حدد أوقات في البروفايل
      getDefaultSlots() {
        return [
          { day: 'الأحد',     from: '18:00', to: '20:00', place: 'البيت' },
          { day: 'الإثنين',   from: '16:00', to: '18:00', place: 'المكتبة' },
          { day: 'الأربعاء',  from: '19:00', to: '21:00', place: 'البيت' }
        ];
      },

      // بناء "حالة الخطة" الأساسية من البروفايل (بدون توزيع جلسات)
      buildInitialStateFromProfile(profile) {
        const basic    = profile.basic    || {};
        const learning = profile.learning || {};
        const courses  = profile.courses  || [];

        const todayIso = formatISODate(new Date());

        const planTitle =
          basic.name && basic.major
            ? `خطة ${basic.name} - ${basic.major}`
            : 'خطة دراسة الفصل';

        const sessionMin = learning.focusMinutes || 60;
        const weeks      = basic.weeks || 16;
        const planStart  = basic.semStart || todayIso;

        // أوقات المذاكرة من البروفايل إن وُجدت، وإلا الافتراضية
        const slots =
          Array.isArray(learning.slots) && learning.slots.length
            ? learning.slots
            : this.getDefaultSlots();

        // نحول المواد لصيغة البلان
        const speed = learning.speed || 'normal';

        const planCourses = courses.map((c) => ({
          id: c.id || uuid('course'),
          name: c.name || 'مقرر بدون اسم',
          color: '#6366f1',
          examDate: c.examDate || null,
          difficulty: c.difficulty || 'medium',
          currentProgress: Number(c.currentProgress) || 0,
          targetProgress: Number(c.targetProgress) || 100,
          progressPerSession: this.calculateProgressPerSession(
            c.difficulty || 'medium',
            speed
          ),
          weeklyHours: Number(c.weeklyHours) || 0
        }));

        return {
          planTitle,
          sessionMin,
          weeks,
          planStart,
          courses: planCourses,
          slots,
          plan: [],
          filterCourseId: 'all',
          currentWeekView: 1
        };
      },

      // توزيع الجلسات بشكل مبسط/ذكي على الأسابيع والفترات
      generateSmartPlan(profile) {
        const state = this.buildInitialStateFromProfile(profile);

        // لو ما فيه مواد أو فترات، نرجع الحالة بدون plan
        if (!state.courses.length || !state.slots.length) return state;

        const weeks = state.weeks || 1;
        const sessionMin = state.sessionMin || 60;

        // حساب عدد الجلسات المطلوبة لكل مادة
        const demand = {}; // courseId → sessionsNeeded
        const deadlineWeek = {}; // courseId → lastWeekIndex

        const baseDate = new Date(state.planStart + 'T00:00:00');

        state.courses.forEach((c) => {
          const current = Math.min(100, Math.max(0, Number(c.currentProgress) || 0));
          const target  = Math.min(100, Math.max(current, Number(c.targetProgress) || 100));
          const remaining = Math.max(0, target - current);

          const perSession = Math.max(0.1, Number(c.progressPerSession) || 5);
          const sessionsNeeded = Math.ceil(remaining / perSession);

          demand[c.id] = sessionsNeeded;

          // موعد الاختبار يحدد deadline للأسبوع
          if (c.examDate) {
            const exam = new Date(c.examDate + 'T00:00:00');
            const diffDays = Math.floor((exam - baseDate) / (1000 * 60 * 60 * 24));
            let wIdx = diffDays < 0 ? 1 : Math.floor(diffDays / 7) + 1;
            if (wIdx < 1) wIdx = 1;
            if (wIdx > weeks) wIdx = weeks;
            deadlineWeek[c.id] = wIdx;
          } else {
            deadlineWeek[c.id] = weeks;
          }
        });

        // نبني "جلسات أسبوعية" من الـ slots (من: إلى) مقسومة على sessionMin
        const weeklySessionsTemplate = [];
        state.slots.forEach((slot) => {
          const fromMins = parseTimeToMinutes(slot.from);
          const toMins   = parseTimeToMinutes(slot.to || slot.from);
          let duration   = toMins - fromMins;

          if (duration <= 0) duration = sessionMin;
          const count = Math.max(1, Math.floor(duration / sessionMin) || 1);

          for (let i = 0; i < count; i++) {
            const startM = fromMins + i * sessionMin;
            const endM   = startM + sessionMin;

            weeklySessionsTemplate.push({
              day: slot.day,
              startMins: startM,
              endMins: endM,
              place: slot.place || 'غير محدد'
            });
          }
        });

        // لو مافي جلسات أسبوعية → ما نقدر نبني plan
        if (!weeklySessionsTemplate.length) {
          state.plan = [];
          return state;
        }

        // نوزع الجلسات أسبوع بأسبوع
        const plan = [];

        for (let w = 1; w <= weeks; w++) {
          // حصة هذا الأسبوع لكل مادة (بشكل تقريبي عادل)
          const weeklyQuota = {};
          const weeklyAssigned = {};

          Object.keys(demand).forEach((cid) => {
            const left = demand[cid];
            if (left <= 0 || w > (deadlineWeek[cid] || weeks)) {
              weeklyQuota[cid]    = 0;
              weeklyAssigned[cid] = 0;
              return;
            }
            const weeksRemaining = (deadlineWeek[cid] || weeks) - w + 1;
            weeklyQuota[cid]    = Math.min(left, Math.ceil(left / weeksRemaining));
            weeklyAssigned[cid] = 0;
          });

          weeklySessionsTemplate.forEach((sess) => {
            // نختار أفضل مادة لهذا السشن
            let chosenId = null;
            let bestScore = -Infinity;

            Object.keys(demand).forEach((cid) => {
              const left = demand[cid];
              if (left <= 0 || w > (deadlineWeek[cid] || weeks)) return;

              const quotaLeft = weeklyQuota[cid] - weeklyAssigned[cid];
              if (quotaLeft <= 0) return;

              // نعطي أولوية لمن يحتاج جلسات أكثر وقريب من ديدلاين
              const urgency = (deadlineWeek[cid] || weeks) - w + 1;
              const score = left * 10 + quotaLeft * 100 + (10 - urgency);

              if (score > bestScore) {
                bestScore = score;
                chosenId = cid;
              }
            });

            if (!chosenId) return;

            const course = state.courses.find((c) => c.id === chosenId);
            if (!course) return;

            demand[chosenId]--;
            weeklyAssigned[chosenId]++;

            // نحسب تاريخ هذه الجلسة
            const offsetDays = (w - 1) * 7 + (dayIndex[sess.day] || 0);
            const date = addDays(baseDate, offsetDays);

            plan.push({
              id: uuid('sess'),
              week: w,
              day: sess.day,
              date: formatISODate(date),
              time: minutesToTime(sess.startMins),
              timeEnd: minutesToTime(sess.endMins),
              courseId: course.id,
              courseName: course.name,
              courseColor: course.color,
              title: `${course.name}: جلسة مذاكرة`,
              place: sess.place,
              note: `جلسة تقدّم تقريبي ${course.progressPerSession || 5}%`
            });
          });
        }

        state.plan = plan;

        // الأسبوع المعروض افتراضياً
        state.currentWeekView = plan.length ? 1 : 1;

        return state;
      }
    };
  }

  // ============================================================
  // 3. UQU ACTIONS (API مشترك لكل المشروع)
  // ============================================================

  if (!window.UQUActions) {
    window.UQUActions = {
      // ------------- الوصول الخام للبيانات -------------
      getProfile() {
        return storage.get(KEYS.PROFILE, {
          basic: {},
          learning: {},
          goals: {},
          courses: []
        });
      },

      saveProfile(profile) {
        storage.set(KEYS.PROFILE, profile);
        return profile;
      },

      getPlan() {
        return storage.get(KEYS.PLAN, {
          planTitle: 'خطة دراسة الفصل',
          sessionMin: 60,
          weeks: 16,
          planStart: null,
          courses: [],
          slots: [],
          plan: [],
          filterCourseId: 'all',
          currentWeekView: 1
        });
      },

      savePlan(planState) {
        storage.set(KEYS.PLAN, planState);
        return planState;
      },

      // ------------- 1) توليد خطة من البروفايل -------------

      generatePlanFromProfile() {
        const profile = this.getProfile();
        const planState = window.UQUPlanGenerator.generateSmartPlan(profile);
        this.savePlan(planState);
        return planState;
      },

      // ------------- 2) إضافة جلسة مذاكرة واحدة -------------

      addStudySession({ date, time, timeEnd, courseId, courseName, place }) {
        const planState = this.getPlan();

        // لو ما فيه تاريخ، نخليها اليوم
        const d = date ? new Date(date + 'T00:00:00') : new Date();
        const isoDate = formatISODate(d);

        // لو عندنا courseId فقط نجيب الاسم من البروفايل
        if (!courseName && courseId) {
          const profile = this.getProfile();
          const course = (profile.courses || []).find((c) => c.id === courseId);
          if (course) courseName = course.name;
        }

        const session = {
          id: uuid('sess'),
          week: null, // ممكن تحسبه لاحقاً من planStart
          day: dayNames[d.getDay()],
          date: isoDate,
          time: time || '18:00',
          timeEnd: timeEnd || null,
          courseId: courseId || null,
          courseName: courseName || 'جلسة بدون اسم مادة',
          courseColor: '#6366f1',
          title: `${courseName || 'جلسة مذاكرة'}`,
          place: place || 'غير محدد',
          note: ''
        };

        planState.plan = planState.plan || [];
        planState.plan.push(session);
        this.savePlan(planState);

        return session;
      },

      // ------------- 3) تسجيل درجة لمادة -------------

      recordGrade({ courseName, score }) {
        const profile = this.getProfile();
        const courses = profile.courses || [];

        const normalizedName = (courseName || '').trim();

        const course = courses.find(
          (c) => (c.name || '').trim() === normalizedName
        );

        if (!course) {
          return { ok: false, reason: 'COURSE_NOT_FOUND' };
        }

        course.currentScore = Number(score);
        this.saveProfile(profile);

        // إعادة حساب المعدل الحالي من المواد
        const { gpa } = window.UQUGpaCalculator.calculateFromCourses(courses);
        profile.goals = profile.goals || {};
        profile.goals.currentGpa = gpa;
        this.saveProfile(profile);

        return {
          ok: true,
          course,
          gpa
        };
      },

      // ------------- 4) حساب معدل متوقَّع بدون تخزين -------------

predictGpaWithHypotheticalScores(changes) {
  const profile = this.getProfile();
  const clone   = JSON.parse(JSON.stringify(profile));
  const courses = clone.courses || [];

  (changes || []).forEach((chg) => {
    const name = (chg.courseName || '').trim();
    const c = courses.find(
      (x) => (x.name || '').trim() === name
    );
    if (!c) return;
    c.currentScore = Number(chg.score);
  });

  const { gpa, hours } =
    window.UQUGpaCalculator.calculateFromCourses(courses);

  return { gpa, hours, courses };
}

    };
  }

  console.log(
    '%cUQU Actions Layer loaded',
    'background:#0f172a;color:#a5b4fc;padding:2px 6px;border-radius:4px;'
  );
})();
