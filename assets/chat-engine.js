// assets/chat-engine.js
// =====================================================
// UQU Academic Assistant - Chat Engine (v1.0)
// منطق مبدئي للشات قبل ربط OpenAI
// يرجع: { reply, actions }
// =====================================================

(function (window) {
  'use strict';

  var UQUModel = window.UQUModel || {};
  var UQUEngine = window.UQUEngine || {};

  // فلتر بسيط للأسئلة العربية
  function normalize(text) {
    return (text || '')
      .trim()
      .replace(/[،؟]/g, ' ')
      .toLowerCase();
  }

  function detectCourseNameFromText(profile, text) {
    if (!profile || !Array.isArray(profile.courses)) return null;
    var found = null;
    profile.courses.forEach(function (c) {
      if (found) return;
      if (text.indexOf(c.name.toLowerCase()) !== -1) {
        found = c;
      }
    });
    return found;
  }

  // الدالة الرئيسية
  function handleStudentMessage(message) {
    var profile = UQUModel.getProfile();
    var plan = UQUModel.getPlanState();
    var tasks = UQUModel.getTasks();

    var text = normalize(message);
    var reply = '';
    var actions = [];

    // ---------------------------------------
    // 1) الطالب يذكر "اختبار" و "الأسبوع"
    // ---------------------------------------
    if (text.indexOf('اختبار') !== -1 && text.indexOf('سبوع') !== -1) {
      var course = detectCourseNameFromText(profile, text);
      var courseName = course ? course.name : 'مادة غير محددة';

      // نعتبر أن الاختبار بعد 7 أيام (كمثال مبدئي)
      var d = new Date();
      d.setDate(d.getDate() + 7);
      var dateISO = d.toISOString().split('T')[0];

      actions.push({
        type: 'create_task',
        payload: {
          kind: 'exam',
          title: 'اختبار قادم - ' + courseName,
          date: dateISO,
          courseId: course ? course.id : null,
          courseName: courseName
        }
      });

      reply =
        'تمام، فهمت عندك اختبار تقريبًا الأسبوع القادم في ' +
        courseName +
        '.\n' +
        'سأضيفه إلى قائمة المهام كاختبار، وبإمكانك لاحقًا توليد خطة تعطيه أولوية أعلى.';
    }

    // ---------------------------------------
    // 2) "كم باقي على اختبار" 
    // ---------------------------------------
    else if (text.indexOf('كم باقي') !== -1 && text.indexOf('اختبار') !== -1) {
      var upcoming = UQUEngine.getUpcomingExamsFromProfile(profile, 30);
      if (!upcoming.length) {
        reply =
          'لا أرى أي اختبارات مسجلة في البروفايل للفترة القادمة.\n' +
          'اذهب لصفحة البروفايل وأضف تواريخ اختبارات المواد، بعدها أقدر أحسب لك الأيام المتبقية بدقة.';
      } else {
        var base = new Date();
        base.setHours(0, 0, 0, 0);
        reply = 'أقرب اختبارات عندك:\n';
        upcoming.forEach(function (c) {
          var diff = Math.max(0, Math.floor((c.examDateObj - base) / (1000 * 60 * 60 * 24)));
          reply += '• ' + c.name + ' في ' + c.examDate + ' (بعد ' + diff + ' يوم)\n';
        });
      }
    }

    // ---------------------------------------
    // 3) طلب عام عن "الخطة" 
    // ---------------------------------------
    else if (text.indexOf('الخطة') !== -1 || text.indexOf('البلان') !== -1) {
      if (!plan || !Array.isArray(plan.plan) || !plan.plan.length) {
        reply =
          'حاليًا لا توجد خطة دراسية محفوظة.\n' +
          'اذهب لصفحة الخطة واضغط "توليد الجدول الذكي" بعد تعبئة البروفايل، ثم ارجع وسألني عن تفاصيل الخطة.';
      } else {
        var sessionsCount = plan.plan.length;
        reply =
          'خطة هذا الفصل تحتوي تقريبًا على ' +
          sessionsCount +
          ' جلسة دراسية.\n' +
          'يمكنني مساعدتك في فهم توزيع الجلسات أو اقتراح تعديلات بسيطة.';
      }
    }

    // ---------------------------------------
    // 4) رد افتراضي (fallback)
    // ---------------------------------------
    else {
      reply =
        'أنا الآن أستطيع مساعدتك أكثر في تنظيم الاختبارات والخطة.\n' +
        'جرّب مثلاً أن تقول:\n' +
        '• "عندي اختبار الأسبوع الجاي في الذكاء الاصطناعي"\n' +
        '• "كم باقي على اختبار قواعد البيانات؟" (بعد ما تضيف تاريخ الاختبار في البروفايل)\n' +
        'في النسخة القادمة، راح أشرح لك محتوى المواد وأساعدك في الأسئلة النظرية أيضًا.';
    }

    // ---------------------------------------
    // تنفيذ الـ actions (حاليًا: إنشاء مهام)
    // ---------------------------------------
    actions.forEach(function (action) {
      if (action.type === 'create_task') {
        UQUModel.addTask(action.payload);
      }
    });

    return {
      reply: reply,
      actions: actions
    };
  }

  // نكشف الدالة على window
  window.UQUChatEngine = {
    handleStudentMessage: handleStudentMessage
  };

})(window);
