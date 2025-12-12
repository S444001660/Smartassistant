// assets/engine.js
// =====================================================
// UQU Academic Assistant - Internal Engine (v1.0)
// قواعد بسيطة تعتمد على البروفايل والخطة والمهام
// =====================================================

(function (window) {
  'use strict';

  var UQUModel = window.UQUModel || {};

  // صراحةً نحتاج دالة صغيرة للمساعدة
  function daysBetween(d1, d2) {
    var ms = d2.getTime() - d1.getTime();
    return Math.floor(ms / (1000 * 60 * 60 * 24));
  }

  // -------------------------------------------------
  // 1) أقرب اختبارات من البروفايل (من قائمة المواد)
  // -------------------------------------------------
  function getUpcomingExamsFromProfile(profile, daysAhead) {
    daysAhead = daysAhead || 7;
    if (!profile || !Array.isArray(profile.courses)) return [];

    var today = new Date();
    today.setHours(0, 0, 0, 0);

    var maxDate = new Date(today);
    maxDate.setDate(maxDate.getDate() + daysAhead);

    return profile.courses
      .filter(function (c) { return !!c.examDate; })
      .map(function (c) {
        var d = new Date(c.examDate + 'T00:00:00');
        d.setHours(0, 0, 0, 0);
        return {
          id: c.id,
          name: c.name,
          examDate: c.examDate,
          examDateObj: d
        };
      })
      .filter(function (c) {
        return c.examDateObj >= today && c.examDateObj <= maxDate;
      })
      .sort(function (a, b) {
        return a.examDateObj - b.examDateObj;
      });
  }

  // -------------------------------------------------
  // 2) تحذيرات عامة عن ضغط الخطة
  // -------------------------------------------------

  function getPlanWarnings(profile, planState) {
    var warnings = [];
    if (!profile || !planState || !Array.isArray(planState.plan)) {
      return warnings;
    }

    var sessionMin = planState.sessionMin || 60;
    var totalMinutes = planState.plan.length * sessionMin;
    var totalHours = totalMinutes / 60;

    var goal = (profile.goals && profile.goals.priority) || 'raise';

    if (goal === 'raise' && totalHours < 10) {
      warnings.push('هدفك رفع المعدل لكن عدد ساعات المذاكرة الأسبوعية أقل من 10 ساعات تقريبًا.');
    }

    if (goal === 'keep' && totalHours < 5) {
      warnings.push('تريد المحافظة على معدلك، لكن عدد الساعات قليل نوعًا ما. فكّر بزيادة جلسات بسيطة خلال الأسبوع.');
    }

    // تقدر تضيف قواعد أكثر لاحقًا
    return warnings;
  }

  // -------------------------------------------------
  // 3) اقتراح جلسات إضافية لمادة معيّنة (مبدئي)
  // -------------------------------------------------
  function suggestExtraSessionsForCourse(profile, planState, courseId) {
    var suggestions = [];
    if (!profile || !planState || !Array.isArray(planState.slots)) {
      return suggestions;
    }

    var course = (profile.courses || []).find(function (c) {
      return c.id === courseId;
    });

    if (!course) return suggestions;

    var today = new Date();
    today.setHours(0, 0, 0, 0);

    var examDate = course.examDate
      ? new Date(course.examDate + 'T00:00:00')
      : null;

    var daysToExam = examDate ? daysBetween(today, examDate) : 14;
    if (!examDate) {
      examDate = new Date();
      examDate.setDate(examDate.getDate() + daysToExam);
    }

    // الفكرة البسيطة: نقترح 3 جلسات خلال الأيام القادمة
    var sessionCount = 3;
    var sessionMin = planState.sessionMin || 60;

    for (var i = 1; i <= sessionCount; i++) {
      var d = new Date(today);
      d.setDate(d.getDate() + i * Math.max(1, Math.floor(daysToExam / (sessionCount + 1))));
      var dateISO = d.toISOString().split('T')[0];

      suggestions.push({
        courseId: course.id,
        courseName: course.name,
        date: dateISO,
        from: '18:00',
        to: minutesToTime(addMinutes(18 * 60, sessionMin)),
        reason: 'جلسة مراجعة إضافية قبل اختبار ' + course.name
      });
    }

    return suggestions;
  }

  function addMinutes(startMins, delta) {
    return startMins + delta;
  }

  function pad2(n) {
    return n.toString().padStart(2, '0');
  }

  function minutesToTime(mins) {
    mins = Math.max(0, mins);
    var h = Math.floor(mins / 60) % 24;
    var m = mins % 60;
    return pad2(h) + ':' + pad2(m);
  }

  // -------------------------------------------------
  // 4) واجهة واحدة مكشوفة على window
  // -------------------------------------------------

  window.UQUEngine = {
    getUpcomingExamsFromProfile: getUpcomingExamsFromProfile,
    getPlanWarnings: getPlanWarnings,
    suggestExtraSessionsForCourse: suggestExtraSessionsForCourse
  };

})(window);
